export type UiLang = "en" | "zh";

export function detectUiLang(): UiLang {
  if (typeof navigator === "undefined") return "en";
  const tag = (navigator.language || "en").toLowerCase();
  if (tag.startsWith("zh")) return "zh";
  return "en";
}

const COPY = {
  hold: { en: "Hold to talk", zh: "按住說話" },
  release: { en: "Release to send", zh: "放開送出" },
  cam: { en: "Camera", zh: "相機" },
  camOff: { en: "Close camera", zh: "關閉相機" },
  switchCam: { en: "Switch camera", zh: "切換鏡頭" },
  heard: { en: "You said", zh: "你說" },
  micNeeded: {
    en: "Allow the microphone to talk.",
    zh: "請允許麥克風才能說話。",
  },
  greeting: {
    en: "Hi, what can I do for you.",
    zh: "嗨，我能幫你什麼？",
  },
  lost: {
    en: "That didn't go through. Try again.",
    zh: "沒送出，請再試一次。",
  },
  tapStart: { en: "Tap to start", zh: "點一下開始" },
  tapHint: {
    en: "Luma will say hi. Then talk — or say Luma anytime.",
    zh: "Luma 會先打招呼，之後直接說，或再叫一聲 Luma。",
  },
  sayLuma: { en: "Say Luma", zh: "叫一聲 Luma" },
  listeningHint: { en: "I'm listening", zh: "我在聽" },
  type: { en: "Type", zh: "打字" },
  send: { en: "Send", zh: "送出" },
  typePlaceholder: { en: "Type to Luma", zh: "打字給 Luma" },
} as const;

export function t(lang: UiLang, key: keyof typeof COPY): string {
  return COPY[key][lang];
}

export function speechLang(lang: UiLang): string {
  return lang === "zh" ? "zh-TW" : "en-US";
}
