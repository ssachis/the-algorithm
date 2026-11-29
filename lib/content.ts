// Content signals from public data: title hook type (rules, free), viewer comments and thumbnails
// (fetched by the pipeline). Everything here is descriptive; it never claims to know why YouTube ranked a video.
import type { Video } from "./types";

export type Hook =
  | "question"
  | "experiment"
  | "twist"
  | "how-to"
  | "list"
  | "pov"
  | "comedy"
  | "day-in-life"
  | "statement";

export const HOOK_LABEL: Record<Hook, string> = {
  question: "a question",
  experiment: "an experiment or challenge",
  twist: "a bold claim or twist",
  "how-to": "a how-to or tip",
  list: "a number or list",
  pov: "a POV or relatable setup",
  comedy: "comedy or a contrast (\"X vs Y\", \"reality\")",
  "day-in-life": "a day-in-the-life or routine",
  statement: "a plain description",
};

const RULES: [Hook, RegExp][] = [
  ["experiment", /\b(i tried|trying|tested|testing|for (\d+|a|one) (days?|weeks?|months?)|challenge|day \d+|\d+\s*\/\s*\d+|honest results|experiment)\b/i],
  ["twist", /\b(ruined|changed my life|quit|stopped|regret|worst|never again|truth|actually|nobody tells|secret|mistake|don'?t do|why i)\b/i],
  ["how-to", /\b(how to|how i|tips?|guide|tutorial|hacks?|ways to|steps)\b/i],
  ["pov", /\b(pov|when you|me when|that one|be like)\b/i],
  ["list", /^\s*\d+\s+\w+|\b\d+\s+(things|ways|reasons|tips|mistakes|habits)\b/i],
  ["comedy", /\b(vs\.?|versus|funny|comedy|expectation|reality|hits different|be honest)\b|😂|🤣/iu],
  ["day-in-life", /\b(day in (my|the) life|a day in|routine|vlog|morning|night routine|9\s*(to|-)\s*5|get ready with me|grwm)\b/i],
];

/** Hook type from the title alone. Questions win, then the first matching rule. */
export function hookType(title: string): Hook {
  const t = title.replace(/#\w+/g, " ").trim();
  // "Why I quit…" / "How I…" are statements about the creator, not questions to the viewer.
  if (/\?/.test(t) || (/^(why|how|what|is|can|would|should|do|does|did|which|who)\b/i.test(t) && !/^(why|how) i\b/i.test(t)))
    return "question";
  for (const [hook, re] of RULES) if (re.test(t)) return hook;
  return "statement";
}

/** Small, explainable title features. */
export function titleFeatures(title: string) {
  const clean = title.replace(/#\w+/g, " ").replace(/\s+/g, " ").trim();
  const words = clean ? clean.split(" ").length : 0;
  return {
    hook: hookType(title),
    words,
    hasNumber: /\d/.test(clean),
    firstPerson: /\b(i|i'm|my|me|we|our)\b/i.test(clean),
    emojis: (title.match(/\p{Extended_Pictographic}/gu) ?? []).length,
  };
}

/** The most common hook among some videos, with its count. */
export function topHook(videos: Pick<Video, "title">[]): { hook: Hook; n: number } | null {
  if (!videos.length) return null;
  const counts = new Map<Hook, number>();
  for (const v of videos) {
    const h = hookType(v.title);
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  let best: Hook = "statement";
  let n = 0;
  counts.forEach((c, h) => {
    if (c > n) (best = h), (n = c);
  });
  return { hook: best, n };
}

// ---------- thumbnails (tags come from lib/vision.ts) ----------

export type ThumbTags = {
  face: boolean; // a human face is clearly visible
  textOverlay: boolean; // large text added on top of the image
  closeUp: boolean; // subject fills most of the frame
  setting: string; // a few words, e.g. "office desk", "kitchen"
};

// ---------- comments ----------

/** Keeps comments short and readable for a prompt; drops links, timestamps-only and very short ones. */
export function cleanComments(raw: string[], max = 8): string[] {
  return raw
    .map((c) => c.replace(/<[^>]+>/g, " ").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim())
    .filter((c) => c.length >= 12 && !/^\d{1,2}:\d{2}$/.test(c))
    .slice(0, max)
    .map((c) => (c.length > 140 ? c.slice(0, 137) + "…" : c));
}
