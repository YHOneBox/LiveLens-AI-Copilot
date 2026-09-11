export type UiLang = "en" | "zh";

export function detectUiLang(): UiLang {
  if (typeof navigator === "undefined") return "en";
  const tag = (navigator.language || "en").toLowerCase();
  if (tag.startsWith("zh")) return "zh";
  return "en";
}

const COPY = {
  title: { en: "ur_AI_Brain", zh: "ur_AI_Brain" },
  permLead: {
    en: "Before we start, you can turn on the microphone and camera. Both are optional.",
    zh: "開始前可開啟麥克風與相機，都可以選擇不開。",
  },
  mic: { en: "Microphone", zh: "麥克風" },
  cam: { en: "Camera", zh: "相機" },
  allow: { en: "Allow", zh: "允許" },
  skip: { en: "Not now", zh: "先不用" },
  on: { en: "On", zh: "已開" },
  start: { en: "Start", zh: "開始" },
  hold: { en: "Hold to talk", zh: "按住說話" },
  release: { en: "Release to send", zh: "放開送出" },
  hudIdle: { en: "STANDBY", zh: "待機" },
  hudListen: { en: "LISTENING", zh: "聆聽" },
  hudThink: { en: "COMPUTING", zh: "運算" },
  hudSpeak: { en: "SPEAKING", zh: "發話" },
  type: { en: "Type here", zh: "在這裡打字" },
  listening: { en: "Listening…", zh: "正在聽…" },
  thinking: { en: "Thinking…", zh: "思考中…" },
  speaking: { en: "Speaking…", zh: "正在說…" },
  here: {
    en: "I'm here.",
    zh: "我在。",
  },
  hint: {
    en: "Hold the talk control to speak. Release to send. Or type below.",
    zh: "按住說話鍵說話，放開就送出。也可以在下方打字。",
  },
  micNeeded: {
    en: "Microphone is off. Allow it, or type.",
    zh: "麥克風未開啟。請允許，或改用打字。",
  },
  lost: {
    en: "I lost that. Try again.",
    zh: "沒收到，請再試一次。",
  },
  say: { en: "You could say", zh: "你可以說" },
  you: { en: "You", zh: "你" },
  them: { en: "The other person", zh: "對方" },
  enroll: {
    en: "Hold and say anything so I know your voice. Optional.",
    zh: "按住並說一句話，讓我記住你的聲音（可不做）。",
  },
  enrolled: { en: "Voice saved as you", zh: "已記住你的聲音" },
  enrollHold: { en: "Hold to save my voice", zh: "按住登記我的聲音" },
  who: { en: "Heard from", zh: "這句是" },
  unknown: { en: "Not sure who", zh: "無法判斷是誰" },
  wasMe: { en: "This was me", zh: "這是我" },
  wasThem: { en: "This was them", zh: "這是對方" },
  voiceHint: {
    en: "Save your voice so I can tell you from the other person.",
    zh: "先登記你的聲音，之後才能分辨是你還是對方在說話。",
  },
} as const;

export function t(lang: UiLang, key: keyof typeof COPY): string {
  return COPY[key][lang];
}

export function speechLang(lang: UiLang): string {
  return lang === "zh" ? "zh-TW" : "en-US";
}
