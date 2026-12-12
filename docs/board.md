# 複数の作業ツリーを確認する

[English](board.en.md) · [登録先の設定](../README.md) · [画面](../src/board.ceru) · [配色と配置](../ui/board.css)

## 最初の起動

Git、Rust、Node.js 22 以降、Google Chrome を用意します。[CI が使う版](../.github/workflows/ci.yml)の [Cerune](https://github.com/Cerune-Lang/Cerune) を Repolarium の隣に置きます。配置を変える場合は以下のパスを読み替え、テスト用に `CERUNE_ROOT` を Cerune のルートに設定します。

Repolarium のルートでコンパイラと表示用ホストを準備します。

```sh
cargo build --manifest-path ../Cerune/Cargo.toml --locked --bin cerune
npm ci --prefix ../Cerune/tools/gui --ignore-scripts
```

Windows (PowerShell)

```powershell
$env:CERUNE = (Resolve-Path ../Cerune/target/debug/cerune.exe).Path
```

Linux

```sh
cargo build --manifest-path ../Cerune/Cargo.toml --locked --example subprocess_linux_supervisor
export CERUNE="$PWD/../Cerune/target/debug/cerune"
export CERUNE_TEST_PROCESS_SUPERVISOR="$PWD/../Cerune/target/debug/examples/subprocess_linux_supervisor"
```

[設定例](../git.windows.example.json)を基に、信頼できる作業ツリーと Git を `../git.json` に登録します。Linux では上の監督プログラムの絶対パスを `linux_supervisor` に記入します。最後の `repo tools` を登録名の並びに置き換えて実行してください。登録名は最大64件です。省略時は `repo` を読みます。

```sh
node ../Cerune/tools/gui/host.mjs --style ui/board.css -- run src/board.ceru --process-config ../git.json -- repo tools
```

## 変更を確認する

| 操作 | 画面の変化 |
| --- | --- |
| リポジトリ名を選ぶ | 最後に取得したブランチと変更を表示。★ で一覧の先頭に固定 |
| ステージ済みなどの件数を選ぶ | 該当する行を表示。「変更ファイル」で全種類に戻る |
| パスの一部を入力して Enter | 大文字と小文字を区別して検索。空のまま Enter で解除 |
| ファイルの行を選ぶ | 確認印を切り替える。「未確認のみ」で残りを表示 |
| 再読込み | 選択中の Git の状態を再取得し、そのリポジトリの確認印を消す |
| 表示設定 | 行の高さや配色を切り替える。設定、ピン、確認印はウィンドウを閉じるまで有効 |

Tab で移動し、Enter で選択できます。確認印は Repolarium のメモリに置きます。Git に対する操作は状態の読取りです。

![Lumina を先頭に固定し、表示設定で行を詰めて夜の配色にした画面](images/settings.png)

`scene.ceru` をステージした後にもう一度編集すると、「ステージ済み」と「作業ツリー」の両方に現れ、「変更ファイル」では1件です。競合したパスは「競合」に数えます。件数は取得分の合計で、一覧と検索の対象は先頭128件です。UTF-8 として読めないパスは `(non-UTF-8 path)` と表示します。Git の出力が上限を超えると取得失敗を表示します。

[幅390pxで長いファイル名を表示した例](images/narrow.png)

## 操作を追う

起動コマンドの最初の `--` の前に `--observe` を加えると、画面番号・操作の種類・対象 ID が標準エラーに出ます。[操作テスト](../tests/board.mjs)では、一時リポジトリで同じ操作を HIR・MIR・SSA・VM に渡し、描画命令を照合します。次にオフラインの Chrome で画面を操作し、最後に作業ファイルと Git の管理ファイルを比較します。

`node --test tests/board.mjs` を実行します。環境変数 `BOARD_PREVIEW` を `1` にすると、テスト用の画面と操作記録を `target/gallery/index.html` から確認できます。
