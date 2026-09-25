import { Prisma } from "@prisma/client";

export async function serializableTransaction<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      return await prismaTransaction(operation);
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2034" ||
        attempt === 5
      ) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 25 * 2 ** attempt));
    }
  }

  throw new Error("SERIALIZABLE_TRANSACTION_FAILED");
}

async function prismaTransaction<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.$transaction(operation, { isolationLevel: "Serializable" });
}
