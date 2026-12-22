import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import imageio_ffmpeg
import numpy as np
import torch

# Ensure ffmpeg is discovered on PATH
_ffmpeg_src = imageio_ffmpeg.get_ffmpeg_exe()
_ffmpeg_dir = os.path.dirname(_ffmpeg_src)
_ffmpeg_alias = os.path.join(_ffmpeg_dir, "ffmpeg.exe")
if not os.path.exists(_ffmpeg_alias):
    try:
        shutil.copyfile(_ffmpeg_src, _ffmpeg_alias)
    except Exception:
        pass

if _ffmpeg_dir not in os.environ.get("PATH", ""):
    os.environ["PATH"] = _ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")

BASE_DIR = Path(__file__).resolve().parent.parent
CT2_CACHE_DIR = BASE_DIR / "models" / "ct2"
GLOSSARY_PATH = BASE_DIR / "glossary.json"

CUSTOM_LORA_MODEL_ID = "my-malaysian-whisper-lora"
HAS_CUSTOM_LORA = (CT2_CACHE_DIR / CUSTOM_LORA_MODEL_ID / "model.bin").exists()

DEFAULT_MODEL_ID = (
    CUSTOM_LORA_MODEL_ID
    if HAS_CUSTOM_LORA
    else "SeamlessX/malaysian-faster-whisper-large-v3-turbo-v3-ct2"
)

# Pre-converted CTranslate2 Hugging Face repos that faster-whisper loads directly
PRECONVERTED_CT2_MODELS = {
    "SeamlessX/malaysian-faster-whisper-large-v3-turbo-v3-ct2",
    "SeamlessX/malaysian-faster-whisper-small-v3-ct2",
    "salvestr0/kodavoice-singlish",
}

AVAILABLE_MODELS = [
    {
        "id": "auto",
        "name": "Auto (Pilih model terbaik secara automatik)",
        "recommended": True,
    },
] + (
    [
        {
            "id": CUSTOM_LORA_MODEL_ID,
            "name": "Muhisper LoRA (Model Tersuai Anda - CT2 int8)",
            "recommended": False,
        }
    ]
    if HAS_CUSTOM_LORA
    else []
) + [
    {
        "id": "SeamlessX/malaysian-faster-whisper-large-v3-turbo-v3-ct2",
        "name": "Malaysian Whisper Large-v3 Turbo (809M - BM/EN/Manglish CT2)",
        "recommended": False,
    },
    {
        "id": "SeamlessX/malaysian-faster-whisper-small-v3-ct2",
        "name": "Malaysian Whisper Small v3 (242M - Pantas untuk CPU & Live CT2)",
        "recommended": False,
    },
    {
        "id": "salvestr0/kodavoice-singlish",
        "name": "KodaVoice Singlish/Manglish (CT2 int8 - Pakar English MY/SG)",
        "recommended": False,
    },
    {
        "id": "mjwong/whisper-large-v3-turbo-singlish",
        "name": "Whisper Large-v3 Turbo Singlish/Manglish (809M - IMDA NSC)",
        "recommended": False,
    },
    {
        "id": "mesolitica/malaysian-whisper-base",
        "name": "Malaysian Whisper Base (73M - Sangat Ringan)",
        "recommended": False,
    },
]

DEFAULT_GLOSSARY = [
    "Bahasa Melayu",
    "Manglish",
    "RM",
    "la",
    "kan",
    "je",
    "kot",
]

try:
    from faster_whisper import WhisperModel as FasterWhisperModel
    HAS_FASTER_WHISPER = True
except ImportError:
    FasterWhisperModel = None
    HAS_FASTER_WHISPER = False


def load_glossary() -> List[str]:
    if GLOSSARY_PATH.exists():
        try:
            data = json.loads(GLOSSARY_PATH.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return [str(x).strip() for x in data if str(x).strip()]
        except Exception:
            pass
    return list(DEFAULT_GLOSSARY)


def save_glossary(terms: List[str]) -> List[str]:
    cleaned = []
    seen = set()
    for t in terms:
        item = t.strip()
        if item and item.lower() not in seen:
            seen.add(item.lower())
            cleaned.append(item)
    GLOSSARY_PATH.write_text(
        json.dumps(cleaned, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return cleaned


def clean_repetitions(text: str) -> str:
    """Cleans Whisper repetition loops / hallucinations."""
    if not text:
        return ""
    text = re.sub(r"(\b\w+\b)(?:\s+\1){2,}", r"\1", text, flags=re.IGNORECASE)
    text = re.sub(r"(\b\w+\s+\w+\b)(?:\s+\1){2,}", r"\1", text, flags=re.IGNORECASE)
    text = re.sub(
        r"(\b\w+\s+\w+\s+\w+\b)(?:\s+\1){2,}", r"\1", text, flags=re.IGNORECASE
    )
    return text.strip()


def normalize_audio(audio: np.ndarray) -> np.ndarray:
    """Normalizes audio amplitude so quiet laptop mics hit Whisper's optimal range."""
    if len(audio) == 0:
        return audio
    audio = audio - float(np.mean(audio))
    max_amp = float(np.max(np.abs(audio)))
    if max_amp > 1e-4:
        audio = (audio / max_amp) * 0.92
    return audio.astype(np.float32)


def trim_silence(
    audio: np.ndarray,
    sr: int = 16000,
    frame_duration: float = 0.05,
    threshold: float = 0.015,
) -> np.ndarray:
    """Trims leading/trailing dead air to avoid hallucinations on empty tails."""
    frame_len = int(sr * frame_duration)
    if len(audio) < frame_len * 4:
        return audio

    num_frames = len(audio) // frame_len
    energies = np.array(
        [
            np.sqrt(np.mean(audio[i * frame_len : (i + 1) * frame_len] ** 2))
            for i in range(num_frames)
        ]
    )

    active_indices = np.where(energies > threshold)[0]
    if len(active_indices) == 0:
        active_indices = np.where(energies > (threshold / 3.0))[0]
        if len(active_indices) == 0:
            return audio

    buffer_frames = int(0.35 / frame_duration)
    start_frame = max(0, int(active_indices[0]) - buffer_frames)
    end_frame = min(num_frames, int(active_indices[-1]) + buffer_frames + 1)
    return audio[start_frame * frame_len : end_frame * frame_len]


def _find_ct2_converter() -> Optional[str]:
    """Locates ct2-transformers-converter executable across PATH and Python Scripts."""
    found = shutil.which("ct2-transformers-converter")
    if found:
        return found
    scripts_dir = Path(sys.executable).resolve().parent / "Scripts"
    for name in ("ct2-transformers-converter.exe", "ct2-transformers-converter"):
        cand = scripts_dir / name
        if cand.exists():
            return str(cand)
    return None


class WhisperTranscriber:
    _instance = None

    def __init__(self, model_id: str = DEFAULT_MODEL_ID):
        self.model_id = model_id
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.torch_device = "cuda:0" if torch.cuda.is_available() else "cpu"
        self.torch_dtype = torch.float16 if torch.cuda.is_available() else torch.float32
        self.engine_name = "faster-whisper (CTranslate2 int8)" if HAS_FASTER_WHISPER else "transformers (PyTorch)"
        self.ct2_cache: Dict[str, Any] = {}
        self.models_cache: Dict[str, Any] = {}
        self.processors_cache: Dict[str, Any] = {}

    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = WhisperTranscriber()
        return cls._instance

    def _safe_dir_name(self, model_id: str) -> str:
        return re.sub(r"[^a-zA-Z0-9_.-]+", "_", model_id)

    def _ensure_ct2_model(self, target_model: str) -> Optional[Path]:
        """Converts a Hugging Face Whisper model once to local CTranslate2 int8 format."""
        if not HAS_FASTER_WHISPER:
            return None

        # If target_model is already a local CTranslate2 directory, use it directly
        local_path = Path(target_model)
        if local_path.is_dir() and (local_path / "model.bin").exists():
            return local_path

        out_dir = CT2_CACHE_DIR / self._safe_dir_name(target_model)
        if (out_dir / "model.bin").exists():
            return out_dir

        converter = _find_ct2_converter()
        if not converter:
            print("[Transcriber] ct2-transformers-converter not found; falling back to PyTorch.")
            return None

        CT2_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        quant = "float16" if self.device == "cuda" else "int8"
        print(f"[Transcriber] First-time CTranslate2 ({quant}) conversion for {target_model}...")
        cmd = [
            converter,
            "--model",
            target_model,
            "--output_dir",
            str(out_dir),
            "--quantization",
            quant,
            "--copy_files",
            "tokenizer.json",
            "preprocessor_config.json",
            "--force",
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
            if proc.returncode == 0 and (out_dir / "model.bin").exists():
                print(f"[Transcriber] Converted {target_model} -> {out_dir} ({quant})")
                return out_dir
            print(f"[Transcriber] CT2 conversion failed ({proc.returncode}): {proc.stderr[-300:]}")
        except Exception as exc:
            print(f"[Transcriber] CT2 conversion skipped: {exc}")
        return None

    def load_model(self, model_id: Optional[str] = None):
        """Loads the requested model using faster-whisper (CT2 int8) with PyTorch fallback."""
        target_model = model_id or self.model_id
        if target_model in self.ct2_cache or target_model in self.models_cache:
            self.model_id = target_model
            return

        ct2_source: Optional[str] = None
        if HAS_FASTER_WHISPER and (
            target_model in PRECONVERTED_CT2_MODELS
            or target_model.lower().endswith("-ct2")
        ):
            ct2_source = target_model
        else:
            ct2_dir = self._ensure_ct2_model(target_model)
            if ct2_dir is not None:
                ct2_source = str(ct2_dir)

        if ct2_source is not None and FasterWhisperModel is not None:
            compute_type = "float16" if self.device == "cuda" else "int8"
            cpu_threads = max(1, (os.cpu_count() or 4))
            print(f"[Transcriber] Loading faster-whisper ({compute_type}) from {ct2_source}...")
            fw_model = FasterWhisperModel(
                ct2_source,
                device=self.device,
                compute_type=compute_type,
                cpu_threads=cpu_threads,
            )
            self.ct2_cache[target_model] = fw_model
            self.engine_name = f"faster-whisper (CTranslate2 {compute_type})"
            self.model_id = target_model
            print(f"[Transcriber] faster-whisper ready for {target_model}!")
            return

        print(f"[Transcriber] Loading PyTorch Transformers {target_model} on {self.torch_device}...")
        from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

        processor = AutoProcessor.from_pretrained(target_model)
        model = AutoModelForSpeechSeq2Seq.from_pretrained(
            target_model, dtype=self.torch_dtype
        )
        model.to(self.torch_device)
        model.eval()

        self.processors_cache[target_model] = processor
        self.models_cache[target_model] = model
        self.engine_name = "transformers (PyTorch)"
        self.model_id = target_model
        print(f"[Transcriber] Model {target_model} loaded successfully!")

    def decode_audio(self, audio_source: Any, sampling_rate: int = 16000) -> np.ndarray:
        """Converts audio path or bytes to 1D float32 array sampled at 16kHz."""
        ffmpeg_exe = _ffmpeg_alias if os.path.exists(_ffmpeg_alias) else _ffmpeg_src

        is_temp = False
        if isinstance(audio_source, (bytes, bytearray)):
            with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as tmp:
                tmp.write(audio_source)
                tmp_path = tmp.name
                is_temp = True
        else:
            tmp_path = str(audio_source)

        try:
            cmd = [
                ffmpeg_exe,
                "-y",
                "-fflags",
                "+genpts",
                "-i",
                tmp_path,
                "-f",
                "s16le",
                "-acodec",
                "pcm_s16le",
                "-ar",
                str(sampling_rate),
                "-ac",
                "1",
                "-",
            ]
            proc = subprocess.Popen(
                cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            )
            out, err = proc.communicate()
            if proc.returncode != 0:
                raise RuntimeError(
                    f"FFmpeg error: {err.decode('utf-8', errors='ignore')}"
                )
            return np.frombuffer(out, np.int16).astype(np.float32) / 32768.0
        finally:
            if is_temp and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except Exception:
                    pass

    def _build_initial_prompt(self, user_prompt: Optional[str]) -> str:
        glossary = load_glossary()
        base = "Perbualan dalam Bahasa Melayu dan Manglish dengan ejaan dan tanda baca yang tepat."
        parts = [base]
        if glossary:
            parts.append("Istilah: " + ", ".join(glossary) + ".")
        if user_prompt and user_prompt.strip():
            parts.append(user_prompt.strip())
        return " ".join(parts)

    def resolve_model_id(
        self,
        requested_model: Optional[str],
        language: str = "ms",
        mode: str = "batch",
    ) -> str:
        """Selects the optimal model when requested_model is 'auto' or empty."""
        req = (requested_model or "").strip()
        if req and req.lower() != "auto":
            return req

        if mode == "live" and self.device != "cuda":
            return "SeamlessX/malaysian-faster-whisper-small-v3-ct2"

        if (language or "").strip().lower() == "en":
            return "salvestr0/kodavoice-singlish"

        if (CT2_CACHE_DIR / CUSTOM_LORA_MODEL_ID / "model.bin").exists():
            return CUSTOM_LORA_MODEL_ID

        return "SeamlessX/malaysian-faster-whisper-large-v3-turbo-v3-ct2"

    def transcribe(
        self,
        audio_source: Any,
        language: str = "ms",
        model_id: Optional[str] = None,
        initial_prompt: Optional[str] = None,
        return_timestamps: bool = True,
        chunk_length_s: int = 30,
    ) -> Dict[str, Any]:
        target_model = self.resolve_model_id(model_id, language=language, mode="batch")
        self.load_model(target_model)
        t0 = time.time()

        raw_audio_arr = self.decode_audio(audio_source, sampling_rate=16000)
        total_samples = len(raw_audio_arr)
        total_duration = total_samples / 16000.0

        if total_samples == 0:
            return {
                "text": "",
                "segments": [],
                "language": language,
                "model_id": target_model,
                "engine": self.engine_name,
                "duration_seconds": 0.0,
                "processing_time": 0.0,
            }

        normalized_audio = normalize_audio(raw_audio_arr)
        try:
            from backend.dataset_collector import stash_last_audio
            stash_last_audio(normalized_audio, sample_rate=16000)
        except Exception:
            pass
        active_prompt = self._build_initial_prompt(initial_prompt)

        # Fast path: CTranslate2 int8 + Silero VAD + beam search
        if target_model in self.ct2_cache:
            fw_model = self.ct2_cache[target_model]
            lang_arg = None if (not language or language == "auto") else language
            seg_iter, info = fw_model.transcribe(
                normalized_audio,
                language=lang_arg,
                beam_size=5,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 500, "speech_pad_ms": 350},
                initial_prompt=active_prompt,
                repetition_penalty=1.15,
                no_repeat_ngram_size=3,
                condition_on_previous_text=True,
            )

            segments = []
            all_transcripts = []
            for idx, seg in enumerate(seg_iter):
                cleaned = clean_repetitions(seg.text.strip())
                if cleaned:
                    all_transcripts.append(cleaned)
                    segments.append(
                        {
                            "id": idx,
                            "start": round(float(seg.start), 2),
                            "end": round(float(seg.end), 2),
                            "text": cleaned,
                        }
                    )

            full_text = " ".join(all_transcripts).strip()
            try:
                from backend.diarizer import assign_speakers, compute_meeting_analytics
                segments = assign_speakers(normalized_audio, segments, sample_rate=16000)
                analytics = compute_meeting_analytics(segments, full_text, total_duration)
            except Exception:
                analytics = {}

            return {
                "text": full_text,
                "segments": segments,
                "analytics": analytics,
                "language": getattr(info, "language", language) or language,
                "model_id": target_model,
                "engine": self.engine_name,
                "duration_seconds": round(total_duration, 2),
                "processing_time": round(time.time() - t0, 2),
            }

        # Fallback path: Hugging Face PyTorch Transformers
        processor = self.processors_cache[target_model]
        model = self.models_cache[target_model]

        if total_duration <= 30.0:
            processed_audio = trim_silence(normalized_audio, sr=16000)
            if len(processed_audio) < 1600:
                processed_audio = normalized_audio
        else:
            processed_audio = normalized_audio

        processed_samples = len(processed_audio)
        samples_per_chunk = chunk_length_s * 16000
        segments = []
        all_transcripts = []

        try:
            prompt_ids = torch.tensor(processor.get_prompt_ids(active_prompt))
        except Exception:
            prompt_ids = None

        seg_id = 0
        for start_idx in range(0, processed_samples, samples_per_chunk):
            end_idx = min(start_idx + samples_per_chunk, processed_samples)
            chunk_audio = processed_audio[start_idx:end_idx]
            if len(chunk_audio) < 8000 and processed_samples > samples_per_chunk:
                continue

            chunk_dur = (end_idx - start_idx) / 16000.0
            inputs = processor(chunk_audio, sampling_rate=16000, return_tensors="pt")
            input_features = inputs.input_features.to(
                device=self.torch_device, dtype=self.torch_dtype
            )

            safe_max_tokens = min(448, max(50, int(chunk_dur * 14)))
            gen_kwargs: Dict[str, Any] = {
                "input_features": input_features,
                "return_timestamps": return_timestamps if processed_samples <= samples_per_chunk else False,
                "repetition_penalty": 1.2,
                "no_repeat_ngram_size": 3,
                "max_new_tokens": safe_max_tokens,
            }
            if language and language != "auto":
                gen_kwargs["language"] = language
            if prompt_ids is not None:
                gen_kwargs["prompt_ids"] = prompt_ids

            with torch.no_grad():
                predicted_ids = model.generate(**gen_kwargs)

            raw_text = processor.tokenizer.decode(
                predicted_ids[0],
                skip_special_tokens=True,
                clean_up_tokenization_spaces=False,
            ).strip()
            cleaned = clean_repetitions(raw_text)
            if cleaned:
                all_transcripts.append(cleaned)
                segments.append(
                    {
                        "id": seg_id,
                        "start": round(start_idx / 16000.0, 2),
                        "end": round(end_idx / 16000.0, 2),
                        "text": cleaned,
                    }
                )
                seg_id += 1

        full_text = " ".join(all_transcripts).strip()
        try:
            from backend.diarizer import assign_speakers, compute_meeting_analytics
            segments = assign_speakers(normalized_audio, segments, sample_rate=16000)
            analytics = compute_meeting_analytics(segments, full_text, total_duration)
        except Exception:
            analytics = {}

        return {
            "text": full_text,
            "segments": segments,
            "analytics": analytics,
            "language": language,
            "model_id": target_model,
            "engine": self.engine_name,
            "duration_seconds": round(total_duration, 2),
            "processing_time": round(time.time() - t0, 2),
        }

    def transcribe_pcm_chunk(
        self,
        audio_f32: np.ndarray,
        language: str = "ms",
        model_id: Optional[str] = None,
        initial_prompt: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Fast low-latency transcription of an in-memory 16 kHz mono float32 PCM chunk."""
        target_model = self.resolve_model_id(model_id, language=language, mode="live")
        self.load_model(target_model)

        if audio_f32 is None or len(audio_f32) < 4800:
            return {"text": "", "processing_time": 0.0}

        rms = float(np.sqrt(np.mean(audio_f32.astype(np.float32) ** 2)))
        if rms < 0.004:
            return {"text": "", "processing_time": 0.0}

        t0 = time.time()
        norm = normalize_audio(audio_f32)
        active_prompt = self._build_initial_prompt(initial_prompt)

        if target_model in self.ct2_cache:
            fw_model = self.ct2_cache[target_model]
            lang_arg = None if (not language or language == "auto") else language
            seg_iter, _ = fw_model.transcribe(
                norm,
                language=lang_arg,
                task="transcribe",
                beam_size=1,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 350, "speech_pad_ms": 200},
                initial_prompt=active_prompt,
                condition_on_previous_text=False,
                no_speech_threshold=0.65,
            )
            parts = []
            for seg in seg_iter:
                cleaned = clean_repetitions(seg.text)
                if cleaned:
                    parts.append(cleaned)
            return {
                "text": " ".join(parts).strip(),
                "processing_time": round(time.time() - t0, 2),
            }

        # PyTorch fallback
        processor = self.processors_cache[target_model]
        model = self.models_cache[target_model]
        inputs = processor(norm, sampling_rate=16000, return_tensors="pt")
        feats = inputs.input_features.to(self.torch_device, dtype=self.torch_dtype)
        gen_kwargs = {"max_new_tokens": 160, "do_sample": False}
        if language and language != "auto":
            gen_kwargs["language"] = language
            gen_kwargs["task"] = "transcribe"
        with torch.no_grad():
            pred_ids = model.generate(feats, **gen_kwargs)
        decoded = processor.batch_decode(pred_ids, skip_special_tokens=True)[0]
        return {
            "text": clean_repetitions(decoded),
            "processing_time": round(time.time() - t0, 2),
        }
