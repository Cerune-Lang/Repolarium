# Repolarium

[English](README.en.md) · [実行例](src/main.ceru) · [Issue #456](https://github.com/Cerune-Lang/Cerune/issues/456)

複数の Git リポジトリの変更、差分、履歴、ブランチを見渡せる Cerune 製のアプリです。プロジェクトの言語を問わず使えます。

[画面を開く](docs/board.md) · [画面のソース](src/board.ceru) · [Git の読取り処理](src/git.ceru) · [HEAD と CI の合格コミットを照合する](docs/ci.md)

一覧の「手元のみ」「追跡先のみ」はコミット数、右端は変更ファイル数です。OrbitKit は変更ファイルが 0 件でも、手元にだけあるコミットが 1 件あります。

![テスト用の Asteria を選択した画面。変更5件のうち scene.ceru にはステージ済みと作業中の編集が両方あります](docs/images/workspace.png)

[libgit2 を使う方法](docs/libgit2.md)では、同じ作業ディレクトリを C 関数から読み、Git CLI の結果と照合できます。

## Git CLI で試す

[Cerune v0.12.0](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.12.0) のキットを使います。[HTTPS を使う CI 照会](docs/ci.md)では、同じ版を `tls` 付きでビルドします。[Git の出力から必要な部分だけを読む](docs/bytes.md)ために `std:string::try_from_utf8_slice` を使います。画面と CLI は同じ登録先を使い、画面では読取り中の切替えや中断ができます。

[v0.9.x 向けの版](https://github.com/Cerune-Lang/Repolarium/tree/19c4891)もあります。Cerune v0.7.0 向けには[移行時の版](https://github.com/Cerune-Lang/Repolarium/tree/b1a8396)があります。

1. [設定例](git.windows.example.json) をリポジトリの外にコピーします。`executable` は Git の絶対パス、`directory` は信頼できる作業ディレクトリの絶対パスに変更します。Windows では `SystemRoot` も環境に合わせます。
2. Linux では `platform` を `linux`、`environment` を `[]` に変更し、`linux_supervisor` に[監督プログラム](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/docs/design/subprocess-cli.ja.md)の絶対パスを指定します。
3. Repolarium のルートから実行します。設定の場所は実際に保存したパスに変更してください。

```sh
cerune run src/main.ceru --process-config ../git.json -- repo
```

```text
{repository: "repo", branch: "main", changes: 2}
```

`targets` に別の登録先を追加すると `-- repo tools` のように順番に調べられます。引数を省略すると `repo` を使います。設定がない場合は `Unconfigured`、未登録なら `Unregistered`、Git が失敗した場合は終了状態を表示し、次の名前に進みます。

## 数え方

`git --no-optional-locks -c core.fsmonitor=false status --porcelain=v2 --branch -z --no-renames --untracked-files=normal --ignore-submodules=all` を起動します。シェルを介さず、作業ディレクトリと実行ファイルは登録先から取得します。Git はローカルの設定やフィルターを使うことがあるため、管理しているリポジトリで試してください。

- CLI は NUL で区切ったファイルの変更記録を数えるため、空白や改行を含むファイル名も扱えます。ブランチ名（`branch.head`）と追跡先（`branch.upstream`）は UTF-8 で読み、`branch.ab` で双方のコミット数を確認します。
- 通常の変更、競合、未追跡の各レコードを 1 件と数えます。未追跡ディレクトリはまとめて 1 件、名前変更は削除と追加です。サブモジュールの変更は集計対象外です。
- 1 回の上限は標準出力 64 KiB、標準エラー 4 KiB、10 秒です。上限超過時は失敗理由を表示し、途中までの出力から件数を推測しません。

[回帰テスト](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/tests/process_cli/repolarium.rs)では一時リポジトリで Git の結果と各経路の集計を比べ、HEAD、インデックス、作業ファイルの内容を確認します。

## 開発

[バイト列検索と測定結果](docs/bytes.md) · [テスト](tests/check.cjs) · [移行元の実行例](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/examples/repolarium)

[CI で使う Cerune](.github/workflows/ci.yml) を用意し、リポジトリのルートで[プロジェクトのテスト](Cerune.test.toml)を実行します。Cerune で書いた入力を使い、コミット ID、バイト列検索、ブランチ名、パスが欠けたレコードを HIR・MIR・SSA・VM で確認できます。

```sh
cerune project test --manifest Cerune.toml --tests Cerune.test.toml --allow-read .
```

一時リポジトリとローカル HTTPS サーバーを使う試験も実行するときは、Node.js 20 以降、Git、OpenSSL、[TLS 対応の Cerune](docs/ci.md) を PATH に登録して `node tests/check.cjs` を実行します。コンパイラを指定する場合は `CERUNE` に実行ファイルのパスを、Linux では `CERUNE_TEST_PROCESS_SUPERVISOR` に監督プログラムのパスを設定します。

### 今後の予定

1. リポジトリやブランチの作成、ステージ、コミットの操作を加えます。リポジトリ間の依存関係とビルド・テスト・配布状況を一覧にします。
2. リモート作成、PR・MR、Issue、CI は GitHub・GitLab・Forgejo ごとの API で扱います。画面と CLI で同じ操作を使えるようにします。

ライセンスは MIT または Apache-2.0 を選べます。
