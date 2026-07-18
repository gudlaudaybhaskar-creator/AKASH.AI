import { Router, type IRouter } from "express";
import healthRouter from "./health";
import lunavisionRouter from "./lunavision";

const router: IRouter = Router();

router.use(healthRouter);
router.use(lunavisionRouter);

export default router;
