import { useEffect, useId, useMemo, useRef, useState } from "react";
import { doc, getDoc, onSnapshot, Timestamp } from "firebase/firestore";
import { BrandLogo } from "../../../shared/components/BrandLogo";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";
import { removeOwnPost } from "../services/feedService";
import {
  addComment, editOwnPost, getPost, observeCommentReactions, observeComments,
  observePostReactions, toggleReaction,
} from "../services/postDetailsService";
import type { PostComment, PostDetails, PostReaction, ReactionValue } from "../services/postDetailsService";
import "./postDetail.css";

interface PostDetailPageProps {
  ownerId: string;
  postId: string;
  commentId?: string;
  email: string;
  onBack: () => void;
  onSignOut: () => void;
}

function isPermissionError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    && error.code === "permission-denied";
}

function displayDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function PostTime({ value }: { value: Timestamp | null }) {
  if (!value) return <span>Just now</span>;
  const date = value.toDate();
  return <time dateTime={date.toISOString()}>{date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>;
}

function Reactions({ post, uid, commentId }: { post: PostDetails; uid: string; commentId?: string }) {
  const [reactions, setReactions] = useState<PostReaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setReactions([]);
    setLoading(true);
    setReady(false);
    setError("");
    const changed = (items: PostReaction[]) => { setReactions(items); setLoading(false); setReady(true); };
    const failed = () => { setError("Reactions couldn't be loaded."); setLoading(false); setReady(false); };
    return commentId
      ? observeCommentReactions(post.ownerId, post.id, post.generation, commentId, changed, failed)
      : observePostReactions(post.ownerId, post.id, post.generation, changed, failed);
  }, [post.ownerId, post.id, post.generation, commentId]);

  async function react(value: ReactionValue) {
    setBusy(true);
    setError("");
    try { await toggleReaction(post.ownerId, post.id, post.generation, value, commentId); }
    catch { setError("Couldn't update your reaction. The post may no longer be available."); }
    finally { setBusy(false); }
  }

  const selected = reactions.find((reaction) => reaction.userId === uid)?.value;
  return (
    <div className="post-detail-reaction-group">
      <div className="post-detail-reactions" aria-label={commentId ? "Comment reactions" : "Post reactions"}>
        {(["check", "x"] as const).map((value) => {
          const label = value === "check" ? "Check" : "X";
          const count = reactions.filter((reaction) => reaction.value === value).length;
          return <button key={value} type="button" className={`post-detail-reaction reaction-${value}`} aria-pressed={selected === value}
            aria-label={ready ? `${label} reaction, ${count}, ${selected === value ? "selected" : "not selected"}` : `${label} reaction, count unavailable`}
            disabled={busy || !ready || !uid} onClick={() => void react(value)}>
            <span aria-hidden="true">{value === "check" ? "✓" : "✕"}</span> {ready ? count : "–"}
          </button>;
        })}
        {loading && <span className="post-detail-muted" role="status">Loading reactions…</span>}
      </div>
      {error && <p className="post-detail-inline-error" role="alert">{error}</p>}
    </div>
  );
}

function CommentComposer({ post, parent, parentName, onCancel, onSent }: {
  post: PostDetails; parent: PostComment | null; parentName?: string; onCancel?: () => void; onSent?: () => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) { setError("Write a comment before posting."); return; }
    setBusy(true);
    setError("");
    try {
      await addComment(post.ownerId, post.id, post.generation, text, parent);
      setText("");
      onSent?.();
    } catch { setError("Couldn't post your comment. The post or reply may no longer be available."); }
    finally { setBusy(false); }
  }

  return <form className="post-detail-composer" onSubmit={(event) => void submit(event)}>
    <label htmlFor={id}>{parent ? `Reply to ${parentName || parent.authorName || "BreadCrumbs member"}` : "Add a comment"}</label>
    <textarea id={id} value={text} onChange={(event) => setText(event.target.value)} maxLength={10000}
      placeholder={parent ? "Write a thoughtful reply…" : "Share a thoughtful response…"} rows={3} />
    {error && <p className="post-detail-inline-error" role="alert">{error}</p>}
    <div className="post-detail-form-actions">
      {onCancel && <button type="button" className="post-detail-text-button" onClick={onCancel} disabled={busy}>Cancel</button>}
      <button type="submit" className="post-detail-primary" disabled={busy || !text.trim()}>{busy ? "Posting…" : parent ? "Post reply" : "Post comment"}</button>
    </div>
  </form>;
}

function CommentItem({ comment, depth, post, uid, replying, onReply, onCancel }: {
  comment: PostComment; depth: number; post: PostDetails; uid: string; replying: boolean;
  onReply: () => void; onCancel: () => void;
}) {
  const fallbackName = comment.authorName?.trim() || "BreadCrumbs member";
  const [profileName, setProfileName] = useState("");
  useEffect(() => {
    setProfileName("");
    if (!comment.authorId || comment.authorId === uid) return;
    let active = true;
    void getDoc(doc(getFirestoreDb(), "publicProfiles", comment.authorId)).then((snapshot) => {
      const name = snapshot.exists() ? snapshot.data().username : "";
      if (active && typeof name === "string" && name.trim()) setProfileName(name.trim());
    }).catch(() => { /* Other commenters may not be the viewer's friends. */ });
    return () => { active = false; };
  }, [comment.authorId, uid]);
  const author = comment.authorId === uid ? "You" : profileName || fallbackName;
  return <li id={`comment-${comment.id}`} tabIndex={-1} className="post-detail-comment" style={{ marginInlineStart: `${Math.min(depth, 3) * 1.25}rem` }}>
    <div className="post-detail-comment-heading">
      <span className="post-detail-avatar post-detail-avatar-small" aria-hidden="true">{author.charAt(0).toUpperCase()}</span>
      <div><strong>{author}</strong><div className="post-detail-timestamp"><PostTime value={comment.createdAt} /></div></div>
    </div>
    <p className="post-detail-comment-text">{comment.text}</p>
    <div className="post-detail-comment-actions">
      <Reactions post={post} uid={uid} commentId={comment.id} />
      <button type="button" className="post-detail-text-button" onClick={replying ? onCancel : onReply}
        aria-expanded={replying} aria-label={`Reply to ${author}`}>Reply</button>
    </div>
    {replying && <CommentComposer post={post} parent={comment} parentName={author} onCancel={onCancel} onSent={onCancel} />}
  </li>;
}

function Comments({ post, uid, targetCommentId }: { post: PostDetails; uid: string; targetCommentId?: string }) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [replyId, setReplyId] = useState("");
  const focusedComment = useRef("");

  useEffect(() => {
    setComments([]);
    setLoading(true);
    setError("");
    setReplyId("");
    return observeComments(post.ownerId, post.id, post.generation,
      (items) => { setComments(items); setLoading(false); },
      () => { setError("Comments couldn't be loaded. The post may no longer be available."); setLoading(false); });
  }, [post.ownerId, post.id, post.generation]);

  useEffect(() => {
    if (!targetCommentId || focusedComment.current === targetCommentId || !comments.some((comment) => comment.id === targetCommentId)) return;
    const target = document.getElementById(`comment-${targetCommentId}`);
    if (target) { target.focus(); target.scrollIntoView({ block: "center" }); focusedComment.current = targetCommentId; }
  }, [comments, targetCommentId]);

  const threaded = useMemo(() => {
    const byParent = new Map<string, PostComment[]>();
    const ids = new Set(comments.map((comment) => comment.id));
    for (const comment of comments) {
      const parent = comment.parentId && ids.has(comment.parentId) ? comment.parentId : "";
      byParent.set(parent, [...(byParent.get(parent) ?? []), comment]);
    }
    const result: { comment: PostComment; depth: number }[] = [];
    const visited = new Set<string>();
    const visit = (comment: PostComment, depth: number) => {
      if (visited.has(comment.id)) return;
      visited.add(comment.id);
      result.push({ comment, depth });
      for (const child of byParent.get(comment.id) ?? []) visit(child, depth + 1);
    };
    for (const comment of byParent.get("") ?? []) visit(comment, 0);
    // Keep malformed or orphaned threads visible without recursing indefinitely.
    for (const comment of comments) visit(comment, 0);
    return result;
  }, [comments]);

  return <section className="post-detail-comments" aria-labelledby="post-detail-comments-title">
    <div className="post-detail-section-heading"><div><p className="post-detail-eyebrow">Keep the conversation going</p><h2 id="post-detail-comments-title">Comments <span>{loading ? "" : `(${comments.length})`}</span></h2></div></div>
    <CommentComposer post={post} parent={null} />
    {loading && <p className="post-detail-muted" role="status">Loading comments…</p>}
    {error && <p className="post-detail-inline-error" role="alert">{error}</p>}
    {!loading && !error && comments.length === 0 && <p className="post-detail-empty">No comments yet. Start the conversation.</p>}
    {threaded.length > 0 && <ol className="post-detail-comment-list">{threaded.map(({ comment, depth }) =>
      <CommentItem key={comment.id} comment={comment} depth={depth} post={post} uid={uid} replying={replyId === comment.id}
        onReply={() => setReplyId(comment.id)} onCancel={() => setReplyId("")} />)}</ol>}
  </section>;
}

export function PostDetailPage({ ownerId, postId, commentId, email, onBack, onSignOut }: PostDetailPageProps) {
  const uid = getFirebaseAuth().currentUser?.uid ?? "";
  return <PostDetailContent key={`${uid}:${ownerId}:${postId}`} ownerId={ownerId} postId={postId} commentId={commentId} email={email}
    onBack={onBack} onSignOut={onSignOut} uid={uid} />;
}

function PostDetailContent({ ownerId, postId, commentId, email, onBack, onSignOut, uid }: PostDetailPageProps & { uid: string }) {
  const [post, setPost] = useState<PostDetails | null>(null);
  const [author, setAuthor] = useState(ownerId === uid ? "You" : "BreadCrumbs member");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const mounted = useRef(false);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    setLoading(true);
    setError("");
    setPost(null);
    if (!uid) {
      setError("Sign in to view this post.");
      setLoading(false);
      return () => { active = false; };
    }
    void (async () => {
      try {
        const initial = await getPost(ownerId, postId);
        if (!active) return;
        setPost(initial);
        setLoading(false);
        // Watch the published document as well as its versioned collections so deletion,
        // edits, reposting, and revoked friendship access are reflected on this page.
        unsubscribe = onSnapshot(doc(getFirestoreDb(), "users", ownerId, "posts", postId), (snapshot) => {
          if (!active) return;
          if (!snapshot.exists()) { setPost(null); return; }
          const data = snapshot.data();
          setPost({ id: snapshot.id, ownerId, startDate: data.startDate, endDate: data.endDate, text: data.text,
            generation: typeof data.generation === "string" ? data.generation : "legacy",
            postedAt: data.postedAt instanceof Timestamp ? data.postedAt : null,
            updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null });
        }, (reason) => {
          if (!active) return;
          setPost(null);
          setError(isPermissionError(reason) ? "This post is unavailable or you no longer have permission to view it." : "Couldn't load this post. Check your connection and try again.");
          setLoading(false);
        });
      } catch (reason) {
        if (!active) return;
        setError(isPermissionError(reason) ? "This post is unavailable or you don't have permission to view it." : "Couldn't load this post. Check your connection and try again.");
        setLoading(false);
      }
    })();
    return () => { active = false; unsubscribe?.(); };
  }, [ownerId, postId, uid, retry]);

  useEffect(() => {
    if (!uid || ownerId === uid) return;
    let active = true;
    void getDoc(doc(getFirestoreDb(), "publicProfiles", ownerId)).then((snapshot) => {
      const name = snapshot.exists() ? snapshot.data().username : "";
      if (active && typeof name === "string" && name.trim()) setAuthor(name.trim());
    }).catch(() => { /* Profile access can change independently of the post. */ });
    return () => { active = false; };
  }, [ownerId, uid]);

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editText.trim()) { setActionError("The published post cannot be empty."); return; }
    setBusy(true);
    setActionError("");
    try { await editOwnPost(postId, editText); setEditing(false); }
    catch { setActionError("Couldn't save your changes. The post may no longer be available."); }
    finally { setBusy(false); }
  }

  async function remove() {
    setMenuOpen(false);
    if (!window.confirm("Remove this post from the friends feed? Your private summary will be kept.")) return;
    setBusy(true);
    setActionError("");
    try { await removeOwnPost(postId); if (mounted.current) onBack(); }
    catch { if (mounted.current) setActionError("Couldn't remove the post. Check your connection and try again."); }
    finally { if (mounted.current) setBusy(false); }
  }

  return <main className="post-detail-page">
    <header className="post-detail-topbar">
      <BrandLogo className="post-detail-brand" href="#" ariaLabel="Go back" onClick={onBack} />
      <div className="post-detail-account"><span className="post-detail-account-email">{email || "Your account"}</span><button type="button" className="post-detail-text-button" onClick={onSignOut}>Sign out</button></div>
    </header>
    <div className="post-detail-content">
      <button type="button" className="post-detail-back" onClick={onBack}>← Back</button>
      {loading ? <p className="post-detail-status" role="status">Loading post…</p> : error ?
        <div className="post-detail-status" role="alert"><p>{error}</p>{uid && <button type="button" className="post-detail-secondary" onClick={() => setRetry((value) => value + 1)}>Try again</button>}</div> :
        !post ? <div className="post-detail-status"><h1>Post unavailable</h1><p>This post may have been removed or is no longer available to you.</p></div> : <>
          <article className="post-detail-card">
            <header className="post-detail-post-header">
              <span className="post-detail-avatar" aria-hidden="true">{author.charAt(0).toUpperCase()}</span>
              <div className="post-detail-author"><strong>{author}</strong><div className="post-detail-timestamp"><PostTime value={post.postedAt} />{post.updatedAt && <> · Edited <PostTime value={post.updatedAt} /></>}</div></div>
              {uid === ownerId && <div className="post-detail-menu" onKeyDown={(event) => { if (event.key === "Escape") setMenuOpen(false); }}>
                <button type="button" className="post-detail-menu-toggle" aria-label="Post options" aria-expanded={menuOpen} disabled={busy} onClick={() => setMenuOpen((open) => !open)}>⋯</button>
                {menuOpen && <div className="post-detail-menu-panel">
                  <button type="button" onClick={() => { setEditText(post.text); setEditing(true); setMenuOpen(false); setActionError(""); }}>Edit published copy</button>
                  <button type="button" className="post-detail-danger" onClick={() => void remove()}>Remove post</button>
                </div>}
              </div>}
            </header>
            <p className="post-detail-range">{displayDate(post.startDate)} – {displayDate(post.endDate)}</p>
            {editing ? <form className="post-detail-editor" onSubmit={(event) => void saveEdit(event)}>
              <label htmlFor="post-detail-edit">Edit published copy</label>
              <p className="post-detail-muted">Changes here won't affect your saved private summary.</p>
              <textarea id="post-detail-edit" value={editText} onChange={(event) => setEditText(event.target.value)} maxLength={20000} rows={8} />
              <div className="post-detail-form-actions"><button type="button" className="post-detail-text-button" disabled={busy} onClick={() => { setEditing(false); setActionError(""); }}>Cancel</button><button type="submit" className="post-detail-primary" disabled={busy || !editText.trim()}>{busy ? "Saving…" : "Save changes"}</button></div>
            </form> : <p className="post-detail-post-text">{post.text}</p>}
            {actionError && <p className="post-detail-inline-error" role="alert">{actionError}</p>}
            <Reactions key={post.generation} post={post} uid={uid} />
          </article>
          <Comments key={post.generation} post={post} uid={uid} targetCommentId={commentId} />
        </>}
    </div>
  </main>;
}