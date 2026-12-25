// A failed AI image must tell the author why and point to image search.

import assert from "node:assert/strict";
import { test } from "node:test";
import en from "../../../app/locales/en.ts";
import vi from "../../../app/locales/vi.ts";
import { AIImageUnavailableError, aiImageErrorKey } from "../../ai-visual/api/aiVisual.api.ts";

const text = (dictionary: object, key: string) =>
  key.split(".").reduce<any>((value, part) => value?.[part], dictionary);

test("each failure has its own text in both languages", () => {
  const keys = [
    aiImageErrorKey(new AIImageUnavailableError("x", "IMAGE_QUOTA_EXCEEDED")),
    aiImageErrorKey(new AIImageUnavailableError("x", "IMAGE_PROVIDER_UNAVAILABLE")),
    aiImageErrorKey(new Error("network")),
  ];
  assert.equal(new Set(keys).size, 3);
  for (const key of keys) {
    assert.equal(typeof text(en, key), "string", key);
    assert.equal(typeof text(vi, key), "string", key);
  }
});
