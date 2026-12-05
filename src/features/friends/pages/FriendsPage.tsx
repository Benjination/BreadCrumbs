import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  formatFriendError,
  getFriendConnections,
  getIncomingFriendRequests,
  getOutgoingFriendRequests,
  removeFriendship,
  sendFriendRequest,
} from "../services/friendsService";
import { getOwnUsername } from "../../settings/services/settingsService";
import type { FriendConnection, FriendRequest } from "../types";
import { BrandLogo } from "../../../shared/components/BrandLogo";

interface FriendsPageProps {
  email: string;
  onBack: () => void;
  onGoToJournal: () => void;
  onOpenFeed: () => void;
  onSignOut: () => void;
}

export function FriendsPage({ email, onBack, onGoToJournal, onOpenFeed, onSignOut }: FriendsPageProps) {
  const [connections, setConnections] = useState<FriendConnection[]>([]);
  const [myUsername, setMyUsername] = useState("");
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [friendList, incomingRequests, outgoingRequests, username] = await Promise.all([
        getFriendConnections(),
        getIncomingFriendRequests(),
        getOutgoingFriendRequests(),
        getOwnUsername(),
      ]);
      setConnections(friendList);
      setIncoming(incomingRequests);
      setOutgoing(outgoingRequests);
      setMyUsername(username);
    } catch (reason) {
      setError(formatFriendError(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, refreshToken]);

  function refreshLists() {
    setRefreshToken((token) => token + 1);
  }

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inviteCode.trim() || busyAction || !myUsername) return;

    setBusyAction("send");
    setError("");
    setNotice("");
    try {
      await sendFriendRequest(inviteCode);
      setInviteCode("");
      setNotice("Friend request sent.");
      refreshLists();
    } catch (reason) {
      setError(formatFriendError(reason));
    } finally {
      setBusyAction("");
    }
  }

  async function performAction(actionKey: string, operation: () => Promise<void>, successText: string) {
    setBusyAction(actionKey);
    setError("");
    setNotice("");
    try {
      await operation();
      setNotice(successText);
      refreshLists();
    } catch (reason) {
      setError(formatFriendError(reason));
    } finally {
      setBusyAction("");
    }
  }

  async function confirmRemove(friendship: FriendConnection) {
    if (!window.confirm(`Remove ${friendship.username} from your friends?`)) return;
    await performAction(`remove:${friendship.id}`, () => removeFriendship(friendship.id), "Connection removed.");
  }

  return (
    <main className="journal-page friends-page">
      <header className="journal-topbar">
        <BrandLogo className="journal-brand" href="#journal" ariaLabel="Back to journal" onClick={onGoToJournal} />
        <div className="account-menu">
          <span className="account-avatar" aria-hidden="true">{(email[0] ?? "B").toUpperCase()}</span>
          <span className="account-email">{email || "Your account"}</span>
          <button className="sign-out-button" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <div className="friends-content" id="friends">
        <button className="settings-back-button" type="button" onClick={onBack}>
          <span aria-hidden="true">←</span> Back to settings
        </button>

        <section className="settings-heading" aria-labelledby="friends-title">
          <p className="section-eyebrow">Your circle</p>
          <h1 id="friends-title">Connections</h1>
          <p>Use a friend's invite code to send a request. They can accept or decline it.</p>
        </section>

        {error && <p className="form-message error-message friends-feedback" role="alert">{error}</p>}
        {notice && <p className="form-message saved-message friends-feedback" role="status">{notice}</p>}

        <section className="settings-card add-friend-card" aria-labelledby="add-friend-title">
          <div className="settings-card-copy">
            <p className="section-eyebrow">Invite code</p>
            <h2 id="add-friend-title">Connect with a friend</h2>
            <p>Enter the unique code they shared with you. A connection is created only after they accept your request.</p>
            {!myUsername && !loading && <p className="username-required-note">Set a username in Settings before sending requests.</p>}
            <form className="add-friend-form" onSubmit={submitInvite}>
              <label className="visually-hidden" htmlFor="friend-invite-code">Friend's invite code</label>
              <input
                className="friend-code-input"
                id="friend-invite-code"
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
                placeholder="BC-XXXXXXXXXX"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={13}
                required
              />
              <button className="primary-button send-request-button" type="submit" disabled={busyAction === "send" || !inviteCode.trim() || !myUsername || loading}>
                {busyAction === "send" ? "Sending…" : "Send request"}
              </button>
            </form>
          </div>
        </section>

        <section className="friend-list-section" aria-labelledby="incoming-title">
          <SectionHeading title="Incoming requests" count={incoming.length} />
          {loading ? <p className="friend-empty-state">Loading requests…</p> : incoming.length === 0 ? (
            <p className="friend-empty-state">No incoming requests right now.</p>
          ) : (
            <div className="relationship-list">
              {incoming.map((request) => (
                <div className="relationship-row" key={request.id}>
                  <div className="relationship-avatar" aria-hidden="true">{(request.senderUsername || request.senderInviteCode).slice(0, 1).toUpperCase()}</div>
                  <div className="relationship-copy">
                    <strong>{request.senderUsername || request.senderInviteCode}</strong>
                    <span>Wants to connect with you</span>
                  </div>
                  <div className="relationship-actions">
                    <button className="primary-button compact-action" type="button" disabled={Boolean(busyAction)} onClick={() => void performAction(`accept:${request.id}`, () => acceptFriendRequest(request.id), "Friend request accepted.")}>
                      {busyAction === `accept:${request.id}` ? "Accepting…" : "Accept"}
                    </button>
                    <button className="secondary-button compact-action" type="button" disabled={Boolean(busyAction)} onClick={() => void performAction(`decline:${request.id}`, () => declineFriendRequest(request.id), "Friend request declined.")}>Decline</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="friend-list-section" aria-labelledby="outgoing-title">
          <SectionHeading title="Sent requests" count={outgoing.length} />
          {loading ? <p className="friend-empty-state">Loading requests…</p> : outgoing.length === 0 ? (
            <p className="friend-empty-state">No pending requests sent.</p>
          ) : (
            <div className="relationship-list">
              {outgoing.map((request) => (
                <div className="relationship-row" key={request.id}>
                  <div className="relationship-avatar muted-avatar" aria-hidden="true">{(request.recipientUsername || request.recipientInviteCode).slice(0, 1).toUpperCase()}</div>
                  <div className="relationship-copy">
                    <strong>{request.recipientUsername || request.recipientInviteCode}</strong>
                    <span>Waiting for a response</span>
                  </div>
                  <button className="secondary-button compact-action" type="button" disabled={Boolean(busyAction)} onClick={() => void performAction(`cancel:${request.id}`, () => cancelFriendRequest(request.id), "Request canceled.")}>Cancel</button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="friend-list-section" aria-labelledby="friends-list-title">
          <SectionHeading title="Your friends" count={connections.length} />
          {loading ? <p className="friend-empty-state">Loading connections…</p> : connections.length === 0 ? (
            <p className="friend-empty-state">Accepted connections will appear here.</p>
          ) : (
            <div className="relationship-list">
              {connections.map((friend) => (
                <div className="relationship-row" key={friend.id}>
                  <div className="relationship-avatar" aria-hidden="true">{friend.username.slice(0, 1).toUpperCase()}</div>
                  <div className="relationship-copy">
                    <strong>{friend.username}</strong>
                    <span>Connected</span>
                  </div>
                  <button className="secondary-button compact-action remove-friend-button" type="button" disabled={Boolean(busyAction)} onClick={() => void confirmRemove(friend)}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="friends-feed-note">Only posted summaries are shared; journal entries remain private. <button className="text-button" type="button" onClick={onOpenFeed}>Visit friends feed →</button></div>
      </div>
    </main>
  );
}

function SectionHeading({ title, count }: { title: string; count: number }) {
  return (
    <div className="friend-section-heading">
      <h2>{title}</h2>
      <span>{count}</span>
    </div>
  );
}
