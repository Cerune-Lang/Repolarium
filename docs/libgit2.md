# libgit2 で作業ディレクトリを読む

[English](libgit2.en.md) · [Git CLI の使い方](../README.md)

実行者は信頼できる作業ディレクトリを名前で登録します。Cerune からその名前を選ぶと、[C 関数](../native/status.c) が libgit2 で状態を読み、[Cerune 側](../src/libgit2.ceru)が結果を表示します。

```text
登録名 repo → 登録済みの作業ディレクトリ → libgit2
  Cerune   ← 変更件数（先頭8バイト、リトルエンディアン）＋ブランチ名（UTF-8）
```

## 試す

1. [CI のビルド手順](../.github/workflows/ci.yml)で libgit2 とアダプタを作ります。検証版は libgit2 v1.9.1 です。
2. [設定例](../libgit2.windows.example.json)をリポジトリの外へコピーします。`library` にアダプタの絶対パス、`context` に作業ディレクトリの絶対パスを指定します。Linux では `status.so` を使います。
3. [Cerune v0.12.0](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.12.0)で実行します。先頭 8 バイトは件数として読み、残りをブランチ名に変換します。

```sh
cerune run src/libgit2.ceru --ffi-config ../libgit2.json -- repo
```

複数の登録名を渡すと順番に調べます。管理外のディレクトリでは `CallFailed{}` とコード 1 を表示して次に進みます。2 は HEAD、3 は状態取得、4 は出力上限、5 は要求の形式、6 は初期化の失敗です。

## 何を確認できるか

- `--trace` の `ffi-bytes` で登録番号、呼出し位置、処理結果と出力長を確認できます。出力先は Cerune が用意し、上限は 64 KiB です。C 側は呼出し中に参照、一覧、リポジトリを解放します。これらの内部処理は C のコードで確認できます。
- [比較テスト](../tests/check.cjs)では、`REPOLARIUM_ADAPTER` にアダプタの絶対パスを指定します。各実行器で Git CLI と libgit2 の結果を照合し、テスト用ディレクトリ内のファイル名と全ファイルの内容を実行前後で比較します。
- Git の操作はローカルの状態取得に限ります。認証やホスティングサービスの API は不要です。アダプタとライブラリは実行者の権限で動きます。
