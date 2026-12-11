import { expect, test } from "vite-plus/test";
import { en, type MessageKey } from "./en";
import { ja } from "./ja";

function placeholders(message: string): string[] {
  return [...new Set([...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
}

test("every message has the same placeholders in en and ja", () => {
  const mismatches = (Object.keys(en) as MessageKey[])
    .map((key) => ({ key, en: placeholders(en[key]), ja: placeholders(ja[key]) }))
    .filter((entry) => entry.en.join(",") !== entry.ja.join(","));
  expect(mismatches).toEqual([]);
});
