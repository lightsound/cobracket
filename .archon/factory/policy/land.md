# マージ方針（cobracket）

工場の点検が承認し、CI も通った変更は、次のすべてを満たすときに聞かずにマージしてよい。
1つでも満たさない、または確かめられないときは聞く。

- CI：最新のコミットで CI がすべて成功していて（必須のチェックは `verify`・`e2e`・`connection`・`fallow`）、そのコミットが工場の点検で承認されたものと同じ。
- マージできる：main と衝突しない。
- 大きさ：1人で全体を読める大きさで、扱う関心事は1つ。目安は、ロックファイルを除いて変更 500 行以下・30 ファイル以下（工場が測る行数とファイル数で判断する）。
- 触ってはいけない場所（どれか1つでも変えたら聞く。旧工場の gate-policy.json の保護パスと、push を拒否していた AI 向け設定。名前は大文字・小文字を区別しない）：
  - CI とリポの設定（`.github/`）
  - 工場や Archon の設定（`.archon/`、`.factory/`）、Git フック（`.husky/`）
  - AI 向けの指示と設定（どの階層でも）：`AGENTS.md`、`AGENT.md`、`CLAUDE.md`、`GEMINI.md`、`.claude/`、`.agents/`、`.cursor/`、`.gemini/`、`.codex/`、`.devin/`、`.cognition/`、`.windsurf/`、`.zed/`、`.mcp.json`、`opencode.json`、`opencode.jsonc`。旧工場はこれらを変えた変更を push すらしなかったので、ここを変える変更は必ず聞き、要約の先頭でそう言う
  - 依存とロックファイル（どの階層でも）：`package.json`、`bun.lock`、`bun.lockb`、`package-lock.json`、`yarn.lock`、`*-lock.yaml`
  - ビルドやツールの設定（どの階層でも）：`tsconfig*.json`、`vite.config.*`。ルートの `.fallowrc*`、`.importlint*`
  - ルートの `scripts/`、`src/auth/`、`src/billing/`。どの階層でも `migrations/`
  - 本番の SpacetimeDB モジュールの認証と秘密（入口の `spacetimedb/src/auth.ts`・`secret.ts` と、本体の `spacetimedb/src/lib/binding.ts`・`guards.ts`・`secret.ts`。利用者の確定・所有者の確認・秘密の発行）。マージがそのまま本番へのデプロイになるため
  - テストの設定と土台（`vitest.config.ts`、`src/test-setup.ts`、`e2e/global-setup.ts`。必須のチェックを設定や土台で弱められるため）、デプロイ先の設定（`cloudflare.config.ts`）、AI 向けスキルの固定（`skills-lock.json`）、セキュリティ検査の設定（`.deepsec/`）
- 変更の中身（どれか1つでもあれば聞く。旧工場の機械チェックが保留や push 拒否にしていたもの）：
  - バイナリファイル、シンボリックリンク、サブモジュールの追加・変更
  - テストファイルの削除や改名
  - テストを弱める書き方（`.skip`・`.only`・`.todo`）、型チェックを黙らせる書き方（`@ts-ignore`・`@ts-nocheck`）、lint を黙らせる書き方（`eslint-disable`・`oxlint-disable`）を足す
  - 秘密情報（トークン・鍵・パスワード）や工場の内部の印（`*.ts.net` のホスト名、`[factory-intake:`）が入っている。これは聞くだけでなく、要約の先頭で伝える
- 元に戻せる：マージを取り消せば元どおりになる。
- 未解決が無い：工場の点検に、未回答の質問、意見の割れた指摘、確かめていない受け入れ条件が残っていない。

## マージの前

main に変更を合わせた状態で、そのルートで次の1行を流し、通ったときだけマージする。
2つの変更がそれぞれ CI を通っていても、合わせると壊れることがあるため。

`/opt/shipry-archon-ops/scripts/factory-land-check.ts -- bash -c 'bun install --frozen-lockfile && bun run verify'`

`/opt/shipry-archon-ops/scripts/factory-land-check.ts` は工場の VM に固定で置かれた検査の起動口で、合わせた木の外にあるが、この1行は書いたとおりそのまま使う（起動口を外したり、中のコマンドだけを抜き出したりしない）。起動口は工場の共有ホームを汚さないよう、使い捨てのホームでコマンドを動かす（運用リポ lightsound/shipry-archon-ops の `docs/factory-land-check.md`）。

## ホストの決まり（追いついていること）

このリポの main のルールは、PR が main に追いついていること（GitHub の「マージ前にブランチを最新にする」、strict）を求める。
マージを決める前に PR が main から何コミット遅れているかを読み（`archon forge pr.merge-state`）、1コミットでも遅れていれば、
衝突が無く CI が緑でもマージを試みず、`behind` で終える（land の指示にある「ホストが最新であることを求めていて、遅れている」にあたる）。
遅れたまま `merge` を選ぶと、GitHub がマージを断る（HTTP 405）。

## マージの仕方

squash でマージする。

## マージの後

main への push で、成功すべきチェックは `gates`・`e2e-gate`・`preflight`・`deploy`・`fallow` の5つ。前の4つは Deploy ワークフローの job で、検査をもう一度流したうえで SpacetimeDB のモジュールと Web を本番へ出す。`fallow` は Fallow ワークフローの job。
マージはそのまま本番への反映になる。取り消しは前のモジュールと Web を出し直すことで、データは戻らない（AGENTS.md のとおり、URL を共有するまでは後方互換も保存データも気にしない方針なので、テーブル定義の変更は保護していない）。
マージの前のチェックは `bun run verify` だけで、e2e と SpacetimeDB の接続テスト（connection）は流していない（ブラウザとローカルの SpacetimeDB が要るため）。どちらも CI の必須チェックで、Deploy ワークフローもデプロイ前に e2e を流す。
main のチェックが揺らぎで赤くなっても、工場は修理の変更しかマージしなくなる。揺らぎと分かったら報告し、チェックを流し直すかは運用者が決める。
失敗が変更のせいなら、その変更を直す作業を新しく起こす（取り消しは運用者が言ったときだけ）。
