import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const REPO = join(import.meta.dirname, "..");

const FIXTURE = [
  `import { Loading } from "@solidjs/web";`,
  `import { createResource, Show } from "solid-js";`,
  `export const Early = (props: { on: boolean }) => {`,
  `  if (!props.on) return <p>off</p>;`,
  `  return <p>on</p>;`,
  `};`,
  `export const Destructured = ({ on }: { on: boolean }) => <p>{String(on)}</p>;`,
  `export const Raw = () => { const [data] = createResource(async () => 1); return <p>{data()}</p>; };`,
  `export const Good = (props: { on: boolean }) => (`,
  `  <Show when={props.on} fallback={<p>off</p>}>`,
  `    <Loading fallback={<p>loading</p>}>`,
  `      <p class="flex">on</p>`,
  `    </Loading>`,
  `  </Show>`,
  `);`,
  ``,
].join("\n");

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "cobracket-solid-lint-"));
  await mkdir(join(root, "src"));
  await symlink(join(REPO, "node_modules"), join(root, "node_modules"), "dir");
  await writeFile(join(root, "package.json"), `{ "private": true, "type": "module" }\n`);
  await writeFile(
    join(root, "vite.config.ts"),
    [
      `import config from ${JSON.stringify(join(REPO, "vite.config.ts"))};`,
      `const { lint } = config({ mode: "production", command: "build" });`,
      `export default { lint: { ...lint, options: { typeAware: false, typeCheck: false } } };`,
      ``,
    ].join("\n"),
  );
  await writeFile(join(root, "src/Fixture.tsx"), FIXTURE);
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

test(
  "reports Solid 2 mistakes through the repo lint config and leaves idioms alone",
  { timeout: 30_000 },
  () => {
    const result = spawnSync(
      join(REPO, "node_modules/.bin/vp"),
      ["lint", "--format", "json", "src"],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    expect(result.stdout, result.stderr).not.toBe("");
    const { diagnostics } = JSON.parse(result.stdout) as {
      diagnostics: { code: string; labels: { span: { line: number } }[] }[];
    };
    const found = diagnostics
      .filter((diagnostic) => diagnostic.code.startsWith("solid("))
      .map((diagnostic) => `${diagnostic.labels[0]?.span.line} ${diagnostic.code}`)
      .sort();

    expect(found).toEqual(
      [
        "1 solid(imports)",
        "2 solid(removed-api)",
        "4 solid(components-return-once)",
        "4 solid(reactivity)",
        "7 solid(no-destructure)",
      ].sort(),
    );
  },
);
