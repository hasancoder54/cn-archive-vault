#!/usr/bin/env node
/**
 * GitHub Releases Bulk Uploader (%100 Kartsız, Sınırsız Trafik, Dosya Başı 2 GB Limit)
 *
 * Uploads your local CNLeaks directory to a GitHub Release as individual assets
 * named "<12-char-id>__<safe-filename>" so there are zero naming collisions and
 * zero repository size limits.
 *
 * Required env vars:
 *   GH_TOKEN    (GitHub Personal Access Token with repo / public_repo scope)
 *   GH_REPO     (e.g. "kullaniciadin/cn-archive-assets")
 *   GH_TAG      (optional, defaults to "v1.0.0")
 *
 * Usage:
 *   node scripts/upload-to-gh-release.mjs --dir "C:/Yol/CNLeaks"
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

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
      const id = crypto.createHash("sha256").update(rel).digest("hex").slice(0, 12);
      const safeName = entry.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
      files.push({
        full,
        rel,
        assetName: `${id}__${safeName}`,
        size: fs.statSync(full).size,
      });
    }
  }
  return files;
}

async function ghFetch(url, token, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "cn-archive-vault-uploader",
      ...(opts.headers || {}),
    },
  });
  return res;
}

async function ensureRelease(repo, tag, token) {
  const getRes = await ghFetch(
    `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
    token
  );
  if (getRes.ok) return getRes.json();

  const createRes = await ghFetch(`https://api.github.com/repos/${repo}/releases`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tag_name: tag,
      name: `Archive Vault Assets (${tag})`,
      body: "CN Archive Vault binary asset storage (kart gerektirmez).",
      draft: false,
      prerelease: false,
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Release oluşturulamadı (${createRes.status}): ${await createRes.text()}`);
  }
  return createRes.json();
}

async function main() {
  const dirIndex = process.argv.indexOf("--dir");
  if (dirIndex === -1 || !process.argv[dirIndex + 1]) {
    console.error('Kullanım: node scripts/upload-to-gh-release.mjs --dir "C:/Yol/CNLeaks"');
    process.exit(1);
  }
  const sourceDir = path.resolve(process.cwd(), process.argv[dirIndex + 1]);
  const token = process.env.GH_TOKEN;
  const repo = process.env.GH_REPO;
  const tag = process.env.GH_TAG || "v1.0.0";

  if (!token || !repo) {
    console.error("GH_TOKEN ve GH_REPO ortam değişkenleri gerekli.");
    process.exit(1);
  }

  const files = walk(sourceDir);
  console.log(`${files.length} temiz dosya bulundu. Release hazırlanıyor (${repo}@${tag})...`);

  const release = await ensureRelease(repo, tag, token);
  const uploadBase = release.upload_url.replace(/\{\?name,label\}$/, "");
  const existingAssets = new Set((release.assets || []).map((a) => a.name));

  let uploaded = 0;
  let skipped = 0;

  for (const file of files) {
    if (existingAssets.has(file.assetName)) {
      skipped++;
      continue;
    }

    const body = fs.readFileSync(file.full);
    const upRes = await ghFetch(
      `${uploadBase}?name=${encodeURIComponent(file.assetName)}`,
      token,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(body.byteLength),
        },
        body,
      }
    );

    if (!upRes.ok) {
      throw new Error(`Yükleme hatası (${file.assetName}): ${upRes.status} ${await upRes.text()}`);
    }
    uploaded++;
    if (uploaded % 10 === 0 || uploaded + skipped === files.length) {
      console.log(`İlerleme: yüklenen=${uploaded}, atlanan=${skipped}, toplam=${files.length}`);
    }
  }

  console.log(`Tamamlandı! Yüklenen: ${uploaded}, Mevcut olduğu için atlanan: ${skipped}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
