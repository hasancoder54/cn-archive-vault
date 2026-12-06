"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  X,
  Download,
  Loader2,
  AlertTriangle,
  FileCode2,
  Film,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Grid,
  ShieldCheck,
} from "lucide-react";
import type { ArchiveItem } from "@/lib/types";

const PsdViewer = dynamic(() => import("@/components/viewers/PsdViewer"), {
  ssr: false,
  loading: () => <div className="p-8 text-center text-cyan-400 text-sm">PSD motoru yükleniyor...</div>,
});

const Model3DViewer = dynamic(() => import("@/components/viewers/Model3DViewer"), {
  ssr: false,
  loading: () => <div className="p-8 text-center text-cyan-400 text-sm">3D WebGL motoru yükleniyor...</div>,
});

const AudioViewer = dynamic(() => import("@/components/viewers/AudioViewer"), {
  ssr: false,
});

const FontViewer = dynamic(() => import("@/components/viewers/FontViewer"), {
  ssr: false,
});

const ZipViewer = dynamic(() => import("@/components/viewers/ZipViewer"), {
  ssr: false,
});

interface PreviewModalProps {
  item: ArchiveItem | null;
  onClose: () => void;
  onDownload: (item: ArchiveItem) => void;
  downloadingId: string | null;
  cooldownSeconds: number;
}

const HEAVY_THRESHOLD_BYTES = 18 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function PreviewModalInner({
  item,
  onClose,
  onDownload,
  downloadingId,
  cooldownSeconds,
}: {
  item: ArchiveItem;
  onClose: () => void;
  onDownload: (item: ArchiveItem) => void;
  downloadingId: string | null;
  cooldownSeconds: number;
}) {
  const needsHeavyConfirm =
    item.size > HEAVY_THRESHOLD_BYTES &&
    (["psd", "ai", "pdf", "zip"].includes(item.ext) || item.kind === "model3d");

  const [confirmedHeavy, setConfirmedHeavy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [binaryBuffer, setBinaryBuffer] = useState<ArrayBuffer | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<"pdf" | "postscript" | null>(null);
  const [psMeta, setPsMeta] = useState<string[]>([]);
  const [doneLoading, setDoneLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgZoom, setImgZoom] = useState(1);
  const [imgChecker, setImgChecker] = useState(true);

  const shouldFetch = !needsHeavyConfirm || confirmedHeavy;

  useEffect(() => {
    if (!shouldFetch) return;

    const controller = new AbortController();
    let createdBlob: string | null = null;

    async function loadPreview() {
      try {
        const res = await fetch("/api/preview-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Önizleme adresi alınamadı.");
        }

        const assetUrl = data.url as string;
        setPreviewUrl(assetUrl);

        const needsBinary =
          item.ext === "psd" ||
          item.ext === "pdf" ||
          item.ext === "ai" ||
          item.ext === "zip" ||
          item.ext === "eps" ||
          ["md", "txt", "json", "csv", "bridgelabelsandratings"].includes(item.ext);

        if (needsBinary) {
          const binRes = await fetch(assetUrl, { signal: controller.signal });
          if (!binRes.ok) {
            throw new Error(`Dosya indirilemedi (HTTP ${binRes.status}).`);
          }

          if (["md", "txt", "json", "csv", "bridgelabelsandratings"].includes(item.ext)) {
            const txt = await binRes.text();
            setTextContent(txt.slice(0, 200_000));
          } else {
            const buf = await binRes.arrayBuffer();
            if (item.ext === "psd" || item.ext === "zip") {
              setBinaryBuffer(buf);
            } else if (item.ext === "pdf" || item.ext === "ai") {
              const header = new TextDecoder("ascii").decode(buf.slice(0, 1024));
              if (header.includes("%PDF-")) {
                setAiStatus("pdf");
                createdBlob = URL.createObjectURL(new Blob([buf], { type: "application/pdf" }));
                setBlobUrl(createdBlob);
              } else {
                setAiStatus("postscript");
                const lines = header
                  .split(/\r?\n/)
                  .filter((l) => l.startsWith("%%") || l.startsWith("%!"))
                  .slice(0, 16);
                setPsMeta(lines);
              }
            } else if (item.ext === "eps") {
              const header = new TextDecoder("ascii").decode(buf.slice(0, 2048));
              const lines = header
                .split(/\r?\n/)
                .filter((l) => l.startsWith("%%") || l.startsWith("%!"))
                .slice(0, 18);
              setPsMeta(lines);
            }
          }
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setError(
          e instanceof Error
            ? e.message
            : "Önizleme yüklenemedi. CORS ayarı eksik olabilir veya dosyayı doğrudan indirebilirsiniz."
        );
      } finally {
        if (!controller.signal.aborted) {
          setDoneLoading(true);
        }
      }
    }

    loadPreview();

    return () => {
      controller.abort();
      if (createdBlob) URL.revokeObjectURL(createdBlob);
    };
  }, [item, shouldFetch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isHeavyPrompt = needsHeavyConfirm && !confirmedHeavy;
  const loading = shouldFetch && !doneLoading;
  const isDownloading = downloadingId === item.id;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-[#0e121b] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-[#111622]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[11px] uppercase">
                .{item.ext}
              </span>
              <span className="text-xs text-slate-400 truncate">
                {item.category} / {item.subcategory}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-white truncate mt-1">
              {item.name}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">
              {formatBytes(item.size)}
            </span>
            <button
              type="button"
              onClick={() => onDownload(item)}
              disabled={isDownloading || cooldownSeconds > 0}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-semibold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {isDownloading
                ? "Hazırlanıyor..."
                : cooldownSeconds > 0
                ? `Bekleyin (${cooldownSeconds}s)`
                : "Güvenli İndir"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="Kapat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {isHeavyPrompt ? (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-6 text-center space-y-4 max-w-lg mx-auto my-8">
              <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
              <h3 className="text-base font-semibold text-white">
                Büyük Dosya Önizleme Uyarısı ({formatBytes(item.size)})
              </h3>
              <p className="text-sm text-slate-300">
                Bu dosya büyük boyutlu olduğu için tarayıcıda önizleme açmak{" "}
                <strong>{formatBytes(item.size)}</strong> veri çekecektir. Devam etmek istiyor musunuz?
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmedHeavy(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  Evet, Tarayıcıda Önizle
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(item)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm cursor-pointer"
                >
                  Doğrudan İndir
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-cyan-400">
              <Loader2 className="w-8 h-8 animate-spin" />
              <span className="text-sm">Dosya güvenli kaynaktan yükleniyor...</span>
            </div>
          ) : error ? (
            <div className="py-12 text-center space-y-3 max-w-lg mx-auto">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <p className="text-sm text-amber-200">{error}</p>
              <button
                type="button"
                onClick={() => onDownload(item)}
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Doğrudan İndirmeyi Dene
              </button>
            </div>
          ) : (
            <>
              {item.kind === "image" && previewUrl && (
                <div className="space-y-3">
                  <div className="flex items-center justify-end gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setImgChecker((v) => !v)}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
                    >
                      <Grid className="w-3.5 h-3.5" /> Izgara
                    </button>
                    <button
                      type="button"
                      onClick={() => setImgZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono w-12 text-center">{Math.round(imgZoom * 100)}%</span>
                    <button
                      type="button"
                      onClick={() => setImgZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div
                    className={`rounded-xl border border-slate-800 overflow-auto flex items-center justify-center p-6 min-h-[360px] max-h-[60vh] ${
                      imgChecker ? "checkerboard-bg" : "bg-slate-950"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt={item.name}
                      style={{ transform: `scale(${imgZoom})` }}
                      className="max-w-full max-h-[54vh] object-contain transition-transform"
                    />
                  </div>
                </div>
              )}

              {item.ext === "psd" && binaryBuffer && (
                <PsdViewer buffer={binaryBuffer} filename={item.name} />
              )}

              {(item.ext === "pdf" || item.ext === "ai") && aiStatus === "pdf" && blobUrl && (
                <div className="space-y-2">
                  {item.ext === "ai" && (
                    <div className="px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-200 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      Bu Adobe Illustrator (.ai) dosyası PDF uyumlu vektör akışı içerdiği için doğrudan tarayıcıda görüntüleniyor.
                    </div>
                  )}
                  <iframe
                    src={blobUrl}
                    title={item.name}
                    className="w-full h-[62vh] rounded-xl border border-slate-800 bg-white"
                  />
                </div>
              )}

              {((item.ext === "ai" && aiStatus === "postscript") || item.ext === "eps") && (
                <div className="bg-[#0d111a] border border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <FileCode2 className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-white">
                        PostScript / Vektör Belgesi (.{item.ext.toUpperCase()})
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Bu dosya saf PostScript vektör komutları içerir; düzenlenebilir tam vektör çizimi için indirip Adobe Illustrator, Inkscape veya Affinity Designer ile açabilirsiniz.
                      </p>
                    </div>
                  </div>
                  {psMeta.length > 0 && (
                    <pre className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-300 overflow-x-auto">
                      {psMeta.join("\n")}
                    </pre>
                  )}
                </div>
              )}

              {item.kind === "model3d" && previewUrl && (
                <Model3DViewer url={previewUrl} ext={item.ext} filename={item.name} />
              )}

              {item.kind === "audio" && previewUrl && (
                <AudioViewer url={previewUrl} filename={item.name} />
              )}

              {item.kind === "video" && previewUrl && (
                <video
                  controls
                  src={previewUrl}
                  className="w-full max-h-[60vh] rounded-xl bg-black border border-slate-800"
                />
              )}

              {item.kind === "font" && previewUrl && (
                <FontViewer url={previewUrl} filename={item.name} id={item.id} />
              )}

              {item.ext === "zip" && binaryBuffer && (
                <ZipViewer buffer={binaryBuffer} filename={item.name} />
              )}

              {textContent !== null && (
                <pre className="p-5 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm font-mono text-slate-200 overflow-auto max-h-[60vh] whitespace-pre-wrap">
                  {textContent}
                </pre>
              )}

              {(item.ext === "fla" || item.ext === "swf" || item.kind === "other") && (
                <div className="bg-[#0d111a] border border-slate-800 rounded-xl p-6 text-center space-y-3 max-w-lg mx-auto my-6">
                  <Film className="w-10 h-10 text-purple-400 mx-auto" />
                  <h4 className="text-base font-semibold text-white">
                    {item.ext === "fla"
                      ? "Adobe Animate / Flash Kaynak Dosyası (.FLA)"
                      : item.ext === "swf"
                      ? "Shockwave Flash Animasyonu (.SWF)"
                      : `Arşiv Dosyası (.${item.ext.toUpperCase()})`}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-400">
                    {item.ext === "fla"
                      ? "Karakter rigleri ve vektör kuklaları içeren kaynak dosyasıdır. Açmak için indirip Adobe Animate / Flash CS5+ veya JPEXS/Ruffle araçlarını kullanabilirsiniz."
                      : "Bu format tarayıcı içinde doğrudan çalıştırılamaz. Güvenlik nedeniyle yalnızca indirerek yerel uygulamanızda açmanız önerilir."}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-slate-800 bg-[#0b0e16] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            İzole Önizleme • XSS & Çalıştırılabilir Kod Koruması Aktif
          </span>
          <span className="font-mono truncate max-w-md" title={item.path}>
            Anahtar: {item.path}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function PreviewModal(props: PreviewModalProps) {
  if (!props.item) return null;
  return <PreviewModalInner key={props.item.id} {...props} item={props.item} />;
}
