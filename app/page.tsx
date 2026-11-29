"use client";
import { useEffect, useState } from "react";
import DropInput from "@/components/DropInput";
import { WaveLoader, WaveMotif } from "@/components/WaveMotif";
import { type Mode } from "@/components/RippleMap";
import CurrentCanvas, { ShortCard } from "@/components/CurrentCanvas";
import VideoPanel from "@/components/VideoPanel";
import VideoList, { SORTS, type Sort } from "@/components/VideoList";
import Verdict from "@/components/Verdict";
import HowItWorks from "@/components/HowItWorks";
import Logo from "@/components/Logo";
import Lede from "@/components/Lede";
import Playbook from "@/components/Playbook";
import Insights from "@/components/Insights";
import ShareCard from "@/components/ShareCard";
import Demography from "@/components/Demography";
import PrepublishCheck from "@/components/PrepublishCheck";
import { TwinCard } from "@/components/Sources";
import type { AnalyzeResponse } from "@/lib/types";
import { isMarket, type Market } from "@/lib/market";

const MARKET_KEY = "wave.market";
const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL ?? "";

type Phase = "idle" | "loading" | "done" | "check";

const LOADING_LINES = [
  "Reading the original video…",
  "Looking for related videos…",
  "Comparing creator baselines…",
  "Laying out your content landscape…",
];

// "See an example" opens a real Short preloaded in demo/MRRBEm8c-JI.json (no quota, works offline).
// Refresh it with: /api/preload?url=https://youtube.com/shorts/MRRBEm8c-JI
const DEMO_URL = "https://youtube.com/shorts/MRRBEm8c-JI";

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [data, setData] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("views");
  const [view, setView] = useState<"waves" | "grid" | "list" | "insights">("waves");
  const [sort, setSort] = useState<Sort>("similar");
  const [selectedId, setSelectedId] = useState<string>("");
  const [showWhy, setShowWhy] = useState(false);
  const [hidePlaybook, setHidePlaybook] = useState(true);
  const [ledeAway, setLedeAway] = useState(false);
  const [line, setLine] = useState(0);
  const [market, setMarket] = useState<Market>("global");
  const [lastUrl, setLastUrl] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Remember the creator's market between visits (best effort; storage can be unavailable).
  useEffect(() => {
    try {
      const m = localStorage.getItem(MARKET_KEY);
      if (isMarket(m)) setMarket(m);
    } catch {}
  }, []);
  function pickMarket(m: Market) {
    setMarket(m);
    try {
      localStorage.setItem(MARKET_KEY, m);
    } catch {}
  }

  useEffect(() => {
    if (phase !== "loading") return;
    const t = setInterval(() => setLine((l) => (l + 1) % LOADING_LINES.length), 1400);
    return () => clearInterval(t);
  }, [phase]);

  async function analyze(url: string, m: Market = market) {
    setError(null);
    setPhase("loading");
    setLine(0);
    setLastUrl(url);
    try {
      const d = await fetchAnalysis(url, m);
      setData(d);
      setSelectedId(""); // nothing selected by default: the canvas uses the full width
      setHidePlaybook(true);
      setShowWhy(false);
      setMode("views");
      setView("waves");
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setPhase("idle");
    }
  }

  async function fetchAnalysis(url: string, m: Market): Promise<AnalyzeResponse> {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, market: m }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
    return json as AnalyzeResponse;
  }

  /** Demography menu: re-run the same Short for another market without leaving the results screen. */
  async function changeMarket(m: Market) {
    if (!lastUrl || m === resMarket) return;
    const prev = market;
    pickMarket(m);
    setDemoError(null);
    setRefreshing(true);
    try {
      const d = await fetchAnalysis(lastUrl, m);
      setData(d);
      setSelectedId("");
    } catch (e) {
      pickMarket(prev);
      setDemoError(e instanceof Error ? e.message : "Couldn't search that region right now.");
    } finally {
      setRefreshing(false);
    }
  }

  // The region picked in Demography decides the search; results are shown as returned.
  const resMarket: Market = isMarket(data?.market) ? (data!.market as Market) : "global";
  const shownSimilar = data ? data.similar : [];
  const shown: AnalyzeResponse | null = data ? { ...data, similar: shownSimilar } : null;

  const all = data ? [data.original, ...shownSimilar] : [];
  const selected = all.find((v) => v.id === selectedId) ?? null;

  // Esc closes the inspector.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="shell">
      {phase !== "done" && (
      <header className="topbar">
        <a
          href="/"
          className="wordmark"
          onClick={(e) => {
            e.preventDefault();
            setPhase("idle");
            setData(null);
          }}
        >
          <Logo />
        </a>
        <span className="eyebrow">Creator intelligence</span>
      </header>
      )}

      {phase === "idle" && (
        <section className="hero">
          <div className="hero-rings">
            <WaveMotif width={980} height={420} />
          </div>
          <div className="hero-inner rise">
            <span className="eyebrow">Every idea makes waves.</span>
            <h1 className="serif">
              See where your idea
              <br />
              <em>travels.</em>
            </h1>
            <p className="lede">
              Find Shorts built around a similar idea, compare how they performed against their creators&apos;
              usual reach, and see what the public data can actually tell you.
            </p>
            <DropInput onSubmit={(u) => analyze(u)} />
            {error && <div className="error">{error}</div>}
            <div style={{ marginTop: 18 }}>
              <button className="linkbtn" onClick={() => analyze(DEMO_URL)}>
                or see an example
              </button>
              <span className="faint landing-sep" aria-hidden>
                ·
              </span>
              <button className="linkbtn" onClick={() => setPhase("check")}>
                check a draft before you post
              </button>
            </div>
          </div>
        </section>
      )}
      {phase === "idle" && <HowItWorks />}

      {phase === "check" && (
        <PrepublishCheck market={market} exampleUrl={DEMO_URL} onBack={() => setPhase("idle")} />
      )}

      {phase === "loading" && (
        <section className="loading">
          <div>
            <WaveLoader width={260} />
            <p className="serif" style={{ fontSize: 24 }}>{LOADING_LINES[line]}</p>
          </div>
        </section>
      )}

      {phase === "done" && data && shown && (
        <div className="fs">

          <div className={`fs-body ${selected || !hidePlaybook ? "with-inspector" : ""}`}>
            <div className={`fs-canvas ${refreshing ? "is-refreshing" : ""}`}>
            <header className="fs-top">
              <a
                href="/"
                className="wordmark"
                onClick={(e) => {
                  e.preventDefault();
                  setPhase("idle");
                  setData(null);
                }}
              >
                <Logo />
              </a>
              <span className="fs-query" />
              <nav className="fs-actions">
                <Demography
                  market={resMarket}
                  onMarket={changeMarket}
                  busy={refreshing}
                  error={demoError}
                />
                <button
                  className="ghost"
                  aria-pressed={!hidePlaybook && !selected}
                  onClick={() => {
                    setSelectedId("");
                    setHidePlaybook((v) => !v);
                  }}
                >
                  <span className="nav-long">Try this next</span>
                  <span className="nav-short">Try next</span>
                </button>
                <button className="ghost" aria-pressed={showWhy} onClick={() => setShowWhy((v) => !v)}>
                  Why
                </button>
                <ShareCard data={shown} mode={mode} />
                {FEEDBACK_URL && (
                  <a
                    className="ghost feedback-btn"
                    href={FEEDBACK_URL}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Give feedback"
                  >
                    <span className="fb-long">Feedback</span>
                    <svg className="fb-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path
                        d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </a>
                )}
                <button
                  className="ghost"
                  onClick={() => {
                    setPhase("idle");
                    setData(null);
                  }}
                  aria-label="New search"
                >
                  <span className="nav-long">New</span>
                  <svg className="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </nav>
            </header>
              {view === "waves" && <Lede data={shown} mode={mode} away={ledeAway} />}
              {view === "waves" ? (
                <CurrentCanvas
                  original={data.original}
                  videos={shownSimilar}
                  mode={mode}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onMoved={setLedeAway}
                />
              ) : view === "grid" ? (
                <div className="waves-grid">
                  {[data.original, ...shownSimilar].map((v) => (
                    <ShortCard
                      key={v.id}
                      v={v}
                      mode={mode}
                      selected={selectedId === v.id}
                      isOrigin={v.id === data.original.id}
                      onClick={() => setSelectedId(v.id)}
                    />
                  ))}
                </div>
              ) : view === "list" ? (
                <VideoList videos={shownSimilar} sort={sort} selectedId={selectedId} onSelect={setSelectedId} />
              ) : (
                <Insights original={data.original} videos={shownSimilar} selectedId={selectedId} onSelect={setSelectedId} />
              )}


              <div className="dock" role="toolbar" aria-label="View options">
                <div className="dock-seg">
                  {(["waves", "grid", "list", "insights"] as const).map((v) => (
                    <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                      {v[0].toUpperCase() + v.slice(1)}
                    </button>
                  ))}
                </div>
                {view === "list" && <span className="dock-sep" />}
                {view === "list" && (
                  <div className="dock-seg">
                    {SORTS.map((s) => (
                      <button key={s.id} aria-pressed={sort === s.id} onClick={() => setSort(s.id)}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {!selected && !hidePlaybook && (
              <aside className="fs-inspector" aria-label="Your playbook">
                <Playbook data={shown} onPick={setSelectedId} onClose={() => setHidePlaybook(true)} />
              </aside>
            )}
            {selected && (
              <aside className="fs-inspector" aria-label="Selected Short">
                <button className="fs-close" onClick={() => setSelectedId("")} aria-label="Close inspector">
                  ×
                </button>
                <VideoPanel key={selected.id} video={selected} original={data.original} />
              </aside>
            )}
          </div>

          {showWhy && (
            <div className="sheet" role="dialog" aria-label="Why these outcomes differ">
              <button className="fs-close" onClick={() => setShowWhy(false)} aria-label="Close">
                ×
              </button>
              <TwinCard twins={data.elsewhere} />
              <Verdict verdict={data.verdict} original={data.original} videos={shownSimilar} />
              <p className="footer">
                Public metrics only. We never claim to know YouTube&apos;s internal ranking. Trend context powered by
                You.com.
              </p>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
