"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MyListPanel } from "@/components/MyList";
import TickerSearch from "@/components/TickerSearch";
import { tabHref, type StocksTab } from "@/components/StocksNav";

// The Stocks area's front door: one search box. One ticker opens its price
// history, several open the comparison; nothing is suggested before the
// visitor types (see TickerSearch).

export default function StocksHub() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const tickers = [...new Set(value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean))];

  const locale = () => (window.location.pathname.startsWith("/es/") ? "/es" : "");
  const open = (tab: StocksTab) => {
    if (tickers.length === 0) return;
    router.push(locale() + tabHref(tab, tickers, null));
  };
  // One ticker opens its company page: price history plus key figures where we have them.
  const openCompany = () => {
    if (tickers.length === 1) router.push(`${locale()}/tools/stocks/${encodeURIComponent(tickers[0])}`);
  };

  const button = "px-4 py-2.5 rounded-lg text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div className="max-w-2xl mx-auto">
      <label htmlFor="stocks-search" className="block text-sm text-gray-300 mb-2">
        Type a company name or ticker. Add more, separated by commas, to compare them.
      </label>
      <TickerSearch
        id="stocks-search"
        multi
        value={value}
        onChange={setValue}
        onEnter={() => (tickers.length > 1 ? open("compare") : openCompany())}
        placeholder="e.g. Apple, or AAPL, MSFT"
        ariaLabel="Search stocks"
        className="w-full"
      />
      <div className="flex flex-wrap gap-2 mt-3">
        <button onClick={openCompany} disabled={tickers.length !== 1} className={`${button} bg-blue-600 hover:bg-blue-500 text-white`}>
          🏢 Company page
        </button>
        <button onClick={() => open("compare")} disabled={tickers.length < 2} className={`${button} bg-[#111827] border border-gray-700 text-gray-200 hover:text-white`}>
          📉 Compare {tickers.length > 1 ? tickers.length : ""}
        </button>
        <button onClick={() => open("portfolio")} disabled={tickers.length === 0} className={`${button} bg-[#111827] border border-gray-700 text-gray-200 hover:text-white`}>
          📊 Analyse as a portfolio
        </button>
      </div>
      {tickers.length > 4 && (
        <p className="text-xs text-gray-500 mt-2">Compare shows the first four; a portfolio takes up to eight.</p>
      )}
      <MyListPanel />
      <p className="text-sm text-gray-400 mt-8 text-center">
        Don&apos;t have a company in mind?{" "}
        <Link href="/tools/stock-screener" className="text-blue-400 hover:text-blue-300 font-semibold">
          Filter the S&amp;P 500, Nasdaq-100, FTSE 100 or IBEX 35 by measures you choose →
        </Link>
      </p>
    </div>
  );
}
