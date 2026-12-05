const spokenPunctuation: Array<[RegExp, string]> = [
  [/\b(exclamation\s+mark|exclamation\s+point)\b/gi, "!"],
  [/\b(question\s+mark)\b/gi, "?"],
  [/\b(full\s+stop|period)\b/gi, "."],
  [/\b(comma)\b/gi, ","],
  [/\b(colon)\b/gi, ":"],
  [/\b(semicolon)\b/gi, ";"],
  [/\b(new\s+paragraph)\b/gi, "\n\n"],
  [/\b(new\s+line)\b/gi, "\n"],
];

/** Convert common dictated punctuation commands and capitalize sentence starts. */
export function appendSpeechText(currentText: string, dictatedText: string): string {
  let addition = dictatedText.trim();
  if (!addition) return currentText;

  for (const [spokenCommand, punctuation] of spokenPunctuation) {
    addition = addition.replace(spokenCommand, punctuation);
  }

  addition = addition
    .replace(/[ \t]*([,.;:!?])[ \t]*/g, "$1 ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  const existingText = currentText.trimEnd();
  const startsWithPunctuation = /^[,.;:!?]/.test(addition);
  const combined = existingText
    ? `${existingText}${startsWithPunctuation ? "" : " "}${addition}`
    : addition;

  return capitalizeSentenceStarts(combined);
}

function capitalizeSentenceStarts(text: string): string {
  return text
    .replace(/^\s*\p{Ll}/u, (letter) => letter.toLocaleUpperCase())
    .replace(/([.!?]["'”’)]*\s+|\n+)(\p{Ll})/gu, (_match, boundary: string, letter: string) => (
      `${boundary}${letter.toLocaleUpperCase()}`
    ))
    .replace(/([,.;:!?])\s+([,.;:!?])/g, "$1$2")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,;:])(?=\S)/g, "$1 ");
}