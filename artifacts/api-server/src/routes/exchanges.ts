import { Router, type IRouter } from "express";
import { fetchAllPrices, getExchangeStatuses } from "../lib/arbitrageEngine";
import { db } from "@workspace/db";
import { apiKeysTable } from "@workspace/db/schema";

const router: IRouter = Router();

// GET /api/exchanges/status
router.get("/status", async (req, res) => {
  try {
    const statuses = await getExchangeStatuses();
    const keysRows = await db.select().from(apiKeysTable);
    const keysByExchange = Object.fromEntries(keysRows.map(k => [k.exchange, k]));

    const result = statuses.map(s => ({
      name: s.name,
      online: s.online,
      latencyMs: Math.round(s.latencyMs),
      hasApiKey: !!keysByExchange[s.name],
      pairsTracked: s.pairsTracked,
      lastUpdated: s.lastUpdated.toISOString(),
    }));

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error getting exchange statuses");
    res.status(500).json({ error: "Failed to get exchange statuses" });
  }
});

// GET /api/exchanges/prices
router.get("/prices", async (req, res) => {
  try {
    const symbol = req.query.symbol as string | undefined;
    const prices = await fetchAllPrices(symbol ? [symbol] : undefined);

    // Group by symbol
    const bySymbol: Record<string, typeof prices> = {};
    for (const p of prices) {
      if (!bySymbol[p.symbol]) bySymbol[p.symbol] = [];
      bySymbol[p.symbol].push(p);
    }

    const result = Object.entries(bySymbol).map(([sym, symbolPrices]) => {
      let maxSpread = 0;
      const asks = symbolPrices.map(p => p.ask).filter(Boolean);
      const bids = symbolPrices.map(p => p.bid).filter(Boolean);
      if (asks.length > 0 && bids.length > 0) {
        const minAsk = Math.min(...asks);
        const maxBid = Math.max(...bids);
        maxSpread = ((maxBid - minAsk) / minAsk) * 100;
      }

      return {
        symbol: sym,
        prices: symbolPrices.map(p => ({
          exchange: p.exchange,
          bid: p.bid,
          ask: p.ask,
          volume24h: p.volume24h,
        })),
        maxSpreadPercent: Math.round(maxSpread * 10000) / 10000,
        updatedAt: new Date().toISOString(),
      };
    });

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error getting exchange prices");
    res.status(500).json({ error: "Failed to get prices" });
  }
});

export default router;
