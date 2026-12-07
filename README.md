# 🎙️ Malaysian Whisper Speech-to-Text & Document AI

A high-performance Speech-to-Text (STT) and AI Document/Talking Points Generator fine-tuned specifically for Malaysian speech (Bahasa Melayu, Manglish, Malaysian English, and local accents) powered by **[mesolitica/malaysian-whisper-base](https://huggingface.co/mesolitica/malaysian-whisper-base)**.

---

## 🌟 Ciri-Ciri Utama (Key Features)

### 1. 🗣️ Pengecaman Pertuturan Tempatan (Malaysian STT)
- Dikuasakan oleh model `mesolitica/malaysian-whisper-base` dari Mesolitica.
- Menyokong Bahasa Melayu piawai, dialek tempatan, dan bahasa rojak / Manglish.
- Menjana transkripsi lengkap beserta **Cap Masa (Timestamps)** dan teks boleh sunting (*editable text editor*).
- Menyokong fail audio panjang melalui pembahagian pintar (*audio chunking*).

### 2. 🎙️ Pelbagai Mod Input Audio
- **Mikrofon Langsung (Live Recording)**: Rakam terus dari pelayar web anda dengan visualizer audio masa-nyata.
- **Muat Naik Fail (File Upload)**: Menyokong format MP3, WAV, M4A, OGG, AAC, WebM, FLAC, dan MP4.
- **Sampel Ujian Terbina (Demo)**: Uji sistem serta-merta dengan satu klik menggunakan audio persidangan rasmi Malaysia.

### 3. 🤖 Penjana Dokumen & Talking Points Pintar
Tukarkan audio yang ditranskripsi kepada format dokumen profesional:
- 📌 **Key Talking Points & Executive Summary**: Intisari utama, analisis angka & unjuran, fakta penting.
- 📋 **Minit Mesyuarat (Formal Meeting Minutes)**: Perutusan, ketetapan mesyuarat, dan Jadual Tindakan (*Action Items Matrix with PIC & Deadlines*).
- 📑 **Kertas / Nota Taklimat (Briefing Note)**: Latar belakang, status terkini, implikasi dasar, dan syor eksekutif.
- 🎓 **Nota Temu Bual & Kajian (Study Notes)**: Pecahan topik, istilah penting, dan soalan susulan.
- ✍️ **Arahan Tersuai (Custom Prompt)**: Hasilkan draf emel, kenyataan media, atau terjemahan mengikut kehendak anda.

### 4. 🧠 Fleksibiliti Enjin AI (AI Providers)
- **Built-in Offline Intelligence**: 100% percuma, berfungsi tanpa internet, dan tidak memerlukan sebarang API key.
- **Google Gemini API**: Menggunakan model `gemini-2.5-flash` / `gemini-1.5-flash` untuk ringkasan paling mendalam dan sintesis bahasa semula jadi.
- **Local Ollama / OpenAI**: Boleh disambungkan ke LLM tempatan (cth. Llama 3, Mistral, Qwen) pada `http://localhost:11434/v1` bagi memastikan kerahsiaan data 100%.

### 5. 📥 Eksport 1-Klik (Document Export)
- 📄 **Microsoft Word (`.docx`)**: Susun atur kemas dengan tajuk rasmi, jadual berformat, dan lampiran transkripsi.
- 📕 **Adobe PDF (`.pdf`)**: Fail PDF profesional yang sedia untuk diedarkan.
- 📝 **Markdown (`.md`)** & 📃 **Teks Biasa (`.txt`)**.

---

## 🚀 Cara Menjalankan Aplikasi (Quick Start)

### Pilihan 1: Klik Dua Kali Fail Pelancar (Windows)
Cukup klik dua kali fail **`run.bat`** (atau jalankan `run.ps1` dalam PowerShell).
Pelayan web akan bermula secara automatik dan membuka pelayar web anda di:
👉 **`http://localhost:8000`**

### Pilihan 2: Melalui Terminal / Command Line
```powershell
# Jalankan pelayan Web App
python cli.py serve --port 8000
```
Buka pelayar web anda di `http://localhost:8000`.

---

## 💻 Penggunaan Terminal (CLI Batch Processing)

Anda juga boleh menggunakan CLI untuk memproses audio tanpa perlu membuka pelayar web:

```powershell
# Transkripsi audio dan jana Talking Points
python cli.py process "samples\malaysian_speech_sample.mp3" --template talking_points

# Transkripsi dan eksport terus ke Word (.docx) & PDF (.pdf)
python cli.py process "rekod_mesyuarat.mp3" --template meeting_minutes --export-docx "minit.docx" --export-pdf "minit.pdf"

# Menggunakan Google Gemini API untuk analisis mendalam
$env:GEMINI_API_KEY="kunci_api_anda"
python cli.py process "ucapan.mp3" --provider gemini --template briefing_note --export-docx "taklimat.docx"
```

---

## 📁 Struktur Direktori Projek

```text
STT/
├── backend/
│   ├── app.py                # FastAPI web server & endpoints
│   ├── transcriber.py        # Enjin STT mesolitica/malaysian-whisper-base
│   ├── document_generator.py # Enjin perumus Minit, Talking Points & Taklimat
│   └── exporter.py           # Penjana dokumen Word (.docx), PDF, MD, TXT
├── frontend/
│   ├── index.html            # Antara muka web responsif
│   ├── app.js                # Logik rakaman mikrofon, UI & API integration
│   └── style.css             # Reka bentuk moden Tailwind & Glassmorphism
├── samples/
│   └── malaysian_speech_sample.mp3 # Sampel audio rasmi Bahasa Melayu
├── exports/                  # Folder dokumen yang telah dieksport
├── cli.py                    # Antara muka arahan terminal (CLI)
├── run.bat                   # Pelancar 1-klik untuk Windows
├── run.ps1                   # Skrip pelancar PowerShell
├── requirements.txt          # Senarai kebergantungan Python
└── README.md                 # Dokumentasi sistem
```

---

## 🔒 Privasi & Keselamatan Data

- Model pertuturan `mesolitica/malaysian-whisper-base` dimuat turun dan dijalankan **100% pada komputer tempatan anda**. Audio anda tidak dihantar ke mana-mana pelayan pihak ketiga untuk transkripsi.
- Mod penjanaan dokumen lalai (*Built-in Offline*) memproses teks secara setempat pada komputer anda tanpa sambungan luar.

