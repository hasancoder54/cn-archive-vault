#!/usr/bin/env node
/**
 * Archive Manifest Generator
 *
 * Scans either a local directory (--dir <path>) or a GitHub repository (--github <owner/repo>)
 * and outputs a clean, sanitized src/data/manifest.json for the Vercel archive portal.
 *
 * Usage:
 *   node scripts/generate-manifest.mjs --github havaianasdestruido/CNLeaks
 *   node scripts/generate-manifest.mjs --dir "C:/Users/You/Downloads/CNLeaks"
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const BLOCKED_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "ps1",
  "sh",
  "msi",
  "dll",
  "vbs",
  "scr",
  "com",
  "pif",
  "cpl",
  "jar",
  "hta",
]);

const IGNORED_PATH_PATTERNS = [
  /(^|\/)\._/,
  /(^|\/)\.DS_Store$/i,
  /(^|\/)Thumbs\.db$/i,
  /(^|\/)__MACOSX(\/|$)/i,
  /^\.git(\/|$)/i,
  /^\.github(\/|$)/i,
  /^node_modules(\/|$)/i,
];

function classifyKind(ext) {
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "pbm"].includes(ext)) return "image";
  if (["ai", "eps"].includes(ext)) return "vector";
  if (["psd"].includes(ext)) return "design";
  if (["pdf", "md", "txt", "json", "csv", "bridgelabelsandratings"].includes(ext)) return "document";
  if (["wav", "mp3", "ogg", "flac", "aac", "m4a"].includes(ext)) return "audio";
  if (["mp4", "webm", "mov"].includes(ext)) return "video";
  if (["glb", "gltf", "obj", "stl", "fbx"].includes(ext)) return "model3d";
  if (["fla", "swf"].includes(ext)) return "animation";
  if (["otf", "ttf", "woff", "woff2"].includes(ext)) return "font";
  if (["zip", "7z", "rar", "tar", "gz"].includes(ext)) return "archive";
  return "other";
}

function isPreviewable(kind, ext) {
  if (["image", "design", "audio", "video", "model3d", "font"].includes(kind)) return true;
  if (kind === "vector" && ext === "ai") return true;
  if (kind === "document" && ["pdf", "md", "txt", "json", "csv", "bridgelabelsandratings"].includes(ext)) return true;
  if (kind === "archive" && ext === "zip") return true;
  if (kind === "animation" && ext === "swf") return true;
  return false;
}

function normalizeCategory(raw) {
  const map = {
    gumball: "Gumball",
    "regular show": "Regular Show",
    "robot chicken": "Robot Chicken",
    "teen titans": "Teen Titans",
  };
  const key = raw.trim().toLowerCase();
  return map[key] || raw.trim();
}

function buildEntry(relPath, size) {
  const cleanPath = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (IGNORED_PATH_PATTERNS.some((re) => re.test(cleanPath))) {
    return null;
  }

  const fileName = path.posix.basename(cleanPath);
  const rawExt = path.posix.extname(fileName).replace(/^\./, "").toLowerCase();
  if (BLOCKED_EXTENSIONS.has(rawExt)) {
    return null;
  }

  const segments = cleanPath.split("/").filter(Boolean);
  const top = segments.length > 1 ? segments[0] : "Genel";
  const category = normalizeCategory(top);

  // Deduplicate repeated nested folder names like "Gumball/Gumball/..."
  let subSegments = segments.slice(1, -1);
  if (subSegments.length > 0 && subSegments[0].toLowerCase() === top.toLowerCase()) {
    subSegments = subSegments.slice(1);
  }
  const subcategory = subSegments.length > 0 ? subSegments.join(" / ") : "Kök Dizin";

  const kind = classifyKind(rawExt);
  const id = crypto.createHash("sha256").update(cleanPath).digest("hex").slice(0, 12);

  return {
    id,
    name: fileName,
    path: cleanPath,
    category,
    subcategory,
    ext: rawExt || "bin",
    kind,
    size: Number(size) || 0,
    previewable: isPreviewable(kind, rawExt),
  };
}

function walkLocalDir(rootDir, currentDir = rootDir, acc = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkLocalDir(rootDir, full, acc);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      const stat = fs.statSync(full);
      acc.push({ path: rel, size: stat.size });
    }
  }
  return acc;
}

async function fetchGitHubTree(repo, branch) {
  const infoRes = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: { "User-Agent": "cn-archive-manifest-generator" },
  });
  if (!infoRes.ok) {
    throw new Error(`GitHub repo lookup failed (${infoRes.status}): ${await infoRes.text()}`);
  }
  const info = await infoRes.json();
  const targetBranch = branch || info.default_branch || "main";

  const treeRes = await fetch(
    `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
    { headers: { "User-Agent": "cn-archive-manifest-generator" } }
  );
  if (!treeRes.ok) {
    throw new Error(`GitHub tree lookup failed (${treeRes.status}): ${await treeRes.text()}`);
  }
  const data = await treeRes.json();
  if (data.truncated) {
    console.warn("Warning: GitHub tree response was truncated. Consider using --dir on a local clone.");
  }
  return {
    branch: targetBranch,
    blobs: (data.tree || [])
      .filter((item) => item.type === "blob")
      .map((item) => ({ path: item.path, size: item.size || 0 })),
  };
}

async function main() {
  const args = process.argv.slice(2);
  let dirArg = null;
  let githubArg = "havaianasdestruido/CNLeaks";
  let branchArg = null;
  let outArg = path.resolve(process.cwd(), "src/data/manifest.json");

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dir" && args[i + 1]) dirArg = args[++i];
    else if (args[i] === "--github" && args[i + 1]) githubArg = args[++i];
    else if (args[i] === "--branch" && args[i + 1]) branchArg = args[++i];
    else if (args[i] === "--out" && args[i + 1]) outArg = path.resolve(process.cwd(), args[++i]);
  }

  let sourceLabel = "";
  let rawFiles = [];

  if (dirArg) {
    const absDir = path.resolve(process.cwd(), dirArg);
    if (!fs.existsSync(absDir)) {
      console.error(`Directory not found: ${absDir}`);
      process.exit(1);
    }
    rawFiles = walkLocalDir(absDir);
    sourceLabel = `local:${path.basename(absDir)}`;
  } else {
    console.log(`Fetching file tree from GitHub (${githubArg})...`);
    const gh = await fetchGitHubTree(githubArg, branchArg);
    rawFiles = gh.blobs;
    sourceLabel = `github:${githubArg}@${gh.branch}`;
  }

  const items = [];
  let skipped = 0;

  for (const f of rawFiles) {
    const entry = buildEntry(f.path, f.size);
    if (entry) items.push(entry);
    else skipped++;
  }

  items.sort((a, b) => a.category.localeCompare(b.category) || a.path.localeCompare(b.path));

  const categoriesMap = new Map();
  const kindsMap = new Map();
  let totalBytes = 0;

  for (const item of items) {
    totalBytes += item.size;
    const cat = categoriesMap.get(item.category) || { name: item.category, count: 0, totalBytes: 0 };
    cat.count += 1;
    cat.totalBytes += item.size;
    categoriesMap.set(item.category, cat);

    kindsMap.set(item.kind, (kindsMap.get(item.kind) || 0) + 1);
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    source: sourceLabel,
    totalFiles: items.length,
    skippedJunkFiles: skipped,
    totalBytes,
    categories: Array.from(categoriesMap.values()).sort((a, b) => b.totalBytes - a.totalBytes),
    kinds: Object.fromEntries(Array.from(kindsMap.entries()).sort((a, b) => b[1] - a[1])),
    items,
  };

  fs.mkdirSync(path.dirname(outArg), { recursive: true });
  fs.writeFileSync(outArg, JSON.stringify(manifest, null, 2), "utf8");
  console.log(
    `Generated ${outArg}: ${manifest.totalFiles} files (${(totalBytes / 1024 / 1024).toFixed(2)} MB), skipped ${skipped} junk/blocked entries.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
