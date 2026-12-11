# LiveLens-AI-Copilot — Technical Handbook

Private second voice for live situations you do not fully understand. It **translates** jargon, **checks** claims against a playbook, and **coaches** one line you can say out loud.

It is a **situation copilot**, not a chatbot and not a lie detector. It never scores truth, lying, scams, or fraud.

![Lyra listening: say Lyra, or hold to talk](./docs/lyra-hud.png)

| | |
| --- | --- |
| Package | `livelens-ai-copilot` `0.1.0` |
| Runtime | Next.js 15 (App Router, Turbopack), React 19, Node API routes |
| Brain | Deterministic pipeline in `src/brain/` plus optional LLM chain |
| UI | HUD: cyan arc-reactor body, say Lyra, camera, type, and hold-to-talk |
| Languages | English and Traditional Chinese (`zh-Hant`). Replies never use Simplified Chinese. |
| First deep pack | Auto repair (22 playbook entries, US / TW / UK / AU price bands) |

Companion product plan: [`PRODUCT_PLAN.md`](./PRODUCT_PLAN.md).  
Jarvis gap analysis and upgrade waves: [`SYSTEM_UPGRADE_PLAN.md`](./SYSTEM_UPGRADE_PLAN.md).

---

## 1. What ships today

The shipped surface is a **browser playground** that already runs the full brain on one `Situation` object.

**Works now**

- Typed turns and hold-to-talk audio (Whisper / Gemini STT, bilingual auto-detect)
- Optional camera frame on a hold (vision OCR + labels)
- Auto-repair playbook scoring without any API key
- Daily-life routing (`general`, `school`, `work`, `health`, `home`, `shopping`, `negotiation`, `social`)
- Timed LLM fallback chain (Gemini → extra Gemini models → OpenAI → extra OpenAI models → local playbook)
- Crude on-device voice print: enroll *your* voice, then tag 你 / 對方
- On-screen HUD + browser TTS, Traditional Chinese or English from the **spoken words**, not only the 繁 / EN chrome toggle

**Not shipped**

- Native Expo app, background mic, earpiece routing
- Streaming / live-Listen STT (chunks are hold-to-talk, not a continuous stream)
- On-device STT as the primary recognizer
- Second vertical playbooks (rent, used car, medical admin)

---

## 2. Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 15 App Router, `next dev --turbopack --hostname 0.0.0.0` |
| UI | React 19, Tailwind CSS 4, IBM Plex Sans / Mono, Fraunces |
| Brain | TypeScript, no GPU, no custom training |
| Tests | Vitest (`npm test`, `npm run eval`) |
| LLM | OpenAI Chat Completions + Whisper; Google Gemini `generateContent` |
| Secrets | `.env` (gitignored). Copy `.env.example`. |

Playbook check and whisper compose **do not need a key**. Keys unlock STT, vision, Jarvis replies for non-playbook chat, and a canonical rewrite of slangy shop speech.

---

## 3. Repository map

```
src/
  app/                    Next.js routes, HUD chrome, globals.css
    api/health            Chain + playbook heartbeat
    api/turn              One Situation turn
    api/transcribe        Audio → transcript
    api/see               Image → OCR / labels / caption
  brain/                  Portable brain (keep UI-free)
    types.ts              Situation, Claim, Whisper, CaptureEvent
    pipeline/             intent → understand → check → whisper → remember
    playbook/auto-repair  22 services, EN + 繁 aliases, regional bands
    parse/                money, playbook match, tactics, spoken language
    llm/                  OpenAI, Gemini, timeout, ModelBroker chain
    domains/detect.ts     Scene cues
    voice/sanitize.ts     Forbidden lie/scam wording
    eval/pipeline.test.ts Golden scenes
  components/             BrainApp, ArcBody
  lib/                    i18n, media recorder, voiceprint, API client
```

The brain is designed so an Expo client can call the same `runTurn` later. Do not put DOM code under `src/brain/`.

---

## 4. Core loop

```
capture (type / hold-to-talk / optional camera frame)
  → perceive (STT language-detect, vision, or typed text)
  → understand (intent, domain, jargon, claims, tactics, speaker)
  → check (playbook + price bands + tactic overlay)
  → whisper (gloss + check + one suggestedAsk)
  → remember (append into one Situation for the visit)
```

User-visible output is always:

1. Plain-language **gloss**
2. **Check** using locked claim states (below)
3. Optional **suggested ask** the user can say out loud
4. **Confidence** `high` | `medium` | `low` — never a fake percent

If a playbook hit exists, Jarvis does **not** override the shop verdict. If Jarvis / enrich times out, the local whisper still returns.

---

## 5. Situation model

The brain is a running **Situation**, not a chat log.

```
Situation
  domain            general | auto_repair | negotiation | shopping |
                    school | work | health | home | social
  locale            language: en | zh
                    region:   US | TW | UK | AU | UNSET
  utterances[]      speaker, text, source (typed | stt | ocr | ask | brief)
  visuals[]         photo / keyframe / invoice / warning_light / part
  terms[]           jargon → plain
  claims[]          state, why, evidence, playbookId, extractedPrice
  tactics[]         urgency | warranty_void | bundling | fear | best_price | while_youre_here
  whispers[]        gloss, check, suggestedAsk, mode
  consent           listenEnabled, storeRawMedia
```

`CaptureEvent` is the only write API:

| `type` | Meaning |
| --- | --- |
| `utterance` | User or other person spoke/typed. Intent is inferred. |
| `text` | Explicit listen/ask with a mode. |
| `perception` | Transcript plus optional visual. |
| `brief` | Pre-visit hint (service + mileage). |
| `debrief` | Summarize the visit so far. |

Speaker: `user` | `other` | `unknown`. If `speaker === "other"`, the turn is forced to **listen** (claim-check), even when the transcript is a question.

---

## 6. Locked claim language

Use **only** these states. The voice sanitizer strips lie/scam wording before TTS.

| State | Meaning |
| --- | --- |
| `typical` | Matches playbook / price band / usual practice |
| `unusual` | Possible, off-pattern; ask a question |
| `contradicted` | Conflicts with spec, photo, or earlier claim |
| `unverifiable` | Opinion, private cost, or no source |
| `pressure_tactic` | Urgency, warranty-void, fear without evidence |

Never: lying, liar, scam, fraud, truth meter, polygraph.

---

## 7. Auto-repair playbook

22 entries in `src/brain/playbook/auto-repair.ts`. Match uses English `aliases` and Traditional/Simplified `zhAliases`. Price bands are regional; LLM-only price guesses stay low confidence.

| id | Safety class |
| --- | --- |
| `brake_pads_and_rotors`, `brake_pads`, `brake_rotors` | safety_critical |
| `tires`, `timing_belt`, `cv_axle`, `control_arm`, `strut_shock` | safety_critical / maintenance |
| `oil_change`, `spark_plugs`, `battery`, `alternator`, `alignment`, `serpentine_belt` | maintenance |
| `o2_sensor_cel` | inspection |
| `cabin_filter`, `engine_air_filter`, `fuel_induction`, `brake_flush`, `transmission_flush`, `coolant_flush`, `ac_recharge` | optional / upsell |

Playbook scoring still runs when an LLM is present. The model must not replace a pads+rotors verdict with a vibe.

---

## 8. Language

Two-language support means **recognition and reply**, not only UI chrome.

1. STT does **not** send a locked `language` field. Whisper/Gemini may hear English, 繁體中文, or mixed.
2. `detectSpokenLanguage` counts Han vs Latin letters. A 繁 UI toggle does not force Chinese if the transcript is English.
3. Replies follow `situation.locale.language`. Chinese replies are Traditional (`zh-Hant`).
4. The 繁 / EN buttons only change HUD copy. Browser TTS follows the **turn language**.

---

## 9. Speaker ID

Whisper has no diarization. The client keeps a **spectrum fingerprint** in `localStorage` (`livelens_ai_copilot_voice_print`).

1. Optional enroll: hold **Hold to save my voice**.
2. Each later hold averages FFT bins and cosine-compares to the enrolled print.
3. Thresholds (tune in `src/lib/voiceprint.ts`): ≥ 0.9 → `user`, ≤ 0.78 → `other`, else `unknown`.
4. UI shows 你 / 對方 / 無法判斷. **這是我** / **這是對方** re-runs the last clip and can save the print.
5. Typed text is always `user`.

This is a coarse same-mic heuristic, not forensic voice ID.

---

## 10. LLM fallback chain

`ModelBroker` (`src/brain/llm/chain.ts`) walks a list of models. Each step has a hard timeout. On timeout the fetch is **aborted** and the next step starts.

**Chat / vision order**

1. `GEMINI_MODEL` (default `gemini-2.0-flash`)
2. `GEMINI_FALLBACK_MODELS` (comma-separated)
3. `OPENAI_MODEL` (default `gpt-4o-mini`) — only after every Gemini model fails or times out
4. `OPENAI_FALLBACK_MODELS`

**Transcription order**

1. Gemini chat models (audio in `generateContent`)
2. Extra `GEMINI_FALLBACK_MODELS`
3. `OPENAI_TRANSCRIBE_MODEL` (default `whisper-1`) — only after all Gemini STT attempts fail
4. `OPENAI_TRANSCRIBE_FALLBACK_MODELS`

| Env | Default | Role |
| --- | --- | --- |
| `LLM_TIMEOUT_MS` | 8000 | Chat / Jarvis / canonical line |
| `LLM_TIMEOUT_STT_MS` | 20000 | Transcription |
| `LLM_TIMEOUT_VISION_MS` | 12000 | Photo |

Empty or error responses also skip to the next model. If the whole chain fails:

- `/api/turn` still returns a playbook whisper (`provider: "playbook"`)
- `/api/transcribe` and `/api/see` return **504**

`GET /api/health` reports the live chain and timeouts. `provider` on turn/transcribe/see is `vendor:model` of the winner.

---

## 11. HTTP API

All routes: `runtime = "nodejs"`, `maxDuration = 60`.

### `GET /api/health`

```json
{
  "ok": true,
  "brain": "LiveLens-AI-Copilot",
  "playbookEntries": 22,
  "llm": "chain",
  "chain": {
    "chat": ["gemini:gemini-2.0-flash", "openai:gpt-4o-mini"],
    "transcribe": ["gemini:gemini-2.0-flash", "openai:whisper-1"],
    "vision": ["gemini:gemini-2.0-flash", "openai:gpt-4o-mini"],
    "timeoutMs": { "chat": 8000, "stt": 20000, "vision": 12000 }
  }
}
```

`llm` is `chain` when both vendors have keys, else `openai`, `gemini`, or `none`.

### `POST /api/turn`

Body: `{ situation, event }` where `event` is a `CaptureEvent`.

Response: `{ situation, whisper, gloss, provider }`.

The client must send the **updated `situation` back** on the next turn. There is no server-side session store yet.

Example:

```json
{
  "situation": null,
  "event": {
    "type": "utterance",
    "text": "Pads and rotors, $890, you cannot drive this.",
    "hints": { "language": "en-US", "timeZone": "America/New_York" }
  }
}
```

### `POST /api/transcribe`

`multipart/form-data` field `file` (webm / mp4 / wav / mp3).

Success: `{ transcript, language?, provider }`.  
No keys: **503**. All models failed: **504**.

### `POST /api/see`

`multipart/form-data` field `file` (jpeg/png).

Success: `{ ocrText, labels, caption, kind, provider }`.  
`kind`: `photo` | `invoice` | `warning_light` | `part` | `keyframe`.

---

## 12. Client UI

`BrainApp` is the only screen after optional mic/camera permission.

| Element | Role |
| --- | --- |
| Orange **ArcBody** | AI body (not a button). HUD rings, STANDBY / LISTENING / COMPUTING / SPEAKING |
| Hex **HOLD TO TALK** | Press-and-hold capture. Release sends STT → `/api/turn` |
| Type field | Same pipeline, `speaker: user`, `source: typed` |
| 繁 / EN | HUD chrome only |
| Camera PIP | If allowed, a frame may ride with a hold |

Mic and camera are optional. Without a key, hold-to-talk cannot transcribe; typing still works.

Dev CORS / origin: `next.config.ts` `allowedDevOrigins` includes the Tailscale hostname pattern so a phone on the tailnet can load the HUD. Mic/camera need **HTTPS**. A typical pattern is Tailscale Serve on a dedicated port (do not steal an existing `:443` mapping).

---

## 13. Configuration

Copy `.env.example` to `.env` (loaded by `next dev`). Never commit keys.

```
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
GEMINI_FALLBACK_MODELS=

OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
OPENAI_FALLBACK_MODELS=
OPENAI_TRANSCRIBE_MODEL=whisper-1
OPENAI_TRANSCRIBE_FALLBACK_MODELS=

LLM_TIMEOUT_MS=8000
LLM_TIMEOUT_STT_MS=20000
LLM_TIMEOUT_VISION_MS=12000
```

Restart `next dev` after changing env so the chain rebuilds.

---

## 14. Local development

```bash
npm install
cp .env.example .env    # fill at least one key for voice/vision
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Health: [http://127.0.0.1:3000/api/health](http://127.0.0.1:3000/api/health).

| Script | What it does |
| --- | --- |
| `npm test` | Vitest: playbook goldens, language, voiceprint, LLM chain |
| `npm run eval` | Pipeline eval folder only |
| `npm run test:watch` | Watch mode |
| `npm run dev` | Turbopack on `0.0.0.0:3000` |
| `npm run build` | Production build |
| `npm run lint` | ESLint |

Quick shop check without the UI: `POST /api/turn` with the pads+rotors utterance above. Expect `claims[0].state === "unusual"` and no word `lying`.

---

## 15. Tests and eval

Golden rules live in `src/brain/eval/pipeline.test.ts`:

- High pads+rotors quote → `unusual`, not a lie
- Warranty-void flush → `pressure_tactic`
- “Best price” → `unverifiable` opinion
- Safety ask “Can I drive home?” must not tell the user to ignore a failed safety part
- Taiwan 元 quotes select TW bands and `language: zh`
- English speech stays English even if the UI hint is `zh-TW`
- `speaker: "other"` forces listen
- Jarvis/enrich throw → local whisper still returns

LLM chain tests (`src/brain/llm/chain.test.ts`) cover timeout abort, error skip, empty-response skip, and Gemini-before-OpenAI ordering.

---

## 16. Safety and privacy

- Private output only (on-screen HUD + device TTS). Do not play analysis on speakerphone by default.
- Recording other people may require consent. The start screen is optional mic/camera; pause by not holding talk.
- Raw audio is not stored on the server. Voice prints stay in the browser `localStorage`.
- `src/brain/voice/sanitize.ts` rewrites scam/lie phrasing before it is spoken.
- Health/medical: no diagnosis. Mechanical: never override a real safety warning.
- No training on user visits.

---

## 17. Adding a playbook entry

1. Append an object to `AUTO_REPAIR_PLAYBOOK` with `id`, `aliases`, `zhAliases`, `safetyClass`, `gloss`, `whenTypical`, `whenUnusual`, `suggestedAsks`, `priceBands`, `specificity`.
2. Higher `specificity` wins when two entries match the same sentence (pads+rotors beats pads).
3. Add a Vitest case that asserts state + forbidden-language.
4. Do not teach the LLM a new verdict that bypasses `checkClaims`.
