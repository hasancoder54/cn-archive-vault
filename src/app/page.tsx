import { connection } from "next/server";
import { Suspense } from "react";
import ArchiveExplorer from "@/components/ArchiveExplorer";
import { getManifest } from "@/lib/manifest";
import { getStorageMode } from "@/lib/storage";

async function DynamicVault() {
  await connection();
  const manifest = getManifest();
  const storageMode = getStorageMode();
  const turnstileSiteKey =
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY
      ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
      : null;

  return (
    <ArchiveExplorer
      manifest={manifest}
      storageMode={storageMode}
      turnstileSiteKey={turnstileSiteKey}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#080a0f] text-slate-400 text-sm">
          Arşiv yükleniyor...
        </div>
      }
    >
      <DynamicVault />
    </Suspense>
  );
}
