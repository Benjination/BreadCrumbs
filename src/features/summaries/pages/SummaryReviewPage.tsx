import { useEffect, useRef, useState } from "react";
import type { TouchEvent } from "react";
import { getJournalEntriesForRange } from "../../journal/services/entryService";
import type { JournalEntry } from "../../journal/types";
import { BrandLogo } from "../../../shared/components/BrandLogo";
import { getManualSummaries, saveManualSummary } from "../services/summaryService";
import type { ManualSummary } from "../services/summaryService";
import { postSummary } from "../../friends/services/feedService";

interface SummaryReviewPageProps {
  email: string;
  signOutError: string;
  onBack: () => void;
  onOpenFeed: () => void;
  onSignOut: () => void;
}

function dateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  return dateValue(new Date(year, month - 1, day + days));
}

function displayDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(year, month - 1, day));
}

export function SummaryReviewPage({ email, signOutError, onBack, onOpenFeed, onSignOut }: SummaryReviewPageProps) {
  const today = dateValue(new Date());
  const [endDate, setEndDate] = useState(today);
  const [startDate, setStartDate] = useState(() => addDays(today, -7));
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [summaries, setSummaries] = useState<ManualSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [text, setText] = useState("");
  const [savedText, setSavedText] = useState("");
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [summariesLoading, setSummariesLoading] = useState(true);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [entriesError, setEntriesError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState<"entries" | "summary">("entries");
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const dirty = text !== savedText;
  const validRange = !!startDate && !!endDate && startDate <= endDate;

  useEffect(() => {
    let active = true;
    setSummariesLoading(true);
    getManualSummaries().then((items) => { if (active) { setSummaries(items); setHistoryReady(true); setSummaryError(""); } })
      .catch(() => { if (active) { setHistoryReady(false); setSummaryError("Couldn't load saved summaries. Check your connection and try again."); } })
      .finally(() => { if (active) setSummariesLoading(false); });
    return () => { active = false; };
  }, [historyRefresh]);

  useEffect(() => {
    let active = true;
    if (!validRange) {
      setEntries([]);
      setEntriesLoading(false);
      return () => { active = false; };
    }
    setEntriesLoading(true);
    setEntriesError("");
    getJournalEntriesForRange(startDate, endDate)
      .then((items) => { if (active) setEntries(items); })
      .catch(() => { if (active) { setEntries([]); setEntriesError("Couldn't load entries for this period. Check your connection and try again."); } })
      .finally(() => { if (active) setEntriesLoading(false); });
    return () => { active = false; };
  }, [startDate, endDate, validRange]);

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (dirty || saving) event.preventDefault();
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [dirty, saving]);

  function changeRange(start: string, end: string, message = "") {
    setStartDate(start);
    setEndDate(end);
    setSelectedId("");
    setSavedText("");
    setNotice(message);
  }

  function selectSummary(id: string) {
    if (dirty && !window.confirm("Discard your unsaved summary changes?")) return;
    const item = summaries.find((summary) => summary.id === id);
    setSelectedId(id);
    setText(item?.text ?? "");
    setSavedText(item?.text ?? "");
    if (item) { setStartDate(item.startDate); setEndDate(item.endDate); }
    setNotice("");
    setSummaryError("");
  }

  async function saveSummary(share = false) {
    if (share && !window.confirm("Post this summary to your friends feed? Current and future friends can see it. Your journal entries remain private.")) return;
    setSaving(true);
    setSummaryError("");
    setNotice("");
    try {
      const id = await saveManualSummary({ id: selectedId, startDate, endDate, text });
      setSelectedId(id);
      setText(text.trim());
      setSavedText(text.trim());
      let postFailed = false;
      if (share) {
        try {
          await postSummary({ id, startDate, endDate, text });
        } catch {
          postFailed = true;
          setSummaryError("Your summary was saved privately, but couldn't be posted. Please try again.");
        }
      }
      if (!postFailed) setNotice(share ? "Summary posted to your friends feed." : "Summary saved privately.");
      try {
        setSummaries(await getManualSummaries());
        setHistoryReady(true);
      } catch {
        setHistoryReady(false);
        if (!postFailed) setSummaryError("Your summary was saved, but the saved summaries list couldn't be refreshed.");
      }
    } catch {
      setSummaryError("Couldn't save your summary. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  function sinceLastSummary() {
    const last = summaries.find((item) => item.endDate <= endDate);
    if (!last) {
      changeRange(addDays(endDate, -7), endDate, "No earlier summary found; showing the previous seven days and the selected date.");
    } else {
      const start = addDays(last.endDate, 1);
      changeRange(start, endDate, start > endDate
        ? "Your latest summary already covers this date. Choose a later summary date to see new days."
        : `Starting the day after your summary ending ${displayDate(last.endDate)}.`);
    }
  }

  function leave(action: () => void) {
    if (saving) return;
    if (!dirty || window.confirm("Leave without saving your summary?")) action();
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || !window.matchMedia("(orientation: portrait), (max-width: 700px)").matches) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) setPanel(dx < 0 ? "summary" : "entries");
  }

  return (
    <main className="journal-page summary-page">
      <header className="journal-topbar">
        <BrandLogo className="journal-brand" href="#/journal" ariaLabel="Back to journal" onClick={() => leave(onBack)} />
        <div className="account-menu">
          <span className="account-avatar" aria-hidden="true">{(email[0] ?? "B").toUpperCase()}</span>
          <span className="account-email">{email || "Your account"}</span>
          <button className="sign-out-button" type="button" onClick={() => leave(onSignOut)}>Sign out</button>
        </div>
      </header>
      {signOutError && <p className="journal-error" role="alert">{signOutError}</p>}
      <div className="summary-content">
        <button className="settings-back-button" type="button" onClick={() => leave(onBack)}>← Back to journal</button>
        <section className="settings-heading summary-heading" aria-labelledby="summary-title">
          <p className="section-eyebrow">A little perspective</p>
          <h1 id="summary-title">Your reflections.</h1>
          <p>Gather the moments you’ve written down, and tell the story in your own words.</p>
        </section>
        <section className="summary-controls" aria-label="Summary period">
          <div className="summary-control-heading"><div><p className="section-eyebrow">Choose your window</p><h2>Look back at your days</h2></div><span className="summary-private">Just for you</span></div>
          <div className="summary-date-fields">
            <label>From <input type="date" value={startDate} max={endDate} disabled={saving} onChange={(event) => { if (event.target.value) changeRange(event.target.value, endDate); }} /></label>
            <label>Summary date <input type="date" value={endDate} max={today} disabled={saving} onChange={(event) => { if (event.target.value) changeRange(startDate > event.target.value ? event.target.value : startDate, event.target.value); }} /></label>
          </div>
          <div className="summary-presets" aria-label="Quick date ranges">
            <button type="button" disabled={saving} onClick={() => changeRange(addDays(endDate, -7), endDate)}>Previous 7 days</button>
            <button type="button" disabled={saving} onClick={() => changeRange(today, today)}>Today</button>
            <button type="button" disabled={saving || summariesLoading || !historyReady} onClick={sinceLastSummary}>Since my last summary</button>
          </div>
          <p className="summary-range-caption">Dates include both the start and summary date.</p>
          <label className="saved-summary-label" htmlFor="saved-summary">Saved summaries</label>
          <select id="saved-summary" className="entry-select" value={selectedId} disabled={saving || summariesLoading} onChange={(event) => selectSummary(event.target.value)}>
            <option value="">New summary</option>
            {summaries.map((item) => <option key={item.id} value={item.id}>{displayDate(item.startDate)} – {displayDate(item.endDate)} · {item.text.replace(/\s+/g, " ").slice(0, 40)}</option>)}
          </select>
          {notice && <p className="form-message success-message" role="status">{notice}</p>}
          {summaryError && <p className="form-message error-message" role="alert">{summaryError}</p>}
          {!historyReady && !summariesLoading && <button className="text-button" type="button" onClick={() => setHistoryRefresh((value) => value + 1)}>Retry loading saved summaries</button>}
        </section>
        <div className="summary-panel-toggle" aria-label="Choose a panel">
          <button type="button" aria-pressed={panel === "entries"} onClick={() => setPanel("entries")}>Journal entries</button>
          <button type="button" aria-pressed={panel === "summary"} onClick={() => setPanel("summary")}>Your summary</button>
        </div>
        <p className="summary-swipe-hint">Switch panels above or swipe left and right.</p>
        <div className={`summary-workspace showing-${panel}`} onTouchStart={(event) => { touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }} onTouchEnd={onTouchEnd}>
          <section className="summary-panel summary-entries" aria-labelledby="timeline-title">
            <p className="section-eyebrow">The moments in between</p>
            <h2 id="timeline-title">Your timeline</h2>
            <p className="summary-panel-description">{validRange ? `${displayDate(startDate)} – ${displayDate(endDate)}` : "No new days in this range."}</p>
            {entriesLoading ? <p className="summary-empty">Gathering your entries…</p> : entriesError ? <p className="form-message error-message" role="alert">{entriesError}</p> : entries.length === 0 ? <p className="summary-empty">No entries in this time window yet.</p> : (
              <ol className="summary-timeline">{entries.map((entry) => <li key={entry.id}><time dateTime={entry.localDate}>{displayDate(entry.localDate)}{entry.createdAt && ` · ${entry.createdAt.toDate().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`}</time><p>{entry.text}</p></li>)}</ol>
            )}
          </section>
          <section className="summary-panel summary-editor" aria-labelledby="manual-summary-title">
            <p className="section-eyebrow">In your own words</p>
            <h2 id="manual-summary-title">Make meaning of it all</h2>
            <p className="summary-panel-description">What stood out? What would you like to remember?</p>
            <label className="visually-hidden" htmlFor="manual-summary">Your summary</label>
            <textarea id="manual-summary" className="entry-textarea" placeholder="This time was filled with…" value={text} maxLength={20000} disabled={saving} onChange={(event) => { setText(event.target.value); setNotice(""); }} />
            <div className="summary-save-row">
              <span className="character-count">{text.length.toLocaleString()} / 20,000</span>
              <div className="summary-actions">
                <button className="secondary-button" type="button" disabled={saving || !validRange || !text.trim()} onClick={() => void saveSummary()}>{saving ? "Working…" : selectedId ? "Save changes" : "Save summary"}</button>
                <button className="primary-button" type="button" disabled={saving || !validRange || !text.trim()} onClick={() => void saveSummary(true)}>Post summary</button>
              </div>
            </div>
            <p className="summary-sharing-note">Saving is private. Posting shares this summary with your current and future friends, not your journal entries. Reposting updates the existing post.</p>
            {notice && <p className="form-message success-message" role="status">{notice}</p>}
            {summaryError && <p className="form-message error-message" role="alert">{summaryError}</p>}
            <button type="button" className="text-button summary-feed-link" onClick={() => leave(onOpenFeed)}>View friends feed →</button>
            <aside className="summary-ai-note"><span aria-hidden="true">✦</span><div><strong>AI summaries · Coming Soon</strong><p>More ways to tell your story are on the way.</p></div></aside>
          </section>
        </div>
      </div>
    </main>
  );
}