import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "@/lib/jwt";

type AppRole = "EMPLOYEE" | "SECRETARY";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s) return null;
  return new TextEncoder().encode(s);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const enc = secret();
  if (!enc && (pathname.startsWith("/employee") || pathname.startsWith("/secretary"))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  let session: { userId: string; role: AppRole } | null = null;

  if (token && enc) {
    try {
      const { payload } = await jwtVerify(token, enc);
      const userId = payload.sub;
      const role = payload.role as AppRole | undefined;
      if (typeof userId === "string" && (role === "EMPLOYEE" || role === "SECRETARY")) {
        session = { userId, role };
      }
    } catch {
      session = null;
    }
  }

  if (pathname.startsWith("/employee")) {
    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (session.role !== "EMPLOYEE") {
      return NextResponse.redirect(new URL("/secretary", request.url));
    }
  }

  if (pathname.startsWith("/secretary")) {
    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (session.role !== "SECRETARY") {
      return NextResponse.redirect(new URL("/employee", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/employee/:path*", "/secretary/:path*"],
};
