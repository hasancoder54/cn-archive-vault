import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, logSecurityEvent } from "@/lib/ratelimit";
import { createPowChallenge, getClientIp, verifySameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  if (!verifySameOrigin(request)) {
    logSecurityEvent("blocked_probe", ip, "Cross-origin challenge request blocked");
    return NextResponse.json({ error: "Geçersiz kaynak." }, { status: 403 });
  }

  const rl = await checkRateLimit("api", ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Çok fazla doğrulama isteği. Lütfen bekleyin." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  return NextResponse.json(createPowChallenge(ip));
}
