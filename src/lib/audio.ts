export type SpeakLevel = (level: number) => void;

type AudioSessionNav = Navigator & {
  audioSession?: { type: string };
};

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

export function setAudioSession(type: "playback" | "play-and-record" | "auto") {
  const session = (navigator as AudioSessionNav).audioSession;
  if (!session) return;
  try {
    session.type = type;
  } catch {
    // older WebKit
  }
}

export function rmsFromTimeDomain(buf: Uint8Array): number {
  if (!buf.length) return 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

function audioCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export function rmsFloat(buf: Float32Array): number {
  if (!buf.length) return 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

export function encodeWav(chunks: Float32Array[], sampleRate: number): Blob {
  let length = 0;
  for (const c of chunks) length += c.length;
  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const write = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, length * 2, true);
  let o = 44;
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++) {
      const s = Math.max(-1, Math.min(1, c[i]));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([bytes], { type: "audio/wav" });
}

export class VoiceOut {
  private ctx: AudioContext | null = null;
  private primed = false;
  private playing: AudioBufferSourceNode | null = null;
  private raf = 0;

  get ready() {
    return this.primed;
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Call from a tap/click, synchronously as far as iOS will allow. */
  unlock() {
    const Ctor = audioCtor();
    if (!Ctor) return;
    if (!this.ctx) this.ctx = new Ctor();
    void this.ctx.resume();
    this.tickSilence();
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      const warm = new SpeechSynthesisUtterance(" ");
      warm.volume = 0;
      warm.rate = 2;
      window.speechSynthesis.speak(warm);
    }
    this.primed = true;
  }

  async resume() {
    if (!this.ctx) this.unlock();
    const state = this.ctx?.state as string | undefined;
    if (state === "suspended" || state === "interrupted") {
      await this.ctx?.resume().catch(() => undefined);
    }
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      this.playing?.stop();
    } catch {
      // already stopped
    }
    this.playing = null;
    window.speechSynthesis?.cancel();
  }

  async speak(args: {
    text: string;
    lang: "en" | "zh";
    onStart?: () => void;
    onEnd?: () => void;
    onLevel?: SpeakLevel;
    fallbackVoice?: (lang: "en" | "zh") => SpeechSynthesisVoice | undefined;
  }) {
    const text = args.text.trim();
    if (!text) {
      args.onEnd?.();
      return;
    }
    this.stop();
    await this.resume();
    setAudioSession("playback");
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: args.lang }),
      });
      if (res.ok) {
        const bytes = await res.arrayBuffer();
        const mime = res.headers.get("Content-Type") || "audio/mpeg";
        await this.playBytes(bytes, mime, args.onStart, args.onEnd, args.onLevel);
        return;
      }
    } catch {
      // browser voice
    }
    await this.speakBrowser(text, args.lang, args);
  }

  private tickSilence() {
    if (!this.ctx) return;
    const buf = this.ctx.createBuffer(1, Math.max(1, Math.floor(this.ctx.sampleRate * 0.04)), this.ctx.sampleRate);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);
    src.start();
  }

  private async playBytes(
    bytes: ArrayBuffer,
    mime: string,
    onStart?: () => void,
    onEnd?: () => void,
    onLevel?: SpeakLevel,
  ) {
    if (!this.ctx) {
      onEnd?.();
      return;
    }
    await this.resume();
    try {
      const decoded = await this.ctx.decodeAudioData(bytes.slice(0));
      const src = this.ctx.createBufferSource();
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;
      src.buffer = decoded;
      src.connect(analyser);
      analyser.connect(this.ctx.destination);
      this.playing = src;
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        onLevel?.(Math.min(1, rmsFromTimeDomain(data) * 4.2));
        this.raf = requestAnimationFrame(tick);
      };
      await new Promise<void>((resolve) => {
        const finish = () => {
          if (this.raf) cancelAnimationFrame(this.raf);
          this.raf = 0;
          this.playing = null;
          onEnd?.();
          resolve();
        };
        src.onended = finish;
        onStart?.();
        src.start();
        this.raf = requestAnimationFrame(tick);
      });
    } catch {
      await this.playTag(bytes, mime, onStart, onEnd);
    }
  }

  private playTag(
    bytes: ArrayBuffer,
    mime: string,
    onStart?: () => void,
    onEnd?: () => void,
  ) {
    return new Promise<void>((resolve) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      const audio = new Audio(url);
      audio.setAttribute("playsinline", "true");
      const finish = () => {
        URL.revokeObjectURL(url);
        onEnd?.();
        resolve();
      };
      audio.onended = finish;
      audio.onerror = finish;
      audio.onplay = () => onStart?.();
      void audio.play().catch(finish);
    });
  }

  private speakBrowser(
    text: string,
    lang: "en" | "zh",
    args: {
      onStart?: () => void;
      onEnd?: () => void;
      fallbackVoice?: (lang: "en" | "zh") => SpeechSynthesisVoice | undefined;
    },
  ) {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      args.onEnd?.();
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === "zh" ? "zh-TW" : "en-US";
      u.volume = 1;
      u.rate = lang === "zh" ? 1.05 : 1.02;
      const voice = args.fallbackVoice?.(lang);
      if (voice) u.voice = voice;
      let started = false;
      const finish = () => {
        window.clearTimeout(watch);
        args.onEnd?.();
        resolve();
      };
      u.onstart = () => {
        started = true;
        args.onStart?.();
      };
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      try {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      } catch {
        // iOS sometimes needs this kick
      }
      const watch = window.setTimeout(
        () => {
          if (!started) finish();
        },
        Math.min(14_000, 900 + text.length * 70),
      );
    });
  }
}
