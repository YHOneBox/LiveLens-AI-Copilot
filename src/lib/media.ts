import { averagePrints, type VoicePrint } from "./voiceprint";

export async function sampleVideoFrames(
  file: File,
  count = 3,
): Promise<Blob[]> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not read video"));
    });
    const duration = Number.isFinite(video.duration) ? video.duration : 1;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas context");
    const stamps =
      count <= 1
        ? [0]
        : Array.from({ length: count }, (_, i) => (duration * (i + 1)) / (count + 1));
    const frames: Blob[] = [];
    for (const t of stamps) {
      await seek(video, Math.min(t, Math.max(duration - 0.05, 0)));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("frame blob failed"))),
          "image/jpeg",
          0.8,
        );
      });
      frames.push(blob);
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    video.addEventListener("seeked", onSeeked);
    video.onerror = () => reject(new Error("seek failed"));
    video.currentTime = time;
  });
}

export function pickMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? "";
}

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((ev: {
        resultIndex: number;
        results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function SpeechCtor(): (new () => SpeechRec) | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function browserSpeechSupported(): boolean {
  return typeof window !== "undefined" && SpeechCtor() !== null;
}

export function transcribeWithBrowser(lang = "en-US"): Promise<string> {
  const Ctor = SpeechCtor();
  if (!Ctor) return Promise.reject(new Error("No on-device speech"));
  return new Promise((resolve, reject) => {
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      resolve((last[0]?.transcript ?? "").trim());
    };
    rec.onerror = (ev) => reject(new Error(ev.error));
    rec.onend = () => undefined;
    rec.start();
  });
}

export class WakeListener {
  private rec: SpeechRec | null = null;
  private wanted = false;
  private paused = false;
  private lang = "en-US";
  private onUtterance: ((text: string) => void) | null = null;
  private onPartial: ((text: string) => void) | null = null;

  start(
    lang: string,
    onUtterance: (text: string) => void,
    onPartial?: (text: string) => void,
  ) {
    this.lang = lang;
    this.onUtterance = onUtterance;
    this.onPartial = onPartial ?? null;
    this.wanted = true;
    this.paused = false;
    this.arm();
  }

  pause() {
    this.paused = true;
    this.halt();
  }

  resume() {
    if (!this.wanted) return;
    this.paused = false;
    this.arm();
  }

  stop() {
    this.wanted = false;
    this.paused = false;
    this.onUtterance = null;
    this.onPartial = null;
    this.halt();
  }

  private halt() {
    const rec = this.rec;
    this.rec = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      // already stopped
    }
  }

  private arm() {
    if (!this.wanted || this.paused || this.rec) return;
    const Ctor = SpeechCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const row = ev.results[i];
        const text = (row[0]?.transcript ?? "").trim();
        if (!text) continue;
        if (!row.isFinal) {
          this.onPartial?.(text);
          continue;
        }
        this.onUtterance?.(text);
      }
    };
    rec.onerror = (ev) => {
      if (ev.error === "not-allowed") this.wanted = false;
    };
    rec.onend = () => {
      this.rec = null;
      if (this.wanted && !this.paused) {
        window.setTimeout(() => this.arm(), 180);
      }
    };
    this.rec = rec;
    try {
      rec.start();
    } catch {
      this.rec = null;
    }
  }
}

export class ChunkRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private ownsStream = true;
  private audioCtx: AudioContext | null = null;
  private timer: number | null = null;
  private samples: number[][] = [];

  async start(existing?: MediaStream): Promise<void> {
    this.ownsStream = !existing;
    this.stream =
      existing ?? (await navigator.mediaDevices.getUserMedia({ audio: true }));
    const mime = pickMimeType();
    this.recorder = mime
      ? new MediaRecorder(this.stream, { mimeType: mime })
      : new MediaRecorder(this.stream);
    this.chunks = [];
    this.samples = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.attachAnalyser(this.stream);
    this.recorder.start();
  }

  private attachAnalyser(stream: MediaStream) {
    const Ctx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    void ctx.resume();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.frequencyBinCount);
    this.audioCtx = ctx;
    this.timer = window.setInterval(() => {
      analyser.getByteFrequencyData(buf);
      this.samples.push(Array.from(buf.slice(4, 68)));
    }, 80);
  }

  async stop(): Promise<{ blob: Blob; print: VoicePrint | null }> {
    const rec = this.recorder;
    const stream = this.stream;
    const owns = this.ownsStream;
    if (this.timer) window.clearInterval(this.timer);
    this.timer = null;
    const print = averagePrints(this.samples);
    this.samples = [];
    await this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
    if (!rec) throw new Error("Recorder is not running");
    const blob = await new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        resolve(new Blob(this.chunks, { type: rec.mimeType || "audio/webm" }));
      };
      rec.stop();
    });
    if (owns) stream?.getTracks().forEach((track) => track.stop());
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
    return { blob, print };
  }
}

export function grabFrame(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("No canvas"));
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("frame failed"))),
      "image/jpeg",
      0.8,
    );
  });
}
