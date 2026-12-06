#!/usr/bin/env node
/**
 * Hugging Face Datasets Bulk Uploader (%100 Kartsız, 50+ GB Ücretsiz, Sınırsız Trafik)
 *
 * Uploads your local CNLeaks folder to a Hugging Face Dataset repository
 * while skipping macOS junk (._*, .DS_Store) and blocked executables,
 * preserving the exact directory structure matching src/data/manifest.json.
 *
 * Required env vars:
 *   HF_TOKEN         (Hugging Face Write Access Token: https://huggingface.co/settings/tokens)
 *   HF_DATASET_REPO  (e.g. "kullaniciadin/cn-archive-vault")
 *
 * Usage:
 *   node scripts/upload-to-hf.mjs --dir "C:/Users/You/Desktop/CNLeaks-main"
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRepo, listFiles, uploadFiles } from "@huggingface/hub";

const IGNORED_RE = [
  /(^|\/)\._/,
  /(^|\/)\.DS_Store$/i,
  /(^|\/)Thumbs\.db$/i,
  /(^|\/)__MACOSX(\/|$)/i,
  /^\.git(\/|$)/i,
  /^\.github(\/|$)/i,
];

const BLOCKED_EXT = new Set([
  ".exe", ".bat", ".cmd", ".ps1", ".sh", ".msi", ".dll", ".vbs", ".scr", ".com", ".jar",
]);

function walk(root, cur = root, files = []) {
  for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
    const full = path.join(cur, entry.name);
    if (entry.isDirectory()) walk(root, full, files);
    else if (entry.isFile()) {
      const rel = path.relative(root, full).replace(/\\/g, "/");
      const ext = path.extname(entry.name).toLowerCase();
      if (IGNORED_RE.some((r) => r.test(rel)) || BLOCKED_EXT.has(ext)) continue;
      files.push({ full, key: rel, size: fs.statSync(full).size });
    }
  }
  return files;
}

async function main() {
  const dirIndex = process.argv.indexOf("--dir");
  if (dirIndex === -1 || !process.argv[dirIndex + 1]) {
    console.error('Kullanım: node scripts/upload-to-hf.mjs --dir "C:/Yol/CNLeaks-main"');
    process.exit(1);
  }
  const sourceDir = path.resolve(process.cwd(), process.argv[dirIndex + 1]);
  if (!fs.existsSync(sourceDir)) {
    console.error(`Klasör bulunamadı: ${sourceDir}`);
    process.exit(1);
  }

  const overwrite = process.argv.includes("--overwrite");
  const accessToken = process.env.HF_TOKEN;
  const repoName = process.env.HF_DATASET_REPO;

  if (!accessToken || !repoName) {
    console.error("HF_TOKEN ve HF_DATASET_REPO ortam değişkenleri gerekli.");
    process.exit(1);
  }

  const repo = { type: "dataset", name: repoName };

  // Create dataset repository automatically if it doesn't exist
  try {
    await createRepo({ repo, accessToken });
    console.log(`Dataset deposu oluşturuldu: ${repoName}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("409") && !msg.toLowerCase().includes("already")) {
      console.warn("Depo kontrol uyarısı (devam ediliyor):", msg);
    }
  }

  const existing = new Set();
  if (!overwrite) {
    try {
      for await (const f of listFiles({ repo, accessToken })) {
        if (f.type === "file") existing.add(f.path);
      }
      console.log(`Depoda mevcut dosya sayısı: ${existing.size}`);
    } catch {
      // Fresh empty repo
    }
  }

  const allFiles = walk(sourceDir);
  const pending = allFiles.filter((f) => overwrite || !existing.has(f.key));

  console.log(
    `Toplam temiz dosya: ${allFiles.length}, yüklenecek yeni dosya: ${pending.length}`
  );
  if (pending.length === 0) {
    console.log("Tüm dosyalar zaten yüklü!");
    return;
  }

  // Upload in batches of 35 files to stay fast and resilient
  const batchSize = 35;
  for (let i = 0; i < pending.length; i += batchSize) {
    const batch = pending.slice(i, i + batchSize);
    const batchNo = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(pending.length / batchSize);
    console.log(`Paket ${batchNo}/${totalBatches} yükleniyor (${batch.length} dosya)...`);

    await uploadFiles({
      repo,
      accessToken,
      commitTitle: `Archive batch ${batchNo}/${totalBatches} (${batch.length} files)`,
      files: batch.map((f) => ({
        path: f.key,
        content: pathToFileURL(f.full),
      })),
    });
  }

  console.log(`Tamamlandı! ${pending.length} dosya Hugging Face Datasets (${repoName}) deposuna yüklendi.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
