# CN Archive Vault — %100 Kartsız & Güvenli Vercel Arşiv Portalı

Büyük boyutlu (885 MB+) tasarım, vektör, PSD, 3D model, ses ve storyboard arşivlerini **hiçbir yere kredi kartı bilgisi vermeden**, Vercel limitlerine takılmadan kategorize eden, tarayıcıda önizleten ve anti-bot / brute-force korumasıyla sunan Next.js 16 uygulaması.

## Mimari: Kartsız Büyük Dosya Barındırma

- **Vercel (Bu Proje):** Yalnızca arayüz, kategori arama, güvenlik proxy'si ve imzalı doğrulama API'leri (`< 15 MB`).
- **Hugging Face Datasets (Önerilen Depolama):** Kart istemez (sadece e-posta), 50+ GB ücretsiz alan, sınırsız indirme trafiği ve klasör yapısını birebir korur.
- **Alternatifler (Tamamı Kartsız):** GitHub Releases (`upload:gh`), Internet Archive (`archive.org` + `cdn` modu), veya bölünmüş GitHub depoları (`github` modu).

## Kurulum & Yükleme Adımları

1. Bağımlılıkları yükleyin:
   ```bash
   npm install
   ```
2. Yerel klasörden temiz manifest oluşturun (`._*`, `.DS_Store` ve `.exe/.bat/.ps1` dosyaları otomatik elenir):
   ```powershell
   node scripts/generate-manifest.mjs --dir "C:\Yol\CNLeaks-main"
   ```
3. Tüm dosyaları kartsız Hugging Face Datasets deposuna yükleyin:
   ```powershell
   $env:HF_TOKEN="hf_SENIN_TOKENIN"
   $env:HF_DATASET_REPO="kullaniciadin/cn-archive-vault"
   node scripts/upload-to-hf.mjs --dir "C:\Yol\CNLeaks-main"
   ```
   *(Alternatif olarak `node scripts/upload-to-gh-release.mjs` ile GitHub Releases'e de yükleyebilirsiniz.)*

## Güvenlik Katmanları
- **Next.js 16 Proxy (`src/proxy.ts`):** Sıkı CSP, `X-Frame-Options: DENY`, `nosniff`, HSTS ve `/wp-admin`, `/.env`, `../` probe engeli.
- **Yerleşik SHA-256 Proof-of-Work (`POST /api/challenge`):** Dış servise bağımlı olmadan bot scriptlerin indirme API'sine spam atmasını engeller.
- **Rate Limiting & Anti-Button-Spam:** İstemcide geri sayım kilidi + sunucuda dosya başı 3.5 sn soğuma + IP başı dakika limiti.
- **Brute-Force Koruması:** `/admin` girişinde `crypto.timingSafeEqual` + 5 hatalı denemede artan süreli IP kilidi (1dk → 5dk → 30dk → 2sa).
