import { NextRequest, NextResponse } from "next/server";
import { getManifest } from "@/lib/manifest";
import { checkRateLimit, logSecurityEvent } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit("api", ip);
  if (!rl.allowed) {
    logSecurityEvent("rate_limit", ip, "API /api/files rate limit exceeded");
    return NextResponse.json(
      { error: "Çok fazla arama isteği. Lütfen bekleyin." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const sp = request.nextUrl.searchParams;
  const q = (sp.get("q") || "").trim().toLowerCase().slice(0, 100);
  const category = (sp.get("category") || "").trim();
  const kind = (sp.get("kind") || "").trim();
  const ext = (sp.get("ext") || "").trim().toLowerCase();
  const sort = sp.get("sort") || "name";
  const page = Math.max(1, Math.min(500, Number(sp.get("page") || 1) || 1));
  const limit = Math.max(1, Math.min(60, Number(sp.get("limit") || 24) || 24));

  const manifest = getManifest();
  let filtered = manifest.items;

  if (category && category !== "all") {
    filtered = filtered.filter((item) => item.category === category);
  }
  if (kind && kind !== "all") {
    filtered = filtered.filter((item) => item.kind === kind);
  }
  if (ext && ext !== "all") {
    filtered = filtered.filter((item) => item.ext === ext);
  }
  if (q) {
    filtered = filtered.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.subcategory.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.ext.toLowerCase().includes(q)
    );
  }

  const sorted = [...filtered];
  if (sort === "size_desc") sorted.sort((a, b) => b.size - a.size);
  else if (sort === "size_asc") sorted.sort((a, b) => a.size - b.size);
  else if (sort === "ext") sorted.sort((a, b) => a.ext.localeCompare(b.ext) || a.name.localeCompare(b.name));
  else sorted.sort((a, b) => a.name.localeCompare(b.name));

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const items = sorted.slice(start, start + limit);

  return NextResponse.json({
    total,
    page: safePage,
    limit,
    totalPages,
    items,
  });
}
