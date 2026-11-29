// Plain-language facts computed ONLY from returned numbers. No guessing.
import type { Video } from "./types";
import { extractHashtags, formatCount, formatX, keywords } from "./score";
import { hookType, HOOK_LABEL, topHook } from "./content";

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const days = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86_400_000);

export function topOutperformers(videos: Video[], n = 5): Video[] {
  return videos
    .filter((v) => v.outperformance != null)
    .sort((a, b) => (b.outperformance ?? 0) - (a.outperformance ?? 0))
    .slice(0, n);
}

export function observedFacts(original: Video, similar: Video[]): string[] {
  const facts: string[] = [];
  const top = topOutperformers(similar);
  const ops = similar.map((v) => v.outperformance).filter((x): x is number => x != null);
  if (original.outperformance != null && ops.length) {
    facts.push(
      `Your Short got ${formatX(original.outperformance)} ${original.baselineMedian ? "your usual views" : "your subscriber count"}. The median similar Short got ${formatX(median(ops))} its creator's usual.`
    );
  }
  if (top.length >= 3) {
    const d = Math.round(median(top.map((v) => v.durationSec)));
    facts.push(`The ${top.length} strongest relative performers run a median of ${d}s. Yours runs ${original.durationSec}s.`);
    const gap = Math.round(median(top.map((v) => days(original.publishedAt, v.publishedAt))));
    if (gap !== 0) {
      facts.push(
        gap > 0
          ? `You posted about ${gap} days after the median top performer.`
          : `You posted about ${-gap} days before the median top performer.`
      );
    }
    facts.push(
      `Top performers gain a median of ${formatCount(median(top.map((v) => v.viewsPerDay)))} views a day; yours gains ${formatCount(original.viewsPerDay)}.`
    );
  }
  // Content: how titles open, and (when tagged) what thumbnails show. Strongest 5 vs weakest 5.
  const ranked = similar
    .filter((v) => v.outperformance != null)
    .sort((a, b) => (b.outperformance ?? 0) - (a.outperformance ?? 0));
  const bottom = ranked.slice(-5);
  if (top.length >= 3 && bottom.length >= 3 && ranked.length >= 8) {
    const th = topHook(top);
    const inBottom = th ? bottom.filter((v) => hookType(v.title) === th.hook).length : 0;
    // Only worth saying when the strongest and weakest actually differ.
    if (th && th.hook !== "statement" && th.n >= 2 && th.n - inBottom >= 2) {
      const yours = hookType(original.title) === th.hook ? "Yours does too." : `Yours opens with ${HOOK_LABEL[hookType(original.title)]}.`;
      facts.push(
        `${th.n} of the ${top.length} strongest titles open with ${HOOK_LABEL[th.hook]}, against ${inBottom} of the ${bottom.length} weakest. ${yours}`
      );
    }
    const tagged = (vs: Video[]) => vs.filter((v) => v.thumb);
    const tt = tagged(top);
    const tb = tagged(bottom);
    if (tt.length >= 3 && tb.length >= 3) {
      const face = (vs: Video[]) => vs.filter((v) => v.thumb!.face).length;
      const text = (vs: Video[]) => vs.filter((v) => v.thumb!.textOverlay).length;
      facts.push(
        `Thumbnails: ${face(tt)} of ${tt.length} strongest show a face (${face(tb)} of ${tb.length} weakest); ${text(tt)} of ${tt.length} use big text on the image (${text(tb)} of ${tb.length} weakest).`
      );
    }
  }
  facts.push(`Compared against ${similar.length} similar Shorts found by title and hashtag overlap.`);
  return facts;
}

/** Why a video was picked as similar: shared hashtags and title words. */
export function sharedTerms(a: Video, b: Video): { tags: string[]; words: string[] } {
  const ta = new Set(a.hashtags.length ? a.hashtags : extractHashtags(a.title));
  const tags = (b.hashtags.length ? b.hashtags : extractHashtags(b.title)).filter(
    (t) => ta.has(t) && extractHashtags(t).length > 0
  );
  const ka = keywords(a.title);
  const words = Array.from(keywords(b.title)).filter((w) => ka.has(w));
  return { tags, words };
}

/** "Vs yours": a few factual differences between a similar Short and the creator's own. Observed only. */
export function versusYours(original: Video, v: Video): string[] {
  const out: string[] = [];

  if (Math.abs(v.durationSec - original.durationSec) >= 3) {
    out.push(`${v.durationSec}s long, yours is ${original.durationSec}s`);
  }

  const when = (iso: string) => {
    const d = new Date(iso);
    const day = d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short" });
    const h = Number(d.toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false })) % 24;
    const part = h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : h >= 17 && h < 22 ? "evening" : "night";
    return `${day} ${part}`;
  };
  const theirs = when(v.publishedAt);
  const yours = when(original.publishedAt);
  if (theirs !== yours) out.push(`Posted ${theirs}, yours ${yours} (ET)`);

  const mine = new Set(original.hashtags.length ? original.hashtags : extractHashtags(original.title));
  const extra = (v.hashtags.length ? v.hashtags : extractHashtags(v.title)).filter((t) => !mine.has(t)).slice(0, 3);
  if (extra.length) out.push(`Tags you didn't use: ${extra.join(" ")}`);

  const rate = (x: Video) => (x.likes != null && x.views > 0 ? (x.likes / x.views) * 100 : null);
  const r1 = rate(v);
  const r2 = rate(original);
  if (r1 != null && r2 != null) out.push(`${r1.toFixed(1)}% likes per view, yours ${r2.toFixed(1)}%`);

  return out;
}

// ---------- trend lifecycle ----------

const WEEK = 7 * 86_400_000;

export type TrendPhase = {
  phase: "early" | "peak" | "late";
  peakStart: number; // ms, start of the busiest breakout week
  peakEnd: number;
  weeksFromPeak: number; // negative = before the peak
  firstDaysBefore: number; // how many days before yours the earliest similar Short went up
  line: string;
};

/**
 * Where the original landed in the idea's lifecycle, from upload dates only.
 * Peak = the week centred on the median upload date of the 5 strongest relative performers
 * (the same anchor as the "you posted N days after the median top performer" fact, so the two always agree).
 * Needs at least 5 similar Shorts and 3 with a relative-performance number; returns null otherwise.
 */
export function trendPhase(original: Video, similar: Video[]): TrendPhase | null {
  const top = topOutperformers(similar);
  if (similar.length < 5 || top.length < 3) return null;
  const t = (v: Video) => new Date(v.publishedAt).getTime();
  const mid = median(top.map(t));
  const peakStart = mid - WEEK / 2;
  const peakEnd = mid + WEEK / 2;
  const t0 = t(original);
  const weeksFromPeak =
    t0 < peakStart ? -Math.max(1, Math.round((mid - t0) / WEEK)) : t0 > peakEnd ? Math.max(1, Math.round((t0 - mid) / WEEK)) : 0;
  const phase = weeksFromPeak < 0 ? "early" : weeksFromPeak > 0 ? "late" : "peak";
  const firstDaysBefore = Math.round((t0 - Math.min(...similar.map(t))) / 86_400_000);
  const d = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const n = Math.abs(weeksFromPeak);
  const wk = `${n} week${n === 1 ? "" : "s"}`;
  const range = `${d(peakStart)}–${d(peakEnd)}`;
  const line =
    phase === "peak"
      ? `You posted in the same week as the strongest versions (${range}).`
      : phase === "early"
        ? `You posted about ${wk} before the strongest versions went up (${range}).`
        : `You posted about ${wk} after the strongest versions went up (${range}).`;
  return { phase, peakStart, peakEnd, weeksFromPeak, firstDaysBefore, line };
}

// ---------- how much to trust the comparison ----------

export type Evidence = {
  level: "low" | "medium" | "high";
  withBaseline: number; // compared against the creator's own recent Shorts
  subsOnly: number; // compared against subscriber count only (weaker)
  none: number; // no comparison possible (hidden subscribers, no baseline)
  text: string;
};

/** Confidence is about sample size and comparison quality, not about whether the model sounds sure. */
export function evidenceStrength(similar: Video[]): Evidence {
  const withBaseline = similar.filter((v) => v.baselineMedian).length;
  const subsOnly = similar.filter((v) => !v.baselineMedian && v.outperformance != null).length;
  const none = similar.length - withBaseline - subsOnly;
  const level = withBaseline >= 10 ? "high" : withBaseline >= 5 ? "medium" : "low";
  const parts = [`${withBaseline} compared with their creator's usual`];
  if (subsOnly) parts.push(`${subsOnly} by subscribers only`);
  if (none) parts.push(`${none} with no comparison`);
  return { level, withBaseline, subsOnly, none, text: `Based on ${similar.length} Shorts: ${parts.join(", ")}.` };
}
