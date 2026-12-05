// Settings persistence boundary. Invite codes are claimed atomically with the owner profile.
import { doc, getDoc, runTransaction, serverTimestamp } from "firebase/firestore";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";
import { getFirestoreDb } from "../../../shared/firebase/firestore";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_SUFFIX_LENGTH = 10;
const MAX_CLAIM_ATTEMPTS = 5;

export async function ensureInviteCode(): Promise<string> {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");

	const database = getFirestoreDb();
	const profileRef = doc(database, "users", user.uid);
	let inviteCode = "";

	await runTransaction(database, async (transaction) => {
		const profileSnapshot = await transaction.get(profileRef);
		if (profileSnapshot.exists()) {
			const publicProfileRef = doc(database, "publicProfiles", user.uid);
			const publicProfileSnapshot = await transaction.get(publicProfileRef);
			const publicUsername = publicProfileSnapshot.data()?.username;
			const registeredUsername = typeof publicUsername === "string" && isValidUsername(publicUsername)
				? publicUsername
				: "";
			const existingCode = profileSnapshot.data().inviteCode;
			if (typeof existingCode !== "string" || !isValidInviteCode(existingCode)) {
				throw new Error("settings/invalid-invite-code");
			}

			const codeRef = doc(database, "inviteCodes", existingCode);
			const codeSnapshot = await transaction.get(codeRef);
			if (!codeSnapshot.exists()) {
				transaction.set(codeRef, {
					active: true,
					uid: user.uid,
					username: registeredUsername,
					createdAt: serverTimestamp(),
				});
			} else if (codeSnapshot.data().uid !== undefined && codeSnapshot.data().uid !== user.uid) {
				throw new Error("settings/invalid-invite-code");
			} else if (codeSnapshot.data().uid === undefined || codeSnapshot.data().username !== registeredUsername) {
				transaction.update(codeRef, {
					uid: user.uid,
					username: registeredUsername,
				});
			} else if (codeSnapshot.data().active !== true) {
				throw new Error("settings/invalid-invite-code");
			}

			inviteCode = existingCode;
			return;
		}

		let claimedCode: string | null = null;
		for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS; attempt += 1) {
			const candidate = createInviteCode();
			const codeRef = doc(database, "inviteCodes", candidate);
			const codeSnapshot = await transaction.get(codeRef);
			if (!codeSnapshot.exists()) {
				claimedCode = candidate;
				transaction.set(codeRef, {
					active: true,
					uid: user.uid,
					username: "",
					createdAt: serverTimestamp(),
				});
				break;
			}
		}

		if (!claimedCode) throw new Error("settings/invite-code-unavailable");

		inviteCode = claimedCode;
		transaction.set(profileRef, {
			inviteCode: claimedCode,
			createdAt: serverTimestamp(),
		});
	});

	return inviteCode;
}

export async function getOwnUsername(): Promise<string> {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");
	const profile = await getDoc(doc(getFirestoreDb(), "publicProfiles", user.uid));
	const username = profile.data()?.username;
	return typeof username === "string" ? username : "";
}

export async function saveUsername(input: string): Promise<string> {
	const user = getFirebaseAuth().currentUser;
	if (!user) throw new Error("auth/unauthenticated");
	const username = input.trim().replace(/\s+/g, " ");
	if (!isValidUsername(username)) throw new Error("settings/invalid-username");

	const inviteCode = await ensureInviteCode();
	const database = getFirestoreDb();
	const profileRef = doc(database, "publicProfiles", user.uid);
	const inviteCodeRef = doc(database, "inviteCodes", inviteCode);
	await runTransaction(database, async (transaction) => {
		const codeSnapshot = await transaction.get(inviteCodeRef);
		if (!codeSnapshot.exists() || codeSnapshot.data().uid !== user.uid) {
			throw new Error("settings/invalid-invite-code");
		}

		transaction.set(profileRef, { username, updatedAt: serverTimestamp() });
		transaction.update(inviteCodeRef, { username });
	});
	return username;
}

export function isValidUsername(value: string): boolean {
	return /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,31}$/.test(value);
}

export function isValidInviteCode(value: string): boolean {
	return /^BC-[A-HJ-NP-Z2-9]{10}$/.test(value);
}

function createInviteCode(): string {
	const randomValues = new Uint8Array(INVITE_CODE_SUFFIX_LENGTH);
	crypto.getRandomValues(randomValues);
	const suffix = Array.from(randomValues, (value) => (
		INVITE_CODE_ALPHABET[value % INVITE_CODE_ALPHABET.length]
	)).join("");
	return `BC-${suffix}`;
}