import { Router, type IRouter } from "express";
import { getMempoolEvents, getMempoolStats } from "../lib/mempoolMonitor";

const router: IRouter = Router();

// GET /api/mempool/events
router.get("/events", (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
  const type = req.query.type ? String(req.query.type) : undefined;

  let events = getMempoolEvents(limit);
  if (type) {
    events = events.filter((e) => e.type === type);
  }
  res.json(events);
});

// GET /api/mempool/stats
router.get("/stats", (_req, res) => {
  res.json(getMempoolStats());
});

export default router;
