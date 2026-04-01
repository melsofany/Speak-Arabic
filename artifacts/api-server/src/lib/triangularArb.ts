/**
 * Triangular Arbitrage Engine
 *
 * Detects intra-exchange triangular loops:
 *   USDT → A → B → USDT
 *
 * Because all three legs happen on the SAME exchange, there are:
 *   - NO network transfer fees
 *   - NO withdrawal delays
 *   - Execution latency of < 500 ms possible with API keys
 *
 * Profitability formula (after taker fees f₁, f₂, f₃):
 *   profit = (1 - f₁)(1 - f₂)(1 - f₃) × rate₁ × rate₂ × rate₃ - 1
 *
 * We evaluate every valid triangle in the exchange's price cache.
 *
 * References (concepts only, no code copied):
 *   - Triangular arbitrage is a well-known FX & crypto strategy
 *   - Fee-adjusted product-of-rates test: classical finance textbook method
 */

import { getCachedTick, getAllCachedTicks } from "./wsEngine";
import { logger } from "./logger";

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

export interface TriangularOpportunity {
  id: string;
  exchange: string;
  loopPath: string;          // e.g. "USDT → ETH → BTC → USDT"
  leg1Pair: string;          // e.g. "ETH/USDT"
  leg2Pair: string;          // e.g. "BTC/ETH"
  leg3Pair: string;          // e.g. "BTC/USDT"
  leg1Rate: number;
  leg2Rate: number;
  leg3Rate: number;
  grossProfitPercent: number;
  netProfitPercent: number;
  feePercent: number;
  estimatedProfitUsd: number;
  tradeSize: number;
  riskLevel: "low" | "medium" | "high";
  detectedAt: Date;
  expiresInSeconds: number;
}

// ────────────────────────────────────────────────────────────────────────────
// Exchange taker fees (same as arbitrageEngine)
// ────────────────────────────────────────────────────────────────────────────

const EXCHANGE_FEES: Record<string, number> = {
  kucoin: 0.001,
  gateio: 0.002,
  okx: 0.001,
  huobi: 0.002,
  mexc: 0.002,
  bybit: 0.001,
};

// ────────────────────────────────────────────────────────────────────────────
// Triangle definitions (base → quote → bridge → base)
// We test all permutations of known assets
// ────────────────────────────────────────────────────────────────────────────

const BRIDGE_ASSETS = ["BTC", "ETH", "BNB", "SOL", "XRP"];
const BASE_ASSET = "USDT";

/** Build candidate triangles for a given exchange's available symbols */
function buildTriangles(
  availableSymbols: Set<string>,
): Array<{ leg1: string; leg2: string; leg3: string; path: string; dir: [boolean, boolean, boolean] }> {
  const triangles: Array<{
    leg1: string;
    leg2: string;
    leg3: string;
    path: string;
    dir: [boolean, boolean, boolean];
  }> = [];

  for (const A of BRIDGE_ASSETS) {
    for (const B of BRIDGE_ASSETS) {
      if (A === B) continue;

      // Path: USDT → A → B → USDT
      // Leg 1: Buy A with USDT  → pair A/USDT (ask price)
      // Leg 2: Buy B with A     → pair B/A (ask price)  OR  sell A for B via A/B
      // Leg 3: Sell B for USDT  → pair B/USDT (bid price)
      const leg1 = `${A}/${BASE_ASSET}`;
      const leg2a = `${B}/${A}`;
      const leg2b = `${A}/${B}`;
      const leg3 = `${B}/${BASE_ASSET}`;

      if (!availableSymbols.has(leg1)) continue;
      if (!availableSymbols.has(leg3)) continue;

      if (availableSymbols.has(leg2a)) {
        triangles.push({
          leg1,
          leg2: leg2a,
          leg3,
          path: `${BASE_ASSET} → ${A} → ${B} → ${BASE_ASSET}`,
          dir: [true, true, false], // true=buy(ask), false=sell(bid)
        });
      }
      if (availableSymbols.has(leg2b)) {
        triangles.push({
          leg1,
          leg2: leg2b,
          leg3,
          path: `${BASE_ASSET} → ${A} → ${B} → ${BASE_ASSET} (via ${A}/${B})`,
          dir: [true, false, false],
        });
      }
    }
  }

  return triangles;
}

// ────────────────────────────────────────────────────────────────────────────
// Core scan
// ────────────────────────────────────────────────────────────────────────────

export async function scanTriangularArbitrage(
  tradeSize = 1000,
  minNetProfitPercent = -5,
): Promise<TriangularOpportunity[]> {
  const allTicks = getAllCachedTicks();
  if (allTicks.length === 0) {
    logger.debug("No WS ticks available for triangular scan");
    return [];
  }

  // Group ticks by exchange
  const byExchange = new Map<string, Map<string, { bid: number; ask: number }>>();
  for (const tick of allTicks) {
    if (!byExchange.has(tick.exchange)) byExchange.set(tick.exchange, new Map());
    byExchange.get(tick.exchange)!.set(tick.symbol, { bid: tick.bid, ask: tick.ask });
  }

  const results: TriangularOpportunity[] = [];

  for (const [exchangeId, symbolMap] of byExchange) {
    const fee = EXCHANGE_FEES[exchangeId] ?? 0.002;
    const availableSymbols = new Set(symbolMap.keys());
    const triangles = buildTriangles(availableSymbols);

    for (const tri of triangles) {
      const t1 = symbolMap.get(tri.leg1);
      const t2 = symbolMap.get(tri.leg2);
      const t3 = symbolMap.get(tri.leg3);
      if (!t1 || !t2 || !t3) continue;
      if (!t1.ask || !t2.ask || !t2.bid || !t3.bid) continue;

      // ── Rate calculation ──────────────────────────────────────────────────
      // Leg 1: USDT → A  (buy A at ask price)
      //   We spend 1 USDT, get (1 / ask1) units of A
      const rate1 = 1 / t1.ask;

      // Leg 2: A → B
      //   If B/A pair: buy B with A at ask2 → get (1 / ask2) units of B per A
      //   If A/B pair: sell A for B at bid2 → get bid2 units of B per A
      const rate2 = tri.dir[1] ? (1 / t2.ask) : t2.bid;

      // Leg 3: B → USDT  (sell B at bid price)
      //   We sell 1 B, get bid3 USDT
      const rate3 = t3.bid;

      // ── Fee-adjusted product ──────────────────────────────────────────────
      const grossProduct = rate1 * rate2 * rate3;
      const feeMultiplier = (1 - fee) ** 3;
      const netProduct = grossProduct * feeMultiplier;

      const grossProfitPercent = (grossProduct - 1) * 100;
      const netProfitPercent = (netProduct - 1) * 100;

      if (netProfitPercent < minNetProfitPercent) continue;

      const estimatedProfitUsd = (netProduct - 1) * tradeSize;

      const riskLevel: "low" | "medium" | "high" =
        netProfitPercent > 0.5
          ? "low"
          : netProfitPercent > 0
          ? "medium"
          : "high";

      results.push({
        id: `tri-${exchangeId}-${tri.leg1}-${tri.leg2}-${tri.leg3}-${Date.now()}`,
        exchange: exchangeId,
        loopPath: tri.path,
        leg1Pair: tri.leg1,
        leg2Pair: tri.leg2,
        leg3Pair: tri.leg3,
        leg1Rate: rate1,
        leg2Rate: rate2,
        leg3Rate: rate3,
        grossProfitPercent: Math.round(grossProfitPercent * 10000) / 10000,
        netProfitPercent: Math.round(netProfitPercent * 10000) / 10000,
        feePercent: Math.round(fee * 3 * 10000) / 100,
        estimatedProfitUsd: Math.round(estimatedProfitUsd * 100) / 100,
        tradeSize,
        riskLevel,
        detectedAt: new Date(),
        expiresInSeconds: 15,
      });
    }
  }

  // Sort by net profit descending
  results.sort((a, b) => b.netProfitPercent - a.netProfitPercent);
  return results;
}

/** Summary stats for the triangular arb dashboard widget */
export function getTriangularSummary(opps: TriangularOpportunity[]) {
  const profitable = opps.filter((o) => o.netProfitPercent > 0);
  return {
    total: opps.length,
    profitable: profitable.length,
    best: opps[0] ?? null,
    avgNetProfit:
      profitable.length > 0
        ? Math.round(
            (profitable.reduce((s, o) => s + o.netProfitPercent, 0) /
              profitable.length) *
              10000,
          ) / 10000
        : 0,
  };
}
