# Did CI test the commit at HEAD?

[日本語](ci.md) · [Cerune source](../src/ci.ceru) · [Comparison tests](../tests/revision.ceru)

A branch can move after its last successful build. Repolarium compares the commit at startup with the one published by a trusted CI job.

~~~text
repo     → git rev-parse --verify HEAD^{commit} → one line ┐
                                                           ├→ match / unconfirmed
passing  → HTTPS GET → complete HTTP 200         → one line ┘
~~~

This check covers the commit at startup. Local edits, untracked files and package signatures are outside its scope.

## 1. Publish the passing commit

After all tests pass, run the following command on the checkout you tested. Serve the output on a trusted HTTPS server. Choose a separate location for each repository and branch.

~~~sh
git rev-parse --verify 'HEAD^{commit}' > passing.txt
~~~

The body contains 40 or 64 lowercase hexadecimal digits followed by one LF. Serve HTTP/1.1 with a content length or chunked transfer. Publish only passing results and account for caches and jobs finishing out of order. Testing a merge commit publishes the ID of that merge.

## 2. Select the local and remote targets

Set `repo` in the [Git configuration](../README.en.md) to the local checkout. Copy the [HTTPS example](../ci.example.json) outside the project. Replace the documentation address, certificate name and path with those of your server. Keep both files with the operator.

Build [the Cerune revision pinned in CI](../.github/workflows/ci.yml) with HTTPS using `cargo build --locked --features tls --bin cerune`. On Linux, use `process-runtime/bin/cerune-process-supervisor` from the kit for Git.

~~~sh
cerune project plan ci --manifest CI.toml
~~~

Check `process-target repo` and `tcp-target passing` against the [permission file](../Cerune.permissions.toml). Replace `<SHA256>` with the `permissions-sha256` value in the reviewed plan.

~~~sh
cerune project run ci --manifest CI.toml --allow-read . --permissions-sha256 <SHA256> --process-config ../git.json --tcp-config ../ci.json
~~~

## 3. Read the result

| Output | Meaning |
| --- | --- |
| `HEAD matches the passing commit` | The complete HTTP 200 body matched every byte, including LF. |
| `HEAD unconfirmed` | A different commit or a malformed body. CI may still pass. |
| `CI HTTP status` | A response other than 200. The next line shows the code. |
| `CI unavailable` | A certificate error, a timeout, the 65-byte limit or another failed transfer. |
| `Git unavailable` / `No valid HEAD` | Git could not supply HEAD. The app sent zero HTTPS requests. |

Add `--trace events.jsonl --trace-tcp` to inspect the call site, byte count and status. The program reports the comparison outcome. For equal lengths, every byte participates in the comparison, so the branch trace does not indicate where the first mismatch occurred. Protect traces because they reveal transfer sizes and execution order.

The [regression test](../tests/check.cjs) changes the first digit, changes the last digit, then compares both cases with an unrelated reply of the same length. All three comparisons return the same verdict and produce byte-for-byte identical, complete traces. This test covers recorded events only.
