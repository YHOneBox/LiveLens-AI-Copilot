"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createSituation } from "@/brain/ids";
import { detectSpokenLanguage } from "@/brain/parse/language";
import { parseWake } from "@/brain/parse/wake";
import type { Situation, Speaker, Whisper } from "@/brain/types";
import { postTurn, seeImage, transcribeAudio } from "@/lib/api";
import { isIOS, setAudioSession, VoiceOut } from "@/lib/audio";
import { UtteranceEar } from "@/lib/ear";
import { detectUiLang, speechLang, t, type UiLang } from "@/lib/i18n";
import { ArcBody } from "@/components/ArcBody";
import {
  browserSpeechSupported,
  ChunkRecorder,
  grabFrame,
  WakeListener,
} from "@/lib/media";
import {
  classifySpeaker,
  loadEnrolledPrint,
  saveEnrolledPrint,
} from "@/lib/voiceprint";

type Phase = "idle" | "listening" | "thinking" | "speaking";
type Facing = "user" | "environment";

function looksLikeTalk(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/^(um+|uh+|mm+|ah+|oh+|hmm+)$/i.test(trimmed)) return false;
  const junk =
    trimmed.includes("可為英文") ||
    /return only the transcript/i.test(trimmed) ||
    /transcribe this audio/i.test(trimmed) ||
    /haven.t provided any audio/i.test(trimmed) ||
    /quick brown fox/i.test(trimmed);
  if (junk) return false;
  const letters = trimmed.replace(/[^A-Za-z\u4e00-\u9fff]/g, "");
  return letters.length >= 2;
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

export function BrainApp() {
  const [lang, setLang] = useState<UiLang>("en");
  const [camOpen, setCamOpen] = useState(false);
  const [facing, setFacing] = useState<Facing>("environment");
  const [situation, setSituation] = useState<Situation>(() => createSituation());
  const [whisper, setWhisper] = useState<Whisper | null>(null);
  const [heard, setHeard] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [live, setLive] = useState(false);
  const [typingOpen, setTypingOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [held, setHeld] = useState(false);
  const micStream = useRef<MediaStream | null>(null);
  const camStream = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const typeRef = useRef<HTMLInputElement | null>(null);
  const recorder = useRef<ChunkRecorder | null>(null);
  const holding = useRef(false);
  const situationRef = useRef(situation);
  const langRef = useRef(lang);
  const facingRef = useRef<Facing>("environment");
  const talkRef = useRef(0);
  const talkRaf = useRef(0);
  const talkUntil = useRef(0);
  const talkTarget = useRef(0);
  const wake = useRef(new WakeListener());
  const ear = useRef(new UtteranceEar());
  const voice = useRef(new VoiceOut());
  const awaiting = useRef(false);
  const awaitTimer = useRef(0);
  const deafUntil = useRef(0);
  const busyRef = useRef(false);
  const camOpenRef = useRef(false);
  const liveRef = useRef(false);
  const useBrowserWake = useRef(false);
  const hotUntil = useRef(0);
  const hearing = useRef(false);
  situationRef.current = situation;
  langRef.current = lang;
  facingRef.current = facing;
  camOpenRef.current = camOpen;
  liveRef.current = live;

  useEffect(() => {
    const next = detectUiLang();
    langRef.current = next;
    setLang(next);
    setSituation(
      createSituation({
        locale: { language: next === "zh" ? "zh" : "en", region: "UNSET" },
      }),
    );
    useBrowserWake.current = browserSpeechSupported() && !isIOS();
    const onPointer = () => voice.current.unlock();
    window.addEventListener("pointerdown", onPointer);
    const onVis = () => {
      if (document.hidden || !liveRef.current) return;
      void voice.current.resume();
      if (!busyRef.current && !holding.current) startEars();
    };
    document.addEventListener("visibilitychange", onVis);
    const vv = window.visualViewport;
    const onVv = () => {
      const kb = vv ? Math.max(0, window.innerHeight - vv.height) : 0;
      document.documentElement.style.setProperty("--kb", `${kb}px`);
    };
    vv?.addEventListener("resize", onVv);
    setNeedsTap(true);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("visibilitychange", onVis);
      vv?.removeEventListener("resize", onVv);
      voice.current.stop();
      stopTalkMotion();
      clearAwait();
      wake.current.stop();
      ear.current.stop();
      micStream.current?.getTracks().forEach((track) => track.stop());
      camStream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  }, [lang]);

  useEffect(() => {
    if (!camOpen || !videoRef.current || !camStream.current) return;
    videoRef.current.srcObject = camStream.current;
    void videoRef.current.play().catch(() => undefined);
  }, [camOpen]);

  useEffect(() => {
    if (!typingOpen) return;
    typeRef.current?.focus();
  }, [typingOpen]);

  async function boot() {
    voice.current.unlock();
    if (useBrowserWake.current) {
      wake.current.start(
        speechLang(langRef.current),
        (text) => {
          void onHeardSpeech(text);
        },
        () => {
          if (!busyRef.current && !holding.current) setPhase("listening");
        },
      );
    }
    await voice.current.resume();
    setAudioSession("play-and-record");
    await requestAccess();
    hotUntil.current = Date.now() + 25_000;
    setLive(true);
    setNeedsTap(false);
    setPhase("idle");
    if (!useBrowserWake.current) startEars();
  }

  async function requestAccess() {
    try {
      micStream.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      setError(null);
    } catch {
      setError(t(langRef.current, "micNeeded"));
    }
  }

  function startEars() {
    if (useBrowserWake.current) {
      ear.current.stop();
      wake.current.resume();
      return;
    }
    if (!micStream.current || micStream.current.getAudioTracks().every((t) => t.readyState === "ended")) {
      return;
    }
    void voice.current.resume();
    const ctx = voice.current.context;
    if (ctx) {
      ear.current.start(
        micStream.current,
        (blob) => {
          void onUtteranceBlob(blob);
        },
        ctx,
        () => {
          if (!busyRef.current && !holding.current) setPhase("listening");
        },
      );
    }
    wake.current.stop();
  }

  function pauseEars() {
    wake.current.pause();
    ear.current.pause();
  }

  function releaseMic() {
    pauseEars();
    micStream.current?.getAudioTracks().forEach((track) => track.stop());
    micStream.current = null;
    setAudioSession("playback");
  }

  async function recaptureMic() {
    if (holding.current) return;
    setAudioSession("play-and-record");
    if (!micStream.current || micStream.current.getAudioTracks().every((t) => t.readyState === "ended")) {
      try {
        micStream.current = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        return;
      }
    }
    startEars();
  }

  async function startCamera(nextFacing: Facing) {
    camStream.current?.getTracks().forEach((track) => track.stop());
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: nextFacing } },
      audio: false,
    });
    camStream.current = stream;
    setFacing(nextFacing);
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => undefined);
    }
  }

  async function toggleCamera() {
    if (camOpen) {
      setCamOpen(false);
      return;
    }
    try {
      if (!camStream.current || camStream.current.getVideoTracks().every((t) => t.readyState === "ended")) {
        await startCamera(facingRef.current);
      }
      setCamOpen(true);
      setError(null);
    } catch {
      setCamOpen(false);
    }
  }

  async function switchCamera() {
    const next: Facing = facingRef.current === "environment" ? "user" : "environment";
    try {
      await startCamera(next);
      setCamOpen(true);
    } catch {
      setError(t(langRef.current, "lost"));
    }
  }

  function stopTalkMotion() {
    if (talkRaf.current) cancelAnimationFrame(talkRaf.current);
    talkRaf.current = 0;
    talkRef.current = 0;
    talkTarget.current = 0;
  }

  function startTalkMotion() {
    stopTalkMotion();
    talkUntil.current = 0;
    const tick = (now: number) => {
      if (now >= talkUntil.current) {
        const rest = Math.random() < 0.2;
        talkTarget.current = rest ? 0.04 + Math.random() * 0.08 : 0.42 + Math.random() * 0.58;
        talkUntil.current = now + (rest ? 90 + Math.random() * 140 : 85 + Math.random() * 160);
      }
      talkRef.current += (talkTarget.current - talkRef.current) * 0.38;
      talkRaf.current = requestAnimationFrame(tick);
    };
    talkRaf.current = requestAnimationFrame(tick);
  }

  function bumpTalk(level?: number) {
    const next = level == null ? 1 : Math.max(0.08, Math.min(1, level));
    talkTarget.current = next;
    talkRef.current = Math.max(talkRef.current, next * 0.85);
  }

  function clearAwait() {
    awaiting.current = false;
    if (awaitTimer.current) window.clearTimeout(awaitTimer.current);
    awaitTimer.current = 0;
  }

  function armAwait() {
    awaiting.current = true;
    setPhase("listening");
    if (awaitTimer.current) window.clearTimeout(awaitTimer.current);
    awaitTimer.current = window.setTimeout(() => {
      if (!awaiting.current || busyRef.current || holding.current) return;
      awaiting.current = false;
      greet();
    }, 700);
  }

  function greet() {
    const line = t(langRef.current, "greeting");
    setHeard("Luma");
    setWhisper({
      id: "greet",
      createdAt: new Date().toISOString(),
      gloss: line,
      check: "",
      suggestedAsk: "",
      confidence: "high",
      claimIds: [],
      mode: "ask",
    });
    void speakLine(line, langRef.current, () => {
      awaiting.current = true;
      setPhase("listening");
      if (awaitTimer.current) window.clearTimeout(awaitTimer.current);
      awaitTimer.current = window.setTimeout(() => {
        awaiting.current = false;
        if (!busyRef.current) setPhase("idle");
      }, 8000);
    });
  }

  async function onUtteranceBlob(blob: Blob) {
    if (hearing.current || Date.now() < deafUntil.current) return;
    if (holding.current || busyRef.current) return;
    hearing.current = true;
    try {
      const clip = await transcribeAudio(blob, "wake");
      const text = clip.transcript.trim();
      if (!text) return;
      await onHeardSpeech(text);
    } catch {
      // room noise
    } finally {
      hearing.current = false;
    }
  }

  async function onHeardSpeech(text: string) {
    if (Date.now() < deafUntil.current) return;
    if (holding.current || busyRef.current) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setHeard(trimmed);
    const { woke, command } = parseWake(trimmed);
    const hot = Date.now() < hotUntil.current;
    if (awaiting.current) {
      const follow = (woke ? command : trimmed).trim();
      if (!follow) {
        armAwait();
        return;
      }
      clearAwait();
      await runHeard(follow);
      return;
    }
    if (!woke && hot && looksLikeTalk(trimmed)) {
      await runHeard(trimmed);
      return;
    }
    if (!woke) {
      if (!busyRef.current && !holding.current) setPhase("idle");
      return;
    }
    if (command) {
      await runHeard(command);
      return;
    }
    armAwait();
  }

  async function runHeard(text: string) {
    let frame: Blob | null = null;
    if (camOpenRef.current && videoRef.current && videoRef.current.videoWidth > 0) {
      frame = await grabFrame(videoRef.current).catch(() => null);
    }
    await sendText({
      text,
      frame,
      speaker: "user",
      spoken: detectSpokenLanguage(text, undefined, langRef.current),
    });
  }

  async function speakLine(text: string, spoken: UiLang, after?: () => void) {
    busyRef.current = true;
    pauseEars();
    releaseMic();
    deafUntil.current = Date.now() + 60_000;
    try {
      await voice.current.speak({
        text,
        lang: spoken,
        fallbackVoice: pickVoice,
        onStart: () => {
          setPhase("speaking");
          startTalkMotion();
        },
        onLevel: (level) => bumpTalk(level),
        onEnd: () => undefined,
      });
    } finally {
      stopTalkMotion();
      deafUntil.current = Date.now() + 500;
      busyRef.current = false;
      await recaptureMic();
      if (after) after();
      else setPhase("idle");
    }
  }

  function speak(next: Whisper, spoken: UiLang) {
    const parts = [next.gloss, next.check, next.suggestedAsk].filter(Boolean);
    void speakLine(parts.join(" "), spoken);
  }

  async function sendText(args: {
    text: string;
    frame?: Blob | null;
    speaker?: Speaker;
    spoken?: UiLang;
  }) {
    const trimmed = args.text.trim();
    if (!trimmed) return;
    const speaker = args.speaker ?? "user";
    const spoken =
      args.spoken ?? detectSpokenLanguage(trimmed, undefined, langRef.current);
    setPhase("thinking");
    setError(null);
    busyRef.current = true;
    pauseEars();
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
            source: "stt",
            speaker,
            hints: speechHints(spoken),
          });
        }
      } else {
        result = await postTurn(situationRef.current, {
          type: "utterance",
          text: trimmed,
          source: "stt",
          speaker,
          hints: speechHints(spoken),
        });
      }
      setSituation(result.situation);
      setWhisper(result.whisper);
      speak(result.whisper, result.situation.locale.language === "zh" ? "zh" : "en");
    } catch {
      busyRef.current = false;
      await recaptureMic();
      setError(t(langRef.current, "lost"));
      setPhase("idle");
    }
  }

  async function startHold() {
    if (holding.current || phase === "thinking" || needsTap) return;
    holding.current = true;
    setHeld(true);
    voice.current.unlock();
    voice.current.stop();
    stopTalkMotion();
    clearAwait();
    pauseEars();
    setTypingOpen(false);
    setError(null);
    try {
      if (!micStream.current) await requestAccess();
      recorder.current = new ChunkRecorder();
      await recorder.current.start(micStream.current ?? undefined);
      setPhase("listening");
    } catch {
      holding.current = false;
      setHeld(false);
      setPhase("idle");
      setError(t(lang, "micNeeded"));
      startEars();
    }
  }

  async function endHold() {
    if (!holding.current) return;
    holding.current = false;
    setHeld(false);
    const rec = recorder.current;
    recorder.current = null;
    if (!rec) {
      setPhase("idle");
      startEars();
      return;
    }
    setPhase("thinking");
    try {
      const { blob, print } = await rec.stop();
      let frame: Blob | null = null;
      if (camOpen && videoRef.current && videoRef.current.videoWidth > 0) {
        frame = await grabFrame(videoRef.current).catch(() => null);
      }
      const heardClip = await transcribeAudio(blob);
      const transcript = heardClip.transcript.trim();
      if (!transcript) {
        setPhase("idle");
        startEars();
        return;
      }
      setHeard(transcript);
      if (print && !loadEnrolledPrint()) saveEnrolledPrint(print);
      const enrolled = loadEnrolledPrint();
      const speaker = enrolled ? classifySpeaker(print, enrolled) : "user";
      const spoken = detectSpokenLanguage(
        transcript,
        heardClip.language,
        langRef.current,
      );
      await sendText({ text: transcript, frame, speaker, spoken });
    } catch {
      setError(t(lang, "lost"));
      setPhase("idle");
      busyRef.current = false;
      startEars();
    }
  }

  async function sendTyped(e?: FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || phase === "thinking") return;
    voice.current.unlock();
    setDraft("");
    setTypingOpen(false);
    setHeard(text);
    clearAwait();
    await sendText({
      text,
      spoken: detectSpokenLanguage(text, undefined, langRef.current),
    });
  }

  const talkLabel = held ? t(lang, "release") : t(lang, "hold");
  const reply = whisper
    ? [whisper.gloss, whisper.check, whisper.suggestedAsk].filter(Boolean).join(" ")
    : "";
  const hint =
    phase === "listening"
      ? t(lang, "listeningHint")
      : phase === "idle" && live
        ? t(lang, "sayLuma")
        : "";

  return (
    <main className="stage">
      {needsTap ? (
        <button type="button" className="start-veil" onClick={() => void boot()}>
          <span className="start-title">{t(lang, "tapStart")}</span>
          <span className="start-hint">{t(lang, "tapHint")}</span>
        </button>
      ) : null}

      {camOpen ? (
        <div className="cam-stage">
          <video ref={videoRef} muted playsInline autoPlay />
          <button type="button" className="cam-switch" onClick={() => void switchCamera()}>
            {t(lang, "switchCam")}
          </button>
        </div>
      ) : (
        <video ref={videoRef} className="hidden" muted playsInline />
      )}

      <ArcBody phase={phase} talkRef={talkRef} />
      {hint ? <p className="cue">{hint}</p> : <p className="cue cue-empty" />}

      <p className="heard">{heard ? `${t(lang, "heard")}: ${heard}` : ""}</p>
      <p className="reply">{reply}</p>
      {error ? <p className="fault">{error}</p> : null}

      {typingOpen ? (
        <form className="composer" onSubmit={(e) => void sendTyped(e)}>
          <input
            ref={typeRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t(lang, "typePlaceholder")}
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="on"
          />
          <button type="submit" disabled={!draft.trim()}>
            {t(lang, "send")}
          </button>
        </form>
      ) : null}

      <div className="dock">
        <button
          type="button"
          className={`cam-btn${camOpen ? " cam-btn-on" : ""}`}
          aria-label={camOpen ? t(lang, "camOff") : t(lang, "cam")}
          onClick={() => void toggleCamera()}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="currentColor">
            <path d="M9 4 7.17 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.17L15 4H9Zm3 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z" />
          </svg>
        </button>
        <button
          type="button"
          className={`cam-btn${typingOpen ? " cam-btn-on" : ""}`}
          aria-label={t(lang, "type")}
          onClick={() => {
            voice.current.unlock();
            setTypingOpen((open) => !open);
          }}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="currentColor">
            <path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm2 3v2h2V8H5zm4 0v2h2V8H9zm4 0v2h2V8h-2zm4 0v2h2V8h-2zM5 12v2h2v-2H5zm3 0v2h8v-2H8zm11 0v2h2v-2h-2zM5 16v2h14v-2H5z" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={t(lang, "hold")}
          className={`talk-pad${held ? " talk-pad-hot" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            void startHold();
          }}
          onPointerUp={() => void endHold()}
          onPointerCancel={() => void endHold()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {talkLabel}
        </button>
      </div>
    </main>
  );
}
