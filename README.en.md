# Repolarium

[日本語](README.md) · [Program](src/main.ceru) · [Issue #456](https://github.com/Cerune-Lang/Cerune/issues/456)

Review changes, diffs, history and branches across local Git worktrees in one window. Repolarium is written in Cerune and works with projects in any language.

[Open the board](docs/board.en.md) · [View code](src/board.ceru) · [Read Git status](src/git.ceru) · [Compare HEAD with the passing CI commit](docs/ci.en.md)

The list shows commits unique to your branch (手元のみ) or its upstream (追跡先のみ). The badge on the right counts changed files. OrbitKit has a clean working tree and one local-only commit.

![Asteria test workspace with five changed paths. The row for scene.ceru shows both staged and unstaged edits.](docs/images/workspace.png)

Use the [Cerune v0.13.0 kit](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.13.0). For [CI queries over HTTPS](docs/ci.en.md), build the same version with `tls`. Repolarium uses `std:string::try_from_utf8_slice` to [decode selected Git fields](docs/bytes.en.md). The board and CLI share the same Git configuration. You can switch repositories or stop a running scan on the board.

For v0.9.x use [the previous board](https://github.com/Cerune-Lang/Repolarium/tree/19c4891). For Cerune v0.7.0 use [the original version](https://github.com/Cerune-Lang/Repolarium/tree/b1a8396).

[Read with libgit2](docs/libgit2.en.md) to compare a C function with Git CLI on the same work tree.

## Try Git CLI

1. Copy the [sample configuration](git.windows.example.json) outside the repository. Set `executable` to the absolute Git path and `directory` to a trusted working directory. On Windows, adjust `SystemRoot` too.
2. On Linux set `platform` to `linux`, `environment` to `[]` and `linux_supervisor` to the absolute [supervisor path](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/docs/design/subprocess-cli.en.md).
3. Run from the Repolarium root with the actual configuration path.

```sh
cerune run src/main.ceru --process-config ../git.json -- repo
```

```text
{repository: "repo", branch: "main", changes: 2}
```

Add another entry to `targets` and pass `-- repo tools` to query both in order. The default name is `repo`. Missing configuration produces `Unconfigured`, an unknown name produces `Unregistered`, and a Git failure reports the exit status. The next name is still checked.

## Counting records

The child runs `git --no-optional-locks -c core.fsmonitor=false status --porcelain=v2 --branch -z --no-renames --untracked-files=normal --ignore-submodules=all`. The registration supplies the executable and directory directly without a shell. Use repositories you control because Git may use local configuration and filters.

- The CLI counts NUL-delimited file records, including paths with spaces or newlines. It reads `branch.head` and `branch.upstream` as UTF-8 and checks the ahead and behind counts in `branch.ab`.
- Count each ordinary change, conflict or untracked record once. An untracked directory counts once. A rename counts as deletion and addition. Submodule changes are excluded.
- Each call allows 64 KiB of stdout, 4 KiB of stderr and 10 seconds. On overflow the program reports failure and discards partial counts.

The [regression test](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/tests/process_cli/repolarium.rs) compares each route against Git in temporary repositories and checks HEAD, the index and working file contents.

## Development

[Byte search and measurements](docs/bytes.en.md) · [Tests](tests/check.cjs) · [Original Cerune example](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/examples/repolarium)

Run the [offline cases](Cerune.test.toml) from the repository root with the [Cerune revision used in CI](.github/workflows/ci.yml). They check commit IDs, byte searches, branch records and missing paths on HIR, MIR, SSA and the VM using data written in Cerune.

```sh
cerune project test --manifest Cerune.toml --tests Cerune.test.toml --allow-read .
```

To include temporary Git repositories and a local HTTPS server, run `node tests/check.cjs` with Node.js 20+, Git, OpenSSL and [Cerune with TLS](docs/ci.en.md) on PATH. Set `CERUNE` to select a compiler and `CERUNE_TEST_PROCESS_SUPERVISOR` on Linux to select the supervisor.

### Plan

1. Add repository and branch creation, staging and commits. Map dependencies and build, test and release results across repositories.
2. Connect PRs, MRs, issues, CI and remote creation through GitHub, GitLab and Forgejo adapters. Share those operations between the board and the CLI.

Licensed under MIT or Apache-2.0, at your option.
