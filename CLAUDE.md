# CLAUDE.md

@AGENTS.md

## Claude Code 固有の補足

- 許可済みコマンドは `.claude/settings.json` に定義する。個人的な追加は `.claude/settings.local.json`（gitignore 済み）に書く。
- 共有のプラグインは `.claude/settings.json` の `enabledPlugins` にある。クローンごとに、それぞれを `claude plugin install <name>@<marketplace> --scope project` で一度入れる。プラグインの指針がこのリポジトリの規則とぶつかったら、規則を優先する。
- `make check` が通るまで「完了」と報告しない。失敗したら出力をそのまま示す。
