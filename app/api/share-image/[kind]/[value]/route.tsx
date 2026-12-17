import { getCompanyProfile } from "@/lib/company";
import { tryIncomeFlow } from "@/lib/edgar";
import { parseMortgageSlug } from "@/lib/mortgage-pages";
import { normaliseSymbol } from "@/lib/price-types";
import { parseSalarySlug } from "@/lib/salary-pages";
import { incomeShareImage, mortgageShareImage, salaryShareImage } from "@/lib/share-image";

// Share cards for the salary and mortgage pages: /api/share-image/salary/45000,
// /api/share-image/mortgage/200000 — and for US company pages,
// /api/share-image/income/AAPL ("where the revenue went"). Each page names its
// own card in its metadata (pageMetadata's `image`). Only amounts that have a
// page, and companies in our indices with a flow to draw, are drawn. The
// figures change once a tax year or once a 10-K, so the CDN keeps a card for a week.

const CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";

export async function GET(_req: Request, { params }: { params: Promise<{ kind: string; value: string }> }) {
  const { kind, value } = await params;
  let res: Response | null = null;
  if (kind === "salary") {
    const salary = parseSalarySlug(`${value}-after-tax`);
    if (salary !== null) res = salaryShareImage(salary);
  } else if (kind === "mortgage") {
    const amount = parseMortgageSlug(`${value}-mortgage`);
    if (amount !== null) res = mortgageShareImage(amount);
  } else if (kind === "income") {
    const ticker = normaliseSymbol(decodeURIComponent(value));
    const profile = ticker ? await getCompanyProfile(ticker) : null;
    if (ticker && profile) {
      const flow = await tryIncomeFlow(ticker);
      // The SEC didn't answer: say so without letting the CDN keep the miss.
      if (flow === "unavailable") return new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
      if (flow) res = incomeShareImage(profile.company.nombre, ticker, flow);
    }
  }
  if (!res) return new Response("Not found", { status: 404 });
  res.headers.set("Cache-Control", CACHE);
  return res;
}
