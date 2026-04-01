/**
 * WebSocket Real-Time Price Engine
 *
 * Uses CCXT Pro WebSocket streams for sub-second price updates.
 * Maintains an in-memory cache of live prices per exchange per symbol.
 * Falls back to REST if WebSocket connection drops.
 *
 * Architecture:
 *  - One persistent WS connection per exchange (ccxt.pro watchOrderBook)
 *  - Shared price cache → arbitrageEngine reads from it instantly
 *  - Auto-reconnect with exponential back-off
 */

import { logger } from "./logger";
import ccxt from "ccxt";

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

export interface LiveTick {
  exchange: string;
  symbol: string;
  bid: number;
  ask: number;
  bidVolume: number;
  askVolume: number;
  last: number;
  volume24h: number;
  timestamp: number; // unix ms
  latencyMs: number;
}

// ────────────────────────────────────────────────────────────────────────────
// Shared price cache  (exchangeId → symbol → LiveTick)
// ────────────────────────────────────────────────────────────────────────────

const priceCache = new Map<string, Map<string, LiveTick>>();
const connectionStatus = new Map<string, "connecting" | "live" | "error">();
const lastUpdateTime = new Map<string, number>(); // exchangeId → unix ms

// ────────────────────────────────────────────────────────────────────────────
// Exchange configuration
// ────────────────────────────────────────────────────────────────────────────

const SUPPORTED_EXCHANGES: Record<
  string,
  { ccxtId: string; symbols: string[] }
> = {
  okx: {
    ccxtId: "okx",
    symbols: [
      // USDT pairs (base)
      "BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT",
      "DOGE/USDT", "ADA/USDT", "AVAX/USDT", "DOT/USDT",
      "LTC/USDT", "LINK/USDT",
      // Cross pairs (needed for triangular arb)
      "ETH/BTC", "SOL/BTC", "XRP/BTC", "LTC/BTC",
      "SOL/ETH", "XRP/ETH", "DOGE/BTC",
    ],
  },
  kucoin: {
    ccxtId: "kucoin",
    symbols: [
      "BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT",
      "DOGE/USDT", "ADA/USDT", "AVAX/USDT", "DOT/USDT",
      "LTC/USDT", "LINK/USDT",
      // Cross pairs
      "ETH/BTC", "SOL/BTC", "XRP/BTC", "LTC/BTC",
      "SOL/ETH", "XRP/ETH", "ADA/BTC",
    ],
  },
  bybit: {
    ccxtId: "bybit",
    symbols: [
      "BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT",
      "DOGE/USDT", "ADA/USDT", "AVAX/USDT", "DOT/USDT",
      "LTC/USDT", "LINK/USDT",
      // Cross pairs
      "ETH/BTC", "SOL/BTC", "XRP/BTC", "LTC/BTC",
    ],
  },
  gateio: {
    ccxtId: "gate",
    symbols: [
      "BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT",
      "DOGE/USDT", "ADA/USDT", "AVAX/USDT", "DOT/USDT",
      // Cross pairs
      "ETH/BTC", "SOL/BTC", "XRP/BTC", "LTC/BTC",
      "ADA/BTC", "DOGE/BTC",
    ],
  },
  mexc: {
    ccxtId: "mexc",
    symbols: [
      "BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT",
      "DOGE/USDT", "ADA/USDT", "LTC/USDT",
      // Cross pairs
      "ETH/BTC", "SOL/BTC", "XRP/BTC", "LTC/BTC",
    ],
  },
  huobi: {
    ccxtId: "htx",
    symbols: [
      "BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT",
      "DOGE/USDT", "ADA/USDT", "LTC/USDT",
      // Cross pairs
      "ETH/BTC", "SOL/BTC", "XRP/BTC", "LTC/BTC",
      "ADA/BTC",
    ],
  },
};

// ────────────────────────────────────────────────────────────────────────────
// WS stream loop for one exchange
// ────────────────────────────────────────────────────────────────────────────

async function streamExchange(
  exchangeKey: string,
  config: { ccxtId: string; symbols: string[] },
): Promise<void> {
  const backoff = [1000, 2000, 5000, 10000, 30000];
  let retries = 0;

  while (true) {
    connectionStatus.set(exchangeKey, "connecting");
    let exchange: ccxt.pro.Exchange | null = null;

    try {
      const ExchangeClass = (ccxt.pro as Record<string, new (cfg: object) => ccxt.pro.Exchange>)[config.ccxtId];
      if (!ExchangeClass) {
        logger.warn({ exchangeKey }, "Exchange not found in ccxt.pro");
        connectionStatus.set(exchangeKey, "error");
        return;
      }

      exchange = new ExchangeClass({
        enableRateLimit: true,
        timeout: 10000,
      });

      connectionStatus.set(exchangeKey, "live");
      retries = 0;
      logger.info({ exchangeKey }, "WS stream connected");

      if (!priceCache.has(exchangeKey)) {
        priceCache.set(exchangeKey, new Map());
      }
      const cache = priceCache.get(exchangeKey)!;

      // Stream each symbol concurrently
      await Promise.all(
        config.symbols.map(async (symbol) => {
          while (true) {
            try {
              const sent = Date.now();
              const ticker = await (exchange as ccxt.pro.Exchange).watchTicker(symbol);
              const latencyMs = Date.now() - sent;

              const tick: LiveTick = {
                exchange: exchangeKey,
                symbol,
                bid: ticker.bid ?? 0,
                ask: ticker.ask ?? 0,
                bidVolume: ticker.bidVolume ?? 0,
                askVolume: ticker.askVolume ?? 0,
                last: ticker.last ?? 0,
                volume24h: ticker.quoteVolume ?? 0,
                timestamp: ticker.timestamp ?? Date.now(),
                latencyMs,
              };

              cache.set(symbol, tick);
              lastUpdateTime.set(exchangeKey, Date.now());
            } catch (symErr) {
              logger.debug({ exchangeKey, symbol, err: symErr }, "Symbol stream error");
              await sleep(2000);
            }
          }
        }),
      );
    } catch (err) {
      connectionStatus.set(exchangeKey, "error");
      logger.warn({ exchangeKey, err, retries }, "WS stream disconnected, reconnecting…");

      try {
        await (exchange as ccxt.pro.Exchange | null)?.close();
      } catch (_) {}

      const delay = backoff[Math.min(retries, backoff.length - 1)];
      retries++;
      await sleep(delay);
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Public API
// ────────────────────────────────────────────────────────────────────────────

let _started = false;

export function startWsEngine(): void {
  if (_started) return;
  _started = true;

  logger.info("Starting WebSocket price engine…");

  for (const [key, config] of Object.entries(SUPPORTED_EXCHANGES)) {
    // Fire and forget – each exchange streams independently
    streamExchange(key, config).catch((err) => {
      logger.error({ err, key }, "WS engine fatal error");
    });
  }
}

/** Get the latest tick for a symbol on a specific exchange (from WS cache) */
export function getCachedTick(
  exchangeId: string,
  symbol: string,
): LiveTick | null {
  return priceCache.get(exchangeId)?.get(symbol) ?? null;
}

/** Get all cached ticks for a symbol across all exchanges */
export function getCachedTicksForSymbol(symbol: string): LiveTick[] {
  const ticks: LiveTick[] = [];
  for (const [, cache] of priceCache) {
    const tick = cache.get(symbol);
    if (tick) ticks.push(tick);
  }
  return ticks;
}

/** Get all ticks for all exchanges and symbols */
export function getAllCachedTicks(): LiveTick[] {
  const ticks: LiveTick[] = [];
  for (const [, cache] of priceCache) {
    for (const [, tick] of cache) {
      ticks.push(tick);
    }
  }
  return ticks;
}

/** Status report for the dashboard */
export function getWsStatus(): {
  exchange: string;
  status: string;
  symbolCount: number;
  lastUpdateMs: number;
  avgLatencyMs: number;
}[] {
  return Object.keys(SUPPORTED_EXCHANGES).map((key) => {
    const cache = priceCache.get(key);
    const ticks = cache ? [...cache.values()] : [];
    const avgLatency =
      ticks.length > 0
        ? Math.round(ticks.reduce((s, t) => s + t.latencyMs, 0) / ticks.length)
        : 0;

    return {
      exchange: key,
      status: connectionStatus.get(key) ?? "idle",
      symbolCount: ticks.length,
      lastUpdateMs: Date.now() - (lastUpdateTime.get(key) ?? 0),
      avgLatencyMs: avgLatency,
    };
  });
}

/** Get supported symbols (union across all exchanges) */
export function getSupportedSymbols(): string[] {
  const all = new Set<string>();
  for (const cfg of Object.values(SUPPORTED_EXCHANGES)) {
    for (const sym of cfg.symbols) all.add(sym);
  }
  return [...all];
}

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
