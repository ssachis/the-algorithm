import { NextResponse } from "next/server";
import { analyze, AnalyzeError } from "@/lib/pipeline";
import { prepublish, type Draft } from "@/lib/prepublish";
import { isMarket } from "@/lib/market";

// POST /api/prepublish
// {
//   "reference": "<a YouTube Short on the same idea (yours or someone else's)>",
//   "draft": { "title": "...", "durationSec": 24, "hashtags": ["#dayinmylife"], "postAt": "2026-12-01" },
//   "market": "US"            // optional, default "global"
// }
// -> checks (hook, length, title, hashtags, timing, same idea) + suggestions + title ideas.
// Reuses the /api/analyze comparison (cached/preloaded), so a repeat check costs ~1 You.com call and no YouTube quota.

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { reference?: string; draft?: Partial<Draft>; market?: string };
  const reference = body.reference?.trim() ?? "";
  const title = body.draft?.title?.trim() ?? "";
  if (!reference) return NextResponse.json({ error: "Add a reference Short on the same idea." }, { status: 400 });
  if (!title) return NextResponse.json({ error: "Add your draft title." }, { status: 400 });

  const draft: Draft = {
    title,
    durationSec: typeof body.draft?.durationSec === "number" && body.draft.durationSec > 0 ? body.draft.durationSec : undefined,
    hashtags: Array.isArray(body.draft?.hashtags) ? body.draft!.hashtags.filter((h): h is string => typeof h === "string") : undefined,
    postAt: typeof body.draft?.postAt === "string" ? body.draft.postAt : undefined,
  };
  const market = isMarket(body.market) ? body.market : "global";

  try {
    const data = await analyze(reference, market);
    if (data.similar.length < 3) {
      return NextResponse.json({ error: "Too few similar Shorts to compare against. Try another reference." }, { status: 404 });
    }
    return NextResponse.json(await prepublish(data, draft));
  } catch (e) {
    const status = e instanceof AnalyzeError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Something went wrong." }, { status });
  }
}
