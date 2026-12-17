import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/database.js";
import { generateApiKey, hashApiKey } from "../utils/apiKey.js";


export async function createMerchant(name: string, email: string) {
  const apiKey = generateApiKey();
  const apiKeyHash = hashApiKey(apiKey);

  try {
    const merchant = await prisma.merchant.create({
    data: {
      name,
      email,
      apiKeyHash,
    },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
    },
  });
    

    return {
      merchant,
      apiKey,
    };

  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("A merchant with this email already exists");
    }

    throw error;
  }
}