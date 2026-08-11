import type { BalanceFetcher, BalanceSample } from "./rpc.ts";

export type Direction = "up" | "down" | "flat";

export interface DeltaRecord {
  index: number;
  address: string;
  previousWei: bigint;
  currentWei: bigint;
  deltaWei: bigint;
  direction: Direction;
  observedAt: number;
}

export interface WatchOptions {
  url: string;
  address: string;
  intervalMs: number;
  maxPolls: number;
  fetcher: BalanceFetcher;
  onSample?: (sample: BalanceSample) => void;
  sleep?: (ms: number) => Promise<void>;
}

export function classify(previousWei: bigint, currentWei: bigint): Direction {
  if (currentWei > previousWei) return "up";
  if (currentWei < previousWei) return "down";
  return "flat";
}

export function computeDelta(
  index: number,
  previous: BalanceSample,
  current: BalanceSample,
): DeltaRecord {
  return {
    index,
    address: current.address,
    previousWei: previous.wei,
    currentWei: current.wei,
    deltaWei: current.wei - previous.wei,
    direction: classify(previous.wei, current.wei),
    observedAt: current.observedAt,
  };
}

export function renderDelta(record: DeltaRecord, format: (wei: bigint) => string): string {
  const sign = record.direction === "up" ? "+" : record.direction === "down" ? "-" : " ";
  const magnitude = record.deltaWei < 0n ? -record.deltaWei : record.deltaWei;
  return `#${record.index} ${record.direction} ${sign}${format(magnitude)} ETH`;
}

export function toJsonLine(record: DeltaRecord): string {
  return JSON.stringify({
    index: record.index,
    address: record.address,
    previousWei: record.previousWei.toString(),
    currentWei: record.currentWei.toString(),
    deltaWei: record.deltaWei.toString(),
    direction: record.direction,
    observedAt: record.observedAt,
  });
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function watch(options: WatchOptions): Promise<DeltaRecord[]> {
  const sleep = options.sleep ?? delay;
  const history: DeltaRecord[] = [];
  let previous: BalanceSample | null = null;
  for (let poll = 0; poll < options.maxPolls; poll += 1) {
    const sample = await options.fetcher(options.url, options.address);
    options.onSample?.(sample);
    if (previous !== null) {
      history.push(computeDelta(history.length + 1, previous, sample));
    }
    previous = sample;
    const isLast = poll + 1 >= options.maxPolls;
    if (!isLast && options.intervalMs > 0) {
      await sleep(options.intervalMs);
    }
  }
  return history;
}
