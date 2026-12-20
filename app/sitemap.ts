import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, absoluteUrl } from "@/lib/site/content";

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((p) => ({
    url: absoluteUrl(p.path),
    changeFrequency: p.slug === "terms" || p.slug === "privacy" ? "yearly" : "monthly",
    priority: p.slug === "home" ? 1 : 0.5,
  }));
}
