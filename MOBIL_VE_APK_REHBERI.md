# Promtale — Telefonda Test & Android APK Hazırlama Rehberi

## 1. Telefonda Nasıl Göründüğünü Hemen Test Etme

### Yöntem A — Aynı Wi-Fi Üzerinden (Hızlı Görünüm)
1. `python server.py` çalıştırıldığında terminalde yazan ağ adresini (`http://192.168.x.x:8765`) telefonunuzun tarayıcısında açın.
2. Not: Android Chrome, güvenlik gereği `http://192.168...` üzerinden **kamera/mikrofon iznini** kısıtlayabilir; tam kamera + ses testi için Yöntem B'yi kullanın.

### Yöntem B — USB Kablosu ile Tam Kamera Testi (Önerilen)
1. Telefonunuzda **Geliştirici Seçenekleri → USB Hata Ayıklama**'yı açın.
2. Bilgisayara USB ile bağlayıp şu komutu çalıştırın:
   ```powershell
   adb reverse tcp:8765 tcp:8765
   ```
3. Telefonunuzdaki Chrome'da `http://localhost:8765` adresini açın — kamera, mikrofon, ses efektleri ve video kaydı birebir telefonunuzda çalışır.

## 2. APK / AAB Üretimi İçin Gerekenler
Bu bilgisayarda `node/npm` kurulu ancak **Java JDK** ve **Android SDK (Android Studio)** henüz kurulu olmadığı için APK derlemesi için şu araçları kurmanız gerekir:
1. **Android Studio** (SDK + Gradle + ADB birlikte gelir) veya **JDK 17 + Android Command-line Tools**.
2. Ardından şu iki yoldan biriyle `.apk` / `.aab` üretebilirsiniz:
   - **TWA (Google Play Billing için önerilen):** `npm run apk:init` ve `npm run apk:build` (`@bubblewrap/cli`).
   - **Capacitor:** `npm i @capacitor/core @capacitor/cli @capacitor/android`, `npx cap add android`, `npx cap open android` → Android Studio'dan **Build APK**.
