// Preloaded demo results bundled into the server code, so they load instantly on Cloudflare Workers too
// (where reading files from demo/ at runtime may not be possible). Add new demos here after preloading.
import example from "@/demo/MRRBEm8c-JI.json";

export const BUNDLED_DEMOS: Record<string, unknown> = {
  "MRRBEm8c-JI": example,
};
