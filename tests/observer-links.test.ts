import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INTERNAL_LINKS, citedRefs, internalLinksForPrompt, resolveLinks, stripLinks, unknownTargets } from "../scripts/observer/links.mjs";

const refs = new Map([
  ["s1", { title: "Fed holds", publisher: "Reuters", url: "https://example.com/fed" }],
  ["s2", { title: "ECB hikes", publisher: "BBC", url: "https://example.com/ecb" }],
]);

describe("Observer links", () => {
  it("turns news refs and internal keys into URLs", () => {
    const md = "The [Fed held](ref:s1), the [ECB](s2) did not. Try the [mortgage calculator](link:lending).";
    expect(resolveLinks(md, refs)).toBe(
      "The [Fed held](https://example.com/fed), the [ECB](https://example.com/ecb) did not. Try the [mortgage calculator](/tools/lending).",
    );
  });

  it("flags links the agent made up, and keeps only their text when resolving", () => {
    const md = "[real](ref:s1) [invented](ref:s99) [url](https://evil.example) [tool](link:screener)";
    expect(unknownTargets([md], refs)).toEqual(["ref:s99", "https://evil.example", "link:screener"]);
    expect(resolveLinks(md, refs)).toBe("[real](https://example.com/fed) invented url tool");
  });

  it("lists the news refs cited across fields, once each, but not internal links", () => {
    const texts = ["[a](ref:s2) [b](link:lending)", "[c](s1) [d](ref:s2)"];
    expect(citedRefs(texts, refs)).toEqual(["s2", "s1"]);
  });

  it("strips links from fields that must stay plain", () => {
    expect(stripLinks("Jobs [fell](ref:s1) by 6,000.")).toBe("Jobs fell by 6,000.");
  });

  it("only offers pages that exist, and never stock pages", () => {
    const glossary = fs.readFileSync(path.join(process.cwd(), "app/[locale]/glossary/page.tsx"), "utf8");
    for (const [key, { path: p }] of Object.entries(INTERNAL_LINKS as Record<string, { path: string }>)) {
      expect(p, key).not.toMatch(/stock|screener|company/);
      const [route, anchor] = p.split("#");
      expect(fs.existsSync(path.join(process.cwd(), "app/[locale]", route, "page.tsx")), `${key}: ${route}`).toBe(true);
      if (anchor) expect(glossary, `${key}: #${anchor}`).toContain(`id: "${anchor}"`);
    }
    expect(internalLinksForPrompt()).toContain("- lending: ");
  });
});
