# AGENTS.md

chord-rambler で作業する人と AI エージェントが守る規則。破ると取り返しのつかないものだけを書く。

- **音楽理論を推測で埋めない。** 流儀は `docs/architecture/theory-conventions.md`、説明の文の線引きは `docs/architecture/explanations.md` に従う。そこに答えがなければ、一次情報に当たるか、止まって所有者に聞く。
- **作業は `ready` の Issue 1 つから始める。** Issue にないことはしない。途中で判断が要ったら、判断を埋めずに止まり、Issue のコメントに書く。
- **テストや lint を消す・スキップする・無効にすることで `make check` を通さない。** 原因を直す。
- **`make check` が通るまで完了と言わない。** 通らなければ、出力をそのまま示す。
- **API の契約 `docs/api/openapi.yaml` を、所有者の判断なしに変えない。**
- **秘密情報を読まない・書かない・コミットしない。** `.env` も鍵も同じ。
- **マージしてよいのは、`docs/dev/workflow.md` の「マージ」の条件を満たす PR だけ。**
