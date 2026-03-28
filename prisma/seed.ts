import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.FIRST_SECRETARY_EMAIL?.trim().toLowerCase();
  const password = process.env.FIRST_SECRETARY_PASSWORD;
  const name = (process.env.FIRST_SECRETARY_NAME || "본부장 비서").trim();

  if (!email || !password) {
    console.log("FIRST_SECRETARY_EMAIL 또는 FIRST_SECRETARY_PASSWORD가 없어 시드를 건너뜁니다.");
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log("이미 존재하는 계정이라 시드를 건너뜁니다:", email);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: {
      email,
      name,
      role: "SECRETARY",
      passwordHash,
    },
  });

  console.log("최초 비서 계정을 생성했습니다:", email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
