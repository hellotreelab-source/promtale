# Promtale

Kamera karşısında akıcı şekilde metin okuyabileceğiniz, video kaydedebileceğiniz, anonim şiirler ve **Giriş – Gelişme – Sonuç** yapısında hayat dersleri üretebilen; **Siyah-Beyaz** ve **Renkli** mod destekli web tabanlı teleprompter stüdyosu.

## Özellikler

- **Canlı Kamera & Kayıt:** Tarayıcı üzerinden kamera ve mikrofon açma, ön kamera ayna modu, 3-2-1 geri sayım, `.webm` formatında video kaydı ve anında indirme (`promtale-kayit.webm`).
- **Siyah-Beyaz / Renkli Seçenekleri:**
  - Kamera filtresi: `Renkli`, `Siyah-Beyaz (Noir)`, `Sinematik`.
  - Arayüz teması: `Siyah-Beyaz` minimalist stüdyo veya `Renkli` modern stüdyo.
- **3 İçerik Modu:**
  - **Hayat Dersi (Giriş / Gelişme / Sonuç):** Tamamen anonim, duygu yoğunluğunu kendi sözlerinizle aktarabileceğiniz yapılandırılmış metinler. "Değiştir" dedikçe yeni metinler üretilir.
  - **Anonim Şiirler:** Telifsiz / anonim ve kamu malı şiir seçkisi.
  - **Kendi Yazım:** Kendi metninizi yazın, Giriş-Gelişme-Sonuç şablonu uygulayın ve tarayıcıda kaydedin.
- **Profesyonel Teleprompter Kontrolleri:** Hız, yazı boyutu, arka plan karartma, odak çizgisi, metin aynalama, tam ekran ve klavye kısayolları (`Space`: Oynat/Duraklat, `R`: Başa Sar, `↑`/`↓`: Hız).

## Çalıştırma

```powershell
python server.py
```

Ardından tarayıcıda `http://localhost:8765` adresini açın (kamera ve mikrofon izni için `localhost` önerilir).
