import { Router, type IRouter } from "express";
import healthRouter from "./health";
import floodRescueRouter from "./flood-rescue";

const router: IRouter = Router();

router.use(healthRouter);
router.use(floodRescueRouter);

export default router;
