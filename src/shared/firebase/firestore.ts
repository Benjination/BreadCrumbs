// Shared Firestore client. Feature-specific reads and writes stay in feature services.
import { getFirebaseFirestore } from "./firebaseApp";

export function getFirestoreDb() {
	return getFirebaseFirestore();
}