import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional access protection. Set NORTHSTAR_ACCESS_PASSWORD to put the whole app behind HTTP Basic auth
 * (user: NORTHSTAR_ACCESS_USER, default "northstar"). Unset = open (fine for a demo with fictional data).
 * /api/health is always open so hosts can probe it.
 */
export function middleware(req: NextRequest) {
  const password = process.env.NORTHSTAR_ACCESS_PASSWORD;
  if (!password || req.nextUrl.pathname === "/api/health") return NextResponse.next();
  const user = process.env.NORTHSTAR_ACCESS_USER ?? "northstar";
  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const [u, ...rest] = atob(header.slice(6)).split(":");
      if (u === user && rest.join(":") === password) return NextResponse.next();
    } catch { /* fall through */ }
  }
  return new NextResponse("Authentication required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Northstar", charset="UTF-8"' } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.svg|favicon.ico|logo.svg).*)"] };
