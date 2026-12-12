# マージ方針（cobracket）

工場の点検が承認し、CI も通った変更は、次のすべてを満たすときに聞かずにマージしてよい。
1つでも満たさない、または確かめられないときは聞く。

- CI：最新のコミットで CI がすべて成功していて（必須のチェックは `verify`・`e2e`・`connection`・`fallow`）、そのコミットが工場の点検で承認されたものと同じ。
- マージできる：main と衝突しない。
- 大きさ：1人で全体を読める大きさで、扱う関心事は1つ。目安は変更 500 行以下・30 ファイル以下・200KB 以下。
- 触ってはいけない場所（どれか1つでも変えたら聞く。旧工場の gate-policy.json の保護パスと、push を拒否していた AI 向け設定）：
  - CI とリポの設定（`.github/`）
  - 工場や Archon の設定（`.archon/`、`.factory/`）、Git フック（`.husky/`）
  - AI 向けの指示と設定（どの階層でも）：`AGENTS.md`、`CLAUDE.md`、`GEMINI.md`、`.claude/`、`.agents/`、`.cursor/`、`.gemini/`、`.codex/`、`.devin/`、`.cognition/`、`.windsurf/`、`.zed/`、`.mcp.json`、`opencode.json`、`opencode.jsonc`。旧工場はこれらを変えた変更を push すらしなかったので、ここを変える変更は必ず聞き、要約の先頭でそう言う
  - 依存とロックファイル（どの階層の `package.json` も、`bun.lock`・`package-lock.json`・`yarn.lock`・`*-lock.yaml`）
  - ビルドやツールの設定（`tsconfig*.json`、`vite.config.*`、`.fallowrc*`、`.importlint*`）
  - `scripts/`、`migrations/`、`src/auth/`、`src/billing/`
  - テストの設定（`vitest.config.ts`）、デプロイ先の設定（`cloudflare.config.ts`）、AI 向けスキルの固定（`skills-lock.json`）、セキュリティ検査の設定（`.deepsec/`）
- 元に戻せる：マージを取り消せば元どおりになる。
- 未解決が無い：工場の点検に、未回答の質問、意見の割れた指摘、確かめていない受け入れ条件が残っていない。

## マージの前

main に変更を合わせた状態で、そのルートで次を流し、通ったときだけマージする。
2つの変更がそれぞれ CI を通っていても、合わせると壊れることがあるため。
`factory-land-check.ts` は工場の共有ホームを汚さないよう、使い捨てのホームでコマンドを動かす（運用リポ shipry-archon-ops の `docs/factory-land-check.md`）。

`/opt/shipry-archon-ops/scripts/factory-land-check.ts -- bash -c 'bun install --frozen-lockfile && bun run verify'`

## マージの仕方

squash でマージする。

## マージの後

main への push で `Deploy`（検査をもう一度流したうえで SpacetimeDB のモジュールと Web を本番へ出す）と `Fallow` が走る。どちらも成功すること。
マージはそのまま本番への反映になる。取り消しは前のモジュールと Web を出し直すことで、データは戻らない（AGENTS.md のとおり、URL を共有するまでは後方互換もデータも気にしない方針）。
マージの前のチェックは `bun run verify` だけで、e2e と SpacetimeDB の接続テスト（`connection`）は流していない（ブラウザとローカルの SpacetimeDB が要るため）。どちらも CI の必須チェックで、`Deploy` もデプロイ前に e2e を流す。
失敗したら、その変更を直す作業を新しく起こす（取り消しは運用者が言ったときだけ）。
