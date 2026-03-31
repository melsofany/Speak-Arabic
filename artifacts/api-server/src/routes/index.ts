import { Router, type IRouter } from "express";
import healthRouter from "./health";
import arbitrageRouter from "./arbitrage";
import exchangesRouter from "./exchanges";
import settingsRouter from "./settings";
import historyRouter from "./history";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/arbitrage", arbitrageRouter);
router.use("/exchanges", exchangesRouter);
router.use("/settings", settingsRouter);
router.use("/history", historyRouter);

export default router;
