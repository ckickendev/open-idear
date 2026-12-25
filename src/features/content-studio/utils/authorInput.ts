/** Blanks in the lines that "Fill everything with AI" adds to Your Input, such as "I paid ___". */
const BLANK_PATTERN = /_{2,}/;

/** True while at least one line still has a blank. */
export function hasBlanks(text: string | undefined): boolean {
  return BLANK_PATTERN.test(text ?? "");
}

/** What the author really wrote. A line that still has a blank says nothing, so the AI must not see it. */
export function filledAuthorInput(text: string | undefined): string {
  return (text ?? "")
    .split("\n")
    .filter((line) => !BLANK_PATTERN.test(line))
    .join("\n")
    .trim();
}

/** The brief as it is sent to the AI. */
export function briefForAI<T extends { authorInput?: string; inputStarters?: string[] }>(brief: T): T {
  const result = { ...brief };
  delete result.inputStarters;
  const filled = filledAuthorInput(brief.authorInput);
  if (filled) result.authorInput = filled;
  else delete result.authorInput;
  return result;
}
