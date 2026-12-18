
import { Router } from "express";
import {
  handleCreatePayment,
  handleGetPayment,
} from "../controllers/payment.controller.js";
import { authenticateMerchant } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/", authenticateMerchant, handleCreatePayment);
router.get("/:paymentId", authenticateMerchant, handleGetPayment);

export default router;
