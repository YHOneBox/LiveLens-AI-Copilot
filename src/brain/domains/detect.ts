import { matchPlaybook } from "../parse/playbook-match";
import type { Domain, Situation } from "../types";

const CUES: Array<{ domain: Domain; re: RegExp }> = [
  {
    domain: "auto_repair",
    re: /\b(mechanic|dealer|garage|oil change|brake|rotor|pads?|mileage|check engine|alignment|transmission|cabin filter|60k|shop visit|保养|保養|修理厂|师傅)\b/i,
  },
  {
    domain: "school",
    re: /\b(teacher|professor|exam|homework|assignment|grade|class|lecture|campus|老师|作业|考试|功课)\b/i,
  },
  {
    domain: "work",
    re: /\b(boss|manager|standup|deadline|coworker|office|salary|offer letter|hr |老板|同事|加班|面试)\b/i,
  },
  {
    domain: "health",
    re: /\b(doctor|clinic|hospital|insurance|copay|prescription|dentist|医师|诊所|健保|保险)\b/i,
  },
  {
    domain: "home",
    re: /\b(landlord|lease|deposit|rent|roommate|plumber|electrician|房东|租金|押金|租约)\b/i,
  },
  {
    domain: "shopping",
    re: /\b(checkout|discount|sale price|receipt|return policy|store|cashier|结账|折扣|退货)\b/i,
  },
  {
    domain: "negotiation",
    re: /\b(offer|counteroffer|deal|contract|commission|negotiate|报价|砍价|合约)\b/i,
  },
  {
    domain: "social",
    re: /\b(they texted|group chat|date|friend said|他说我|她说我)\b/i,
  },
];

const EVERYDAY =
  /\b(dinner|lunch|breakfast|recipe|weather|song|movie|bored|joke|good morning|what should i (?:eat|watch|wear))\b/i;

export const DOMAIN_LABEL: Record<Domain, string> = {
  general: "daily",
  auto_repair: "shop",
  negotiation: "negotiation",
  shopping: "shopping",
  school: "school",
  work: "work",
  health: "clinic",
  home: "home",
  social: "social",
};

export function detectDomain(text: string, current: Domain): Domain {
  if (matchPlaybook(text).length > 0) return "auto_repair";
  for (const cue of CUES) {
    if (cue.re.test(text)) return cue.domain;
  }
  if (EVERYDAY.test(text)) return "general";
  return current;
}

export function isAutoScene(situation: Pick<Situation, "domain" | "serviceHint">): boolean {
  return (
    situation.domain === "auto_repair" ||
    /\b(service|oil|brake|shop|保养|保養)\b/i.test(situation.serviceHint ?? "")
  );
}
