"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { readPsd, type Layer } from "ag-psd";
import { Layers, ZoomIn, ZoomOut, Grid } from "lucide-react";

interface PsdViewerProps {
  buffer: ArrayBuffer;
  filename: string;
}

function collectLayerNames(
  layers: Layer[] | undefined,
  depth = 0
): { name: string; depth: number; hidden: boolean }[] {
  if (!layers) return [];
  const out: { name: string; depth: number; hidden: boolean }[] = [];
  for (const l of layers) {
    out.push({
      name: l.name || "(İsimsiz Katman)",
      depth,
      hidden: Boolean(l.hidden),
    });
    if (l.children) {
      out.push(...collectLayerNames(l.children, depth + 1));
    }
    if (out.length > 80) break;
  }
  return out;
}

export default function PsdViewer({ buffer, filename }: PsdViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [checker, setChecker] = useState(true);

  const parsed = useMemo(() => {
    try {
      const psd = readPsd(buffer);
      return {
        psd,
        dims: { width: psd.width, height: psd.height },
        layers: collectLayerNames(psd.children),
        error: psd.canvas
          ? null
          : "PSD dosyasında birleştirilmiş (composite) önizleme katmanı bulunamadı. Dosyayı indirip Photoshop ile açabilirsiniz.",
      };
    } catch (e) {
      return {
        psd: null,
        dims: null,
        layers: [],
        error: e instanceof Error ? e.message : "PSD ayrıştırılamadı.",
      };
    }
  }, [buffer]);

  useEffect(() => {
    const targetCanvas = canvasRef.current;
    const psd = parsed.psd;
    if (!targetCanvas || !psd || !psd.canvas) return;
    targetCanvas.width = psd.width;
    targetCanvas.height = psd.height;
    const ctx = targetCanvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, psd.width, psd.height);
      ctx.drawImage(psd.canvas, 0, 0);
    }
  }, [parsed]);

  return (
    <div className="flex flex-col lg:flex-row gap-4 w-full h-full min-h-[420px]">
      <div className="flex-1 flex flex-col bg-[#0d111a] border border-slate-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/70 text-xs text-slate-300">
          <span>
            {filename} {parsed.dims ? `• ${parsed.dims.width} × ${parsed.dims.height} px` : ""}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setChecker((c) => !c)}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
              title="Şeffaf Arkaplan Izgarası"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.2).toFixed(2))))}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono w-12 text-center">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className={`flex-1 overflow-auto flex items-center justify-center p-4 min-h-[340px] max-h-[60vh] ${
            checker ? "checkerboard-bg" : "bg-slate-950"
          }`}
        >
          {parsed.error && (
            <p className="text-amber-300 text-sm text-center max-w-md">{parsed.error}</p>
          )}
          <canvas
            ref={canvasRef}
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "center center",
              display: parsed.error ? "none" : "block",
            }}
            className="max-w-full max-h-[55vh] object-contain shadow-2xl transition-transform"
          />
        </div>
      </div>

      <div className="w-full lg:w-64 bg-[#0d111a] border border-slate-800 rounded-xl p-3 flex flex-col max-h-[60vh]">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 pb-2 border-b border-slate-800">
          <Layers className="w-4 h-4 text-cyan-400" />
          Katmanlar ({parsed.layers.length})
        </div>
        <div className="flex-1 overflow-y-auto mt-2 space-y-1 text-xs">
          {parsed.layers.length === 0 ? (
            <p className="text-slate-500 italic">Katman listesi yok.</p>
          ) : (
            parsed.layers.map((layer, idx) => (
              <div
                key={idx}
                style={{ paddingLeft: `${8 + layer.depth * 12}px` }}
                className={`py-1 pr-2 rounded truncate ${
                  layer.hidden ? "text-slate-500 line-through" : "text-slate-200 bg-slate-900/50"
                }`}
                title={layer.name}
              >
                {layer.name}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
