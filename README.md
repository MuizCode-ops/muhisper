<p align="left">
  <img src="frontend/favicon.svg" alt="Muhisper Logo" width="52" height="52" />
</p>

# Muhisper

Offline Malaysian Malay & Manglish Speech-to-Text studio powered by **`faster-whisper` (CTranslate2 `int8`)**, custom **LoRA fine-tuning**, an interactive **Audio Review Studio**, and an offline/API **Document & Talking Points Generator**.

## Key Features

### 1. Local Malaysian Speech-to-Text (`faster-whisper` + CTranslate2 `int8`)
- Runs **100% locally** on CPU or CUDA GPU with automatic one-time CTranslate2 `int8` conversion, Silero VAD filtering (`vad_filter=True`), and beam search (`beam_size=5`).
- Supports custom fine-tuned LoRA models (`models/ct2/my-malaysian-whisper-lora/`) alongside Mesolitica Malaysian Whisper checkpoints:
  - `mesolitica/Malaysian-whisper-large-v3-turbo-v3` (809M)
  - `mesolitica/malaysian-whisper-medium` (769M)
  - `mesolitica/malaysian-whisper-small-v2` (244M)
  - `mesolitica/malaysian-whisper-base` (74M)
- Persistent **Glosari / Konteks** (`glossary.json`) injected into Whisper's `initial_prompt` for local names, acronyms, and Malay/Manglish spelling.

### 2. Audio Review Studio (`/review`)
- Built-in Listen & Review workspace at `http://localhost:8000/review` with interactive Web Audio waveform scrubbing, playback speed controls (`0.85x / 1.0x / 1.25x`), keyboard shortcuts (`Space`, `Ctrl+Enter`, `Alt+S`, `Ctrl+Z`), and atomic Undo.
- Pulls Malaysian speech batches from Hugging Face (`mesolitica/malaya-speech-malay-stt`) via `scripts/prepare_review_queue.py` or the **Fetch +20 Clips** button.
- Saves verified clips into `training_data/metadata.csv` + 16 kHz mono WAV files and exports a Colab-ready `.zip` in one click.

### 3. Google Colab LoRA Fine-Tuning Pipeline
- Ready-to-run notebook at `training/finetune_malaysian_whisper_lora.ipynb` for free T4 GPU fine-tuning.
- Measures **Baseline WER vs. Fine-Tuned WER** on an unseen test split, merges LoRA weights, converts to CTranslate2 `int8`, and downloads `my-malaysian-whisper-ct2.zip`.
- Extract into `models/ct2/my-malaysian-whisper-lora/` and Muhisper automatically selects it as the default model.

### 4. Document AI & 1-Click Export
- Converts transcripts into **Talking Points**, **Meeting Minutes**, **Briefing Notes**, **Study Notes**, or **Custom Prompts** using Built-in Offline mode, Google Gemini API, or local Ollama/OpenAI-compatible endpoints.
- Exports directly to `.docx`, `.pdf`, `.md`, and `.txt`.

---

## Quick Start

```powershell
git clone https://github.com/MuizCode-ops/muhisper.git
cd muhisper
pip install -r requirements.txt
python cli.py serve --port 8000
```

Then open:
- **Muhisper STT & DocAI:** `http://localhost:8000`
- **Audio Review Studio:** `http://localhost:8000/review`

*(On Windows, you can also double-click `run.bat` after installing requirements.)*

### Optional: Pre-fetch Malaysian Audio Clips for Review
```powershell
python scripts/prepare_review_queue.py --count 40
```

### CLI Batch Processing
```powershell
# Transcribe and generate Talking Points
python cli.py process "samples\malaysian_speech_sample.mp3" --template talking_points

# Transcribe and export directly to Word (.docx) and PDF (.pdf)
python cli.py process "meeting.mp3" --template meeting_minutes --export-docx "minutes.docx" --export-pdf "minutes.pdf"
```

---

## Project Structure

```text
muhisper/
├── backend/
│   ├── app.py                  # FastAPI server, STT, glossary, dataset & review endpoints
│   ├── transcriber.py          # faster-whisper CT2 int8 engine + PyTorch fallback
│   ├── dataset_collector.py    # Review queue, WAV conversion, metadata.csv & zip export
│   ├── document_generator.py   # Offline / Gemini / Ollama document generator
│   └── exporter.py             # DOCX, PDF, Markdown, and TXT exporters
├── frontend/
│   ├── index.html              # Main Muhisper STT & DocAI interface
│   ├── review.html             # Audio Review Studio UI
│   ├── app.js                  # Mic recording, transcription, glossary & dataset controls
│   └── style.css               # UI styles
├── scripts/
│   └── prepare_review_queue.py # Downloads Malaysian speech batches for /review
├── training/
│   └── finetune_malaysian_whisper_lora.ipynb # Colab T4 LoRA training & CT2 export notebook
├── samples/
│   └── malaysian_speech_sample.mp3
├── cli.py                      # Server & batch CLI
├── run.bat / run.ps1           # Windows launchers
└── requirements.txt
```

## Privacy
- All speech-to-text inference runs **100% locally** on your machine. Audio is never sent to external servers for transcription.
- Model weights (`models/`) and local voice datasets (`training_data/`) are ignored by Git so private recordings never leave your computer.
