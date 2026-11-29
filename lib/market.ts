// Markets a creator can compare within. "global" means no region filter.
// YouTube only knows a channel's country when the creator sets it, so "unknown" is common.

export type Market = "global" | "US" | "GB" | "CA" | "IN" | "AU";

export const MARKETS: { id: Market; label: string; name: string }[] = [
  { id: "global", label: "Global", name: "anywhere" },
  { id: "US", label: "US", name: "the US" },
  { id: "GB", label: "UK", name: "the UK" },
  { id: "CA", label: "Canada", name: "Canada" },
  { id: "IN", label: "India", name: "India" },
  { id: "AU", label: "Australia", name: "Australia" },
];

export function isMarket(x: unknown): x is Market {
  return typeof x === "string" && MARKETS.some((m) => m.id === x);
}

export function marketName(m: Market): string {
  return MARKETS.find((x) => x.id === m)?.name ?? "anywhere";
}

export function marketLabel(m: Market): string {
  return MARKETS.find((x) => x.id === m)?.label ?? "Global";
}

/** Country code -> short display name, for the inspector. */
export function countryName(code: string | null | undefined): string {
  if (!code) return "Country not listed";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** How many Shorts match the market, how many don't, and how many don't say. */
export function marketSplit(videos: { country?: string | null }[], m: Market) {
  if (m === "global") return { match: videos.length, other: 0, unknown: 0 };
  let match = 0, other = 0, unknown = 0;
  for (const v of videos) {
    if (!v.country) unknown++;
    else if (v.country === m) match++;
    else other++;
  }
  return { match, other, unknown };
}
