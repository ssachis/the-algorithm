import { NextResponse } from "next/server";
import { mockResponse } from "@/lib/mock-data";
import { analyze, AnalyzeError } from "@/lib/pipeline";
import type { AnalyzeResponse } from "@/lib/types";
import { isMarket } from "@/lib/market";
import { readDemo } from "@/lib/cache";
import { stripCitations } from "@/lib/youcom";
import { parseVideoId } from "@/lib/youtube";

// POST /api/analyze  { url: string, market?: "global" | "US" | ... }  ->  AnalyzeResponse
// USE_MOCK=1, or the "see an example" link, serves lib/mock-data.ts (no keys, no quota).

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { url?: string; market?: string };
  const url = body.url?.trim() ?? "";
  const market = isMarket(body.market) ? body.market : "global";

  if (!url) {
    return NextResponse.json({ error: "Paste a YouTube Shorts link." }, { status: 400 });
  }

  // A real, preloaded Short (demo/<id>.json) is served even in mock mode: zero quota, works offline.
  const id = parseVideoId(url);
  const preloaded = id ? await readDemo<AnalyzeResponse>(id, market) : null;
  if (preloaded) {
    const verdict = {
      ...preloaded.verdict,
      trend: { ...preloaded.verdict.trend, summary: stripCitations(preloaded.verdict.trend.summary) },
    };
    return NextResponse.json({ ...preloaded, verdict, market: preloaded.market ?? market, source: "cache" });
  }

  if (process.env.USE_MOCK === "1" || url.endsWith("/shorts/demo")) {
    await new Promise((r) => setTimeout(r, 1200)); // let the loading ripple show
    const res: AnalyzeResponse = { ...mockResponse, market, source: "mock" };
    return NextResponse.json(res);
  }

  try {
    return NextResponse.json(await analyze(url, market));
  } catch (e) {
    const status = e instanceof AnalyzeError ? e.status : 500;
    const message = e instanceof Error ? e.message : "Something went wrong.";
    return NextResponse.json({ error: message }, { status });
  }
}
