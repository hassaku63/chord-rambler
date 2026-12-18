# デプロイ

ECS（Fargate）へ、web と api の 2 つのイメージをデプロイする手順。構成は `deploy/terraform/` にあり、手順の本体は `scripts/deploy.sh` にある。決めた経緯は #282。

## 構成

ap-northeast-1 の既定の VPC に、タスクを 1 つ置く。タスクの中で web（nginx）が画面を返し、`/api` を同じタスクの api に渡す。公開するのは ALB の HTTP の 80 番だけで、どこからでも入れる。認証はなく、サーバーは何も保存しない。

リソースはすべて `chord-rambler-trial` という名前で、`Project=chord-rambler-trial` のタグが付く。費用は、ALB と Fargate を合わせて月 30 ドルほどかかる。

## 前提

- AWS CLI、Docker、Terraform（版は `.tool-versions`）、jq がある。
- AWS のプロファイルにログインしている。プロファイルは `AWS_PROFILE` で選び、既定は `isucon2026`。

## 手順

state を置く S3 のバケットを、アカウントごとに 1 回だけ作る。

```bash
make deploy-bootstrap
```

コミットした HEAD をデプロイする。作業ツリーに変更があると止まる。イメージのタグは HEAD の短い SHA になる。

```bash
make deploy
```

最後に画面の URL が出る。動いているかは、その URL と SHA を渡して `scripts/smoke.sh` で確かめる。

```bash
bash scripts/smoke.sh http://<ALB の DNS 名> "$(git rev-parse --short HEAD)"
```

何が変わるかを先に見るときは `make deploy-plan`、すべて消すときは `make deploy-destroy` を使う。`make deploy-destroy` は state のバケットを消さない。

## state とアカウント ID

state は S3 に置き、ロックも S3 で取る（`use_lockfile`）。バケット名はアカウント ID を含むので、リポジトリには書かない。`scripts/deploy.sh` が `aws sts get-caller-identity` から名前を作り、`terraform init` に渡す。

## 知っておくこと

- 認証も流量の制限もない。重いリクエスト（256 スロットの `slot-candidates` は 1 回で 130 MB ほど割り当てる）を集中して送られると、タスクがメモリ不足で落ちて再起動する。その間は画面が使えない。
- ECS をはじめて使うアカウントでは、ECS が自分のロール（`AWSServiceRoleForECS`）を作ってすぐに、サービスの作成が `Unable to assume the service linked role` で失敗することがある。もう一度 `make deploy` を実行すれば通る。
