import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";

// Pages opened before an account exists: sign-in, sign-up, password reset and invitation links.
function isPublicPage(pathname: string) {
  return (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password/") ||
    pathname.startsWith("/invite/")
  );
}

// A fresh nonce on every request: only the scripts Next renders for this response carry it, so an injected one does not run.
// 'strict-dynamic' lets those scripts load their own chunks. Styles keep 'unsafe-inline': sonner and next-themes add <style>
// elements at run time and components set style attributes, which can only change looks, not run code.
function contentSecurityPolicy(nonce: string) {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

// Optimistic check only: it sends visitors without a session cookie to the login page before anything renders.
// A cookie that is present can still be expired or revoked, so pages call requireUser() (lib/auth/session.ts).
// This must never redirect away from /login based on the cookie alone: a stale cookie would loop /login <-> /.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isPublicPage(pathname) && !request.cookies.has(SESSION_COOKIE)) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname + search);
    }
    return NextResponse.redirect(loginUrl);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce);

  // Next reads the nonce from the request's policy while it renders; x-nonce is for the root layout (next-themes' script).
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  // Every page, public or not. Not the API rewrite, Next internals or static files (anything with a dot).
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
