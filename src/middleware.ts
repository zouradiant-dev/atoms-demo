import { NextResponse, type NextRequest } from "next/server";
import { VISITOR_COOKIE_NAME } from "@/lib/constants";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function middleware(request: NextRequest) {
  const existing = request.cookies.get(VISITOR_COOKIE_NAME)?.value;
  if (existing) {
    return NextResponse.next();
  }

  const visitorId = crypto.randomUUID().replace(/-/g, "").slice(0, 21);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-visitor-id", visitorId);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.cookies.set(VISITOR_COOKIE_NAME, visitorId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
