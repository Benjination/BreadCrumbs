import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs,
  getFirestore, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch,
} from "firebase/firestore";

const projectId = "demo-breadcrumbs";
const apps = [];

function client(uid) {
  const name = uid ?? "anonymous";
  const app = initializeApp({ projectId, apiKey: "test", appId: name }, name);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080,
    uid ? { mockUserToken: { sub: uid, user_id: uid } } : {});
  return db;
}

async function denied(operation) {
  await assert.rejects(operation, (error) => error.code === "permission-denied");
}

// Admin REST seeds fixtures without exercising the client security rules.
async function adminSeed(path, fields) {
  const response = await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/${path}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  assert.equal(response.ok, true, await response.text());
}

async function seedFriendship(first, second) {
  const members = [first, second].sort();
  await adminSeed(`friendships/${members.join("__")}`, {
    memberIds: { arrayValue: { values: members.map((uid) => ({ stringValue: uid })) } },
  });
}

async function seedProfile(uid, username) {
  await adminSeed(`publicProfiles/${uid}`, { username: { stringValue: username } });
}

const summaryPath = (id = "s1") => ["users", "alice", "summaries", id];
const postPath = (id = "s1") => ["users", "alice", "posts", id];
const versionPath = (id, generation) => [...postPath(id), "versions", generation];
const commentPath = (id, generation, commentId) => [...versionPath(id, generation), "comments", commentId];
const postReactionPath = (id, generation, uid) => [...versionPath(id, generation), "reactions", uid];
const commentReactionPath = (id, generation, commentId, uid) => [...commentPath(id, generation, commentId), "reactions", uid];
const notificationPath = (uid, commentId) => ["users", uid, "notifications", commentId];
const firstGeneration = "Abcdefghijklmnop0001";
const secondGeneration = "Abcdefghijklmnop0002";

function comment(authorId, authorName, text, parentId = "") {
  return { authorId, authorName, text, parentId, createdAt: serverTimestamp() };
}

function notification(actorId, actorName, postId, generation, commentId) {
  return { actorId, actorName, postOwnerId: "alice", postId, generation, commentId, createdAt: serverTimestamp(), read: false };
}

function commentBatch(db, { postId = "s1", generation = firstGeneration, commentId, data, recipients = [], notices = {} }) {
  const batch = writeBatch(db);
  batch.set(doc(db, ...commentPath(postId, generation, commentId)), data);
  for (const recipient of recipients) {
    batch.set(doc(db, ...notificationPath(recipient, commentId)), {
      ...notification(data.authorId, data.authorName, postId, generation, commentId),
      ...notices[recipient],
    });
  }
  return batch.commit();
}

function postBatch(db, postId, data, marker = { createdAt: serverTimestamp() }, markerGeneration = data.generation) {
  const batch = writeBatch(db);
  batch.set(doc(db, ...postPath(postId)), data);
  batch.set(doc(db, ...versionPath(postId, markerGeneration)), marker);
  return batch.commit();
}

const reaction = (userId, value = "check") => ({ userId, value, updatedAt: serverTimestamp() });

try {
  const alice = client("alice");
  const bob = client("bob");
  const carol = client("carol");
  const dave = client("dave");
  const eve = client("eve");
  const anonymous = client();
  await Promise.all([
    seedFriendship("alice", "bob"), seedFriendship("alice", "carol"), seedFriendship("alice", "dave"),
    seedProfile("alice", "Alice"), seedProfile("bob", "Bob"), seedProfile("carol", "Carol"),
  ]);

  const summary = {
    ownerId: "alice", startDate: "2026-11-27", endDate: "2026-12-04", text: "A private week",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  const post = {
    ownerId: "alice", startDate: summary.startDate, endDate: summary.endDate, text: summary.text,
    generation: firstGeneration, postedAt: serverTimestamp(),
  };
  await setDoc(doc(alice, ...summaryPath()), summary);
  await denied(getDoc(doc(bob, ...summaryPath())));
  await denied(setDoc(doc(alice, ...postPath()), post));
  await denied(setDoc(doc(alice, ...versionPath("s1", firstGeneration)), { createdAt: serverTimestamp() }));
  assert.equal((await getDoc(doc(alice, ...postPath()))).exists(), false);
  await denied(postBatch(alice, "s1", { ...post, text: "Not the saved summary" }));
  await denied(postBatch(alice, "s1", { ...post, postedAt: Timestamp.fromMillis(0) }));
  await denied(postBatch(bob, "s1", post));
  await denied(postBatch(alice, "s1", post, { createdAt: Timestamp.fromMillis(0) }));
  await denied(postBatch(alice, "s1", post, { createdAt: serverTimestamp(), extra: true }));
  await denied(postBatch(alice, "s1", post, { createdAt: serverTimestamp() }, secondGeneration));
  for (const generation of ["legacy", "too_short", "Abcdefghijklmnop000-"]) {
    await denied(postBatch(alice, "s1", { ...post, generation }));
  }
  await postBatch(alice, "s1", post);
  await denied(setDoc(doc(alice, ...versionPath("s1", firstGeneration)), { createdAt: serverTimestamp() }));
  await denied(updateDoc(doc(alice, ...versionPath("s1", firstGeneration)), { extra: true }));
  await denied(deleteDoc(doc(alice, ...versionPath("s1", firstGeneration))));
  const originalPost = (await getDoc(doc(alice, ...postPath()))).data();
  assert.equal(originalPost.generation, firstGeneration);
  assert.ok(originalPost.postedAt instanceof Timestamp);
  assert.equal((await getDoc(doc(bob, ...postPath()))).data().text, summary.text);
  assert.equal((await getDocs(query(collection(bob, "users", "alice", "posts"), orderBy("postedAt", "desc")))).size, 1);
  await denied(getDoc(doc(eve, ...postPath())));
  await denied(getDoc(doc(anonymous, ...postPath())));
  await denied(getDocs(query(collection(eve, "users", "alice", "posts"), orderBy("postedAt", "desc"))));
  await denied(deleteDoc(doc(bob, ...postPath())));

  // Editing a private summary leaves the published snapshot alone until republishing.
  await updateDoc(doc(alice, ...summaryPath()), { text: "An edited private week", updatedAt: serverTimestamp() });
  assert.equal((await getDoc(doc(bob, ...postPath()))).data().text, summary.text);
  await updateDoc(doc(alice, ...postPath()), { text: "Not the saved summary", updatedAt: serverTimestamp() });
  assert.equal((await getDoc(doc(bob, ...postPath()))).data().text, "Not the saved summary");
  assert.equal((await getDoc(doc(alice, ...summaryPath()))).data().text, "An edited private week");
  await denied(updateDoc(doc(alice, ...postPath()), { text: "An edited private week", generation: secondGeneration, updatedAt: serverTimestamp() }));
  await denied(updateDoc(doc(alice, ...postPath()), { text: "An edited private week", postedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await updateDoc(doc(alice, ...postPath()), { text: "An edited private week", updatedAt: serverTimestamp() });
  const republishedPost = (await getDoc(doc(bob, ...postPath()))).data();
  assert.equal(republishedPost.text, "An edited private week");
  assert.equal(republishedPost.generation, firstGeneration);
  assert.ok(republishedPost.postedAt.isEqual(originalPost.postedAt));
  assert.ok(republishedPost.updatedAt instanceof Timestamp);

  // Each comment and all required notifications must be created atomically.
  await denied(setDoc(doc(bob, ...commentPath("s1", firstGeneration, "missing_notice")), comment("bob", "Bob", "Hello")));
  assert.equal((await getDoc(doc(alice, ...commentPath("s1", firstGeneration, "missing_notice")))).exists(), false);
  await denied(commentBatch(bob, { commentId: "null_parent", data: comment("bob", "Bob", "Hello", null), recipients: ["alice"] }));
  await denied(commentBatch(bob, {
    commentId: "forged_actor", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { actorId: "carol" } },
  }));
  await denied(commentBatch(bob, { commentId: "forged_author", data: comment("carol", "Carol", "Hello"), recipients: ["alice"] }));
  await denied(commentBatch(bob, { commentId: "forged_name", data: comment("bob", "Not Bob", "Hello"), recipients: ["alice"] }));
  await denied(commentBatch(bob, {
    commentId: "comment_timestamp", data: { ...comment("bob", "Bob", "Hello"), createdAt: Timestamp.fromMillis(0) }, recipients: ["alice"],
  }));
  await denied(commentBatch(bob, {
    commentId: "comment_extra_field", data: { ...comment("bob", "Bob", "Hello"), extra: true }, recipients: ["alice"],
  }));
  await denied(commentBatch(bob, {
    commentId: "forged_post", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { postId: "other" } },
  }));
  await denied(commentBatch(bob, {
    commentId: "forged_owner", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { postOwnerId: "bob" } },
  }));
  await denied(commentBatch(bob, {
    commentId: "forged_generation", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { generation: "other" } },
  }));
  await denied(commentBatch(bob, {
    commentId: "forged_comment", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { commentId: "other" } },
  }));
  await denied(commentBatch(bob, {
    commentId: "already_read", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { read: true } },
  }));
  await denied(commentBatch(bob, {
    commentId: "notice_timestamp", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { createdAt: Timestamp.fromMillis(0) } },
  }));
  await denied(commentBatch(bob, {
    commentId: "notice_extra_field", data: comment("bob", "Bob", "Hello"), recipients: ["alice"],
    notices: { alice: { extra: true } },
  }));
  await denied(commentBatch(bob, { commentId: "self_notice", data: comment("bob", "Bob", "Hello"), recipients: ["alice", "bob"] }));
  await denied(commentBatch(bob, { commentId: "extra_recipient", data: comment("bob", "Bob", "Hello"), recipients: ["alice", "eve"] }));
  await commentBatch(bob, { commentId: "root_bob", data: comment("bob", "Bob", "Hello"), recipients: ["alice"] });
  assert.equal((await getDoc(doc(alice, ...commentPath("s1", firstGeneration, "root_bob")))).data().authorId, "bob");
  assert.equal((await getDoc(doc(alice, ...commentPath("s1", firstGeneration, "root_bob")))).data().parentId, "");
  assert.equal((await getDoc(doc(alice, ...notificationPath("alice", "root_bob")))).data().read, false);
  await denied(getDoc(doc(bob, ...notificationPath("alice", "root_bob"))));
  await denied(getDoc(doc(eve, ...commentPath("s1", firstGeneration, "root_bob"))));
  await denied(getDocs(collection(eve, ...versionPath("s1", firstGeneration), "comments")));
  await denied(setDoc(doc(bob, ...notificationPath("alice", "root_bob")), notification("bob", "Bob", "s1", firstGeneration, "root_bob")));
  // An old, notification-less comment cannot be used to mint a notification later.
  await adminSeed(`users/alice/posts/s1/versions/${firstGeneration}/comments/old_seed`, {
    authorId: { stringValue: "bob" }, authorName: { stringValue: "Bob" }, text: { stringValue: "Old comment" },
    parentId: { stringValue: "" }, createdAt: { timestampValue: "2026-01-01T00:00:00Z" },
  });
  await denied(setDoc(doc(bob, ...notificationPath("alice", "old_seed")), notification("bob", "Bob", "s1", firstGeneration, "old_seed")));
  await denied(updateDoc(doc(bob, ...notificationPath("alice", "root_bob")), { read: true }));
  await denied(updateDoc(doc(alice, ...notificationPath("alice", "root_bob")), { actorName: "Impersonated" }));
  await updateDoc(doc(alice, ...notificationPath("alice", "root_bob")), { read: true });
  assert.equal((await getDoc(doc(alice, ...notificationPath("alice", "root_bob")))).data().read, true);

  // Replies notify the post owner and parent author, excluding the actor and duplicates.
  await denied(commentBatch(carol, {
    commentId: "reply_missing_parent_notice", data: comment("carol", "Carol", "Reply", "root_bob"), recipients: ["alice"],
  }));
  assert.equal((await getDoc(doc(alice, ...commentPath("s1", firstGeneration, "reply_missing_parent_notice")))).exists(), false);
  assert.equal((await getDoc(doc(alice, ...notificationPath("alice", "reply_missing_parent_notice")))).exists(), false);
  await denied(commentBatch(carol, { commentId: "bad_parent", data: comment("carol", "Carol", "Reply", "not_a_comment"), recipients: ["alice"] }));
  await commentBatch(carol, {
    commentId: "reply_carol", data: comment("carol", "Carol", "Reply", "root_bob"), recipients: ["alice", "bob"],
  });
  assert.equal((await getDoc(doc(bob, ...notificationPath("bob", "reply_carol")))).data().actorId, "carol");
  assert.equal((await getDoc(doc(alice, ...notificationPath("alice", "reply_carol")))).data().commentId, "reply_carol");
  assert.equal((await getDoc(doc(carol, ...notificationPath("carol", "reply_carol")))).exists(), false);
  await commentBatch(bob, { commentId: "own_parent_reply", data: comment("bob", "Bob", "Following up", "root_bob"), recipients: ["alice"] });
  await setDoc(doc(alice, ...commentPath("s1", firstGeneration, "root_alice")), comment("alice", "Alice", "Owner comment"));
  await commentBatch(bob, { commentId: "deduplicated_reply", data: comment("bob", "Bob", "Reply to owner", "root_alice"), recipients: ["alice"] });
  await commentBatch(alice, { commentId: "owner_reply", data: comment("alice", "Alice", "Reply to Bob", "root_bob"), recipients: ["bob"] });
  assert.equal((await getDoc(doc(bob, ...notificationPath("bob", "owner_reply")))).exists(), true);
  assert.equal((await getDoc(doc(alice, ...notificationPath("alice", "owner_reply")))).exists(), false);

  // A missing public profile uses the fixed fallback, not an arbitrary author name.
  await denied(commentBatch(dave, { commentId: "fallback_forged", data: comment("dave", "Dave", "No profile"), recipients: ["alice"] }));
  await commentBatch(dave, { commentId: "fallback", data: comment("dave", "BreadCrumbs member", "No profile"), recipients: ["alice"] });
  assert.equal((await getDoc(doc(alice, ...notificationPath("alice", "fallback")))).data().actorName, "BreadCrumbs member");
  await denied(commentBatch(eve, { commentId: "outsider", data: comment("eve", "BreadCrumbs member", "No access"), recipients: ["alice"] }));
  await denied(deleteDoc(doc(carol, ...commentPath("s1", firstGeneration, "root_bob"))));

  // Reactions require a live post version and, for comment reactions, a live comment.
  const bobPostReaction = doc(bob, ...postReactionPath("s1", firstGeneration, "bob"));
  const bobCommentReaction = doc(bob, ...commentReactionPath("s1", firstGeneration, "root_bob", "bob"));
  await setDoc(bobPostReaction, reaction("bob"));
  assert.equal((await getDoc(doc(alice, ...postReactionPath("s1", firstGeneration, "bob")))).data().value, "check");
  await setDoc(bobPostReaction, reaction("bob", "x"));
  assert.equal((await getDoc(bobPostReaction)).data().value, "x");
  await denied(setDoc(bobPostReaction, reaction("bob", "like")));
  await denied(setDoc(bobPostReaction, { ...reaction("bob"), extra: true }));
  await denied(setDoc(bobPostReaction, { ...reaction("bob"), updatedAt: Timestamp.fromMillis(0) }));
  await denied(setDoc(doc(bob, ...postReactionPath("s1", firstGeneration, "carol")), reaction("carol")));
  await denied(setDoc(bobPostReaction, reaction("carol")));
  await denied(deleteDoc(doc(carol, ...postReactionPath("s1", firstGeneration, "bob"))));
  await denied(setDoc(doc(eve, ...postReactionPath("s1", firstGeneration, "eve")), reaction("eve")));
  await denied(getDoc(doc(eve, ...postReactionPath("s1", firstGeneration, "bob"))));
  await setDoc(bobCommentReaction, reaction("bob", "x"));
  await setDoc(bobCommentReaction, reaction("bob", "check"));
  assert.equal((await getDoc(doc(alice, ...commentReactionPath("s1", firstGeneration, "root_bob", "bob")))).data().value, "check");
  await denied(setDoc(doc(bob, ...commentReactionPath("s1", firstGeneration, "missing", "bob")), reaction("bob")));
  await denied(setDoc(doc(bob, ...commentReactionPath("s1", firstGeneration, "root_bob", "carol")), reaction("carol")));
  await denied(setDoc(bobCommentReaction, reaction("bob", "like")));
  await denied(deleteDoc(doc(carol, ...commentReactionPath("s1", firstGeneration, "root_bob", "bob"))));
  await deleteDoc(bobCommentReaction);
  await deleteDoc(bobPostReaction);

  // Legacy posts have no generation until their first repost; interactions use "legacy".
  await setDoc(doc(alice, ...summaryPath("legacy_post")), { ...summary, text: "Legacy summary" });
  await adminSeed("users/alice/posts/legacy_post", {
    ownerId: { stringValue: "alice" }, startDate: { stringValue: summary.startDate }, endDate: { stringValue: summary.endDate },
    text: { stringValue: "Legacy summary" }, postedAt: { timestampValue: "2026-01-01T00:00:00Z" },
  });
  const legacyPostedAt = (await getDoc(doc(alice, ...postPath("legacy_post")))).data().postedAt;
  await setDoc(doc(bob, ...postReactionPath("legacy_post", "legacy", "bob")), reaction("bob"));
  await commentBatch(bob, {
    postId: "legacy_post", generation: "legacy", commentId: "legacy_comment", data: comment("bob", "Bob", "Legacy"), recipients: ["alice"],
  });
  await updateDoc(doc(alice, ...summaryPath("legacy_post")), { text: "Legacy edited", updatedAt: serverTimestamp() });
  await updateDoc(doc(alice, ...postPath("legacy_post")), { text: "Legacy edited", generation: "legacy", updatedAt: serverTimestamp() });
  const legacyRepost = (await getDoc(doc(bob, ...postPath("legacy_post")))).data();
  assert.equal(legacyRepost.generation, "legacy");
  assert.ok(legacyRepost.postedAt.isEqual(legacyPostedAt));
  assert.equal((await getDoc(doc(bob, ...commentPath("legacy_post", "legacy", "legacy_comment")))).exists(), true);
  await deleteDoc(doc(alice, ...summaryPath("legacy_post")));
  await updateDoc(doc(alice, ...postPath("legacy_post")), { text: "Edited without a summary", updatedAt: serverTimestamp() });
  assert.equal((await getDoc(doc(bob, ...postPath("legacy_post")))).data().text, "Edited without a summary");
  await denied(updateDoc(doc(bob, ...postPath("legacy_post")), { text: "Unauthorized", updatedAt: serverTimestamp() }));

  // Revocation removes feed and interaction access immediately, not notification ownership.
  await deleteDoc(doc(bob, "friendships", "alice__bob"));
  await denied(getDoc(doc(bob, ...postPath())));
  await denied(getDocs(query(collection(bob, "users", "alice", "posts"), orderBy("postedAt", "desc"))));
  await denied(getDoc(doc(bob, ...commentPath("s1", firstGeneration, "root_bob"))));
  await denied(setDoc(doc(bob, ...postReactionPath("s1", firstGeneration, "bob")), reaction("bob")));
  await denied(commentBatch(bob, { commentId: "revoked", data: comment("bob", "Bob", "No longer friends"), recipients: ["alice"] }));
  assert.equal((await getDoc(doc(bob, ...notificationPath("bob", "reply_carol")))).exists(), true);
  await seedFriendship("alice", "bob");

  // Deleting and publishing a new generation must not resurrect old interactions.
  await setDoc(doc(bob, ...postReactionPath("s1", firstGeneration, "bob")), reaction("bob"));
  await deleteDoc(doc(alice, ...postPath()));
  assert.equal((await getDoc(doc(alice, ...summaryPath()))).exists(), true);
  await denied(getDoc(doc(bob, ...commentPath("s1", firstGeneration, "root_bob"))));
  await denied(setDoc(doc(bob, ...postReactionPath("s1", firstGeneration, "bob")), reaction("bob")));
  const repost = { ...post, text: "An edited private week", generation: secondGeneration, postedAt: serverTimestamp() };
  await denied(setDoc(doc(alice, ...postPath()), { ...repost, generation: firstGeneration }));
  await denied(postBatch(alice, "s1", { ...repost, generation: firstGeneration }));
  await denied(setDoc(doc(alice, ...versionPath("s1", secondGeneration)), { createdAt: serverTimestamp() }));
  assert.equal((await getDoc(doc(alice, ...postPath()))).exists(), false);
  await postBatch(alice, "s1", repost);
  assert.equal((await getDoc(doc(alice, ...postPath()))).data().generation, secondGeneration);
  await denied(getDoc(doc(bob, ...commentPath("s1", firstGeneration, "root_bob"))));
  await denied(getDoc(doc(bob, ...postReactionPath("s1", firstGeneration, "bob"))));
  await denied(setDoc(doc(bob, ...postReactionPath("s1", firstGeneration, "bob")), reaction("bob")));
  await denied(commentBatch(bob, { generation: firstGeneration, commentId: "old_generation", data: comment("bob", "Bob", "Old"), recipients: ["alice"] }));
  await denied(commentBatch(bob, { generation: secondGeneration, commentId: "old_parent", data: comment("bob", "Bob", "Old parent", "root_bob"), recipients: ["alice"] }));
  await setDoc(doc(bob, ...postReactionPath("s1", secondGeneration, "bob")), reaction("bob"));
  await commentBatch(bob, { generation: secondGeneration, commentId: "new_generation", data: comment("bob", "Bob", "New"), recipients: ["alice"] });
  assert.equal((await getDoc(doc(alice, ...commentPath("s1", secondGeneration, "new_generation")))).exists(), true);

  console.log("Feed rules verified: generations, republishing, comments, notifications, reactions, privacy and revocation.");
} finally {
  await Promise.all(apps.map(deleteApp));
}