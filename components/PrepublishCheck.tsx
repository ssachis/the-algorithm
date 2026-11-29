"use client";
import { useState } from "react";
import { WaveLoader } from "./WaveMotif";
import { formatX } from "@/lib/score";
import type { PrepublishResult } from "@/lib/prepublish";

// "Check a draft before you post": compares a draft's title, length, hashtags and date with the strongest
// Shorts on the same idea (POST /api/prepublish). Same evidence discipline as the results: checks are measured,
// suggestions are AI hypotheses, and what we can't see is said plainly.

const STATUS: Record<"good" | "consider" | "unknown", string> = { good: "Looks good", consider: "Consider", unknown: "Not enough data" };

export default function PrepublishCheck({
  market,
  exampleUrl,
  onBack,
}: {
  market: string;
  exampleUrl: string;
  onBack: () => void;
}) {
  const [reference, setReference] = useState("");
  const [title, setTitle] = useState("");
  const [length, setLength] = useState("");
  const [tags, setTags] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PrepublishResult | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/prepublish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: reference.trim(),
          market,
          draft: {
            title: title.trim(),
            durationSec: Number(length) > 0 ? Number(length) : undefined,
            hashtags: tags
              .split(/[\s,]+/)
              .map((t) => t.trim())
              .filter(Boolean),
            postAt: date || undefined,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
      setResult(json as PrepublishResult);
      requestAnimationFrame(() => document.getElementById("pp-results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const good = result?.checks.filter((c) => c.status === "good").length ?? 0;
  const consider = result?.checks.filter((c) => c.status === "consider").length ?? 0;

  return (
    <section className="pp rise">
      <button className="linkbtn pp-back" onClick={onBack}>
        ← Back
      </button>
      <span className="eyebrow">Before you post</span>
      <h1 className="serif pp-title">
        Check your <em>draft.</em>
      </h1>
      <p className="pp-lede">
        Compare your title, length, hashtags and post date with the strongest Shorts on the same idea.
      </p>

      <form className="card card-pad pp-form" onSubmit={run}>
        <label className="pp-field">
          <span>A Short on the same idea</span>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Paste a YouTube Short link…"
            inputMode="url"
            required
          />
          <button type="button" className="linkbtn pp-hint" onClick={() => setReference(exampleUrl)}>
            use the example Short
          </button>
        </label>
        <label className="pp-field">
          <span>Your draft title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What you plan to call it" required />
        </label>
        <div className="pp-row">
          <label className="pp-field">
            <span>Length (seconds)</span>
            <input value={length} onChange={(e) => setLength(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 24" inputMode="numeric" />
          </label>
          <label className="pp-field">
            <span>Post date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label className="pp-field">
          <span>Hashtags</span>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#dayinmylife #office" />
        </label>
        <button className="btn pp-submit" type="submit" disabled={busy || !reference.trim() || !title.trim()}>
          {busy ? "Checking…" : "Check my draft"}
        </button>
        {error && <div className="error">{error}</div>}
      </form>

      {busy && (
        <div className="pp-loading">
          <WaveLoader width={200} />
          <p className="faint">Comparing with the strongest versions…</p>
        </div>
      )}

      {result && (
        <div id="pp-results" className="pp-results">
          <div className="pp-summary">
            <span className="eyebrow">
              Compared with {result.comparedAgainst} Shorts on &ldquo;{result.idea}&rdquo;
            </span>
            <h2 className="serif">
              {good} look{good === 1 ? "s" : ""} good{consider ? <>, {consider} to consider.</> : "."}
            </h2>
          </div>

          <div className="card card-pad">
            <span className="bucket-tag observed">Observed</span>
            <ul className="pp-checks">
              {result.checks.map((c) => (
                <li key={c.id} className="pp-check">
                  <span className={`pp-status ${c.status}`}>{STATUS[c.status]}</span>
                  <div>
                    <b>{c.label}</b>
                    <p>{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {result.suggestions.length > 0 && (
            <div className="card card-pad">
              <span className="bucket-tag hypothesis">{result.ai ? "Suggestions" : "To consider"}</span>
              <ul className="pp-list">
                {result.suggestions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {result.titleIdeas.length > 0 && (
            <div className="card card-pad">
              <span className="eyebrow">Title ideas</span>
              <ul className="pp-titles">
                {result.titleIdeas.map((t) => (
                  <li key={t}>
                    <span className="serif">{t}</span>
                    <button type="button" className="linkbtn" onClick={() => setTitle(t)}>
                      use this
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card card-pad">
            <span className="eyebrow">The strongest versions</span>
            <ul className="pp-strong">
              {result.strongest.map((v) => (
                <li key={v.url}>
                  <a href={v.url} target="_blank" rel="noreferrer">
                    {v.title.replace(/#\w+/g, "").trim()}
                  </a>
                  <span className="faint">{formatX(v.outperformance)} their usual</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card card-pad pp-unknown">
            <span className="bucket-tag unknown">Unknown</span>
            <ul className="pp-list">
              {result.unknowns.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
