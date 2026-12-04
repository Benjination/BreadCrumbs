// Voice-to-text control: request microphone access only after a deliberate user action.
// Add supported-browser detection, transcription status, edit-before-save, and errors.
export function VoiceInputButton() {
  return <button type="button" disabled aria-label="Voice entry is not implemented">Voice entry</button>;
}