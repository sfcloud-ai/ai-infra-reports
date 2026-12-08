import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {recentReportDays} from "../src/data/recent-reports.mjs";

const out = process.argv[2];
const {pages} = JSON.parse(await readFile("generated/manifest.json", "utf8"));
const home = await readFile(out + "/index.html", "utf8");
const cardDates = [...home.matchAll(/<time\b[^>]*datetime="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(cardDates, recentReportDays(pages).map(day => day.date), "Recent report cards differ from the rolling week");
const navigation = [...home.matchAll(/<nav\b[^>]*class="archive-navigation"[^>]*>([\s\S]*?)<\/nav>/g)];
assert.equal(navigation.length, 2, "Expected desktop and mobile archive navigation");
for (const [, tree] of navigation) {
  const links = new Set([...tree.matchAll(/href="([^"]+)"/g)].map(match => match[1]));
  for (const page of pages) {
    assert(links.has("/ai-infra-reports/" + page.slug + "/"), "Archive navigation missing " + page.slug);
  }
}

const monthlyLinks = new Map();
for (const page of pages) {
  const month = page.date.slice(0, 7);
  if (!monthlyLinks.has(month)) monthlyLinks.set(month, new Set());
  monthlyLinks.get(month).add("/ai-infra-reports/" + page.slug + "/");
}
for (const [month, expected] of monthlyLinks) {
  const html = await readFile(`${out}/archive-data/${month}/index.html`, "utf8");
  const links = new Set([...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1]));
  assert.deepEqual(links, expected, `Archive fragment for ${month} differs from the manifest`);
}
