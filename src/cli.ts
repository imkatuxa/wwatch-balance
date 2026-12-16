import { pathToFileURL } from "node:url";

import { fetchBalance, formatWei, isAddress } from "./rpc.ts";
import { renderDelta, toJsonLine, watch } from "./watcher.ts";

export interface CliOptions {
  address: string;
  url: string;
  intervalMs: number;
  maxPolls: number;
  decimals: number;
  json: boolean;
  help: boolean;
}

const USAGE = [
  "usage: wwatch <address> [--rpc <url>] [--interval <ms>] [--polls <n>] [--decimals <n>] [--json]",
  "",
  "  <address>         0x-prefixed 20-byte account to watch",
  "  --rpc <url>       JSON-RPC endpoint (default http://localhost:8545)",
  "  --interval <ms>   delay between polls (default 5000, 0 disables)",
  "  --polls <n>       number of samples before exit (default 3)",
  "  --decimals <n>    digits after the decimal point (default 4)",
  "  --json            print one JSON object per delta",
  "  -h, --help        print this message",
].join("\n");

function parseCount(raw: string | undefined, flag: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${flag} expects a non-negative integer`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    address: "",
    url: "http://localhost:8545",
    intervalMs: 5000,
    maxPolls: 3,
    decimals: 4,
    json: false,
    help: false,
  };
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--rpc") {
      options.url = argv[i + 1] ?? "";
      i += 1;
    } else if (token === "--interval") {
      options.intervalMs = parseCount(argv[i + 1], "--interval");
      i += 1;
    } else if (token === "--polls") {
      options.maxPolls = parseCount(argv[i + 1], "--polls");
      i += 1;
    } else if (token === "--decimals") {
      options.decimals = parseCount(argv[i + 1], "--decimals");
      i += 1;
    } else if (token === "--json") {
      options.json = true;
    } else if (token === "-h" || token === "--help") {
      options.help = true;
    } else if (token.startsWith("-")) {
      throw new Error(`unknown flag: ${token}`);
    } else {
      positional.push(token);
    }
  }
  if (positional.length > 1) {
    throw new Error("expected a single address argument");
  }
  options.address = positional[0] ?? "";
  if (!options.help) {
    if (options.address === "") throw new Error("missing address argument");
    if (!isAddress(options.address)) throw new Error("address must be 0x-prefixed and 20 bytes");
    if (options.maxPolls < 1) throw new Error("--polls must be at least 1");
    if (options.decimals > 18) throw new Error("--decimals must be 18 or less");
    if (options.url === "") throw new Error("--rpc needs a url");
  }
  return options;
}

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`wwatch: ${(error as Error).message}`);
    return 2;
  }
  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  try {
    const deltas = await watch({
      url: options.url,
      address: options.address,
      intervalMs: options.intervalMs,
      maxPolls: options.maxPolls,
      fetcher: (url, address) => fetchBalance({ url, address }),
    });
    for (const delta of deltas) {
      console.log(
        options.json ? toJsonLine(delta) : renderDelta(delta, (wei) => formatWei(wei, options.decimals)),
      );
    }
    return 0;
  } catch (error) {
    console.error(`wwatch: ${(error as Error).message}`);
    return 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
