import assert from "node:assert/strict";
import test from "node:test";

import type { BalanceSample } from "../src/rpc.ts";
import { formatWei, isAddress, parseQuantity } from "../src/rpc.ts";
import { classify, computeDelta, renderDelta, watch } from "../src/watcher.ts";
import { parseArgs } from "../src/cli.ts";

const ADDRESS = "0xabc0000000000000000000000000000000000001";

function sample(wei: bigint, observedAt: number): BalanceSample {
  return { address: ADDRESS, wei, observedAt };
}

test("formatWei prints four decimals by default", () => {
  assert.equal(formatWei(1_500_000_000_000_000_000n), "1.5000");
  assert.equal(formatWei(0n), "0.0000");
  assert.equal(formatWei(-2_000_000_000_000_000_000n), "-2.0000");
});

test("parseQuantity accepts hex strings only", () => {
  assert.equal(parseQuantity("0x10", "balance"), 16n);
  assert.throws(() => parseQuantity("16", "balance"), /invalid balance quantity/);
  assert.throws(() => parseQuantity(16, "balance"), /invalid balance quantity/);
});

test("isAddress checks length and prefix", () => {
  assert.equal(isAddress(ADDRESS), true);
  assert.equal(isAddress("0xabc"), false);
  assert.equal(isAddress("abc0000000000000000000000000000000000001"), false);
});

test("classify reports up, down and flat", () => {
  assert.equal(classify(1n, 2n), "up");
  assert.equal(classify(2n, 1n), "down");
  assert.equal(classify(2n, 2n), "flat");
});

test("computeDelta keeps both samples and the difference", () => {
  const record = computeDelta(
    1,
    sample(1_000_000_000_000_000_000n, 10),
    sample(2_500_000_000_000_000_000n, 20),
  );
  assert.equal(record.deltaWei, 1_500_000_000_000_000_000n);
  assert.equal(record.direction, "up");
  assert.equal(record.observedAt, 20);
});

test("renderDelta prints a signed text line", () => {
  const record = computeDelta(
    2,
    sample(3_000_000_000_000_000_000n, 10),
    sample(2_000_000_000_000_000_000n, 20),
  );
  assert.equal(renderDelta(record, (wei) => formatWei(wei)), "#2 down -1.0000 ETH");
});

test("watch records one delta per poll after the baseline", async () => {
  const balances = [1n, 2n, 2n, 4n];
  let cursor = 0;
  const result = await watch({
    url: "http://localhost:8545",
    address: ADDRESS,
    intervalMs: 0,
    maxPolls: 4,
    fetcher: async () => {
      const wei = balances[cursor] ?? 0n;
      cursor += 1;
      return sample(wei, cursor);
    },
  });
  assert.equal(result.length, 3);
  assert.deepEqual(result.map((item) => item.direction), ["up", "flat", "up"]);
});

test("watch stops when the fetcher rejects", async () => {
  await assert.rejects(
    watch({
      url: "http://localhost:8545",
      address: ADDRESS,
      intervalMs: 0,
      maxPolls: 3,
      fetcher: async () => {
        throw new Error("rpc down");
      },
    }),
    /rpc down/,
  );
});

test("parseArgs applies documented defaults", () => {
  const options = parseArgs([ADDRESS]);
  assert.equal(options.url, "http://localhost:8545");
  assert.equal(options.intervalMs, 5000);
  assert.equal(options.maxPolls, 3);
  assert.equal(options.json, false);
});

test("parseArgs rejects bad numbers and unknown flags", () => {
  assert.throws(() => parseArgs([ADDRESS, "--polls", "-1"]), /non-negative integer/);
  assert.throws(() => parseArgs([ADDRESS, "--nope"]), /unknown flag/);
  assert.throws(() => parseArgs([]), /missing address/);
});
