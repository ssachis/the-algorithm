import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// /robots.txt — let search engines index the site, but not the API endpoints.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
