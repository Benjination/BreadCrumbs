import { useEffect, useState } from "react";
import { ensureInviteCode, getOwnUsername, saveUsername } from "../services/settingsService";
import { BrandLogo } from "../../../shared/components/BrandLogo";

interface SettingsPageProps {
  email: string;
  signOutError: string;
  onBack: () => void;
  onManageFriends: () => void;
  onSignOut: () => void;
}

export function SettingsPage({ email, signOutError, onBack, onManageFriends, onSignOut }: SettingsPageProps) {
  const [inviteCode, setInviteCode] = useState("");
  const [username, setUsername] = useState("");
  const [usernameDraft, setUsernameDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingUsername, setSavingUsername] = useState(false);
  const [error, setError] = useState("");
  const [usernameNotice, setUsernameNotice] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([ensureInviteCode(), getOwnUsername()])
      .then(([code, currentUsername]) => {
        if (active) {
          setInviteCode(code);
          setUsername(currentUsername);
          setUsernameDraft(currentUsername);
        }
      })
      .catch(() => {
        if (active) setError("We couldn't load your invite code. Check your connection and try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function copyInviteCode() {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopyMessage("Invite code copied.");
    } catch {
      setCopyMessage("Select the code and copy it to share with a friend.");
    }
  }

  async function handleSaveUsername() {
    setSavingUsername(true);
    setError("");
    setUsernameNotice("");
    try {
      const savedUsername = await saveUsername(usernameDraft);
      setUsername(savedUsername);
      setUsernameDraft(savedUsername);
      setUsernameNotice("Username saved. Friends will see this name on your connection.");
    } catch (reason) {
      const errorCode = typeof reason === "object" && reason !== null && "message" in reason
        ? String(reason.message)
        : "";
      setError(errorCode === "settings/invalid-username"
        ? "Use 2–32 letters or numbers. Spaces, periods, underscores, and hyphens are also allowed."
        : "We couldn't save your username. Check your connection and try again.");
    } finally {
      setSavingUsername(false);
    }
  }

  return (
    <main className="journal-page settings-page">
      <header className="journal-topbar">
        <BrandLogo className="journal-brand" href="#journal" ariaLabel="Back to journal" onClick={onBack} />
        <div className="account-menu">
          <span className="account-avatar" aria-hidden="true">{(email[0] ?? "B").toUpperCase()}</span>
          <span className="account-email">{email || "Your account"}</span>
          <button className="sign-out-button" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      {signOutError && <p className="journal-error" role="alert">{signOutError}</p>}

      <div className="settings-content" id="settings">
        <button className="settings-back-button" type="button" onClick={onBack}>
          <span aria-hidden="true">←</span> Back to journal
        </button>

        <section className="settings-heading" aria-labelledby="settings-title">
          <p className="section-eyebrow">Your account</p>
          <h1 id="settings-title">Settings</h1>
          <p>Manage your BreadCrumbs account and how friends can find you.</p>
        </section>

        <section className="settings-card username-card" aria-labelledby="username-title">
          <div className="settings-card-copy">
            <p className="section-eyebrow">How friends see you</p>
            <h2 id="username-title">Your username</h2>
            <p>This name appears in connection lists. It does not need to be unique, and it is separate from your email.</p>
            <div className="username-form">
              <label className="visually-hidden" htmlFor="profile-username">Username</label>
              <input
                className="username-input"
                id="profile-username"
                value={usernameDraft}
                onChange={(event) => {
                  setUsernameDraft(event.target.value);
                  setUsernameNotice("");
                }}
                placeholder="What should friends call you?"
                maxLength={32}
                disabled={loading || savingUsername}
              />
              <button
                className="primary-button save-username-button"
                type="button"
                onClick={handleSaveUsername}
                disabled={loading || savingUsername || usernameDraft.trim() === username}
              >
                {savingUsername ? "Saving…" : username ? "Save username" : "Set username"}
              </button>
            </div>
            {error && <p className="form-message error-message" role="alert">{error}</p>}
            {usernameNotice && <p className="copy-code-message" role="status">{usernameNotice}</p>}
            {!username && !loading && <p className="username-required-note">Set a username before you can send friend requests.</p>}
          </div>
        </section>

        <section className="settings-card invite-card" aria-labelledby="invite-code-title">
          <div className="settings-card-icon" aria-hidden="true"><InviteIcon /></div>
          <div className="settings-card-copy">
            <p className="section-eyebrow">Friend connections</p>
            <h2 id="invite-code-title">Your invite code</h2>
            <p>Share this code with someone you trust so they can send you a friend request.</p>

            <div className="invite-code-row">
              <output className={`invite-code${loading ? " is-loading" : ""}`} aria-live="polite">
                {loading ? "Creating your code…" : inviteCode || "Unavailable"}
              </output>
              <button className="primary-button copy-code-button" type="button" onClick={copyInviteCode} disabled={!inviteCode}>
                <CopyIcon /> Copy code
              </button>
            </div>
            {copyMessage && <p className="copy-code-message" role="status">{copyMessage}</p>}
            <p className="invite-code-note">Share it directly with people you trust. Your journal entries are never shared through this code.</p>
            <button className="secondary-button manage-friends-button" type="button" onClick={onManageFriends} disabled={!username}>
              {username ? "Manage connections" : "Set a username to manage connections"}
            </button>
          </div>
        </section>

        <section className="settings-card account-card" aria-labelledby="account-details-title">
          <div className="settings-card-copy">
            <p className="section-eyebrow">Sign-in</p>
            <h2 id="account-details-title">Account details</h2>
            <p>{email || "Signed in with your account"}</p>
          </div>
        </section>
      </div>
    </main>
  );
}

function InviteIcon() {
  return (
    <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M18 8v7m-3.5-3.5h7" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="8" width="12" height="13" rx="2" />
      <path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2" />
    </svg>
  );
}