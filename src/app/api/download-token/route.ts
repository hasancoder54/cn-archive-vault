import { NextRequest, NextResponse } from "next/server";
import { getArchiveItemById } from "@/lib/manifest";
import {
  checkFileCooldown,
  checkRateLimit,
  logSecurityEvent,
} from "@/lib/ratelimit";
import {
  getClientIp,
  verifyPowChallenge,
  verifySameOrigin,
  verifyTurnstileToken,
} from "@/lib/security";
import { resolveAssetUrl } from "@/lib/storage";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  if (!verifySameOrigin(request)) {
    logSecurityEvent("blocked_probe", ip, "Cross-origin download-token request blocked");
    return NextResponse.json({ error: "Geçersiz kaynak (CSRF koruması)." }, { status: 403 });
  }

  const rl = await checkRateLimit("download", ip);
  if (!rl.allowed) {
    logSecurityEvent("rate_limit", ip, "Download rate limit triggered");
    return NextResponse.json(
      {
        error: `İndirme limiti aşıldı. ${rl.retryAfterSeconds} saniye sonra tekrar deneyin.`,
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: {
    id?: string;
    challengeToken?: string;
    powSolution?: string;
    turnstileToken?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const powOk = verifyPowChallenge(body.challengeToken, body.powSolution, ip);
  if (!powOk) {
    logSecurityEvent("blocked_probe", ip, "Invalid or replayed PoW anti-bot challenge");
    return NextResponse.json(
      { error: "Anti-bot güvenlik doğrulaması geçersiz veya süresi doldu. Tekrar deneyin." },
      { status: 403 }
    );
  }

  const item = getArchiveItemById(body.id || "");
  if (!item) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 });
  }

  const cooldown = checkFileCooldown(ip, item.id, 3500);
  if (!cooldown.allowed) {
    return NextResponse.json(
      {
        error: `Spam koruması: aynı dosya için ${cooldown.retryAfterSeconds} sn bekleyin.`,
        retryAfterSeconds: cooldown.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(cooldown.retryAfterSeconds) } }
    );
  }

  const humanOk = await verifyTurnstileToken(body.turnstileToken, ip);
  if (!humanOk) {
    logSecurityEvent("blocked_probe", ip, `Turnstile verification failed for ${item.name}`);
    return NextResponse.json(
      { error: "Bot doğrulaması (Turnstile) başarısız. Lütfen doğrulamayı tamamlayın." },
      { status: 403 }
    );
  }

  try {
    const resolved = await resolveAssetUrl(item, "download");
    logSecurityEvent("download_issued", ip, `${item.category}/${item.name}`);
    return NextResponse.json({
      url: resolved.url,
      filename: item.name,
      size: item.size,
      mode: resolved.mode,
      expiresInSeconds: resolved.expiresInSeconds,
    });
  } catch (err) {
    console.error("[download-token]", err);
    return NextResponse.json(
      { error: "Depolama bağlantısı yapılandırma hatası." },
      { status: 500 }
    );
  }
}
