import { Router } from "express";
import {
  handleCreatePayment,
  handleGetPayment,
  handleListPayments,
} from "../controllers/payment.controller.js";
import { handleReconcilePayment } from "../controllers/payment-reconcile.controller.js";
import { authenticateMerchant } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/", authenticateMerchant, handleCreatePayment);
router.get("/", authenticateMerchant, handleListPayments);
router.get("/:paymentId", authenticateMerchant, handleGetPayment);
router.post(
  "/:paymentId/reconcile",
  authenticateMerchant,
  handleReconcilePayment
);

export default router;
