import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

/** Every page's address, read from the folders at build time, so a new page is never forgotten. */
export default function sitemap(): MetadataRoute.Sitemap {
  const files = readdirSync(join(process.cwd(), "src/app"), { recursive: true, encoding: "utf8" });
  return files
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
    .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`)
    .sort()
    .map((path) => ({ url: `${SITE_URL}${path}` }));
}
