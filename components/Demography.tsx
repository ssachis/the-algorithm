"use client";
import { useEffect, useRef, useState } from "react";
import { MARKETS, marketLabel, type Market } from "@/lib/market";

// Nav menu on the results screen: pick the market (region) to search within.
// Picking a new market re-runs the search for that region (cached after the first time).
export default function Demography({
  market,
  onMarket,
  busy,
  error,
}: {
  market: Market;
  onMarket: (m: Market) => void;
  busy?: boolean;
  error?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = marketLabel(market);
  return (
    <div className="demo-menu" ref={ref}>
      <button
        className="ghost"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-pressed={open}
        aria-label={`Demography: ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="demo-long">Demography{market !== "global" ? ` · ${label}` : ""}</span>
        {/* phones: just the region, e.g. "US", to save room in the top bar */}
        <span className="demo-short">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          {market !== "global" && <span className="demo-code">{market === "GB" ? "UK" : market}</span>}
        </span>
        {busy ? (
          <span className="demo-spin" aria-label="Updating" />
        ) : (
          <svg className={`demo-caret ${open ? "open" : ""}`} width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      {open && (
        <div className="demo-pop" role="dialog" aria-label="Demography">
          <span className="eyebrow">Demography</span>
          <h4 className="serif">Show Shorts popular in</h4>
          <div className="market-pick" role="radiogroup" aria-label="Show Shorts popular in">
            {MARKETS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={market === m.id}
                className="market-chip"
                disabled={busy}
                onClick={() => onMarket(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {busy && <p className="demo-note">Searching in {label}…</p>}
          {error && <p className="demo-note demo-err">{error}</p>}
        </div>
      )}
    </div>
  );
}
