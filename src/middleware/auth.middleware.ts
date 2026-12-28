import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/database.js";
import { hashApiKey } from "../utils/apiKey.js";

export async function authenticateMerchant(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        status: "error",
        message: "API key is missing or invalid",
      });
      return;
    }

    const apiKey = authHeader.slice("Bearer ".length).trim();

    if (!apiKey) {
      res.status(401).json({
        status: "error",
        message: "API key is missing or invalid",
      });
      return;
    }

    const apiKeyHash = hashApiKey(apiKey);

    const merchant = await prisma.merchant.findUnique({
      where: {
        apiKeyHash,
      },
    });

    if (!merchant) {
      res.status(401).json({
        status: "error",
        message: "Invalid API key",
      });
      return;
    }

    req.merchant = merchant;
    next();
  } catch (error) {
    console.error("Authentication error:", error);
    res.status(500).json({
      status: "error",
      message: "Internal server error",
    });
  }
}
