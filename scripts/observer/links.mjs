/**
 * Links in what the Observer agent writes.
 *
 * The agent never writes a URL. It cites news with the short ref a tool gave it,
 * [text](ref:s12), and points to the site with a key from INTERNAL_LINKS,
 * [text](link:lending). This file checks every target is one of those and turns
 * them into real URLs, so a link can't be mistyped or invented. Plain JS so
 * run.mjs (Node, no build step) and the Vitest suite can both import it.
 */

export const LINK = /\[([^\]]+)\]\(([^)\s]*)\)/g;

/**
 * Pages the agent may link to, with the description it sees. Tools and glossary
 * entries a macro story can lead a reader to. The stock screener and company
 * pages are left out on purpose: a link from market commentary to named shares
 * would edge towards a recommendation (UK MAR).
 */
export const INTERNAL_LINKS = {
  lending: { path: "/tools/lending", about: "Mortgage and loan calculator: monthly payment, total interest, overpayments" },
  "take-home-pay": { path: "/tools/take-home-pay", about: "UK take-home pay calculator: salary after income tax, NI, pension and student loan" },
  "personal-budget": { path: "/tools/personal-budget", about: "Personal budget planner: income against bills and spending" },
  "compound-interest": { path: "/tools/compound-interest", about: "Compound interest calculator: how savings grow at a given rate" },
  "investment-return": { path: "/tools/investment-return", about: "Investment return calculator: the real annual return (XIRR) on dated deposits and withdrawals" },
  "life-plan": { path: "/tools/life-plan", about: "Life plan: a household's savings, home, debts and net worth year by year" },
  "cash-flow": { path: "/tools/cash-flow", about: "13-week cash flow forecast for a business: receipts, supplier payments, payroll" },
  "annual-budget": { path: "/tools/annual-budget", about: "Annual budget for a business" },
  "macro-dashboard": { path: "/tools/macro-dashboard", about: "US macro dashboard: inflation, rates, jobs and growth from FRED" },
  "glossary-compound-interest": { path: "/glossary#compound-interest", about: "Glossary: compound interest" },
  "glossary-cash-flow": { path: "/glossary#cash-flow", about: "Glossary: cash flow" },
  "glossary-working-capital": { path: "/glossary#working-capital", about: "Glossary: working capital" },
  "glossary-leverage": { path: "/glossary#leverage", about: "Glossary: leverage" },
  "glossary-liquidity": { path: "/glossary#liquidity", about: "Glossary: liquidity" },
  "glossary-free-cash-flow": { path: "/glossary#free-cash-flow", about: "Glossary: free cash flow" },
  "glossary-debt-to-equity": { path: "/glossary#debt-to-equity", about: "Glossary: debt-to-equity" },
  "glossary-savings-rate": { path: "/glossary#savings-rate", about: "Glossary: savings rate" },
};

/** The list the agent is shown in its user message. */
export function internalLinksForPrompt(links = INTERNAL_LINKS) {
  return Object.entries(links)
    .map(([key, { about }]) => `- ${key}: ${about}`)
    .join("\n");
}

/** What a link target points at: a news ref ("s12", also accepted bare), an internal key, or nothing known. */
function lookup(target, refs, links) {
  if (target.startsWith("link:")) {
    const key = target.slice(5);
    return links[key] ? { url: links[key].path, ref: null } : null;
  }
  const ref = target.replace(/^ref:/, "");
  const source = refs.get(ref);
  return source ? { url: source.url, ref } : null;
}

/** Every link target in these Markdown texts that is neither a known ref nor a known internal key. */
export function unknownTargets(texts, refs, links = INTERNAL_LINKS) {
  const bad = new Set();
  for (const text of texts) {
    for (const [, , target] of String(text).matchAll(LINK)) {
      if (!lookup(target, refs, links)) bad.add(target);
    }
  }
  return [...bad];
}

/** News refs cited in these texts, in order of first use. */
export function citedRefs(texts, refs, links = INTERNAL_LINKS) {
  const cited = [];
  for (const text of texts) {
    for (const [, , target] of String(text).matchAll(LINK)) {
      const hit = lookup(target, refs, links);
      if (hit?.ref && !cited.includes(hit.ref)) cited.push(hit.ref);
    }
  }
  return cited;
}

/** Replaces each ref or key with its URL; a link to anything unknown keeps only its text. */
export function resolveLinks(text, refs, links = INTERNAL_LINKS) {
  return String(text).replace(LINK, (_whole, label, target) => {
    const hit = lookup(target, refs, links);
    return hit ? `[${label}](${hit.url})` : label;
  });
}

/** Removes every link, keeping its text: for fields that must stay plain. */
export function stripLinks(text) {
  return String(text).replace(LINK, "$1");
}
