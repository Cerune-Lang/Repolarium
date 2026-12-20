# Read a work tree with libgit2

[日本語](libgit2.md) · [Git CLI guide](../README.en.md)

The operator registers a trusted work tree by name. The [C adapter](../native/status.c) reads its status with libgit2 and [Cerune](../src/libgit2.ceru) displays the result.

```text
Name repo → registered work tree → libgit2
Cerune    ← change count (8 little-endian bytes) + UTF-8 branch name
```

## Try it

1. Build libgit2 and the adapter with the [CI commands](../.github/workflows/ci.yml). The tested version is libgit2 v1.9.1.
2. Copy the [configuration](../libgit2.windows.example.json) outside this repository. Set `library` to the absolute adapter path and `context` to an absolute work tree path. On Linux select `status.so`.
3. Use the [Cerune v0.12.0 kit](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.12.0). Repolarium reads the first eight bytes as a count and decodes the remaining bytes as the branch name.

```sh
cerune run src/libgit2.ceru --ffi-config ../libgit2.json -- repo
```

Pass several names to inspect them in order. A directory outside Git yields `CallFailed{}` and code 1, then processing continues. Other codes indicate HEAD lookup (2), status retrieval (3), output limit (4), request format (5) or initialization (6).

## What you can check

- The `ffi-bytes` event in `--trace` shows the binding index, call site, status and output length. Cerune supplies a 64 KiB buffer. The C adapter releases the reference, status list and repository before returning. Its source shows these internal steps.
- Set `REPOLARIUM_ADAPTER` to the absolute adapter path for the [comparison test](../tests/check.cjs). Each executor checks Git CLI and libgit2 against the same expected results. The test compares all file names and contents before and after each query.
- Local status queries require no hosting service API or credentials. The adapter and its dependencies run with the operator’s process permissions.
