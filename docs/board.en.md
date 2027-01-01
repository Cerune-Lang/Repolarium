# Review several worktrees

[日本語](board.md) · [Register Git targets](../README.en.md) · [View code](../src/board.ceru) · [Colors and layout](../ui/board.css)

## First launch

Install Git and Rust. For the browser and the default board test, also install Node.js 22+ and Chrome. Check out [Cerune](https://github.com/Cerune-Lang/Cerune) at the [revision used by CI](../.github/workflows/ci.yml) next to Repolarium. For another location, adjust the paths and set `CERUNE_ROOT` to the Cerune checkout for tests.

Prepare the compiler and display host from the Repolarium root.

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

Use the [sample configuration](../git.windows.example.json) to register Git and trusted worktrees in `../git.json`. On Linux, set `linux_supervisor` to the absolute path of the supervisor built above. Replace `repo tools` with up to 64 registered names in display order. The default is `repo`.

### Open in a browser

```sh
npm ci --prefix ../Cerune/tools/gui --ignore-scripts
node ../Cerune/tools/gui/host.mjs --settings ../repolarium-view.json --style ui/board.css -- run src/board.ceru --process-config ../git.json -- repo tools
```

### Open directly on Windows

On Windows, build the Cerune renderer and use the [native layout and colors](../ui/board.json).

```sh
cargo build --release --locked --manifest-path ../Cerune/tools/gui/native/Cargo.toml
../Cerune/tools/gui/native/target/release/cerune-gui.exe --style ui/board.json --settings ../repolarium-view.json -- run src/board.ceru --process-config ../git.json -- repo tools
```

The board requests Git status for one repository at a time. Select another repository while it runs. 中断 requests cancellation of the current Git process. すべて再読込み starts over from the first repository.

```text
start A → select B → A finishes → update row A, keep B selected
start A → stop → restart → collect the old result → start a new request for A
```

The board polls the ticket on each timer event and discards late replies from a stopped scan. Refreshing one repository, opening a diff and browsing history still wait for Git. Each successful or failed refresh clears review marks for that repository. The display preferences file is a dedicated local JSON file. Omit `--settings` for a temporary session.

If the saved display value is invalid, the board opens with standard spacing and daytime colors. It waits for you to save before replacing the value. If a save fails, your selections stay visible so you can retry.

## Compare commits

![OrbitKit has one commit unique to main, two unique to team/ベータ, and zero changed files](images/upstream.png)

Select OrbitKit to compare `main` with its upstream `team/ベータ`. 手元のみ counts commits unique to the local branch. 追跡先のみ counts commits unique to its upstream. When both counts are zero, the board shows 追跡先と一致.

The board reads [Git's branch headers](https://git-scm.com/docs/git-status#_branch_headers) `branch.upstream` and `branch.ab` in the same status query as the changed files. A remote-tracking branch reflects the local copy. Fetch with your usual tools and select 再読込み to update the display. The board omits the comparison for branches without an upstream and shows 比較できません when Git gives only its name.

## Review changes

| Control | Effect |
| --- | --- |
| Repository name | Show the last scan. Pin with ★ to move it to the top |
| Status counts | Filter by status. 変更ファイル restores all categories |
| Search field | Enter a case-sensitive path fragment and press Enter. Submit an empty field to clear |
| File row | Toggle the review mark. 未確認のみ shows what remains |
| 再読込み | Refresh the current worktree and clear its review marks |
| 表示設定 | Save compact rows and night colors with 表示設定を保存. Pins and marks last until the window closes |
| 差分 | Inspect a tracked path. Switch between 作業中の差分 (worktree vs index) and ステージ差分 (index vs HEAD). 全ファイル clears the path |
| 差分を検索 | Enter a phrase and press Enter. 前の一致 and 次の一致 move to the previous or next matching line. Submit an empty field to clear the results |
| 履歴 | Browse up to 30 recent commits. Select a row to inspect its patch |
| ブランチ | Local branch tips, dates and upstream status from the last fetch. The current branch has a star |

Diffs longer than 40 lines have a map. Lines run from left to right, with additions above the axis, deletions below and a band along the bottom for the current page. Click a position to open its page or use the left and right arrows to step through pages.

![The working copy adds moon to the staged version of scene.ceru](images/working.png)

[Search for 月🌙](images/search.png) to see two yellow marks above the map. Each matching line counts once, even when it contains the phrase twice. The search uses the first 512 lines already loaded for a worktree, staged or commit diff. It is case sensitive. Refreshing clears the field and marks.

[Jump to line 41 with the map](images/map.png) · [Save the dark palette on Windows](images/night.png)

Diffs and subjects can include private text. Check the screen before sharing. The app runs local Git on demand. It disables external diff and text conversion, treats path arguments literally, and passes only a validated full object ID to `git show`. Keep using trusted repositories and Git configuration. Each response allows 64 KiB of stdout. Browse up to 512 UTF-8 lines in pages of 40. Untracked files appear in the list only.

Use Tab to move and Enter to select. Repolarium keeps review marks in memory and uses Git for read-only status queries.

![Lumina pinned to the top with compact rows and night colors enabled](images/settings.png)

Stage `scene.ceru` and edit it again. It contributes to both staged and working tree counts but counts once in the total. Conflicted paths have their own category. Counts cover the full response. The list and search cover the first 128 changes. Exceeding the Git output limit shows a failed scan.

When a filename from Git cannot be decoded as UTF-8, the list shows `(non-UTF-8 path)` with a “UTF-8 以外” badge. You can still mark the row as reviewed. Path searches and per-file diffs use names that decoded successfully. If a file is actually named `(non-UTF-8 path)`, you can search for that name and open its diff when Git tracks it.

[Long path at 390 pixels wide](images/narrow.png)

## Finding lines in a diff

Enter `港` in the diff search field. A line such as `+ 港と港` counts once. From the first match, **前の一致** goes to the last one and **次の一致** wraps back to the first. Clear the query and press Enter to clear the selection.

[Line search](../src/review.ceru) tests each string with `contains` from `std:string::edit` and collects the indices with `positions_if` from `std:collections::select`. The board reads the text from the original array. Searches preserve case and compare accents as written. A single `é` matches only that spelling, so a line containing `e` followed by a combining accent stays out of the results.

[The test with a fictional diff](../tests/review_search.ceru) selects `[0, 1, 3, 4]` from a five-line slice and reads the original result again after other queries. It finishes with 128 bytes of array storage. At 127 bytes it prints the first line and stops at the tuple in `report`. Run `cerune project test --manifest Cerune.toml --tests Cerune.test.toml --allow-read .` to verify the [expected output on all four routes](../Cerune.test.toml).

## When a search finds no matches

For 129 or more changes, Repolarium takes the first 128 before filtering by path or change type. If only the 129th path matches, the message reports zero matches among the first 128 changes.

The diff search counts Git file headers and hunk headers as lines. If a phrase occurs only on line 513 or later, the message reports zero matches in the first 512 lines. For a file in the list, open its diff to search from the start of that file’s changes.

## Follow an interaction

Add `--observe` before the first `--` to log frame numbers, event kinds and target IDs to stderr. The [interaction test](../tests/board.mjs) replays the same input through HIR, MIR, SSA and VM on temporary repositories and compares drawing commands. It then operates the board in offline Chrome and checks working files and Git metadata.

Run `node --test tests/board.mjs`. Set `BOARD_PREVIEW` to `1` to view the resulting test images and event log from `target/gallery/index.html`.

On Windows, set `CERUNE_GUI` to the absolute path of `cerune-gui.exe` to test the list, diff, history, branches and search in memory. Previews save `07-native.png`, `08-list.png` and `09-night.png` directly from the application buffer.

### Replay the same actions from saved IR and VM images

Use the [Cerune v0.13.0 kit](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.13.0) for both source runs and saved programs. Set `CERUNE` to the path of `cerune` in the kit. On Linux, also set `CERUNE_TEST_PROCESS_SUPERVISOR` as shown above.

Set `BOARD_SAVED` to `1` and run `node --test tests/board.mjs` with Node.js 22+. This test reads drawing commands directly and needs only the protocol module from the GUI host.

The test builds [board](../Cerune.toml) as IR and VM images and runs both with `run-image` in a temporary directory. Git access is limited to the Asteria and Celesta test repositories. The test selects Celesta while Asteria is loading, stops the scan, restarts it and checks that Celesta’s `server.py` appears. Timer counts vary, so it compares drawing commands after each action and at scan completion with those from the four source routes.
