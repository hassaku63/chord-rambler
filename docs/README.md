# 文書の索引

`docs/` の文書はすべてここに載せる（`make docs-check` が漏れを落とす）。書き方の規則は [dev/docs-hygiene.md](dev/docs-hygiene.md)。

## プロダクト

- [product/concept.md](product/concept.md) — コンセプト、体験の基本原則、扱う情報、未決定事項
- [product/screen-promise.md](product/screen-promise.md) — 目標の画面の約束（満たす体験 E1〜E5、区画ごとの主目的・主操作・出すもの）
- [glossary.md](glossary.md) — 画面と文書で使う語の定義

## 設計

- [architecture/engine.md](architecture/engine.md) — エンジンの構成（土台のデータ、まとまりと責務）
- [architecture/domain-model.md](architecture/domain-model.md) — エンジンが扱う値の型と規約（音名、音程、音高の集合、移調、和音と見方、音階、音名・和音名・ローマ数字の表記と主音から見た位置、和音 1 つと調、和音の並びの関係の計算）
- [architecture/theory-conventions.md](architecture/theory-conventions.md) — 読みと表記が従う流儀と、その出どころ
- [architecture/screen.md](architecture/screen.md) — 画面の構成（配置、札の語の表、進行の保存）
- [architecture/explanations.md](architecture/explanations.md) — 説明の文の規則（許す単純化、許さない誤り、止め方）
- [api/openapi.yaml](api/openapi.yaml) — API の契約（OpenAPI）。サーバーのルートと、画面の型の正
- [architecture/adr/README.md](architecture/adr/README.md) — 設計判断の記録（ADR）の索引

## 開発

- [dev/workflow.md](dev/workflow.md) — Issue のラベル、ready の Issue の書き方、次の Issue の選び方、マージの条件
- [dev/docs-hygiene.md](dev/docs-hygiene.md) — 文書の鮮度を保つ規則と自己点検
- [dev/harness.md](dev/harness.md) — `make check` と CI が行う検査の一覧
- [dev/knowledge-review.md](dev/knowledge-review.md) — 手元の知識が古くなったことに気づき、確かめ直す手順（月次の報告、四半期の総点検）
