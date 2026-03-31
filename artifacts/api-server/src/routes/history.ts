import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { scanHistoryTable, profitHistoryTable } from "@workspace/db/schema";
import { desc } from "drizzle-orm";

const router: IRouter = Router();

// GET /api/history/scans
router.get("/scans", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string ?? "50", 10), 200);
    const rows = await db.select().from(scanHistoryTable).orderBy(desc(scanHistoryTable.scannedAt)).limit(limit);
    res.json(rows.map(r => ({
      id: r.id,
      scannedAt: r.scannedAt?.toISOString(),
      opportunitiesFound: r.opportunitiesFound,
      bestProfit: r.bestProfit,
      symbol: r.symbol,
      duration: r.duration,
    })));
  } catch (err) {
    req.log.error({ err }, "Error getting scan history");
    res.status(500).json({ error: "Failed to get scan history" });
  }
});

// GET /api/history/profit
router.get("/profit", async (req, res) => {
  try {
    const rows = await db.select().from(profitHistoryTable).orderBy(desc(profitHistoryTable.timestamp)).limit(100);
    res.json(rows.reverse().map(r => ({
      timestamp: r.timestamp?.toISOString(),
      bestOpportunityPercent: r.bestOpportunityPercent,
      avgOpportunityPercent: r.avgOpportunityPercent,
      opportunityCount: r.opportunityCount,
    })));
  } catch (err) {
    req.log.error({ err }, "Error getting profit history");
    res.status(500).json({ error: "Failed to get profit history" });
  }
});

export default router;
