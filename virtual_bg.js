(() => {
  const CUSTOM_BG_KEY = "promtale_custom_bg_v1";
  const MEDIAPIPE_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation";

  const state = {
    mode: "none", // none | remove | blur | greenscreen | office | custom
    videoEl: null,
    canvasEl: null,
    getOptions: () => ({ mirror: true, filter: "color" }),
    rafId: null,
    segmenter: null,
    segmenterReady: false,
    segmenterLoading: false,
    segmenterFailed: false,
    sendingFrame: false,
    lastMask: null,
    customImage: null,
    customDataUrl: localStorage.getItem(CUSTOM_BG_KEY) || "",
    officeCanvas: null,
    personCanvas: document.createElement("canvas"),
    onStatusChange: null
  };

  if (state.customDataUrl) {
    const img = new Image();
    img.onload = () => {
      state.customImage = img;
    };
    img.src = state.customDataUrl;
  }

  function notifyStatus(msg) {
    if (typeof state.onStatusChange === "function") {
      state.onStatusChange(msg);
    }
  }

  function getOfficeBackdrop(w, h) {
    if (state.officeCanvas && state.officeCanvas.width === w && state.officeCanvas.height === h) {
      return state.officeCanvas;
    }
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");

    // Warm modern studio/office wall gradient
    const wall = ctx.createLinearGradient(0, 0, w, h);
    wall.addColorStop(0, "#1c2430");
    wall.addColorStop(0.55, "#262f3d");
    wall.addColorStop(1, "#141820");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    // Soft window daylight on the left
    const winGlow = ctx.createRadialGradient(w * 0.18, h * 0.28, 10, w * 0.18, h * 0.28, w * 0.45);
    winGlow.addColorStop(0, "rgba(186, 214, 245, 0.28)");
    winGlow.addColorStop(1, "rgba(186, 214, 245, 0)");
    ctx.fillStyle = winGlow;
    ctx.fillRect(0, 0, w, h);

    // Blurred window frame
    ctx.save();
    ctx.filter = "blur(6px)";
    ctx.fillStyle = "rgba(215, 232, 250, 0.12)";
    ctx.fillRect(w * 0.04, h * 0.08, w * 0.22, h * 0.56);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.strokeRect(w * 0.04, h * 0.08, w * 0.22, h * 0.56);

    // Bookshelf & warm lamp accent on the right
    ctx.fillStyle = "rgba(18, 22, 29, 0.72)";
    ctx.fillRect(w * 0.72, h * 0.12, w * 0.24, h * 0.68);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    [0.26, 0.44, 0.62].forEach((ry) => {
      ctx.fillRect(w * 0.73, h * ry, w * 0.22, h * 0.012);
    });

    // Subtle book blocks
    const bookColors = ["#3b556e", "#7c5836", "#375a4f", "#5b486b", "#8a6d3b"];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = bookColors[i % bookColors.length];
      ctx.fillRect(w * (0.745 + i * 0.026), h * 0.17, w * 0.019, h * 0.088);
    }

    // Warm desk lamp glow
    const lampGlow = ctx.createRadialGradient(w * 0.84, h * 0.37, 4, w * 0.84, h * 0.37, w * 0.22);
    lampGlow.addColorStop(0, "rgba(251, 191, 36, 0.34)");
    lampGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = lampGlow;
    ctx.fillRect(w * 0.6, h * 0.15, w * 0.4, h * 0.5);

    // Desk surface at bottom
    ctx.fillStyle = "rgba(42, 31, 24, 0.85)";
    ctx.fillRect(0, h * 0.82, w, h * 0.18);
    ctx.restore();

    state.officeCanvas = c;
    return c;
  }

  function drawCoverImage(ctx, img, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (window.SelfieSegmentation) {
        resolve();
        return;
      }
      const existing = document.querySelector(`script[data-mp-selfie="1"]`);
      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.dataset.mpSelfie = "1";
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function ensureSegmenter() {
    if (state.segmenterReady || state.segmenterLoading || state.segmenterFailed) return;
    state.segmenterLoading = true;
    notifyStatus("Arka plan efekti hazırlanıyor...");
    try {
      await loadScript(`${MEDIAPIPE_CDN}/selfie_segmentation.js`);
      if (!window.SelfieSegmentation) throw new Error("SelfieSegmentation missing");
      const seg = new window.SelfieSegmentation({
        locateFile: (file) => `${MEDIAPIPE_CDN}/${file}`
      });
      seg.setOptions({ modelSelection: 1, selfieMode: false });
      seg.onResults((results) => {
        state.lastMask = results.segmentationMask || null;
        if (!state.segmenterReady) {
          state.segmenterReady = true;
          notifyStatus("");
        }
      });
      await seg.initialize();
      state.segmenter = seg;
      state.segmenterReady = true;
      notifyStatus("");
    } catch (err) {
      state.segmenterFailed = true;
      notifyStatus("Çevrimdışı mod: Arka plan efekti temel modda çalışıyor.");
    } finally {
      state.segmenterLoading = false;
    }
  }

  function drawBackgroundLayer(ctx, videoEl, w, h, opts) {
    const mode = state.mode;
    if (mode === "remove") {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#0b1018");
      grad.addColorStop(1, "#05070b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (mode === "greenscreen") {
      ctx.fillStyle = "#00b140";
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (mode === "office") {
      ctx.drawImage(getOfficeBackdrop(w, h), 0, 0, w, h);
      return;
    }
    if (mode === "custom" && state.customImage) {
      drawCoverImage(ctx, state.customImage, w, h);
      return;
    }
    if (mode === "blur") {
      ctx.save();
      ctx.filter = opts.filter === "bw" ? "grayscale(100%) blur(16px) brightness(0.9)" : "blur(16px) brightness(0.92)";
      if (opts.mirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoEl, 0, 0, w, h);
      ctx.restore();
      return;
    }
    // Fallback
    ctx.fillStyle = "#0b1018";
    ctx.fillRect(0, 0, w, h);
  }

  function drawVideoFrame(ctx, videoEl, w, h, opts) {
    ctx.save();
    ctx.filter = opts.filter === "bw" ? "grayscale(100%) contrast(1.18) brightness(0.98)" : "none";
    if (opts.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, 0, 0, w, h);
    ctx.restore();
  }

  function renderComposite() {
    const videoEl = state.videoEl;
    const canvasEl = state.canvasEl;
    if (!videoEl || !canvasEl || state.mode === "none") return;

    if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      const w = videoEl.videoWidth;
      const h = videoEl.videoHeight;
      if (canvasEl.width !== w || canvasEl.height !== h) {
        canvasEl.width = w;
        canvasEl.height = h;
      }
      const opts = state.getOptions ? state.getOptions() : { mirror: true, filter: "color" };

      if (state.segmenter && state.segmenterReady && !state.sendingFrame) {
        state.sendingFrame = true;
        state.segmenter
          .send({ image: videoEl })
          .catch(() => {})
          .finally(() => {
            state.sendingFrame = false;
          });
      }

      const ctx = canvasEl.getContext("2d");
      ctx.clearRect(0, 0, w, h);

      if (state.lastMask) {
        // 1. Cut out person onto personCanvas
        const pCanvas = state.personCanvas;
        if (pCanvas.width !== w || pCanvas.height !== h) {
          pCanvas.width = w;
          pCanvas.height = h;
        }
        const pCtx = pCanvas.getContext("2d");
        pCtx.clearRect(0, 0, w, h);
        pCtx.save();
        if (opts.mirror) {
          pCtx.translate(w, 0);
          pCtx.scale(-1, 1);
        }
        pCtx.drawImage(state.lastMask, 0, 0, w, h);
        pCtx.restore();

        pCtx.globalCompositeOperation = "source-in";
        drawVideoFrame(pCtx, videoEl, w, h, opts);
        pCtx.globalCompositeOperation = "source-over";

        // 2. Draw background then person on top
        drawBackgroundLayer(ctx, videoEl, w, h, opts);
        ctx.drawImage(pCanvas, 0, 0, w, h);
      } else {
        // While model is loading or unavailable: graceful fallback
        if (state.mode === "blur") {
          drawBackgroundLayer(ctx, videoEl, w, h, opts);
        } else {
          drawVideoFrame(ctx, videoEl, w, h, opts);
        }
      }
    }

    state.rafId = requestAnimationFrame(renderComposite);
  }

  function syncVisibility() {
    if (!state.videoEl || !state.canvasEl) return;
    const hasStream = Boolean(state.videoEl.srcObject);
    const active = hasStream && state.mode !== "none";
    state.canvasEl.classList.toggle("hidden", !active);
    state.videoEl.classList.toggle("bg-masked", active);
    if (active) {
      ensureSegmenter();
      if (!state.rafId) {
        state.rafId = requestAnimationFrame(renderComposite);
      }
    } else if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
      state.lastMask = null;
    }
  }

  window.VirtualBg = {
    attach(videoEl, canvasEl, getOptions, onStatusChange) {
      state.videoEl = videoEl;
      state.canvasEl = canvasEl;
      if (getOptions) state.getOptions = getOptions;
      if (onStatusChange) state.onStatusChange = onStatusChange;
      syncVisibility();
    },
    setMode(mode) {
      state.mode = mode || "none";
      if (state.mode === "none") notifyStatus("");
      syncVisibility();
    },
    getMode() {
      return state.mode;
    },
    isActive() {
      return Boolean(state.videoEl && state.videoEl.srcObject && state.mode !== "none");
    },
    refresh() {
      syncVisibility();
    },
    setCustomImageFile(file) {
      return new Promise((resolve, reject) => {
        if (!file) return reject(new Error("Dosya seçilmedi."));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Görsel okunamadı."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Geçersiz görsel dosyası."));
          img.onload = () => {
            // Resize to max 1280px so localStorage stays lightweight
            const maxDim = 1280;
            let w = img.naturalWidth;
            let h = img.naturalHeight;
            if (w > maxDim || h > maxDim) {
              const scale = maxDim / Math.max(w, h);
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            const dataUrl = c.toDataURL("image/jpeg", 0.86);
            state.customDataUrl = dataUrl;
            state.customImage = img;
            try {
              localStorage.setItem(CUSTOM_BG_KEY, dataUrl);
            } catch (_) {}
            resolve(dataUrl);
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    },
    getCustomImageDataUrl() {
      return state.customDataUrl;
    },
    clearCustomImage() {
      state.customDataUrl = "";
      state.customImage = null;
      localStorage.removeItem(CUSTOM_BG_KEY);
      if (state.mode === "custom") {
        this.setMode("none");
      }
    }
  };
})();
