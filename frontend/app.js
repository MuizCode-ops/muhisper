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

// Initialize icons and load settings
document.addEventListener("DOMContentLoaded", () => {
  if (window.lucide) {
    lucide.createIcons();
  }
  loadSettings();
  checkBackendStatus();
  initTabs();
  initMic();
  initUpload();
  initTemplates();
  initTranscribe();
  initDocumentGeneration();
  initExport();
});

// Toast Helper
function showToast(msg) {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toastMsg");
  toastMsg.textContent = msg;
  toast.classList.remove("hidden");
  setTimeout(() => {
    toast.classList.add("hidden");
  }, 3500);
}

// Fetch Backend Status
async function checkBackendStatus() {
  try {
    const res = await fetch("/api/status");
    if (res.ok) {
      const data = await res.json();
      const devText = document.getElementById("deviceText");
      if (devText) {
        devText.textContent = data.device.toUpperCase();
      }
    }
  } catch (err) {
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
    providerBadgeText.textContent = "Built-in Offline";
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
  const tabLive = document.getElementById("tabLive");
  const panelLive = document.getElementById("panelLive");

  function activateTab(type) {
    currentAudioSource = type;
    [tabMic, tabLive, tabUpload, tabSample].filter(Boolean).forEach(b => b.classList.remove("active"));
    [panelMic, panelLive, panelUpload, panelSample].filter(Boolean).forEach(p => p.classList.add("hidden"));

    if (transcribeBtn) {
      transcribeBtn.classList.toggle("hidden", type === "live");
    }

    if (type === "mic") {
      tabMic.classList.add("active");
      panelMic.classList.remove("hidden");
    } else if (type === "live" && tabLive && panelLive) {
      tabLive.classList.add("active");
      panelLive.classList.remove("hidden");
    } else if (type === "upload") {
      tabUpload.classList.add("active");
      panelUpload.classList.remove("hidden");
    } else if (type === "sample") {
      tabSample.classList.add("active");
      panelSample.classList.remove("hidden");
    }
  }

  tabMic.addEventListener("click", () => activateTab("mic"));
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
        alert("Gagal mengakses mikrofon. Sila benarkan kebenaran mikrofon pada pelayar web anda.");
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
    recordBtn.classList.add("border-red-500", "text-red-500", "bg-red-500/10");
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
    recordBtn.classList.remove("border-red-500", "text-red-500", "bg-red-500/10");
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

      ctx.fillStyle = "rgba(2, 6, 23, 0.6)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 1.8;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height;
        ctx.fillStyle = `rgb(${79 + dataArray[i]}, 70, 229)`;
        ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
        x += barWidth + 2;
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

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("border-indigo-500");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("border-indigo-500");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("border-indigo-500");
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
    const selectedModel = modelSelect ? modelSelect.value : "mesolitica/malaysian-whisper-small";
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
        alert("Sila rakam suara terlebih dahulu menggunakan mikrofon.");
        return;
      }
      formData = new FormData();
      formData.append("file", recordedBlob, "mic_recording.webm");
      formData.append("language", lang);
      formData.append("timestamps", timestamps);
      formData.append("model_id", selectedModel);
      formData.append("initial_prompt", promptHint);
    } else if (currentAudioSource === "upload") {
      if (!uploadedFile) {
        alert("Sila pilih atau seret fail audio ke ruang muat naik terlebih dahulu.");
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
      alert(`Ralat Transkripsi: ${err.message}`);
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
    viewSegmentsBtn.classList.replace("text-slate-400", "text-slate-200");
    viewSegmentsBtn.classList.add("bg-slate-800");
    viewRawBtn.classList.remove("bg-slate-800", "text-slate-200");
    viewRawBtn.classList.add("text-slate-400");

    segmentsContainer.classList.remove("hidden");
    rawTranscriptArea.classList.add("hidden");
  });

  viewRawBtn.addEventListener("click", () => {
    viewRawBtn.classList.replace("text-slate-400", "text-slate-200");
    viewRawBtn.classList.add("bg-slate-800");
    viewSegmentsBtn.classList.remove("bg-slate-800", "text-slate-200");
    viewSegmentsBtn.classList.add("text-slate-400");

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
    showToast("Transkripsi telah disalin ke papan keratan!");
  });

  if (polishBtn) {
    polishBtn.addEventListener("click", async () => {
      const textToPolish = rawTranscriptArea.value.trim() || currentTranscript.trim();
      if (!textToPolish) return;

      polishBtn.disabled = true;
      const originalText = polishBtn.innerHTML;
      polishBtn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Membaiki...`;
      if (window.lucide) lucide.createIcons();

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
        alert(`Ralat Baiki Teks: ${err.message}`);
      } finally {
        polishBtn.disabled = false;
        polishBtn.innerHTML = originalText;
        if (window.lucide) lucide.createIcons();
      }
    });
  }
}

function renderTranscription(data) {
  currentTranscript = data.text || "";
  currentSegments = data.segments || [];

  updateWordCount(currentTranscript);
  rawTranscriptArea.value = currentTranscript;
  if (polishBtn) polishBtn.disabled = !currentTranscript.trim();

  procStats.textContent = `Masa: ${data.processing_time}s | Durasi Audio: ${data.duration_seconds}s`;

  if (!currentSegments || currentSegments.length === 0) {
    segmentsContainer.innerHTML = `
      <div class="p-3 bg-slate-950 rounded-xl border border-slate-800 text-slate-300">
        ${currentTranscript || "Tiada teks dikesan."}
      </div>
    `;
    return;
  }

  segmentsContainer.innerHTML = currentSegments.map(seg => `
    <div class="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition flex items-start gap-2.5">
      <span class="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex-shrink-0 mt-0.5">
        ${formatTime(seg.start)} - ${formatTime(seg.end)}
      </span>
      <p class="text-slate-200 leading-relaxed">${seg.text}</p>
    </div>
  `).join("");
}

function formatTime(seconds) {
  if (seconds == null) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateWordCount(text) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  wordCountBadge.textContent = `${words} patah perkataan`;
}

// AI Document Generation
function initDocumentGeneration() {
  generateDocBtn.addEventListener("click", async () => {
    const transcriptToUse = rawTranscriptArea.value.trim() || currentTranscript.trim();
    if (!transcriptToUse) {
      alert("Sila transkripsi audio terlebih dahulu atau masukkan teks transkripsi.");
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
    docPreviewContainer.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-slate-400 text-center py-20 gap-3">
        <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-400"></i>
        <p class="font-medium">Menjana dokumen & talking points...</p>
        <p class="text-[11px] text-slate-500">Menganalisis intisari teks menggunakan ${providerBadgeText.textContent}...</p>
      </div>
    `;
    if (window.lucide) lucide.createIcons();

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

      // Render Markdown
      docPreviewContainer.innerHTML = marked.parse(data.content);
      docMetaBadge.textContent = `${data.template} • ${data.provider}`;
      docMetaBadge.classList.remove("hidden");

      // Enable export buttons
      exportDocxBtn.disabled = false;
      exportPdfBtn.disabled = false;
      exportMdBtn.disabled = false;
      copyDocBtn.disabled = false;

      showToast("Dokumen berjaya dijana!");
    } catch (err) {
      alert(`Ralat Penjanaan Dokumen: ${err.message}`);
      docPreviewContainer.innerHTML = `
        <div class="p-4 rounded-xl bg-red-950/40 border border-red-800 text-red-200">
          <p class="font-semibold">Ralat Menjana Dokumen:</p>
          <p class="text-xs mt-1">${err.message}</p>
        </div>
      `;
    } finally {
      generateDocBtn.disabled = false;
    }
  });

  copyDocBtn.addEventListener("click", () => {
    if (!currentGeneratedDoc) return;
    navigator.clipboard.writeText(currentGeneratedDoc);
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
      alert(`Ralat Muat Turun: ${err.message}`);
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
      }
    })
    .catch(() => {});

  saveGlossaryBtn.addEventListener("click", async () => {
    const raw = initialPromptInput.value.trim();
    const prevText = saveGlossaryBtn.textContent;
    saveGlossaryBtn.disabled = true;
    saveGlossaryBtn.textContent = "Menyimpan...";
    try {
      const resp = await fetch("/api/glossary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ terms: raw }),
      });
      if (resp.ok) {
        const data = await resp.json();
        initialPromptInput.value = (data.terms || []).join(", ");
        saveGlossaryBtn.textContent = "Disimpan";
        setTimeout(() => { saveGlossaryBtn.textContent = prevText; }, 1600);
      } else {
        saveGlossaryBtn.textContent = "Gagal";
        setTimeout(() => { saveGlossaryBtn.textContent = prevText; }, 1600);
      }
    } catch {
      saveGlossaryBtn.textContent = "Gagal";
      setTimeout(() => { saveGlossaryBtn.textContent = prevText; }, 1600);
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
    statsBadge.textContent = `${stats.clip_count} klip (${stats.total_minutes} min)`;
  }

  fetch("/api/dataset/stats")
    .then((r) => (r.ok ? r.json() : null))
    .then(renderStats)
    .catch(() => {});

  saveBtn.addEventListener("click", async () => {
    const edited = rawTranscriptArea ? rawTranscriptArea.value.trim() : "";
    const text = edited || (currentTranscript || "").trim();
    if (!text) {
      alert("Tiada transkripsi untuk disimpan. Sila transkripsi audio dahulu.");
      return;
    }

    const prevText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = "Menyimpan...";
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
        saveBtn.textContent = "Disimpan!";
        setTimeout(() => { saveBtn.textContent = prevText; }, 1600);
      } else {
        alert(data.detail || "Gagal menyimpan sampel dataset.");
        saveBtn.textContent = prevText;
      }
    } catch (err) {
      alert("Ralat sambungan semasa menyimpan dataset.");
      saveBtn.textContent = prevText;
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
    setStatus("idle", "IDLE");
  }

  async function startLive() {
    if (isLive) return;
    isLive = true;
    finalizedText = "";
    toggleBtn.disabled = true;
    toggleLabel.textContent = "Menyambung...";
    setStatus("loading", "LOADING MODEL");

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
      alert("Gagal mengakses mikrofon. Sila benarkan kebenaran mikrofon pada pelayar web anda.");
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
        setStatus("live", "LISTENING");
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
            duration_seconds: data.duration_seconds || 0,
            processing_time: 0,
          });
          if (polishBtn) polishBtn.disabled = false;
          showToast("Live dictation selesai! Audio sedia untuk disimpan ke Dataset LoRA.");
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
    setStatus("loading", "FINALIZING");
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
