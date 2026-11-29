// Thumbnail tagging with Grok (xAI). Server only. Optional: runs only when XAI_API_KEY is set.
// Model is configurable with XAI_MODEL (default "grok-4.7", per xAI's chat docs).
// Sends public YouTube thumbnail URLs; returns null for anything it can't tag. Never fails the analysis.
import type { ThumbTags } from "./content";
import { cached } from "./cache";

const URL_ = "https://api.x.ai/v1/chat/completions";
const TIMEOUT_MS = 15_000;

export function visionEnabled(): boolean {
  return !!process.env.XAI_API_KEY?.trim();
}

/** Tags up to ~10 thumbnails in one request. Returns a map of video id -> tags. */
export async function tagThumbnails(items: { id: string; thumbnail: string | null }[]): Promise<Record<string, ThumbTags>> {
  const key = process.env.XAI_API_KEY?.trim();
  const list = items.filter((i) => i.thumbnail).slice(0, 10);
  if (!key || !list.length) return {};

  try {
    const { value } = await cached(`thumbs:${list.map((i) => i.id).join(",")}`, async () => {
      const content: any[] = [
        {
          type: "text",
          text:
            "You will see YouTube Shorts thumbnails, in order. For EACH image return one JSON object with: " +
            '"face" (true if a human face is clearly visible), "textOverlay" (true if large text is added on the image), ' +
            '"closeUp" (true if the main subject fills most of the frame), "setting" (2-4 words, e.g. "office desk"). ' +
            "Describe only what is visible. Return ONLY a JSON array, same order, no prose.",
        },
        ...list.map((i) => ({ type: "image_url", image_url: { url: i.thumbnail } })),
      ];
      const res = await fetch(URL_, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.XAI_MODEL?.trim() || "grok-4.7",
          temperature: 0,
          messages: [{ role: "user", content }],
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (!res.ok) {
        console.warn(`[vision] xAI ${res.status}`, (await res.text().catch(() => "")).slice(0, 200));
        throw new Error("vision failed"); // not cached
      }
      const json = await res.json();
      return parseTags(json?.choices?.[0]?.message?.content, list.length);
    });
    const out: Record<string, ThumbTags> = {};
    list.forEach((i, n) => value[n] && (out[i.id] = value[n]!));
    return out;
  } catch {
    return {};
  }
}

function parseTags(content: unknown, n: number): (ThumbTags | null)[] {
  if (typeof content !== "string") return [];
  const a = content.indexOf("[");
  const b = content.lastIndexOf("]");
  if (a < 0 || b <= a) return [];
  try {
    const arr = JSON.parse(content.slice(a, b + 1));
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, n).map((o: any) =>
      o && typeof o === "object"
        ? {
            face: o.face === true,
            textOverlay: o.textOverlay === true,
            closeUp: o.closeUp === true,
            setting: typeof o.setting === "string" ? o.setting.slice(0, 40) : "",
          }
        : null
    );
  } catch {
    return [];
  }
}
