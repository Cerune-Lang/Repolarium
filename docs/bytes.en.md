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
