import Link from "next/link";
import {
  ArrowLeft,
  Database,
  ShieldCheck,
  Terminal,
  AlertTriangle,
  CheckCircle2,
  Server,
  Sparkles,
  CreditCard,
} from "lucide-react";

export default function GuidePage() {
  return (
    <div className="min-h-screen bg-[#080a0f] text-slate-100">
      <header className="border-b border-slate-800/80 bg-[#080a0f]/90 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
            Arşive Dön
          </Link>
          <span className="text-xs font-mono text-emerald-400">%100 KARTSIZ BARINDIRMA REHBERİ</span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <section className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
            <CreditCard className="w-3.5 h-3.5" />
            Kredi Kartı / Banka Kartı Bilgisi Kesinlikle Gerekmez
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            885 MB+ Arşiv Dosyaları Kartsız ve Ücretsiz Nasıl Barındırılır?
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Vercel uygulama sunucusu olduğu için büyük arşiv dosyalarını doğrudan sitenin içine
            koymuyoruz. Bunun yerine <strong className="text-white">arayüz + güvenlik sistemi Vercel&apos;de</strong>,{" "}
            <strong className="text-cyan-300">dosyalar ise kart istemeyen ücretsiz depolama servislerinde</strong>{" "}
            barındırılır.
          </p>
        </section>

        <section className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 flex items-start gap-4">
          <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm">
            <h2 className="font-semibold text-amber-200">Neden Doğrudan Vercel&apos;e Koymuyoruz?</h2>
            <p className="text-slate-300">
              Vercel Hobby planında deployment boyut limitleri ve aylık{" "}
              <strong>100 GB Fast Data Transfer</strong> sınırı bulunur. 885 MB arşivin ~115 kez
              indirilmesi tüm Vercel kotasını doldurur. Harici depolama kullanıldığında indirme trafiği
              Vercel üzerinden geçmez.
            </p>
          </div>
        </section>

        {/* Zero-card Hosting Options */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#0e121b] border border-cyan-500/50 rounded-2xl p-5 space-y-3">
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[11px] font-semibold">
              ÖNERİLEN • KART YOK
            </span>
            <div className="flex items-center gap-2 text-white font-bold text-lg">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              Hugging Face Datasets
            </div>
            <ul className="text-xs sm:text-sm text-slate-300 space-y-2">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                Kayıt için <strong>sadece e-posta</strong> ister, kart istemez.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <strong>50+ GB ücretsiz alan</strong> ve sınırsız indirme trafiği.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                Klasör yapısını korur ve tarayıcı önizlemeleri (.psd/.ai/.pdf) için CORS destekler.
              </li>
            </ul>
          </div>

          <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-5 space-y-3">
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-semibold">
              ALTERNATİF 1 • KART YOK
            </span>
            <div className="flex items-center gap-2 text-white font-bold text-lg">
              <Server className="w-5 h-5 text-indigo-400" />
              GitHub Releases
            </div>
            <p className="text-xs sm:text-sm text-slate-300">
              Sadece GitHub hesabınızla çalışır. GitHub deposunu şişirmeden, her biri{" "}
              <strong>2 GB&apos;a kadar</strong> olan dosyaları Release eki olarak barındırır.
              İndirme trafiği sınırsızdır.
            </p>
          </div>

          <div className="bg-[#0e121b] border border-slate-800 rounded-2xl p-5 space-y-3">
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-semibold">
              ALTERNATİF 2 • KART YOK
            </span>
            <div className="flex items-center gap-2 text-white font-bold text-lg">
              <Database className="w-5 h-5 text-emerald-400" />
              Archive.org (Internet Archive)
            </div>
            <p className="text-xs sm:text-sm text-slate-300">
              Ücretsiz, kartsız, sınırsız alan ve sınırsız trafik sağlar. Tüm tarayıcı içi
              önizlemeler (<code className="text-cyan-300">CORS: *</code>) desteklenir.{" "}
              <code className="text-cyan-300">ARCHIVE_STORAGE_MODE=cdn</code> ile bağlanır.
            </p>
          </div>
        </section>

        {/* Step-by-step commands */}
        <section className="bg-[#0e121b] border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-white font-bold text-lg">
            <Terminal className="w-5 h-5 text-cyan-400" />
            Tek Komutla Kartsız Yükleme (Hugging Face Datasets)
          </div>

          <ol className="space-y-4 text-sm text-slate-300 list-decimal list-inside">
            <li>
              <strong>Hugging Face Hesabı & Token:</strong> huggingface.co adresinden ücretsiz hesap
              açın → <strong>Settings → Access Tokens → Create new token (Write)</strong>.
            </li>
            <li>
              <strong>Manifesti Güncelleyip Dosyaları Yükleyin:</strong>
              <pre className="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto">
{`$env:HF_TOKEN="hf_SENIN_TOKENIN"
$env:HF_DATASET_REPO="kullaniciadin/cn-archive-vault"
node scripts/generate-manifest.mjs --dir "C:/Yol/CNLeaks-main"
node scripts/upload-to-hf.mjs --dir "C:/Yol/CNLeaks-main"`}
              </pre>
            </li>
            <li>
              <strong>Vercel Ortam Değişkenlerini Ekleyin:</strong>
              <pre className="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`ARCHIVE_STORAGE_MODE=huggingface
HF_DATASET_REPO=kullaniciadin/cn-archive-vault
HF_BRANCH=main
APP_SIGNING_SECRET=<64 karakter rastgele hex>
ADMIN_ACCESS_KEY=<Güçlü admin şifreniz>`}
              </pre>
            </li>
          </ol>
        </section>

        {/* Security Layers */}
        <section className="bg-[#0e121b] border border-slate-800 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-white font-bold text-lg">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            Aktif Güvenlik & Saldırı Koruma Katmanları
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-300">
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
              <strong className="text-white block mb-1">1. Yerleşik PoW Anti-Bot Koruması</strong>
              Her indirme öncesi tarayıcı SHA-256 kriptografik bulmacası çözer (tek kullanımlık
              imzalı bilet). Bot scriptlerin butonlara spam atması engellenir.
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
              <strong className="text-white block mb-1">2. Buton Spam & Hız Limiti</strong>
              İstemcide 4 sn geri sayım kilidi + sunucuda dosya başı 3.5 sn bekleme + IP başı
              dakikada 12 indirme sınırı.
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
              <strong className="text-white block mb-1">3. Brute-Force IP Kilidi</strong>
              Yönetim girişinde <code className="text-cyan-300">timingSafeEqual</code> doğrulama ve
              5 hatalı denemeden sonra artan süreli (1dk → 5dk → 30dk → 2sa) IP kilidi.
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
              <strong className="text-white block mb-1">4. Path Traversal & Zararlı Dosya Engeli</strong>
              <code className="text-cyan-300">/wp-admin</code>, <code className="text-cyan-300">/.env</code>,{" "}
              <code className="text-cyan-300">../</code> taramaları 403 ile düşürülür;{" "}
              <code className="text-cyan-300">.exe/.bat/.ps1</code> dosyaları indekslenmez.
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
