"use client";

import { useEffect, useRef, useState } from "react";
import { createSituation } from "@/brain/ids";
import { detectSpokenLanguage } from "@/brain/parse/language";
import type { Situation, Speaker, Whisper } from "@/brain/types";
import { postTurn, seeImage, transcribeAudio } from "@/lib/api";
import { detectUiLang, speechLang, t, type UiLang } from "@/lib/i18n";
import { ArcBody } from "@/components/ArcBody";
import { ChunkRecorder, grabFrame } from "@/lib/media";
import {
  classifySpeaker,
  loadEnrolledPrint,
  saveEnrolledPrint,
  type VoicePrint,
} from "@/lib/voiceprint";

type Phase = "idle" | "listening" | "thinking" | "speaking";

function hudLabel(lang: UiLang, phase: Phase) {
  if (phase === "listening") return t(lang, "hudListen");
  if (phase === "thinking") return t(lang, "hudThink");
  if (phase === "speaking") return t(lang, "hudSpeak");
  return t(lang, "hudIdle");
}

function timeZoneHint() {
  return typeof Intl === "undefined"
    ? "UTC"
    : Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function speechHints(spoken: "en" | "zh") {
  return {
    language: speechLang(spoken),
    timeZone: timeZoneHint(),
  };
}

function pickVoice(lang: UiLang): SpeechSynthesisVoice | undefined {
  const want = speechLang(lang).toLowerCase();
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase() === want) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(want.slice(0, 2)))
  );
}

function speakerLabel(lang: UiLang, speaker: Speaker) {
  if (speaker === "user") return t(lang, "you");
  if (speaker === "other") return t(lang, "them");
  return t(lang, "unknown");
}

export function BrainApp() {
  const [lang, setLang] = useState<UiLang>("en");
  const [ready, setReady] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [situation, setSituation] = useState<Situation>(() => createSituation());
  const [whisper, setWhisper] = useState<Whisper | null>(null);
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [voiceSaved, setVoiceSaved] = useState(false);
  const [lastSpeaker, setLastSpeaker] = useState<Speaker | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const camStream = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorder = useRef<ChunkRecorder | null>(null);
  const holding = useRef(false);
  const enrolling = useRef(false);
  const situationRef = useRef(situation);
  const langRef = useRef(lang);
  const lastVoice = useRef<{
    text: string;
    print: VoicePrint | null;
    frame?: Blob | null;
    spoken: UiLang;
  } | null>(null);
  situationRef.current = situation;
  langRef.current = lang;

  function switchLang(next: UiLang) {
    setLang(next);
    setSituation((s) => ({
      ...s,
      locale: { ...s.locale, language: next === "zh" ? "zh" : "en" },
    }));
  }

  useEffect(() => {
    const next = detectUiLang();
    setLang(next);
    setSituation(
      createSituation({ locale: { language: next === "zh" ? "zh" : "en", region: "UNSET" } }),
    );
    setVoiceSaved(loadEnrolledPrint() !== null);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  }, [lang]);

  useEffect(() => {
    if (!ready || !camOn || !videoRef.current || !camStream.current) return;
    videoRef.current.srcObject = camStream.current;
    void videoRef.current.play().catch(() => undefined);
  }, [ready, camOn]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      micStream.current?.getTracks().forEach((t) => t.stop());
      camStream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function speak(next: Whisper, spoken: UiLang) {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const parts = [next.gloss, next.check, next.suggestedAsk].filter(Boolean);
    const u = new SpeechSynthesisUtterance(parts.join(" "));
    u.lang = speechLang(spoken);
    const voice = pickVoice(spoken);
    if (voice) u.voice = voice;
    u.rate = spoken === "zh" ? 1.05 : 1.02;
    u.onstart = () => setPhase("speaking");
    u.onend = () => setPhase("idle");
    u.onerror = () => setPhase("idle");
    window.speechSynthesis.speak(u);
  }

  async function enableMic() {
    try {
      micStream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicOn(true);
      setError(null);
    } catch {
      setMicOn(false);
    }
  }

  async function enableCam() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      camStream.current = stream;
      setCamOn(true);
      setError(null);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      setCamOn(false);
    }
  }

  async function sendText(args: {
    text: string;
    frame?: Blob | null;
    speaker?: Speaker;
    source?: "typed" | "stt";
    spoken?: UiLang;
  }) {
    const trimmed = args.text.trim();
    if (!trimmed) return;
    const speaker = args.speaker ?? "user";
    const spoken =
      args.spoken ?? detectSpokenLanguage(trimmed, undefined, langRef.current);
    setPhase("thinking");
    setError(null);
    setLastSpeaker(speaker);
    try {
      let result;
      if (args.frame) {
        try {
          const seen = await seeImage(args.frame);
          result = await postTurn(situationRef.current, {
            type: "perception",
            mode: speaker === "other" ? "listen" : "see",
            speaker,
            transcript: trimmed,
            visual: {
              kind: seen.kind,
              ocrText: seen.ocrText,
              labels: seen.labels,
              caption: seen.caption,
            },
          });
        } catch {
          result = await postTurn(situationRef.current, {
            type: "utterance",
            text: trimmed,
            source: args.source ?? "typed",
            speaker,
            hints: speechHints(spoken),
          });
        }
      } else {
        result = await postTurn(situationRef.current, {
          type: "utterance",
          text: trimmed,
          source: args.source ?? "typed",
          speaker,
          hints: speechHints(spoken),
        });
      }
      setSituation(result.situation);
      setWhisper(result.whisper);
      const replyLang =
        result.situation.locale.language === "zh" ? "zh" : "en";
      speak(result.whisper, replyLang);
    } catch {
      setError(t(langRef.current, "lost"));
      setPhase("idle");
    }
  }

  async function startHold() {
    if (holding.current || enrolling.current || phase === "thinking") return;
    holding.current = true;
    window.speechSynthesis?.cancel();
    setError(null);
    try {
      recorder.current = new ChunkRecorder();
      await recorder.current.start(micStream.current ?? undefined);
      if (!micStream.current) setMicOn(true);
      setPhase("listening");
    } catch {
      holding.current = false;
      setPhase("idle");
      setError(t(lang, "micNeeded"));
    }
  }

  async function endHold() {
    if (!holding.current) return;
    holding.current = false;
    const rec = recorder.current;
    recorder.current = null;
    if (!rec) {
      setPhase("idle");
      return;
    }
    setPhase("thinking");
    try {
      const { blob, print } = await rec.stop();
      let frame: Blob | null = null;
      if (camOn && videoRef.current && videoRef.current.videoWidth > 0) {
        frame = await grabFrame(videoRef.current).catch(() => null);
      }
      const heard = await transcribeAudio(blob);
      const transcript = heard.transcript.trim();
      if (!transcript) {
        setPhase("idle");
        return;
      }
      const enrolled = loadEnrolledPrint();
      const speaker = enrolled
        ? classifySpeaker(print, enrolled)
        : "user";
      const spoken = detectSpokenLanguage(
        transcript,
        heard.language,
        langRef.current,
      );
      lastVoice.current = { text: transcript, print, frame, spoken };
      await sendText({
        text: transcript,
        frame,
        speaker,
        source: "stt",
        spoken,
      });
    } catch {
      setError(t(lang, "lost"));
      setPhase("idle");
    }
  }

  async function startEnroll() {
    if (holding.current || enrolling.current || phase === "thinking") return;
    enrolling.current = true;
    window.speechSynthesis?.cancel();
    setError(null);
    try {
      recorder.current = new ChunkRecorder();
      await recorder.current.start(micStream.current ?? undefined);
      if (!micStream.current) setMicOn(true);
      setPhase("listening");
    } catch {
      enrolling.current = false;
      setPhase("idle");
      setError(t(lang, "micNeeded"));
    }
  }

  async function endEnroll() {
    if (!enrolling.current) return;
    enrolling.current = false;
    const rec = recorder.current;
    recorder.current = null;
    if (!rec) {
      setPhase("idle");
      return;
    }
    try {
      const { print } = await rec.stop();
      if (!print) {
        setError(t(lang, "lost"));
        setPhase("idle");
        return;
      }
      saveEnrolledPrint(print);
      setVoiceSaved(true);
      setError(null);
    } catch {
      setError(t(lang, "lost"));
    }
    setPhase("idle");
  }

  async function correctSpeaker(who: "user" | "other") {
    const last = lastVoice.current;
    if (!last) return;
    if (who === "user" && last.print) {
      saveEnrolledPrint(last.print);
      setVoiceSaved(true);
    }
    await sendText({
      text: last.text,
      frame: last.frame,
      speaker: who,
      source: "stt",
      spoken: last.spoken,
    });
  }

  async function onSubmit() {
    const text = draft;
    setDraft("");
    lastVoice.current = null;
    let frame: Blob | null = null;
    if (camOn && videoRef.current && videoRef.current.videoWidth > 0) {
      frame = await grabFrame(videoRef.current).catch(() => null);
    }
    await sendText({ text, frame, speaker: "user", source: "typed" });
  }

  const talkLabel = phase === "listening" ? t(lang, "release") : t(lang, "hold");

  const line = whisper
    ? [whisper.gloss, whisper.check].filter(Boolean).join(" ")
    : t(lang, "hint");

  if (!ready) {
    return (
      <main className="hud-shell mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6">
        <div className="flex justify-end gap-3 font-[family-name:var(--font-mono)] text-sm tracking-widest text-[var(--muted)]">
          <button type="button" onClick={() => switchLang("zh")} className={lang === "zh" ? "text-[var(--ink)]" : ""}>
            繁
          </button>
          <button type="button" onClick={() => switchLang("en")} className={lang === "en" ? "text-[var(--ink)]" : ""}>
            EN
          </button>
        </div>
        <div className="flex justify-center">
          <ArcBody phase={phase} label={hudLabel(lang, phase)} compact />
        </div>
        <p className="text-xl leading-8">{t(lang, "permLead")}</p>
        <div className="grid gap-3">
          <Row
            label={t(lang, "mic")}
            on={micOn}
            lang={lang}
            onAllow={() => void enableMic()}
          />
          <Row
            label={t(lang, "cam")}
            on={camOn}
            lang={lang}
            onAllow={() => void enableCam()}
          />
        </div>
        {micOn ? (
          <div className="grid gap-2">
            <p className="text-sm text-[var(--muted)]">{t(lang, "enroll")}</p>
            {voiceSaved ? (
              <p className="text-sm text-[var(--orange)]">{t(lang, "enrolled")}</p>
            ) : (
              <button
                type="button"
                className="border border-[var(--line)] py-3 text-[var(--ink)]"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  void startEnroll();
                }}
                onPointerUp={() => void endEnroll()}
                onPointerCancel={() => void endEnroll()}
                onContextMenu={(e) => e.preventDefault()}
              >
                {phase === "listening" && enrolling.current
                  ? t(lang, "release")
                  : t(lang, "enrollHold")}
              </button>
            )}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setReady(true)}
          className="talk-pad"
        >
          {t(lang, "start")}
        </button>
      </main>
    );
  }

  return (
    <main className="hud-shell relative mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-5 pt-4">
      <header className="flex items-center justify-between font-[family-name:var(--font-mono)] text-sm tracking-widest text-[var(--muted)]">
        <span>{t(lang, "title")}</span>
        <div className="flex gap-3">
          <button type="button" onClick={() => switchLang("zh")} className={lang === "zh" ? "text-[var(--ink)]" : ""}>
            繁
          </button>
          <button type="button" onClick={() => switchLang("en")} className={lang === "en" ? "text-[var(--ink)]" : ""}>
            EN
          </button>
        </div>
      </header>

      <video
        ref={videoRef}
        className={`pip absolute right-5 top-14 ${camOn ? "" : "hidden"}`}
        muted
        playsInline
        autoPlay
      />

      <section className="flex flex-1 flex-col items-center justify-center gap-6">
        <ArcBody phase={phase} label={hudLabel(lang, phase)} />
        {lastSpeaker ? (
          <p className="font-[family-name:var(--font-mono)] text-center text-xs tracking-widest text-[var(--orange)]">
            {t(lang, "who")}: {speakerLabel(lang, lastSpeaker)}
          </p>
        ) : !voiceSaved ? (
          <div className="grid max-w-sm justify-items-center gap-2">
            <p className="text-center text-sm text-[var(--muted)]">
              {t(lang, "voiceHint")}
            </p>
            <button
              type="button"
              className="text-sm text-[var(--ink)]"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                void startEnroll();
              }}
              onPointerUp={() => void endEnroll()}
              onPointerCancel={() => void endEnroll()}
              onContextMenu={(e) => e.preventDefault()}
            >
              {phase === "listening" && enrolling.current
                ? t(lang, "release")
                : t(lang, "enrollHold")}
            </button>
          </div>
        ) : (
          <p className="font-[family-name:var(--font-mono)] text-center text-xs tracking-widest text-[var(--muted)]">
            {t(lang, "enrolled")}
          </p>
        )}
        {lastSpeaker && lastVoice.current ? (
          <div className="flex gap-4 text-sm text-[var(--muted)]">
            <button type="button" onClick={() => void correctSpeaker("user")}>
              {t(lang, "wasMe")}
            </button>
            <button type="button" onClick={() => void correctSpeaker("other")}>
              {t(lang, "wasThem")}
            </button>
          </div>
        ) : null}
        <div className="hud-panel">
          <p className="text-center text-[17px] leading-7 text-[var(--ink)]">{line}</p>
          {whisper?.suggestedAsk ? (
            <p className="mt-2 text-center text-sm text-[var(--muted)]">
              {t(lang, "say")}: {whisper.suggestedAsk}
            </p>
          ) : null}
        </div>
        {error ? (
          <p className="text-center text-sm text-[#d07060]">{error}</p>
        ) : null}
      </section>

      <div className="mt-auto grid gap-3 px-1">
        <button
          type="button"
          aria-label={t(lang, "hold")}
          className={`talk-pad${phase === "listening" && !enrolling.current ? " talk-pad-hot" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            void startHold();
          }}
          onPointerUp={() => void endHold()}
          onPointerCancel={() => void endHold()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden fill="currentColor">
            <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
          </svg>
          {talkLabel}
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmit();
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t(lang, "type")}
            className="w-full border-0 border-b border-[var(--line)] bg-transparent py-3 text-base outline-none placeholder:text-[var(--muted)]"
          />
        </form>
      </div>
    </main>
  );
}

function Row({
  label,
  on,
  lang,
  onAllow,
}: {
  label: string;
  on: boolean;
  lang: UiLang;
  onAllow: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] py-3">
      <span>{label}</span>
      {on ? (
        <span className="text-[var(--orange)]">{t(lang, "on")}</span>
      ) : (
        <button type="button" onClick={onAllow} className="text-[var(--ink)]">
          {t(lang, "allow")}
        </button>
      )}
    </div>
  );
}
