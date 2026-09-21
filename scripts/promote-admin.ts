import { PrismaClient } from "@prisma/client";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error("Usage: npm run admin:promote -- user@example.com");
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const user = await prisma.user.update({
    where: { email },
    data: { role: "admin" },
    select: { id: true, email: true, role: true },
  });
  console.log(`Admin role granted to ${user.email}.`);
} catch (error) {
  console.error("Unable to provision admin:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
