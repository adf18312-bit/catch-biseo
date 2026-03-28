import { cookies } from "next/headers";
import { COOKIE_NAME, verifyToken } from "@/lib/jwt";
import type { Role } from "@prisma/client";

export async function getSession(): Promise<{ userId: string; role: Role } | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}
