# デプロイ

ECS（Fargate）へ、web と api の 2 つのイメージをデプロイする手順。手元から実行する方法と、GitHub Actions から実行する方法がある。構成は `deploy/terraform/` にあり、手順の本体は `scripts/deploy.sh` にある。決めた経緯は #282、サインインを足した経緯は #305。

## 構成

ap-northeast-1 の既定の VPC に、タスクを 1 つ置く。タスクの中で web（nginx）が画面を返し、`/api` を同じタスクの api に渡す。サーバーは何も保存しない。

画面のアドレスは、所有者の Route 53 のホストゾーンの頂点（ゾーンの名前そのもの）になる。証明書は ACM で作り、DNS で検証する。

- ALB の HTTPS の 443 番が、Cognito でサインインさせてからタスクに渡す。HTTP の 80 番は HTTPS へリダイレクトするだけになる。
- Cognito は Google を IdP にする。ユーザープールに、自分で登録する道はない。
- 通すのは所有者の Google アカウントだけ。はじめてのサインインで、Cognito の pre sign-up の Lambda（`deploy/cognito/pre_sign_up.py`）が Google のアドレスを許可するアドレスと照合する。大文字と小文字は区別しない。
- `/api/v1/health` だけは、サインインなしで通る。デプロイのあとに、外から版を確かめるため。

ゾーンの ID、許可するアドレス、Google の OAuth クライアントの ID とシークレットは、リポジトリに書かない。所有者が Parameter Store に手で入れ、Terraform がそこから読む。`terraform plan` では、許可するアドレスと、OAuth クライアントの ID とシークレットは `(sensitive value)` と表示される。

リソースはすべて `chord-rambler-trial` という名前で、`Project=chord-rambler-trial` のタグが付く。費用は、ALB と Fargate を合わせて月 30 ドルほどかかる。

Terraform の設定は 2 つに分かれている。

| 場所 | 何をつくるか | 誰が実行するか |
| --- | --- | --- |
| `deploy/bootstrap/` | state の S3 バケット、GitHub の OIDC プロバイダ、IAM ロール 2 つ | 人が、アカウントごとに 1 回（`scripts/bootstrap.sh`） |
| `deploy/terraform/` | ECR、ALB、ECS、Cognito など、アプリが動くもの | 人、または GitHub Actions（`scripts/deploy.sh`） |

## 前提

- AWS CLI、Docker、Terraform（版は `.tool-versions`）、jq、`gh` がある。
- AWS にサインインしている。使うアカウントは、AWS CLI がサインインしているもの。`AWS_PROFILE` で選ぶか、環境変数に認証情報を置く。スクリプトに既定のプロファイルはない。
- Route 53 に、画面のアドレスにするホストゾーンがある。
- 下の「はじめに 1 回だけすること」を済ませている。

## はじめに 1 回だけすること

### Google の OAuth クライアントを作る

Google Cloud Console で、次を設定する。

1. OAuth 同意画面を「外部」で作る。公開ステータスは「テスト中」のままでよい。ログインだけの範囲（openid と email）はテストユーザー以外も通るので、同意画面ではアカウントを絞れない。絞るのは pre sign-up の Lambda。
2. 「認証情報」で、種類を「ウェブ アプリケーション」にして OAuth クライアント ID を作る。
3. 「承認済みのリダイレクト URI」に、次の URI を入れる。`<プレフィックス>` は、ゾーンの名前のドットをハイフンに置き換えたもの（`app.example.com` なら `app-example-com`）。デプロイのあとは、`terraform -chdir=deploy/terraform output -raw google_redirect_uri` でも同じ URI を確かめられる。

   ```text
   https://<プレフィックス>.auth.ap-northeast-1.amazoncognito.com/oauth2/idpresponse
   ```

4. 出てきたクライアント ID とクライアント シークレットを、次の手順で Parameter Store に入れる。

### Parameter Store に値を入れる

4 つの値を、`/chord-rambler-trial/` の下に入れる。

| 名前 | 種類 | 値 |
| --- | --- | --- |
| `/chord-rambler-trial/hosted-zone-id` | String | ホストゾーンの ID |
| `/chord-rambler-trial/owner-email` | String | 通す Google アカウントのアドレス |
| `/chord-rambler-trial/google-client-id` | String | OAuth クライアント ID |
| `/chord-rambler-trial/google-client-secret` | SecureString | OAuth クライアント シークレット |

`<...>` を自分の値に置き換えて実行する。シークレットはシェルの履歴に残らないように、`read -rs` で読んでから渡す。

```bash
export AWS_PROFILE=<プロファイル> AWS_REGION=ap-northeast-1
aws ssm put-parameter --name /chord-rambler-trial/hosted-zone-id --type String --value '<ホストゾーンの ID>'
aws ssm put-parameter --name /chord-rambler-trial/owner-email --type String --value '<Google のアドレス>'
aws ssm put-parameter --name /chord-rambler-trial/google-client-id --type String --value '<クライアント ID>'
read -rs secret
aws ssm put-parameter --name /chord-rambler-trial/google-client-secret --type SecureString --value "$secret"
unset secret
```

値を書き換えるときは `--overwrite` を付ける。書き換えた値は、次の `make deploy` で反映される。

## 手順

state を置く S3 のバケットと、GitHub Actions が使うロールを、アカウントごとに 1 回だけ、Terraform（`deploy/bootstrap/`）でつくる。上の「Parameter Store に値を入れる」を済ませてから実行する。ロールの権限に、ホストゾーンの ID（Parameter Store の値）を使うため。まず `make deploy-bootstrap-plan` で内容を見て、`make deploy-bootstrap` でつくる。つくる前に Terraform が確認を求める。

```bash
make deploy-bootstrap-plan
make deploy-bootstrap
```

バケットの名前は `chord-rambler-tfstate-<アカウント ID>-<リージョン>`。バージョニングと暗号化を有効にし、公開を止め、TLS 以外の接続を拒む。`deploy/bootstrap/` 自身の state も、同じバケットの `bootstrap/terraform.tfstate` に置く。初回だけ手元の state で適用し、バケットができたら中へ移す。旧手順（AWS CLI）でつくったバケットがあれば、つくり直さず取り込む。

バケットのほかに、次をつくる。

- GitHub の OIDC プロバイダ。アカウントにすでにある場合は、`TF_VAR_existing_oidc_provider_arn` にその ARN を渡すと、つくらずに使う。
- plan 用のロール `chord-rambler-trial-gha-plan`（読み取りだけ）と、デプロイ用のロール `chord-rambler-trial-gha-deploy`。長期のアクセスキーはない。GitHub が出すトークンを、AWS が 1 時間のロールの認証情報に替える。

ロールを引き受けられるのは、このリポジトリ（名前と、変わらない ID の両方）の `main` ブランチで、デプロイ用のワークフロー（`deploy.yml`）が動くときだけ。デプロイ用のロールは、そのうえ GitHub の Environment `production` を通ったジョブだけが引き受けられる。

デプロイ用のロールは、タスクの実行ロールと pre sign-up の Lambda のロールを、つくる・消す・信頼先を変えることができない。そのため、そのアカウントではじめての `make deploy` は、手元の管理者のセッションで行う。

最後に、GitHub に設定するコマンドが出る。設定の手順は、下の「GitHub Actions からデプロイする」にある。

コミットした HEAD をデプロイする。作業ツリーに変更があると止まる。イメージのタグは HEAD の短い SHA になる。

```bash
make deploy
```

最後に画面の URL（`https://<ゾーンの名前>/`）が出る。ブラウザで開くと、Google のサインインに進む。

外から確かめられるのは `/api/v1/health` だけになる。返る `version` が HEAD の短い SHA と同じかを見る。

```bash
curl -s https://<ゾーンの名前>/api/v1/health
```

`scripts/smoke.sh` は、画面と API にサインインなしで要求を送るので、デプロイした先には使えない。`make up` で立てた手元のスタックと CI で使う。

何が変わるかを先に見るときは `make deploy-plan`、すべて消すときは `make deploy-destroy` を使う。`make deploy-destroy` は state のバケットと Parameter Store の値を消さない。

## GitHub Actions からデプロイする

`.github/workflows/deploy.yml` が、アプリやインフラを変えるコミットが `main` に入ると動く。手動の実行（`workflow_dispatch`）も同じ道を通る。

1. **plan**: plan 用のロールで、何が変わるかを実行結果の要約に出す。何も書き換えない。
2. **deploy**: `production` の承認を待つ。承認すると `scripts/deploy.sh apply` を実行し、`/api/v1/health` が返す版が、このコミットの短い SHA になるまで待つ。

PR では動かさない。plan が Google のクライアントシークレットを読むので、PR が `deploy.yml` を書き換えて、plan 用のロールで読めてしまうため。

デプロイが重なったときは、後のものが待つ。実行中のデプロイは止めない。

### GitHub の設定（1 回）

順序を守る。承認の関門（Environment）を先につくり、あとから変数を入れる。存在しない Environment をジョブが名指すと、GitHub は承認者のない Environment を自動でつくる。そこへデプロイ用の変数が入ると、承認なしでデプロイが走る。

1. Environment `production` をつくる。承認者は所有者で、デプロイできるブランチは `main` だけにする。

   ```bash
   gh api -X PUT repos/hassaku63/chord-rambler/environments/production \
     -F "reviewers[][type]=User" -F "reviewers[][id]=$(gh api user -q .id)" \
     -F "deployment_branch_policy[protected_branches]=false" \
     -F "deployment_branch_policy[custom_branch_policies]=true"
   gh api -X POST repos/hassaku63/chord-rambler/environments/production/deployment-branch-policies \
     -f name=main -f type=branch
   ```

2. 承認者とブランチの制限が入ったことを読み戻して確かめる。`required_reviewers` と `branch_policy` の両方が出る。

   ```bash
   gh api repos/hassaku63/chord-rambler/environments/production -q '.protection_rules[].type'
   ```

3. ロールの ARN を変数に入れる。ARN にはアカウント ID が入るので、リポジトリには書かない。`make deploy-bootstrap` が最後に出したコマンドを使う。

   ```bash
   gh variable set AWS_PLAN_ROLE_ARN --body "<plan_role_arn>"
   gh variable set AWS_DEPLOY_ROLE_ARN --env production --body "<deploy_role_arn>"
   ```

4. フォークからの PR のワークフローは、外部の貢献者すべてについて承認制にする。

   ```bash
   gh api -X PUT repos/hassaku63/chord-rambler/actions/permissions/fork-pr-contributor-approval \
     -f approval_policy=all_external_contributors
   ```

デプロイは、`main` に入ったコードがそのまま動く。そのため `main` には ruleset（名前 `main`）を置いている。`main` の削除と強制 push を禁じ、PR を通さない直接の push を止め、`required (make check)` が通らない PR を入れさせない。承認者の数は 0 にしてある（所有者は自分の PR を承認できない）。バイパスできる人は置いていない。Settings の Rules で確かめられる。作り直すときは、同じ内容で作る。

## 権限と、サプライチェーン攻撃への備え

ロールを plan 用とデプロイ用の 2 つに分け、ジョブも分けた。plan のジョブは読み取りのロールだけを持ち、書き込みのロールは承認を通ったデプロイのジョブだけが持つ。この分離を前提に、サービスごとの許可は、AWS が絞れる範囲で絞り、絞れないところは緩めてある。

| 備える相手 | しくみ |
| --- | --- |
| 漏れる鍵 | 長期のアクセスキーを置かない。ジョブが GitHub から受け取るトークンを、AWS が 1 時間のロールの認証情報に替える。 |
| 別のリポジトリやワークフローからの引き受け | ロールの信頼ポリシーが、リポジトリとその持ち主の ID（名前が変わっても変わらない）、`aud`、ブランチ、ワークフローのファイルを確かめる。plan 用は `main` の `deploy.yml` だけ。デプロイ用は、そのうえ `production` の環境が要る。 |
| PR のコード | どちらのロールも引き受けられない。PR にはワークフローが動かない。 |
| 公開ログからの情報 | アカウント ID をマスクする（`mask-aws-account-id`）。実行結果の要約からは、アカウント ID を消す。 |
| 権限の取りすぎ | ワークフローの既定の権限は空で、ジョブごとに必要なものだけ書く。`GITHUB_TOKEN` は `contents: read` で、書き込みはしない。 |
| 差し替えられるアクション | サードパーティのアクションをコミット SHA で固定する。Dependabot が SHA を更新するが、公開から 7 日待つ。 |
| 差し替えられる Terraform とプロバイダ | Terraform とプロバイダの版に上限を置く。`.terraform.lock.hcl` のハッシュを `-lockfile=readonly` で確かめる。ハッシュは CI のランナーと手元の Mac の分が入っている。Dependabot には任せず、手で上げる（下の「Terraform とプロバイダを上げる」）。 |
| ワークフローへの注入 | `deploy.yml` は `run` に `${{ }}` を直接展開しない。チェックアウトは認証情報を残さない（`persist-credentials: false`）。 |
| デプロイ用ロールの暴走 | IAM は、タスクの実行ロールと pre sign-up の Lambda のロールの 2 つだけを名前で指し、つくる・消す・信頼先を変える権限はなく、付けられるポリシーはそれぞれ 1 つに限る。Cognito のユーザーを操作する権限（`AdminCreateUser` など）は持たない。state は自分のアカウントのバケットの `chord-rambler/` 以下だけで、`deploy/bootstrap/` の state とロールには触れない。 |
| ステートの破損 | バージョニングで戻せる。バケットは `prevent_destroy`。 |

残る危険は、次のとおり。

- デプロイするのは `main` のコードなので、`main` に書ける人は、ECR にイメージを積み、ECS で動かせる。`main` の保護と、`production` の承認者が、最後の関門になる。
- plan のジョブは、承認の前に、`main` に入ったコードで動く。plan 用のロールは、Parameter Store の値（Google のクライアントシークレットを含む）と state を読める。`main` に悪意のあるコードが入れば、承認を待たずに読まれる。
- デプロイ用のロールは、state を書き換えられる。人が管理者のセッションで `make deploy` や `make deploy-destroy` を実行すると、書き換えられた state の指すリソースを、管理者の権限で変更や削除してしまう。人の実行の前に、`make deploy-plan` の出力を読む。
- タスク定義の登録・登録解除・削除は、AWS がリソースの指定を受け付けないので、`*` で許している。
- フォークの PR は、実行を承認するまで動かない。ワークフローの `concurrency` のグループ名を PR が名乗ると、実行中のデプロイを止められるため。止めると apply が途中で終わり、S3 にロックが残る。
- `Dockerfile` のビルド用イメージ（`golang`、`node`）は、ダイジェストで固定していない。
- ロールの権限は、Terraform が呼ぶ API から手で書いた。Terraform の前回までの実行が CloudTrail に残した API 呼び出しは、つくる・消すを除いてすべて 2 つのロールに含まれることを確かめた。IAM のポリシーシミュレータでも、許す操作と拒む操作を実際のリソース名で試した。ただし、ロールの信頼ポリシーはシミュレータで評価できず、GitHub Actions からの実行も、まだ一度も通していない。足りないものがあれば `AccessDenied` として出る。出たら、そのアクションだけを `deploy/bootstrap/github.tf` に足す。
- IAM の対象は、ロールを名前で指す。`chord-rambler-trial-*` のような指定にすると、GitHub Actions のロール自身が含まれ、デプロイ用ロールが自分の信頼ポリシーを書き換えられる。

## Terraform とプロバイダを上げる

2026-12-05 に、HashiCorp の CI が侵害された（HCSEC-2026-64）。リリースの署名鍵などが漏れたという報告があり、署名があっても改ざんがないとは言い切れない。そのため、Terraform（`required_version` の上限）とプロバイダ（`aws` と `archive`）は、版に上限を置き、Dependabot にも任せない。上げるときは、次の順で手で行う。

1. HashiCorp のアドバイザリ（HCSEC-2026-64）で、リリースの鍵が入れ替わり、安全が確認されたことを確かめる。
2. 上げる先の版の公開日が、2026-12-05 より前か、鍵の入れ替わりのあとであることを、GitHub のリリースで確かめる。
3. `releases.hashicorp.com` の `SHA256SUMS` の `Last-Modified` が、公開日から変わっていないことを確かめる。
4. 版を 1 つだけ上げる。`.tool-versions`（Terraform）、`required_version`、プロバイダの制約を変え、`deploy/terraform` と `deploy/bootstrap` の両方で `terraform init -upgrade` を実行する。
5. 両方のディレクトリで、4 つのプラットフォームのハッシュを入れ直す。

   ```bash
   terraform -chdir=deploy/terraform providers lock \
     -platform=linux_amd64 -platform=linux_arm64 -platform=darwin_arm64 -platform=darwin_amd64
   ```

6. 新しいロックファイルの `zh:` のハッシュが、公式の `SHA256SUMS` にすべてあることを確かめ、`make check` を通す。

## 通すアカウントを変える

pre sign-up の Lambda が動くのは、そのアカウントがはじめてサインインしたときだけ。一度通ったアカウントはユーザープールに残り、そのあとは照合されない。通すアカウントを変えるときは、`/chord-rambler-trial/owner-email` を書き換えて `make deploy` を実行し、前のアカウントの利用者をユーザープールから消す。消す利用者は、次のようにユーザー名とアドレスを並べて一覧すれば見分けられる。

```bash
pool="$(aws cognito-idp list-user-pools --max-results 60 \
  --query "UserPools[?Name=='chord-rambler-trial'].Id" --output text)"
aws cognito-idp list-users --user-pool-id "$pool" \
  --query 'Users[].[Username, Attributes[?Name==`email`].Value | [0]]' --output text
aws cognito-idp admin-delete-user --user-pool-id "$pool" --username '<消すユーザー名>'
```

## state とアカウント ID

state は S3 に置き、ロックも S3 で取る（`use_lockfile`）。バケット名はアカウント ID を含むので、リポジトリには書かない。`scripts/deploy.sh` と `scripts/bootstrap.sh` が `aws sts get-caller-identity` から名前を作り、`terraform init` に渡す。

## 知っておくこと

- 流量の制限はない。重いリクエスト（256 スロットの `slot-candidates` は 1 回で 130 MB ほど割り当てる）を集中して送られると、タスクがメモリ不足で落ちて再起動する。その間は画面が使えない。ただし、重いリクエストを送れるのは、サインインした所有者だけになった。
- ECS をはじめて使うアカウントでは、ECS が自分のロール（`AWSServiceRoleForECS`）を作ってすぐに、サービスの作成が `Unable to assume the service linked role` で失敗することがある。もう一度 `make deploy` を実行すれば通る。
