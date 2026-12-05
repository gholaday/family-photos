import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "photos_session";
/** Sign-ins last 2 hours. */
export const SESSION_SECONDS = 2 * 60 * 60;

function password() {
  return process.env.APP_PASSWORD ?? "";
}

/** Signs an expiry time. Changing APP_PASSWORD signs everyone out. */
function sign(expires: number) {
  return createHmac("sha256", password()).update(`family-photos-session-v2:${expires}`).digest("base64url");
}

function same(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function passwordIsSet() {
  return password().length > 0;
}

export function checkPassword(input: string) {
  return passwordIsSet() && same(input, password());
}

/** A token that stops working after SESSION_SECONDS, even if the browser keeps the cookie. */
export function newSessionToken() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return `${expires}.${sign(expires)}`;
}

export function isValidSession(value: string | undefined) {
  if (!passwordIsSet() || !value) return false;
  const [exp, sig] = value.split(".");
  const expires = Number(exp);
  if (!Number.isInteger(expires) || expires * 1000 < Date.now() || !sig) return false;
  return same(sig, sign(expires));
}
