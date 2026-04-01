import { Router, type IRouter } from "express";
import { getNewListings, getListingStats } from "../lib/newListingDetector";

const router: IRouter = Router();

// GET /api/listings
router.get("/", (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
  const source = req.query.source ? String(req.query.source) : undefined;
  const sniperOnly = req.query.sniperOnly === "true";

  let listings = getNewListings(limit * 2);
  if (source) {
    listings = listings.filter((l) => l.source === source);
  }
  if (sniperOnly) {
    listings = listings.filter((l) => l.sniperReady);
  }
  res.json(listings.slice(0, limit));
});

// GET /api/listings/stats
router.get("/stats", (_req, res) => {
  res.json(getListingStats());
});

export default router;
