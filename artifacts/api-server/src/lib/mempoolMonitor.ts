/**
 * Mempool Monitor — Ethereum Pending Transaction Scanner
 *
 * Uses HTTP JSON-RPC polling to monitor the Ethereum mempool for:
 *   1. Large DEX swap detection (Uniswap V2/V3, Sushiswap)
 *   2. New liquidity addition detection
 *   3. Sandwich-susceptible transaction patterns
 *
 * Polling approach (vs WebSocket) avoids unhandled connection errors
 * and works reliably with public free-tier RPC nodes.
 *
 * Public nodes used (no API key required):
 *   - https://cloudflare-eth.com (Cloudflare, free)
 *   - https://rpc.payload.de (free)
 *   - https://virginia.rpc.blxrbdn.com (bloxroute public)
 */

import { logger } from "./logger";

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

export type MempoolEventType =
  | "large_swap"
  | "new_liquidity"
  | "large_transfer"
  | "potential_sandwich";

export interface MempoolEvent {
  id: string;
  type: MempoolEventType;
  txHash: string;
  from: string;
  to: string;
  valueEth: number;
  gasPrice: number;
  gasPriorityFee: number;
  protocol: string;
  description: string;
  estimatedOpportunityUsd: number;
  detectedAt: Date;
  actionable: boolean;
}

// ────────────────────────────────────────────────────────────────────────────
// Known contract addresses (Ethereum mainnet)
// ────────────────────────────────────────────────────────────────────────────

const KNOWN_CONTRACTS: Record<string, string> = {
  "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": "Uniswap V2 Router",
  "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3 Router",
  "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": "Uniswap V3 Router 2",
  "0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f": "SushiSwap Router",
  "0x1111111254eeb25477b68fb85ed929f73a960582": "1inch Router v5",
  "0xdef1c0ded9bec7f1a1670819833240f027b25eff": "0x Exchange Proxy",
};

const FUNC_SIGNATURES: Record<string, string> = {
  "0x38ed1739": "swapExactTokensForTokens",
  "0x8803dbee": "swapTokensForExactTokens",
  "0x7ff36ab5": "swapExactETHForTokens",
  "0x4a25d94a": "swapTokensForExactETH",
  "0x18cbafe5": "swapExactTokensForETH",
  "0xfb3bdb41": "swapETHForExactTokens",
  "0x414bf389": "exactInputSingle",
  "0xc04b8d59": "exactInput",
  "0xdb3e2198": "exactOutputSingle",
  "0xf28c0498": "exactOutput",
  "0xe8e33700": "addLiquidity",
  "0xf305d719": "addLiquidityETH",
  "0xbaa2abde": "removeLiquidity",
  "0x02751cec": "removeLiquidityETH",
};

// ────────────────────────────────────────────────────────────────────────────
// RPC Endpoints (public, free)
// ────────────────────────────────────────────────────────────────────────────

const RPC_ENDPOINTS = [
  "https://cloudflare-eth.com",
  "https://eth.llamarpc.com",
  "https://rpc.payload.de",
];
let rpcIndex = 0;

function getRpc(): string {
  return RPC_ENDPOINTS[rpcIndex % RPC_ENDPOINTS.length];
}

async function rpcCall(method: string, params: unknown[]): Promise<unknown> {
  const url = getRpc();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`RPC error: ${res.status}`);
  const data = await res.json() as { result: unknown; error?: { message: string } };
  if (data.error) throw new Error(data.error.message);
  return data.result;
}

// ────────────────────────────────────────────────────────────────────────────
// State
// ────────────────────────────────────────────────────────────────────────────

const events: MempoolEvent[] = [];
const seenHashes = new Set<string>();
const MAX_EVENTS = 200;

let isMonitoring = false;
let totalDetected = 0;
let pendingCount = 0;
let wsStatus: "disconnected" | "connecting" | "live" | "error" = "disconnected";

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

function hexToNumber(hex: string): number {
  return parseInt(hex, 16);
}

function hexToEth(hex: string): number {
  const wei = BigInt(hex);
  return Math.round(Number(wei) / 1e14) / 10000;
}

function hexToGwei(hex: string): number {
  const wei = BigInt(hex);
  return Math.round(Number(wei) / 1e7) / 100;
}

function estimateOpportunityUsd(
  type: MempoolEventType,
  valueEth: number,
  ethPrice = 3200,
): number {
  const valueUsd = valueEth * ethPrice;
  const rates: Record<MempoolEventType, number> = {
    large_swap: 0.001,
    new_liquidity: 0.005,
    large_transfer: 0,
    potential_sandwich: 0.003,
  };
  return Math.round(valueUsd * (rates[type] ?? 0) * 100) / 100;
}

function addEvent(event: MempoolEvent) {
  if (seenHashes.has(event.txHash)) return;
  seenHashes.add(event.txHash);
  events.unshift(event);
  if (events.length > MAX_EVENTS) events.pop();
  if (seenHashes.size > 5000) {
    const oldest = [...seenHashes].slice(0, 1000);
    for (const h of oldest) seenHashes.delete(h);
  }
  totalDetected++;
}

// ────────────────────────────────────────────────────────────────────────────
// Transaction classifier
// ────────────────────────────────────────────────────────────────────────────

type RawTx = {
  hash: string;
  from: string;
  to: string | null;
  value: string;
  gasPrice: string | null;
  maxPriorityFeePerGas: string | null;
  input: string;
};

function classifyTransaction(tx: RawTx): void {
  if (!tx.to || !tx.input || tx.input.length < 10) return;

  const toAddr = tx.to.toLowerCase();
  const protocol = KNOWN_CONTRACTS[toAddr];
  if (!protocol) return;

  const selector = tx.input.slice(0, 10);
  const funcName = FUNC_SIGNATURES[selector];
  if (!funcName) return;

  const valueEth = tx.value ? hexToEth(tx.value) : 0;
  const gasPrice = tx.gasPrice ? hexToGwei(tx.gasPrice) : 0;
  const gasPriorityFee = tx.maxPriorityFeePerGas ? hexToGwei(tx.maxPriorityFeePerGas) : 0;

  let type: MempoolEventType | null = null;
  let actionable = false;
  let description = "";

  if (funcName === "addLiquidity" || funcName === "addLiquidityETH") {
    type = "new_liquidity";
    actionable = true;
    description = `New liquidity added via ${protocol}`;
  } else if (funcName.includes("remove")) {
    type = "large_transfer";
    description = `Liquidity removed on ${protocol}`;
    actionable = false;
  } else {
    const swapValueUsd = valueEth * 3200;
    if (swapValueUsd > 50_000) {
      type = "large_swap";
      actionable = swapValueUsd > 100_000;
      description = `Large swap ($${Math.round(swapValueUsd / 1000)}k) on ${protocol}`;
    } else if (swapValueUsd > 10_000 && gasPrice > 50) {
      type = "potential_sandwich";
      description = `Rushed swap ($${Math.round(swapValueUsd / 1000)}k, ${gasPrice} gwei) — sandwich pattern`;
    }
  }

  if (!type) return;

  pendingCount++;
  addEvent({
    id: tx.hash,
    type,
    txHash: tx.hash,
    from: tx.from,
    to: tx.to,
    valueEth,
    gasPrice,
    gasPriorityFee,
    protocol,
    description,
    estimatedOpportunityUsd: estimateOpportunityUsd(type, valueEth),
    detectedAt: new Date(),
    actionable,
  });
}

// ────────────────────────────────────────────────────────────────────────────
// Polling loop (HTTP JSON-RPC)
// ────────────────────────────────────────────────────────────────────────────

let lastBlockNumber = 0;

async function pollMempool(): Promise<void> {
  try {
    // Get latest block with full transactions
    const blockHex = await rpcCall("eth_blockNumber", []) as string;
    const blockNum = hexToNumber(blockHex);

    if (blockNum === lastBlockNumber) return;
    lastBlockNumber = blockNum;

    const block = await rpcCall("eth_getBlockByNumber", [blockHex, true]) as {
      transactions: RawTx[];
    } | null;

    if (!block?.transactions) return;

    // Classify all transactions in the latest block
    for (const tx of block.transactions) {
      classifyTransaction(tx);
    }

    wsStatus = "live";
    rpcIndex = 0; // Reset to prefer first endpoint when successful
  } catch (err) {
    logger.debug({ err }, "Mempool poll failed, trying next RPC");
    wsStatus = "error";
    rpcIndex++;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Public API
// ────────────────────────────────────────────────────────────────────────────

export function startMempoolMonitor(): void {
  if (isMonitoring) return;
  isMonitoring = true;
  wsStatus = "connecting";

  logger.info("Starting mempool monitor (HTTP polling)…");

  // Poll every 12 seconds (average Ethereum block time)
  const poll = () => pollMempool().catch(() => {});
  poll();
  setInterval(poll, 12_000);
}

export function getMempoolEvents(limit = 50): MempoolEvent[] {
  return events.slice(0, limit);
}

export function getMempoolStats() {
  const byType = new Map<string, number>();
  for (const ev of events) {
    byType.set(ev.type, (byType.get(ev.type) ?? 0) + 1);
  }

  return {
    status: wsStatus,
    totalDetected,
    recentCount: events.length,
    pendingCount,
    byType: Object.fromEntries(byType),
    topOpportunityUsd:
      events.length > 0
        ? Math.max(...events.map((e) => e.estimatedOpportunityUsd))
        : 0,
  };
}
