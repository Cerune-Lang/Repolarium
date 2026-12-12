# Review several worktrees

[日本語](board.md) · [Register Git targets](../README.en.md) · [View code](../src/board.ceru) · [Colors and layout](../ui/board.css)

## First launch

Install Git, Rust, Node.js 22 or later and Google Chrome. Check out [Cerune](https://github.com/Cerune-Lang/Cerune) at the [revision used by CI](../.github/workflows/ci.yml) next to Repolarium. For another location, adjust the paths and set `CERUNE_ROOT` to the Cerune checkout for tests.

Prepare the compiler and display host from the Repolarium root.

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

Use the [sample configuration](../git.windows.example.json) to register Git and trusted worktrees in `../git.json`. On Linux, set `linux_supervisor` to the absolute path of the supervisor built above. Replace `repo tools` with up to 64 registered names in display order. The default is `repo`.

```sh
node ../Cerune/tools/gui/host.mjs --style ui/board.css -- run src/board.ceru --process-config ../git.json -- repo tools
```

## Review changes

| Control | Effect |
| --- | --- |
| Repository name | Show the last scan. Pin with ★ to move it to the top |
| Status counts | Filter by status. 変更ファイル restores all categories |
| Search field | Enter a case-sensitive path fragment and press Enter. Submit an empty field to clear |
| File row | Toggle the review mark. 未確認のみ shows what remains |
| 再読込み | Refresh the current worktree and clear its review marks |
| 表示設定 | Toggle compact rows and night colors. Preferences, pins and review marks last until the window closes |

Use Tab to move and Enter to select. Repolarium keeps review marks in memory and uses Git for read-only status queries.

![Lumina pinned to the top with compact rows and night colors enabled](images/settings.png)

Stage `scene.ceru` and edit it again. It contributes to both staged and working tree counts but counts once in the total. Conflicted paths have their own category. Counts cover the full response. The list and search cover the first 128 changes. Invalid UTF-8 paths appear as `(non-UTF-8 path)`. Exceeding the Git output limit shows a failed scan.

[Long path at 390 pixels wide](images/narrow.png)

## Follow an interaction

Add `--observe` before the first `--` to log frame numbers, event kinds and target IDs to stderr. The [interaction test](../tests/board.mjs) replays the same input through HIR, MIR, SSA and VM on temporary repositories and compares drawing commands. It then operates the board in offline Chrome and checks working files and Git metadata.

Run `node --test tests/board.mjs`. Set `BOARD_PREVIEW` to `1` to view the resulting test images and event log from `target/gallery/index.html`.
