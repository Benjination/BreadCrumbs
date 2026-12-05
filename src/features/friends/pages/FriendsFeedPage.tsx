import { useCallback, useEffect, useState } from "react";
import { BrandLogo } from "../../../shared/components/BrandLogo";
import { getFriendsFeed } from "../services/feedService";
import type { FeedPost } from "../services/feedService";

interface FriendsFeedPageProps {
  email: string;
  signOutError: string;
  onBack: () => void;
  onOpenConnections: () => void;
  onOpenSummaries: () => void;
  onOpenPost: (ownerId: string, postId: string) => void;
  onSignOut: () => void;
}

function displayDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(year, month - 1, day));
}

export function FriendsFeedPage({ email, signOutError, onBack, onOpenConnections, onOpenSummaries, onOpenPost, onSignOut }: FriendsFeedPageProps) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const feed = await getFriendsFeed();
      setPosts(feed.posts);
      if (feed.partial) setError("Some posts couldn't be loaded. A connection may have changed; refresh to try again.");
    } catch {
      setPosts([]);
      setError("Couldn't load the feed. Check your connection and try again.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load, refresh]);

  return (
    <main className="journal-page feed-page">
      <header className="journal-topbar">
        <BrandLogo className="journal-brand" href="#/journal" ariaLabel="Back to journal" onClick={onBack} />
        <div className="account-menu"><span className="account-avatar" aria-hidden="true">{(email[0] ?? "B").toUpperCase()}</span><span className="account-email">{email || "Your account"}</span><button className="sign-out-button" type="button" onClick={onSignOut}>Sign out</button></div>
      </header>
      {signOutError && <p className="journal-error" role="alert">{signOutError}</p>}
      <div className="feed-content">
        <button className="settings-back-button" type="button" onClick={onBack}>← Back to journal</button>
        <div className="feed-heading-row">
          <section className="settings-heading" aria-labelledby="feed-title"><p className="section-eyebrow">Stories from your circle</p><h1 id="feed-title">Friends feed.</h1><p>Thoughtful moments, shared by you and your friends.</p></section>
          <div className="feed-heading-actions"><button className="summary-link-button" type="button" onClick={onOpenConnections}>Manage friends</button><button className="summary-link-button" type="button" onClick={onOpenSummaries}>Write a summary →</button></div>
        </div>
        <div className="feed-toolbar"><span>Newest first</span><button className="refresh-entries-button" type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Refresh</button></div>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        {loading ? <p className="friend-empty-state">Gathering stories…</p> : posts.length === 0 && !error ? <div className="feed-empty"><p className="section-eyebrow">A little quiet for now</p><h2>No shared stories yet.</h2><p>Post a summary, or connect with friends to see their reflections here.</p><button className="summary-link-button" type="button" onClick={onOpenSummaries}>Write a summary →</button></div> : (
          <div className="feed-posts">{posts.map((post) => (
            <article className="feed-post" key={`${post.ownerId}:${post.id}`}>
              <a className="feed-post-link" href={`#/post/${post.ownerId}/${post.id}`} onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); onOpenPost(post.ownerId, post.id); } }}>
              <header className="feed-post-header"><span className="relationship-avatar" aria-hidden="true">{post.author.slice(0, 1).toUpperCase()}</span><div><strong>{post.author}</strong><time dateTime={post.postedAt.toDate().toISOString()}>{post.postedAt.toDate().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>{post.updatedAt && <span className="feed-edited">Edited <time dateTime={post.updatedAt.toDate().toISOString()}>{post.updatedAt.toDate().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time></span>}</div></header>
              <p className="feed-post-range">{displayDate(post.startDate)} – {displayDate(post.endDate)}</p>
              <p className="feed-post-text">{post.text}</p>
              <span className="feed-open-post">Open post &amp; comments →</span>
              </a>
            </article>
          ))}</div>
        )}
      </div>
    </main>
  );
}