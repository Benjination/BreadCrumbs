import { collection, deleteDoc, doc, getDocs, orderBy, query, runTransaction, serverTimestamp, Timestamp } from "firebase/firestore";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";
import { getFriendConnections } from "./friendsService";

export interface FeedPost {
  id: string;
  ownerId: string;
  author: string;
  isOwn: boolean;
  startDate: string;
  endDate: string;
  text: string;
  postedAt: Timestamp;
  generation: string;
  updatedAt: Timestamp | null;
}

function currentUserId(): string {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error("auth/unauthenticated");
  return user.uid;
}

// Reposting replaces the published snapshot, without changing the private summary's other data.
export async function postSummary(summary: { id: string; startDate: string; endDate: string; text: string }): Promise<void> {
  const uid = currentUserId();
  const db = getFirestoreDb();
  const post = doc(db, "users", uid, "posts", summary.id);
  const version = doc(collection(post, "versions"));
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(post);
    const saved = await transaction.get(doc(db, "users", uid, "summaries", summary.id));
    if (!saved.exists() || saved.data().text !== summary.text.trim()
      || saved.data().startDate !== summary.startDate || saved.data().endDate !== summary.endDate) {
      throw new Error("feed/summary-changed");
    }
    if (existing.exists()) {
      transaction.update(post, {
        text: summary.text.trim(),
        generation: existing.data().generation ?? "legacy",
        updatedAt: serverTimestamp(),
      });
    } else {
      transaction.set(post, {
        ownerId: uid, startDate: summary.startDate, endDate: summary.endDate,
        text: summary.text.trim(), generation: version.id, postedAt: serverTimestamp(),
      });
      transaction.set(version, { createdAt: serverTimestamp() });
    }
  });
}

export async function removeOwnPost(postId: string): Promise<void> {
  await deleteDoc(doc(getFirestoreDb(), "users", currentUserId(), "posts", postId));
}

export async function getFriendsFeed(): Promise<{ posts: FeedPost[]; partial: boolean }> {
  const uid = currentUserId();
  const friends = await getFriendConnections();
  const authors = [{ id: uid, name: "You" }, ...friends.map((friend) => ({ id: friend.friendId, name: friend.username }))];
  const results = await Promise.allSettled(authors.map(async (author) => {
    const snapshot = await getDocs(query(collection(getFirestoreDb(), "users", author.id, "posts"), orderBy("postedAt", "desc")));
    return snapshot.docs.flatMap((item): FeedPost[] => {
      const data = item.data();
      if (!(data.postedAt instanceof Timestamp)) return [];
      return [{ id: item.id, ownerId: author.id, author: author.name, isOwn: author.id === uid,
        startDate: data.startDate as string, endDate: data.endDate as string, text: data.text as string, postedAt: data.postedAt,
        generation: typeof data.generation === "string" ? data.generation : "legacy",
        updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null }];
    });
  }));
  const posts = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  posts.sort((a, b) => b.postedAt.toMillis() - a.postedAt.toMillis() || a.ownerId.localeCompare(b.ownerId) || a.id.localeCompare(b.id));
  if (results.every((result) => result.status === "rejected")) throw new Error("feed/unavailable");
  return { posts, partial: results.some((result) => result.status === "rejected") };
}