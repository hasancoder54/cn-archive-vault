"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  Shield,
  Download,
  Eye,
  FolderOpen,
  FileImage,
  FileCode2,
  Layers,
  Box,
  Volume2,
  FileText,
  Film,
  Type,
  Archive,
  LayoutGrid,
  List,
  Lock,
  HardDrive,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import type { ArchiveItem, ArchiveManifest, ArchiveKind } from "@/lib/types";
import PreviewModal from "@/components/PreviewModal";

interface ArchiveExplorerProps {
  manifest: ArchiveManifest;
  storageMode: string;
  turnstileSiteKey: string | null;
}

const KIND_META: Record<
  ArchiveKind | "all",
  { label: string; color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  all: { label: "Tüm Türler", color: "text-slate-300 bg-slate-800/70 border-slate-700", icon: FolderOpen },
  image: { label: "Görsel", color: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30", icon: FileImage },
  vector: { label: "Vektör (.AI/.EPS)", color: "text-amber-300 bg-amber-500/15 border-amber-500/30", icon: FileCode2 },
  design: { label: "PSD Tasarım", color: "text-sky-300 bg-sky-500/15 border-sky-500/30", icon: Layers },
  model3d: { label: "3D Model", color: "text-cyan-300 bg-cyan-500/15 border-cyan-500/30", icon: Box },
  audio: { label: "Ses (.WAV)", color: "text-violet-300 bg-violet-500/15 border-violet-500/30", icon: Volume2 },
  animation: { label: "Animasyon (.FLA/.SWF)", color: "text-pink-300 bg-pink-500/15 border-pink-500/30", icon: Film },
  document: { label: "Belge (.PDF)", color: "text-rose-300 bg-rose-500/15 border-rose-500/30", icon: FileText },
  font: { label: "Font (.OTF)", color: "text-indigo-300 bg-indigo-500/15 border-indigo-500/30", icon: Type },
  archive: { label: "Arşiv (.ZIP)", color: "text-orange-300 bg-orange-500/15 border-orange-500/30", icon: Archive },
  video: { label: "Video", color: "text-teal-300 bg-teal-500/15 border-teal-500/30", icon: Film },
  other: { label: "Diğer", color: "text-slate-300 bg-slate-700/40 border-slate-600/40", icon: FolderOpen },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

async function solvePowChallenge(
  salt: string,
  difficultyHexZeros: number,
  signal: AbortSignal
): Promise<string> {
  const prefix = "0".repeat(difficultyHexZeros);
  const enc = new TextEncoder();
  let nonce = 0;
  while (nonce < 250_000) {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const candidate = nonce.toString(36);
    const hashBuf = await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${candidate}`));
    const bytes = new Uint8Array(hashBuf);
    let hex = "";
    for (let i = 0; i < Math.ceil(difficultyHexZeros / 2); i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    if (hex.startsWith(prefix)) return candidate;
    nonce++;
  }
  throw new Error("Doğrulama zaman aşımına uğradı.");
}

export default function ArchiveExplorer({
  manifest,
  storageMode,
  turnstileSiteKey,
}: ArchiveExplorerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedKind, setSelectedKind] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<"name" | "size_desc" | "size_asc" | "ext">("name");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState<number>(1);
  const pageSize = 24;

  const [previewItem, setPreviewItem] = useState<ArchiveItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const [toast, setToast] = useState<{ type: "ok" | "err"; message: string } | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const activeAbortRef = useRef<AbortController | null>(null);

  // Cooldown countdown timer to block rapid button clicking
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const t = setTimeout(() => setCooldownSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSeconds]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Filter change helpers reset pagination cleanly without an effect
  function changeCategory(cat: string) {
    setSelectedCategory(cat);
    setPage(1);
  }
  function changeKind(kind: string) {
    setSelectedKind(kind);
    setPage(1);
  }
  function changeSearch(val: string) {
    setSearchQuery(val);
    setPage(1);
  }
  function changeSort(val: typeof sortBy) {
    setSortBy(val);
    setPage(1);
  }

  // Optional Turnstile script loader
  useEffect(() => {
    if (!turnstileSiteKey) return;
    const win = window as unknown as {
      onTurnstileArchiveSuccess?: (token: string) => void;
    };
    win.onTurnstileArchiveSuccess = (token: string) => {
      setTurnstileToken(token);
    };
    const existing = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    if (!existing) {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }
  }, [turnstileSiteKey]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = manifest.items.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (selectedKind !== "all" && item.kind !== selectedKind) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.subcategory.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.ext.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "size_desc") sorted.sort((a, b) => b.size - a.size);
    else if (sortBy === "size_asc") sorted.sort((a, b) => a.size - b.size);
    else if (sortBy === "ext") sorted.sort((a, b) => a.ext.localeCompare(b.ext) || a.name.localeCompare(b.name));
    else sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [manifest.items, selectedCategory, selectedKind, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const pagedItems = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  async function handleDownload(item: ArchiveItem) {
    if (downloadingId || cooldownSeconds > 0) return;
    if (turnstileSiteKey && !turnstileToken) {
      setToast({ type: "err", message: "Lütfen önce bot doğrulamasını (Turnstile) tamamlayın." });
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setDownloadingId(item.id);
    try {
      const chRes = await fetch("/api/challenge", {
        method: "POST",
        signal: controller.signal,
      });
      const chData = await chRes.json();
      if (!chRes.ok) {
        setToast({ type: "err", message: chData.error || "Güvenlik testi alınamadı." });
        return;
      }

      const powSolution = await solvePowChallenge(
        chData.salt,
        chData.difficultyHexZeros,
        controller.signal
      );

      const res = await fetch("/api/download-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          challengeToken: chData.token,
          powSolution,
          turnstileToken,
        }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        if (typeof data.retryAfterSeconds === "number") {
          setCooldownSeconds(data.retryAfterSeconds);
        }
        setToast({ type: "err", message: data.error || "İndirme başlatılamadı." });
        return;
      }

      // Trigger browser download safely
      const a = document.createElement("a");
      a.href = data.url;
      a.download = data.filename;
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();

      setCooldownSeconds(4);
      setToast({
        type: "ok",
        message: `${item.name} için güvenli indirme bağlantısı oluşturuldu.`,
      });
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setToast({ type: "err", message: "Ağ hatası oluştu. Lütfen tekrar deneyin." });
      }
    } finally {
      setDownloadingId(null);
    }
  }

  const availableKinds = useMemo(() => {
    return Object.entries(manifest.kinds)
      .filter(([, count]) => count > 0)
      .map(([kind, count]) => ({ kind: kind as ArchiveKind, count }));
  }, [manifest.kinds]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080a0f]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Archive className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h1 className="font-bold text-sm sm:text-base tracking-tight text-white">
                CN ARCHIVE VAULT
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                {manifest.totalFiles} Dosya • {(manifest.totalBytes / 1024 / 1024).toFixed(1)} MB • Depolama:{" "}
                <span className="text-cyan-400 font-mono uppercase">{storageMode}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs">
              <Shield className="w-3.5 h-3.5" />
              Rate-Limit & Anti-Brute-Force Aktif
            </span>
            <Link
              href="/guide"
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition"
            >
              <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Barındırma Rehberi</span>
              <span className="sm:hidden">Rehber</span>
            </Link>
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Güvenlik</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl border shadow-2xl flex items-center gap-2.5 text-xs sm:text-sm backdrop-blur-md ${
              toast.type === "ok"
                ? "bg-emerald-950/90 border-emerald-500/40 text-emerald-200"
                : "bg-rose-950/90 border-rose-500/40 text-rose-200"
            }`}
          >
            {toast.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Category Selector Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Arşiv Kategorileri
            </h2>
            {cooldownSeconds > 0 && (
              <span className="text-xs text-amber-300 font-mono">
                Anti-Spam Bekleme: {cooldownSeconds}s
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => changeCategory("all")}
              className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/10"
                  : "bg-[#0e121b] border-slate-800/90 hover:border-slate-700"
              }`}
            >
              <div className="text-xs text-slate-400">Tümü</div>
              <div className="text-base font-bold text-white mt-0.5">Tüm Arşiv</div>
              <div className="text-xs font-mono text-cyan-300 mt-2">
                {manifest.totalFiles} dosya • {(manifest.totalBytes / 1024 / 1024).toFixed(0)} MB
              </div>
            </button>

            {manifest.categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => changeCategory(cat.name)}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                  selectedCategory === cat.name
                    ? "bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/10"
                    : "bg-[#0e121b] border-slate-800/90 hover:border-slate-700"
                }`}
              >
                <div className="text-xs text-slate-400">Koleksiyon</div>
                <div className="text-base font-bold text-white truncate mt-0.5">{cat.name}</div>
                <div className="text-xs font-mono text-slate-300 mt-2">
                  {cat.count} dosya • {(cat.totalBytes / 1024 / 1024).toFixed(1)} MB
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        <section className="bg-[#0e121b] border border-slate-800/90 rounded-2xl p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => changeSearch(e.target.value)}
                placeholder="Dosya adı, alt klasör veya uzantı ara (örn: gumball, .ai, .psd, .wav, storyboard)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => changeSort(e.target.value as typeof sortBy)}
                className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-cyan-500"
              >
                <option value="name">İsme Göre (A-Z)</option>
                <option value="size_desc">Boyut (Büyükten Küçüğe)</option>
                <option value="size_asc">Boyut (Küçükten Büyüğe)</option>
                <option value="ext">Dosya Uzantısı</option>
              </select>

              <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === "grid" ? "bg-slate-800 text-cyan-300" : "text-slate-400"
                  }`}
                  title="Kart Görünümü"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === "list" ? "bg-slate-800 text-cyan-300" : "text-slate-400"
                  }`}
                  title="Liste Görünümü"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Kind Filter Pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => changeKind("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                selectedKind === "all"
                  ? "bg-cyan-500 text-slate-950 border-cyan-400 font-semibold"
                  : "bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-700"
              }`}
            >
              Tümü ({manifest.totalFiles})
            </button>

            {availableKinds.map(({ kind, count }) => {
              const meta = KIND_META[kind] || KIND_META.other;
              const Icon = meta.icon;
              const active = selectedKind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => changeKind(kind)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? "bg-cyan-500 text-slate-950 border-cyan-400 font-semibold"
                      : "bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {meta.label} ({count})
                </button>
              );
            })}
          </div>

          {turnstileSiteKey && (
            <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs text-slate-400">
                İndirmeler Cloudflare Turnstile bot koruması ile korunmaktadır:
              </span>
              <div
                className="cf-turnstile"
                data-sitekey={turnstileSiteKey}
                data-callback="onTurnstileArchiveSuccess"
                data-theme="dark"
              />
            </div>
          )}
        </section>

        {/* Results Info */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Toplam <strong className="text-white">{filteredItems.length}</strong> dosya listeleniyor
            {selectedCategory !== "all" ? ` • Kategori: ${selectedCategory}` : ""}
          </span>
          <span>
            Sayfa {page} / {totalPages}
          </span>
        </div>

        {/* File Grid / List */}
        {pagedItems.length === 0 ? (
          <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-12 text-center space-y-2">
            <FolderOpen className="w-10 h-10 text-slate-600 mx-auto" />
            <p className="text-sm text-slate-300 font-medium">Eşleşen dosya bulunamadı.</p>
            <p className="text-xs text-slate-500">Arama terimini veya kategori filtresini değiştirin.</p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pagedItems.map((item) => {
              const meta = KIND_META[item.kind] || KIND_META.other;
              const Icon = meta.icon;
              const isBusy = downloadingId === item.id;
              return (
                <article
                  key={item.id}
                  className="group bg-[#0e121b] hover:bg-[#121826] border border-slate-800/90 hover:border-cyan-500/40 rounded-2xl p-4 flex flex-col justify-between gap-4 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono uppercase ${meta.color}`}
                      >
                        <Icon className="w-3.5 h-3.5" />.{item.ext}
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        {formatBytes(item.size)}
                      </span>
                    </div>

                    <div>
                      <h3
                        className="text-sm font-semibold text-white truncate"
                        title={item.name}
                      >
                        {item.name}
                      </h3>
                      <p
                        className="text-[11px] text-slate-400 truncate mt-1"
                        title={`${item.category} / ${item.subcategory}`}
                      >
                        {item.category} • {item.subcategory}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800/70">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-400" />
                      Önizle
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(item)}
                      disabled={Boolean(downloadingId) || cooldownSeconds > 0}
                      className="flex-1 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-50 border border-cyan-500/30 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      {cooldownSeconds > 0 ? `${cooldownSeconds}s` : "İndir"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#0e121b] border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800/70">
            {pagedItems.map((item) => {
              const meta = KIND_META[item.kind] || KIND_META.other;
              const isBusy = downloadingId === item.id;
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-slate-900/50 transition"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono uppercase shrink-0 ${meta.color}`}
                    >
                      .{item.ext}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {item.category} / {item.subcategory}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-slate-400 w-20 text-right">
                      {formatBytes(item.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-400" /> Önizle
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(item)}
                      disabled={Boolean(downloadingId) || cooldownSeconds > 0}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-50 border border-cyan-500/30 text-xs font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      İndir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-40 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Önceki
            </button>
            <span className="px-4 py-2 text-xs font-mono text-slate-300">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-40 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              Sonraki <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>

      <PreviewModal
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        onDownload={handleDownload}
        downloadingId={downloadingId}
        cooldownSeconds={cooldownSeconds}
      />
    </div>
  );
}
