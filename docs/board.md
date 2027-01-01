# 複数の作業ツリーを確認する

[English](board.en.md) · [登録先の設定](../README.md) · [画面](../src/board.ceru) · [配色と配置](../ui/board.css)

## 最初の起動

Git と Rust を用意します。ブラウザ版と通常の画面テストでは Node.js 22 以降と Chrome を使います。[CI が使う版](../.github/workflows/ci.yml)の [Cerune](https://github.com/Cerune-Lang/Cerune) を Repolarium の隣に置きます。配置を変える場合は以下のパスを読み替え、テスト用に `CERUNE_ROOT` を Cerune のルートに設定します。

Repolarium のルートでコンパイラと表示用ホストを準備します。

```sh
cargo build --manifest-path ../Cerune/Cargo.toml --locked --bin cerune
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

### ブラウザで開く

```sh
npm ci --prefix ../Cerune/tools/gui --ignore-scripts
node ../Cerune/tools/gui/host.mjs --settings ../repolarium-view.json --style ui/board.css -- run src/board.ceru --process-config ../git.json -- repo tools
```

### Windows で直接開く

Windows では Cerune の描画プログラムと [配置・配色](../ui/board.json) を使って起動できます。

```sh
cargo build --release --locked --manifest-path ../Cerune/tools/gui/native/Cargo.toml
../Cerune/tools/gui/native/target/release/cerune-gui.exe --style ui/board.json --settings ../repolarium-view.json -- run src/board.ceru --process-config ../git.json -- repo tools
```

起動時には Git の状態を1件ずつ問い合わせます。読取り中も別のリポジトリを選べます。「中断」を押すと実行中の Git に取消を要求します。「すべて再読込み」で先頭から確認できます。

```text
A の読取り開始 → B を選択 → A 完了 → A の行を更新、選択は B のまま
A の読取り開始 → 中断 → 再開 → 前の結果を回収 → 新しい A の読取り
```

画面はタイマーごとに受付番号で結果を調べます。中断後に届いた結果は表示対象から外します。個別の「再読込み」、差分や履歴を開く操作はその場で結果を待ちます。再取得したリポジトリは失敗した場合も確認印を消します。表示設定には専用のローカル JSON ファイルを指定します。今回だけの設定で使うときは `--settings` を省略します。

保存した表示設定の値が範囲外のときは、標準の行間と昼の配色で開きます。「表示設定を保存」を押すと新しい値を書き込みます。保存に失敗したときも画面には選んだ設定が残り、そのまま再試行できます。

## コミットの差を見る

![OrbitKit の main にだけ1件、team/ベータにだけ2件。変更ファイルは0件](images/upstream.png)

一覧で OrbitKit を選ぶと、手元の `main` と追跡先の `team/ベータ` を比較できます。「手元のみ 1」は手元だけにあるコミットが1件、「追跡先のみ 2」は追跡先だけにあるコミットが2件という意味です。両方が0件なら「追跡先と一致」と表示します。

[Git が返すブランチ情報](https://git-scm.com/docs/git-status#_branch_headers)の `branch.upstream` と `branch.ab` を、変更ファイルと同じ読取りで取得します。リモートの追跡先には手元に保存された参照を使います。最新の状態を調べるときは、普段の方法で fetch した後に「再読込み」を選びます。追跡先を設定していない場合は比較欄を省き、追跡先の名前だけ分かる場合は「比較できません」と表示します。

## 変更を確認する

| 操作 | 画面の変化 |
| --- | --- |
| リポジトリ名を選ぶ | 最後に取得したブランチと変更を表示。★ で一覧の先頭に固定 |
| ステージ済みなどの件数を選ぶ | 該当する行を表示。「変更ファイル」で全種類に戻る |
| パスの一部を入力して Enter | 大文字と小文字を区別して検索。空のまま Enter で解除 |
| ファイルの行を選ぶ | 確認印を切り替える。「未確認のみ」で残りを表示 |
| 再読込み | 選択中の Git の状態を再取得し、そのリポジトリの確認印を消す |
| 表示設定 | 行間と配色を「表示設定を保存」で記録。ピンと確認印はウィンドウを閉じるまで有効 |
| 差分 | 追跡中のファイルを選ぶ。「作業中の差分」はステージ後の編集、「ステージ差分」は次のコミットに入る変更。「全ファイル」で対象を戻す |
| 差分を検索 | 文字列を入力して Enter。前の一致・次の一致で該当行を含むページへ移動。空欄で Enter を押すと解除 |
| 履歴 | 直近30件のコミットを表示。行を選ぶと該当コミットの差分を開く |
| ブランチ | ローカルの各ブランチ、最終コミットの日付、取得済みの追跡先との進み具合を表示。現在のブランチには星印が付く |

40行を超える差分には全体を示す図が付きます。左から右へ行が進み、上の棒が追加、下の棒が削除、下端の帯が表示中の範囲です。図を押すとその位置を含む40行に移り、左右キーで前後を読めます。

![ステージ後に scene.ceru で moon を引数に加えた例](images/working.png)

[「月🌙」を検索した例](images/search.png)では、図の上端に黄色い印が2本あります。1行の中に何度出てきても1件と数えます。作業中・ステージ・コミットの差分で、Git から取得済みの先頭512行を対象に、大文字と小文字を区別して検索します。再読込みで検索欄と印が消えます。

[差分の図から41行目へ移動した例](images/map.png) · [Windows で夜の配色を保存した例](images/night.png)

差分やコミットの件名には機密情報が含まれることがあります。画面を共有するときは表示内容を確認してください。操作に応じてローカルの Git を呼び、差分では外部ツールとテキスト変換を無効にします。ファイル名は文字どおりに渡し、`git show` には検査した完全なコミット ID を渡します。信頼できるリポジトリと設定で使用してください。標準出力は1回64 KiBまで、表示は UTF-8 の先頭512行を40行ずつに区切ります。未追跡のファイルは一覧に名前を表示します。

Tab で移動し、Enter で選択できます。確認印は Repolarium のメモリに置きます。Git に対する操作は状態の読取りです。

![Lumina を先頭に固定し、表示設定で行を詰めて夜の配色にした画面](images/settings.png)

`scene.ceru` をステージした後にもう一度編集すると、「ステージ済み」と「作業ツリー」の両方に現れ、「変更ファイル」では1件です。競合したパスは「競合」に数えます。件数は取得分の合計で、一覧と検索の対象は先頭128件です。Git の出力が上限を超えると取得失敗を表示します。

Git から受け取った名前を UTF-8 で読めないときは、一覧に `(non-UTF-8 path)` と「UTF-8 以外」の印が出ます。この行にも確認印を付けられます。パス検索とファイルごとの「差分」には、UTF-8 で読めた名前を使います。実際に `(non-UTF-8 path)` という名前のファイルはその名前で検索でき、Git が追跡していれば差分も開けます。

[幅390pxで長いファイル名を表示した例](images/narrow.png)

## 差分の行を探す

「差分を検索」に `港` と入力して Enter を押すと、`+ 港と港` は 1 行として数えます。「前の一致」を先頭で押すと最後の行に移り、「次の一致」で先頭に戻ります。検索語を消して Enter を押すと選択が解除されます。

[行の検索](../src/review.ceru)では `std:string::edit` の `contains` で文字列を照合し、`std:collections::select` の `positions_if` で該当する行の添字を集めます。本文は元の配列から読みます。文字の大小やアクセントの表記も入力どおりに扱うため、1 文字の `é` で検索すると、`e` に結合文字を続けた行は対象外です。

[架空の差分を使った試験](../tests/review_search.ceru)は、5 行の範囲から `[0, 1, 3, 4]` を選び、別の検索の後も元の結果を読み直せることを確かめます。配列の使用量は 128 バイトで最後まで実行でき、127 バイトでは最初の表示の後に `report` の組を作る位置で止まります。[4 経路の期待値](../Cerune.test.toml)を `cerune project test --manifest Cerune.toml --tests Cerune.test.toml --allow-read .` で確認できます。

## 検索結果が 0 件のとき

変更が 129 件以上あるときは、パスや変更の種類で絞り込む前の先頭 128 件を調べます。たとえば 129 件目だけが検索したパスに一致する場合は「先頭128件で条件に合う変更は0件です。」と表示します。

差分では Git が出力するファイル名や行番号も 1 行ずつ数えます。513 行目以降にだけ検索語がある場合は「先頭512行の検索結果は0件です。」と表示します。調べたいファイルが一覧にある場合は、その行の「差分」を開くと、そのファイルの差分の先頭から検索できます。

## 操作を追う

起動コマンドの最初の `--` の前に `--observe` を加えると、画面番号・操作の種類・対象 ID が標準エラーに出ます。[操作テスト](../tests/board.mjs)では、一時リポジトリで同じ操作を HIR・MIR・SSA・VM に渡し、描画命令を照合します。次にオフラインの Chrome で画面を操作し、最後に作業ファイルと Git の管理ファイルを比較します。

`node --test tests/board.mjs` を実行します。環境変数 `BOARD_PREVIEW` を `1` にすると、テスト用の画面と操作記録を `target/gallery/index.html` から確認できます。

Windows では環境変数 `CERUNE_GUI` に `cerune-gui.exe` の絶対パスを指定すると、ウィンドウを開かずに一覧・差分・履歴・ブランチ・検索を操作します。プレビューを有効にすると、描画用メモリから `07-native.png`、`08-list.png`、`09-night.png` を保存します。

### 保存した IR と VM で同じ操作を試す

[Cerune v0.13.0](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.13.0) のキットで実行と保存の両方を試せます。`CERUNE` にキット内の `cerune` のパスを指定します。Linux では上の手順で `CERUNE_TEST_PROCESS_SUPERVISOR` も設定します。

環境変数 `BOARD_SAVED` を `1` にして、Node.js 22 以降で `node --test tests/board.mjs` を実行します。画面の確認には描画命令を直接使います。

テストは [board](../Cerune.toml) の IR と VM を一時フォルダーに保存し、そこで `run-image` を実行します。Git の呼び出し先はテスト用の Asteria と Celesta だけです。Asteria の読取り中に Celesta を選び、「中断」→「すべて再読込み」の後に Celesta の `server.py` が表示されることを確認します。待ち時間によってタイマーの作動回数が変わるため、操作直後と読取り完了時の描画命令をソースから実行した4通りと照合します。
