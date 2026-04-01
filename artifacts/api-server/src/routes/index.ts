import { Router, type IRouter } from "express";
import healthRouter from "./health";
import ordersRouter from "./orders";
import contributionsRouter from "./contributions";
import paymentsRouter from "./payments";
import dashboardRouter from "./dashboard";
import recommendationsRouter from "./recommendations";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/orders", ordersRouter);
router.use("/orders/:orderId/contributions", contributionsRouter);
router.use("/payments", paymentsRouter);
router.use("/dashboard", dashboardRouter);
router.use("/recommendations", recommendationsRouter);

export default router;
