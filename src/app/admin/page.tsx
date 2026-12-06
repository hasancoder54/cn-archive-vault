"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Lock,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  RefreshCw,
  Activity,
} from "lucide-react";

interface AdminStats {
  authenticated: boolean;
  storageMode: string;
  manifest: {
    generatedAt: string;
    source: string;
    totalFiles: number;
    skippedJunkFiles: number;
    totalBytes: number;
  };
  security: {
    activeTrackedKeys: number;
    activeLockouts: number;
    redisEnabled: boolean;
    turnstileEnabled: boolean;
    recentEvents: {
      timestamp: string;
      type: string;
      ip: string;
      detail: string;
    }[];
  };
}

export default function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [checking, setChecking] = useState(true);
  const [accessKey, setAccessKey] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function fetchStats() {
    setChecking(true);
    try {
      const res = await fetch("/api/admin/stats", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as AdminStats;
        setStats(data);
      } else {
        setStats(null);
      }
    } catch {
      setStats(null);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/stats", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          setStats((await res.json()) as AdminStats);
        } else {
          setStats(null);
        }
      })
      .catch(() => {
        if (active) setStats(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || !accessKey) return;
    setSubmitting(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Giriş başarısız.");
        return;
      }
      setAccessKey("");
      await fetchStats();
    } catch {
      setLoginError("Bağlantı hatası.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setStats(null);
  }

  return (
    <div className="min-h-screen bg-[#080a0f] text-slate-100">
      <header className="border-b border-slate-800/80 bg-[#080a0f]/90 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
            Arşive Dön
          </Link>
          <span className="text-xs font-mono text-amber-400">GÜVENLİK MERKEZİ</span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        {checking ? (
          <div className="text-center py-20 text-slate-400 text-sm">Oturum kontrol ediliyor...</div>
        ) : !stats ? (
          <div className="max-w-md mx-auto bg-[#0e121b] border border-slate-800 rounded-2xl p-6 space-y-5 mt-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                <Lock className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">Güvenlik Merkezi Girişi</h1>
                <p className="text-xs text-slate-400">
                  Brute-force korumalı yönetici paneli (5 hatalı denemede IP kilitlenir)
                </p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  ADMIN_ACCESS_KEY
                </label>
                <input
                  type="password"
                  value={accessKey}
                  onChange={(e) => setAccessKey(e.target.value)}
                  placeholder="Erişim anahtarını girin..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-400"
                  required
                />
              </div>

              {loginError && (
                <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
              >
                {submitting ? "Doğrulanıyor..." : "Giriş Yap"}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-6 h-6 text-emerald-400" />
                  Güvenlik & Telemetri Paneli
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Kaynak: <span className="font-mono text-slate-300">{stats.manifest.source}</span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchStats}
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Yenile
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 hover:bg-rose-500/25 text-rose-300 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Çıkış
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-400">Depolama Modu</div>
                <div className="text-xl font-bold text-cyan-400 uppercase mt-1">{stats.storageMode}</div>
              </div>
              <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-400">Upstash Redis Limiter</div>
                <div className="text-xl font-bold text-white mt-1">
                  {stats.security.redisEnabled ? "Aktif" : "Bellek Yedeği"}
                </div>
              </div>
              <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-400">Turnstile Bot Koruma</div>
                <div className="text-xl font-bold text-white mt-1">
                  {stats.security.turnstileEnabled ? "Aktif" : "Opsiyonel (Pasif)"}
                </div>
              </div>
              <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-400">Aktif Brute-Force Kilidi</div>
                <div className="text-xl font-bold text-amber-400 mt-1">
                  {stats.security.activeLockouts} IP
                </div>
              </div>
            </div>

            <div className="bg-[#0e121b] border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="w-4 h-4 text-cyan-400" />
                Son Güvenlik Olayları
              </div>
              <div className="divide-y divide-slate-800/70 max-h-[420px] overflow-y-auto">
                {stats.security.recentEvents.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">Henüz kaydedilmiş olay yok.</p>
                ) : (
                  stats.security.recentEvents.map((ev, i) => (
                    <div key={i} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="px-2 py-0.5 rounded bg-slate-800 font-mono text-cyan-300">
                          {ev.type}
                        </span>
                        <span className="text-slate-200">{ev.detail}</span>
                      </div>
                      <div className="font-mono text-slate-400">
                        {ev.ip} • {new Date(ev.timestamp).toLocaleTimeString("tr-TR")}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
