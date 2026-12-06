import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getArchiveItemById } from "@/lib/manifest";
import { sanitizeFilename, verifyHmacToken } from "@/lib/security";
import { getSafeContentType } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") || "";
  const payload = verifyHmacToken<{ id: string; purpose: "download" | "preview" }>(token);
  if (!payload) {
    return NextResponse.json({ error: "Geçersiz veya süresi dolmuş bilet." }, { status: 403 });
  }

  const baseDir = process.env.LOCAL_ARCHIVE_DIR;
  if (!baseDir) {
    return NextResponse.json({ error: "LOCAL_ARCHIVE_DIR ayarlı değil." }, { status: 500 });
  }

  const item = getArchiveItemById(payload.id);
  if (!item) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 });
  }

  const resolvedRoot = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedRoot, item.path);

  // Strict path traversal containment check
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return NextResponse.json({ error: "Yetkisiz dosya yolu." }, { status: 403 });
  }

  if (!fs.existsSync(resolvedTarget)) {
    return NextResponse.json({ error: "Yerel dosya mevcut değil." }, { status: 404 });
  }

  const buffer = fs.readFileSync(resolvedTarget);
  const safeName = sanitizeFilename(item.name);
  const contentType =
    payload.purpose === "download"
      ? "application/octet-stream"
      : getSafeContentType(item.ext);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition":
        payload.purpose === "download"
          ? `attachment; filename="${safeName}"`
          : `inline; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=120",
    },
  });
}
