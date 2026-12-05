// Friend requests and canonical friendship edges are top-level collections so users query only their own relationships.
import {
	collection,
	doc,
	getDoc,
	getDocs,
	limit,
	onSnapshot,
	query,
	runTransaction,
	serverTimestamp,
	where,
} from "firebase/firestore";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";
import { ensureInviteCode, getOwnUsername, isValidInviteCode } from "../../settings/services/settingsService";
import type { FriendConnection, FriendRequest } from "../types";

const MAX_RELATIONSHIPS_PER_LIST = 50;

export async function sendFriendRequest(inputCode: string): Promise<void> {
	const user = requireCurrentUser();
	const recipientCode = normalizeInviteCode(inputCode);
	if (!isValidInviteCode(recipientCode)) throw new Error("friends/invalid-code");

	const senderCode = await ensureInviteCode();
	const senderUsername = await getOwnUsername();
	if (!senderUsername) throw new Error("friends/username-required");
	const database = getFirestoreDb();
	const recipientCodeRef = doc(database, "inviteCodes", recipientCode);

	await runTransaction(database, async (transaction) => {
		const codeSnapshot = await transaction.get(recipientCodeRef);
		if (!codeSnapshot.exists() || codeSnapshot.data().active !== true || typeof codeSnapshot.data().uid !== "string") {
			throw new Error("friends/code-not-found");
		}

		const recipientId = codeSnapshot.data().uid as string;
		if (recipientId === user.uid) throw new Error("friends/cannot-add-self");

		const friendshipId = getFriendshipId(user.uid, recipientId);
		const requestRef = doc(database, "friendRequests", getRequestId(user.uid, recipientId));
		const incomingRequestRef = doc(database, "friendRequests", getRequestId(recipientId, user.uid));
		const friendshipRef = doc(database, "friendships", friendshipId);
		const [requestSnapshot, incomingSnapshot, friendshipSnapshot] = await Promise.all([
			transaction.get(requestRef),
			transaction.get(incomingRequestRef),
			transaction.get(friendshipRef),
		]);
		const recipientUsername = codeSnapshot.data().username;
		if (typeof recipientUsername !== "string" || !recipientUsername.trim()) {
			throw new Error("friends/recipient-username-missing");
		}

		if (friendshipSnapshot.exists()) throw new Error("friends/already-connected");
		if (incomingSnapshot.exists() && incomingSnapshot.data().status === "pending") {
			throw new Error("friends/incoming-request-exists");
		}
		if (requestSnapshot.exists() && requestSnapshot.data().status === "pending") {
			throw new Error("friends/request-already-sent");
		}

		const requestData = {
			senderId: user.uid,
			recipientId,
			senderUsername,
			recipientUsername,
			senderInviteCode: senderCode,
			recipientInviteCode: recipientCode,
			friendshipId,
			status: "pending",
			updatedAt: serverTimestamp(),
		};

		if (requestSnapshot.exists()) {
			transaction.update(requestRef, requestData);
		} else {
			transaction.set(requestRef, { ...requestData, createdAt: serverTimestamp() });
		}
	});
}

export function observeIncomingFriendRequestCount(
	onChange: (count: number) => void,
	onError: () => void,
): () => void {
	const user = getFirebaseAuth().currentUser;
	if (!user) {
		onChange(0);
		return () => undefined;
	}

	const incomingQuery = query(
		collection(getFirestoreDb(), "friendRequests"),
		where("recipientId", "==", user.uid),
		where("status", "==", "pending"),
	);
	return onSnapshot(
		incomingQuery,
		(snapshot) => onChange(snapshot.size),
		() => onError(),
	);
}

export async function getIncomingFriendRequests(): Promise<FriendRequest[]> {
	const user = requireCurrentUser();
	const requestQuery = query(
		collection(getFirestoreDb(), "friendRequests"),
		where("recipientId", "==", user.uid),
		where("status", "==", "pending"),
		limit(MAX_RELATIONSHIPS_PER_LIST),
	);
	const snapshot = await getDocs(requestQuery);
	return snapshot.docs.map((request) => ({
		id: request.id,
		senderUsername: request.data().senderUsername ?? request.data().senderInviteCode,
		...request.data(),
	} as FriendRequest));
}

export async function getOutgoingFriendRequests(): Promise<FriendRequest[]> {
	const user = requireCurrentUser();
	const requestQuery = query(
		collection(getFirestoreDb(), "friendRequests"),
		where("senderId", "==", user.uid),
		where("status", "==", "pending"),
		limit(MAX_RELATIONSHIPS_PER_LIST),
	);
	const snapshot = await getDocs(requestQuery);
	return snapshot.docs.map((request) => ({
		id: request.id,
		recipientUsername: request.data().recipientUsername ?? request.data().recipientInviteCode,
		...request.data(),
	} as FriendRequest));
}

export async function getFriendConnections(): Promise<FriendConnection[]> {
	const user = requireCurrentUser();
	const friendshipQuery = query(
		collection(getFirestoreDb(), "friendships"),
		where("memberIds", "array-contains", user.uid),
	);
	const snapshot = await getDocs(friendshipQuery);
	return Promise.all(snapshot.docs.map(async (friendship) => {
		const data = friendship.data();
		const memberIds = data.memberIds as string[];
		const inviteCodes = data.memberInviteCodes as string[];
		const memberUsernames = Array.isArray(data.memberUsernames) ? data.memberUsernames as string[] : [];
		const myIndex = memberIds.indexOf(user.uid);
		const friendIndex = myIndex === 0 ? 1 : myIndex === 1 ? 0 : -1;
		if (friendIndex < 0 || !inviteCodes[friendIndex]) return null;

		let username = memberUsernames[friendIndex] ?? "";
		try {
			const friendProfile = await getDoc(doc(getFirestoreDb(), "publicProfiles", memberIds[friendIndex]));
			const currentUsername = friendProfile.data()?.username;
			if (typeof currentUsername === "string" && currentUsername.trim()) username = currentUsername;
		} catch {
			// Use the accepted-request snapshot if a profile is unavailable during a rename/deploy.
		}

		return {
			id: friendship.id,
			friendId: memberIds[friendIndex],
			username: username || "Friend",
			inviteCode: inviteCodes[friendIndex],
			createdAt: data.createdAt ?? null,
		} as FriendConnection;
	})).then((connections) => connections.filter((connection): connection is FriendConnection => connection !== null));
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
	const user = requireCurrentUser();
	const database = getFirestoreDb();
	const requestRef = doc(database, "friendRequests", requestId);

	await runTransaction(database, async (transaction) => {
		const requestSnapshot = await transaction.get(requestRef);
		if (!requestSnapshot.exists()) throw new Error("friends/request-not-found");

		const requestData = requestSnapshot.data();
		if (requestData.recipientId !== user.uid || requestData.status !== "pending") {
			throw new Error("friends/request-not-actionable");
		}

		const friendshipRef = doc(database, "friendships", requestData.friendshipId as string);
		const friendshipSnapshot = await transaction.get(friendshipRef);
		transaction.update(requestRef, { status: "accepted", updatedAt: serverTimestamp() });

		if (!friendshipSnapshot.exists()) {
			transaction.set(friendshipRef, {
				friendshipId: requestData.friendshipId,
				memberIds: [requestData.senderId, requestData.recipientId],
				memberInviteCodes: [requestData.senderInviteCode, requestData.recipientInviteCode],
				memberUsernames: [requestData.senderUsername, requestData.recipientUsername],
				acceptedRequestId: requestId,
				createdAt: serverTimestamp(),
			});
		}
	});
}

export async function declineFriendRequest(requestId: string): Promise<void> {
	const user = requireCurrentUser();
	const database = getFirestoreDb();
	const requestRef = doc(database, "friendRequests", requestId);
	await runTransaction(database, async (transaction) => {
		const requestSnapshot = await transaction.get(requestRef);
		if (!requestSnapshot.exists()) throw new Error("friends/request-not-found");
		const requestData = requestSnapshot.data();
		if (requestData.recipientId !== user.uid || requestData.status !== "pending") {
			throw new Error("friends/request-not-actionable");
		}
		transaction.update(requestRef, { status: "declined", updatedAt: serverTimestamp() });
	});
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
	const user = requireCurrentUser();
	const database = getFirestoreDb();
	const requestRef = doc(database, "friendRequests", requestId);
	await runTransaction(database, async (transaction) => {
		const requestSnapshot = await transaction.get(requestRef);
		if (!requestSnapshot.exists()) return;
		const requestData = requestSnapshot.data();
		if (requestData.senderId !== user.uid || requestData.status !== "pending") {
			throw new Error("friends/request-not-actionable");
		}
		transaction.delete(requestRef);
	});
}

export async function removeFriendship(friendshipId: string): Promise<void> {
	const user = requireCurrentUser();
	const database = getFirestoreDb();
	const friendshipRef = doc(database, "friendships", friendshipId);
	await runTransaction(database, async (transaction) => {
		const friendshipSnapshot = await transaction.get(friendshipRef);
		if (!friendshipSnapshot.exists()) return;
		const members = friendshipSnapshot.data().memberIds as string[];
		if (!members.includes(user.uid)) throw new Error("friends/not-a-member");
		transaction.delete(friendshipRef);
	});
}

export function getFriendErrorMessage(error: unknown): string {
	const code = typeof error === "object" && error !== null && "code" in error
		? String(error.code)
		: error instanceof Error
			? error.message
			: "";

	switch (code) {
		case "auth/unauthenticated": return "Your session has expired. Sign in again.";
		case "friends/invalid-code": return "Enter an invite code in the format BC-XXXXXXXXXX.";
		case "friends/username-required": return "Create a username in Settings before sending friend requests.";
		case "friends/recipient-username-missing": return "That person hasn't created a username yet, so they can't receive friend requests.";
		case "friends/code-not-found": return "That invite code wasn't found. Check it, or ask its owner to open Settings once to refresh an older code.";
		case "friends/cannot-add-self": return "That is your own invite code.";
		case "friends/already-connected": return "You are already connected with this person.";
		case "friends/incoming-request-exists": return "They already sent you a request. Accept it in Incoming requests.";
		case "friends/request-already-sent": return "You already have an outgoing request to this person.";
		case "friends/request-not-found": return "This friend request is no longer available. Refresh and try again.";
		case "friends/request-not-actionable": return "This request has already changed. Refresh the list and try again.";
		case "friends/not-a-member":
		case "permission-denied":
		case "firestore/permission-denied": return "Firebase denied this action. Refresh the page and try again.";
		case "failed-precondition": return "A Firestore index is still building. Wait briefly, then refresh and try again.";
		case "unavailable": return "Firebase is temporarily unavailable. Check your connection and try again.";
		default: return "We couldn't complete that friendship action. Please try again.";
	}
}

export function formatFriendError(error: unknown): string {
	return getFriendErrorMessage(error);
}

function requireCurrentUser() {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");
	return user;
}

function normalizeInviteCode(value: string): string {
	return value.trim().toUpperCase().replace(/\s+/g, "");
}

function getRequestId(senderId: string, recipientId: string): string {
	return `${senderId}__${recipientId}`;
}

function getFriendshipId(firstUserId: string, secondUserId: string): string {
	return firstUserId < secondUserId
		? `${firstUserId}__${secondUserId}`
		: `${secondUserId}__${firstUserId}`;
}