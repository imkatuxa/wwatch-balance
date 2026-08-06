import { request } from "node:http";

export interface BalanceSample {
  address: string;
  wei: bigint;
  observedAt: number;
}

export type BalanceFetcher = (url: string, address: string) => Promise<BalanceSample>;

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const QUANTITY_RE = /^0x[0-9a-fA-F]{1,64}$/;

export function isAddress(value: string): boolean {
  return ADDRESS_RE.test(value);
}

export function parseQuantity(value: unknown, label: string): bigint {
  if (typeof value !== "string" || !QUANTITY_RE.test(value)) {
    throw new Error(`invalid ${label} quantity: ${String(value)}`);
  }
  return BigInt(value);
}

export function formatWei(wei: bigint, decimals = 4): string {
  const negative = wei < 0n;
  const magnitude = negative ? -wei : wei;
  const base = 10n ** 18n;
  const whole = magnitude / base;
  const fraction = magnitude % base;
  const digits = fraction.toString().padStart(18, "0").slice(0, decimals);
  const prefix = negative ? "-" : "";
  return decimals > 0 ? `${prefix}${whole}.${digits}` : `${prefix}${whole}`;
}

function post(url: string, payload: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const req = request(
      {
        hostname: target.hostname,
        port: target.port === "" ? 80 : Number(target.port),
        path: `${target.pathname}${target.search}`,
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(payload),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error("rpc request timed out"));
    });
    req.on("error", reject);
    req.end(payload);
  });
}

export interface RpcRequest {
  url: string;
  address: string;
  timeoutMs?: number;
}

interface RpcEnvelope {
  result?: unknown;
  error?: { message?: string } | null;
}

export async function fetchBalance(options: RpcRequest): Promise<BalanceSample> {
  const payload = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "eth_getBalance",
    params: [options.address, "latest"],
  });
  const raw = await post(options.url, payload, options.timeoutMs ?? 4000);
  let parsed: RpcEnvelope;
  try {
    parsed = JSON.parse(raw) as RpcEnvelope;
  } catch {
    throw new Error("rpc endpoint returned a non-json payload");
  }
  if (parsed.error !== undefined && parsed.error !== null) {
    throw new Error(`rpc error: ${parsed.error.message ?? "unknown"}`);
  }
  return {
    address: options.address,
    wei: parseQuantity(parsed.result, "balance"),
    observedAt: Date.now(),
  };
}
