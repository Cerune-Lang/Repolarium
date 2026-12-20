# 手元の HEAD は CI を通ったコミットか

[English](ci.en.md) · [Cerune のコード](../src/ci.ceru) · [照合の試験](../tests/revision.ceru)

ブランチが進むと、最後に成功したテストと手元のコードが違うことがあります。Repolarium は、起動時に読んだ HEAD と、CI がテスト後に公開したコミット ID を比較します。

~~~text
repo     → git rev-parse --verify HEAD^{commit} → 1 行 ┐
                                                       ├→ 一致 / 未確認
passing  → HTTPS GET → 200 かつ受信完了         → 1 行 ┘
~~~

手元の編集や未追跡ファイルは比較の対象外です。表示は起動時点のコミットに関するもので、今の作業ツリーの品質や配布物の署名を保証するものではありません。

## 1. CI 側で用意するもの

検証したコミットをチェックアウトしたジョブで全試験が通った後、次の出力を信頼する HTTPS サーバーに置きます。運用する人がリポジトリとブランチごとに公開先を選びます。

~~~sh
git rev-parse --verify 'HEAD^{commit}' > passing.txt
~~~

本文は小文字の 16 進数 40 桁または 64 桁と LF 1 個です。サーバーは HTTP/1.1 で長さを明示するか、チャンク転送で返します。合格した結果だけを公開し、キャッシュと更新順に注意してください。PR のマージ結果を試験した場合は、そのマージコミットが比較対象になります。

## 2. 接続先を指定する

[Git の設定](../README.md#git-cli-で試す)の `repo` に、比較したいローカルリポジトリを指定します。[HTTPS の設定例](../ci.example.json)をプロジェクトの外にコピーします。例の IP とホスト名は説明用です。実際の IP、証明書の名前、ファイルのパスを指定してください。接続設定は実行者が保管します。

[CI と同じ Cerune v0.12.0 のソース](../.github/workflows/ci.yml) を `cargo build --locked --features tls --bin cerune` でビルドして使います。Linux ではキットの `process-runtime/bin/cerune-process-supervisor` を Git 用に指定します。

~~~sh
cerune project plan ci --manifest CI.toml
~~~

[許可ファイル](../Cerune.permissions.toml)と計画に `process-target repo` と `tcp-target passing` があることを確認し、計画の `permissions-sha256` の値を下の `<SHA256>` に入れます。

~~~sh
cerune project run ci --manifest CI.toml --allow-read . --permissions-sha256 <SHA256> --process-config ../git.json --tcp-config ../ci.json
~~~

## 3. 結果を読む

| 表示 | 意味 |
| --- | --- |
| `HEAD matches the passing commit` | HTTP 200 の本文を最後まで読み、改行を含む全バイトが一致しました。 |
| `HEAD unconfirmed` | コミットが異なるか、本文の形式が違います。CI の失敗とは判定できません。 |
| `CI HTTP status` | 200 以外の応答です。次の行にコードが出ます。 |
| `CI unavailable` | 証明書の検証、時間切れ、65 バイトの上限などで取得に失敗しました。 |
| `Git unavailable` / `No valid HEAD` | HEAD を読み取れなかったため、HTTPS の要求は 0 回です。 |

`--trace events.jsonl --trace-tcp` を加えると、呼出し位置、受信量、状態を確認できます。プログラムが明かすのは照合結果です。同じ長さの本文は末尾まで比較するため、分岐の記録から最初に違った桁を読み取れません。記録には通信量や処理順が残るため、取扱いに注意してください。

[回帰試験](../tests/check.cjs)では、テスト用の応答を先頭の1桁だけ変えた場合、最後の1桁だけ変えた場合、全体を別の文字列にした場合で比較します。長さと判定が同じとき、完了した記録がバイト単位で一致することを確認します。実行時間は比較の対象外です。
