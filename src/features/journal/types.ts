// Journal domain types. Firestore rules validate the stored document shape and ownership.
import type { Timestamp } from "firebase/firestore";

export interface JournalEntry {
  id: string;
  ownerId: string;
  localDate: string;
  text: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}