import { prisma } from "../config/database.js";

export async function getActiveGateways() {
  return prisma.gateway.findMany({
    where: {
      isActive: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

}

export async function registerGateway(name: string) {
  return prisma.gateway.upsert({
    where: {
      name,
    },
    update: {
      isActive: true,
    },
    create: {
      name,
    },
  });
}