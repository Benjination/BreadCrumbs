import {
  collection, doc, getDoc, onSnapshot, runTransaction, serverTimestamp,
  Timestamp, updateDoc, writeBatch,
  type FirestoreError, type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";

export type ReactionValue = "check" | "x";
export interface PostDetails {
  id: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  text: string;
  generation: string;
  postedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}
export interface PostReaction {
  userId: string;
  value: ReactionValue;
  updatedAt: Timestamp | null;
}
export interface PostComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  parentId: string;
  createdAt: Timestamp | null;
}
export interface PostNotification {
  id: string;
  actorId: string;
  actorName: string;
  postOwnerId: string;
  postId: string;
  generation: string;
  commentId: string;
  createdAt: Timestamp | null;
  read: boolean;
}
type ListenerError = (error: FirestoreError) => void;

function currentUserId(): string {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error("auth/unauthenticated");
  return user.uid;
}

function versionRef(ownerId: string, postId: string, generation: string) {
  return doc(getFirestoreDb(), "users", ownerId, "posts", postId, "versions", generation);
}

function timestamp(value: unknown): Timestamp | null {
  return value instanceof Timestamp ? value : null;
}

export async function getPost(ownerId: string, postId: string): Promise<PostDetails | null> {
  const snapshot = await getDoc(doc(getFirestoreDb(), "users", ownerId, "posts", postId));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return {
    id: snapshot.id, ownerId, startDate: data.startDate, endDate: data.endDate, text: data.text,
    generation: typeof data.generation === "string" ? data.generation : "legacy",
    postedAt: timestamp(data.postedAt), updatedAt: timestamp(data.updatedAt),
  };
}

export async function editOwnPost(postId: string, text: string): Promise<void> {
  const uid = currentUserId();
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 20000) throw new Error("post/invalid-text");
  await updateDoc(doc(getFirestoreDb(), "users", uid, "posts", postId), {
    text: trimmed, updatedAt: serverTimestamp(),
  });
}

export function observePostReactions(ownerId: string, postId: string, generation: string,
  onChange: (reactions: PostReaction[]) => void, onError?: ListenerError): Unsubscribe {
  return onSnapshot(collection(versionRef(ownerId, postId, generation), "reactions"), (snapshot) => {
    onChange(snapshot.docs.map((item) => {
      const data = item.data();
      return { userId: item.id, value: data.value as ReactionValue, updatedAt: timestamp(data.updatedAt) };
    }));
  }, onError);
}

export function observeComments(ownerId: string, postId: string, generation: string,
  onChange: (comments: PostComment[]) => void, onError?: ListenerError): Unsubscribe {
  return onSnapshot(collection(versionRef(ownerId, postId, generation), "comments"), (snapshot) => {
    const comments = snapshot.docs.map((item): PostComment => {
      const data = item.data();
      return { id: item.id, authorId: data.authorId, authorName: data.authorName, text: data.text,
        parentId: data.parentId, createdAt: timestamp(data.createdAt) };
    });
    comments.sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0) || a.id.localeCompare(b.id));
    onChange(comments);
  }, onError);
}

export function observeCommentReactions(ownerId: string, postId: string, generation: string, commentId: string,
  onChange: (reactions: PostReaction[]) => void, onError?: ListenerError): Unsubscribe {
  const comment = doc(versionRef(ownerId, postId, generation), "comments", commentId);
  return onSnapshot(collection(comment, "reactions"), (snapshot) => {
    onChange(snapshot.docs.map((item) => {
      const data = item.data();
      return { userId: item.id, value: data.value as ReactionValue, updatedAt: timestamp(data.updatedAt) };
    }));
  }, onError);
}

// Omitting commentId targets the post; pressing the current value removes it.
export async function toggleReaction(ownerId: string, postId: string, generation: string,
  value: ReactionValue, commentId?: string): Promise<void> {
  const uid = currentUserId();
  if (value !== "check" && value !== "x") throw new Error("reaction/invalid");
  const version = versionRef(ownerId, postId, generation);
  const target = commentId ? doc(version, "comments", commentId, "reactions", uid) : doc(version, "reactions", uid);
  await runTransaction(getFirestoreDb(), async (transaction) => {
    const previous = await transaction.get(target);
    if (previous.exists() && previous.data().value === value) transaction.delete(target);
    else transaction.set(target, { userId: uid, value, updatedAt: serverTimestamp() });
  });
}

export async function addComment(ownerId: string, postId: string, generation: string, text: string,
  parentComment: Pick<PostComment, "id"> | null): Promise<string> {
  const uid = currentUserId();
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 10000) throw new Error("comment/invalid-text");
  const db = getFirestoreDb();
  const version = versionRef(ownerId, postId, generation);
  const parentId = parentComment?.id ?? "";
  if (parentComment && !parentId) throw new Error("comment/invalid-parent");
  const [profile, parent] = await Promise.all([
    getDoc(doc(db, "publicProfiles", uid)),
    parentId ? getDoc(doc(version, "comments", parentId)) : Promise.resolve(null),
  ]);
  if (parentId && !parent?.exists()) throw new Error("comment/parent-not-found");
  const authorName = profile.exists() ? profile.data().username as string : "BreadCrumbs member";
  const comment = doc(collection(version, "comments"));
  const batch = writeBatch(db);
  batch.set(comment, { authorId: uid, authorName, text: trimmed, parentId, createdAt: serverTimestamp() });
  const recipients = new Set<string>([ownerId]);
  if (parent?.exists()) recipients.add(parent.data().authorId as string);
  recipients.delete(uid);
  for (const recipient of recipients) {
    batch.set(doc(db, "users", recipient, "notifications", comment.id), {
      actorId: uid, actorName: authorName, postOwnerId: ownerId, postId, generation,
      commentId: comment.id, createdAt: serverTimestamp(), read: false,
    });
  }
  await batch.commit();
  return comment.id;
}

export function observeNotifications(onChange: (notifications: PostNotification[]) => void,
  onError?: ListenerError): Unsubscribe {
  const notifications = collection(getFirestoreDb(), "users", currentUserId(), "notifications");
  return onSnapshot(notifications, (snapshot) => {
    const items = snapshot.docs.map((item): PostNotification => {
      const data = item.data();
      return { id: item.id, actorId: data.actorId, actorName: data.actorName, postOwnerId: data.postOwnerId,
        postId: data.postId, generation: data.generation, commentId: data.commentId,
        createdAt: timestamp(data.createdAt), read: data.read };
    });
    items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0) || a.id.localeCompare(b.id));
    onChange(items);
  }, onError);
}

export async function markNotificationRead(id: string): Promise<void> {
  await updateDoc(doc(getFirestoreDb(), "users", currentUserId(), "notifications", id), { read: true });
}