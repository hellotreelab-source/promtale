/**
 * Promtale — Google Play Billing (Digital Goods API + PaymentRequest API)
 * Android Trusted Web Activity (TWA) içinde gerçek Google Play ödeme akışını başlatır.
 * Yerel masaüstü tarayıcıda test ederken sandbox doğrulama akışına düşer.
 */

window.PlayBilling = (() => {
  const PRODUCT_ID = "promtale_annual_749";
  const PLAY_METHOD = "https://play.google.com/billing";

  async function isAvailable() {
    return typeof window.getDigitalGoodsService === "function";
  }

  async function purchaseAnnualPlan() {
    if (await isAvailable()) {
      const service = await window.getDigitalGoodsService(PLAY_METHOD);
      if (!service) {
        throw new Error("Google Play Faturalandırma servisi başlatılamadı.");
      }

      const details = await service.getDetails([PRODUCT_ID]);
      if (!details || details.length === 0) {
        throw new Error(`Google Play Console'da '${PRODUCT_ID}' ürünü bulunamadı.`);
      }

      const request = new PaymentRequest(
        [
          {
            supportedMethods: PLAY_METHOD,
            data: { sku: PRODUCT_ID }
          }
        ],
        {
          total: {
            label: "Promtale Yıllık Pro Paket",
            amount: { currency: "TRY", value: "749.00" }
          }
        }
      );

      const response = await request.show();
      const purchaseToken = response?.details?.purchaseToken;
      if (!purchaseToken) {
        await response.complete("fail");
        throw new Error("Google Play satın alma fişi (purchaseToken) alınamadı.");
      }

      // Sunucuda Google Play Developer API ile doğrula
      const verifyRes = await fetch("/api/billing/google-play/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: PRODUCT_ID,
          purchase_token: purchaseToken
        })
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        await response.complete("fail");
        throw new Error(verifyData.error || "Satın alma sunucuda doğrulanamadı.");
      }

      await response.complete("success");
      return verifyData.user;
    }

    // Masaüstü / yerel tarayıcıda test simülasyonu (Play Store dışı)
    const isLocal = location.hostname === "127.0.0.1" || location.hostname === "localhost";
    if (!isLocal) {
      throw new Error(
        "Google Play ile ödeme yalnızca Google Play Store üzerinden yüklenen Android uygulamasında kullanılabilir."
      );
    }

    const sandboxToken = `sandbox_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const verifyRes = await fetch("/api/billing/google-play/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: PRODUCT_ID,
        purchase_token: sandboxToken,
        sandbox: true
      })
    });
    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok) {
      throw new Error(verifyData.error || "Sandbox doğrulama başarısız.");
    }
    return verifyData.user;
  }

  return {
    PRODUCT_ID,
    isAvailable,
    purchaseAnnualPlan
  };
})();
