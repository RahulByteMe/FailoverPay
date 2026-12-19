import { prisma } from "../config/database.js";
import { getActiveGateways } from "./gateway.service.js";
import { MockGateway } from "../adapters/mock.gateway.js";

export async function processWithGateway(
  paymentId: string,  
  amount: number,
  currency: string
) {
  const gateways = await getActiveGateways();

  if (gateways.length === 0) {
    throw new Error("NO_ACTIVE_GATEWAY");
  }

  const selectedGateway = gateways[0];

  if (selectedGateway.name === "MOCK_GATEWAY") {
    const gateway = new MockGateway();

    const result = await gateway.processPayment(amount, currency);

    const gatewayRecord = await prisma.gateway.findUnique({
  where: {
    name: selectedGateway.name,
  },
});

if (!gatewayRecord) {
  throw new Error("GATEWAY_NOT_FOUND");
}

await prisma.paymentAttempt.create({
  data: {
    paymentId,
    gatewayId: gatewayRecord.id,
    status: result.success ? "SUCCESS" : "FAILED",
    gatewayReference: result.gatewayReference,
  },
});
await prisma.payment.update({
  where: {
    id: paymentId,
  },
  data: {
    status: result.success ? "SUCCESS" : "FAILED",
  },
});

    return {
      gateway: selectedGateway.name,
      ...result,
    };
  }

  throw new Error("UNSUPPORTED_GATEWAY");
}