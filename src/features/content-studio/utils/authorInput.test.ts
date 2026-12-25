// Run: node --experimental-strip-types src/features/content-studio/utils/authorInput.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { briefForAI, filledAuthorInput, hasBlanks } from "./authorInput.ts";

test("lines with blanks never reach the AI", () => {
  const text = "My laptop: Dell, 2021\nI paid ___\n  Before: ____ seconds\nI would do it again.";
  assert.equal(hasBlanks(text), true);
  assert.equal(filledAuthorInput(text), "My laptop: Dell, 2021\nI would do it again.");
  assert.equal(filledAuthorInput("I paid ___"), "");
  assert.equal(filledAuthorInput(undefined), "");
  assert.equal(hasBlanks("a_b"), false);
  const brief: { tone: string; authorInput?: string; inputStarters?: string[] } = {
    tone: "Practical", authorInput: "I paid ___", inputStarters: ["I paid ___"],
  };
  assert.deepEqual(briefForAI(brief), { tone: "Practical" });
  assert.equal(brief.authorInput, "I paid ___", "the author's text itself is not changed");
  assert.deepEqual(briefForAI({ authorInput: text }), { authorInput: "My laptop: Dell, 2021\nI would do it again." });
});
