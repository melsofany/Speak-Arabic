/**
 * New Listing Detector — CEX & DEX Token Sniper Engine
 *
 * Monitors multiple sources for new token listings:
 *
 *   CEX Sources:
 *     1. OKX  — GET /api/v5/public/instruments (new instruments)
 *     2. KuCoin — GET /api/v2/symbols (new symbols)
 *     3. MEXC — GET /api/v3/exchangeInfo (new symbols)
 *     4. Bybit — GET /v5/market/instruments-info (new instruments)
 *     5. Gate.io — GET /api/v4/spot/currency_pairs (new pairs)
 *
 *   DEX Sources (Ethereum):
 *     - Uniswap V2 Factory PairCreated events (via ethers.js polling)
 *     - Uniswap V3 Factory PoolCreated events
 *
 * Strategy:
 *   - Poll CEX symbol lists every 30s, diff against known list
 *   - If a new symbol appears → flag it as a new listing opportunity
 *   - Monitor liquidity added to the new pair
 *   - For DEX: detect PairCreated events → first-mover advantage
 *
 * Sniper logic:
 *   After a new listing is detected on CEX, the bot can:
 *   1. Wait for trading to open (listTime from OKX)
 *   2. Place a limit buy the moment the market opens
 *   3. Set a take-profit and stop-loss immediately
 */

import { logger } from "./logger";
import { ethers } from "ethers";

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

export type ListingSource =
  | "OKX"
  | "KuCoin"
  | "MEXC"
  | "Bybit"
  | "Gate.io"
  | "Uniswap V2"
  | "Uniswap V3";

export interface NewListing {
  id: string;
  source: ListingSource;
  symbol: string;
  baseCurrency: string;
  quoteCurrency: string;
  listingTime: Date | null;   // When trading opens (if known)
  announcedAt: Date;
  minutesUntilListing: number | null;
  pairAddress?: string;       // For DEX listings
  initialLiquidityEth?: number;
  status: "announced" | "pre_listing" | "just_listed" | "trading";
  sniperReady: boolean;       // True if we're within 5 min of listing
  notes: string;
}

// ────────────────────────────────────────────────────────────────────────────
// State
// ────────────────────────────────────────────────────────────────────────────

const detectedListings: NewListing[] = [];
const knownSymbols = new Map<string, Set<string>>(); // source → known symbols
const MAX_LISTINGS = 100;
let isRunning = false;
let totalFound = 0;

// Uniswap V2 Factory ABI (only PairCreated event we need)
const UNI_V2_FACTORY_ABI = [
  "event PairCreated(address indexed token0, address indexed token1, address pair, uint)",
];

// Uniswap V3 Factory ABI (only PoolCreated event)
const UNI_V3_FACTORY_ABI = [
  "event PoolCreated(address indexed token0, address indexed token1, uint24 indexed fee, int24 tickSpacing, address pool)",
];

const UNI_V2_FACTORY = "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6F";
const UNI_V3_FACTORY = "0x1F98431c8aD98523631AE4a59f267346ea31F984";

// ────────────────────────────────────────────────────────────────────────────
// CEX Scanners
// ────────────────────────────────────────────────────────────────────────────

async function scanOkx(): Promise<void> {
  try {
    const res = await fetch(
      "https://www.okx.com/api/v5/public/instruments?instType=SPOT",
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return;
    const data = await res.json() as {
      data: Array<{ instId: string; baseCcy: string; quoteCcy: string; listTime: string; state: string }>;
    };

    const source = "OKX" as ListingSource;
    if (!knownSymbols.has(source)) {
      // First run — seed known symbols, don't alert
      knownSymbols.set(source, new Set(data.data.map((d) => d.instId)));
      return;
    }

    const known = knownSymbols.get(source)!;
    const now = Date.now();
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;

    for (const inst of data.data) {
      if (known.has(inst.instId)) continue;
      known.add(inst.instId);

      const listMs = parseInt(inst.listTime, 10);
      const listingTime = isNaN(listMs) ? null : new Date(listMs);
      const minutesUntilListing =
        listingTime ? Math.round((listMs - now) / 60000) : null;

      // Only alert for upcoming listings (not ancient ones)
      if (listingTime && listMs < now - oneWeekMs) continue;

      addListing({
        id: `OKX-${inst.instId}-${Date.now()}`,
        source,
        symbol: inst.instId.replace("-", "/"),
        baseCurrency: inst.baseCcy,
        quoteCurrency: inst.quoteCcy,
        listingTime,
        announcedAt: new Date(),
        minutesUntilListing,
        status:
          minutesUntilListing !== null && minutesUntilListing <= 0
            ? "just_listed"
            : "announced",
        sniperReady: minutesUntilListing !== null && minutesUntilListing <= 5 && minutesUntilListing > 0,
        notes: `OKX state: ${inst.state}`,
      });
    }
  } catch (err) {
    logger.debug({ err }, "OKX listing scan failed");
  }
}

async function scanKucoin(): Promise<void> {
  try {
    const res = await fetch(
      "https://api.kucoin.com/api/v2/symbols",
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return;
    const data = await res.json() as {
      data: Array<{ symbol: string; baseCurrency: string; quoteCurrency: string; isMarginEnabled: boolean; enableTrading: boolean }>;
    };

    const source = "KuCoin" as ListingSource;
    if (!knownSymbols.has(source)) {
      knownSymbols.set(source, new Set(data.data.map((d) => d.symbol)));
      return;
    }

    const known = knownSymbols.get(source)!;
    for (const sym of data.data) {
      if (known.has(sym.symbol)) continue;
      known.add(sym.symbol);

      addListing({
        id: `KuCoin-${sym.symbol}-${Date.now()}`,
        source,
        symbol: sym.symbol.replace("-", "/"),
        baseCurrency: sym.baseCurrency,
        quoteCurrency: sym.quoteCurrency,
        listingTime: null,
        announcedAt: new Date(),
        minutesUntilListing: null,
        status: "just_listed",
        sniperReady: sym.enableTrading,
        notes: `Trading enabled: ${sym.enableTrading}`,
      });
    }
  } catch (err) {
    logger.debug({ err }, "KuCoin listing scan failed");
  }
}

async function scanMexc(): Promise<void> {
  try {
    const res = await fetch(
      "https://api.mexc.com/api/v3/exchangeInfo",
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return;
    const data = await res.json() as {
      symbols: Array<{ symbol: string; baseAsset: string; quoteAsset: string; status: string }>;
    };

    const source = "MEXC" as ListingSource;
    if (!knownSymbols.has(source)) {
      knownSymbols.set(source, new Set(data.symbols.map((d) => d.symbol)));
      return;
    }

    const known = knownSymbols.get(source)!;
    for (const sym of data.symbols) {
      if (known.has(sym.symbol)) continue;
      known.add(sym.symbol);

      addListing({
        id: `MEXC-${sym.symbol}-${Date.now()}`,
        source,
        symbol: `${sym.baseAsset}/${sym.quoteAsset}`,
        baseCurrency: sym.baseAsset,
        quoteCurrency: sym.quoteAsset,
        listingTime: null,
        announcedAt: new Date(),
        minutesUntilListing: null,
        status: "just_listed",
        sniperReady: sym.status === "ENABLED",
        notes: `MEXC status: ${sym.status}`,
      });
    }
  } catch (err) {
    logger.debug({ err }, "MEXC listing scan failed");
  }
}

async function scanBybit(): Promise<void> {
  try {
    const res = await fetch(
      "https://api.bybit.com/v5/market/instruments-info?category=spot&limit=1000",
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return;
    const data = await res.json() as {
      result: { list: Array<{ symbol: string; baseCoin: string; quoteCoin: string; status: string; launchTime: string }> };
    };

    const source = "Bybit" as ListingSource;
    const list = data.result?.list ?? [];
    if (!knownSymbols.has(source)) {
      knownSymbols.set(source, new Set(list.map((d) => d.symbol)));
      return;
    }

    const known = knownSymbols.get(source)!;
    const now = Date.now();
    for (const sym of list) {
      if (known.has(sym.symbol)) continue;
      known.add(sym.symbol);

      const launchMs = parseInt(sym.launchTime, 10);
      const listingTime = isNaN(launchMs) ? null : new Date(launchMs);

      addListing({
        id: `Bybit-${sym.symbol}-${Date.now()}`,
        source,
        symbol: `${sym.baseCoin}/${sym.quoteCoin}`,
        baseCurrency: sym.baseCoin,
        quoteCurrency: sym.quoteCoin,
        listingTime,
        announcedAt: new Date(),
        minutesUntilListing: listingTime ? Math.round((launchMs - now) / 60000) : null,
        status: "announced",
        sniperReady: false,
        notes: `Bybit status: ${sym.status}`,
      });
    }
  } catch (err) {
    logger.debug({ err }, "Bybit listing scan failed");
  }
}

async function scanGateio(): Promise<void> {
  try {
    const res = await fetch(
      "https://api.gateio.ws/api/v4/spot/currency_pairs",
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return;
    const data = await res.json() as Array<{
      id: string;
      base: string;
      quote: string;
      trade_status: string;
    }>;

    const source = "Gate.io" as ListingSource;
    if (!knownSymbols.has(source)) {
      knownSymbols.set(source, new Set(data.map((d) => d.id)));
      return;
    }

    const known = knownSymbols.get(source)!;
    for (const pair of data) {
      if (known.has(pair.id)) continue;
      known.add(pair.id);

      addListing({
        id: `Gateio-${pair.id}-${Date.now()}`,
        source,
        symbol: `${pair.base}/${pair.quote}`,
        baseCurrency: pair.base,
        quoteCurrency: pair.quote,
        listingTime: null,
        announcedAt: new Date(),
        minutesUntilListing: null,
        status: pair.trade_status === "tradable" ? "just_listed" : "announced",
        sniperReady: pair.trade_status === "tradable",
        notes: `Gate.io trade status: ${pair.trade_status}`,
      });
    }
  } catch (err) {
    logger.debug({ err }, "Gate.io listing scan failed");
  }
}

// ────────────────────────────────────────────────────────────────────────────
// DEX Scanner (Uniswap V2 & V3 via ethers.js polling)
// ────────────────────────────────────────────────────────────────────────────

async function startDexScanner(): Promise<void> {
  try {
    const rpcUrl = "https://rpc.ankr.com/eth";
    const provider = new ethers.JsonRpcProvider(rpcUrl, undefined, {
      staticNetwork: ethers.Network.from(1),
    });

    const v2Factory = new ethers.Contract(UNI_V2_FACTORY, UNI_V2_FACTORY_ABI, provider);
    const v3Factory = new ethers.Contract(UNI_V3_FACTORY, UNI_V3_FACTORY_ABI, provider);

    // Poll for new pairs every 60 seconds (to avoid rate limits)
    let lastV2Block = await provider.getBlockNumber();
    let lastV3Block = lastV2Block;

    const pollDex = async () => {
      try {
        const currentBlock = await provider.getBlockNumber();

        // V2 pairs
        const v2Events = await v2Factory.queryFilter(
          v2Factory.filters.PairCreated(),
          Math.max(lastV2Block - 50, currentBlock - 200),
          currentBlock,
        );
        lastV2Block = currentBlock;

        for (const ev of v2Events) {
          if (!("args" in ev)) continue;
          const [token0, token1, pair] = ev.args;
          addListing({
            id: `UniV2-${pair}-${Date.now()}`,
            source: "Uniswap V2",
            symbol: `${String(token0).slice(0, 6)}…/${String(token1).slice(0, 6)}…`,
            baseCurrency: String(token0),
            quoteCurrency: String(token1),
            listingTime: null,
            announcedAt: new Date(),
            minutesUntilListing: 0,
            pairAddress: String(pair),
            status: "just_listed",
            sniperReady: true,
            notes: `New Uniswap V2 pair deployed at block ${ev.blockNumber}`,
          });
        }

        // V3 pools
        const v3Events = await v3Factory.queryFilter(
          v3Factory.filters.PoolCreated(),
          Math.max(lastV3Block - 50, currentBlock - 200),
          currentBlock,
        );
        lastV3Block = currentBlock;

        for (const ev of v3Events) {
          if (!("args" in ev)) continue;
          const [token0, token1, fee, , pool] = ev.args;
          addListing({
            id: `UniV3-${pool}-${Date.now()}`,
            source: "Uniswap V3",
            symbol: `${String(token0).slice(0, 6)}…/${String(token1).slice(0, 6)}…`,
            baseCurrency: String(token0),
            quoteCurrency: String(token1),
            listingTime: null,
            announcedAt: new Date(),
            minutesUntilListing: 0,
            pairAddress: String(pool),
            status: "just_listed",
            sniperReady: true,
            notes: `New Uniswap V3 pool (fee ${Number(fee) / 10000}%) at block ${ev.blockNumber}`,
          });
        }
      } catch (err) {
        logger.debug({ err }, "DEX scanner poll failed");
      }
    };

    // Run immediately then every 60s
    await pollDex();
    setInterval(pollDex, 60_000);

    logger.info("DEX listing scanner started (Uniswap V2 + V3)");
  } catch (err) {
    logger.warn({ err }, "DEX scanner startup failed");
  }
}

// ────────────────────────────────────────────────────────────────────────────
// State helpers
// ────────────────────────────────────────────────────────────────────────────

function addListing(listing: NewListing) {
  detectedListings.unshift(listing);
  if (detectedListings.length > MAX_LISTINGS) detectedListings.pop();
  totalFound++;
  logger.info(
    { source: listing.source, symbol: listing.symbol, sniperReady: listing.sniperReady },
    "New listing detected",
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Public API
// ────────────────────────────────────────────────────────────────────────────

export function startNewListingDetector(): void {
  if (isRunning) return;
  isRunning = true;

  logger.info("Starting new listing detector (CEX + DEX)…");

  // Seed known symbol lists first (initial scan, no alerts)
  const runCexScanners = async () => {
    await Promise.allSettled([
      scanOkx(),
      scanKucoin(),
      scanMexc(),
      scanBybit(),
      scanGateio(),
    ]);
  };

  // Initial seed run
  runCexScanners().then(() => {
    logger.info("CEX symbol lists seeded. Now monitoring for new listings…");
    // Subsequent runs — will diff against known list
    setInterval(runCexScanners, 30_000);
  });

  // DEX scanner (non-blocking)
  startDexScanner().catch(() => {});
}

export function getNewListings(limit = 50): NewListing[] {
  return detectedListings.slice(0, limit);
}

export function getListingStats() {
  const bySource = new Map<string, number>();
  for (const l of detectedListings) {
    bySource.set(l.source, (bySource.get(l.source) ?? 0) + 1);
  }

  const sniperReady = detectedListings.filter((l) => l.sniperReady);
  const upcoming = detectedListings.filter(
    (l) =>
      l.minutesUntilListing !== null &&
      l.minutesUntilListing > 0 &&
      l.minutesUntilListing <= 60,
  );

  return {
    totalFound,
    recentCount: detectedListings.length,
    sniperReadyCount: sniperReady.length,
    upcomingCount: upcoming.length,
    bySource: Object.fromEntries(bySource),
    latestListing: detectedListings[0] ?? null,
  };
}
