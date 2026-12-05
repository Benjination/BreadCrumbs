import { useState, type FormEvent } from "react";
import { createJournalEntry, getEntryErrorMessage } from "../services/entryService";
import { appendSpeechText } from "../utils/formatSpeechText";
import { VoiceInputButton } from "./VoiceInputButton";

interface LogEntryComposerProps {
  selectedDate: string;
  onSaved: (entryId: string) => void;
}

export function LogEntryComposer({ selectedDate, onSaved }: LogEntryComposerProps) {
  const [entry, setEntry] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function addTranscript(transcript: string) {
    setEntry((current) => appendSpeechText(current, transcript));
    setNotice("");
    setError("");
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry.trim() || saving) return;

    setSaving(true);
    setNotice("");
    setError("");
    try {
      const entryId = await createJournalEntry({ localDate: selectedDate, text: entry });
      setEntry("");
      setNotice("Your entry was saved to your private journal.");
      onSaved(entryId);
    } catch (reason) {
      setError(getEntryErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="entry-card" onSubmit={saveEntry} aria-label="New journal entry">
      <div className="entry-card-heading">
        <div>
          <p className="section-eyebrow">A note to remember</p>
          <h2>What happened today?</h2>
        </div>
        <span className="private-label"><LockIcon /> Just for you</span>
      </div>

      <label className="visually-hidden" htmlFor="journal-entry">Write your journal entry</label>
      <textarea
        id="journal-entry"
        className="entry-textarea"
        value={entry}
        onChange={(event) => {
          setEntry(event.target.value);
          setNotice("");
          setError("");
        }}
        placeholder="The small things count. What would you like to remember?"
        rows={9}
        maxLength={10000}
      />

      <div className="entry-tools-row">
        <VoiceInputButton onTranscript={addTranscript} />
        <span className="character-count">{entry.length.toLocaleString()} / 10,000</span>
      </div>

      {notice && <p className="form-message saved-message" role="status">{notice}</p>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}

      <div className="entry-submit-row">
        <p className="entry-date-note">Entry date: <strong>{selectedDate}</strong></p>
        <button className="primary-button save-entry-button" type="submit" disabled={!entry.trim() || saving}>
          {saving ? "Saving…" : "Save entry"} {!saving && <ArrowIcon />}
        </button>
      </div>
    </form>
  );
}

function LockIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  );
}