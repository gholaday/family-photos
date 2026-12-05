import { type NextRequest, NextResponse } from "next/server";
import { COOKIE, isValidSession } from "@/lib/auth";

export function proxy(req: NextRequest) {
  if (isValidSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  // api/upload checks the session itself: the proxy would cap the size of uploads.
  matcher: [
    "/((?!login|api/login|api/upload|_next/static|_next/image|icon.svg|apple-icon.png|manifest.webmanifest).*)",
  ],
};
