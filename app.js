/**
 * Promtale — Ana Uygulama Mantığı
 */

(() => {
  const STORAGE_KEY_PREFIX = "promtale_saved_scripts_v1_";
  const GUEST_CREDITS_KEY = "promtale_guest_credits_v1";

  const state = {
    user: null, // { id, name, email, plan, free_credits, plan_expires_at } | null (misafir)
    guestCredits: 2,
    mode: "lesson", // "lesson" | "poem" | "custom"
    camFilter: "color", // "color" | "bw"
    isPlaying: false,
    speed: 3.0, // 0.5 - 10
    fontSize: 38,
    dimOpacity: 0.45,
    scrollAccum: 0,
    lastFrameTime: null,
    rafId: null,
    currentLesson: null,
    currentPoem: null,
    customTitle: "Kendi Metnim",
    customText: "",
    stream: null,
    mediaRecorder: null,
    recordedChunks: [],
    recordedBlob: null,
    recordedTitle: "Promtale Kaydı",
    recordedDurationSec: 0,
    recordedUrl: null,
    recStartTime: null,
    recElapsedMs: 0,
    recTimerId: null,
    recCanvasRafId: null,
    recAudioCleanup: null
  };

  // DOM Elemanları
  const el = {
    // Auth & Shell Elemanları
    authScreen: document.getElementById("authScreen"),
    appShell: document.getElementById("appShell"),
    authLoginTab: document.getElementById("authLoginTab"),
    authRegisterTab: document.getElementById("authRegisterTab"),
    authMessage: document.getElementById("authMessage"),
    loginForm: document.getElementById("loginForm"),
    loginEmail: document.getElementById("loginEmail"),
    loginPassword: document.getElementById("loginPassword"),
    registerForm: document.getElementById("registerForm"),
    registerName: document.getElementById("registerName"),
    registerEmail: document.getElementById("registerEmail"),
    registerPassword: document.getElementById("registerPassword"),
    registerPasswordConfirm: document.getElementById("registerPasswordConfirm"),
    verifyEmailForm: document.getElementById("verifyEmailForm"),
    verifyTargetEmail: document.getElementById("verifyTargetEmail"),
    verifyCodeInput: document.getElementById("verifyCodeInput"),
    resendVerifyBtn: document.getElementById("resendVerifyBtn"),
    backToAuthBtn: document.getElementById("backToAuthBtn"),
    guestContinueBtn: document.getElementById("guestContinueBtn"),
    userNameBadge: document.getElementById("userNameBadge"),
    authActionBtn: document.getElementById("authActionBtn"),
    adminLinkBtn: document.getElementById("adminLinkBtn"),
    planBadgeBtn: document.getElementById("planBadgeBtn"),
    planBadgeText: document.getElementById("planBadgeText"),
    planModal: document.getElementById("planModal"),
    closePlanModalBtn: document.getElementById("closePlanModalBtn"),
    freePlanStatus: document.getElementById("freePlanStatus"),
    annualPlanStatus: document.getElementById("annualPlanStatus"),
    activateAnnualBtn: document.getElementById("activateAnnualBtn"),
    planModalNotice: document.getElementById("planModalNotice"),
    pwToggleBtns: document.querySelectorAll(".pw-toggle"),
    html: document.documentElement,
    tabBtns: document.querySelectorAll(".tab-btn"),
    togglePanelBtn: document.getElementById("togglePanelBtn"),
    topProfileAvatar: document.getElementById("topProfileAvatar"),
    closeSheetBtn: document.getElementById("closeSheetBtn"),
    studioToolsModal: document.getElementById("studioToolsModal"),
    toolsModalTitle: document.getElementById("toolsModalTitle"),
    openFilesModalBtn: document.getElementById("topFilesBtn"),
    openContentToolBtn: document.getElementById("openContentToolBtn"),
    openAudioToolBtn: document.getElementById("openAudioToolBtn"),
    openVoiceToolBtn: document.getElementById("openVoiceToolBtn"),
    openBgToolBtn: document.getElementById("openBgToolBtn"),
    openFontToolBtn: document.getElementById("openFontToolBtn"),
    fontFamilyGrid: document.getElementById("fontFamilyGrid"),
    fontSizeQuickGrid: document.getElementById("fontSizeQuickGrid"),
    closeToolsModalBtn: document.getElementById("closeToolsModalBtn"),
    sidePanel: document.getElementById("sidePanel"),
    stageWrap: document.getElementById("stageWrap"),
    cameraVideo: document.getElementById("cameraVideo"),
    cameraBgCanvas: document.getElementById("cameraBgCanvas"),
    cameraPlaceholder: document.getElementById("cameraPlaceholder"),
    startCamPlaceholderBtn: document.getElementById("startCamPlaceholderBtn"),
    dimmerLayer: document.getElementById("dimmerLayer"),
    readingGuide: document.getElementById("readingGuide"),
    activeModeBadge: document.getElementById("activeModeBadge"),
    activeTitleBadge: document.getElementById("activeTitleBadge"),
    hudChangeBtn: document.getElementById("hudChangeBtn"),
    recIndicator: document.getElementById("recIndicator"),
    recTimer: document.getElementById("recTimer"),
    prompterViewport: document.getElementById("prompterViewport"),
    prompterTrack: document.getElementById("prompterTrack"),
    countdownOverlay: document.getElementById("countdownOverlay"),
    countdownNumber: document.getElementById("countdownNumber"),
    playPauseBtn: document.getElementById("playPauseBtn"),
    resetBtn: document.getElementById("resetBtn"),
    speedRange: document.getElementById("speedRange"),
    speedValue: document.getElementById("speedValue"),
    fontSizeRange: document.getElementById("fontSizeRange"),
    fontSizeValue: document.getElementById("fontSizeValue"),
    cameraToggleBtn: document.getElementById("cameraToggleBtn"),
    finishRecordBtn: document.getElementById("finishRecordBtn"),
    mobCamBtn: document.getElementById("mobCamBtn"),
    mobRecBtn: document.getElementById("mobRecBtn"),
    mobAudioBtn: document.getElementById("mobAudioBtn"),
    mobAudioLabel: document.getElementById("mobAudioLabel"),
    mobFilterBtn: document.getElementById("mobFilterBtn"),
    mobFilterLabel: document.getElementById("mobFilterLabel"),
    mobFilesBtn: document.getElementById("mobFilesBtn"),
    mobContestBtn: document.getElementById("mobContestBtn"),
    mobSettingsBtn: document.getElementById("mobSettingsBtn"),
    openContestsBtn: document.getElementById("openContestsBtn"),
    contestModal: document.getElementById("contestModal"),
    closeContestModalBtn: document.getElementById("closeContestModalBtn"),
    weeklyLeaderName: document.getElementById("weeklyLeaderName"),
    weeklyLeaderMeta: document.getElementById("weeklyLeaderMeta"),
    monthlyLeaderName: document.getElementById("monthlyLeaderName"),
    monthlyLeaderMeta: document.getElementById("monthlyLeaderMeta"),
    monthlyLeaderAvatar: document.getElementById("monthlyLeaderAvatar"),
    weeklyRankingsStrip: document.getElementById("weeklyRankingsStrip"),
    contestFilterSelect: document.getElementById("contestFilterSelect"),
    weeklyQuotaTag: document.getElementById("weeklyQuotaTag"),
    contestNotice: document.getElementById("contestNotice"),
    contestEntriesList: document.getElementById("contestEntriesList"),
    submitPreviewToContestBtn: document.getElementById("submitPreviewToContestBtn"),
    mobTopPlanBtn: document.getElementById("mobTopPlanBtn"),
    mobTopPlanText: document.getElementById("mobTopPlanText"),
    // Profil & Dosyalarım
    profileCard: document.getElementById("profileCard"),
    panelAuthActionBtn: document.getElementById("panelAuthActionBtn"),
    profileAvatarPreview: document.getElementById("profileAvatarPreview"),
    profileAvatarInput: document.getElementById("profileAvatarInput"),
    changeAvatarBtn: document.getElementById("changeAvatarBtn"),
    profileEmailText: document.getElementById("profileEmailText"),
    profileUsernameInput: document.getElementById("profileUsernameInput"),
    checkUsernameBtn: document.getElementById("checkUsernameBtn"),
    usernameCheckStatus: document.getElementById("usernameCheckStatus"),
    profileNameInput: document.getElementById("profileNameInput"),
    profileEmailInput: document.getElementById("profileEmailInput"),
    profilePhoneInput: document.getElementById("profilePhoneInput"),
    profileCountryInput: document.getElementById("profileCountryInput"),
    profileCityInput: document.getElementById("profileCityInput"),
    profileBioInput: document.getElementById("profileBioInput"),
    saveProfileBtn: document.getElementById("saveProfileBtn"),
    profileSaveMsg: document.getElementById("profileSaveMsg"),
    profileCurrentPw: document.getElementById("profileCurrentPw"),
    profileNewPw: document.getElementById("profileNewPw"),
    profileNewPwConfirm: document.getElementById("profileNewPwConfirm"),
    changePasswordBtn: document.getElementById("changePasswordBtn"),
    passwordChangeMsg: document.getElementById("passwordChangeMsg"),
    filesToggleBtn: document.getElementById("filesToggleBtn"),
    filesBody: document.getElementById("filesBody"),
    filesChevron: document.getElementById("filesChevron"),
    filesCard: document.getElementById("filesCard"),
    videoCountTag: document.getElementById("videoCountTag"),
    videoFilesList: document.getElementById("videoFilesList"),
    bgAudioQuickBtn: document.getElementById("bgAudioQuickBtn"),
    bgAudioToggleBtn: document.getElementById("bgAudioToggleBtn"),
    bgAudioPresetSelect: document.getElementById("bgAudioPresetSelect"),
    uploadAudioBtn: document.getElementById("uploadAudioBtn"),
    customAudioInput: document.getElementById("customAudioInput"),
    customAudioFileName: document.getElementById("customAudioFileName"),
    bgAudioVolRange: document.getElementById("bgAudioVolRange"),
    bgAudioVolValue: document.getElementById("bgAudioVolValue"),
    bgAudioQuickVolRange: document.getElementById("bgAudioQuickVolRange"),
    bgAudioQuickVolVal: document.getElementById("bgAudioQuickVolVal"),
    voiceEffectSelect: document.getElementById("voiceEffectSelect"),
    voiceMonitorBtn: document.getElementById("voiceMonitorBtn"),
    fullscreenBtn: document.getElementById("fullscreenBtn"),
    // Kontrol Panelleri
    lessonControls: document.getElementById("lessonControls"),
    poemControls: document.getElementById("poemControls"),
    customControls: document.getElementById("customControls"),
    themeSelect: document.getElementById("themeSelect"),
    changeLessonBtn: document.getElementById("changeLessonBtn"),
    showPoemInLessonToggle: document.getElementById("showPoemInLessonToggle"),
    showCuesToggle: document.getElementById("showCuesToggle"),
    improvPromptToggle: document.getElementById("improvPromptToggle"),
    poemMetaTitle: document.getElementById("poemMetaTitle"),
    poemMetaAuthor: document.getElementById("poemMetaAuthor"),
    changePoemBtn: document.getElementById("changePoemBtn"),
    customTitleInput: document.getElementById("customTitleInput"),
    customTextInput: document.getElementById("customTextInput"),
    insertStructureBtn: document.getElementById("insertStructureBtn"),
    applyCustomBtn: document.getElementById("applyCustomBtn"),
    saveCustomBtn: document.getElementById("saveCustomBtn"),
    savedList: document.getElementById("savedList"),
    // Görünüm & Kamera
    camFilterBtns: document.querySelectorAll("[data-cam-filter]"),
    bgThemeGrid: document.getElementById("bgThemeGrid"),
    bgImageInput: document.getElementById("bgImageInput"),
    bgImageUploadBtn: document.getElementById("bgImageUploadBtn"),
    bgCustomPreviewWrap: document.getElementById("bgCustomPreviewWrap"),
    bgCustomThumb: document.getElementById("bgCustomThumb"),
    bgCustomClearBtn: document.getElementById("bgCustomClearBtn"),
    bgThemeStatus: document.getElementById("bgThemeStatus"),
    cameraSelect: document.getElementById("cameraSelect"),
    dimRange: document.getElementById("dimRange"),
    dimValue: document.getElementById("dimValue"),
    mirrorCamToggle: document.getElementById("mirrorCamToggle"),
    mirrorTextToggle: document.getElementById("mirrorTextToggle"),
    guideToggle: document.getElementById("guideToggle"),
    countdownToggle: document.getElementById("countdownToggle"),
    // Modal
    previewModal: document.getElementById("previewModal"),
    recordedVideo: document.getElementById("recordedVideo"),
    downloadVideoLink: document.getElementById("downloadVideoLink"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    discardModalBtn: document.getElementById("discardModalBtn")
  };

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderStructuredSections(item, isLesson) {
    const showCues = el.showCuesToggle.checked;
    const showImprov = isLesson && el.improvPromptToggle.checked;
    const showPoemInLesson = isLesson && el.showPoemInLessonToggle.checked && item.siir;

    const sections = [
      { key: "giris", label: isLesson ? "GİRİŞ" : "I. BÖLÜM · GİRİŞ", data: item.giris },
      { key: "gelisme", label: isLesson ? "GELİŞME" : "II. BÖLÜM · GELİŞME", data: item.gelisme },
      { key: "sonuc", label: isLesson ? "SONUÇ & ÇIKARIM" : "III. BÖLÜM · SONUÇ", data: item.sonuc }
    ];

    let html = "";
    for (const sec of sections) {
      html += `<div class="prompter-section">`;
      html += `<span class="section-pill ${sec.key}">${sec.label}</span>`;
      if (showCues && sec.data.cue) {
        html += `<p class="emotion-cue">${escapeHtml(sec.data.cue)}</p>`;
      }
      html += `<p class="prompter-paragraph">${escapeHtml(sec.data.text)}</p>`;
      html += `</div>`;

      if (showPoemInLesson && sec.key === "gelisme") {
        html += `
          <div class="prompter-section">
            <span class="section-pill siir">ŞİİR DÖRTLÜĞÜ</span>
            <div class="poem-quote-block">
              <p class="poem-quote-intro">${escapeHtml(item.siir.intro)}</p>
              <p class="poem-quote-lines">${escapeHtml(item.siir.text)}</p>
            </div>
          </div>
        `;
      }

      if (showImprov && sec.key === "gelisme") {
        html += `
          <div class="improv-box">
            <strong>Kendi Sözlerinle Ekle:</strong>
            Burada bir nefes al ve bu duyguyu kendi hayatından tek bir cümleyle izleyiciye aktar.
          </div>
        `;
      }
    }
    return html;
  }

  function renderCustomText(rawText) {
    const text = (rawText || "").trim();
    if (!text) {
      return `
        <div class="prompter-section">
          <span class="section-pill giris">HAZIR</span>
          <p class="prompter-paragraph">Sağ paneldeki alana kendi metninizi yazıp "Promptera Aktar" butonuna basın.</p>
        </div>
      `;
    }

    // [GİRİŞ], [GELİŞME], [SONUÇ] etiketlerini algıla
    const lines = text.split(/\r?\n/);
    let html = "";
    let currentTag = null;
    let buffer = [];

    const flush = () => {
      const content = buffer.join("\n").trim();
      if (!content) {
        buffer = [];
        return;
      }
      html += `<div class="prompter-section">`;
      if (currentTag) {
        html += `<span class="section-pill ${currentTag.cls}">${currentTag.label}</span>`;
      }
      html += `<p class="prompter-paragraph">${escapeHtml(content)}</p>`;
      html += `</div>`;
      buffer = [];
    };

    for (const line of lines) {
      const trimmed = line.trim().toUpperCase();
      if (trimmed === "[GİRİŞ]" || trimmed === "[GIRIS]") {
        flush();
        currentTag = { cls: "giris", label: "GİRİŞ" };
      } else if (trimmed === "[GELİŞME]" || trimmed === "[GELISME]") {
        flush();
        currentTag = { cls: "gelisme", label: "GELİŞME" };
      } else if (trimmed === "[SONUÇ]" || trimmed === "[SONUC]") {
        flush();
        currentTag = { cls: "sonuc", label: "SONUÇ" };
      } else {
        buffer.push(line);
      }
    }
    flush();
    return html;
  }

  function updatePrompterContent() {
    if (state.mode === "lesson") {
      if (!state.currentLesson) {
        state.currentLesson = window.ContentLibrary.nextLifeLesson(false, el.themeSelect.value);
      }
      el.activeModeBadge.textContent = `Hayat Dersi · ${state.currentLesson.theme}`;
      el.activeTitleBadge.textContent = `${state.currentLesson.title} (${state.currentLesson.author})`;
      el.prompterTrack.innerHTML = renderStructuredSections(state.currentLesson, true);
    } else if (state.mode === "poem") {
      if (!state.currentPoem) {
        state.currentPoem = window.ContentLibrary.nextPoem();
      }
      el.activeModeBadge.textContent = state.currentPoem.theme;
      el.activeTitleBadge.textContent = state.currentPoem.title;
      el.poemMetaTitle.textContent = state.currentPoem.title;
      el.poemMetaAuthor.textContent = state.currentPoem.author;
      el.prompterTrack.innerHTML = renderStructuredSections(state.currentPoem, false);
    } else {
      el.activeModeBadge.textContent = "Kendi Yazım";
      el.activeTitleBadge.textContent = state.customTitle || "Özel Metin";
      el.prompterTrack.innerHTML = renderCustomText(state.customText);
    }
    resetScroll();
  }

  function setMode(mode) {
    state.mode = mode;
    stopScrolling();

    el.tabBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });

    el.lessonControls.classList.toggle("hidden", mode !== "lesson");
    el.poemControls.classList.toggle("hidden", mode !== "poem");
    el.customControls.classList.toggle("hidden", mode !== "custom");
    el.hudChangeBtn?.classList.toggle("hidden", mode === "custom");

    // Mobilde "Kendi Yazın" seçilince doğrudan yazma alanını aç
    if (mode === "custom" && window.innerWidth <= 960) {
      el.sidePanel.classList.remove("collapsed");
    }

    updatePrompterContent();
  }

  function setCamFilter(filter) {
    state.camFilter = filter;
    el.cameraVideo.classList.remove("filter-color", "filter-bw");
    el.cameraVideo.classList.add(`filter-${filter}`);
    el.camFilterBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.camFilter === filter);
    });
    if (el.mobFilterLabel) {
      el.mobFilterLabel.textContent = filter === "bw" ? "Siyah-Beyaz" : "Renkli";
    }
    el.mobFilterBtn?.classList.toggle("active", filter === "bw");
  }

  // Teleprompter Kaydırma Motoru
  function tickScroll(timestamp) {
    if (!state.isPlaying) return;
    if (state.lastFrameTime !== null) {
      const dt = (timestamp - state.lastFrameTime) / 1000;
      const pxPerSec = state.speed * 18;
      state.scrollAccum += pxPerSec * dt;

      if (state.scrollAccum >= 1) {
        const wholePx = Math.floor(state.scrollAccum);
        state.scrollAccum -= wholePx;
        el.prompterViewport.scrollTop += wholePx;

        const maxScroll = el.prompterViewport.scrollHeight - el.prompterViewport.clientHeight;
        if (el.prompterViewport.scrollTop >= maxScroll - 1) {
          stopScrolling();
          return;
        }
      }
    }
    state.lastFrameTime = timestamp;
    state.rafId = requestAnimationFrame(tickScroll);
  }

  function startScrolling() {
    if (state.isPlaying) return;
    state.isPlaying = true;
    state.lastFrameTime = null;
    state.scrollAccum = 0;
    if (!state.mediaRecorder || state.mediaRecorder.state === "inactive") {
      el.playPauseBtn.textContent = "⏸ Dur";
    }
    state.rafId = requestAnimationFrame(tickScroll);
  }

  function stopScrolling() {
    state.isPlaying = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    if (!state.mediaRecorder || state.mediaRecorder.state === "inactive") {
      el.playPauseBtn.textContent = "▶ Başlat";
    }
  }

  function resetScroll() {
    stopScrolling();
    state.scrollAccum = 0;
    el.prompterViewport.scrollTop = 0;
  }

  function runWithOptionalCountdown(callback) {
    if (!el.countdownToggle.checked) {
      callback();
      return;
    }
    let count = 3;
    el.countdownNumber.textContent = String(count);
    el.countdownOverlay.classList.remove("hidden");

    const timer = setInterval(() => {
      count -= 1;
      if (count <= 0) {
        clearInterval(timer);
        el.countdownOverlay.classList.add("hidden");
        callback();
      } else {
        el.countdownNumber.textContent = String(count);
      }
    }, 850);
  }

  // Kamera ve Kayıt
  async function populateCameraList() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === "videoinput");
      const currentVal = el.cameraSelect.value;
      el.cameraSelect.innerHTML = `<option value="">Varsayılan Kamera</option>`;
      videoDevices.forEach((dev, idx) => {
        const opt = document.createElement("option");
        opt.value = dev.deviceId;
        opt.textContent = dev.label || `Kamera ${idx + 1}`;
        el.cameraSelect.appendChild(opt);
      });
      if (currentVal) el.cameraSelect.value = currentVal;
    } catch {
      // Sessizce geç
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Tarayıcınız kamera erişimini desteklemiyor veya güvenli bağlam (localhost / HTTPS) gerekiyor.");
      return;
    }
    stopCamera();
    try {
      const deviceId = el.cameraSelect.value;
      const resPreset = isProUser()
        ? { width: { ideal: 1920 }, height: { ideal: 1080 } }
        : { width: { ideal: 1280 }, height: { ideal: 720 } };
      const constraints = {
        video: deviceId ? { deviceId: { exact: deviceId }, ...resPreset } : resPreset,
        audio: true
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      state.stream = stream;
      el.cameraVideo.srcObject = stream;
      el.cameraPlaceholder.classList.add("hidden");
      el.cameraToggleBtn.textContent = "📷 Kapat";
      el.mobCamBtn?.classList.add("active-cam");
      if (el.mobRecBtn) el.mobRecBtn.disabled = false;
      window.VirtualBg?.refresh();
      await populateCameraList();
    } catch (err) {
      alert("Kamera açılamadı: " + (err && err.message ? err.message : "İzin reddedildi."));
    }
  }

  function stopCamera() {
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      stopRecording();
    }
    if (state.stream) {
      window.AmbientAudio?.stopVoiceMonitor();
      if (el.voiceMonitorBtn) {
        el.voiceMonitorBtn.textContent = "🎧 Sesi Canlı Dinle (Test Et)";
        el.voiceMonitorBtn.classList.remove("active-audio");
      }
      state.isVoiceMonitoring = false;
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
    }
    el.cameraVideo.srcObject = null;
    el.cameraPlaceholder.classList.remove("hidden");
    el.cameraToggleBtn.textContent = "📷 Kamera";
    el.mobCamBtn?.classList.remove("active-cam");
    if (el.mobRecBtn) el.mobRecBtn.disabled = true;
    window.VirtualBg?.refresh();
  }

  function updateRecTimer() {
    const activeMs = state.recStartTime ? Date.now() - state.recStartTime : 0;
    const elapsed = Math.floor((state.recElapsedMs + activeMs) / 1000);
    const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const secs = String(elapsed % 60).padStart(2, "0");
    el.recTimer.textContent = `${mins}:${secs}`;
  }

  function startRecording() {
    if (!state.stream) return;
    if (typeof MediaRecorder === "undefined") {
      alert("Tarayıcınız video kaydını (MediaRecorder) desteklemiyor.");
      return;
    }
    state.recordedChunks = [];
    const mimeCandidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

    // Siyah-Beyaz / Renkli filtresini kayda da yansıtmak için canvas akışı oluştur
    let recordStream = state.stream;
    const videoEl = el.cameraVideo;
    if (videoEl.videoWidth > 0 && typeof HTMLCanvasElement.prototype.captureStream === "function") {
      const canvas = document.createElement("canvas");
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext("2d");

      const drawFrame = () => {
        if (!state.mediaRecorder || state.mediaRecorder.state === "inactive") return;
        ctx.save();
        const useBgCanvas = Boolean(window.VirtualBg && window.VirtualBg.isActive() && el.cameraBgCanvas && el.cameraBgCanvas.width > 0);
        if (useBgCanvas) {
          ctx.drawImage(el.cameraBgCanvas, 0, 0, canvas.width, canvas.height);
        } else {
          ctx.filter =
            state.camFilter === "bw"
              ? "grayscale(100%) contrast(1.18) brightness(0.98)"
              : "none";
          if (el.mirrorCamToggle.checked) {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        }
        ctx.restore();
        state.recCanvasRafId = requestAnimationFrame(drawFrame);
      };

      const canvasStream = canvas.captureStream(30);
      let audioTracks = state.stream.getAudioTracks();
      if (window.AmbientAudio) {
        const mixed = window.AmbientAudio.createMixedRecordingStream(state.stream);
        audioTracks = mixed.tracks;
        state.recAudioCleanup = mixed.cleanup;
      }
      recordStream = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
      state._drawFrame = drawFrame;
    }

    const recorderOptions = mimeType
      ? { mimeType, videoBitsPerSecond: isProUser() ? 4_500_000 : 2_000_000 }
      : {};
    const recorder = new MediaRecorder(recordStream, recorderOptions);
    state.mediaRecorder = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) state.recordedChunks.push(e.data);
    };

    recorder.onstop = () => {
      clearInterval(state.recTimerId);
      if (state.recCanvasRafId) {
        cancelAnimationFrame(state.recCanvasRafId);
        state.recCanvasRafId = null;
      }
      if (state.recAudioCleanup) {
        state.recAudioCleanup();
        state.recAudioCleanup = null;
      }
      el.recIndicator.classList.add("hidden");
      el.finishRecordBtn?.classList.add("hidden");
      el.playPauseBtn.textContent = "▶ Başlat";
      el.mobRecBtn?.classList.remove("recording");
      const mobRecLbl = el.mobRecBtn?.querySelector(".fab-rec-label");
      if (mobRecLbl) mobRecLbl.textContent = "Kayıt";

      if (state.recordedChunks.length > 0) {
        const blob = new Blob(state.recordedChunks, { type: mimeType || "video/webm" });
        const totalMs = state.recElapsedMs + (state.recStartTime ? Date.now() - state.recStartTime : 0);
        const durationSec = Math.round(totalMs / 1000);
        const videoTitle = el.activeTitleBadge.textContent && el.activeTitleBadge.textContent !== "—"
          ? el.activeTitleBadge.textContent
          : "Promtale Kaydı";
        window.VideoStore?.saveVideo({
          id: `vid_${Date.now()}`,
          ownerKey: getVideoOwnerKey(),
          title: videoTitle,
          mode: state.mode,
          createdAt: Date.now(),
          durationSec,
          blob
        }).then(() => renderVideoFiles()).catch(() => {});

        if (state.recordedUrl) URL.revokeObjectURL(state.recordedUrl);
        state.recordedBlob = blob;
        state.recordedTitle = videoTitle;
        state.recordedDurationSec = durationSec;
        state.recordedUrl = URL.createObjectURL(blob);
        el.recordedVideo.src = state.recordedUrl;
        el.downloadVideoLink.href = state.recordedUrl;
        el.previewModal.classList.remove("hidden");
      }
      state.recElapsedMs = 0;
      state.recStartTime = null;
    };

    recorder.start(500);
    if (state._drawFrame) {
      state.recCanvasRafId = requestAnimationFrame(state._drawFrame);
    }
    state.recElapsedMs = 0;
    state.recStartTime = Date.now();
    el.recTimer.textContent = "00:00";
    el.recIndicator.classList.remove("hidden");
    el.finishRecordBtn?.classList.remove("hidden");
    el.playPauseBtn.textContent = "⏸ Duraklat";
    el.mobRecBtn?.classList.add("recording");
    const mobRecLbl = el.mobRecBtn?.querySelector(".fab-rec-label");
    if (mobRecLbl) mobRecLbl.textContent = "Durdur";
    state.recTimerId = setInterval(updateRecTimer, 1000);

    if (!state.isPlaying) {
      startScrolling();
    }
  }

  function pauseRecordingAndScroll() {
    if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
      if (state.recStartTime) {
        state.recElapsedMs += Date.now() - state.recStartTime;
        state.recStartTime = null;
      }
      if (typeof state.mediaRecorder.pause === "function") {
        state.mediaRecorder.pause();
      }
      stopScrolling();
      el.playPauseBtn.textContent = "▶ Devam";
    }
  }

  function resumeRecordingAndScroll() {
    if (state.mediaRecorder && state.mediaRecorder.state === "paused") {
      state.recStartTime = Date.now();
      if (typeof state.mediaRecorder.resume === "function") {
        state.mediaRecorder.resume();
      }
      startScrolling();
      el.playPauseBtn.textContent = "⏸ Dur";
    }
  }

  function stopRecording() {
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      state.mediaRecorder.stop();
    }
    stopScrolling();
    // Kaydı bitirince arka plan fon sesini de durdur
    if (window.AmbientAudio && window.AmbientAudio.getState().enabled) {
      window.AmbientAudio.setEnabled(false);
      el.bgAudioToggleBtn.textContent = "Aç";
      el.bgAudioToggleBtn.classList.remove("active-audio");
      el.bgAudioQuickBtn.classList.remove("active-audio");
      el.bgAudioQuickBtn.setAttribute("aria-pressed", "false");
      const stateEl = el.bgAudioQuickBtn.querySelector(".audio-btn-state");
      if (stateEl) stateEl.textContent = "Kapalı";
      el.mobAudioBtn?.classList.remove("active");
      const ico = document.getElementById("mobAudioIcon");
      if (ico) {
        ico.innerHTML = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
      }
    }
  }

  // Kayıtlı Özel Metinler (kullanıcıya özel localStorage)
  function getStorageKey() {
    return `${STORAGE_KEY_PREFIX}${state.user ? state.user.id : "guest"}`;
  }

  function loadSavedScripts() {
    try {
      return JSON.parse(localStorage.getItem(getStorageKey()) || "[]");
    } catch {
      return [];
    }
  }

  function persistSavedScripts(list) {
    localStorage.setItem(getStorageKey(), JSON.stringify(list));
  }

  // Kimlik Doğrulama Yardımcıları
  function showAuthMessage(text, type = "error") {
    el.authMessage.textContent = text;
    el.authMessage.className = `auth-message ${type}`;
    el.authMessage.classList.remove("hidden");
  }

  function clearAuthMessage() {
    el.authMessage.classList.add("hidden");
    el.authMessage.textContent = "";
  }

  function setAuthTab(tab) {
    clearAuthMessage();
    const isLogin = tab === "login";
    el.authLoginTab.classList.toggle("active", isLogin);
    el.authRegisterTab.classList.toggle("active", !isLogin);
    el.authLoginTab.setAttribute("aria-selected", String(isLogin));
    el.authRegisterTab.setAttribute("aria-selected", String(!isLogin));
    el.loginForm.classList.toggle("hidden", !isLogin);
    el.registerForm.classList.toggle("hidden", isLogin);
    el.verifyEmailForm?.classList.add("hidden");
  }

  let pendingVerifyEmail = "";
  function showVerifyEmailStep(email, infoText) {
    pendingVerifyEmail = email || "";
    el.loginForm.classList.add("hidden");
    el.registerForm.classList.add("hidden");
    el.verifyEmailForm?.classList.remove("hidden");
    if (el.verifyTargetEmail) el.verifyTargetEmail.textContent = pendingVerifyEmail;
    if (el.verifyCodeInput) el.verifyCodeInput.value = "";
    if (infoText) showAuthMessage(infoText, "info");
  }

  function enterStudio(user) {
    state.user = user || null;
    if (!state.user) {
      const savedGuest = localStorage.getItem(GUEST_CREDITS_KEY);
      state.guestCredits = savedGuest === null ? 2 : Math.max(0, parseInt(savedGuest, 10) || 0);
    }
    el.authScreen.classList.add("hidden");
    el.appShell.classList.remove("hidden");
    if (state.user) {
      if (el.userNameBadge) el.userNameBadge.textContent = state.user.name;
      if (el.authActionBtn) el.authActionBtn.textContent = "Çıkış";
      if (el.panelAuthActionBtn) el.panelAuthActionBtn.textContent = "Çıkış";
      el.adminLinkBtn.classList.toggle("hidden", !state.user.is_admin);
    } else {
      if (el.userNameBadge) el.userNameBadge.textContent = "Misafir";
      if (el.authActionBtn) el.authActionBtn.textContent = "Giriş";
      if (el.panelAuthActionBtn) el.panelAuthActionBtn.textContent = "Giriş";
      el.adminLinkBtn.classList.add("hidden");
    }
    syncProfileUI();
    renderVideoFiles();
    updatePlanUI();
    renderSavedScripts();
  }

  function syncProfileUI() {
    const guestProfile = JSON.parse(localStorage.getItem("promtale_guest_profile_v1") || "{}");
    const name = state.user ? state.user.name : (guestProfile.name || "Misafir");
    const username = state.user ? (state.user.username || "") : (guestProfile.username || "");
    const email = state.user ? (state.user.email || "") : (guestProfile.email || "");
    const phone = state.user ? (state.user.phone || "") : (guestProfile.phone || "");
    const country = state.user ? (state.user.country || "") : (guestProfile.country || "");
    const city = state.user ? (state.user.city || "") : (guestProfile.city || "");
    const bio = state.user ? (state.user.bio || "") : (guestProfile.bio || "");
    const avatar = state.user ? (state.user.avatar_data || "") : (guestProfile.avatar_data || "");

    el.profileNameInput.value = name;
    if (el.profileUsernameInput) el.profileUsernameInput.value = username;
    if (el.profileEmailInput) el.profileEmailInput.value = email;
    if (el.profilePhoneInput) el.profilePhoneInput.value = phone;
    if (el.profileCountryInput) el.profileCountryInput.value = country;
    if (el.profileCityInput) el.profileCityInput.value = city;
    el.profileBioInput.value = bio;
    el.profileEmailText.textContent = state.user ? `@${username || "uye"} · ${state.user.email}` : "Misafir Modu";
    if (el.usernameCheckStatus) el.usernameCheckStatus.classList.add("hidden");
    state.pendingAvatarData = avatar;
    if (avatar) {
      el.profileAvatarPreview.innerHTML = `<img src="${avatar}" alt="Profil Resmi" />`;
      if (el.topProfileAvatar) el.topProfileAvatar.innerHTML = `<img src="${avatar}" alt="Profil" />`;
    } else {
      el.profileAvatarPreview.textContent = "👤";
      if (el.topProfileAvatar) el.topProfileAvatar.textContent = "👤";
    }
  }

  function formatDuration(sec) {
    const m = String(Math.floor((sec || 0) / 60)).padStart(2, "0");
    const s = String(Math.floor((sec || 0) % 60)).padStart(2, "0");
    return `${m}:${s}`;
  }

  function getVideoOwnerKey() {
    return state.user ? `user:${state.user.id}` : "guest";
  }

  let videoThumbUrls = [];

  async function renderVideoFiles() {
    if (!window.VideoStore || !el.videoFilesList) return;
    videoThumbUrls.forEach((u) => URL.revokeObjectURL(u));
    videoThumbUrls = [];

    const ownerKey = getVideoOwnerKey();
    const items = await window.VideoStore.listVideos(ownerKey).catch(() => []);
    el.videoCountTag.textContent = `${items.length} video`;
    el.videoFilesList.innerHTML = "";

    if (items.length === 0) {
      el.videoFilesList.innerHTML = `<li class="saved-item"><span style="color:var(--text-muted)">Henüz kaydedilmiş video yok.</span></li>`;
      return;
    }

    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "video-item";
      const sizeMb = ((item.blob?.size || 0) / (1024 * 1024)).toFixed(1);
      const dateStr = new Date(item.createdAt).toLocaleDateString("tr-TR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      });
      const thumbUrl = item.blob ? URL.createObjectURL(item.blob) : "";
      if (thumbUrl) videoThumbUrls.push(thumbUrl);

      li.innerHTML = `
        <div class="video-item-left">
          <div class="video-item-meta">
            <strong title="${escapeHtml(item.title || "Promtale Kaydı")}">${escapeHtml(item.title || "Promtale Kaydı")}</strong>
            <span>${dateStr} · ${formatDuration(item.durationSec)} · ${sizeMb} MB</span>
          </div>
          <div class="video-actions">
            <button class="ghost-btn v-play" type="button">▶ İzle</button>
            <button class="ghost-btn v-contest" type="button">🏆 Havuza At</button>
            <button class="ghost-btn v-share" type="button">📤 Gönder</button>
            <button class="ghost-btn v-dl" type="button">⬇ İndir</button>
            <button class="ghost-btn v-del" type="button">🗑 Sil</button>
          </div>
        </div>
        ${thumbUrl ? `<button class="video-item-thumb-btn v-thumb-play" type="button" title="Videoyu izle"><video class="video-item-preview" src="${thumbUrl}#t=0.1" muted playsinline preload="metadata"></video><span class="video-thumb-play-icon">▶</span></button>` : ""}
      `;

      const openPreview = () => {
        if (state.recordedUrl) URL.revokeObjectURL(state.recordedUrl);
        state.recordedBlob = item.blob;
        state.recordedTitle = item.title || "Promtale Kaydı";
        state.recordedDurationSec = item.durationSec || 0;
        state.recordedUrl = URL.createObjectURL(item.blob);
        el.recordedVideo.src = state.recordedUrl;
        el.downloadVideoLink.href = state.recordedUrl;
        el.downloadVideoLink.download = `${(item.title || "promtale").replace(/\s+/g, "-")}.webm`;
        el.previewModal.classList.remove("hidden");
      };

      li.querySelector(".v-play").addEventListener("click", openPreview);
      li.querySelector(".v-thumb-play")?.addEventListener("click", openPreview);

      li.querySelector(".v-contest").addEventListener("click", () => {
        submitVideoToContest(item.blob, item.title || "Promtale Kaydı", item.durationSec || 0);
      });

      li.querySelector(".v-dl").addEventListener("click", () => {
        const url = URL.createObjectURL(item.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${(item.title || "promtale").replace(/\s+/g, "-")}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });

      li.querySelector(".v-share").addEventListener("click", async () => {
        await shareWithPromtalePromo(item.title || "Promtale Video", null, item.blob);
      });

      li.querySelector(".v-del").addEventListener("click", async () => {
        await window.VideoStore.deleteVideo(item.id, ownerKey);
        renderVideoFiles();
      });

      el.videoFilesList.appendChild(li);
    });
  }

  function isProUser() {
    return Boolean(state.user && state.user.plan === "annual");
  }

  function updatePlanUI() {
    const isAnnual = isProUser();
    if (isAnnual) {
      el.planBadgeBtn.classList.add("annual");
      el.planBadgeText.textContent = "Pro";
      el.mobTopPlanBtn?.classList.add("annual");
      if (el.mobTopPlanText) el.mobTopPlanText.textContent = "Pro";
      el.planBadgeBtn.title = state.user.plan_expires_at
        ? `Bitiş: ${state.user.plan_expires_at}`
        : "Yıllık Pro Aktif";
      el.freePlanStatus.textContent = "Ücretsiz Plan";
      el.activateAnnualBtn.classList.add("hidden");
      el.annualPlanStatus.classList.remove("hidden");
      el.annualPlanStatus.textContent = state.user.plan_expires_at
        ? `Aktif Paket (Bitiş: ${state.user.plan_expires_at})`
        : "Aktif Paket";
    } else {
      const credits = state.user ? state.user.free_credits : state.guestCredits;
      el.planBadgeBtn.classList.remove("annual");
      el.planBadgeText.textContent = `Ücretsiz: ${credits} Hak`;
      el.mobTopPlanBtn?.classList.remove("annual");
      if (el.mobTopPlanText) el.mobTopPlanText.textContent = `${credits} Hak`;
      el.planBadgeBtn.title = "Paketler ve Yıllık Plan";
      el.freePlanStatus.textContent = `Mevcut Paket (${credits} hak kaldı)`;
      el.activateAnnualBtn.classList.remove("hidden");
      el.annualPlanStatus.classList.add("hidden");
    }
  }

  function openPlanModal(noticeText = "") {
    updatePlanUI();
    if (noticeText) {
      el.planModalNotice.textContent = noticeText;
      el.planModalNotice.classList.remove("hidden");
    } else {
      el.planModalNotice.classList.add("hidden");
    }
    el.planModal.classList.remove("hidden");
  }

  async function consumeUsageCredit() {
    if (state.user) {
      if (state.user.plan === "annual") return true;
      try {
        const data = await apiPost("/api/consume-credit", {});
        state.user = data.user;
        updatePlanUI();
        return true;
      } catch (err) {
        openPlanModal(err.message);
        return false;
      }
    }

    // Misafir modu
    if (state.guestCredits <= 0) {
      openPlanModal(
        "Misafir deneme hakkınız (2 hak) doldu. 5 ücretsiz hak için kayıt olun veya Yıllık Pakete geçin."
      );
      return false;
    }
    state.guestCredits -= 1;
    localStorage.setItem(GUEST_CREDITS_KEY, String(state.guestCredits));
    updatePlanUI();
    return true;
  }

  function showAuthScreen() {
    stopCamera();
    stopScrolling();
    el.appShell.classList.add("hidden");
    el.authScreen.classList.remove("hidden");
    clearAuthMessage();
  }

  async function apiPost(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "İşlem başarısız oldu.");
      err.data = data;
      throw err;
    }
    return data;
  }

  async function checkExistingSession() {
    try {
      const res = await fetch("/api/me");
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          enterStudio(data.user);
          return;
        }
      }
    } catch {
      // Sunucuya erişilemezse giriş ekranında kal
    }
    showAuthScreen();
  }

  function renderSavedScripts() {
    const list = loadSavedScripts();
    el.savedList.innerHTML = "";
    if (list.length === 0) {
      el.savedList.innerHTML = `<li class="saved-item"><span style="color:var(--text-muted)">Henüz kayıtlı metin yok.</span></li>`;
      return;
    }

    list.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "saved-item";
      li.innerHTML = `
        <button class="saved-load" type="button" title="Yükle">${escapeHtml(item.title)}</button>
        <button class="saved-del" type="button" title="Sil">✕</button>
      `;
      li.querySelector(".saved-load").addEventListener("click", () => {
        el.customTitleInput.value = item.title;
        el.customTextInput.value = item.text;
        state.customTitle = item.title;
        state.customText = item.text;
        updatePrompterContent();
      });
      li.querySelector(".saved-del").addEventListener("click", () => {
        const updated = loadSavedScripts().filter((_, i) => i !== idx);
        persistSavedScripts(updated);
        renderSavedScripts();
      });
      el.savedList.appendChild(li);
    });
  }

  function initThemeSelect() {
    const themes = window.ContentLibrary.getThemes();
    el.themeSelect.innerHTML = themes
      .map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
      .join("");
  }

  function bindEvents() {
    // Auth ekranı olayları
    el.authLoginTab.addEventListener("click", () => setAuthTab("login"));
    el.authRegisterTab.addEventListener("click", () => setAuthTab("register"));

    el.pwToggleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.target);
        if (!input) return;
        input.type = input.type === "password" ? "text" : "password";
      });
    });

    el.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAuthMessage();
      try {
        const data = await apiPost("/api/login", {
          email: el.loginEmail.value,
          password: el.loginPassword.value
        });
        el.loginPassword.value = "";
        enterStudio(data.user);
      } catch (err) {
        if (err.data?.requires_verification && err.data?.email) {
          showVerifyEmailStep(err.data.email, err.message);
          return;
        }
        showAuthMessage(err.message, "error");
      }
    });

    el.registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAuthMessage();
      if (el.registerPassword.value !== el.registerPasswordConfirm.value) {
        showAuthMessage("Şifreler birbiriyle eşleşmiyor.", "error");
        return;
      }
      try {
        const data = await apiPost("/api/register", {
          name: el.registerName.value,
          email: el.registerEmail.value,
          password: el.registerPassword.value
        });
        el.registerPassword.value = "";
        el.registerPasswordConfirm.value = "";
        if (data.requires_verification) {
          const hint = data.dev_code ? ` (Test Kodu: ${data.dev_code})` : "";
          showVerifyEmailStep(data.email, `${data.message || "Doğrulama kodu gönderildi."}${hint}`);
          return;
        }
        enterStudio(data.user);
      } catch (err) {
        showAuthMessage(err.message, "error");
      }
    });

    el.verifyEmailForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAuthMessage();
      try {
        const data = await apiPost("/api/verify-email", {
          email: pendingVerifyEmail,
          code: el.verifyCodeInput?.value || ""
        });
        enterStudio(data.user);
      } catch (err) {
        showAuthMessage(err.message, "error");
      }
    });

    el.resendVerifyBtn?.addEventListener("click", async () => {
      if (!pendingVerifyEmail) return;
      clearAuthMessage();
      try {
        const data = await apiPost("/api/resend-verification", { email: pendingVerifyEmail });
        const hint = data.dev_code ? ` (Test Kodu: ${data.dev_code})` : "";
        showAuthMessage(`${data.message || "Yeni kod gönderildi."}${hint}`, "info");
      } catch (err) {
        showAuthMessage(err.message, "error");
      }
    });

    el.backToAuthBtn?.addEventListener("click", () => {
      setAuthTab("register");
    });

    el.guestContinueBtn.addEventListener("click", () => enterStudio(null));

    const handleAuthAction = async () => {
      if (state.user) {
        await apiPost("/api/logout", {}).catch(() => {});
        state.user = null;
      }
      setAuthTab("login");
      showAuthScreen();
    };
    el.authActionBtn?.addEventListener("click", handleAuthAction);

    // Paket & Yıllık Plan Modalı
    el.planBadgeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openPlanModal();
    });
    el.closePlanModalBtn.addEventListener("click", () => el.planModal.classList.add("hidden"));
    el.activateAnnualBtn.addEventListener("click", async () => {
      if (!state.user) {
        el.planModal.classList.add("hidden");
        setAuthTab("register");
        showAuthScreen();
        showAuthMessage("Yıllık paketi aktifleştirmek için önce hesabınızı oluşturun.", "success");
        return;
      }
      try {
        el.activateAnnualBtn.disabled = true;
        if (window.PlayBilling?.isAndroidPlayAvailable?.()) {
          el.activateAnnualBtn.textContent = "Google Play doğrulanıyor...";
          const updatedUser = await window.PlayBilling.purchaseAnnualPlan();
          state.user = updatedUser;
          updatePlanUI();
          el.planModalNotice.textContent =
            "Tebrikler! Google Play üzerinden Yıllık Pro paketiniz 1 yıl süreyle aktifleştirildi.";
          el.planModalNotice.classList.remove("hidden");
          return;
        }
        el.activateAnnualBtn.textContent = "iyzico ödeme sayfasına yönlendiriliyor...";
        const checkout = await apiPost("/api/payments/iyzico/checkout", {});
        if (checkout.paymentPageUrl) {
          window.location.href = checkout.paymentPageUrl;
          return;
        }
        throw new Error("iyzico ödeme bağlantısı alınamadı.");
      } catch (err) {
        el.planModalNotice.textContent = err.message;
        el.planModalNotice.classList.remove("hidden");
      } finally {
        el.activateAnnualBtn.disabled = false;
        el.activateAnnualBtn.textContent = "iyzico ile Öde — Yıllık Pro (749 ₺/yıl)";
      }
    });

    const openToolSection = (title, expandIds) => {
      if (!el.studioToolsModal) return;
      if (el.toolsModalTitle) el.toolsModalTitle.textContent = title;
      el.studioToolsModal.classList.remove("hidden");

      const cards = el.studioToolsModal.querySelectorAll(".panel-card");
      cards.forEach((card) => {
        const shouldOpen = expandIds.includes(card.id);
        card.style.display = shouldOpen ? "" : "none";
        if (!shouldOpen) return;
        card.classList.remove("hidden");
        if (card.id === "filesCard") {
          el.filesBody?.classList.remove("collapsed");
          el.filesToggleBtn?.setAttribute("aria-expanded", "true");
          if (el.filesChevron) el.filesChevron.textContent = "▾";
          return;
        }
        const body = card.querySelector(":scope > .panel-collapsible");
        const head = card.querySelector(":scope > .panel-acc-head");
        const chev = head?.querySelector(".files-chevron");
        if (body && head) {
          body.classList.remove("collapsed");
          head.classList.add("open");
          head.setAttribute("aria-expanded", "true");
          if (chev) chev.textContent = "▾";
        }
      });
    };

    // Mod sekmeleri
    el.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode;
        setMode(mode);
        if (mode === "custom") {
          openToolSection("Kendi Metnin", ["customControls"]);
        }
      });
    });

    // Panel aç/kapa
    el.togglePanelBtn.addEventListener("click", () => {
      el.sidePanel.classList.toggle("collapsed");
    });
    el.closeSheetBtn?.addEventListener("click", () => {
      el.sidePanel.classList.add("collapsed");
    });

    // Kamera Renk Modu (Renkli / Siyah-Beyaz)
    el.camFilterBtns.forEach((btn) => {
      btn.addEventListener("click", () => setCamFilter(btn.dataset.camFilter));
    });

    // Başlat -> Geri Sayım -> Kayıt -> Duraklat / Devam Et -> Bitir
    el.playPauseBtn.addEventListener("click", async () => {
      const recState = state.mediaRecorder ? state.mediaRecorder.state : "inactive";
      if (recState === "recording") {
        pauseRecordingAndScroll();
        return;
      }
      if (recState === "paused") {
        resumeRecordingAndScroll();
        return;
      }
      if (!(await consumeUsageCredit())) return;
      if (!state.stream) {
        await startCamera();
      }
      if (state.stream) {
        runWithOptionalCountdown(startRecording);
      } else {
        runWithOptionalCountdown(startScrolling);
      }
    });

    el.finishRecordBtn?.addEventListener("click", stopRecording);

    el.resetBtn.addEventListener("click", resetScroll);

    // Hız & Yazı Boyutu & Karartma
    el.speedRange.addEventListener("input", () => {
      state.speed = parseFloat(el.speedRange.value);
      el.speedValue.textContent = state.speed.toFixed(1);
    });

    el.fontSizeRange.addEventListener("input", () => {
      state.fontSize = parseInt(el.fontSizeRange.value, 10);
      el.fontSizeValue.textContent = String(state.fontSize);
      el.prompterTrack.style.fontSize = `${state.fontSize}px`;
    });

    el.dimRange.addEventListener("input", () => {
      const pct = parseInt(el.dimRange.value, 10);
      el.dimValue.textContent = String(pct);
      el.dimmerLayer.style.background = `rgba(0, 0, 0, ${pct / 100})`;
    });

    // Arka Plan Ses Efektleri
    const syncBgAudioUI = (enabled) => {
      el.bgAudioToggleBtn.textContent = enabled ? "Kapat" : "Aç";
      el.bgAudioToggleBtn.classList.toggle("active-audio", enabled);
      el.bgAudioQuickBtn.classList.toggle("active-audio", enabled);
      el.bgAudioQuickBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
      const stateEl = el.bgAudioQuickBtn.querySelector(".audio-btn-state");
      if (stateEl) stateEl.textContent = enabled ? "Açık" : "Kapalı";
      el.mobAudioBtn?.classList.toggle("active", enabled);
      const ico = document.getElementById("mobAudioIcon");
      if (ico) {
        ico.innerHTML = enabled
          ? `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`
          : `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
      }
    };

    const toggleBgAudio = () => {
      if (!isProUser()) {
        openPlanModal("Huzurlu fon müzikleri ve dışarıdan müzik ekleme Yıllık Pro paketine özeldir.");
        return;
      }
      const current = window.AmbientAudio.getState().enabled;
      const next = window.AmbientAudio.setEnabled(!current);
      syncBgAudioUI(next);
    };

    el.bgAudioToggleBtn.addEventListener("click", toggleBgAudio);
    el.bgAudioQuickBtn.addEventListener("click", toggleBgAudio);

    el.bgAudioPresetSelect.addEventListener("change", () => {
      if (!isProUser()) {
        el.bgAudioPresetSelect.value = "piano";
        openPlanModal("Huzurlu fon müzikleri ve dışarıdan müzik ekleme Yıllık Pro paketine özeldir.");
        return;
      }
      const val = el.bgAudioPresetSelect.value;
      if (val === "custom" && !el.customAudioInput.files?.length) {
        el.customAudioInput.click();
        return;
      }
      window.AmbientAudio.setPreset(val);
    });

    el.uploadAudioBtn.addEventListener("click", () => {
      if (!isProUser()) {
        openPlanModal("Dışarıdan kendi müziğinizi (.mp3/.wav) eklemek Yıllık Pro paketine özeldir.");
        return;
      }
      el.customAudioInput.click();
    });

    el.customAudioInput.addEventListener("change", () => {
      const file = el.customAudioInput.files?.[0];
      if (!file) return;
      el.bgAudioPresetSelect.value = "custom";
      el.customAudioFileName.textContent = `Yüklenen ses: ${file.name}`;
      el.customAudioFileName.classList.remove("hidden");
      window.AmbientAudio.loadCustomFile(file);
      syncBgAudioUI(true);
    });

    const syncBgAudioVolume = (pct) => {
      const clamped = Math.max(0, Math.min(100, parseInt(pct, 10) || 0));
      if (el.bgAudioVolRange) el.bgAudioVolRange.value = String(clamped);
      if (el.bgAudioVolValue) el.bgAudioVolValue.textContent = String(clamped);
      if (el.bgAudioQuickVolRange) el.bgAudioQuickVolRange.value = String(clamped);
      if (el.bgAudioQuickVolVal) el.bgAudioQuickVolVal.textContent = `${clamped}%`;
      window.AmbientAudio.setVolume(clamped / 100);
    };

    el.bgAudioVolRange.addEventListener("input", () => {
      syncBgAudioVolume(el.bgAudioVolRange.value);
    });

    el.bgAudioQuickVolRange?.addEventListener("input", () => {
      syncBgAudioVolume(el.bgAudioQuickVolRange.value);
    });

    // Ses Değiştirici (Mikrofon Efekti — Stüdyo/Yankı/Ton efektleri Pro'ya özel)
    el.voiceEffectSelect?.addEventListener("change", () => {
      const val = el.voiceEffectSelect.value;
      if (val !== "normal" && !isProUser()) {
        el.voiceEffectSelect.value = "normal";
        window.AmbientAudio.setVoiceEffect("normal");
        openPlanModal("Stüdyo, Kalın, İnce ve Şiir Yankısı ses efektleri Yıllık Pro paketine özeldir.");
        return;
      }
      window.AmbientAudio.setVoiceEffect(val);
      if (state.isVoiceMonitoring && state.stream) {
        window.AmbientAudio.startVoiceMonitor(state.stream);
      }
    });

    el.voiceMonitorBtn?.addEventListener("click", async () => {
      if (state.isVoiceMonitoring) {
        window.AmbientAudio.stopVoiceMonitor();
        state.isVoiceMonitoring = false;
        el.voiceMonitorBtn.textContent = "🎧 Sesi Canlı Dinle (Test Et)";
        el.voiceMonitorBtn.classList.remove("active-audio");
        return;
      }
      if (!state.stream) {
        await startCamera();
      }
      if (state.stream && window.AmbientAudio.startVoiceMonitor(state.stream)) {
        state.isVoiceMonitoring = true;
        el.voiceMonitorBtn.textContent = "🔇 Canlı Dinlemeyi Durdur";
        el.voiceMonitorBtn.classList.add("active-audio");
      }
    });

    // Görünüm toggle'ları
    el.mirrorCamToggle.addEventListener("change", () => {
      el.cameraVideo.classList.toggle("mirrored", el.mirrorCamToggle.checked);
    });

    el.mirrorTextToggle.addEventListener("change", () => {
      el.prompterViewport.classList.toggle("mirrored-text", el.mirrorTextToggle.checked);
    });

    el.guideToggle.addEventListener("change", () => {
      el.readingGuide.classList.toggle("hidden", !el.guideToggle.checked);
    });

    // Hayat Dersi Kontrolleri
    el.changeLessonBtn.addEventListener("click", async () => {
      if (!(await consumeUsageCredit())) return;
      state.currentLesson = window.ContentLibrary.nextLifeLesson(false, el.themeSelect.value);
      updatePrompterContent();
    });

    el.themeSelect.addEventListener("change", () => {
      state.currentLesson = window.ContentLibrary.nextLifeLesson(false, el.themeSelect.value);
      updatePrompterContent();
    });

    el.showPoemInLessonToggle.addEventListener("change", updatePrompterContent);
    el.showCuesToggle.addEventListener("change", updatePrompterContent);
    el.improvPromptToggle.addEventListener("change", updatePrompterContent);

    // Şiir Kontrolleri
    el.changePoemBtn.addEventListener("click", async () => {
      if (!(await consumeUsageCredit())) return;
      state.currentPoem = window.ContentLibrary.nextPoem();
      updatePrompterContent();
    });

    // Kendi Yazım Kontrolleri
    el.insertStructureBtn.addEventListener("click", () => {
      el.customTextInput.value =
        "[GİRİŞ]\nBugün seninle hayatımda fark ettiğim küçük ama önemli bir şeyi paylaşmak istiyorum...\n\n" +
        "[GELİŞME]\nUzun süre boyunca şunu anlamamıştım: (Buraya kendi deneyimini ve duygunu yaz)...\n\n" +
        "[SONUÇ]\nKısacası, kendin için küçük bir adım atmaktan çekinme. Çünkü her şey orada başlıyor.";
    });

    el.applyCustomBtn.addEventListener("click", () => {
      state.customTitle = el.customTitleInput.value.trim() || "Kendi Metnim";
      state.customText = el.customTextInput.value;
      updatePrompterContent();
      el.studioToolsModal?.classList.add("hidden");
      if (window.innerWidth <= 960) {
        el.sidePanel.classList.add("collapsed");
      }
    });

    el.saveCustomBtn.addEventListener("click", () => {
      const text = el.customTextInput.value.trim();
      if (!text) return;
      const list = loadSavedScripts();
      if (!isProUser() && list.length >= 3) {
        openPlanModal("Ücretsiz planda en fazla 3 metin kaydedebilirsiniz. Sınırsız arşiv için Yıllık Pro'ya geçin.");
        return;
      }
      const title = el.customTitleInput.value.trim() || `Metin ${new Date().toLocaleTimeString("tr-TR")}`;
      list.unshift({ title, text });
      persistSavedScripts(list.slice(0, isProUser() ? 100 : 3));
      renderSavedScripts();
      state.customTitle = title;
      state.customText = text;
      updatePrompterContent();
      el.studioToolsModal?.classList.add("hidden");
      if (window.innerWidth <= 960) {
        el.sidePanel.classList.add("collapsed");
      }
    });

    // Kamera & Kayıt
    el.startCamPlaceholderBtn?.addEventListener("click", startCamera);
    el.cameraToggleBtn.addEventListener("click", () => {
      if (state.stream) stopCamera();
      else startCamera();
    });
    el.cameraSelect.addEventListener("change", () => {
      if (state.stream) startCamera();
    });

    // Arka Plan Temaları & Özel Görsel Yükleme
    if (window.VirtualBg) {
      const updateBgThemeUI = (mode) => {
        document.querySelectorAll("#bgThemeGrid .bg-theme-btn").forEach((btn) => {
          btn.classList.toggle("active", btn.dataset.bgTheme === mode);
        });
      };

      const syncCustomBgThumb = () => {
        const url = window.VirtualBg.getCustomImageDataUrl();
        if (url && el.bgCustomThumb && el.bgCustomPreviewWrap) {
          el.bgCustomThumb.src = url;
          el.bgCustomPreviewWrap.classList.remove("hidden");
        } else if (el.bgCustomPreviewWrap) {
          el.bgCustomPreviewWrap.classList.add("hidden");
        }
      };

      window.VirtualBg.attach(
        el.cameraVideo,
        el.cameraBgCanvas,
        () => ({ mirror: el.mirrorCamToggle.checked, filter: state.camFilter }),
        (statusMsg) => {
          if (!el.bgThemeStatus) return;
          el.bgThemeStatus.textContent = statusMsg;
          el.bgThemeStatus.classList.toggle("hidden", !statusMsg);
        }
      );
      syncCustomBgThumb();

      el.bgThemeGrid?.addEventListener("click", (e) => {
        const btn = e.target.closest(".bg-theme-btn");
        if (!btn) return;
        const mode = btn.dataset.bgTheme;
        if (mode !== "none" && !isProUser()) {
          openPlanModal("Sanal arka planlar (Silme, Blur, Yeşil Zemin, Ofis ve Özel Görsel) Yıllık Pro paketine özeldir.");
          return;
        }
        if (mode === "custom" && !window.VirtualBg.getCustomImageDataUrl()) {
          el.bgImageInput?.click();
          return;
        }
        window.VirtualBg.setMode(mode);
        updateBgThemeUI(mode);
      });

      el.bgImageUploadBtn?.addEventListener("click", () => {
        if (!isProUser()) {
          openPlanModal("Dosyadan özel arka plan görseli ekleme Yıllık Pro paketine özeldir.");
          return;
        }
        el.bgImageInput?.click();
      });

      el.bgImageInput?.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          await window.VirtualBg.setCustomImageFile(file);
          syncCustomBgThumb();
          window.VirtualBg.setMode("custom");
          updateBgThemeUI("custom");
        } catch (err) {
          alert(err.message || "Görsel yüklenemedi.");
        } finally {
          e.target.value = "";
        }
      });

      el.bgCustomClearBtn?.addEventListener("click", () => {
        window.VirtualBg.clearCustomImage();
        syncCustomBgThumb();
        updateBgThemeUI(window.VirtualBg.getMode());
      });
    }

    // Üst özet alanındaki Değiştir butonu (Hayat Dersi ve Şiir modunda)
    el.hudChangeBtn?.addEventListener("click", () => {
      if (state.mode === "lesson") el.changeLessonBtn.click();
      else if (state.mode === "poem") el.changePoemBtn.click();
    });

    // Üst Paket butonu & Profil / Dosyalarım olayları
    el.mobTopPlanBtn?.addEventListener("click", () => openPlanModal());
    el.panelAuthActionBtn?.addEventListener("click", async () => {
      if (state.user) {
        await apiPost("/api/logout", {}).catch(() => {});
        state.user = null;
      }
      setAuthTab("login");
      showAuthScreen();
    });

    el.changeAvatarBtn?.addEventListener("click", () => el.profileAvatarInput.click());
    el.profileAvatarInput?.addEventListener("change", () => {
      const file = el.profileAvatarInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const size = 160;
          canvas.width = size;
          canvas.height = size;
          const cctx = canvas.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          cctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          state.pendingAvatarData = canvas.toDataURL("image/jpeg", 0.82);
          el.profileAvatarPreview.innerHTML = `<img src="${state.pendingAvatarData}" alt="Profil Resmi" />`;
          if (el.topProfileAvatar) el.topProfileAvatar.innerHTML = `<img src="${state.pendingAvatarData}" alt="Profil" />`;
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    el.filesToggleBtn?.addEventListener("click", () => {
      if (!el.filesBody) return;
      const collapsed = el.filesBody.classList.toggle("collapsed");
      el.filesToggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      if (el.filesChevron) el.filesChevron.textContent = collapsed ? "▸" : "▾";
    });

    el.checkUsernameBtn?.addEventListener("click", async () => {
      const raw = (el.profileUsernameInput?.value || "").trim().toLowerCase().replace(/^@+/, "");
      if (!el.usernameCheckStatus) return;
      if (!raw) {
        el.usernameCheckStatus.textContent = "Lütfen bir kullanıcı adı yazın.";
        el.usernameCheckStatus.className = "username-status err";
        return;
      }
      try {
        const res = await fetch(`/api/username-check?username=${encodeURIComponent(raw)}`);
        const data = await res.json();
        el.usernameCheckStatus.textContent = data.message || "";
        el.usernameCheckStatus.className = `username-status ${data.available ? "ok" : "err"}`;
        if (data.username && el.profileUsernameInput) {
          el.profileUsernameInput.value = data.username;
        }
      } catch (_) {
        el.usernameCheckStatus.textContent = "Kontrol edilemedi.";
        el.usernameCheckStatus.className = "username-status err";
      }
    });

    el.saveProfileBtn?.addEventListener("click", async () => {
      const name = el.profileNameInput.value.trim();
      const username = (el.profileUsernameInput?.value || "").trim().toLowerCase().replace(/^@+/, "");
      const email = (el.profileEmailInput?.value || "").trim().toLowerCase();
      const phone = (el.profilePhoneInput?.value || "").trim();
      const country = (el.profileCountryInput?.value || "").trim();
      const city = (el.profileCityInput?.value || "").trim();
      const bio = el.profileBioInput.value.trim();
      const avatar_data = state.pendingAvatarData || "";
      if (name.length < 2) {
        el.profileSaveMsg.textContent = "Lütfen en az 2 karakterlik Ad Soyad girin.";
        el.profileSaveMsg.classList.remove("hidden");
        return;
      }
      if (state.user) {
        try {
          const data = await apiPost("/api/profile/update", {
            name,
            username,
            email,
            phone,
            country,
            city,
            bio,
            avatar_data
          });
          state.user = data.user;
          syncProfileUI();
          if (el.userNameBadge) el.userNameBadge.textContent = state.user.name;
          el.profileSaveMsg.textContent = "Profiliniz ve kullanıcı adınız sistem onayıyla kaydedildi.";
          el.profileSaveMsg.classList.remove("hidden");
        } catch (err) {
          el.profileSaveMsg.textContent = err.message;
          el.profileSaveMsg.classList.remove("hidden");
        }
      } else {
        localStorage.setItem(
          "promtale_guest_profile_v1",
          JSON.stringify({ name, username, email, phone, country, city, bio, avatar_data })
        );
        if (el.userNameBadge) el.userNameBadge.textContent = name;
        el.profileSaveMsg.textContent = "Misafir profiliniz kaydedildi.";
        el.profileSaveMsg.classList.remove("hidden");
      }
    });

    el.changePasswordBtn?.addEventListener("click", async () => {
      if (!el.passwordChangeMsg) return;
      if (!state.user) {
        el.passwordChangeMsg.textContent = "Şifre değiştirmek için önce hesabınıza giriş yapın.";
        el.passwordChangeMsg.classList.remove("hidden");
        return;
      }
      const current_password = el.profileCurrentPw?.value || "";
      const new_password = el.profileNewPw?.value || "";
      const confirm_password = el.profileNewPwConfirm?.value || "";
      if (!current_pw_check(current_password, new_password, confirm_password)) return;

      function current_pw_check(cur, nw, cnf) {
        if (!cur || !nw) {
          el.passwordChangeMsg.textContent = "Lütfen mevcut şifrenizi ve yeni şifrenizi girin.";
          el.passwordChangeMsg.classList.remove("hidden");
          return false;
        }
        if (nw.length < 6) {
          el.passwordChangeMsg.textContent = "Yeni şifre en az 6 karakter olmalıdır.";
          el.passwordChangeMsg.classList.remove("hidden");
          return false;
        }
        if (nw !== cnf) {
          el.passwordChangeMsg.textContent = "Yeni şifreler birbiriyle eşleşmiyor.";
          el.passwordChangeMsg.classList.remove("hidden");
          return false;
        }
        return true;
      }

      try {
        const res = await apiPost("/api/profile/change-password", {
          current_password,
          new_password,
          confirm_password
        });
        el.profileCurrentPw.value = "";
        el.profileNewPw.value = "";
        el.profileNewPwConfirm.value = "";
        el.passwordChangeMsg.textContent = res.message || "Şifreniz başarıyla güncellendi.";
        el.passwordChangeMsg.classList.remove("hidden");
      } catch (err) {
        el.passwordChangeMsg.textContent = err.message || "Şifre güncellenemedi.";
        el.passwordChangeMsg.classList.remove("hidden");
      }
    });

    // Mobil sol alt kamera/kayıt ikon menüsü & alt menü bağlantıları
    el.mobCamBtn?.addEventListener("click", () => el.cameraToggleBtn.click());
    el.mobRecBtn?.addEventListener("click", () => {
      if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
        stopRecording();
      } else {
        el.playPauseBtn.click();
      }
    });
    el.mobAudioBtn?.addEventListener("click", toggleBgAudio);
    el.mobFilterBtn?.addEventListener("click", () => {
      setCamFilter(state.camFilter === "color" ? "bw" : "color");
    });
    el.mobFilesBtn?.addEventListener("click", () => {
      el.sidePanel.classList.remove("collapsed");
      el.filesCard?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    el.mobSettingsBtn?.addEventListener("click", () => {
      el.sidePanel.classList.toggle("collapsed");
      if (!el.sidePanel.classList.contains("collapsed")) {
        el.profileCard?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    // Tam Ekran
    el.fullscreenBtn.addEventListener("click", () => {
      if (!document.fullscreenElement) {
        el.stageWrap.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    });

    // Yarışma Havuzu & Oylama
    el.openContestsBtn?.addEventListener("click", () => openContestModal());
    el.mobContestBtn?.addEventListener("click", () => openContestModal());
    el.closeContestModalBtn?.addEventListener("click", () => el.contestModal.classList.add("hidden"));

    el.openFilesModalBtn?.addEventListener("click", () => {
      openToolSection("Çalışmalarım (Videolar)", ["filesCard"]);
    });

    el.openContentToolBtn?.addEventListener("click", () => {
      const targetId = state.mode === "poem" ? "poemControls" : "lessonControls";
      openToolSection("İçerik Ayarları (Ders & Şiir)", [targetId]);
    });

    el.openAudioToolBtn?.addEventListener("click", () => {
      openToolSection("Arka Plan Fon Müziği", ["bgAudioCard"]);
    });

    el.openVoiceToolBtn?.addEventListener("click", () => {
      openToolSection("Ses Değiştirici (Ses Tonu)", ["voiceChangerCard"]);
    });

    el.openBgToolBtn?.addEventListener("click", () => {
      openToolSection("Arka Plan & Kamera Ayarları", ["camSettingsCard"]);
    });

    el.openFontToolBtn?.addEventListener("click", () => {
      openToolSection("Yazı Tipi & Font Seçenekleri", ["fontCard"]);
    });

    el.fontFamilyGrid?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-font]");
      if (!btn) return;
      el.prompterTrack.style.fontFamily = btn.dataset.font;
      el.fontFamilyGrid.querySelectorAll("[data-font]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
    });

    el.fontSizeQuickGrid?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-fsize]");
      if (!btn) return;
      const sz = parseInt(btn.dataset.fsize, 10);
      state.fontSize = sz;
      el.fontSizeRange.value = String(sz);
      el.fontSizeValue.textContent = String(sz);
      el.prompterTrack.style.fontSize = `${sz}px`;
      el.fontSizeQuickGrid.querySelectorAll("[data-fsize]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
    });

    el.closeToolsModalBtn?.addEventListener("click", () => {
      el.studioToolsModal?.classList.add("hidden");
    });

    el.studioToolsModal?.addEventListener("click", (e) => {
      if (e.target === el.studioToolsModal) {
        el.studioToolsModal.classList.add("hidden");
      }
    });
    el.contestFilterSelect?.addEventListener("change", () => renderContestEntries());
    el.submitPreviewToContestBtn?.addEventListener("click", () => {
      if (!state.recordedBlob) return;
      el.previewModal.classList.add("hidden");
      submitVideoToContest(state.recordedBlob, state.recordedTitle, state.recordedDurationSec);
    });

    // Modal
    const closeModal = () => el.previewModal.classList.add("hidden");
    el.closeModalBtn.addEventListener("click", closeModal);
    el.discardModalBtn.addEventListener("click", closeModal);

    // Klavye Kısayolları
    document.addEventListener("keydown", (e) => {
      if (el.appShell.classList.contains("hidden")) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        el.playPauseBtn.click();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        resetScroll();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.speed = Math.min(10, state.speed + 0.5);
        el.speedRange.value = String(state.speed);
        el.speedValue.textContent = state.speed.toFixed(1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        state.speed = Math.max(0.5, state.speed - 0.5);
        el.speedRange.value = String(state.speed);
        el.speedValue.textContent = state.speed.toFixed(1);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        el.fullscreenBtn.click();
      }
    });
  }

  async function syncPlansConfig() {
    try {
      const res = await fetch("/api/plans-config");
      if (!res.ok) return;
      const { settings } = await res.json();
      if (!settings) return;
      const price = settings.annual_price_tl || "749";
      const priceEl = document.querySelector("#annualPlanCard .plan-price");
      if (priceEl) priceEl.innerHTML = `${price} ₺ <small>/ yıl</small>`;
      el.activateAnnualBtn.textContent = `Google Play ile Yıllık Pakete Geç (${price} ₺/yıl)`;
    } catch {}
  }

  // Yarışma Havuzu & Oylama Fonksiyonları
  let cachedContestData = null;

  async function openContestModal(noticeText = "") {
    el.contestModal.classList.remove("hidden");
    if (noticeText) {
      el.contestNotice.textContent = noticeText;
      el.contestNotice.classList.remove("hidden");
    } else {
      el.contestNotice.classList.add("hidden");
    }
    await loadContests();
  }

  async function loadContests() {
    try {
      const res = await fetch("/api/contests");
      const data = await res.json();
      cachedContestData = data;

      el.weeklyQuotaTag.textContent = data.can_submit_this_week
        ? "Haftalık hak: 1/1"
        : "Haftalık hak doldu (0/1)";

      if (data.leaders?.weekly) {
        el.weeklyLeaderName.textContent = data.leaders.weekly.author_name;
        el.weeklyLeaderMeta.textContent = `${data.leaders.weekly.title} · ${data.leaders.weekly.votes} oy`;
      } else {
        el.weeklyLeaderName.textContent = "Henüz video yok";
        el.weeklyLeaderMeta.textContent = "İlk videoyu sen gönder!";
      }

      if (data.leaders?.monthly) {
        el.monthlyLeaderName.textContent = data.leaders.monthly.author_name;
        el.monthlyLeaderMeta.textContent = `${data.leaders.monthly.title} · ${data.leaders.monthly.votes} oy`;
        if (el.monthlyLeaderAvatar) {
          el.monthlyLeaderAvatar.innerHTML = data.leaders.monthly.author_avatar
            ? `<img src="${data.leaders.monthly.author_avatar}" alt="${escapeHtml(data.leaders.monthly.author_name)}" />`
            : "👤";
        }
      } else {
        el.monthlyLeaderName.textContent = "Henüz video yok";
        el.monthlyLeaderMeta.textContent = "İlk oyu sen ver!";
        if (el.monthlyLeaderAvatar) el.monthlyLeaderAvatar.textContent = "👤";
      }

      if (el.weeklyRankingsStrip) {
        el.weeklyRankingsStrip.innerHTML = (data.weekly_rankings || [])
          .map((w) => {
            const top = w.winner;
            return `
              <div class="week-mini-card">
                <strong>${escapeHtml(w.label)}</strong>
                <span>${top ? `${escapeHtml(top.author_name)} (${top.votes_count} oy)` : "Henüz katılım yok"}</span>
              </div>
            `;
          })
          .join("");
      }

      const prev = el.contestFilterSelect.value;
      el.contestFilterSelect.innerHTML = (data.contests || [])
        .map((c) => `<option value="${c.id}">${escapeHtml(c.title)} (${c.status === "active" ? "Aktif" : "Kapalı"})</option>`)
        .join("");
      if (prev && [...el.contestFilterSelect.options].some((o) => o.value === prev)) {
        el.contestFilterSelect.value = prev;
      }
      renderContestEntries();
    } catch {
      el.contestEntriesList.innerHTML = `<p style="color:var(--text-muted)">Yarışma verileri yüklenemedi.</p>`;
    }
  }

  function renderContestEntries() {
    if (!cachedContestData) return;
    const cid = parseInt(el.contestFilterSelect.value, 10);
    const entries = (cachedContestData.entries || []).filter((e) => !cid || e.contest_id === cid);
    el.contestEntriesList.innerHTML = "";

    if (entries.length === 0) {
      el.contestEntriesList.innerHTML = `<p style="color:var(--text-muted)">Bu yarışma havuzunda henüz video yok.</p>`;
      return;
    }

    entries.forEach((e) => {
      const card = document.createElement("div");
      card.className = "contest-entry-card";
      const avatarHtml = e.author_avatar
        ? `<img src="${e.author_avatar}" alt="${escapeHtml(e.author_name)}" />`
        : "👤";
      card.innerHTML = `
        <div class="contest-entry-head">
          <div class="contest-entry-avatar">${avatarHtml}</div>
          <div style="min-width:0">
            <strong style="font-size:12.5px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(e.author_name)}</strong>
            <span style="font-size:11px;color:var(--text-muted)">${escapeHtml(e.title)}</span>
          </div>
        </div>
        <video class="contest-entry-video" controls playsinline preload="metadata" src="${escapeHtml(e.video_url)}"></video>
        <div class="contest-entry-foot">
          <span style="font-size:12px;color:var(--text-muted)">${formatDuration(e.duration_sec)}</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="vote-btn ${e.has_voted ? "voted" : ""}" type="button">
              ♥ ${e.has_voted ? "Oylandı" : "Oy Ver"} (${e.votes_count})
            </button>
            <button class="ghost-btn small-btn c-share" type="button" title="Promtale ile Paylaş">📤</button>
            ${e.is_owner ? '<button class="ghost-btn small-btn c-del" type="button" title="Kendi Şiirini Sil">🗑</button>' : ""}
          </div>
        </div>
      `;
      card.querySelector(".vote-btn").addEventListener("click", async () => {
        const res = await fetch("/api/contests/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entry_id: e.id })
        });
        if (res.ok) {
          await loadContests();
        } else {
          const d = await res.json().catch(() => ({}));
          el.contestNotice.textContent = d.error || "Bu videoya zaten oy verdiniz.";
          el.contestNotice.classList.remove("hidden");
        }
      });
      card.querySelector(".c-share").addEventListener("click", async () => {
        await shareWithPromtalePromo(e.title, e.video_url, null);
      });
      const delBtn = card.querySelector(".c-del");
      if (delBtn) {
        delBtn.addEventListener("click", async () => {
          const res = await fetch("/api/contests/delete-own", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ entry_id: e.id })
          });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) {
            el.contestNotice.textContent = d.error || "Silinemedi.";
            el.contestNotice.classList.remove("hidden");
            return;
          }
          await openContestModal("Kendi yarışma videonuz silindi.");
        });
      }
      el.contestEntriesList.appendChild(card);
    });
  }

  async function shareWithPromtalePromo(title, videoUrl, rawBlob) {
    const cleanTitle = title || "Promtale Kaydı";
    const landingUrl = `${window.location.origin}/landing.html`;
    const shareText =
      `Promtale ile kendi sesimden: "${cleanTitle}"\n\n` +
      `Promtale — Yeni nesil teleprompter, ses ve hikâye stüdyosu. Şiirlerini, hayat deneyimlerini ve kendi sözlerini kamera karşısında akıcı kayan metinle kaydet, topluluk yarışmasına katıl!\n` +
      `Sen de hemen kayıt ol; her ay birinci olarak yıllık toplamda 12.000 ₺'ye kadar kazanabilirsin!\n` +
      `Keşfet & Kayıt Ol: ${landingUrl}\n\n` +
      `#Promtale #YourStoryYourVoice #Şiir #HayatDersi #Teleprompter`;

    const filesToShare = [];
    try {
      let videoBlob = rawBlob;
      if (!videoBlob && videoUrl) {
        const r = await fetch(videoUrl);
        if (r.ok) videoBlob = await r.blob();
      }
      if (videoBlob) {
        filesToShare.push(
          new File([videoBlob], `${cleanTitle.replace(/\s+/g, "-")}.webm`, {
            type: videoBlob.type || "video/webm"
          })
        );
      }
      const logoRes = await fetch("/assets/promtale-logo.jpg");
      if (logoRes.ok) {
        const logoBlob = await logoRes.blob();
        filesToShare.push(new File([logoBlob], "promtale-logo.jpg", { type: "image/jpeg" }));
      }
    } catch {}

    if (navigator.share) {
      try {
        const payload = { title: `Promtale — ${cleanTitle}`, text: shareText };
        if (filesToShare.length > 0 && navigator.canShare && navigator.canShare({ files: filesToShare })) {
          payload.files = filesToShare;
        }
        await navigator.share(payload);
        return;
      } catch {}
    }

    try {
      await navigator.clipboard.writeText(shareText);
      el.contestNotice.textContent = "Promtale tanıtım yazısı ve etiketler panoya kopyalandı!";
      el.contestNotice.classList.remove("hidden");
    } catch {
      alert(shareText);
    }
  }

  async function submitVideoToContest(blob, title, durationSec) {
    if (!blob) return;
    await openContestModal("Video yarışma havuzuna gönderiliyor...");
    const cid = el.contestFilterSelect.value || "1";
    const guestProfile = JSON.parse(localStorage.getItem("promtale_guest_profile_v1") || "{}");
    const authorOverride = state.user ? state.user.name : (guestProfile.name || "Misafir Şair");
    try {
      const res = await fetch("/api/contests/submit", {
        method: "POST",
        headers: {
          "Content-Type": "video/webm",
          "X-Contest-Id": String(cid),
          "X-Video-Title": encodeURIComponent(title || "Promtale Yarışma Videosu"),
          "X-Author-Name": encodeURIComponent(authorOverride),
          "X-Duration-Sec": String(durationSec || 0)
        },
        body: blob
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await openContestModal(data.error || "Video gönderilemedi.");
        return;
      }
      await openContestModal("Tebrikler! Videonuz yarışma havuzuna eklendi.");
    } catch {
      await openContestModal("Sunucuya bağlanılamadı.");
    }
  }

  function initCollapsiblePanels() {
    const cards = document.querySelectorAll("#studioToolsModal .panel-card");
    cards.forEach((card) => {
      if (card.id === "filesCard") return;
      let head = card.querySelector(":scope > .panel-head");
      if (!head) {
        const h4 = card.querySelector(":scope > h4");
        if (!h4) return;
        head = document.createElement("div");
        head.className = "panel-head";
        const h3 = document.createElement("h3");
        h3.textContent = h4.textContent;
        head.appendChild(h3);
        h4.replaceWith(head);
      }

      const body = document.createElement("div");
      body.className = "panel-collapsible collapsed";
      const children = Array.from(card.children).filter((ch) => ch !== head);
      children.forEach((ch) => body.appendChild(ch));
      card.appendChild(body);

      head.classList.add("panel-acc-head");
      head.setAttribute("role", "button");
      head.setAttribute("tabindex", "0");
      head.setAttribute("aria-expanded", "false");

      const chevron = document.createElement("span");
      chevron.className = "files-chevron";
      chevron.setAttribute("aria-hidden", "true");
      chevron.textContent = "▸";

      const extraEls = Array.from(head.children).slice(1);
      const rightWrap = document.createElement("span");
      rightWrap.className = "panel-acc-right";
      extraEls.forEach((elItem) => rightWrap.appendChild(elItem));
      rightWrap.appendChild(chevron);
      head.appendChild(rightWrap);

      const toggle = () => {
        const collapsed = body.classList.toggle("collapsed");
        head.classList.toggle("open", !collapsed);
        head.setAttribute("aria-expanded", collapsed ? "false" : "true");
        chevron.textContent = collapsed ? "▸" : "▾";
      };

      head.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        toggle();
      });
      head.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
    });
  }

  function init() {
    if (window.innerWidth <= 960) {
      el.sidePanel.classList.add("collapsed");
    }
    initThemeSelect();
    renderSavedScripts();
    initCollapsiblePanels();
    bindEvents();
    setCamFilter("color");
    setMode("lesson");
    syncPlansConfig();
    checkExistingSession().then(() => {
      const params = new URLSearchParams(window.location.search);
      const payStatus = params.get("payment");
      if (payStatus === "success") {
        openPlanModal("Tebrikler! iyzico ödemeniz onaylandı, Yıllık Pro paketiniz 1 yıl süreyle aktifleştirildi.");
        window.history.replaceState({}, "", window.location.pathname);
      } else if (payStatus === "failed") {
        openPlanModal(params.get("reason") || "Ödeme tamamlanamadı. Lütfen tekrar deneyin.");
        window.history.replaceState({}, "", window.location.pathname);
      }
    });
  }

  init();
})();
