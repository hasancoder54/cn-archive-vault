import type { ArchiveItem } from "@/lib/types";
import { signHmacToken } from "@/lib/security";

export type StorageMode =
  | "huggingface"
  | "github-release"
  | "cdn"
  | "github"
  | "local";

export function getStorageMode(): StorageMode {
  const mode = (process.env.ARCHIVE_STORAGE_MODE || "github").toLowerCase().trim();
  if (mode === "huggingface" || mode === "hf") return "huggingface";
  if (mode === "github-release" || mode === "release") return "github-release";
  if (mode === "cdn" || mode === "archiveorg") return "cdn";
  if (mode === "local") return "local";
  return "github";
}

function encodeKeySegments(key: string): string {
  return key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

export function getSafeContentType(ext: string): string {
  switch (ext.toLowerCase()) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    case "pdf":
    case "ai":
      return "application/pdf";
    case "wav":
      return "audio/wav";
    case "mp3":
      return "audio/mpeg";
    case "ogg":
      return "audio/ogg";
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "otf":
      return "font/otf";
    case "ttf":
      return "font/ttf";
    case "woff":
      return "font/woff";
    case "woff2":
      return "font/woff2";
    case "glb":
      return "model/gltf-binary";
    case "gltf":
      return "model/gltf+json";
    case "md":
    case "txt":
    case "json":
    case "csv":
    case "bridgelabelsandratings":
      return "text/plain; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

export async function resolveAssetUrl(
  item: ArchiveItem,
  purpose: "download" | "preview"
): Promise<{
  url: string;
  mode: StorageMode;
  expiresInSeconds: number;
  proxied: boolean;
}> {
  const mode = getStorageMode();

  if (mode === "huggingface") {
    const repo = (process.env.HF_DATASET_REPO || "").trim();
    const branch = (process.env.HF_BRANCH || "main").trim();
    if (!repo) throw new Error("HF_DATASET_REPO ortam değişkeni ayarlı değil.");
    const suffix = purpose === "download" ? "?download=true" : "";
    const url = `https://huggingface.co/datasets/${repo}/resolve/${encodeURIComponent(
      branch
    )}/${encodeKeySegments(item.path)}${suffix}`;
    return { url, mode, expiresInSeconds: 300, proxied: false };
  }

  if (mode === "github-release") {
    const repo = (process.env.GH_RELEASE_REPO || "").trim();
    const tag = (process.env.GH_RELEASE_TAG || "v1.0.0").trim();
    if (!repo) throw new Error("GH_RELEASE_REPO ortam değişkeni ayarlı değil.");
    const safeName = item.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
    const assetName = `${item.id}__${safeName}`;
    const url = `https://github.com/${repo}/releases/download/${encodeURIComponent(
      tag
    )}/${encodeURIComponent(assetName)}`;
    return { url, mode, expiresInSeconds: 300, proxied: false };
  }

  if (mode === "cdn") {
    const base = (process.env.ARCHIVE_PUBLIC_BASE_URL || "").replace(/\/+$/, "");
    if (!base) throw new Error("ARCHIVE_PUBLIC_BASE_URL ortam değişkeni ayarlı değil.");
    const url = `${base}/${encodeKeySegments(item.path)}`;
    return { url, mode, expiresInSeconds: 300, proxied: false };
  }

  if (mode === "local") {
    const ticket = signHmacToken({ id: item.id, purpose }, 180);
    return {
      url: `/api/file-proxy?token=${encodeURIComponent(ticket)}`,
      mode,
      expiresInSeconds: 180,
      proxied: true,
    };
  }

  // Default: github raw (works out of the box)
  const repo = process.env.ARCHIVE_GITHUB_REPO || "havaianasdestruido/CNLeaks";
  const branch = process.env.ARCHIVE_GITHUB_BRANCH || "main";
  const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(
    branch
  )}/${encodeKeySegments(item.path)}`;

  return { url: rawUrl, mode: "github", expiresInSeconds: 300, proxied: false };
}
