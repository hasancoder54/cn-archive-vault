import { NextResponse } from "next/server";
import { getManifest } from "@/lib/manifest";
import { getStorageMode } from "@/lib/storage";

export async function GET() {
  const manifest = getManifest();
  return NextResponse.json({
    ok: true,
    storageMode: getStorageMode(),
    totalFiles: manifest.totalFiles,
    categories: manifest.categories.length,
    turnstileEnabled: Boolean(
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY
    ),
  });
}
