# Promtale — Google Play (TWA + Billing) Yayınlama Rehberi

Bu proje **Google Play Store** üzerinden yayınlanacak şekilde **Trusted Web Activity (TWA)** ve **Google Play Billing (Digital Goods API)** uyumlu olarak hazırlanmıştır.

## 1. Hazırlanan Dosyalar
- `manifest.webmanifest` — Android TWA için PWA manifesti.
- `.well-known/assetlinks.json` — Alan adınızı Android paketine (`com.promtale.app`) bağlayan doğrulama dosyası.
- `billing_play.js` — Android içinde `window.getDigitalGoodsService("https://play.google.com/billing")` + `PaymentRequest` ile **749 ₺ / yıl** (`promtale_annual_749`) satın almasını başlatır.
- `server.py` (`POST /api/billing/google-play/verify`) — Satın alma fişini (`purchase_token`) Google Play Developer API `subscriptionsv2` üzerinden doğrular ve kullanıcıyı `annual` plana geçirir.

## 2. Google Play Console Adımları
1. **Uygulama Oluşturma:** Google Play Console'da `com.promtale.app` paket adıyla uygulamanızı oluşturun.
2. **Abonelik Ürünü Tanımlama:**
   - **Monetize → Products → Subscriptions** bölümüne girin.
   - Ürün kimliği (Product ID): `promtale_annual_749`
   - Faturalandırma dönemi: **1 Yıl (Annual)**
   - Fiyat: **749,00 TRY**
3. **Digital Asset Links:**
   - Play Console → **Setup → App integrity → App signing key certificate** altındaki **SHA-256** parmak izini kopyalayın.
   - `.well-known/assetlinks.json` içindeki `PLAY_CONSOLE_APP_SIGNING_SHA256_BURAYA_GELECEK` alanına yapıştırın ve HTTPS alan adınızda yayınlayın.
4. **Android APK/AAB Paketleme:**
   - `@bubblewrap/cli` (`npx @bubblewrap/cli init --manifest https://ALAN_ADINIZ/manifest.webmanifest`) ile TWA Android projesini üretip Play Billing özelliğini aktif edin.
5. **Sunucu Ortam Değişkenleri (Production):**
   - `PROMTALE_BILLING_MODE=production`
   - `GOOGLE_PLAY_PACKAGE_NAME=com.promtale.app`
   - `GOOGLE_PLAY_ACCESS_TOKEN=...` (Google Cloud Service Account üzerinden `androidpublisher` yetkisiyle alınan OAuth2 token)
