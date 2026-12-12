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

test("no message is empty or whitespace-only in en or ja", () => {
  const blanks = (Object.entries({ en, ja }) as [string, Record<string, string>][]).flatMap(
    ([locale, dictionary]) =>
      Object.entries(dictionary)
        .filter(([, message]) => message.trim() === "")
        .map(([key]) => `${locale}: ${key}`),
  );
  expect(blanks, `blank messages (locale: key): ${blanks.join(", ")}`).toEqual([]);
});

test("no message has leading or trailing whitespace in en or ja", () => {
  const padded = (Object.entries({ en, ja }) as [string, Record<string, string>][]).flatMap(
    ([locale, dictionary]) =>
      Object.entries(dictionary)
        .filter(([, message]) => message !== message.trim())
        .map(([key]) => `${locale}: ${key}`),
  );
  expect(padded, `padded messages (locale: key): ${padded.join(", ")}`).toEqual([]);
});

test("en and ja have the same message keys", () => {
  const onlyOne = [
    ...Object.keys(en)
      .filter((key) => !Object.hasOwn(ja, key))
      .map((key) => `en: ${key}`),
    ...Object.keys(ja)
      .filter((key) => !Object.hasOwn(en, key))
      .map((key) => `ja: ${key}`),
  ].sort();
  expect(onlyOne, `keys in only one locale (locale: key): ${onlyOne.join(", ")}`).toEqual([]);
});
