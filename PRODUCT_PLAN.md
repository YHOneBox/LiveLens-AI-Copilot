# LiveLens-AI-Copilot — Product and Architecture Record

**Status:** Phase 1–2 **shipped** as a Next.js HUD playground. The portable brain (`src/brain`) runs text, hold-to-talk, photo frames, bilingual STT, speaker tagging, and a timed LLM fallback chain. Live streaming Listen, Expo earpiece, and a second vertical playbook are still later phases.

**North star:** A private second voice during conversations you do not fully understand. It translates jargon, checks claims against domain knowledge, and answers whispered questions in near real time.

This file is the **plan of record** plus the **as-built** architecture. Implementation details and APIs live in [`README.md`](./README.md). How this product should grow toward movie Jarvis (and what never to copy) lives in [`SYSTEM_UPGRADE_PLAN.md`](./SYSTEM_UPGRADE_PLAN.md). Do not weaken the locked trust language in §8.

---

## 1. Problem

In car-care visits, negotiations, class, clinics, and other professional conversations, the other person has the vocabulary, the parts, and the price list. You often do not. You hear fluent explanations and cannot tell:

- what the words actually mean
- whether the recommended work is necessary
- whether the price is typical
- what to ask next without looking inexperienced

The failure is not “we need a chatbot.” The failure is **asymmetric information in a live social setting**, under time pressure, with money (or status, or health admin) on the line.

## 2. Product definition

**LiveLens-AI-Copilot is a situation copilot**, not a general assistant and not a lie detector.

It sits in your ear (and on-screen) and does three jobs:

1. **Translate** — turn professional speech into plain language.
2. **Check** — extract claims, score them against domain knowledge, and flag what is typical, unusual, or unverifiable.
3. **Coach** — answer private questions and give one short line the user can actually say out loud.

The feeling: you are still in the conversation, but you are no longer alone in it.

The **body** of the AI in the playground is the orange HUD core (arc-reactor / Jarvis rings). It is not a button. Hold-to-talk is a separate control.

## 3. What this is not

This product must **never** claim it can detect lying from voice, face, or micro-expressions.

Academic and forensic consensus is clear: there is no reliable real-time lie detector from tone, hesitation, eye contact, or video. Shipping that promise would be scientifically false, create false confidence, and create legal risk.

**Honest substitute:** claim verification + tactic spotting.

| Other person says | Brain should say | Brain must not say |
| --- | --- | --- |
| “Pads and rotors, $890, you cannot drive this.” | “Pads + rotors is a real repair if wear is that bad. $890 is high for economy parts. Typical range ~$250–500. Ask to see pad thickness.” | “He is lying.” |
| “This flush is required or the warranty is void.” | “Many shops pitch flushes as required. Manufacturer schedule usually does not. Ask which warranty document says that.” | “Scam confirmed.” |
| “I gave you my best price.” | “Unverifiable. Opinion, not a checkable fact.” | “Truth.” |

Every alert must include **why**, **confidence**, and **what to do next**. If evidence is weak, say unverifiable.

Voice output is sanitized (`src/brain/voice/sanitize.ts`) so model slips cannot say liar / scam / fraud.

## 4. Primary user and scenes

**Primary user:** a young or non-expert person facing a professional conversation (first car, first repair bill, first negotiation, first landlord talk).

**Product shape:** daily-life Jarvis — any scene, any hour.

**First deep pack:** car care / auto shop. Twenty-two playbook rows with US / Taiwan / UK / Australia bands. This is the only pack that can say “typical price” with medium+ confidence.

Later verticals reuse the same engine and Situation object:

- used-car buying
- rent / deposits
- phone and insurance plans
- medical **admin** (estimates, not diagnosis)

Do not start a second deep pack until auto-shop eval stays green.

Domain cues already route everyday scenes (`school`, `work`, `health`, `home`, `shopping`, `negotiation`, `social`, `general`) so Jarvis can answer dinner / class / landlord questions without pretending they are a brake job.

## 5. Modes

One brain, five modes. All share one **Situation**.

| Mode | Shipped? | Behavior |
| --- | --- | --- |
| **Brief** | yes (inferred from speech, or `CaptureEvent.brief`) | On the way in: service + mileage, common upsells |
| **Listen** | yes (hold clip or typed overheard; not streaming) | Extract claims/tactics, whisper a check |
| **Ask** | yes (hold-to-talk or type) | Private question → short spoken + on-screen line |
| **See** | yes (optional camera frame with a hold) | OCR + labels + caption into the same Situation |
| **Debrief** | yes (`CaptureEvent.debrief` or “summarize / 总结 / 复盘”) | Visit recap, no new lie language |

**Live streaming Listen is the destination.** Ask + See on hold-to-talk / typed input is the working product. Continuous mic has legal, latency, and UX risk; those wait until the brain already works on transcripts and photos.

Intent is inferred from the utterance. The user does not pick Listen vs Ask. `speaker: other` always Listen.

## 6. Core loop

```
capture (voice / photo / typed)
  → perceive (STT, speakers, text-in-image, objects)
  → understand (jargon, claims, pressure tactics, domain)
  → check (playbook + prices + manuals)
  → whisper (≤2 sentences + 1 suggested question)
  → remember (situation memory for this visit)
```

User-visible output:

1. Plain-language meaning (`gloss`)
2. Verdict on checkable claims (`typical` / `unusual` / `contradicted` / `unverifiable` / `pressure_tactic`)
3. Confidence `high` | `medium` | `low`
4. One next question the user can say (`suggestedAsk`)

## 7. Inputs and real-time bar

| Input | Playground now | Next | Later |
| --- | --- | --- | --- |
| Typed quote / pasted text | yes | — | — |
| Hold-to-talk (EN / 繁 / mixed) | yes | — | — |
| Photo / camera frame | yes | — | — |
| Recorded clip as one hold | yes | longer offline Listen | — |
| Live conversation mic | — | streaming STT | — |
| Short video (≤15s, keyframes + audio) | helper exists (`sampleVideoFrames`) | wired See | — |
| Continuous video overlay | — | — | glasses / HUD |

**Real-time means “first useful whisper as soon as a claim lands,” not “full analysis of every video frame.”**

Latency budget for a live whisper (p50 targets):

| Stage | Budget |
| --- | --- |
| Voice activity + partial transcript | 300 ms |
| Jargon gloss (fast model) | +800 ms |
| Claim check vs playbook | +1.5–2.5 s |
| First TTS audio | start by ~2.0 s |
| Photo / invoice check | 2–5 s |
| Video | audio + ~1 fps keyframes |

**As-built timeout (playground):** each **model** in the chain is capped (`LLM_TIMEOUT_MS` 8s chat, 12s vision, 20s STT). On timeout the next model starts. The playbook path does not wait on Jarvis. This is not yet the 2s earpiece budget; it is how the pipeline stays solid when a vendor hangs.

If a check will take longer than ~3 s in live Listen, speak the gloss first and follow with the check. Never wait for a perfect answer before saying something useful.

## 8. Trust language (locked)

Do not expose a “truth / lie” meter.

Use only these claim states:

- **Typical** — matches playbook / price band / manufacturer guidance
- **Unusual** — possible but off-pattern; ask a question
- **Contradicted** — conflicts with a known spec, photo, or earlier statement
- **Unverifiable** — opinion, private cost, or no source
- **Pressure tactic** — urgency, warranty-void, “I wouldn’t drive it” without evidence

Confidence is **high / medium / low**, never a fake 97% lie score.

## 9. Privacy, consent, law

Live Listen records other people’s voices. That is restricted in many places (two-party consent jurisdictions, workplaces, some countries).

Rules:

- Default output is **private** (device TTS / on-screen HUD), never a speakerphone dump of the analysis.
- Raw audio is **not stored** on the server. Voice prints stay in browser `localStorage`.
- Mic and camera start **off**. The user can skip both and only type.
- Cloud STT/vision is ephemeral where the vendor allows it. No training on visits by default.
- Before a future streaming Listen starts, the UI must state that the other person may need to know, and offer a **one-tap pause**.

This is a product constraint, not a footnote.

## 10. Situation data model

The brain is a running **Situation**, not a chat log with extra steps. Canonical types: `src/brain/types.ts`.

```
Situation
  domain: auto_repair | general | school | work | health | home | shopping | negotiation | social
  locale: language (en | zh) + region (US | TW | UK | AU | UNSET)
  utterances[]     speaker (user | other | unknown), text, source, time
  visuals[]        photo / keyframe, OCR, labels
  terms[]          jargon → plain meaning
  claims[]         text, checkability, state, evidence, confidence, playbookId
  tactics[]        urgency, bundling, warranty-void, fear, best_price, while_youre_here
  suggested_asks[] one-liners the user can speak
  whispers[]       gloss, check, suggestedAsk, mode
  decisions[]      what the user already agreed to
  open_questions[]
  consent          listenEnabled, storeRawMedia
```

There is **no server session store**. The client posts the last `situation` with every `/api/turn`. Chat is a view on this object. Listen and See write into it. Debrief reads it.

## 11. Domain brain (auto shop)

Ship with a curated playbook, not a naked LLM:

- Common services vs common upsells
- Safety-critical vs optional vs inspection-only
- Price bands by region (inferred from 元 / `$` / timezone, or left `UNSET`)
- “Show me” requests (pad thickness, leak, code reader)
- Script library: polite questions that do not escalate conflict

The model reasons **over the playbook**. The playbook is the source of “typical.” LLM-only price guesses are **low confidence**. A playbook hit **blocks** Jarvis from replacing the whisper.

Entries (22): `brake_pads_and_rotors`, `brake_pads`, `brake_rotors`, `brake_flush`, `cabin_filter`, `engine_air_filter`, `fuel_induction`, `transmission_flush`, `coolant_flush`, `spark_plugs`, `battery`, `alternator`, `timing_belt`, `oil_change`, `alignment`, `tires`, `control_arm`, `cv_axle`, `o2_sensor_cel`, `ac_recharge`, `strut_shock`, `serpentine_belt`.

## 12. Architecture (as-built → product)

### As-built (Phase 1–2 playground)

```
Browser HUD (Next.js)
  ArcBody (display only)
  Hold-to-talk → MediaRecorder + FFT voiceprint
  Optional camera frame
  Browser speechSynthesis TTS
        │  JSON situation + event  /  multipart audio|image
        ▼
Next.js Route Handlers (nodejs, 60s)
  /api/turn         runTurn + ModelBroker
  /api/transcribe   STT chain
  /api/see          vision chain
  /api/health       chain inventory
        │
        ├─ ModelBroker (timeout + abort + next model)
        │    Gemini first (GEMINI_MODEL, then GEMINI_FALLBACK_MODELS)
        │    OpenAI only after every Gemini model fails (chat / Whisper)
        ├─ Deterministic pipeline
        │    intent, understand, check, whisper, remember
        └─ AUTO_REPAIR_PLAYBOOK
        │
        ▼
Whisper { gloss, check, suggestedAsk, confidence, mode }
```

**Client today:** Next.js web HUD so the pipeline is testable in a browser and on a phone via Tailscale HTTPS. A PWA cannot be the final live-Listen product (background mic and earpiece routing are weak).

**Client target:** Expo / React Native for iOS and Android (mic, camera, earpiece). Same `runTurn` package.

**Models:** no custom training. Fast chat model for gloss/ask; same chain for vision; Whisper (then Gemini audio) for STT. Prefer a model that can take an image plus transcript in one See call.

**Video:** never send a continuous HD stream. Sample keyframes (~1 fps) plus audio. Full-video understanding is out of scope until Listen is stable.

**Fallback (locked for the playground):** Gemini is primary. If model *n* hits `LLM_TIMEOUT_*` or errors, abort and start model *n+1*. OpenAI runs only after **all** Gemini models in the list have failed. If the chain is empty or exhausted, the playbook whisper still ships. Shop scoring is never skipped because an LLM is present.

## 13. Build sequence

### Phase 0 — Lock

Trust language, first vertical, MVP cut. **Done.**

### Phase 1 — Domain brain on text — **done**

- Situation object + claim schema
- Auto-repair playbook (English + Traditional Chinese aliases)
- Input: utterance / typed quote
- Output: gloss, claims, suggested asks
- Eval: Vitest golden scenes (pads $890, warranty-void, best-price, drive-home safety, Taiwan 元, school/home routing)

**Exit met:** on a written mechanic pitch, the product produces a useful whisper a non-expert would trust.

### Phase 2 — Ask + See — **done in playground**

- Hold-to-talk in / short TTS out
- Photo frame of invoice / scene
- Same Situation object, multimodal
- Bilingual STT; speaker enroll; Iron Man HUD body vs talk control
- Timed multi-model fallback

**Exit (playground):** user can photograph a quote (or type it) and ask “is this fair?” in one turn. Native 10-second earpiece UX is Expo work.

### Phase 3 — Offline Listen

- Longer recorded audio/video of a visit
- Better diarization than FFT fingerprints
- Incremental claims + debrief summary

**Exit:** a 3-minute shop clip yields a timeline of claims and a debrief.

### Phase 4 — Live Listen

- Streaming STT, split gloss vs check, earpiece TTS
- Consent + pause, no raw-audio retention by default
- Latency instrumentation against the budget in §7

**Exit:** during a simulated live conversation, first gloss < 2 s after a claim, check follows without blocking.

### Phase 5 — Harden and expand

- Expo app as the real client
- On-device STT where quality allows
- Region-specific price bands with user-set city
- Second vertical only after auto-shop eval stays green

## 14. Evaluation (what “good” means)

Do not use “accuracy at detecting lies.”

Use:

- **Gloss usefulness:** can a non-expert explain the issue after hearing the whisper?
- **Claim precision:** of items marked unusual/contradicted, how often is that fair?
- **Unknown rate:** the system is willing to say unverifiable instead of guessing
- **Suggested-ask quality:** would you actually say that sentence in a shop?
- **Latency:** p50 / p95 against the budget; chain timeout must not block playbook
- **Harm:** never invent a medical/mechanical certainty; never tell the user to ignore a real safety warning
- **Language:** English stays English; Chinese replies are 繁體, never Simplified
- **Fallback:** a hung primary model still yields a whisper from the next model or the playbook

Commands: `npm test` (full), `npm run eval` (pipeline goldens).

## 15. Risks

| Risk | Mitigation |
| --- | --- |
| Fake lie detection | Locked language; sanitizer; no truth meter in UI |
| Bad mechanical advice | Playbook + never override a safety warning |
| Illegal recording | Optional mic, private TTS, future pause control |
| Latency too high to help live | Two-stage whisper (later); per-model timeout + fallback (now) |
| LLM hallucinated prices | Price bands in playbook; low confidence otherwise |
| Primary model hang | Abort + next vendor/model; local whisper if chain dies |
| Social awkwardness | HUD is the body; talk is a separate hold; short phrases |
| Scope explosion | Auto shop is the only deep pack until eval is green |
| Weak speaker ID | Enroll + correct-speaker buttons; typed = user; unknown ≠ other |

## 16. Locked decisions

Treat these as accepted unless you explicitly change them:

1. **First deep pack:** car care / auto shop. The product is a daily companion; auto is the first expert playbook, not a cage.
2. **Product type:** situation copilot (translate, check, coach). Not a polygraph.
3. **Platform:** Expo mobile app is the real product. The Next.js HUD is the current playground (text, hold-to-talk, photo), not the final live-Listen client.
4. **Output:** private (TTS + HUD). Max two sentences + one suggested ask. The orange core is the AI **body**, not the talk button.
5. **MVP cut:** Phase 1–2 (text/voice ask + photo) **shipped** on web. Live mic is Phase 4.
6. **Video:** keyframes + audio, not continuous video AI, until Phase 4 is stable.
7. **Languages:** English and Traditional Chinese in the same schemas. STT auto-detects. Never Simplified in replies.
8. **Models:** API models + curated playbook. No custom training in v1. Gemini is first; OpenAI is the fallback after every Gemini model fails. Timed fallback is required so a hung model cannot freeze the visit.
9. **Storage:** situation lives on the client between turns; raw audio off by default; voice print is local-only.
10. **Playbook priority:** auto-shop hits are scored by the checker, not by Jarvis.

## 17. Open only if you want to override

- Default city for the first price band when `region` is `UNSET`.
- Voice personality (calm coach vs clipped analyst). Default: calm, short, non-confrontational Jarvis.
- Speaker-ID vendor (keep local FFT vs paid diarization in Phase 3).
- Extra fallback model IDs in `.env` (see README §10).

When these stay accepted, new work starts at Phase 3 (offline Listen) or Expo packaging — not a rewrite of the claim language or the playbook checker.
