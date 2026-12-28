import { prisma } from "../config/database.js";
import { generateApiKey, hashApiKey } from "../utils/apiKey.js";

async function main() {
  const apiKey = generateApiKey();

  await prisma.merchant.update({
    where: {
      email: "test@example.com",
    },
    data: {
      apiKeyHash: hashApiKey(apiKey),
    },
  });

  console.log("New API Key:", apiKey);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());