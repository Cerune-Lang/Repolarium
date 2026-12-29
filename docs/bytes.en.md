# Searching bytes

[日本語](bytes.md)

[std:bytes](https://github.com/Cerune-Lang/Cerune/blob/977495f6038e0f2263c1fc98d01f802e33509c6b/src/standard/bytes.ceru) reads `borrow result.stdout` directly. Git delimits records with NUL. Searching `FF 00 0D 0A` for `00` gives offset 1. Searching only the `00 0D 0A` slice gives offset 0.

| Function | Result |
| --- | --- |
| `find(borrow bytes, borrow needle)` | `Some` holds the first relative offset. An empty needle matches at zero even in empty input. A miss returns `None`. |
| `starts_with(borrow bytes, borrow prefix)` | Returns `true` for a matching prefix. An empty prefix always matches. |

The first 11 lines of the [search example](../tests/search.ceru) show `find` results (`-1` displays `None`). The next eight show `starts_with`. Cases include consecutive NULs, an exact match at the end, a match outside the slice and inputs shorter than the needle.

```sh
cerune run tests/search.ceru --array-heap-limit 0
cerune emit-ir tests/search.ceru
```

## Reading the branch name

[The Git parser](../src/git.ceru) sets `first` to the byte after `# branch.head ` and `end` to the NUL delimiter. It calls `text::try_from_utf8_slice(borrow bytes[first .. end])`.

```text
# branch.head feature/日本語のブランチ\0? a b\0
              ↑ first                 ↑ end
```

The [test record](../tests/status_bytes.ceru) contains 53 bytes. Constructing it takes up to 53 × 8 × 2 = 848 bytes of array storage for the source and return value together. The same limit covers decoding the branch. Changing the input leaves the first branch name intact. An empty name or missing final NUL yields `incomplete git status`. An invalid byte in the name yields `invalid branch encoding`. A second branch header yields `duplicate branch`.

[The project tests](../Cerune.test.toml) set `array_heap_limit` to 0 for `borrowed-search` and 848 for `branch`. At 847 bytes, `short-branch` prints `incomplete git status` and `duplicate branch` before `to_bytes` in `std:string` tries to return the array. The expected stop is `allocation-limit-exceeded` at `return out` (line 48, column 12 in the pinned compiler). When updating Cerune, check that expression and both output lines.

```sh
cerune run tests/status_bytes.ceru --array-heap-limit 848
cerune emit-ir tests/status_bytes.ceru
```

## Read the same Git records for counts and file lists

Paths start immediately after `? `, the eighth space for ordinary changes (`1`), or the tenth space for conflicts (`u`). Keep any leading space in the path. Both views check for a path before the terminating NUL, then count the change.

The board records whether each path decoded successfully in `Change.path_utf8`. A name consisting of the single byte `FF` gives `false`. The literal filename `(non-UTF-8 path)` gives `true`. The [board test](../tests/board.mjs) stages both names in Git and verifies that a path search matches only the literal filename and that only this name reaches `git diff --`.

[The test](../tests/status_records.ceru) follows a valid change with a partial record. If the status or path is missing, both views return the same error and discard the partial count and file list.

## Findings on Cerune v0.7.0

- **Borrowing**. HIR shows `borrow` and range endpoints for both arguments. The fixed arrays and empty array above work with a zero dynamic array limit. The [test](https://github.com/Cerune-Lang/Cerune/blob/74b1d3e70770b4f233da3e2fc10461e791331da1/tests/process_cli/repolarium.rs) also searches a 1,024-element dynamic array with a needle borrowed from its tail. A limit of 8,192 bytes (eight per element in Cerune's accounting) succeeds. At 8,191, creating the input fails before the search. Total process memory would need a separate measurement.
- **Syntax and copying**. The parser rejects `borrow result.stdout` at the dot. In `src/main.ceru` the field is assigned to a named variable, `bytes`. Follow the `stdout` read in `emit-ir` to `array.allocate-elements width=8` and the element copy. Decoding the branch name also takes an explicit `array_copy_range` of that field.
- **Timing**. Searching 1,023 bytes of `01` followed by `00` for `01 00` produces many first-byte matches. We alternated a version calling `starts_with` at each candidate with a version comparing the remaining bytes directly after a first-byte match. The example uses the latter.

These are median milliseconds over seven runs after two warmups per version on the Windows x64 release. They include startup, source processing, search, a prefix check on the last two bytes and output. Results depend on input and machine.

| Method | HIR | MIR | SSA | VM |
| --- | ---: | ---: | ---: | ---: |
| Call per candidate | 132 | 78 | 98 | 57 |
| Compare remaining bytes directly | 61 | 41 | 54 | 32 |

Symnexa used the same functions to search ELF string tables. This second use led to their inclusion in `std:bytes`.
