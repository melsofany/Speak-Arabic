import { Router, type IRouter } from "express";
import { scanArbitrageOpportunities, fetchAllPrices, getExchangeStatuses } from "../lib/arbitrageEngine";
import { db } from "@workspace/db";
import { scanHistoryTable, profitHistoryTable } from "@workspace/db/schema";
import { desc } from "drizzle-orm";
import { randomUUID } from "crypto";

const router: IRouter = Router();

// GET /api/arbitrage/scan
router.get("/scan", async (req, res) => {
  try {
    const settings = await getSettingsFromDb();
    // Show all positive-spread opportunities (even small ones), let UI filter
    const opportunities = await scanArbitrageOpportunities(-99);

    // Record scan in history
    const bestProfit = opportunities[0]?.netProfitPercent ?? 0;
    const bestSymbol = opportunities[0]?.symbol ?? null;

    await db.insert(scanHistoryTable).values({
      id: randomUUID(),
      opportunitiesFound: opportunities.length,
      bestProfit,
      symbol: bestSymbol,
      duration: 0,
    }).catch(() => {});

    // Record profit history point
    const avg = opportunities.length > 0
      ? opportunities.reduce((s, o) => s + o.netProfitPercent, 0) / opportunities.length
      : 0;

    await db.insert(profitHistoryTable).values({
      bestOpportunityPercent: bestProfit,
      avgOpportunityPercent: Math.round(avg * 10000) / 10000,
      opportunityCount: opportunities.length,
    }).catch(() => {});

    res.json(opportunities);
  } catch (err) {
    req.log.error({ err }, "Error scanning arbitrage opportunities");
    res.status(500).json({ error: "Failed to scan arbitrage opportunities" });
  }
});

// GET /api/arbitrage/summary
router.get("/summary", async (req, res) => {
  try {
    const start = Date.now();
    const settings = await getSettingsFromDb();
    const opportunities = await scanArbitrageOpportunities(settings.minProfitPercent);

    const profitable = opportunities.filter(o => o.netProfitPercent > 0);
    const best = opportunities[0];

    // Count online exchanges
    const statuses = await getExchangeStatuses();
    const exchangesOnline = statuses.filter(s => s.online).length;

    res.json({
      totalOpportunities: opportunities.length,
      profitableOpportunities: profitable.length,
      avgNetProfit: profitable.length > 0
        ? Math.round((profitable.reduce((s, o) => s + o.netProfitPercent, 0) / profitable.length) * 10000) / 10000
        : 0,
      bestNetProfit: best?.netProfitPercent ?? 0,
      bestSymbol: best?.symbol ?? null,
      totalVolumeUsd: 0,
      lastScanAt: new Date().toISOString(),
      scanDurationMs: Date.now() - start,
      exchangesOnline,
    });
  } catch (err) {
    req.log.error({ err }, "Error getting arbitrage summary");
    res.status(500).json({ error: "Failed to get summary" });
  }
});

// GET /api/arbitrage/top
router.get("/top", async (req, res) => {
  try {
    const settings = await getSettingsFromDb();
    const opportunities = await scanArbitrageOpportunities(settings.minProfitPercent);
    res.json(opportunities.slice(0, 5));
  } catch (err) {
    req.log.error({ err }, "Error getting top opportunities");
    res.status(500).json({ error: "Failed to get top opportunities" });
  }
});

// Helper
async function getSettingsFromDb() {
  const { userSettingsTable } = await import("@workspace/db/schema");
  const rows = await db.select().from(userSettingsTable).limit(1);
  return rows[0] ?? { minProfitPercent: 0, minLiquidityScore: 0, maxSlippagePercent: 5 };
}

export default router;
