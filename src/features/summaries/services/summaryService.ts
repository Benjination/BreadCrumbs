// Manual summaries are stored under the signed-in user's private Firestore path.
import { addDoc, collection, doc, getDocs, serverTimestamp, Timestamp, updateDoc } from "firebase/firestore";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";

export interface ManualSummary {
	id: string;
	startDate: string;
	endDate: string;
	text: string;
	updatedAt: Timestamp | null;
}

function summariesCollection() {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");
	return collection(getFirestoreDb(), "users", user.uid, "summaries");
}

export async function getManualSummaries(): Promise<ManualSummary[]> {
	const snapshot = await getDocs(summariesCollection());
	return snapshot.docs.map((item) => {
		const data = item.data();
		return {
			id: item.id,
			startDate: data.startDate as string,
			endDate: data.endDate as string,
			text: data.text as string,
			updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
		};
	}).sort((a, b) => b.endDate.localeCompare(a.endDate) ||
		(b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
}

export async function saveManualSummary(summary: { id: string; startDate: string; endDate: string; text: string }): Promise<string> {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");
	const text = summary.text.trim();
	if (!text || text.length > 20000 || !/^\d{4}-\d{2}-\d{2}$/.test(summary.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(summary.endDate) || summary.startDate > summary.endDate) {
		throw new Error("summary/invalid");
	}
	const summaries = summariesCollection();
	if (summary.id) {
		await updateDoc(doc(summaries, summary.id), { text, updatedAt: serverTimestamp() });
		return summary.id;
	}
	const saved = await addDoc(summaries, {
		ownerId: user.uid, startDate: summary.startDate, endDate: summary.endDate,
		text, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
	});
	return saved.id;
}