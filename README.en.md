# Read Git status with Repolarium

[日本語](README.md) · [Program](src/main.ceru) · [Issue #456](https://github.com/Cerune-Lang/Cerune/issues/456)

Read the branch and change count of registered repositories. Use the [development compiler](https://github.com/Cerune-Lang/Cerune/blob/977495f6038e0f2263c1fc98d01f802e33509c6b/README.en.md) with `std:bytes`. For Cerune v0.7.0 use [the original version](https://github.com/Cerune-Lang/Repolarium/tree/b1a8396).

## Try it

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

- Read one NUL-delimited record at a time. Decode only the `# branch.head` value as UTF-8. Spaces and newlines in paths do not affect the count.
- Count each ordinary change, conflict or untracked record once. An untracked directory counts once. A rename counts as deletion and addition. Submodule changes are excluded.
- Each call allows 64 KiB of stdout, 4 KiB of stderr and 10 seconds. On overflow the program reports failure and discards partial counts.

The [regression test](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/tests/process_cli/repolarium.rs) compares each route against Git in temporary repositories and checks HEAD, the index and working file contents.

## Development

[Byte search and measurements](docs/bytes.en.md) · [Tests](tests/check.cjs) · [Original Cerune example](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/examples/repolarium)

Run `node tests/check.cjs` with Node.js 20+, Git and Cerune on PATH. Set `CERUNE` to select a compiler and `CERUNE_TEST_PROCESS_SUPERVISOR` on Linux to select the supervisor.

### Plan

1. Compare the branch and change count reported by Git CLI and libgit2 for the same working tree. Keep the Git adapters local. Only the CLI adapter runs today.
2. Add branch, commit, diff, history and repository operations. Map dependencies and build, test and release results across repositories.
3. Connect PRs, MRs, issues, CI and remote creation through GitHub, GitLab and Forgejo adapters. A GUI and agent tools can use the same operations.

Licensed under MIT or Apache-2.0, at your option.
