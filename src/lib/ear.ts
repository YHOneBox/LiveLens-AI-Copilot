import { rmsFloat } from "./audio";
import { pickMimeType } from "./media";

const SPEECH_ON = 0.01;
const SPEECH_OFF = 0.005;
const SILENCE_MS = 280;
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
    this.drop(false);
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
    void this.ctx?.resume();
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    const rms = rmsFloat(buf);
    const dt = this.lastTick ? Math.min(80, now - this.lastTick) : 16;
    this.lastTick = now;
    if (rms >= SPEECH_ON) {
      this.silenceMs = 0;
      if (!this.capturing) this.begin();
    } else if (this.capturing) {
      this.silenceMs += dt;
      if (this.silenceMs >= SILENCE_MS || now - this.startedAt >= MAX_MS) {
        this.drop(true);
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

  private drop(emit: boolean) {
    const rec = this.rec;
    this.rec = null;
    this.capturing = false;
    this.silenceMs = 0;
    if (!rec) return;
    const chunks = this.chunks;
    this.chunks = [];
    const finish = () => {
      if (!emit || !chunks.length) return;
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (blob.size > 600) this.onBlob?.(blob);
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
  }
}
