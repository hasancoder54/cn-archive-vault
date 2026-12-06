"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";

interface AudioViewerProps {
  url: string;
  filename: string;
}

export default function AudioViewer({ url, filename }: AudioViewerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas) return;

    const ctx2d = canvas.getContext("2d");
    let animId = 0;

    const drawIdle = () => {
      if (!ctx2d) return;
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      const bars = 48;
      const barW = canvas.width / bars;
      for (let i = 0; i < bars; i++) {
        const h = playing
          ? 14 + Math.abs(Math.sin(Date.now() * 0.006 + i * 0.45)) * (canvas.height - 24)
          : 12 + Math.abs(Math.sin(i * 0.5)) * 22;
        ctx2d.fillStyle = playing ? "#22d3ee" : "#334155";
        ctx2d.fillRect(i * barW + 2, canvas.height / 2 - h / 2, barW - 4, h);
      }
      if (playing) {
        animId = requestAnimationFrame(drawIdle);
      }
    };

    drawIdle();
    return () => cancelAnimationFrame(animId);
  }, [playing]);

  return (
    <div className="w-full bg-[#0d111a] border border-slate-800 rounded-xl p-6 flex flex-col items-center gap-4">
      <div className="flex items-center gap-2 text-cyan-300 font-medium text-sm">
        <Volume2 className="w-5 h-5" />
        <span>{filename}</span>
      </div>
      <canvas
        ref={canvasRef}
        width={600}
        height={110}
        className="w-full max-w-xl h-28 rounded-lg bg-slate-950/90 border border-slate-800/80"
      />
      <audio
        ref={audioRef}
        controls
        src={url}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        className="w-full max-w-xl"
      />
    </div>
  );
}
