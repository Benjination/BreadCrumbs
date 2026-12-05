import { useEffect, useState } from "react";
import { DayEntriesDropdown } from "../components/DayEntriesDropdown";
import { LogEntryComposer } from "../components/LogEntryComposer";
import { getEntryErrorMessage, getJournalEntriesForDate } from "../services/entryService";
import { observeIncomingFriendRequestCount } from "../../friends/services/friendsService";
import { getPost, markNotificationRead, observeNotifications } from "../../friends/services/postDetailsService";
import type { PostNotification } from "../../friends/services/postDetailsService";
import type { JournalEntry } from "../types";
import { BrandLogo } from "../../../shared/components/BrandLogo";
import breadImageUrl from "../../../../images/Bread.png";

interface JournalPageProps {
  email: string;
  signOutError: string;
  onOpenSettings: () => void;
  onOpenFriends: () => void;
  onOpenSummaries: () => void;
  onOpenFeed: () => void;
  onOpenPost: (ownerId: string, postId: string, commentId: string) => void;
  onSignOut: () => void;
}

export function JournalPage({ email, signOutError, onOpenSettings, onOpenFriends, onOpenSummaries, onOpenFeed, onOpenPost, onSignOut }: JournalPageProps) {
  const today = toLocalDateInputValue(new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [entriesError, setEntriesError] = useState("");
  const [selectedEntryId, setSelectedEntryId] = useState("");
  const [entriesRefreshToken, setEntriesRefreshToken] = useState(0);
  const [incomingRequestCount, setIncomingRequestCount] = useState(0);
  const [notifications, setNotifications] = useState<PostNotification[]>([]);
  const [notificationError, setNotificationError] = useState("");
  const [notificationBusy, setNotificationBusy] = useState("");
  const selectedIsToday = selectedDate === today;
  const displayDate = formatLocalDate(selectedDate);

  useEffect(() => {
    let active = true;
    setEntriesLoading(true);
    setEntriesError("");

    getJournalEntriesForDate(selectedDate)
      .then((dayEntries) => {
        if (active) setEntries(dayEntries);
      })
      .catch((reason: unknown) => {
        if (active) {
          setEntries([]);
          setEntriesError(getEntryErrorMessage(reason));
        }
      })
      .finally(() => {
        if (active) setEntriesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, entriesRefreshToken]);

  useEffect(() => observeIncomingFriendRequestCount(
    setIncomingRequestCount,
    () => setIncomingRequestCount(0),
  ), []);

  useEffect(() => observeNotifications(
    (items) => { setNotifications(items.filter((item) => !item.read)); setNotificationError(""); },
    () => setNotificationError("Couldn't load comment notifications. Check your connection and refresh."),
  ), []);

  async function openNotification(notification: PostNotification) {
    setNotificationBusy(notification.id);
    setNotificationError("");
    try {
      let post;
      try { post = await getPost(notification.postOwnerId, notification.postId); }
      catch (reason) {
        const code = typeof reason === "object" && reason !== null && "code" in reason ? String(reason.code) : "";
        if (code !== "permission-denied") throw reason;
        post = null;
      }
      await markNotificationRead(notification.id);
      if (!post || post.generation !== notification.generation) {
        setNotificationError("That conversation is no longer available. The notification was marked as read.");
      } else {
        onOpenPost(notification.postOwnerId, notification.postId, notification.commentId);
      }
    } catch {
      setNotificationError("Couldn't open the notification. Check your connection and try again.");
    } finally { setNotificationBusy(""); }
  }

  function refreshEntries() {
    setEntriesRefreshToken((token) => token + 1);
  }

  function handleEntrySaved(entryId: string) {
    setSelectedEntryId(entryId);
    refreshEntries();
  }

  return (
    <main className="journal-page">
      <header className="journal-topbar">
        <BrandLogo className="journal-brand" href="#journal" ariaLabel="BreadCrumbs home" />

        <div className="account-menu">
          <span className="account-avatar" aria-hidden="true">{(email[0] ?? "B").toUpperCase()}</span>
          <span className="account-email">{email || "Your account"}</span>
          <button className="friends-nav-button" type="button" onClick={onOpenFriends} aria-label={incomingRequestCount ? `Friends, ${incomingRequestCount} new requests` : "Friends"}>
            <FriendsIcon /> <span>Friends</span>
            {incomingRequestCount > 0 && <span className="friend-request-badge" aria-hidden="true">{incomingRequestCount > 99 ? "99+" : incomingRequestCount}</span>}
          </button>
          <button className="settings-nav-button" type="button" onClick={onOpenSettings} aria-label="Settings">
            <SettingsIcon /> <span>Settings</span>
          </button>
          <button className="sign-out-button" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      {signOutError && <p className="journal-error" role="alert">{signOutError}</p>}

      <div className="journal-content" id="journal">
        {(notifications.length > 0 || notificationError) && <section className="comment-notifications" aria-labelledby="comment-notifications-title">
          <div className="comment-notifications-heading"><div><p className="section-eyebrow">From your circle</p><h2 id="comment-notifications-title">New comments</h2></div><span>{notifications.length}</span></div>
          {notificationError && <p className="form-message error-message" role="alert">{notificationError}</p>}
          {notifications.map((item) => <button key={item.id} className="comment-notification" type="button" disabled={!!notificationBusy} onClick={() => void openNotification(item)}>
            <span><strong>{item.actorName}</strong> commented on a conversation</span>
            <span>{item.createdAt ? item.createdAt.toDate().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Just now"} · View →</span>
          </button>)}
        </section>}
        <section className="journal-intro" aria-labelledby="journal-title">
          <div className="date-control-row">
            <div className="date-heading">
              <span className="calendar-icon-wrap"><CalendarIcon /></span>
              <div>
                <p className="section-eyebrow">Your journal</p>
                <h1 id="journal-title">{selectedIsToday ? "Today, in your words." : "A page from your day."}</h1>
              </div>
            </div>
            <div className="date-picker-wrap">
              <label htmlFor="entry-date">Entry date</label>
              <input
                id="entry-date"
                type="date"
                value={selectedDate}
                max={today}
                onChange={(event) => {
                  setSelectedDate(event.target.value || today);
                  setSelectedEntryId("");
                }}
              />
            </div>
          </div>
          <p className="journal-subtitle">
            {selectedIsToday
              ? "A thought, a moment, a little detail. Start wherever you are."
              : `Looking back at ${displayDate}. Add a moment you want to remember.`}
          </p>
        </section>

        <DayEntriesDropdown
          entries={entries}
          loading={entriesLoading}
          error={entriesError}
          selectedEntryId={selectedEntryId}
          onSelect={setSelectedEntryId}
          onRefresh={refreshEntries}
        />

        <LogEntryComposer selectedDate={selectedDate} onSaved={handleEntrySaved} />

        <section className="journal-summary-invite" aria-label="Your reflections">
          <div><p className="section-eyebrow">A little perspective</p><h2>Make room to look back.</h2><p>Gather your moments and write a reflection in your own words.</p></div>
          <button type="button" className="summary-link-button" onClick={onOpenSummaries}>Open summaries <span aria-hidden="true">→</span></button>
        </section>

        <section className="journal-summary-invite journal-feed-invite" aria-label="Friends feed">
          <div><p className="section-eyebrow">Stories from your circle</p><h2>See what friends are sharing.</h2><p>Catch up on reflections shared by you and your friends.</p></div>
          <button type="button" className="summary-link-button" onClick={onOpenFeed}>Friends feed <span aria-hidden="true">→</span></button>
        </section>

        <aside className="journal-footnote">
          <img className="bread-decoration" src={breadImageUrl} alt="" aria-hidden="true" />
          <p><strong>Small moments make a life.</strong> Take a breath and write as much or as little as you like.</p>
        </aside>
      </div>
    </main>
  );
}

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatLocalDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function CalendarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1a1.7 1.7 0 1 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 1 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 1 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 1 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 1 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" />
    </svg>
  );
}

function FriendsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M17 7a3 3 0 0 1 0 5.8m1.2 2.1a5.1 5.1 0 0 1 3 4.1" />
    </svg>
  );
}