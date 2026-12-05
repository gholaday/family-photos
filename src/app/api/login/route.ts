import { NextResponse } from "next/server";
import { COOKIE, SESSION_SECONDS, checkPassword, newSessionToken, passwordIsSet } from "@/lib/auth";

export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!passwordIsSet()) {
    return NextResponse.json({ error: "APP_PASSWORD isn't set on the server." }, { status: 500 });
  }
  if (typeof password !== "string" || !checkPassword(password)) {
    // Slow down guessing.
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, newSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return res;
}
