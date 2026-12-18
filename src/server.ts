import paymentRoutes from "./routes/payment.routes.js";
import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { authenticateMerchant } from "./middleware/auth.middleware.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/v1/payments", paymentRoutes);

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "FailoverPay API is running",
    timestamp: new Date().toISOString()
  });
});

app.get("/test-auth", authenticateMerchant, (req, res) => {
  res.status(200).json({
    status: "success",
    message: "Merchant authenticated successfully",
    merchantId: req.merchant?.id,
    merchantName: req.merchant?.name,
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`FailoverPay server running on port ${PORT}`);
});
