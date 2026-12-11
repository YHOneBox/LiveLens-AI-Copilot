import { rmsFloat } from "./audio";
import { pickMimeType } from "./media";

const SPEECH_ON = 0.022;
const SILENCE_MS = 700;
const MIN_SPEECH_MS = 320;
const MAX_MS = 4500;

export class UtteranceEar {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mute: GainNode | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private wanted = false;
  private paused = false;
  private capturing = false;
  private silenceMs = 0;
  private speechMs = 0;
  private coolUntil = 0;
  private startedAt = 0;
  private lastTick = 0;
  private raf = 0;
  private onBlob: ((blob: Blob) => void) | null = null;
  private onSpeech: (() => void) | null = null;

  start(
    stream: MediaStream,
    onBlob: (blob: Blob) => void,
    ctx: AudioContext,
    onSpeech?: () => void,
  ) {
    this.detach();
    this.stream = stream;
    this.ctx = ctx;
    this.onBlob = onBlob;
    this.onSpeech = onSpeech ?? null;
    this.wanted = true;
    this.paused = false;
    void ctx.resume();
    this.arm();
  }

  pause() {
    this.paused = true;
    void this.drop(false);
  }

  /** Stop any clip and wait until the recorder has released the mic. */
  release(): Promise<void> {
    this.paused = true;
    return this.drop(false);
  }

  resume() {
    if (!this.wanted) return;
    this.paused = false;
    void this.ctx?.resume();
    if (!this.analyser) this.arm();
  }

  stop() {
    this.wanted = false;
    this.paused = false;
    this.onBlob = null;
    this.onSpeech = null;
    this.detach();
    this.stream = null;
    this.ctx = null;
  }

  private arm() {
    if (!this.stream || !this.ctx || this.analyser) return;
    const src = this.ctx.createMediaStreamSource(this.stream);
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 1024;
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    src.connect(analyser);
    analyser.connect(mute);
    mute.connect(this.ctx.destination);
    this.source = src;
    this.analyser = analyser;
    this.mute = mute;
    this.lastTick = 0;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.tick(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private detach() {
    this.drop(false);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      this.source?.disconnect();
      this.analyser?.disconnect();
      this.mute?.disconnect();
    } catch {
      // already gone
    }
    this.source = null;
    this.analyser = null;
    this.mute = null;
  }

  private tick(now: number) {
    if (!this.wanted || this.paused || !this.analyser) return;
    if (Date.now() < this.coolUntil) return;
    void this.ctx?.resume();
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    const rms = rmsFloat(buf);
    const dt = this.lastTick ? Math.min(80, now - this.lastTick) : 16;
    this.lastTick = now;
    if (rms >= SPEECH_ON) {
      this.silenceMs = 0;
      if (!this.capturing) this.begin();
      this.speechMs += dt;
    } else if (this.capturing) {
      this.silenceMs += dt;
      const elapsed = now - this.startedAt;
      if (this.silenceMs >= SILENCE_MS || elapsed >= MAX_MS) {
        void this.drop(this.speechMs >= MIN_SPEECH_MS);
      }
    }
  }

  private begin() {
    if (!this.stream || this.rec) return;
    const mime = pickMimeType();
    try {
      this.rec = mime
        ? new MediaRecorder(this.stream, { mimeType: mime })
        : new MediaRecorder(this.stream);
    } catch {
      return;
    }
    this.chunks = [];
    this.capturing = true;
    this.startedAt = Date.now();
    this.silenceMs = 0;
    this.speechMs = 0;
    this.rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    try {
      this.rec.start();
      this.onSpeech?.();
    } catch {
      this.rec = null;
      this.capturing = false;
    }
  }

  private drop(emit: boolean): Promise<void> {
    const rec = this.rec;
    this.rec = null;
    this.capturing = false;
    this.silenceMs = 0;
    const loudEnough = this.speechMs >= MIN_SPEECH_MS;
    this.speechMs = 0;
    if (!rec) return Promise.resolve();
    if (emit && loudEnough) this.coolUntil = Date.now() + 600;
    const chunks = this.chunks;
    this.chunks = [];
    return new Promise((resolve) => {
      const finish = () => {
        if (emit && loudEnough && chunks.length) {
          const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
          if (blob.size > 800) this.onBlob?.(blob);
        }
        resolve();
      };
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = finish;
      try {
        rec.stop();
      } catch {
        finish();
      }
    });
  }
}
