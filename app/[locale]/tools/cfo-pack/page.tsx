import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { messagesMetadata } from "@/lib/page-metadata";
import CfoPack from "@/components/CfoPack";
import RelatedTools from "@/components/RelatedTools";
import ContactLink from "@/components/ContactLink";

// Trial balance → CFO pack. The tool is a client component; the explainer
// under it is server-rendered so search engines see what the page does.

export const generateMetadata = messagesMetadata("cfo-pack", "/tools/cfo-pack");

export default async function CfoPackPage() {
  const t = await getTranslations("cfoPack");
  const tc = await getTranslations("toolCommon");
  const faqs = [1, 2, 3, 4, 5] as const;

  return (
    <main className="min-h-screen bg-[#0a0f1e] text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebApplication",
              "name": "Trial Balance to CFO Pack",
              "description": "Upload a trial balance from Xero, QuickBooks, Sage, QuickFile or any accounting package and get a P&L, balance sheet, ratios, break-even, cash runway and an indicative valuation in seconds. Free, no signup, nothing uploaded.",
              "url": "https://www.financeplots.com/tools/cfo-pack",
              "applicationCategory": "FinanceApplication",
              "operatingSystem": "Web",
              "offers": { "@type": "Offer", "price": "0", "priceCurrency": "GBP" },
              "provider": { "@type": "Organization", "name": "FinancePlots", "url": "https://www.financeplots.com" },
            },
            {
              "@type": "FAQPage",
              "mainEntity": faqs.map((n) => ({
                "@type": "Question",
                "name": t(`faq${n}q`),
                "acceptedAnswer": { "@type": "Answer", "text": t(`faq${n}a`) },
              })),
            },
          ],
        }) }}
      />
      <div className="fixed top-[65px] left-0 right-0 z-40 bg-[#0d1426]/95 backdrop-blur border-b border-gray-800 px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center gap-3 min-w-0">
          <Link href="/tools/business" className="text-gray-400 hover:text-white text-sm transition shrink-0 whitespace-nowrap">{tc("backBusiness")}</Link>
          <span className="text-gray-700 hidden sm:block">|</span>
          <h1 className="text-white font-bold text-sm sm:text-base truncate">{t("pageTitle")}</h1>
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider border border-amber-500/40 bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-full">{t("betaBadge")}</span>
          <span className="text-gray-500 text-sm hidden md:block truncate">· {t("pageSubtitle")}</span>
        </div>
      </div>

      <div className="pt-[133px] pb-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <p className="text-gray-400 mb-4 max-w-3xl">{t("intro")}</p>
          <div className="mb-6 max-w-3xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <span className="font-bold">{t("betaBadge")}:</span> {t("betaNote")}{" "}
            <ContactLink className="underline hover:text-white">{t("betaContact")}</ContactLink>
          </div>
          <CfoPack />

          <section className="mt-14 grid md:grid-cols-2 gap-x-10 gap-y-8 text-sm text-gray-400 leading-relaxed max-w-5xl">
            <div>
              <h2 className="text-white font-bold text-base mb-3">{t("howTitle")}</h2>
              <ol className="list-decimal pl-5 space-y-2">
                <li>{t("how1")}</li>
                <li>{t("how2")}</li>
                <li>{t("how3")}</li>
              </ol>
            </div>
            {faqs.map((n) => (
              <div key={n}>
                <h2 className="text-white font-bold text-base mb-3">{t(`faq${n}q`)}</h2>
                <p>{t(`faq${n}a`)}</p>
              </div>
            ))}
          </section>
        </div>
      </div>

      <RelatedTools current="cfo-pack" />
      <p className="text-center text-xs text-gray-600 pb-8 px-4">{tc("disclaimer")}</p>
    </main>
  );
}
