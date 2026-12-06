import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  clearAuthFailures,
  isAuthLocked,
  logSecurityEvent,
  recordAuthFailure,
} from "@/lib/ratelimit";
import {
  constantTimeEqual,
  getClientIp,
  signHmacToken,
  verifySameOrigin,
} from "@/lib/security";

export const ADMIN_COOKIE_NAME = "cn_vault_admin";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Geçersiz kaynak." }, { status: 403 });
  }

  const lock = isAuthLocked(ip);
  if (lock.locked) {
    return NextResponse.json(
      {
        error: `Çok fazla başarısız deneme! Brute-force koruması aktif: ${lock.retryAfterSeconds} sn bekleyin.`,
        retryAfterSeconds: lock.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(lock.retryAfterSeconds) } }
    );
  }

  const rl = await checkRateLimit("login", ip);
  if (!rl.allowed) {
    logSecurityEvent("rate_limit", ip, "Admin login rate limit exceeded");
    return NextResponse.json(
      {
        error: `Giriş deneme limiti aşıldı. ${rl.retryAfterSeconds} sn sonra tekrar deneyin.`,
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const expectedKey = process.env.ADMIN_ACCESS_KEY;
  if (!expectedKey || expectedKey.length < 8) {
    return NextResponse.json(
      {
        error:
          "ADMIN_ACCESS_KEY ortam değişkeni tanımlı değil (en az 8 karakter olmalı).",
      },
      { status: 503 }
    );
  }

  let body: { accessKey?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  const provided = String(body.accessKey || "");
  if (!constantTimeEqual(provided, expectedKey)) {
    const res = recordAuthFailure(ip);
    return NextResponse.json(
      {
        error:
          res.lockedUntil > Date.now()
            ? "Çok fazla hatalı şifre. IP geçici olarak kilitlendi."
            : `Hatalı erişim anahtarı. (Deneme #${res.failures})`,
      },
      { status: 401 }
    );
  }

  clearAuthFailures(ip);
  logSecurityEvent("login_success", ip, "Admin session started");

  const sessionToken = signHmacToken({ role: "admin" }, 3600);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 3600,
  });
  return response;
}
