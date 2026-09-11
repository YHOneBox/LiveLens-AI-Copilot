import { createSituation, newId } from "../ids";
import { applyTacticsToClaims, checkClaims } from "./check";
import { applyContext, classifyUtterance } from "./intent";
import { remember } from "./remember";
import { understandText } from "./understand";
import { composeWhisper, whisperFromJarvis } from "./whisper";
import { isAutoScene } from "../domains/detect";
import type { JarvisDraft } from "../llm/jarvis-prompt";
import type {
  CaptureEvent,
  Mode,
  PipelineResult,
  Situation,
  Visual,
} from "../types";

export interface RunTurnOptions {
  enrich?: (input: {
    situation: Situation;
    text: string;
  }) => Promise<string | null> | string | null;
  jarvis?: (input: {
    situation: Situation;
    text: string;
    mode: Mode;
  }) => Promise<JarvisDraft | null>;
}

export async function runTurn(
  situation: Situation | null,
  event: CaptureEvent,
  options: RunTurnOptions = {},
): Promise<PipelineResult> {
  const current = situation ?? createSituation();

  if (event.type === "utterance") {
    const classified = classifyUtterance(event.text, current, event.hints);
    const grounded = applyContext(current, classified.context);
    const source = event.source ?? "typed";
    const asOther = event.speaker === "other";

    if (asOther) {
      return runFromText({
        situation: grounded,
        text: event.text,
        speaker: "other",
        source,
        mode: "listen",
        options,
      });
    }

    if (classified.intent === "debrief") {
      return runTurn(grounded, { type: "debrief" }, options);
    }

    let sit = grounded;
    if (classified.overheard) {
      const heard = await runFromText({
        situation: sit,
        text: classified.overheard,
        speaker: "other",
        source,
        mode: "listen",
        options,
      });
      sit = heard.situation;
      if (!classified.question) return heard;
    }

    if (classified.intent === "brief") {
      return runTurn(
        sit,
        {
          type: "brief",
          serviceHint:
            classified.context.serviceHint ??
            sit.serviceHint ??
            classified.context.sceneHint ??
            "this",
          mileage: classified.context.mileage ?? sit.mileage,
        },
        options,
      );
    }

    return runFromText({
      situation: sit,
      text: classified.question ?? event.text,
      speaker: event.speaker === "unknown" ? "unknown" : "user",
      source: "ask",
      mode: "ask",
      options,
    });
  }

  if (event.type === "brief") {
    const whisper = composeWhisper({
      situation: {
        ...current,
        serviceHint: event.serviceHint,
        mileage: event.mileage,
      },
      mode: "brief",
      newClaims: [],
      newTactics: [],
    });
    const next = remember({
      situation: current,
      serviceHint: event.serviceHint,
      mileage: event.mileage,
      sceneHint: current.sceneHint ?? event.serviceHint,
      utterances: [
        {
          id: newId("utt"),
          speaker: "user",
          text: [event.serviceHint, event.mileage].filter(Boolean).join(" · "),
          source: "brief",
        },
      ],
      whisper,
    });
    return { situation: next, whisper, gloss: whisper.gloss };
  }

  if (event.type === "debrief") {
    const whisper = composeWhisper({
      situation: current,
      mode: "debrief",
      newClaims: current.claims,
      newTactics: current.tactics,
    });
    const next = remember({ situation: current, whisper });
    return { situation: next, whisper, gloss: whisper.gloss };
  }

  if (event.type === "text") {
    const mode = event.mode ?? "listen";
    return runFromText({
      situation: current,
      text: event.text,
      speaker: event.speaker ?? (mode === "ask" ? "user" : "other"),
      source: mode === "ask" ? "ask" : "typed",
      mode,
      options,
    });
  }

  const mode = event.mode;
  const visuals: Visual[] = event.visual
    ? [{ id: newId("vis"), ...event.visual }]
    : [];
  const textParts = [event.transcript, event.visual?.ocrText, event.visual?.caption]
    .filter(Boolean)
    .join("\n");
  const speaker = event.speaker ?? (mode === "ask" ? "user" : "other");
  const source = event.visual ? "ocr" : "stt";

  return runFromText({
    situation: current,
    text: textParts,
    speaker,
    source: mode === "ask" ? "ask" : source,
    mode,
    visuals,
    options,
  });
}

async function runFromText(args: {
  situation: Situation;
  text: string;
  speaker: "other" | "user" | "unknown";
  source: "typed" | "stt" | "ocr" | "ask" | "brief";
  mode: "listen" | "ask" | "see";
  visuals?: Visual[];
  options: RunTurnOptions;
}): Promise<PipelineResult> {
  const text = args.text.trim();
  if (!text) {
    throw new Error("Empty input.");
  }

  const understood = understandText({
    situation: args.situation,
    text,
    speaker: args.speaker,
    source: args.source,
    modeHint: args.mode,
  });

  if (args.options.enrich && args.mode !== "ask") {
    try {
      const extra = await args.options.enrich({
        situation: args.situation,
        text,
      });
      if (extra && extra.trim() && extra.trim() !== text) {
        const more = understandText({
          situation: args.situation,
          text: extra,
          speaker: args.speaker,
          source: args.source,
          modeHint: args.mode,
        });
        understood.claims.push(...more.claims);
        understood.terms.push(...more.terms);
        understood.tactics.push(...more.tactics);
      }
    } catch {
      // Keep the local parse if the model times out or fails.
    }
  }

  const scored = applyTacticsToClaims(
    checkClaims(args.situation, understood.claims),
    understood.tactics.map((t) => t.kind),
  );

  let whisper = composeWhisper({
    situation: remember({
      situation: args.situation,
      utterances: understood.utterances,
      visuals: args.visuals,
      terms: understood.terms,
      claims: scored,
      tactics: understood.tactics,
    }),
    mode: args.mode,
    newClaims: scored,
    newTactics: understood.tactics,
    userQuestion: args.mode === "ask" ? text : undefined,
  });

  const playbookHit = scored.some((c) => c.playbookId);
  const autoFollowUp =
    args.mode === "ask" &&
    isAutoScene(args.situation) &&
    args.situation.claims.some((c) => c.playbookId);
  if (args.options.jarvis && !playbookHit && !autoFollowUp) {
    try {
      const draft = await args.options.jarvis({
        situation: args.situation,
        text,
        mode: args.mode,
      });
      if (draft?.gloss) {
        whisper = whisperFromJarvis(args.mode, draft, scored.map((c) => c.id));
      }
    } catch {
      // Keep the local whisper if the model is down.
    }
  }

  const next = remember({
    situation: args.situation,
    utterances: understood.utterances,
    visuals: args.visuals,
    terms: understood.terms,
    claims: scored,
    tactics: understood.tactics,
    whisper,
  });

  return { situation: next, whisper, gloss: whisper.gloss };
}
