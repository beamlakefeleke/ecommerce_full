import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge guard. Protects the authenticated dashboard: without a session cookie the user is
 * sent to the login page. Guest auth pages stay open; a logged-in user hitting them is
 * bounced to the dashboard. The bare `/` and `/dashboard` redirect to the default page.
 *
 * Token validity is checked by the backend on every API call; this guard only gates the
 * presence of a session so unauthenticated users never see the shell.
 */

const ACCESS_COOKIE = "addismart_at";
const LOGIN_PATH = "/dashboard/login";
const HOME_PATH = "/dashboard/default";

// Guest routes under /dashboard that must stay reachable without a session.
const GUEST_PREFIXES = [
  "/dashboard/login",
  "/dashboard/register",
  "/dashboard/forgot-password",
  "/dashboard/pages/error"
];

function isGuestPath(pathname: string): boolean {
  return GUEST_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(ACCESS_COOKIE)?.value);

  if (pathname === "/" || pathname === "/dashboard") {
    return NextResponse.redirect(new URL(hasSession ? HOME_PATH : LOGIN_PATH, request.url));
  }

  const guest = isGuestPath(pathname);

  if (!hasSession && !guest) {
    const url = new URL(LOGIN_PATH, request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (hasSession && guest && !pathname.startsWith("/dashboard/pages/error")) {
    return NextResponse.redirect(new URL(HOME_PATH, request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Guard all dashboard routes and the root; skip Next internals, the BFF and static assets.
  matcher: ["/", "/dashboard/:path*"]
};
