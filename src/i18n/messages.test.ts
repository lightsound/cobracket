import { expect, test } from "vite-plus/test";
import { en } from "./en";
import { ja } from "./ja";

const placeholders = (message: string) =>
  [...new Set([...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

test("every message has the same placeholders in en and ja", () => {
  const mismatches = Object.entries(en).flatMap(([key, message]) => {
    const english = placeholders(message);
    const japanese = placeholders(ja[key as keyof typeof ja]);
    return english.join(",") === japanese.join(",")
      ? []
      : [`${key}: en {${english.join(", ")}} vs ja {${japanese.join(", ")}}`];
  });
  expect(mismatches, mismatches.join("\n")).toEqual([]);
});
