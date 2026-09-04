# wwatch-balance

Poll one EVM address against a stub JSON-RPC endpoint and print every balance
delta as it is observed. One address, one endpoint, no persistence, no
third-party packages.

## Quick start

```sh
node --experimental-strip-types src/cli.ts 0xabc0000000000000000000000000000000000001 \
  --rpc http://localhost:8545 --interval 2000 --polls 4
```

The positional argument is the 20-byte address. Everything else is optional and
falls back to the defaults listed below.

## Flags

| flag | default | meaning |
| --- | --- | --- |
| `<address>` | required | `0x`-prefixed 20-byte account to watch |
| `--rpc <url>` | `http://localhost:8545` | endpoint used for `eth_getBalance` |
| `--interval <ms>` | `5000` | delay between polls, `0` disables the wait |
| `--polls <n>` | `3` | number of samples before the process exits |
| `--json` | off | emit one JSON object per delta instead of the text line |
| `-h`, `--help` | off | print usage and exit |

Values for `--interval` and `--polls` must be non-negative integers; anything
else is rejected before the first request is sent.

## Exit codes

| code | meaning |
| --- | --- |
| `0` | every poll completed and deltas were printed |
| `1` | the endpoint failed, timed out, or returned a malformed payload |
| `2` | argument validation failed (bad address, bad number, unknown flag) |

## Sample run

```text
$ node --experimental-strip-types src/cli.ts 0xabc0000000000000000000000000000000000001 --polls 3 --interval 0
#1 up +0.2500 ETH
#2 down -0.1000 ETH
```

The first sample only establishes a baseline; deltas start at the second poll,
which is why three polls produce two lines.

## Behaviour notes

- Balances are kept as `bigint` wei end to end and only converted for display.
- A failed poll aborts the run; partial history is not printed.
- The HTTP client uses `node:http`, so plain `http://` endpoints work without TLS.

## Tests

```sh
node --experimental-strip-types --test tests/
```
