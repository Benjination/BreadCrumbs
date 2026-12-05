// Journal persistence boundary. Firestore rules independently enforce owner access.
import {
	addDoc,
	collection,
	doc,
	getDocs,
	query,
	serverTimestamp,
	Timestamp,
	updateDoc,
	where,
} from "firebase/firestore";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";
import type { JournalEntry } from "../types";

export interface NewJournalEntry {
	localDate: string;
	text: string;
}

export async function createJournalEntry(entry: NewJournalEntry): Promise<string> {
	const user = getFirebaseAuth().currentUser;
	if (!user) {
		throw new Error("auth/unauthenticated");
	}

	const text = entry.text.trim();
	if (!text || text.length > 10_000) {
		throw new Error("journal/invalid-entry");
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.localDate)) {
		throw new Error("journal/invalid-date");
	}

	const reference = await addDoc(collection(getFirestoreDb(), "users", user.uid, "entries"), {
		ownerId: user.uid,
		localDate: entry.localDate,
		text,
		createdAt: serverTimestamp(),
		updatedAt: serverTimestamp(),
	});
	return reference.id;
}

export async function getJournalEntriesForDate(localDate: string): Promise<JournalEntry[]> {
	const user = getFirebaseAuth().currentUser;
	if (!user) {
		throw new Error("auth/unauthenticated");
	}

	if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
		throw new Error("journal/invalid-date");
	}

	const entriesQuery = query(
		collection(getFirestoreDb(), "users", user.uid, "entries"),
		where("localDate", "==", localDate),
	);
	const snapshot = await getDocs(entriesQuery);
	return snapshot.docs
		.map((entrySnapshot) => {
			const data = entrySnapshot.data();
			return {
				id: entrySnapshot.id,
				ownerId: data.ownerId as string,
				localDate: data.localDate as string,
				text: data.text as string,
				createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
				updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
			};
		})
		.sort((left, right) => (left.createdAt?.toMillis() ?? 0) - (right.createdAt?.toMillis() ?? 0));
}

export async function getJournalEntriesForRange(startDate: string, endDate: string): Promise<JournalEntry[]> {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");
	if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) {
		throw new Error("journal/invalid-date");
	}
	const snapshot = await getDocs(query(
		collection(getFirestoreDb(), "users", user.uid, "entries"),
		where("localDate", ">=", startDate),
		where("localDate", "<=", endDate),
	));
	return snapshot.docs.map((entrySnapshot) => {
		const data = entrySnapshot.data();
		return {
			id: entrySnapshot.id,
			ownerId: data.ownerId as string,
			localDate: data.localDate as string,
			text: data.text as string,
			createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
			updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
		};
	}).sort((a, b) => a.localDate.localeCompare(b.localDate) ||
		(a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0) || a.id.localeCompare(b.id));
}

export async function updateJournalEntry(entryId: string, text: string): Promise<void> {
	const user = getFirebaseAuth().currentUser;
	if (!user) {
		throw new Error("auth/unauthenticated");
	}

	const normalizedText = text.trim();
	if (!normalizedText || normalizedText.length > 10_000) {
		throw new Error("journal/invalid-entry");
	}

	await updateDoc(doc(getFirestoreDb(), "users", user.uid, "entries", entryId), {
		text: normalizedText,
		updatedAt: serverTimestamp(),
	});
}

export function getEntryErrorMessage(error: unknown): string {
	const code =
		typeof error === "object" && error !== null && "code" in error
			? String(error.code)
			: error instanceof Error
				? error.message
				: "";

	switch (code) {
		case "auth/unauthenticated":
			return "Your session has expired. Sign in again to save this entry.";
		case "journal/invalid-entry":
			return "Write a short entry before saving (up to 10,000 characters).";
		case "journal/invalid-date":
			return "Choose a valid date for this entry.";
		case "permission-denied":
		case "firestore/permission-denied":
			return "Firebase denied this save. Check that Firestore rules are deployed for this project.";
		case "unavailable":
		case "firestore/unavailable":
			return "Firestore is temporarily unavailable. Check your connection and try again.";
		default:
			return "We couldn't save this entry. Please try again.";
	}
}