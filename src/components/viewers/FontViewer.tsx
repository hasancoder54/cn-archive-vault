"use client";

import { useEffect, useState } from "react";
import { Type } from "lucide-react";

interface FontViewerProps {
  url: string;
  filename: string;
  id: string;
}

export default function FontViewer({ url, filename, id }: FontViewerProps) {
  const family = `ArchiveFont_${id}`;
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [errorUrl, setErrorUrl] = useState<string | null>(null);
  const [sampleText, setSampleText] = useState(
    "The Amazing World of Gumball — Pijamalı hasta yağız şoföre çabucak güvendi 0123456789"
  );
  const [fontSize, setFontSize] = useState(36);

  useEffect(() => {
    let cancelled = false;
    const font = new FontFace(family, `url("${url}")`);
    font
      .load()
      .then((loadedFace) => {
        if (cancelled) return;
        document.fonts.add(loadedFace);
        setLoadedUrl(url);
      })
      .catch(() => {
        if (!cancelled) setErrorUrl(url);
      });

    return () => {
      cancelled = true;
    };
  }, [url, family]);

  const loaded = loadedUrl === url;
  const hasError = errorUrl === url;

  return (
    <div className="w-full bg-[#0d111a] border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2 text-sm text-cyan-300 font-medium">
          <Type className="w-4 h-4" />
          <span>{filename}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span>Boyut: {fontSize}px</span>
          <input
            type="range"
            min={16}
            max={84}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="accent-cyan-400"
          />
        </div>
      </div>

      <input
        type="text"
        value={sampleText}
        onChange={(e) => setSampleText(e.target.value)}
        placeholder="Önizleme metni yazın..."
        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-200 focus:outline-none focus:border-cyan-500"
      />

      {hasError ? (
        <p className="text-amber-300 text-sm">
          Font tarayıcıya yüklenemedi. Dosyayı indirip sisteminize kurabilirsiniz.
        </p>
      ) : (
        <div
          style={{
            fontFamily: loaded ? `"${family}", sans-serif` : "inherit",
            fontSize: `${fontSize}px`,
            lineHeight: 1.25,
          }}
          className="p-6 rounded-xl bg-slate-950 border border-slate-800/80 text-white break-words min-h-[160px]"
        >
          {loaded ? sampleText : "Font yükleniyor..."}
        </div>
      )}
    </div>
  );
}
