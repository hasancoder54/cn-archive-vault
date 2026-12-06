import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SUSPICIOUS_PATTERNS = [
  /\.\./,
  /%2e%2e/i,
  /%00/,
  /\/wp-admin/i,
  /\/wp-login/i,
  /\/xmlrpc\.php/i,
  /\/phpmyadmin/i,
  /\/\.env/i,
  /\/\.git/i,
  /\/actuator/i,
  /\.php$/i,
  /\.asp$/i,
  /\.aspx$/i,
];

// Lightweight edge-safe token bucket (resets per isolate; Upstash handles distributed limits in API routes)
const edgeHits = new Map<string, { count: number; resetAt: number }>();

function checkEdgeBurst(ip: string, limit = 150, windowMs = 60_000): boolean {
  const now = Date.now();
  if (edgeHits.size > 8000) {
    edgeHits.clear();
  }
  const cur = edgeHits.get(ip);
  if (!cur || cur.resetAt < now) {
    edgeHits.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data: blob: https:",
  "connect-src 'self' blob: https:",
  "frame-src 'self' blob: https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (SUSPICIOUS_PATTERNS.some((re) => re.test(pathname))) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: {
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  const ip =
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1";

  if (!checkEdgeBurst(ip)) {
    return NextResponse.json(
      { error: "Çok fazla istek gönderildi. Lütfen kısa süre bekleyin." },
      {
        status: 429,
        headers: {
          "Retry-After": "30",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  }

  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", CSP_DIRECTIVES);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
