/**
 * The Observer — weekly macro editions written by the agent in scripts/observer/run.mjs
 * and committed as content/observer/<date>.json after review. Read at build time.
 */
import fs from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "content", "observer");

export type Region = "US" | "Euro" | "Asia";

export interface MarketPoint {
  symbol: string;
  label: string;
  region: Region | "Global";
  date: string;
  close: number;
  change1w: number | null;
  change1m: number | null;
}

export interface MacroPoint {
  id: string;
  label: string;
  unit: string;
  date: string;
  value: number;
  prior: { date: string; value: number } | null;
  stale: boolean;
}

export interface Edition {
  slug: string;
  date: string;
  title: string;
  dek: string;
  mood: { label: MoodLabel; explanation: string };
  regions: { region: Region; headline: string; summary: string }[];
  watchNextWeek: string[];
  body: string;
  sources: { title: string; publisher: string; url: string }[];
  data: {
    markets: MarketPoint[];
    macro: Record<Region, MacroPoint[]>;
    fearAndGreed: { score: number; rating: string; previousWeek: number; previousMonth: number; date: string } | null;
  };
  /** Set on an extra, one-topic edition (e.g. "Special edition: US midterms"); shown in place of "Week of". */
  special?: string;
  /** Kokoro read-aloud MP3, hosted as a GitHub Release asset. Absent if audio failed that week. */
  audio?: { url: string; durationSeconds: number };
  meta: { model: string; generatedAt: string };

  // ── Story format, weekly editions from 13 December 2026 ──
  // All optional: earlier editions (and special editions) have none of them and
  // render as before. `body` is then one story under question headings, not
  // nine sections by region.
  /** Three short sentences: the week for someone who reads nothing else. Plain text. */
  oneMinute?: string[];
  /** Two or three short Markdown paragraphs on what the week does to readers' costs and pay. May hold internal links. */
  forYou?: string[];
  numberOfTheWeek?: { figure: string; caption: string };
  /** Up to three one-sentence Markdown items outside the big story. */
  alsoThisWeek?: string[];
  /** Named events for the <title>, e.g. "Fed hike, US jobs fall, yen past 160". The page adds the date and brand. */
  searchTitle?: string;
  /** The mood of the previous weekly edition, written in when this one was generated. */
  previousMood?: { label: MoodLabel; date: string; fearAndGreed: number | null };
}

/** An edition written in the story format (one story, "the week in one minute", "what it means for you"). */
export function isStoryFormat(edition: Edition): boolean {
  return Boolean(edition.oneMinute?.length);
}

/** "Week of 6 Dec 2026: Fed hike, US jobs fall | The Observer" — the search-result title; null for editions without one. */
export function editionSearchTitle(edition: Pick<Edition, "date" | "searchTitle" | "special">): string | null {
  if (!edition.searchTitle || edition.special) return null;
  const date = new Date(`${edition.date}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Week of ${date}: ${edition.searchTitle} | The Observer`;
}

/** How this week's mood sits against last week's: -1 towards risk-off, 0 the same, 1 towards risk-on. */
export function moodShift(edition: Pick<Edition, "mood" | "previousMood">): -1 | 0 | 1 | null {
  if (!edition.previousMood) return null;
  const now = MOODS.indexOf(edition.mood.label);
  const before = MOODS.indexOf(edition.previousMood.label);
  if (now < 0 || before < 0) return null;
  return now === before ? 0 : now > before ? 1 : -1;
}

export function formatDuration(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min listen`;
}

export const MOODS = ["Risk-off", "Nervous", "Mixed", "Cautious optimism", "Risk-on"] as const;
export type MoodLabel = (typeof MOODS)[number];

export function listEditions(): Edition[] {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .reverse()
    .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as Edition);
}

export function getEdition(slug: string): Edition | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slug)) return null;
  const file = path.join(DIR, `${slug}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8")) as Edition;
}

/** The line above an edition's headline: "Week of 2 November 2026", or the special-edition label and its date. */
export function editionKicker(edition: Pick<Edition, "date" | "special">, locale = "en-GB"): string {
  const date = formatEditionDate(edition.date, locale);
  return edition.special ? `${edition.special} · ${date}` : `Week of ${date}`;
}

export function formatEditionDate(date: string, locale = "en-GB"): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
