import { NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { analyze } from "@/lib/pipeline";
import { parseVideoId } from "@/lib/youtube";
import { demoFile } from "@/lib/cache";
import { isMarket } from "@/lib/market";

// Dev only: GET /api/preload?url=<shorts url>[&market=US] runs the live pipeline fresh and saves
// demo/<id>.json (or demo/<id>.<market>.json).
// Commit those files: they are served instantly with zero quota, even offline.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Preload only runs locally (npm run dev)." }, { status: 403 });
  }
  const params = new URL(req.url).searchParams;
  const url = params.get("url") ?? "";
  const m = params.get("market");
  const market = isMarket(m) ? m : "global";
  const id = parseVideoId(url);
  if (!id) return NextResponse.json({ error: "Add ?url=<YouTube Shorts link>" }, { status: 400 });
  try {
    const data = await analyze(url, market, { fresh: true });
    await mkdir(path.join(process.cwd(), "demo"), { recursive: true });
    const file = demoFile(id, market);
    await writeFile(file, JSON.stringify({ ...data, source: "cache" }, null, 2));
    return NextResponse.json({
      saved: path.relative(process.cwd(), file),
      market,
      similar: data.similar.length,
      withCreatorBaseline: data.similar.filter((v) => v.baselineMedian).length,
      query: data.query,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
