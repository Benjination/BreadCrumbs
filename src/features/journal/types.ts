// Journal domain types. Add schema validation alongside these types before persistence.
export interface JournalEntry {
  id: string;
  ownerId: string;
  localDate: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}