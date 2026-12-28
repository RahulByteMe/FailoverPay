import { Router, raw } from "express";
import { handleWebhook } from "../controllers/webhook.controller.js";

const router = Router();

router.post(
  "/:gateway",
  raw({ type: "application/json" }),
  handleWebhook
);

export default router;
