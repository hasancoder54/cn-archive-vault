"use client";

import { useMemo } from "react";
import { unzipSync } from "fflate";
import { Archive, File as FileIcon } from "lucide-react";

interface ZipViewerProps {
  buffer: ArrayBuffer;
  filename: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export default function ZipViewer({ buffer, filename }: ZipViewerProps) {
  const parsed = useMemo(() => {
    try {
      const files = unzipSync(new Uint8Array(buffer));
      const entries = Object.entries(files)
        .filter(
          ([name]) =>
            !name.endsWith("/") &&
            !name.includes("__MACOSX") &&
            !name.split("/").pop()?.startsWith("._")
        )
        .map(([name, content]) => ({ name, size: content.byteLength }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { entries, error: null as string | null };
    } catch (e) {
      return {
        entries: [] as { name: string; size: number }[],
        error: e instanceof Error ? e.message : "ZIP içeriği okunamadı.",
      };
    }
  }, [buffer]);

  return (
    <div className="w-full bg-[#0d111a] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between text-xs text-slate-300">
        <span className="flex items-center gap-2 font-medium">
          <Archive className="w-4 h-4 text-amber-400" />
          {filename}
        </span>
        <span>{parsed.entries.length} dosya</span>
      </div>
      <div className="max-h-[52vh] overflow-y-auto divide-y divide-slate-800/60">
        {parsed.error && <p className="p-6 text-amber-300 text-sm">{parsed.error}</p>}
        {parsed.entries.map((entry) => (
          <div
            key={entry.name}
            className="px-4 py-2 flex items-center justify-between text-xs hover:bg-slate-900/50"
          >
            <span className="flex items-center gap-2 text-slate-200 font-mono truncate pr-4">
              <FileIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              {entry.name}
            </span>
            <span className="text-slate-400 font-mono shrink-0">{formatBytes(entry.size)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
