# LiveLens-AI-Copilot × Jarvis — Upgrade Plan

**Status:** plan of record for how this product grows toward a *daily-life* Jarvis.  
**Does not replace:** [`PRODUCT_PLAN.md`](./PRODUCT_PLAN.md) (trust language, playbook, claim states) or [`README.md`](./README.md) (as-built APIs).

Movie Jarvis is a mansion OS, a lab partner, and a flight computer. We are a **private second voice in the user’s pocket**. The upgrade path copies Jarvis’s *jobs* (always with you, sees what you see, checks before you agree, speaks one useful line) — not the MCU power fantasy (suits, satellites, weapons, god-mode AGI).

---

## 1. What movie Jarvis actually is

In *Iron Man* / *Avengers*, J.A.R.V.I.S. is not a chatbot you open. It is an **environment**:

| Job | What Tony gets |
| --- | --- |
| Presence | Always on. “Jarvis?” is enough. No hold-to-talk. |
| Body | A holographic *being* — wireframe globe / face in the lab, HUD in the helmet, not a website with menus. |
| Sight | Every camera Tony has: workshop, suit, satellite, medical scan. Overlays *on* the world. |
| Hearing | Room audio + comms. Knows who is speaking. |
| Memory | Years of Tony: projects, injuries, Pepper, who is allowed in the house. |
| Agency | Turns on lights, flies the suit, runs CAD, warns before Tony kills himself. |
| Personality | Dry, loyal, slightly sarcastic. Can refuse. Speaks first when it matters. |
| Trust | Private to Tony. Does not lecture the room. Helmet HUD is for *his* eyes. |

The feeling we want: **you are still in the room, but you are not alone in it.**  
The feeling we do **not** want: a public loudspeaker, a lie detector, or an AI that runs your life without asking.

---

## 2. Where we are (honest)

Shipped playground (Next.js HUD, 2026-09):

| Layer | Today |
| --- | --- |
| Body | Cyan holographic sphere (rings, wireframe globe, STANDBY / LISTENING / COMPUTING / SPEAKING). Not a button. |
| Talk | Hold-to-talk. Release sends one clip. Not always-on. |
| Sight | Camera permission on load. Preview + switch lens. One frame sent with a hold. |
| Reply | On-screen text + browser TTS. Shows “you said …” plus the whisper. |
| Brain | `Situation` object, auto-repair playbook (22 entries), domain cues for daily life. |
| Models | Gemini first, then Gemini fallbacks, then OpenAI, then local playbook. Hard timeouts. |
| Language | Hears English and 繁體中文. No language toggle in the UI. Replies follow the speech. |
| Speaker | Crude FFT voice print in `localStorage`. Not diarization. |
| Client | Browser tab. No earpiece, no background mic, no home control. |

This is **Ask + See**. Movie Jarvis is **Live Listen + overlay + memory + agency**.

---

## 3. Gap map — Jarvis vs LiveLens-AI-Copilot

Legend: **Have** (good enough to ship) · **Thin** (exists, not Jarvis-grade) · **Missing**.

| Jarvis capability | Movie bar | Us now | Gap |
| --- | --- | --- | --- |
| Wake / always listen | “Jarvis?” from across the lab | Hold a button | **Missing** — largest UX gap |
| Latency | Gloss in the helmet as Tony speaks | 2–20s per model + STT | **Thin** — chain helps hangs, not “in the ear now” |
| Body | 3D hologram, helmet HUD, presence | 2D SVG globe | **Thin** — look is closer; not volumetric |
| Overlay on reality | Schematics on the object | Separate camera panel | **Missing** |
| Continuous vision | Workshop cameras always feeding | One still per hold | **Missing** |
| Who is speaking | Knows Tony vs others | FFT cosine | **Thin** |
| Long memory | Years, projects, people | One `Situation` in the tab | **Missing** |
| Proactive | Speaks first (“incoming”) | Only answers a turn | **Missing** |
| Hands | Lights, suit, CAD, locks | None | **Missing** (and mostly out of scope) |
| Voice | Distinct, calm, British-coded | OS `speechSynthesis` | **Thin** |
| Personality | Wit + refusal | Short coach; playbook-locked | **Thin** — keep short; add tone, not chatter |
| Privacy | Helmet / lab, not the party | HUD + TTS in the browser | **Thin** — speakerphone risk on phones |
| Bilingual life | English-centric MCU | EN + 繁體 STT/reply | **Have** — keep; never Simplified |
| Domain depth | Suit + lab + medicine | Auto shop deep; other scenes shallow | **Thin** |
| Failover | “Rebooting” / Friday | Gemini → OpenAI → playbook | **Have** |
| Trust / ethics | Loyal, not a polygraph | Locked claim language | **Have** — do not “upgrade” into lie detection |

**Copy these from Jarvis:** presence, brevity, overlay, memory of *this visit and this user*, private output, speak-when-useful.  
**Do not copy:** weapons, satellite takeover, medical diagnosis, Ultron-class autonomy, truth meters.

---

## 4. Target product (the upgrade north star)

**Name in the user’s head:** “my Jarvis.”  
**What it is:** a pocket copilot that watches *with* them, not a Stark mansion.

When the upgrade is done, a session feels like this:

1. Phone in pocket or HUD on screen. Mic is live (with consent). Camera optional.
2. They do not press Hold unless they want a private question. Overheard speech still lands as claims.
3. The body reacts (listen / think / speak) without chrome.
4. First useful line in the ear in ~2s after a claim. Check follows.
5. It remembers this visit and, later, this user — not the whole internet.
6. It never calls anyone a liar. It still says typical / unusual / unverifiable / pressure.

Same three jobs as today: **translate, check, coach.** Jarvis-grade *delivery*, not a new product category.

---

## 5. Upgrade waves

Do not skip waves. Each wave has an exit you can feel in one sitting.

### Wave 0 — Keep the floor (already shipping)

Do not regress:

- Playbook still beats Jarvis-the-LLM on auto-shop claims.
- Gemini-first chain, timeouts, playbook last resort.
- Claim language locked. Sanitizer on.
- Body is the AI; talk and camera are the only controls.
- No language switcher. Speech decides EN vs 繁體.

### Wave 1 — Presence (Jarvis in the room)

**Jarvis gap:** hold-to-talk is the opposite of “always with you.”

| Work | Outcome |
| --- | --- |
| Streaming STT (chunked, not one blob) | Words appear as they are said |
| Voice-activity + wake (“Jarvis” / “腦” / tap) | Hands-free; Hold remains for *private ask* |
| Split whisper: gloss first, check second | First audio < ~2s p50 |
| Earpiece / media session routing | Private, not speakerphone |
| Consent + one-tap pause | Legal and social safety |

**Exit:** during a 3-minute fake shop talk, the HUD updates without holding the button, and pause actually stops capture.

**Stack hint:** Expo or a PWA with persistent mic is required for real presence. The browser playground can prototype streaming STT first.

### Wave 2 — Body and HUD (looks like the lab)

**Jarvis gap:** the globe is a poster of a hologram, not a hologram.

| Work | Outcome |
| --- | --- |
| WebGL / Three body: volumetric glow, flicker, depth | Feels like a *thing in space*, not a flat SVG |
| Helmet-lite overlay: heard line + whisper docked to the body | No extra panels, no menus |
| Camera as *see-through*: AR labels on the quote/part (phone) | Sight is on the object, not a PIP TV |
| Distinct TTS voice (one EN, one 繁體) | Sounds like the same being every time |
| Motion tied to phase (listen = scan, think = dim, speak = pulse) | Body *is* the status |

**Exit:** a still photo of the screen reads as “that’s a Jarvis,” and a stranger needs no tutorial.

### Wave 3 — Sight and speakers (workshop cameras, cheap)

**Jarvis gap:** one JPEG per hold; FFT “who spoke.”

| Work | Outcome |
| --- | --- |
| 1 fps keyframes while camera is open (not HD stream) | See mode is continuous-enough |
| On-device or vendor diarization | 你 vs 對方 without enroll ritual |
| OCR on the live frame when a number/part is visible | Invoice text without “take a picture” |
| Scene lock: once `auto_repair` / `school` / `home`, stay there | Less domain thrash |

**Exit:** pointing the camera at a printed quote while someone talks yields a claim + a price check without a second gesture.

### Wave 4 — Memory (Jarvis knows Tony)

**Jarvis gap:** refresh loses the visit; no user over time.

| Work | Outcome |
| --- | --- |
| Durable `Situation` (IndexedDB / account) | Same visit after reload |
| User profile: region, language mix, “I drive a 2014 Civic” | Price bands and gloss get personal |
| Visit log: debrief you can send to a parent / second shop | Wave 4 of the original plan, done properly |
| Optional people tags (“mechanic”, “landlord”) — not face surveillance | Better speaker roles without a face database |

**Exit:** yesterday’s shop claims are still there this morning; the whisper refers to them.

Raw audio stays off by default. Memory is summaries and claims, not a wiretap archive.

### Wave 5 — Initiative (Jarvis speaks first)

**Jarvis gap:** we only answer.

| Work | Outcome |
| --- | --- |
| Trigger rules: new claim, price vs band, pressure tactic, silence after a question | A *push* whisper, still ≤2 sentences |
| “Not now” / density cap | Does not nag |
| Brief on the way: calendar or “I’m heading to the shop” | Movie pre-battle briefing, pocket-sized |

**Exit:** in a scripted pitch, the user did not ask “is this fair?” and still got the unusual-price line.

### Wave 6 — Hands (optional, narrow)

Movie Jarvis runs the house. We should not.

Allowed later, if the user opts in, **one** external hand at a time:

- Read a calendar / maps ETA for Brief
- Save debrief to notes
- Call a second shop’s number the user already has

Not allowed: unlocked smart-home god-mode, payments, sending messages as the user, vehicle control.

**Exit:** one opt-in action that clearly helps a visit, with a visible confirm.

### Wave 7 — Depth (second playbooks)

Only after auto-shop eval stays green (`PRODUCT_PLAN.md` Phase 5).

Order: **home / rent** → **used car** → **school/work scripts** → medical *admin* (never diagnosis).

Same engine. New playbooks. Same claim language.

---

## 6. Visual and interaction spec (body)

Keep the current contract:

- Center: **body only**
- Heard text: what it recognized
- Reply text: what it would say in the ear
- Camera open / switch
- Hold-to-talk (and later: hold = private ask only)

Upgrade the body toward Jarvis lab, in this order:

1. Stronger hologram material (scan flicker, chromatic edge, particle dust)
2. WebGL volume + gyroscope rings with real 3D
3. Optional wireframe *face* that resolves into the globe when speaking (Avengers lab beat) — only if it still reads in 0.5s
4. Phone AR: body as a small persistent orb in the corner of the camera, labels on the quote

No settings screen in the main HUD. Advanced options (voice enroll, region, pause Listen) live behind a long-press on the **body**, not a toolbar.

---

## 7. Architecture upgrades (so the waves can land)

```
Today:  hold clip → /transcribe → /turn → TTS

Wave 1:  mic stream → STT partials → runTurn(incremental) → earpiece
Wave 3:  + keyframe bus → /see (cheap) merged into Situation
Wave 4:  Situation store (client first, optional account)
Wave 5:  claim bus → proactive whisper (still composeWhisper / sanitizer)
```

Rules that stay true:

- `src/brain` stays UI-free so Expo can reuse `runTurn`.
- Playbook hits are not overridden by the LLM.
- Gemini remains first; OpenAI only after every Gemini model fails; playbook if the chain dies.
- Video is keyframes, not a continuous HD model feed, until Wave 1 latency is green.

---

## 8. What “better than now” means (eval)

Do not measure “more like a superhero.”

| Metric | Wave 1 bar | Jarvis-class bar |
| --- | --- | --- |
| Time to first gloss after a claim | p50 < 2.5s | p50 < 1.0s |
| User gestures per useful whisper | 1 (hold) → 0 for Listen | 0 |
| Overlay correctness on a printed quote | — | price/part named in the whisper |
| Speaker 你 vs 對方 | better than FFT | usable in a 2-person shop |
| Hang survival | already: next model | unchanged |
| Harm | never ignore safety; never “lying” | unchanged |

Keep the golden shop tests. Add a live-listen eval tape (3 minutes, two speakers, one invoice photo).

---

## 9. Sequence (do not reshuffle)

```
Wave 0  (floor)     already shipping
Wave 1  (presence)  streaming + pause + earpiece   ← next real work
Wave 2  (body)      WebGL hologram + voice        can overlap Wave 1 UI
Wave 3  (sight)     keyframes + diarization
Wave 4  (memory)    durable Situation + profile
Wave 5  (initiative) proactive whisper
Wave 6  (hands)     one opt-in action
Wave 7  (depth)     second playbook
```

If a choice appears between “prettier body” and “I don’t have to hold the button,” **choose presence**. Jarvis is a companion first and a hologram second.

---

## 10. Locked no’s (even when chasing Jarvis)

1. No truth / lie / scam meter. Ever.
2. No training on raw visits by default.
3. No speakerphone analysis in a shop.
4. No medical diagnosis, no “ignore that brake warning.”
5. No always-on cloud video.
6. No Ultron: the brain does not get unsupervised control of money, messages, or machines.

---

## 11. Immediate next slice (after this document)

One sitting, Wave 1 prototype on the current web HUD:

1. Replace hold-only capture with a **listening ring** on the body (tap body = pause/resume Listen).
2. Keep Hold-to-talk as **Ask** (private question).
3. Stream STT partials into the “you said” line.
4. Keep Gemini-first failover.

When that feels like someone is *in the room*, start Wave 2 WebGL body — not before.
