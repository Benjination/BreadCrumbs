// Authentication boundary for the auth feature. Keep SDK calls out of page components.
import {
	createUserWithEmailAndPassword,
	GoogleAuthProvider,
	onAuthStateChanged,
	sendPasswordResetEmail,
	signInWithEmailAndPassword,
	signInWithPopup,
	signOut as firebaseSignOut,
	type User,
	type Unsubscribe,
} from "firebase/auth";
import { getFirebaseAuth } from "../../../shared/firebase/firebaseApp";

export function observeAuthState(onChange: (user: User | null) => void): Unsubscribe {
	return onAuthStateChanged(getFirebaseAuth(), onChange);
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
	await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
}

export async function createAccountWithEmail(email: string, password: string): Promise<void> {
	await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
}

export async function signInWithGoogle(): Promise<void> {
	await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
}

export async function sendPasswordReset(email: string): Promise<void> {
	await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

export async function signOut(): Promise<void> {
	await firebaseSignOut(getFirebaseAuth());
}

export function getAuthErrorMessage(error: unknown): string {
	const code =
		typeof error === "object" && error !== null && "code" in error
			? String(error.code)
			: "";

	switch (code) {
		case "auth/invalid-email":
			return "Enter a valid email address.";
		case "auth/invalid-credential":
		case "auth/wrong-password":
		case "auth/user-not-found":
			return "That email and password combination was not recognized.";
		case "auth/email-already-in-use":
			return "An account already exists for that email. Try signing in instead.";
		case "auth/weak-password":
			return "Choose a stronger password with at least 6 characters.";
		case "auth/popup-closed-by-user":
			return "The Google sign-in window was closed before sign-in completed.";
		case "auth/popup-blocked":
			return "Your browser blocked the Google sign-in window. Allow pop-ups and try again.";
		case "auth/operation-not-allowed":
			return "This sign-in method is not enabled in the Firebase project yet.";
		case "auth/network-request-failed":
			return "A network error interrupted sign-in. Check your connection and try again.";
		case "auth/too-many-requests":
			return "There have been too many attempts. Wait a little and try again.";
		default:
			return "We couldn't complete that request. Please try again.";
	}
}