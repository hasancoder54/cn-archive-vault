import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/app/api/admin/login/route";
import { getManifest } from "@/lib/manifest";
import { getSecurityTelemetry } from "@/lib/ratelimit";
import { verifyHmacToken } from "@/lib/security";
import { getStorageMode } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = token ? verifyHmacToken<{ role: string }>(token) : null;
  if (!session || session.role !== "admin") {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const manifest = getManifest();
  return NextResponse.json({
    authenticated: true,
    storageMode: getStorageMode(),
    manifest: {
      generatedAt: manifest.generatedAt,
      source: manifest.source,
      totalFiles: manifest.totalFiles,
      skippedJunkFiles: manifest.skippedJunkFiles,
      totalBytes: manifest.totalBytes,
    },
    security: getSecurityTelemetry(),
  });
}
