import { PrismaClient } from "@prisma/client";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    console.error("Usage: npm run admin:promote -- user@example.com");
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, role: true, emailVerified: true },
    });

    if (!user) {
      console.error(`No account exists for ${email}. Register and verify the account first.`);
      process.exitCode = 1;
    } else if (!user.emailVerified) {
      console.error(`The account ${email} has not verified its email address. Verify it before granting admin access.`);
      process.exitCode = 1;
    } else if (user.role === "admin") {
      console.log(`${user.email} is already an admin.`);
    } else {
      const promoted = await prisma.user.update({
        where: { id: user.id },
        data: { role: "admin" },
        select: { email: true, role: true },
      });
      console.log(`Admin role granted to ${promoted.email}.`);
    }
  } catch (error) {
    console.error("Unable to provision admin:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
