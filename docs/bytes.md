# バイト列を検索する

[English](bytes.en.md)

[std:bytes](https://github.com/Cerune-Lang/Cerune/blob/977495f6038e0f2263c1fc98d01f802e33509c6b/src/standard/bytes.ceru) に `borrow result.stdout` で出力を直接渡します。Git のレコードは NUL で区切られます。たとえば `FF 00 0D 0A` から `00` を探すと位置は 1 です。`00 0D 0A` の範囲だけを渡すと 0 です。

| 関数 | 結果 |
| --- | --- |
| `find(borrow bytes, borrow needle)` | 最初に一致した相対位置を `Some` で返します。空の検索語は空配列でも位置 0、一致しなければ `None` です。 |
| `starts_with(borrow bytes, borrow prefix)` | 先頭が一致したら `true` です。空の接頭辞は常に一致します。 |

[検索例](../tests/search.ceru) は先頭の 11 行で `find`（表示上の `-1` は `None`）、続く 8 行で `starts_with` を確認します。NUL の連続、末尾ぴったりの一致、範囲の外にだけ一致する例、短すぎる入力を含みます。

```sh
cerune run tests/search.ceru --array-heap-limit 0
cerune emit-ir tests/search.ceru
```

## ブランチ名を読む

[Git の読取り処理](../src/git.ceru)は `# branch.head ` の直後を `first`、区切りの NUL の位置を `end` として、`text::try_from_utf8_slice(borrow bytes[first .. end])` を呼びます。

```text
# branch.head feature/日本語のブランチ\0? a b\0
              ↑ first                 ↑ end
```

[試験用の入力](../tests/status_bytes.ceru)は 53 バイトです。この入力を作るときは、元の配列と戻り値の配列に最大 53 × 8 × 2 = 848 バイトを使います。ブランチ名の変換まで同じ上限で実行でき、入力を書き換えた後も最初の名前を表示できます。名前が空か末尾の NUL を欠くと `incomplete git status`、名前に不正なバイトを入れると `invalid branch encoding` が返ります。2 件目のブランチ名は `duplicate branch` として報告します。

[プロジェクトのテスト](../Cerune.test.toml)で `array_heap_limit` を `borrowed-search` は 0、`branch` は 848 に設定しています。847 バイトの `short-branch` では `incomplete git status` と `duplicate branch` の2行を表示し、`std:string` の `to_bytes` が配列を返すときに `allocation-limit-exceeded` で停止します。CI が使う版では `return out` の `out` が48行12列にあります。Cerune の更新時にはこの式と先行する2行を確認します。

```sh
cerune run tests/status_bytes.ceru --array-heap-limit 848
cerune emit-ir tests/status_bytes.ceru
```

## 件数と一覧で同じ Git レコードを読む

`? ` の直後、通常の変更 `1` の8個目の空白の直後、競合 `u` の10個目の空白の直後からパスが始まります。パスの先頭の空白もファイル名に含めます。件数だけを求める場合も、NUL の手前にパスがあることを確認してから数えます。

ボード用の一覧では、パスごとに UTF-8 への変換結果を `Change.path_utf8` に記録します。たとえば、名前が1バイトの `FF` なら `false`、名前が文字どおり `(non-UTF-8 path)` なら `true` です。[ボードの試験](../tests/board.mjs)では両方を Git に登録し、後者だけがパス検索に一致し、その名前だけが `git diff --` に渡ることを確かめます。

[試験](../tests/status_records.ceru)では正常な1件の後に途中までのレコードを与えます。後のレコードで状態欄やパスが欠けると、両方の表示で同じエラーになり、先の1件を含む集計結果を破棄します。

## Cerune v0.7.0 で確認したこと

- **借用**。HIR では両引数に `borrow` と範囲の両端が現れます。固定長配列と長さ 0 の配列を使う上の例は動的配列の上限 0 バイトで動きます。[試験](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/tests/process_cli/repolarium.rs)では 1,024 要素の動的配列と、その末尾から借りた検索語も使います。上限 8,192 バイト（1 要素の計算幅 8 バイト）で成功し、8,191 では検索前の配列作成時に止まります。対象は Cerune が数える配列領域です。OS が確保した総メモリの測定には別の計測が必要です。
- **構文とコピー**。`borrow result.stdout` はドットの位置で構文エラーになります。`src/main.ceru` では名前付き変数 `bytes` に取り出します。`emit-ir` で `stdout` の読取りから `array.allocate-elements width=8` と要素コピーまで追えます。さらにブランチ名を UTF-8 へ変換するときは、その範囲を `array_copy_range` で取り出します。
- **実行時間**。1,023 個の `01` と末尾の `00` から `01 00` を探すと、先頭の `01` が何度も一致します。候補ごとに `starts_with` を呼ぶ版と、最初の 1 バイトを確認した後で残りを直接比べる版を交互に実行しました。後者を採用しました。

Windows x64 の公開版で、各方式を 2 回試した後の 7 回の中央値です。単位はミリ秒で、起動、ソースの処理、検索、末尾 2 バイトの先頭判定、結果表示を含みます。入力や機器によって値は変わります。

| 方式 | HIR | MIR | SSA | VM |
| --- | ---: | ---: | ---: | ---: |
| 候補ごとに関数呼出し | 132 | 78 | 98 | 57 |
| 残りを直接比較 | 61 | 41 | 54 | 32 |

Symnexa の ELF 文字列表でも同じ2関数を使えたため、Cerune の `std:bytes` に採用しました。
