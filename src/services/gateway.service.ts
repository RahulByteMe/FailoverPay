import { prisma } from "../config/database.js";

export async function getActiveGateways() {
  return prisma.gateway.findMany({
    where: {
      isActive: true,
    },
    orderBy: { priority: "asc" },
  });

}

export async function registerGateway(
  name: string,
  priority: number
) {
  return prisma.gateway.upsert({
    where: { name },
    update: {
      isActive: true,
      priority,
    },
    create: {
      name,
      priority,
    },
  });
}