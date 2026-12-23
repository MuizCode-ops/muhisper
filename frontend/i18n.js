(function () {
  const STORAGE_KEY = "muhisper_ui_lang";

  const DICTS = {
    ms: {
      page_title_main: "Muhisper | Studio Transkripsi Melayu",
      page_title_review: "Semak Audio | Muhisper",
      nav_transcribe: "Transkripsi",
      nav_history: "Sejarah",
      nav_review: "Semak Audio",
      hero_main_html: "Suara anda,<br>jadi nota tersusun.",
      hero_main_sub: "Transkripsi Bahasa Melayu, English, dan Manglish sepenuhnya pada komputer anda tanpa menghantar audio ke awan.",
      hero_review_html: "Semak audio,<br>latih model anda.",
      skip_to_content: "Langkau ke kandungan",
      tagline_statement: "Setiap mesyuarat dan perbualan tempatan anda kekal peribadi pada komputer sendiri, tanpa bot awan dan tanpa langganan bulanan.",
      footer_privacy: "100% pemprosesan audio setempat. Tiada audio dihantar ke pelayan luar.",
      model_auto: "Auto (Pintar)",
      model_lora: "Muhisper LoRA (Model Tersuai)",
      model_large: "Malaysian Whisper Large-v3 Turbo",
      model_small: "Malaysian Whisper Small v3 (Pantas)",
      model_koda: "KodaVoice Singlish / Manglish",
      model_singlish: "Whisper Large-v3 Turbo Singlish",
      model_base: "Malaysian Whisper Base (Ringan)",
      lang_auto: "Auto",
      options_toggle: "Glosari & Opsyen",
      glossary_label: "Glosari",
      glossary_placeholder: "Nama khas, akronim, istilah (cth: PBAPP, Muiz, KKM, la, kan)...",
      btn_save: "Simpan",
      btn_saving: "Menyimpan...",
      btn_saved: "Disimpan",
      btn_failed: "Gagal",
      opt_timestamps: "Papar cap masa",
      tab_mic: "Mikrofon",
      tab_meeting: "Mesyuarat",
      tab_live: "Live",
      tab_upload: "Fail",
      tab_sample: "Demo",
      mic_prompt: "Tekan mikrofon untuk mula merakam",
      mic_recording: "Sedang merakam... Tekan sekali lagi untuk berhenti",
      mic_ready: "Rakaman siap! Sedia untuk ditranskripsi.",
      btn_discard_rec: "Buang rakaman",
      meeting_idle: "Sedia merakam",
      meeting_desc_html: "Rakam Zoom, Teams atau Google Meet tanpa bot. Pilih tab panggilan dan tandakan <strong>Share audio</strong>.",
      meeting_include_mic: "Sertakan mikrofon saya",
      meeting_start: "Mula Rakam Mesyuarat",
      meeting_stop: "Henti Rakam Mesyuarat",
      live_idle: "Sedia",
      live_loading: "Memuatkan model...",
      live_listening: "Mendengar...",
      live_finalizing: "Menyudahkan...",
      live_placeholder: "Teks akan muncul secara langsung setiap jeda percakapan.",
      live_hint_html: "Gunakan <strong>Small v3</strong> atau <strong>Base</strong> untuk respons pantas pada CPU.",
      live_start: "Mula Live Dictation",
      live_stop: "Henti Live Dictation",
      upload_title: "Klik atau seret fail audio",
      upload_sub: "MP3, WAV, M4A, OGG, WebM, FLAC",
      sample_desc: "Rakaman ucapan persidangan rasmi Bahasa Melayu (30 saat) untuk ujian pantas.",
      progress_default: "Memproses audio...",
      btn_transcribe: "Mula Transkripsi",
      out_tab_transcript: "Transkripsi",
      out_tab_document: "Dokumen",
      out_tab_analytics: "Analitik",
      btn_polish: "Baiki",
      btn_polishing: "Membaiki...",
      view_segments: "Segmen",
      view_edit: "Sunting",
      segments_hint: "Klik masa untuk main semula, klik penutur untuk tukar nama",
      empty_transcript_title: "Belum ada transkripsi",
      empty_transcript_desc: "Rakam suara atau muat naik audio di atas untuk bermula.",
      raw_placeholder: "Sunting transkripsi secara manual di sini...",
      dataset_label: "Dataset LoRA",
      btn_save_clip: "Simpan Klip",
      btn_export_zip: "Eksport .zip",
      tpl_talking_points: "Talking Points",
      tpl_meeting_minutes: "Minit Mesyuarat",
      tpl_briefing_note: "Nota Taklimat",
      tpl_study_notes: "Nota Kajian",
      tpl_custom: "Tersuai",
      btn_generate: "Jana",
      custom_prompt_label: "Arahan tersuai",
      custom_prompt_placeholder: "Cth: Sediakan draf emel rasmi kepada pengarah...",
      provider_local: "Enjin Tempatan",
      empty_doc_title: "Dokumen belum dijana",
      empty_doc_desc: "Pilih format di atas dan tekan Jana selepas audio ditranskripsi.",
      empty_analytics_title: "Tiada data analitik lagi",
      empty_analytics_desc: "Analitik penutur, kadar tutur (WPM), dan senarai tindakan akan muncul selepas audio diproses.",
      metric_speakers: "Penutur",
      metric_wpm: "Kadar Tutur",
      metric_words: "Perkataan",
      metric_density: "Ketumpatan",
      metric_actions: "Tindakan",
      analytics_talk_share: "Agihan masa bercakap",
      analytics_actions_heading: "Tindakan dikesan",
      settings_title: "Tetapan",
      settings_provider_label: "Penyedia AI dokumen",
      settings_provider_offline: "Enjin Rumusan Tempatan (Luar Talian, Tanpa API Key)",
      settings_provider_gemini: "Google Gemini API",
      settings_provider_ollama: "Ollama / Local LLM (100% Tempatan)",
      settings_provider_openai: "OpenAI (GPT-4o / GPT-4o-mini)",
      settings_gemini_key: "Google Gemini API Key",
      settings_local_storage_hint: "Disimpan dalam pelayar anda sahaja (localStorage).",
      settings_gemini_model: "Model Gemini",
      settings_base_url: "Base URL Endpoint",
      settings_model_name: "Nama Model",
      settings_api_key_opt: "API Key (Pilihan untuk Ollama)",
      settings_server_device: "Peranti pelayan:",
      settings_save: "Simpan Tetapan",
      history_title: "Sejarah Mesyuarat",
      history_sub: "Disimpan setempat dalam SQLite",
      history_search_placeholder: "Cari tajuk, transkripsi, atau minit...",
      history_empty_title: "Tiada rekod mesyuarat lagi",
      history_empty_desc: "Setiap transkripsi audio dan minit yang dijana akan disimpan secara automatik di sini.",
      history_error_title: "Gagal memuatkan sejarah mesyuarat",
      history_btn_open: "Buka",
      history_btn_delete: "Padam",
      btn_retry: "Cuba Lagi",
      word_unit: "perkataan",
      speaker_unit: "penutur",
      action_unit: "tindakan",
      review_stat_approved: "sah",
      review_stat_pending: "tunggu",
      review_fetch_more: "Muat Turun +20 Klip",
      review_fetching: "Memuat turun...",
      review_loading_title: "Memuatkan barisan audio...",
      review_loading_desc: "Mengambil senarai klip Melayu dan Manglish dari pelayan tempatan.",
      review_error_title: "Gagal memuatkan barisan",
      review_error_desc: "Pastikan pelayan Muhisper sedang berjalan pada port 8000.",
      review_autoplay: "Auto-main",
      review_play: "Main",
      review_pause: "Jeda",
      review_replay: "Ulang",
      review_editor_label: "Transkripsi (sunting jika perlu)",
      review_edited: "Disunting",
      review_reset_draft: "Set semula draf",
      review_transcript_placeholder: "Dengar audio dan sahkan transkripsi di sini...",
      review_approve: "Sahkan & Seterusnya",
      review_skip: "Langkau",
      review_undo: "Buat Asal",
      review_shortcut_play: "Main / Jeda",
      review_shortcut_approve: "Sah",
      review_shortcut_skip: "Langkau",
      review_shortcut_undo: "Buat Asal",
      review_empty_title: "Semua klip telah disemak",
      review_empty_desc: "Muat turun dataset .zip untuk Google Colab atau tarik 20 klip baharu.",
      review_queue_title: "Barisan",
      review_filter_pending: "Tunggu",
      review_filter_approved: "Sah",
      review_filter_skipped: "Langkau",
      review_filter_all: "Semua",
      review_queue_empty: "Tiada klip dalam tapisan ini.",
      status_pending: "menunggu",
      status_approved: "disahkan",
      status_skipped: "dilangkau",
    },
    en: {
      page_title_main: "Muhisper | Malaysian Speech-to-Text Studio",
      page_title_review: "Review Audio | Muhisper",
      nav_transcribe: "Transcribe",
      nav_history: "History",
      nav_review: "Review Audio",
      hero_main_html: "Your voice,<br>turned into clear notes.",
      hero_main_sub: "Local Malaysian Malay, English, and Manglish transcription directly on your computer without uploading audio to the cloud.",
      hero_review_html: "Review audio,<br>train your model.",
      skip_to_content: "Skip to content",
      tagline_statement: "Every local meeting and conversation stays private on your own machine, with no cloud bots and no monthly subscriptions.",
      footer_privacy: "100% local audio processing. No audio leaves your computer.",
      model_auto: "Auto (Smart)",
      model_lora: "Muhisper LoRA (Custom Model)",
      model_large: "Malaysian Whisper Large-v3 Turbo",
      model_small: "Malaysian Whisper Small v3 (Fast)",
      model_koda: "KodaVoice Singlish / Manglish",
      model_singlish: "Whisper Large-v3 Turbo Singlish",
      model_base: "Malaysian Whisper Base (Light)",
      lang_auto: "Auto",
      options_toggle: "Glossary & Options",
      glossary_label: "Glossary",
      glossary_placeholder: "Names, acronyms, local terms (e.g. PBAPP, Muiz, KKM, la, kan)...",
      btn_save: "Save",
      btn_saving: "Saving...",
      btn_saved: "Saved",
      btn_failed: "Failed",
      opt_timestamps: "Show timestamps",
      tab_mic: "Mic",
      tab_meeting: "Meeting",
      tab_live: "Live",
      tab_upload: "File",
      tab_sample: "Demo",
      mic_prompt: "Click the microphone to start recording",
      mic_recording: "Recording... Click again to stop",
      mic_ready: "Recording ready! Ready to transcribe.",
      btn_discard_rec: "Discard recording",
      meeting_idle: "Ready to record",
      meeting_desc_html: "Record Zoom, Teams, or Google Meet without a bot. Select the call tab and check <strong>Share audio</strong>.",
      meeting_include_mic: "Include my microphone",
      meeting_start: "Start Meeting Capture",
      meeting_stop: "Stop Meeting Capture",
      live_idle: "Ready",
      live_loading: "Loading model...",
      live_listening: "Listening...",
      live_finalizing: "Finalizing...",
      live_placeholder: "Text will appear live at each natural pause.",
      live_hint_html: "Use <strong>Small v3</strong> or <strong>Base</strong> for fastest CPU response.",
      live_start: "Start Live Dictation",
      live_stop: "Stop Live Dictation",
      upload_title: "Click or drop an audio file",
      upload_sub: "MP3, WAV, M4A, OGG, WebM, FLAC",
      sample_desc: "Official 30-second Malaysian conference speech sample for a quick test.",
      progress_default: "Processing audio...",
      btn_transcribe: "Start Transcription",
      out_tab_transcript: "Transcript",
      out_tab_document: "Document",
      out_tab_analytics: "Analytics",
      btn_polish: "Polish",
      btn_polishing: "Polishing...",
      view_segments: "Segments",
      view_edit: "Edit",
      segments_hint: "Click a timestamp to replay, click a speaker to rename",
      empty_transcript_title: "No transcript yet",
      empty_transcript_desc: "Record your voice or upload an audio file above to begin.",
      raw_placeholder: "Edit the transcript manually here...",
      dataset_label: "LoRA Dataset",
      btn_save_clip: "Save Clip",
      btn_export_zip: "Export .zip",
      tpl_talking_points: "Talking Points",
      tpl_meeting_minutes: "Meeting Minutes",
      tpl_briefing_note: "Briefing Note",
      tpl_study_notes: "Study Notes",
      tpl_custom: "Custom",
      btn_generate: "Generate",
      custom_prompt_label: "Custom prompt",
      custom_prompt_placeholder: "e.g. Draft a formal email to the director...",
      provider_local: "Local Engine",
      empty_doc_title: "No document generated yet",
      empty_doc_desc: "Pick a format above and click Generate after transcribing audio.",
      empty_analytics_title: "No analytics yet",
      empty_analytics_desc: "Speaker share, speaking pace (WPM), and action items will appear after transcription.",
      metric_speakers: "Speakers",
      metric_wpm: "Pace",
      metric_words: "Words",
      metric_density: "Density",
      metric_actions: "Actions",
      analytics_talk_share: "Speaking time breakdown",
      analytics_actions_heading: "Detected action items",
      settings_title: "Settings",
      settings_provider_label: "Document AI provider",
      settings_provider_offline: "Local Summary Engine (Offline, No API Key)",
      settings_provider_gemini: "Google Gemini API",
      settings_provider_ollama: "Ollama / Local LLM (100% Local)",
      settings_provider_openai: "OpenAI (GPT-4o / GPT-4o-mini)",
      settings_gemini_key: "Google Gemini API Key",
      settings_local_storage_hint: "Stored locally in your browser only (localStorage).",
      settings_gemini_model: "Gemini Model",
      settings_base_url: "Base URL Endpoint",
      settings_model_name: "Model Name",
      settings_api_key_opt: "API Key (Optional for Ollama)",
      settings_server_device: "Server device:",
      settings_save: "Save Settings",
      history_title: "Meeting History",
      history_sub: "Stored locally in SQLite",
      history_search_placeholder: "Search titles, transcripts, or minutes...",
      history_empty_title: "No meetings saved yet",
      history_empty_desc: "Every transcript and generated document is saved automatically here.",
      history_error_title: "Failed to load meeting history",
      history_btn_open: "Open",
      history_btn_delete: "Delete",
      btn_retry: "Retry",
      word_unit: "words",
      speaker_unit: "speakers",
      action_unit: "actions",
      review_stat_approved: "approved",
      review_stat_pending: "pending",
      review_fetch_more: "Fetch +20 Clips",
      review_fetching: "Downloading...",
      review_loading_title: "Loading audio queue...",
      review_loading_desc: "Fetching Malay and Manglish clips from the local server.",
      review_error_title: "Failed to load queue",
      review_error_desc: "Make sure the Muhisper server is running on port 8000.",
      review_autoplay: "Auto-play",
      review_play: "Play",
      review_pause: "Pause",
      review_replay: "Replay",
      review_editor_label: "Transcript (edit if needed)",
      review_edited: "Edited",
      review_reset_draft: "Reset draft",
      review_transcript_placeholder: "Listen to the audio and verify the transcript here...",
      review_approve: "Approve & Next",
      review_skip: "Skip",
      review_undo: "Undo",
      review_shortcut_play: "Play / Pause",
      review_shortcut_approve: "Approve",
      review_shortcut_skip: "Skip",
      review_shortcut_undo: "Undo",
      review_empty_title: "All clips reviewed",
      review_empty_desc: "Export your .zip dataset for Google Colab or fetch 20 more clips.",
      review_queue_title: "Queue",
      review_filter_pending: "Pending",
      review_filter_approved: "Approved",
      review_filter_skipped: "Skipped",
      review_filter_all: "All",
      review_queue_empty: "No clips in this filter.",
      status_pending: "pending",
      status_approved: "approved",
      status_skipped: "skipped",
    },
  };

  function getLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "ms") return saved;
    } catch (e) {}
    return "ms";
  }

  function t(key, fallback) {
    const lang = getLang();
    const dict = DICTS[lang] || DICTS.ms;
    if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
    if (Object.prototype.hasOwnProperty.call(DICTS.ms, key)) return DICTS.ms[key];
    return fallback !== undefined ? fallback : key;
  }

  function applyTranslations(lang) {
    const active = lang === "en" ? "en" : "ms";
    const dict = DICTS[active];
    document.documentElement.setAttribute("lang", active);

    const pageKind = document.body ? document.body.getAttribute("data-page") : "main";
    document.title = pageKind === "review" ? dict.page_title_review : dict.page_title_main;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (dict[k] !== undefined) el.textContent = dict[k];
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      const k = el.getAttribute("data-i18n-html");
      if (dict[k] !== undefined) el.innerHTML = dict[k];
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const k = el.getAttribute("data-i18n-placeholder");
      if (dict[k] !== undefined) el.setAttribute("placeholder", dict[k]);
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const k = el.getAttribute("data-i18n-title");
      if (dict[k] !== undefined) el.setAttribute("title", dict[k]);
    });

    const toggleBtn = document.getElementById("uiLangToggleBtn");
    if (toggleBtn) {
      toggleBtn.textContent = active === "ms" ? "EN" : "BM";
      toggleBtn.setAttribute(
        "aria-label",
        active === "ms" ? "Switch UI language to English" : "Tukar bahasa antara muka ke Bahasa Melayu"
      );
      toggleBtn.setAttribute(
        "title",
        active === "ms" ? "Switch to English" : "Tukar ke Bahasa Melayu"
      );
    }

    window.dispatchEvent(new CustomEvent("muhisper:langchange", { detail: { lang: active } }));
  }

  function setLang(lang) {
    const next = lang === "en" ? "en" : "ms";
    try { localStorage.setItem(STORAGE_KEY, next); } catch (e) {}
    applyTranslations(next);
  }

  function toggle() {
    setLang(getLang() === "ms" ? "en" : "ms");
  }

  window.MuhisperI18n = { getLang, setLang, toggle, t, applyTranslations, DICTS };

  function init() {
    const btn = document.getElementById("uiLangToggleBtn");
    if (btn) btn.addEventListener("click", toggle);
    applyTranslations(getLang());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
