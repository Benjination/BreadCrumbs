import { useEffect, useState, type FormEvent } from "react";
import { getEntryErrorMessage, updateJournalEntry } from "../services/entryService";
import type { JournalEntry } from "../types";

interface DayEntriesDropdownProps {
  entries: JournalEntry[];
  loading: boolean;
  error: string;
  selectedEntryId: string;
  onSelect: (entryId: string) => void;
  onRefresh: () => void;
}

export function DayEntriesDropdown({
  entries,
  loading,
  error,
  selectedEntryId,
  onSelect,
  onRefresh,
}: DayEntriesDropdownProps) {
  const selectedEntry = entries.find((entry) => entry.id === selectedEntryId) ?? null;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");

  useEffect(() => {
    setEditing(false);
    setDraft(selectedEntry?.text ?? "");
    setSaveError("");
    setSaveNotice("");
  }, [selectedEntryId]);

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEntry || saving || !draft.trim()) return;

    setSaving(true);
    setSaveError("");
    setSaveNotice("");
    try {
      await updateJournalEntry(selectedEntry.id, draft);
      setEditing(false);
      setSaveNotice("Your changes were saved.");
      onRefresh();
    } catch (reason) {
      setSaveError(getEntryErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  function cancelEdit() {
    setDraft(selectedEntry?.text ?? "");
    setEditing(false);
    setSaveError("");
  }

  return (
    <section className="day-entries" aria-labelledby="day-entries-title">
      <div className="day-entries-heading">
        <div>
          <p className="section-eyebrow">From this day</p>
          <h2 id="day-entries-title">Your entries</h2>
        </div>
        <button className="refresh-entries-button" type="button" onClick={onRefresh} disabled={loading}>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      <label className="entry-select-label" htmlFor="day-entry-select">Choose an entry to read or edit</label>
      <select
        className="entry-select"
        id="day-entry-select"
        value={selectedEntryId}
        onChange={(event) => onSelect(event.target.value)}
        disabled={loading || entries.length === 0}
      >
        <option value="">
          {loading ? "Loading this day's entries…" : entries.length ? "Select an entry" : "No saved entries for this day"}
        </option>
        {entries.map((entry, index) => (
          <option value={entry.id} key={entry.id}>
            {formatEntryOption(entry, index)}
          </option>
        ))}
      </select>

      {error && (
        <div className="entry-load-error" role="alert">
          <p>{error}</p>
          <button className="text-button" type="button" onClick={onRefresh}>Try again</button>
        </div>
      )}

      {selectedEntry && (
        <article className="selected-entry" aria-label="Selected journal entry">
          <div className="selected-entry-meta">
            <span>{formatCreatedTime(selectedEntry)}</span>
            {!editing && (
              <button
                className="text-button edit-entry-button"
                type="button"
                onClick={() => {
                  setDraft(selectedEntry.text);
                  setEditing(true);
                  setSaveNotice("");
                  setSaveError("");
                }}
              >
                Edit entry
              </button>
            )}
          </div>

          {editing ? (
            <form className="edit-entry-form" onSubmit={saveEdit}>
              <label className="visually-hidden" htmlFor="edit-journal-entry">Edit journal entry</label>
              <textarea
                className="entry-textarea edit-entry-textarea"
                id="edit-journal-entry"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setSaveError("");
                }}
                maxLength={10_000}
                rows={7}
                required
              />
              <div className="edit-entry-actions">
                <span className="character-count">{draft.length.toLocaleString()} / 10,000</span>
                <button className="secondary-button cancel-edit-button" type="button" onClick={cancelEdit} disabled={saving}>Cancel</button>
                <button className="primary-button save-edit-button" type="submit" disabled={saving || !draft.trim()}>
                  {saving ? "Saving…" : "Save changes"}
                </button>
              </div>
              {saveError && <p className="form-message error-message" role="alert">{saveError}</p>}
            </form>
          ) : (
            <p className="selected-entry-text">{selectedEntry.text}</p>
          )}

          {saveNotice && <p className="form-message saved-message" role="status">{saveNotice}</p>}
        </article>
      )}
    </section>
  );
}

function formatEntryOption(entry: JournalEntry, index: number): string {
  const excerpt = entry.text.replace(/\s+/g, " ").trim();
  const label = excerpt.length > 64 ? `${excerpt.slice(0, 61)}…` : excerpt;
  const time = formatCreatedTime(entry);
  return `${String(index + 1).padStart(2, "0")} · ${time} · ${label}`;
}

function formatCreatedTime(entry: JournalEntry): string {
  if (!entry.createdAt) return "Saved entry";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(entry.createdAt.toDate());
}