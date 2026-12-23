// State management
let currentAudioSource = "mic"; // "mic" | "upload" | "sample"
let recordedBlob = null;
let uploadedFile = null;
let currentTranscript = "";
let currentSegments = [];
let currentGeneratedDoc = "";
let currentDocTitle = "Dokumen Taklimat";
let selectedTemplate = "talking_points";

// Media Recorder state
let mediaRecorder = null;
let audioChunks = [];
let recordStartTime = null;
let recordTimerInterval = null;
let audioCtx = null;
let analyser = null;
let animFrameId = null;

// DOM Elements
const tabMic = document.getElementById("tabMic");
const tabUpload = document.getElementById("tabUpload");
const tabSample = document.getElementById("tabSample");
const panelMic = document.getElementById("panelMic");
const panelUpload = document.getElementById("panelUpload");
const panelSample = document.getElementById("panelSample");

const recordBtn = document.getElementById("recordBtn");
const recordPulse = document.getElementById("recordPulse");
const recordingTimer = document.getElementById("recordingTimer");
const recordStatus = document.getElementById("recordStatus");
const visualizerCanvas = document.getElementById("visualizerCanvas");
const micAudioContainer = document.getElementById("micAudioContainer");
const micAudio = document.getElementById("micAudio");
const discardRecordBtn = document.getElementById("discardRecordBtn");

const dropZone = document.getElementById("dropZone");
const audioFileInput = document.getElementById("audioFileInput");
const filePreview = document.getElementById("filePreview");
const fileName = document.getElementById("fileName");
const fileSize = document.getElementById("fileSize");
const uploadAudio = document.getElementById("uploadAudio");

const transcribeBtn = document.getElementById("transcribeBtn");
const transcribingProgress = document.getElementById("transcribingProgress");
const transcribeStatusMsg = document.getElementById("transcribeStatusMsg");
const transcribeElapsed = document.getElementById("transcribeElapsed");
const progressBar = document.getElementById("progressBar");

const modelSelect = document.getElementById("modelSelect");
const languageSelect = document.getElementById("languageSelect");
const timestampsToggle = document.getElementById("timestampsToggle");
const initialPromptInput = document.getElementById("initialPromptInput");
const polishBtn = document.getElementById("polishBtn");

const segmentsContainer = document.getElementById("segmentsContainer");
const rawTranscriptArea = document.getElementById("rawTranscriptArea");
const viewSegmentsBtn = document.getElementById("viewSegmentsBtn");
const viewRawBtn = document.getElementById("viewRawBtn");
const wordCountBadge = document.getElementById("wordCountBadge");
const procStats = document.getElementById("procStats");
const copyTranscriptBtn = document.getElementById("copyTranscriptBtn");

const generateDocBtn = document.getElementById("generateDocBtn");
const docPreviewContainer = document.getElementById("docPreviewContainer");
const docMetaBadge = document.getElementById("docMetaBadge");
const exportDocxBtn = document.getElementById("exportDocxBtn");
const exportPdfBtn = document.getElementById("exportPdfBtn");
const exportMdBtn = document.getElementById("exportMdBtn");
const copyDocBtn = document.getElementById("copyDocBtn");
const customPromptBox = document.getElementById("customPromptBox");
const customPromptInput = document.getElementById("customPromptInput");

// Settings Modal elements
const openSettingsBtn = document.getElementById("openSettingsBtn");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const settingsModal = document.getElementById("settingsModal");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const providerSelect = document.getElementById("providerSelect");
const geminiConfig = document.getElementById("geminiConfig");
const geminiApiKey = document.getElementById("geminiApiKey");
const geminiModel = document.getElementById("geminiModel");
const customLlmConfig = document.getElementById("customLlmConfig");
const llmBaseUrl = document.getElementById("llmBaseUrl");
const llmModelName = document.getElementById("llmModelName");
const llmApiKey = document.getElementById("llmApiKey");
const providerBadgeText = document.getElementById("providerBadgeText");

// Initialize app and load settings
document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  checkBackendStatus();
  initTabs();
  initMic();
  initUpload();
  initTemplates();
  initTranscribe();
  initDocumentGeneration();
  initExport();
  initThemeToggle();
  initTaglineReveal();
  initOptionsDrawer();
  initOutputTabs();
  initInputClear(initialPromptInput, "glossaryClearWrap", "clearGlossaryBtn");
  initInputClear(document.getElementById("historySearchInput"), "historyClearWrap", "clearHistoryBtn", () => {
    const hInput = document.getElementById("historySearchInput");
    if (hInput) hInput.dispatchEvent(new Event("input"));
  });
  requestAnimationFrame(initAllSegIndicators);
});

// Toast Helper (#17 spring open/close + progress bar + error shake)
let toastTimer = null;
function showToast(msg, type = "info") {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toastMsg");
  if (!toast || !toastMsg) return;
  const durMs = type === "error" ? 4800 : 3500;
  toast.style.setProperty("--toast-ms", `${durMs}ms`);
  toastMsg.textContent = msg;
  toast.classList.toggle("is-error", type === "error");
  // Restart progress bar animation cleanly
  toast.classList.remove("is-open", "is-shaking");
  void toast.offsetWidth;
  toast.classList.add("is-open");
  if (type === "error") {
    toast.classList.add("is-shaking");
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("is-open");
  }, durMs);
}

// #10 Error State Shake helper
function triggerShake(el) {
  if (!el) return;
  el.classList.remove("is-shaking");
  void el.offsetWidth;
  el.classList.add("is-shaking");
  setTimeout(() => el.classList.remove("is-shaking"), 400);
}

// #2 Number Pop-In helper
function popNumber(el, newText) {
  if (!el) return;
  if (el.textContent === newText) return;
  el.textContent = newText;
  el.classList.remove("num-pop");
  void el.offsetWidth;
  el.classList.add("num-pop");
}

// #3 Button Text State Swap helper
function swapButtonLabel(btn, newText) {
  if (!btn) return;
  const span = btn.querySelector(".btn-label-swap") || btn;
  if (span.textContent === newText) return;
  span.classList.add("is-exiting");
  setTimeout(() => {
    span.textContent = newText;
    span.classList.remove("is-exiting");
    span.classList.add("is-entering");
    void span.offsetWidth;
    span.classList.remove("is-entering");
  }, 140);
}

// #6 & #7 Copy Button Icon Swap + Self-Drawing Check
function flashCopySuccess(btn) {
  if (!btn) return;
  btn.classList.remove("is-copied");
  void btn.offsetWidth;
  btn.classList.add("is-copied");
  clearTimeout(btn._copyTimer);
  btn._copyTimer = setTimeout(() => btn.classList.remove("is-copied"), 1600);
}

// #16 Sliding Spring Pill Morph on Segmented Tabs
function updateSegIndicator(container) {
  if (!container) return;
  const indicator = container.querySelector(".seg-indicator");
  const active = container.querySelector(".active");
  if (!indicator || !active) return;
  indicator.style.width = `${active.offsetWidth}px`;
  indicator.style.transform = `translateX(${active.offsetLeft}px)`;
}

function initAllSegIndicators() {
  document.querySelectorAll("[data-segmented]").forEach((seg) => {
    updateSegIndicator(seg);
  });
}

// Light / Dark Theme Toggle (defaults to Light)
function initThemeToggle() {
  const btn = document.getElementById("themeToggleBtn");
  if (!btn) return;

  function syncIcon() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.innerHTML = `<i class="ph ph-${isDark ? "sun" : "moon"}" aria-hidden="true"></i>`;
  }

  syncIcon();
  btn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("muhisper_theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("muhisper_theme", "dark");
    }
    syncIcon();
  });
}

// B11: Word-by-word scroll-illuminating Tagline Reveal
function initTaglineReveal() {
  const el = document.getElementById("taglineReveal");
  if (!el) return;

  let observer = null;
  let timers = [];

  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function buildAndObserve() {
    clearTimers();
    if (observer) {
      observer.disconnect();
      observer = null;
    }

    const rawText = (el.textContent || "").trim();
    if (!rawText) return;

    const words = rawText.split(/\s+/);
    el.innerHTML = "";
    const spans = words.map((word, idx) => {
      const span = document.createElement("span");
      span.className = "tagline-word";
      span.textContent = idx < words.length - 1 ? `${word} ` : word;
      el.appendChild(span);
      return span;
    });

    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      spans.forEach((s) => s.classList.add("is-lit"));
      return;
    }

    const lightUp = () => {
      clearTimers();
      spans.forEach((span, i) => {
        const t = setTimeout(() => {
          span.classList.add("is-lit");
        }, Math.min(i * 42, 900));
        timers.push(t);
      });
    };

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            lightUp();
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
  }

  buildAndObserve();
  window.addEventListener("muhisper:langchange", buildAndObserve);
}

// #11 Input Clear with Dissolve
function initInputClear(inputEl, wrapId, btnId, onClearCallback) {
  const wrap = document.getElementById(wrapId);
  const btn = document.getElementById(btnId);
  if (!inputEl || !wrap || !btn) return;

  function sync() {
    wrap.classList.toggle("has-value", inputEl.value.length > 0);
  }
  inputEl.addEventListener("input", sync);
  sync();

  btn.addEventListener("click", () => {
    inputEl.classList.add("is-dissolving");
    setTimeout(() => {
      inputEl.value = "";
      inputEl.classList.remove("is-dissolving");
      sync();
      inputEl.focus();
      if (onClearCallback) onClearCallback();
    }, 170);
  });
}

// Output Sheet Tab Switcher (Transkripsi | Dokumen | Analitik)
let switchOutputTabFn = null;
function initOutputTabs() {
  const tTrans = document.getElementById("outTabTranscript");
  const tDoc = document.getElementById("outTabDocument");
  const tAna = document.getElementById("outTabAnalytics");
  const pTrans = document.getElementById("outPanelTranscript");
  const pDoc = document.getElementById("outPanelDocument");
  const pAna = document.getElementById("outPanelAnalytics");
  const headerActions = document.getElementById("transcriptHeaderActions");
  if (!tTrans || !tDoc || !tAna) return;

  function activate(which) {
    [tTrans, tDoc, tAna].forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    [pTrans, pDoc, pAna].forEach((p) => p && p.classList.add("hidden"));

    if (headerActions) headerActions.classList.toggle("hidden", which !== "transcript");

    if (which === "document") {
      tDoc.classList.add("active");
      tDoc.setAttribute("aria-selected", "true");
      if (pDoc) pDoc.classList.remove("hidden");
    } else if (which === "analytics") {
      tAna.classList.add("active");
      tAna.setAttribute("aria-selected", "true");
      if (pAna) pAna.classList.remove("hidden");
    } else {
      tTrans.classList.add("active");
      tTrans.setAttribute("aria-selected", "true");
      if (pTrans) pTrans.classList.remove("hidden");
    }
    updateSegIndicator(tTrans.closest("[data-segmented]"));
  }

  switchOutputTabFn = activate;
  tTrans.addEventListener("click", () => activate("transcript"));
  tDoc.addEventListener("click", () => activate("document"));
  tAna.addEventListener("click", () => activate("analytics"));
}

// Collapsible Glosari & Opsyen Drawer
function initOptionsDrawer() {
  const btn = document.getElementById("toggleOptionsBtn");
  const drawer = document.getElementById("audioOptionsDrawer");
  if (!btn || !drawer) return;
  btn.addEventListener("click", () => {
    const isHidden = drawer.classList.toggle("hidden");
    btn.setAttribute("aria-expanded", String(!isHidden));
  });
}

window.addEventListener("resize", () => initAllSegIndicators());
window.addEventListener("muhisper:langchange", () => {
  initAllSegIndicators();
  updateWordCount(currentTranscript || "");
  if (typeof providerSelect !== "undefined" && providerSelect) {
    updateSettingsVisibility(providerSelect.value);
  }
});
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(initAllSegIndicators);
}

// Fetch Backend Status
async function checkBackendStatus() {
  const devDot = document.getElementById("deviceStatusDot");
  try {
    const res = await fetch("/api/status");
    if (res.ok) {
      const data = await res.json();
      const devText = document.getElementById("deviceText");
      if (devText) {
        devText.textContent = data.device.toUpperCase();
      }
      if (devDot) devDot.classList.remove("is-offline");
    } else if (devDot) {
      devDot.classList.add("is-offline");
    }
  } catch (err) {
    if (devDot) devDot.classList.add("is-offline");
    console.warn("Backend status check failed:", err);
  }
}

// Settings storage
function loadSettings() {
  const provider = localStorage.getItem("ai_provider") || "offline";
  providerSelect.value = provider;
  geminiApiKey.value = localStorage.getItem("gemini_api_key") || "";
  geminiModel.value = localStorage.getItem("gemini_model") || "gemini-2.5-flash";
  llmBaseUrl.value = localStorage.getItem("llm_base_url") || "http://localhost:11434/v1";
  llmModelName.value = localStorage.getItem("llm_model_name") || "llama3";
  llmApiKey.value = localStorage.getItem("llm_api_key") || "";

  updateSettingsVisibility(provider);
}

function updateSettingsVisibility(provider) {
  geminiConfig.classList.add("hidden");
  customLlmConfig.classList.add("hidden");

  if (provider === "gemini") {
    geminiConfig.classList.remove("hidden");
    providerBadgeText.textContent = "Google Gemini";
  } else if (provider === "ollama" || provider === "openai") {
    customLlmConfig.classList.remove("hidden");
    providerBadgeText.textContent = provider === "ollama" ? "Ollama Local" : "OpenAI";
  } else {
    providerBadgeText.textContent = window.MuhisperI18n ? window.MuhisperI18n.t("provider_local", "Enjin Tempatan") : "Enjin Tempatan";
  }
}

providerSelect.addEventListener("change", (e) => {
  updateSettingsVisibility(e.target.value);
});

openSettingsBtn.addEventListener("click", () => {
  settingsModal.classList.remove("hidden");
});

closeSettingsBtn.addEventListener("click", () => {
  settingsModal.classList.add("hidden");
});

settingsModal.addEventListener("click", (e) => {
  if (e.target === settingsModal) settingsModal.classList.add("hidden");
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    settingsModal.classList.add("hidden");
    const hModal = document.getElementById("historyModal");
    if (hModal) hModal.classList.add("hidden");
  }
});

saveSettingsBtn.addEventListener("click", () => {
  localStorage.setItem("ai_provider", providerSelect.value);
  localStorage.setItem("gemini_api_key", geminiApiKey.value.trim());
  localStorage.setItem("gemini_model", geminiModel.value);
  localStorage.setItem("llm_base_url", llmBaseUrl.value.trim());
  localStorage.setItem("llm_model_name", llmModelName.value.trim());
  localStorage.setItem("llm_api_key", llmApiKey.value.trim());

  updateSettingsVisibility(providerSelect.value);
  settingsModal.classList.add("hidden");
  showToast("Tetapan AI berjaya disimpan!");
});

// Tab Switcher
function initTabs() {
  const tabMeeting = document.getElementById("tabMeeting");
  const panelMeeting = document.getElementById("panelMeeting");
  const tabLive = document.getElementById("tabLive");
  const panelLive = document.getElementById("panelLive");

  function activateTab(type) {
    currentAudioSource = type;
    [tabMic, tabMeeting, tabLive, tabUpload, tabSample].filter(Boolean).forEach(b => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    [panelMic, panelMeeting, panelLive, panelUpload, panelSample].filter(Boolean).forEach(p => p.classList.add("hidden"));

    if (transcribeBtn) {
      transcribeBtn.classList.toggle("hidden", type === "live");
    }

    if (type === "mic") {
      tabMic.classList.add("active");
      tabMic.setAttribute("aria-selected", "true");
      panelMic.classList.remove("hidden");
    } else if (type === "meeting" && tabMeeting && panelMeeting) {
      tabMeeting.classList.add("active");
      tabMeeting.setAttribute("aria-selected", "true");
      panelMeeting.classList.remove("hidden");
    } else if (type === "live" && tabLive && panelLive) {
      tabLive.classList.add("active");
      tabLive.setAttribute("aria-selected", "true");
      panelLive.classList.remove("hidden");
    } else if (type === "upload") {
      tabUpload.classList.add("active");
      tabUpload.setAttribute("aria-selected", "true");
      panelUpload.classList.remove("hidden");
    } else if (type === "sample") {
      tabSample.classList.add("active");
      tabSample.setAttribute("aria-selected", "true");
      panelSample.classList.remove("hidden");
    }
    updateSegIndicator(tabMic.closest("[data-segmented]"));
  }

  tabMic.addEventListener("click", () => activateTab("mic"));
  if (tabMeeting) tabMeeting.addEventListener("click", () => activateTab("meeting"));
  if (tabLive) tabLive.addEventListener("click", () => activateTab("live"));
  tabUpload.addEventListener("click", () => activateTab("upload"));
  tabSample.addEventListener("click", () => activateTab("sample"));
}

// Microphone Recording Logic
function initMic() {
  let isRecording = false;

  recordBtn.addEventListener("click", async () => {
    if (!isRecording) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
        startRecording(stream);
      } catch (err) {
        showToast("Gagal mengakses mikrofon. Sila benarkan akses mikrofon pada pelayar web anda.", "error");
      }
    } else {
      stopRecording();
    }
  });

  discardRecordBtn.addEventListener("click", () => {
    recordedBlob = null;
    micAudioContainer.classList.add("hidden");
    recordingTimer.textContent = "00:00";
    recordStatus.textContent = "Tekan butang untuk mula merakam suara";
    micAudio.src = "";
  });

  function startRecording(stream) {
    isRecording = true;
    audioChunks = [];
    recordPulse.classList.remove("hidden");
    recordBtn.classList.add("is-recording");
    recordStatus.textContent = "Sedang merakam... Tekan sekali lagi untuk berhenti";

    // Setup Visualizer
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);
    analyser.fftSize = 64;
    drawWaveform();

    // Setup MediaRecorder
    let mimeType = 'audio/webm;codecs=opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = '';
    }
    mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (audioCtx) {
        audioCtx.close();
        audioCtx = null;
      }
      cancelAnimationFrame(animFrameId);
      clearVisualizer();

      recordedBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      micAudio.src = URL.createObjectURL(recordedBlob);
      micAudioContainer.classList.remove("hidden");
      recordStatus.textContent = "Rakaman siap! Sedia untuk ditranskripsi.";
    };

    mediaRecorder.start(250);
    recordStartTime = Date.now();
    recordTimerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordStartTime) / 1000);
      const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
      const ss = String(elapsed % 60).padStart(2, '0');
      recordingTimer.textContent = `${mm}:${ss}`;
    }, 1000);
  }

  function stopRecording() {
    isRecording = false;
    recordPulse.classList.add("hidden");
    recordBtn.classList.remove("is-recording");
    clearInterval(recordTimerInterval);
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
  }

  function drawWaveform() {
    if (!analyser) return;
    const canvas = visualizerCanvas;
    const ctx = canvas.getContext("2d");
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function render() {
      animFrameId = requestAnimationFrame(render);
      analyser.getByteFrequencyData(dataArray);

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = Math.max(3, (canvas.width / bufferLength) * 1.45);
      let x = 2;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = Math.max(3, (dataArray[i] / 255) * (canvas.height - 6));
        ctx.fillStyle = isRecording
          ? (isDark ? "#f43f5e" : "#dc2626")
          : (isDark ? "#14b8a6" : "#0f766e");
        const y = (canvas.height - barHeight) / 2;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, barHeight, 3);
        } else {
          ctx.rect(x, y, barWidth, barHeight);
        }
        ctx.fill();
        x += barWidth + 3;
      }
    }
    render();
  }

  function clearVisualizer() {
    const canvas = visualizerCanvas;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

// File Upload Logic
function initUpload() {
  dropZone.addEventListener("click", () => audioFileInput.click());
  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      audioFileInput.click();
    }
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("is-dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("is-dragover");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("is-dragover");
    if (e.dataTransfer.files.length > 0) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  });

  audioFileInput.addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
      handleSelectedFile(e.target.files[0]);
    }
  });

  function handleSelectedFile(file) {
    uploadedFile = file;
    fileName.textContent = file.name;
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    fileSize.textContent = `${sizeMb} MB`;
    uploadAudio.src = URL.createObjectURL(file);
    filePreview.classList.remove("hidden");
  }
}

// Template selection logic
function initTemplates() {
  const cards = document.querySelectorAll(".template-card");
  cards.forEach(card => {
    card.addEventListener("click", () => {
      cards.forEach(c => c.classList.remove("active"));
      card.classList.add("active");
      selectedTemplate = card.dataset.template;

      if (selectedTemplate === "custom") {
        customPromptBox.classList.remove("hidden");
      } else {
        customPromptBox.classList.add("hidden");
      }
    });
  });
}

// Transcription logic
function initTranscribe() {
  transcribeBtn.addEventListener("click", async () => {
    const lang = languageSelect.value;
    const timestamps = timestampsToggle.checked;
    const selectedModel = modelSelect ? modelSelect.value : "auto";
    const promptHint = initialPromptInput ? initialPromptInput.value.trim() : "";

    // If currently recording, stop it first and allow blob to settle
    if (mediaRecorder && mediaRecorder.state === "recording") {
      recordBtn.click();
      await new Promise(r => setTimeout(r, 400));
    }

    let formData = null;
    let endpoint = "/api/transcribe";
    let isSample = false;

    if (currentAudioSource === "mic") {
      if (!recordedBlob || recordedBlob.size < 500) {
        triggerShake(transcribeBtn);
        showToast("Sila rakam suara terlebih dahulu menggunakan mikrofon.", "error");
        return;
      }
      formData = new FormData();
      formData.append("file", recordedBlob, "mic_recording.webm");
      formData.append("language", lang);
      formData.append("timestamps", timestamps);
      formData.append("model_id", selectedModel);
      formData.append("initial_prompt", promptHint);
    } else if (currentAudioSource === "meeting") {
      if (!window._meetingRecordedBlob) {
        triggerShake(transcribeBtn);
        showToast("Sila rakam audio mesyuarat terlebih dahulu.", "error");
        return;
      }
      formData = new FormData();
      formData.append("file", window._meetingRecordedBlob, "meeting_capture.webm");
      formData.append("language", lang);
      formData.append("timestamps", timestamps);
      formData.append("model_id", selectedModel);
      formData.append("initial_prompt", promptHint);
    } else if (currentAudioSource === "upload") {
      if (!uploadedFile) {
        triggerShake(transcribeBtn);
        showToast("Sila pilih atau seret fail audio ke ruang muat naik terlebih dahulu.", "error");
        return;
      }
      formData = new FormData();
      formData.append("file", uploadedFile, uploadedFile.name);
      formData.append("language", lang);
      formData.append("timestamps", timestamps);
      formData.append("model_id", selectedModel);
      formData.append("initial_prompt", promptHint);
    } else if (currentAudioSource === "sample") {
      isSample = true;
      endpoint = "/api/transcribe-sample";
    }

    // UI Loading state
    transcribeBtn.disabled = true;
    transcribingProgress.classList.remove("hidden");
    progressBar.style.width = "40%";

    const startT = Date.now();
    const timerInterval = setInterval(() => {
      const sec = ((Date.now() - startT) / 1000).toFixed(1);
      transcribeElapsed.textContent = `${sec}s`;
    }, 100);

    try {
      let response;
      if (isSample) {
        response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language: lang, timestamps: timestamps })
        });
      } else {
        response = await fetch(endpoint, {
          method: "POST",
          body: formData
        });
      }

      progressBar.style.width = "90%";

      if (!response.ok) {
        const errText = await response.text();
        let errMsg = "Ralat ketika menjalankan transkripsi audio.";
        try {
          const parsed = JSON.parse(errText);
          if (parsed.detail) errMsg = parsed.detail;
        } catch(e) {
          if (errText && errText.length < 200) errMsg = errText;
        }
        throw new Error(errMsg);
      }

      const data = await response.json();
      progressBar.style.width = "100%";

      renderTranscription(data);
      showToast("Transkripsi berjaya disiapkan!");
    } catch (err) {
      showToast(`Ralat Transkripsi: ${err.message}`, "error");
    } finally {
      clearInterval(timerInterval);
      transcribeBtn.disabled = false;
      setTimeout(() => {
        transcribingProgress.classList.add("hidden");
        progressBar.style.width = "0%";
      }, 500);
    }
  });

  // Mode switch: Segments vs Raw text
  viewSegmentsBtn.addEventListener("click", () => {
    viewSegmentsBtn.classList.add("active");
    viewSegmentsBtn.setAttribute("aria-selected", "true");
    viewRawBtn.classList.remove("active");
    viewRawBtn.setAttribute("aria-selected", "false");
    updateSegIndicator(viewSegmentsBtn.closest("[data-segmented]"));

    segmentsContainer.classList.remove("hidden");
    rawTranscriptArea.classList.add("hidden");
  });

  viewRawBtn.addEventListener("click", () => {
    viewRawBtn.classList.add("active");
    viewRawBtn.setAttribute("aria-selected", "true");
    viewSegmentsBtn.classList.remove("active");
    viewSegmentsBtn.setAttribute("aria-selected", "false");
    updateSegIndicator(viewRawBtn.closest("[data-segmented]"));

    rawTranscriptArea.value = currentTranscript;
    rawTranscriptArea.classList.remove("hidden");
    segmentsContainer.classList.add("hidden");
  });

  rawTranscriptArea.addEventListener("input", (e) => {
    currentTranscript = e.target.value;
    updateWordCount(currentTranscript);
  });

  copyTranscriptBtn.addEventListener("click", () => {
    if (!currentTranscript) return;
    navigator.clipboard.writeText(currentTranscript);
    flashCopySuccess(copyTranscriptBtn);
    showToast("Transkripsi telah disalin ke papan keratan!");
  });

  if (polishBtn) {
    polishBtn.addEventListener("click", async () => {
      const textToPolish = rawTranscriptArea.value.trim() || currentTranscript.trim();
      if (!textToPolish) return;

      polishBtn.disabled = true;
      const originalText = polishBtn.innerHTML;
      polishBtn.innerHTML = `<span>Membaiki...</span>`;

      try {
        const provider = localStorage.getItem("ai_provider") || "offline";
        const apiKey = localStorage.getItem("gemini_api_key") || "";

        const res = await fetch("/api/polish-transcript", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: textToPolish,
            provider: provider,
            api_key: apiKey
          })
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "Gagal mengemas kini teks.");
        }

        const data = await res.json();
        currentTranscript = data.polished_text;
        rawTranscriptArea.value = currentTranscript;
        updateWordCount(currentTranscript);

        // Switch to raw view so user can review the polished text
        viewRawBtn.click();
        showToast("Teks transkripsi berjaya dibaiki & dikemaskini!");
      } catch (err) {
        showToast(`Ralat Baiki Teks: ${err.message}`, "error");
      } finally {
        polishBtn.disabled = false;
        polishBtn.innerHTML = originalText;
      }
    });
  }
}

let currentMeetingId = null;
let currentAnalytics = null;
let currentDurationSeconds = 0;

function speakerColorClass(speakerName, speakerList) {
  const idx = Math.max(0, speakerList.indexOf(speakerName));
  return `spk-${(idx % 4) + 1}`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMeetingAnalytics(analytics) {
  const panel = document.getElementById("analyticsPanel");
  const emptyEl = document.getElementById("analyticsEmpty");
  const tabDot = document.getElementById("analyticsTabDot");
  if (!panel) return;
  if (!analytics || (!analytics.total_words && (!analytics.speakers || analytics.speakers.length === 0))) {
    panel.classList.add("hidden");
    if (emptyEl) emptyEl.classList.remove("hidden");
    if (tabDot) tabDot.classList.add("hidden");
    return;
  }

  currentAnalytics = analytics;
  panel.classList.remove("hidden");
  if (emptyEl) emptyEl.classList.add("hidden");
  if (tabDot) tabDot.classList.remove("hidden");

  const speakers = analytics.speakers || [];
  const actions = analytics.action_items || [];
  const names = speakers.map((s) => s.speaker);

  document.getElementById("analyticsSpeakerBadge").textContent = `${Math.max(1, speakers.length)} penutur`;
  popNumber(document.getElementById("kpiWpm"), `${analytics.overall_wpm || 0} WPM`);
  popNumber(document.getElementById("kpiWords"), String(analytics.total_words || 0));
  popNumber(document.getElementById("kpiDensity"), `${analytics.speech_density_pct || 0}%`);
  popNumber(document.getElementById("kpiActions"), String(actions.length));

  const talkBar = document.getElementById("speakerTalkBar");
  const legend = document.getElementById("speakerLegend");
  talkBar.innerHTML = speakers
    .map((s) => `<div class="talk-bar-seg ${speakerColorClass(s.speaker, names)}" style="width: ${Math.max(2, s.talk_pct)}%;" title="${escapeHtml(s.speaker)}: ${s.talk_pct}%"></div>`)
    .join("");

  legend.innerHTML = speakers
    .map((s) => `<span class="mono"><span class="speaker-pill speaker-pill-static ${speakerColorClass(s.speaker, names)}">${escapeHtml(s.speaker)}</span> ${s.talk_pct}% (${s.duration_s}s, ${s.wpm} WPM)</span>`)
    .join("");

  const actWrap = document.getElementById("actionItemsWrap");
  const actList = document.getElementById("actionItemsList");
  if (actions.length > 0) {
    actWrap.classList.remove("hidden");
    actList.innerHTML = actions
      .map((a) => `
        <div class="action-item-row">
          <span class="mono action-meta">${escapeHtml(a.speaker)} (${escapeHtml(a.time)})</span>
          <span>${escapeHtml(a.text)}</span>
        </div>
      `)
      .join("");
  } else {
    actWrap.classList.add("hidden");
  }
}

async function autoSaveMeetingToLibrary(docMd = "") {
  if (!currentTranscript || !currentTranscript.trim()) return;
  try {
    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: currentMeetingId,
        transcript: currentTranscript,
        duration_s: currentDurationSeconds,
        model_id: modelSelect ? modelSelect.value : "",
        language: languageSelect ? languageSelect.value : "ms",
        segments: currentSegments,
        analytics: currentAnalytics,
        document_md: docMd || currentGeneratedDoc || "",
        template_id: selectedTemplate || "",
      }),
    });
    if (res.ok) {
      const saved = await res.json();
      currentMeetingId = saved.id;
    }
  } catch (err) {
    console.warn("Auto-save meeting failed:", err);
  }
}

function getActiveAudioElement() {
  if (currentAudioSource === "meeting") return document.getElementById("meetingAudio");
  if (currentAudioSource === "upload") return document.getElementById("uploadAudio");
  if (currentAudioSource === "sample") return document.getElementById("sampleAudio");
  return document.getElementById("micAudio");
}

function renderSegmentsList() {
  if (!currentSegments || currentSegments.length === 0) {
    segmentsContainer.innerHTML = `
      <div class="segment-row">
        <p class="segment-text">${escapeHtml(currentTranscript || "Tiada teks dikesan.")}</p>
      </div>
    `;
    return;
  }

  const speakerOrder = [];
  for (const seg of currentSegments) {
    const spk = seg.speaker || "Speaker 1";
    if (!speakerOrder.includes(spk)) speakerOrder.push(spk);
  }

  segmentsContainer.innerHTML = currentSegments
    .map((seg, idx) => {
      const spk = seg.speaker || "Speaker 1";
      const cls = speakerColorClass(spk, speakerOrder);
      const startSec = Number(seg.start || 0);
      return `
        <div class="segment-row" style="--i: ${idx};">
          <div class="segment-meta">
            <button type="button" class="speaker-pill ${cls}" data-speaker="${escapeHtml(spk)}" title="Klik untuk tukar nama penutur">${escapeHtml(spk)}</button>
            <button type="button" class="segment-time" data-seek="${startSec}" title="Klik untuk main dari saat ini">${formatTime(seg.start)} - ${formatTime(seg.end)}</button>
          </div>
          <p class="segment-text">${escapeHtml(seg.text)}</p>
        </div>
      `;
    })
    .join("");

  segmentsContainer.querySelectorAll(".segment-time").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = parseFloat(btn.getAttribute("data-seek") || "0");
      const audioEl = getActiveAudioElement();
      if (audioEl && audioEl.src) {
        audioEl.currentTime = Math.max(0, sec);
        audioEl.play().catch(() => {});
      }
    });
  });

  segmentsContainer.querySelectorAll(".speaker-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const oldName = btn.getAttribute("data-speaker");
      const newName = prompt(`Tukar nama untuk "${oldName}":`, oldName);
      if (!newName || !newName.trim() || newName.trim() === oldName) return;
      const clean = newName.trim();
      currentSegments.forEach((s) => {
        if ((s.speaker || "Speaker 1") === oldName) s.speaker = clean;
      });
      if (currentAnalytics && Array.isArray(currentAnalytics.speakers)) {
        currentAnalytics.speakers.forEach((sp) => {
          if (sp.speaker === oldName) sp.speaker = clean;
        });
      }
      if (currentAnalytics && Array.isArray(currentAnalytics.action_items)) {
        currentAnalytics.action_items.forEach((a) => {
          if (a.speaker === oldName) a.speaker = clean;
        });
      }
      renderSegmentsList();
      renderMeetingAnalytics(currentAnalytics);
      autoSaveMeetingToLibrary();
      showToast(`Penutur ditukar: ${oldName} -> ${clean}`);
    });
  });
}

function renderTranscription(data, opts = {}) {
  currentTranscript = data.text || "";
  currentSegments = data.segments || [];
  currentDurationSeconds = Number(data.duration_seconds || 0);
  if (!opts.keepMeetingId) {
    currentMeetingId = data.meeting_id || null;
  }

  updateWordCount(currentTranscript);
  rawTranscriptArea.value = currentTranscript;
  if (polishBtn) polishBtn.disabled = !currentTranscript.trim();

  const shortModel = data.model_id ? String(data.model_id).split("/").pop() : "";
  procStats.textContent = shortModel
    ? `${shortModel} | ${data.processing_time || 0}s | ${currentDurationSeconds}s`
    : `Masa: ${data.processing_time || 0}s | Durasi Audio: ${currentDurationSeconds}s`;

  renderSegmentsList();
  renderMeetingAnalytics(data.analytics || null);

  if (!opts.skipAutoSave && currentTranscript.trim()) {
    autoSaveMeetingToLibrary();
  }
}

function formatTime(seconds) {
  if (seconds == null) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateWordCount(text) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const unit = window.MuhisperI18n ? window.MuhisperI18n.t("word_unit", "perkataan") : "perkataan";
  popNumber(wordCountBadge, `${words} ${unit}`);
}

// AI Document Generation
function initDocumentGeneration() {
  generateDocBtn.addEventListener("click", async () => {
    const transcriptToUse = rawTranscriptArea.value.trim() || currentTranscript.trim();
    if (!transcriptToUse) {
      triggerShake(generateDocBtn);
      showToast("Sila transkripsi audio terlebih dahulu atau masukkan teks transkripsi.", "error");
      return;
    }

    const provider = localStorage.getItem("ai_provider") || "offline";
    const apiKey = localStorage.getItem("gemini_api_key") || "";
    const gemModel = localStorage.getItem("gemini_model") || "gemini-2.5-flash";
    const baseUrl = localStorage.getItem("llm_base_url") || "http://localhost:11434/v1";
    const llmModel = localStorage.getItem("llm_model_name") || "llama3";
    const llmKey = localStorage.getItem("llm_api_key") || "";

    const payload = {
      transcript: transcriptToUse,
      template_id: selectedTemplate,
      provider: provider,
      api_key: provider === "gemini" ? apiKey : llmKey,
      custom_prompt: customPromptInput ? customPromptInput.value.trim() : null,
      model_name: provider === "gemini" ? gemModel : llmModel,
      base_url: baseUrl
    };

    generateDocBtn.disabled = true;
    if (typeof switchOutputTabFn === "function") switchOutputTabFn("document");
    docPreviewContainer.innerHTML = `
      <div class="skeleton-stack" aria-live="polite">
        <p class="shimmer-text" style="font-size: 13px; font-weight: 600; margin-bottom: 4px;">Menjana dokumen &amp; talking points...</p>
        <div class="skeleton-line sk-h"></div>
        <div class="skeleton-line sk-w1"></div>
        <div class="skeleton-line sk-w2"></div>
        <div class="skeleton-line sk-w3"></div>
        <div class="skeleton-line sk-w4"></div>
      </div>
    `;

    try {
      const res = await fetch("/api/generate-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Gagal menjana dokumen.");
      }

      const data = await res.json();
      currentGeneratedDoc = data.content;
      currentDocTitle = data.template || "Dokumen Taklimat";

      // Render Markdown with blur-up reveal (#13)
      docPreviewContainer.innerHTML = `<div class="doc-reveal">${marked.parse(data.content)}</div>`;
      docMetaBadge.textContent = `${data.template} • ${data.provider}`;
      docMetaBadge.classList.remove("hidden");

      // Enable export buttons
      exportDocxBtn.disabled = false;
      exportPdfBtn.disabled = false;
      exportMdBtn.disabled = false;
      copyDocBtn.disabled = false;

      autoSaveMeetingToLibrary(data.content);
      showToast("Dokumen berjaya dijana!");
    } catch (err) {
      showToast(`Ralat Penjanaan Dokumen: ${err.message}`, "error");
      docPreviewContainer.innerHTML = `
        <div class="doc-error">
          <p class="doc-error-title">Ralat Menjana Dokumen</p>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    } finally {
      generateDocBtn.disabled = false;
    }
  });

  copyDocBtn.addEventListener("click", () => {
    if (!currentGeneratedDoc) return;
    navigator.clipboard.writeText(currentGeneratedDoc);
    flashCopySuccess(copyDocBtn);
    showToast("Dokumen telah disalin ke papan keratan!");
  });
}

// Document Export Handler
function initExport() {
  async function triggerExport(format) {
    if (!currentGeneratedDoc) return;

    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: currentDocTitle,
          content: currentGeneratedDoc,
          transcript: currentTranscript,
          format: format
        })
      });

      if (!res.ok) {
        throw new Error("Eksport gagal. Sila cuba lagi.");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${currentDocTitle.replace(/[^a-zA-Z0-9_\-]/g, '_')}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();

      showToast(`Fail .${format} berjaya dimuat turun!`);
    } catch (err) {
      showToast(`Ralat Muat Turun: ${err.message}`, "error");
    }
  }

  exportDocxBtn.addEventListener("click", () => triggerExport("docx"));
  exportPdfBtn.addEventListener("click", () => triggerExport("pdf"));
  exportMdBtn.addEventListener("click", () => triggerExport("md"));
}


// Persistent Domain Glossary (loads saved terms & saves on click)
(function initGlossaryControls() {
  const saveGlossaryBtn = document.getElementById("saveGlossaryBtn");
  if (!initialPromptInput || !saveGlossaryBtn) return;

  fetch("/api/glossary")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.terms) && data.terms.length > 0 && !initialPromptInput.value.trim()) {
        initialPromptInput.value = data.terms.join(", ");
        initialPromptInput.dispatchEvent(new Event("input"));
      }
    })
    .catch(() => {});

  saveGlossaryBtn.addEventListener("click", async () => {
    const raw = initialPromptInput.value.trim();
    const prevText = "Simpan";
    saveGlossaryBtn.disabled = true;
    swapButtonLabel(saveGlossaryBtn, "Menyimpan...");
    try {
      const resp = await fetch("/api/glossary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ terms: raw }),
      });
      if (resp.ok) {
        const data = await resp.json();
        initialPromptInput.value = (data.terms || []).join(", ");
        initialPromptInput.dispatchEvent(new Event("input"));
        swapButtonLabel(saveGlossaryBtn, "Disimpan");
        setTimeout(() => { swapButtonLabel(saveGlossaryBtn, prevText); }, 1600);
      } else {
        triggerShake(saveGlossaryBtn);
        swapButtonLabel(saveGlossaryBtn, "Gagal");
        setTimeout(() => { swapButtonLabel(saveGlossaryBtn, prevText); }, 1600);
      }
    } catch {
      triggerShake(saveGlossaryBtn);
      swapButtonLabel(saveGlossaryBtn, "Gagal");
      setTimeout(() => { swapButtonLabel(saveGlossaryBtn, prevText); }, 1600);
    } finally {
      saveGlossaryBtn.disabled = false;
    }
  });
})();

// Active Learning Dataset Collector (Save corrected transcript + audio clip for LoRA fine-tuning)
(function initDatasetCollector() {
  const saveBtn = document.getElementById("saveDatasetBtn");
  const statsBadge = document.getElementById("datasetStatsBadge");
  if (!saveBtn || !statsBadge) return;

  function renderStats(stats) {
    if (!stats) return;
    popNumber(statsBadge, `${stats.clip_count} klip (${stats.total_minutes} min)`);
  }

  fetch("/api/dataset/stats")
    .then((r) => (r.ok ? r.json() : null))
    .then(renderStats)
    .catch(() => {});

  saveBtn.addEventListener("click", async () => {
    const edited = rawTranscriptArea ? rawTranscriptArea.value.trim() : "";
    const text = edited || (currentTranscript || "").trim();
    if (!text) {
      triggerShake(saveBtn);
      showToast("Tiada transkripsi untuk disimpan. Sila transkripsi audio dahulu.", "error");
      return;
    }

    const prevText = "Simpan Klip";
    saveBtn.disabled = true;
    swapButtonLabel(saveBtn, "Menyimpan...");
    try {
      const resp = await fetch("/api/dataset/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: text,
          language: languageSelect ? languageSelect.value : "ms",
        }),
      });
      const data = await resp.json();
      if (resp.ok) {
        renderStats(data.stats);
        swapButtonLabel(saveBtn, "Disimpan");
        setTimeout(() => { swapButtonLabel(saveBtn, prevText); }, 1600);
      } else {
        triggerShake(saveBtn);
        showToast(data.detail || "Gagal menyimpan sampel dataset.", "error");
        swapButtonLabel(saveBtn, prevText);
      }
    } catch (err) {
      triggerShake(saveBtn);
      showToast("Ralat sambungan semasa menyimpan dataset.", "error");
      swapButtonLabel(saveBtn, prevText);
    } finally {
      saveBtn.disabled = false;
    }
  });
})();

// Live Streaming Dictation (WebSocket + 16 kHz Int16 PCM)
(function initLiveDictation() {
  const toggleBtn = document.getElementById("liveToggleBtn");
  const toggleLabel = document.getElementById("liveToggleLabel");
  const statusDot = document.getElementById("liveStatusDot");
  const statusText = document.getElementById("liveStatusText");
  const timerEl = document.getElementById("liveTimer");
  const meterFill = document.getElementById("liveMeterFill");
  const captionBox = document.getElementById("liveCaptionBox");
  if (!toggleBtn || !captionBox) return;

  let ws = null;
  let audioCtx = null;
  let mediaStream = null;
  let processorNode = null;
  let sourceNode = null;
  let timerInterval = null;
  let startTimeMs = 0;
  let isLive = false;
  let finalizedText = "";

  function setStatus(state, label) {
    statusDot.className = "live-dot" + (state === "live" ? " is-live" : state === "loading" ? " is-loading" : "");
    statusText.textContent = label;
  }

  function renderLiveCaptions(finalText, partialText) {
    captionBox.innerHTML = "";
    if (!finalText && !partialText) {
      const span = document.createElement("span");
      span.className = "live-placeholder";
      span.textContent = "Mendengar... bercakap seperti biasa.";
      captionBox.appendChild(span);
      return;
    }
    if (finalText) {
      const fin = document.createElement("span");
      fin.textContent = finalText + (partialText ? " " : "");
      captionBox.appendChild(fin);
    }
    if (partialText) {
      const part = document.createElement("span");
      part.className = "live-partial";
      part.textContent = partialText;
      captionBox.appendChild(part);
    }
    captionBox.scrollTop = captionBox.scrollHeight;
  }

  function downsampleToInt16(float32Buf, inputRate, targetRate = 16000) {
    if (inputRate === targetRate) {
      const out = new Int16Array(float32Buf.length);
      for (let i = 0; i < float32Buf.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Buf[i]));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    }
    const ratio = inputRate / targetRate;
    const newLen = Math.floor(float32Buf.length / ratio);
    const out = new Int16Array(newLen);
    for (let i = 0; i < newLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = float32Buf[idx] || 0;
      const s1 = float32Buf[idx + 1] !== undefined ? float32Buf[idx + 1] : s0;
      const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
      out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }
    return out;
  }

  function cleanupAudio() {
    clearInterval(timerInterval);
    timerInterval = null;
    if (processorNode) {
      try { processorNode.disconnect(); } catch {}
      processorNode = null;
    }
    if (sourceNode) {
      try { sourceNode.disconnect(); } catch {}
      sourceNode = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch {}
      audioCtx = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    if (meterFill) meterFill.style.width = "0%";
  }

  function resetButtonToIdle() {
    isLive = false;
    toggleBtn.disabled = false;
    toggleBtn.classList.remove("btn-record-stop");
    toggleLabel.textContent = "Mula Live Dictation";
    setStatus("idle", "Sedia");
  }

  async function startLive() {
    if (isLive) return;
    isLive = true;
    finalizedText = "";
    toggleBtn.disabled = true;
    toggleLabel.textContent = "Menyambung...";
    setStatus("loading", "Memuatkan model...");

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      showToast("Gagal mengakses mikrofon. Sila benarkan akses mikrofon pada pelayar web anda.", "error");
      resetButtonToIdle();
      return;
    }

    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const qs = new URLSearchParams({
      model_id: modelSelect ? modelSelect.value : "",
      language: languageSelect ? languageSelect.value : "ms",
      initial_prompt: initialPromptInput ? initialPromptInput.value.trim() : "",
    });
    ws = new WebSocket(`${proto}://${window.location.host}/ws/live?${qs.toString()}`);
    ws.binaryType = "arraybuffer";

    ws.onmessage = (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }

      if (data.type === "ready") {
        setStatus("live", "Mendengar...");
        toggleBtn.disabled = false;
        toggleBtn.classList.add("btn-record-stop");
        toggleLabel.textContent = "Henti Live Dictation";
        renderLiveCaptions("", "");

        startTimeMs = Date.now();
        timerEl.textContent = "00:00";
        timerInterval = setInterval(() => {
          const sec = Math.floor((Date.now() - startTimeMs) / 1000);
          const m = String(Math.floor(sec / 60)).padStart(2, "0");
          const s = String(sec % 60).padStart(2, "0");
          timerEl.textContent = `${m}:${s}`;
        }, 500);

        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        sourceNode = audioCtx.createMediaStreamSource(mediaStream);
        processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
        processorNode.onaudioprocess = (ev) => {
          if (!ws || ws.readyState !== WebSocket.OPEN) return;
          const input = ev.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
          const rms = Math.sqrt(sum / input.length);
          const pct = Math.min(100, Math.round(rms * 420));
          if (meterFill) meterFill.style.width = `${pct}%`;

          const pcm16 = downsampleToInt16(input, audioCtx.sampleRate, 16000);
          ws.send(pcm16.buffer);
        };
        sourceNode.connect(processorNode);
        processorNode.connect(audioCtx.destination);
      } else if (data.type === "partial") {
        const full = data.full_text || "";
        renderLiveCaptions(finalizedText, data.text || "");
        currentTranscript = full;
        if (rawTranscriptArea) rawTranscriptArea.value = full;
        updateWordCount(full);
      } else if (data.type === "final") {
        finalizedText = data.full_text || finalizedText;
        renderLiveCaptions(finalizedText, "");
        currentTranscript = finalizedText;
        if (rawTranscriptArea) rawTranscriptArea.value = finalizedText;
        updateWordCount(finalizedText);
        if (Array.isArray(data.segments) && data.segments.length > 0 && typeof renderTranscription === "function") {
          renderTranscription({
            text: finalizedText,
            segments: data.segments,
            duration_seconds: data.segments[data.segments.length - 1].end || 0,
            processing_time: data.processing_time || 0,
          });
        }
      } else if (data.type === "done") {
        const finalAll = data.text || finalizedText;
        renderLiveCaptions(finalAll, "");
        if (finalAll && typeof renderTranscription === "function") {
          renderTranscription({
            text: finalAll,
            segments: data.segments || [],
            analytics: data.analytics || null,
            duration_seconds: data.duration_seconds || 0,
            processing_time: 0,
          });
          if (polishBtn) polishBtn.disabled = false;
          showToast("Live dictation selesai! Disimpan ke Pustaka Mesyuarat & sedia untuk Dataset LoRA.");
        }
        cleanupAudio();
        resetButtonToIdle();
      } else if (data.type === "error") {
        showToast(`Ralat Live: ${data.detail || "Gagal memproses audio"}`);
        cleanupAudio();
        resetButtonToIdle();
      }
    };

    ws.onerror = () => {
      showToast("Sambungan WebSocket Live terputus.");
      cleanupAudio();
      resetButtonToIdle();
    };

    ws.onclose = () => {
      if (isLive) {
        cleanupAudio();
        resetButtonToIdle();
      }
    };
  }

  function stopLive() {
    if (!isLive) return;
    toggleBtn.disabled = true;
    toggleLabel.textContent = "Menyudahkan...";
    setStatus("loading", "Menyudahkan...");
    cleanupAudio();
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "stop" }));
    } else {
      resetButtonToIdle();
    }
  }

  toggleBtn.addEventListener("click", () => {
    if (isLive) {
      stopLive();
    } else {
      startLive();
    }
  });
})();

// Bot-Free Meeting Capture (Mixes System/Tab Audio + Optional Microphone locally)
(function initMeetingCapture() {
  const recBtn = document.getElementById("meetingRecordBtn");
  const recLabel = document.getElementById("meetingRecordLabel");
  const statusDot = document.getElementById("meetingStatusDot");
  const statusText = document.getElementById("meetingStatusText");
  const timerEl = document.getElementById("meetingTimer");
  const includeMic = document.getElementById("meetingIncludeMic");
  const audioContainer = document.getElementById("meetingAudioContainer");
  const audioEl = document.getElementById("meetingAudio");
  const discardBtn = document.getElementById("discardMeetingBtn");
  if (!recBtn) return;

  let isRecording = false;
  let mediaRecorder = null;
  let chunks = [];
  let displayStream = null;
  let micStream = null;
  let audioCtx = null;
  let timerId = null;
  let startMs = 0;

  function stopTracks() {
    clearInterval(timerId);
    timerId = null;
    if (displayStream) {
      displayStream.getTracks().forEach((t) => t.stop());
      displayStream = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch {}
      audioCtx = null;
    }
  }

  function resetUi() {
    isRecording = false;
    recBtn.classList.remove("btn-record-stop");
    recLabel.textContent = "Mula Rakam Mesyuarat";
    statusDot.className = "live-dot";
    statusText.textContent = "Sedia merakam";
  }

  async function startCapture() {
    try {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (err) {
      showToast("Rakaman mesyuarat dibatalkan.");
      return;
    }

    const sysAudioTracks = displayStream.getAudioTracks();
    // Stop screen video track immediately; we only need the call audio
    displayStream.getVideoTracks().forEach((t) => t.stop());

    if (sysAudioTracks.length === 0) {
      stopTracks();
      showToast("Tiada audio panggilan dikesan. Tandakan 'Share audio' semasa memilih tab atau skrin.", "error");
      return;
    }

    if (includeMic && includeMic.checked) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        showToast("Mikrofon tidak tersedia, merakam audio panggilan sahaja.");
      }
    }

    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const dest = audioCtx.createMediaStreamDestination();

    const sysSource = audioCtx.createMediaStreamSource(new MediaStream(sysAudioTracks));
    sysSource.connect(dest);

    if (micStream && micStream.getAudioTracks().length > 0) {
      const micSource = audioCtx.createMediaStreamSource(micStream);
      micSource.connect(dest);
    }

    chunks = [];
    mediaRecorder = new MediaRecorder(dest.stream, { mimeType: "audio/webm" });
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: "audio/webm" });
      window._meetingRecordedBlob = blob;
      audioEl.src = URL.createObjectURL(blob);
      audioContainer.classList.remove("hidden");
      stopTracks();
      resetUi();
      showToast("Rakaman mesyuarat selesai! Tekan 'Mula Transkripsi Audio'.");
    };

    // Stop cleanly if user clicks Chrome's native "Stop sharing" button
    sysAudioTracks[0].addEventListener("ended", () => {
      if (isRecording && mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
      }
    });

    mediaRecorder.start(1000);
    isRecording = true;
    audioContainer.classList.add("hidden");
    recBtn.classList.add("btn-record-stop");
    recLabel.textContent = "Henti Rakam Mesyuarat";
    statusDot.className = "live-dot is-live";
    statusText.textContent = micStream ? "Merakam panggilan & mikrofon" : "Merakam audio panggilan";

    startMs = Date.now();
    timerEl.textContent = "00:00";
    timerId = setInterval(() => {
      const sec = Math.floor((Date.now() - startMs) / 1000);
      timerEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    }, 500);
  }

  recBtn.addEventListener("click", () => {
    if (isRecording && mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    } else {
      startCapture();
    }
  });

  if (discardBtn) {
    discardBtn.addEventListener("click", () => {
      window._meetingRecordedBlob = null;
      audioEl.src = "";
      audioContainer.classList.add("hidden");
      timerEl.textContent = "00:00";
    });
  }
})();

// Local Meeting Library & Full-Text Search Drawer
(function initMeetingHistory() {
  const openBtn = document.getElementById("openHistoryBtn");
  const closeBtn = document.getElementById("closeHistoryBtn");
  const modal = document.getElementById("historyModal");
  const searchInput = document.getElementById("historySearchInput");
  const listEl = document.getElementById("historyList");
  if (!openBtn || !modal || !listEl) return;

  let searchTimer = null;

  function fmtDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("ms-MY", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  async function fetchMeetings(query = "") {
    listEl.innerHTML = `<div class="empty-placeholder" style="min-height: 120px;">Memuatkan pustaka...</div>`;
    try {
      const res = await fetch(`/api/meetings?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      const meetings = data.meetings || [];
      if (meetings.length === 0) {
        listEl.innerHTML = `
          <div class="empty-placeholder">
            <p class="empty-title">Tiada rekod mesyuarat lagi</p>
            <p class="empty-desc">Setiap transkripsi audio dan minit yang dijana akan disimpan secara automatik di sini.</p>
          </div>
        `;
        return;
      }

      listEl.innerHTML = meetings
        .map((m) => `
          <div class="history-card">
            <div class="history-card-title">${escapeHtml(m.title)}</div>
            <div class="history-card-meta">${fmtDate(m.created_at)} | ${m.duration_s}s | ${m.word_count} patah perkataan | ${Math.max(1, m.speaker_count)} penutur</div>
            <div class="history-card-snippet">${escapeHtml(m.snippet)}</div>
            <div class="history-card-actions">
              <button type="button" class="btn btn-primary" data-open-id="${escapeHtml(m.id)}">Buka</button>
              <button type="button" class="btn btn-ghost" data-del-id="${escapeHtml(m.id)}">Padam</button>
            </div>
          </div>
        `)
        .join("");

      listEl.querySelectorAll("[data-open-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-open-id");
          const r = await fetch(`/api/meetings/${encodeURIComponent(id)}`);
          if (!r.ok) return;
          const m = await r.json();
          currentMeetingId = m.id;
          renderTranscription(
            {
              meeting_id: m.id,
              text: m.transcript,
              segments: m.segments || [],
              analytics: m.analytics || null,
              duration_seconds: m.duration_s || 0,
              processing_time: 0,
            },
            { skipAutoSave: true, keepMeetingId: true }
          );
          if (m.document_md) {
            currentGeneratedDoc = m.document_md;
            currentDocTitle = m.title || "Dokumen Mesyuarat";
            docPreviewContainer.innerHTML = marked.parse(m.document_md);
            docMetaBadge.textContent = `${m.template_id || "Dokumen"} • Disimpan`;
            docMetaBadge.classList.remove("hidden");
            exportDocxBtn.disabled = false;
            exportPdfBtn.disabled = false;
            exportMdBtn.disabled = false;
            copyDocBtn.disabled = false;
          }
          modal.classList.add("hidden");
          showToast(`Mesyuarat dibuka: ${m.title}`);
        });
      });

      listEl.querySelectorAll("[data-del-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-del-id");
          const r = await fetch(`/api/meetings/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (r.ok) {
            fetchMeetings(searchInput ? searchInput.value.trim() : "");
            showToast("Rekod mesyuarat dipadam.");
          }
        });
      });
    } catch {
      listEl.innerHTML = `
        <div class="empty-placeholder">
          <p class="empty-title">Gagal memuatkan sejarah mesyuarat</p>
          <button type="button" id="retryHistoryBtn" class="btn btn-secondary">Cuba Lagi</button>
        </div>
      `;
      const retryBtn = document.getElementById("retryHistoryBtn");
      if (retryBtn) {
        retryBtn.addEventListener("click", () => fetchMeetings(searchInput ? searchInput.value.trim() : ""));
      }
    }
  }

  openBtn.addEventListener("click", () => {
    modal.classList.remove("hidden");
    fetchMeetings(searchInput ? searchInput.value.trim() : "");
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => modal.classList.add("hidden"));
  }

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => fetchMeetings(searchInput.value.trim()), 200);
    });
  }
})();
