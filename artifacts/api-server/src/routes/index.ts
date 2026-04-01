import { Router, type IRouter } from "express";
import healthRouter from "./health";
import arbitrageRouter from "./arbitrage";
import exchangesRouter from "./exchanges";
import settingsRouter from "./settings";
import historyRouter from "./history";
import triangularRouter from "./triangular";
import mempoolRouter from "./mempool";
import listingsRouter from "./listings";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/arbitrage", arbitrageRouter);
router.use("/exchanges", exchangesRouter);
router.use("/settings", settingsRouter);
router.use("/history", historyRouter);
router.use("/triangular", triangularRouter);
router.use("/mempool", mempoolRouter);
router.use("/listings", listingsRouter);

export default router;
