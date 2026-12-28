import { prisma } from "../config/database.js";
import { registerGateway } from "./gateway.service.js";

async function main() {
  await registerGateway("RAZORPAY", 1);
  await registerGateway("MOCK_GATEWAY", 2);
  await registerGateway("MOCK_DECLINE_GATEWAY", 3);
  await registerGateway("MOCK_UNKNOWN_GATEWAY", 4);

  console.log("All gateways registered successfully (RAZORPAY priority 1)");
}

main()
  .catch((error) => {
    console.error("Failed to register gateways:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
