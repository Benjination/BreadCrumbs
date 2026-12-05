// Initialize Firebase lazily from the public web-app configuration in the local environment.
// Never put Admin SDK credentials, model keys, or other server secrets in the web bundle.
import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
	apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
	authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
	projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
	storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
	messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
	appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const requiredConfigKeys = [
	"apiKey",
	"authDomain",
	"projectId",
	"appId",
] as const;

export function isFirebaseConfigured(): boolean {
	return requiredConfigKeys.every((key) => Boolean(firebaseConfig[key]));
}

function requireFirebaseApp(): FirebaseApp {
	if (!isFirebaseConfigured()) {
		throw new Error("Firebase is not configured. Copy .env.example to .env.local and add your Firebase web app settings.");
	}

	return getApps()[0] ?? initializeApp(firebaseConfig);
}

export function getFirebaseAuth(): Auth {
	return getAuth(requireFirebaseApp());
}

export function getFirebaseFirestore(): Firestore {
	return getFirestore(requireFirebaseApp());
}
