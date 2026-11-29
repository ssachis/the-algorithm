// Pre-publish check: compare a DRAFT Short (title, length, hashtags, planned post date) with the
// Shorts on the same idea, before posting. Server only. Uses the same comparison set as /api/analyze.
// Honest limits: we only see the draft's metadata, not the video itself.
import type { AnalyzeResponse, Video } from "./types";
import { extractHashtags, keywords } from "./score";
import { hookType, HOOK_LABEL, titleFeatures, topHook } from "./content";
import { topOutperformers, trendPhase } from "./insights";
import { researchJSON, stripCitations } from "./youcom";

export type Draft = {
  title: string;
  durationSec?: number;
  hashtags?: string[];
  postAt?: string; // ISO date; defaults to now
};

export type Check = {
  id: "hook" | "length" | "title" | "hashtags" | "timing" | "fit";
  status: "good" | "consider" | "unknown";
  label: string;
  detail: string;
};

export type PrepublishResult = {
  idea: string;
  market: string;
  comparedAgainst: number; // similar Shorts
  strongest: { title: string; url: string; outperformance: number | null }[];
  checks: Check[];
  suggestions: string[]; // concrete edits (AI when available, else rule-based)
  titleIdeas: string[]; // AI only; empty without You.com
  unknowns: string[];
  ai: boolean;
};

const median = (xs: number[]) => {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

export async function prepublish(data: AnalyzeResponse, draft: Draft): Promise<PrepublishResult> {
  const similar = data.similar;
  const top = topOutperformers(similar);
  const checks: Check[] = [];
  const title = draft.title.trim();
  const tags = (draft.hashtags?.length ? draft.hashtags : extractHashtags(title)).map((h) =>
    (h.startsWith("#") ? h : `#${h}`).toLowerCase()
  );
  const postAt = draft.postAt && Number.isFinite(Date.parse(draft.postAt)) ? new Date(draft.postAt) : new Date();

  // 1. Same idea? Share of the strongest titles' keywords that the draft uses.
  const k = keywords(title);
  const topWords = new Set(top.flatMap((v) => Array.from(keywords(v.title))));
  const shared = Array.from(k).filter((w) => topWords.has(w));
  checks.push(
    shared.length
      ? { id: "fit", status: "good", label: "Same idea", detail: `Shares "${shared.slice(0, 4).join(", ")}" with the strongest versions.` }
      : {
          id: "fit",
          status: "consider",
          label: "Same idea?",
          detail: "Your title shares no key words with the strongest versions, so this comparison may not fit your draft.",
        }
  );

  // 2. Hook.
  const mine = hookType(title);
  const th = topHook(top);
  if (th && th.n >= 2 && th.hook !== "statement") {
    checks.push(
      mine === th.hook
        ? { id: "hook", status: "good", label: "Hook", detail: `Opens with ${HOOK_LABEL[mine]}, like ${th.n} of the ${top.length} strongest.` }
        : {
            id: "hook",
            status: "consider",
            label: "Hook",
            detail: `${th.n} of the ${top.length} strongest open with ${HOOK_LABEL[th.hook]}; yours opens with ${HOOK_LABEL[mine]}.`,
          }
    );
  } else {
    checks.push({ id: "hook", status: "unknown", label: "Hook", detail: "The strongest versions don't share one hook style." });
  }

  // 3. Length.
  const topLen = median(top.map((v) => v.durationSec));
  if (draft.durationSec && topLen != null) {
    const diff = Math.round(draft.durationSec - topLen);
    checks.push(
      Math.abs(diff) < 6
        ? { id: "length", status: "good", label: "Length", detail: `${draft.durationSec}s, close to the strongest versions' median of ${Math.round(topLen)}s.` }
        : {
            id: "length",
            status: "consider",
            label: "Length",
            detail: `${draft.durationSec}s is ${Math.abs(diff)}s ${diff > 0 ? "longer" : "shorter"} than the strongest versions' median of ${Math.round(topLen)}s.`,
          }
    );
  } else {
    checks.push({ id: "length", status: "unknown", label: "Length", detail: "Add durationSec to compare length." });
  }

  // 4. Title length.
  const words = titleFeatures(title).words;
  const topWordsN = median(top.map((v) => titleFeatures(v.title).words));
  if (topWordsN != null) {
    const far = Math.abs(words - topWordsN) >= 5;
    checks.push({
      id: "title",
      status: far ? "consider" : "good",
      label: "Title length",
      detail: `${words} words; the strongest versions use a median of ${Math.round(topWordsN)}.`,
    });
  }

  // 5. Hashtags the strongest versions share that the draft doesn't use.
  const freq = new Map<string, number>();
  top.forEach((v) => new Set(v.hashtags).forEach((h) => freq.set(h, (freq.get(h) ?? 0) + 1)));
  const missing = Array.from(freq.entries())
    .filter(([h, n]) => n >= 2 && !tags.includes(h))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([h, n]) => `${h} (${n} of ${top.length})`);
  checks.push(
    missing.length
      ? { id: "hashtags", status: "consider", label: "Hashtags", detail: `Common among the strongest, not in yours: ${missing.join(", ")}.` }
      : { id: "hashtags", status: "good", label: "Hashtags", detail: "You already use the hashtags the strongest versions share." }
  );

  // 6. Timing: where the planned post date lands against the strongest versions, and whether the idea is still active.
  const draftVideo: Video = { ...data.original, id: "draft", title, publishedAt: postAt.toISOString() };
  const tp = trendPhase(draftVideo, similar);
  const recent = similar.filter((v) => postAt.getTime() - Date.parse(v.publishedAt) <= 14 * 86_400_000).length;
  if (tp) {
    checks.push({
      id: "timing",
      status: tp.phase === "late" && recent < 2 ? "consider" : "good",
      label: "Timing",
      detail: `${tp.line.replace(/^You posted/, "You'd post")} ${recent} similar Short${recent === 1 ? "" : "s"} went up in the 14 days before your date.`,
    });
  } else {
    checks.push({ id: "timing", status: "unknown", label: "Timing", detail: "Not enough dated Shorts to place your post date." });
  }

  const unknowns = [
    "We only see your title, length, hashtags and date, not the video itself (hook delivery, pacing, audio).",
    "Retention and how YouTube will distribute your Short can't be predicted from public data.",
  ];

  // AI suggestions, grounded only in the checks above.
  const ai = await researchJSON(
    [
      "You are helping a creator improve a YouTube Short BEFORE posting.",
      "Use ONLY the data below. Do not claim to know YouTube's algorithm. Do not invent numbers.",
      'Return ONLY JSON: {"suggestions": [3 short, concrete edits, each tied to one check], "titleIdeas": [2 alternative titles that keep the creator\'s idea and voice, under 70 characters, no hashtags]}',
      "",
      "DATA:",
      JSON.stringify({
        idea: data.query,
        draft: { title, durationSec: draft.durationSec ?? null, hashtags: tags, postAt: postAt.toISOString().slice(0, 10) },
        checks: checks.map(({ label, status, detail }) => ({ label, status, detail })),
        strongestTitles: top.map((v) => v.title.replace(/#\w+/g, "").trim()),
      }),
    ].join("\n")
  );
  const strs = (x: unknown) =>
    Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => stripCitations(s)) : [];
  const aiSuggestions = strs(ai?.suggestions).slice(0, 3);
  const titleIdeas = strs(ai?.titleIdeas).slice(0, 2);

  const ruleSuggestions = checks
    .filter((c) => c.status === "consider")
    .map((c) => `${c.label}: ${c.detail}`)
    .slice(0, 3);

  return {
    idea: data.query,
    market: data.market ?? "global",
    comparedAgainst: similar.length,
    strongest: top.map((v) => ({ title: v.title, url: v.url, outperformance: v.outperformance })),
    checks,
    suggestions: aiSuggestions.length ? aiSuggestions : ruleSuggestions,
    titleIdeas,
    unknowns,
    ai: aiSuggestions.length > 0,
  };
}
