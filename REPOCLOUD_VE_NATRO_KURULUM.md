# Promtale — RepoCloud & Natro Domain Kurulum Rehberi

## 1. RepoCloud Üzerinde Uygulama Oluşturma
1. Promtale klasörünü (`Dockerfile` dahil) bir GitHub deposuna yükleyin (veya RepoCloud'da Custom Docker / GitHub Deploy seçin).
2. **Port:** `8765`
3. **Kalıcı Disk (Persistent Volume):**
   - Mount Path: `/data`
   - Bu sayede `promtale.db` ve yüklenen yarışma videoları (`/data/uploads/contests/`) güncellemelerde silinmez.
4. **Environment Variables (Ortam Değişkenleri):**
   - `HOST=0.0.0.0`
   - `PORT=8765`
   - `PROMTALE_DATA_DIR=/data`
   - `PROMTALE_ADMIN_EMAIL=admin@sizin-domaininiz.com`
   - `PROMTALE_ADMIN_PASSWORD=<güçlü-şifre>`

## 2. Natro'dan Alınan Domaini Bağlama (`www.promtale.com`)
1. RepoCloud panelinde uygulamanızın **Domains / Custom Domain** bölümüne `www.promtale.com` ve `promtale.com` alan adlarını ekleyin.
2. RepoCloud'un size verdiği **IP adresini** (`A` kaydı için) veya **CNAME hedefini** not alın.
3. **Natro Müşteri Paneli** → **Domain Yönetimi** → **promtale.com** → **DNS Yönetimi** ekranına girin:
   - Kök alan adı (`@` / `promtale.com`): `A` kaydı → RepoCloud IP adresi
   - `www` (`www.promtale.com`): `CNAME` kaydı → RepoCloud'un verdiği alt alan adı (veya `A` kaydı → RepoCloud IP adresi)
4. DNS yayılımı (genellikle 5–30 dakika) tamamlandığında RepoCloud otomatik olarak **Let's Encrypt SSL (HTTPS)** sertifikasını aktif eder.

## 3. Canlıya Geçtikten Sonra Kontrol Listesi
- `https://www.promtale.com/health` → `{"ok": true}` dönmeli.
- `https://www.promtale.com/` → Ana sayfa (`landing.html`), footer'daki sözleşmeler ve iyzico/Visa/MasterCard/SSL logoları görünmeli.
- `https://www.promtale.com/legal.html` → Hakkımızda, Teslimat ve İade, Gizlilik ve Mesafeli Satış sözleşmeleri açılmalı.
- `https://www.promtale.com/index.html` → Stüdyo, kamera ve mikrofon izinleri `https://` ile sorunsuz çalışmalı.
- Son olarak Android APK'yı `https://www.promtale.com` için güncellemek istediğinizde `"bütün değişiklikleri apk da yayınla"` demeniz yeterli.
