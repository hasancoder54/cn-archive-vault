import { NextRequest, NextResponse } from "next/server";
import { getArchiveItemById } from "@/lib/manifest";
import { checkRateLimit, logSecurityEvent } from "@/lib/ratelimit";
import { getClientIp, verifySameOrigin } from "@/lib/security";
import { resolveAssetUrl } from "@/lib/storage";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Geçersiz kaynak." }, { status: 403 });
  }

  const rl = await checkRateLimit("preview", ip);
  if (!rl.allowed) {
    logSecurityEvent("rate_limit", ip, "Preview rate limit triggered");
    return NextResponse.json(
      {
        error: `Önizleme limiti aşıldı. ${rl.retryAfterSeconds} sn bekleyin.`,
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: { id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  const item = getArchiveItemById(body.id || "");
  if (!item) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 });
  }

  try {
    const resolved = await resolveAssetUrl(item, "preview");
    return NextResponse.json({
      url: resolved.url,
      mode: resolved.mode,
      proxied: resolved.proxied,
      expiresInSeconds: resolved.expiresInSeconds,
    });
  } catch (err) {
    console.error("[preview-token]", err);
    return NextResponse.json(
      { error: "Önizleme adresi oluşturulamadı." },
      { status: 500 }
    );
  }
}
