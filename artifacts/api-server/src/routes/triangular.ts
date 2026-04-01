import { Router, type IRouter } from "express";
import { scanTriangularArbitrage, getTriangularSummary } from "../lib/triangularArb";
import { getWsStatus } from "../lib/wsEngine";

const router: IRouter = Router();

// GET /api/triangular/scan
router.get("/scan", async (req, res) => {
  try {
    const tradeSize = req.query.tradeSize ? parseFloat(String(req.query.tradeSize)) : 1000;
    const minProfit = req.query.minProfit ? parseFloat(String(req.query.minProfit)) : -5;
    const opportunities = await scanTriangularArbitrage(tradeSize, minProfit);
    res.json(opportunities);
  } catch (err) {
    req.log.error({ err }, "Error scanning triangular arbitrage");
    res.status(500).json({ error: "Failed to scan triangular arbitrage" });
  }
});

// GET /api/triangular/summary
router.get("/summary", async (req, res) => {
  try {
    const opportunities = await scanTriangularArbitrage(1000, -5);
    const summary = getTriangularSummary(opportunities);
    const wsStatus = getWsStatus();
    res.json({ ...summary, wsStatus });
  } catch (err) {
    req.log.error({ err }, "Error getting triangular summary");
    res.status(500).json({ error: "Failed to get triangular summary" });
  }
});

// GET /api/triangular/ws-status
router.get("/ws-status", (_req, res) => {
  res.json(getWsStatus());
});

export default router;
