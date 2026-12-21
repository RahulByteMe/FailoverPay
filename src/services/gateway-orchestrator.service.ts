import { prisma } from "../config/database.js";
import { getActiveGateways } from "./gateway.service.js";
import { MockGateway } from "../adapters/mock.gateway.js";
import { MockDeclineGateway } from "../adapters/mock-decline.gateway.js";
import { MockUnknownGateway } from "../adapters/mock-unknown.gateway.js";

export async function processWithGateway(
  paymentId: string,
  amount: number,
  currency: string
) {
  const gateways = await getActiveGateways();

  if (gateways.length === 0) {
    throw new Error("NO_ACTIVE_GATEWAY");
  }

  for (const selectedGateway of gateways) {
    let gateway;

    if (selectedGateway.name === "MOCK_GATEWAY") {
      gateway = new MockGateway();
    } else if (
      selectedGateway.name === "MOCK_DECLINE_GATEWAY"
    ) {
      gateway = new MockDeclineGateway();
    } else if (
      selectedGateway.name === "MOCK_UNKNOWN_GATEWAY"
    ) {
      gateway = new MockUnknownGateway();
    } else {
      continue;
    }

    const result = await gateway.processPayment(amount, currency);

    const gatewayRecord = await prisma.gateway.findUnique({
      where: { name: selectedGateway.name },
    });

    if (!gatewayRecord) {
      throw new Error("GATEWAY_NOT_FOUND");
    }

    await prisma.paymentAttempt.create({
      data: {
        paymentId,
        gatewayId: gatewayRecord.id,
        status: result.status,
        gatewayReference: result.gatewayReference,
      },
    });

    if (result.status === "SUCCESS") {
      await prisma.payment.update({
        where: { id: paymentId },
        data: { status: "SUCCESS" },
      });

      return {
        gateway: selectedGateway.name,
        ...result,
      };
    }

    if (result.status === "UNKNOWN") {
      await prisma.payment.update({
        where: { id: paymentId },
        data: { status: "UNKNOWN" },
      });

      return {
        gateway: selectedGateway.name,
        ...result,
      };
    }
  }

  await prisma.payment.update({
    where: { id: paymentId },
    data: { status: "DECLINED" },
  });

  return {
    gateway: null,
    status: "DECLINED",
    message: "All available gateways declined the payment",
  };
} 