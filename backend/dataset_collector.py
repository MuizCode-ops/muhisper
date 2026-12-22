import csv
import io
import json
import re
import shutil
import subprocess
import tempfile
import uuid
import wave
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
import imageio_ffmpeg
import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = BASE_DIR / "training_data"
AUDIO_DIR = DATASET_DIR / "audio"
METADATA_CSV = DATASET_DIR / "metadata.csv"
PENDING_WAV = DATASET_DIR / "_last_audio.wav"

QUEUE_DIR = DATASET_DIR / "queue"
QUEUE_JSON = QUEUE_DIR / "queue.json"
DEFAULT_HF_DATASET = "mesolitica/malaya-speech-malay-stt"

SUPPORTED_DATASETS: Dict[str, Dict[str, str]] = {
    "mesolitica/malaya-speech-malay-stt": {
        "id": "mesolitica/malaya-speech-malay-stt",
        "label": "Malaya Speech BM Umum (1.6M klip)",
        "config": "default",
        "split": "train",
        "audio_col": "filename",
        "text_col": "Y",
        "language": "ms",
        "prefix": "ms",
    },
    "malaysia-ai/malay-conversational-speech-corpus": {
        "id": "malaysia-ai/malay-conversational-speech-corpus",
        "label": "Perbualan Santai Malaysia (BM Kasual)",
        "config": "default",
        "split": "train",
        "audio_col": "filename",
        "text_col": "Y",
        "language": "ms",
        "prefix": "conv",
    },
    "mjwong/SASRBench-v1": {
        "id": "mjwong/SASRBench-v1",
        "label": "SASRBench Singlish / Manglish (EN/MY)",
        "config": "default",
        "split": "test",
        "audio_col": "audio",
        "text_col": "transcript",
        "language": "en",
        "prefix": "manglish",
    },
}

CSV_HEADERS = ["file_name", "transcription", "language", "duration_s", "created_at"]


def _ensure_dirs() -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    QUEUE_DIR.mkdir(parents=True, exist_ok=True)
    if not METADATA_CSV.exists():
        with METADATA_CSV.open("w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(CSV_HEADERS)


def stash_last_audio(audio_f32: np.ndarray, sample_rate: int = 16000) -> None:
    """Saves the most recently decoded 16 kHz mono audio so the user can save it with 1 click."""
    if audio_f32 is None or len(audio_f32) == 0:
        return
    _ensure_dirs()
    clipped = np.clip(audio_f32, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(PENDING_WAV), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())


def _wav_duration_seconds(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate() or 16000
        return round(frames / float(rate), 2)


def save_verified_sample(
    transcription: str,
    language: str = "ms",
    source_wav: Optional[Path] = None,
) -> Dict[str, Any]:
    """Saves the corrected transcript + 16 kHz WAV clip to training_data/metadata.csv."""
    text = transcription.strip()
    if not text:
        raise ValueError("Teks transkripsi kosong. Sila masukkan atau sunting teks dahulu.")

    _ensure_dirs()
    src = source_wav or PENDING_WAV
    if not src.exists():
        raise FileNotFoundError(
            "Tiada audio terakhir ditemui. Sila rakam atau muat naik audio dan transkripsi dahulu."
        )

    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    uid = uuid.uuid4().hex[:6]
    clip_name = f"clip_{stamp}_{uid}.wav"
    dest = AUDIO_DIR / clip_name
    shutil.copyfile(src, dest)

    duration_s = _wav_duration_seconds(dest)
    rel_name = f"audio/{clip_name}"
    created_at = datetime.now(timezone.utc).isoformat()

    with METADATA_CSV.open("a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([rel_name, text, language or "ms", duration_s, created_at])

    stats = get_dataset_stats()
    return {
        "saved_file": rel_name,
        "duration_s": duration_s,
        "transcription": text,
        "stats": stats,
    }


def _remove_saved_sample(rel_name: str) -> None:
    """Removes a previously approved sample from metadata.csv and disk (used for Undo)."""
    if not rel_name or not METADATA_CSV.exists():
        return
    rows: List[List[str]] = []
    with METADATA_CSV.open("r", newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader, CSV_HEADERS)
        for row in reader:
            if row and row[0] == rel_name:
                continue
            rows.append(row)

    with METADATA_CSV.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(rows)

    wav_path = DATASET_DIR / rel_name
    if wav_path.exists():
        try:
            wav_path.unlink()
        except OSError:
            pass


def get_dataset_stats() -> Dict[str, Any]:
    _ensure_dirs()
    clip_count = 0
    total_dur = 0.0
    with METADATA_CSV.open("r", newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            clip_count += 1
            try:
                total_dur += float(row.get("duration_s", 0.0) or 0.0)
            except ValueError:
                pass
    return {
        "clip_count": clip_count,
        "total_duration_s": round(total_dur, 1),
        "total_minutes": round(total_dur / 60.0, 2),
        "has_pending_audio": PENDING_WAV.exists(),
    }


def build_dataset_zip_bytes() -> bytes:
    """Creates a Colab-ready .zip containing metadata.csv and all saved audio/*.wav clips."""
    _ensure_dirs()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        if METADATA_CSV.exists():
            zf.write(METADATA_CSV, arcname="metadata.csv")
        for wav_file in sorted(AUDIO_DIR.glob("*.wav")):
            zf.write(wav_file, arcname=f"audio/{wav_file.name}")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Review Queue (pre-downloaded Malaysian audio clips for Listen & Review UI)
# ---------------------------------------------------------------------------

def _load_queue_state() -> Dict[str, Any]:
    _ensure_dirs()
    if not QUEUE_JSON.exists():
        return {"dataset": DEFAULT_HF_DATASET, "next_offset": 0, "items": []}
    try:
        data = json.loads(QUEUE_JSON.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("items"), list):
            return data
    except Exception:
        pass
    return {"dataset": DEFAULT_HF_DATASET, "next_offset": 0, "items": []}


def _save_queue_state(state: Dict[str, Any]) -> None:
    _ensure_dirs()
    tmp_path = QUEUE_JSON.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp_path.replace(QUEUE_JSON)


def _clean_draft_transcript(text: str, dataset: str) -> str:
    txt = (text or "").strip()
    if dataset == "mjwong/SASRBench-v1":
        # Remove non-speech parenthetical tags like (ppl), (ppb), (uhm) and brackets around particles [eh] -> eh
        txt = re.sub(r"\([^)]*\)", "", txt)
        txt = re.sub(r"\[([^\]]+)\]", r"\1", txt)
    return " ".join(txt.split()).strip()


def _download_and_convert_clip(
    clip_id: str,
    row_idx: int,
    audio_url: str,
    draft_text: str,
    dataset: str,
    language: str,
    ffmpeg_exe: str,
) -> Optional[Dict[str, Any]]:
    wav_name = f"{clip_id}.wav"
    wav_path = QUEUE_DIR / wav_name

    try:
        with httpx.Client(timeout=30.0, follow_redirects=True) as client:
            resp = client.get(audio_url)
            resp.raise_for_status()
            audio_bytes = resp.content

        if not audio_bytes:
            return None

        suffix = ".wav" if ".wav" in audio_url.lower() else ".mp3"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(audio_bytes)
            tmp_in = Path(tmp.name)

        try:
            cmd = [
                ffmpeg_exe,
                "-y",
                "-i",
                str(tmp_in),
                "-ac",
                "1",
                "-ar",
                "16000",
                "-sample_fmt",
                "s16",
                "-loglevel",
                "error",
                str(wav_path),
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
            if proc.returncode != 0 or not wav_path.exists():
                return None
        finally:
            if tmp_in.exists():
                tmp_in.unlink()

        dur = _wav_duration_seconds(wav_path)
        if dur < 0.5 or dur > 30.0:
            wav_path.unlink(missing_ok=True)
            return None

        cleaned_text = _clean_draft_transcript(draft_text, dataset)
        if not cleaned_text:
            wav_path.unlink(missing_ok=True)
            return None

        return {
            "id": clip_id,
            "row_idx": row_idx,
            "audio_file": wav_name,
            "draft_text": cleaned_text,
            "final_text": cleaned_text,
            "language": language,
            "duration_s": dur,
            "source": dataset,
            "status": "pending",
            "saved_file": None,
        }
    except Exception:
        wav_path.unlink(missing_ok=True)
        return None


def fetch_review_batch(
    count: int = 40,
    offset: Optional[int] = None,
    dataset: str = DEFAULT_HF_DATASET,
) -> Dict[str, Any]:
    """Downloads a batch of real Malay/Conversational/Manglish clips from Hugging Face."""
    _ensure_dirs()
    state = _load_queue_state()
    ds_meta = SUPPORTED_DATASETS.get(dataset) or SUPPORTED_DATASETS[DEFAULT_HF_DATASET]
    ds_id = ds_meta["id"]
    offsets_map = state.setdefault("offsets", {})
    if DEFAULT_HF_DATASET not in offsets_map and state.get("next_offset", 0) > 0:
        offsets_map[DEFAULT_HF_DATASET] = state["next_offset"]

    start_offset = offsets_map.get(ds_id, 0) if offset is None else max(0, int(offset))
    count = max(1, min(int(count), 100))

    api_url = (
        f"https://datasets-server.huggingface.co/rows"
        f"?dataset={ds_id}&config={ds_meta['config']}&split={ds_meta['split']}"
        f"&offset={start_offset}&length={count}"
    )
    with httpx.Client(timeout=30.0, follow_redirects=True) as client:
        resp = client.get(api_url)
        resp.raise_for_status()
        payload = resp.json()

    rows = payload.get("rows", [])
    existing_ids = {item["id"] for item in state["items"]}
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    prefix = ds_meta["prefix"]
    audio_col = ds_meta["audio_col"]
    text_col = ds_meta["text_col"]
    lang = ds_meta["language"]

    tasks = []
    for entry in rows:
        row_idx = int(entry.get("row_idx", 0))
        clip_id = f"q_{row_idx:05d}" if ds_id == DEFAULT_HF_DATASET else f"{prefix}_{row_idx:05d}"
        if clip_id in existing_ids:
            continue
        row = entry.get("row", {})
        files = row.get(audio_col) or []
        if not files or not isinstance(files, list) or not files[0].get("src"):
            continue
        draft_text = str(row.get(text_col) or "").strip()
        if not draft_text:
            continue
        tasks.append((clip_id, row_idx, files[0]["src"], draft_text))

    added: List[Dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [
            pool.submit(_download_and_convert_clip, cid, ridx, url, txt, ds_id, lang, ffmpeg_exe)
            for (cid, ridx, url, txt) in tasks
        ]
        for fut in as_completed(futures):
            item = fut.result()
            if item is not None:
                added.append(item)

    added.sort(key=lambda x: x["row_idx"])
    state["items"].extend(added)
    state["dataset"] = ds_id
    offsets_map[ds_id] = max(offsets_map.get(ds_id, 0), start_offset + len(rows))
    state["next_offset"] = offsets_map.get(DEFAULT_HF_DATASET, 0)
    _save_queue_state(state)

    return {
        "added": len(added),
        "requested": count,
        "dataset": ds_id,
        "next_offset": offsets_map[ds_id],
        "queue": get_review_queue(),
    }


def get_review_queue() -> Dict[str, Any]:
    state = _load_queue_state()
    items = state.get("items", [])
    pending = [it for it in items if it.get("status") == "pending"]
    approved = [it for it in items if it.get("status") == "approved"]
    skipped = [it for it in items if it.get("status") == "skipped"]
    return {
        "dataset": state.get("dataset", DEFAULT_HF_DATASET),
        "supported_datasets": list(SUPPORTED_DATASETS.values()),
        "next_offset": state.get("next_offset", 0),
        "counts": {
            "total": len(items),
            "pending": len(pending),
            "approved": len(approved),
            "skipped": len(skipped),
            "reviewed": len(approved) + len(skipped),
        },
        "items": items,
        "dataset_stats": get_dataset_stats(),
    }


def submit_review_decision(
    item_id: str,
    action: str,
    transcript: str = "",
    language: str = "ms",
) -> Dict[str, Any]:
    """Approves, skips, or resets (undo) a single clip in the review queue."""
    state = _load_queue_state()
    target = next((it for it in state["items"] if it["id"] == item_id), None)
    if target is None:
        raise KeyError(f"Klip '{item_id}' tidak ditemui dalam giliran.")

    action = action.strip().lower()
    if action == "approve":
        wav_path = QUEUE_DIR / target["audio_file"]
        if not wav_path.exists():
            raise FileNotFoundError(f"Fail audio '{target['audio_file']}' tidak ditemui.")
        # If previously approved, clean up old copy first so edits don't duplicate rows
        if target.get("saved_file"):
            _remove_saved_sample(target["saved_file"])
        saved = save_verified_sample(
            transcription=transcript or target.get("draft_text", ""),
            language=language or target.get("language", "ms"),
            source_wav=wav_path,
        )
        target["status"] = "approved"
        target["final_text"] = saved["transcription"]
        target["language"] = language or "ms"
        target["saved_file"] = saved["saved_file"]
    elif action == "skip":
        if target.get("saved_file"):
            _remove_saved_sample(target["saved_file"])
            target["saved_file"] = None
        target["status"] = "skipped"
    elif action == "reset":
        if target.get("saved_file"):
            _remove_saved_sample(target["saved_file"])
            target["saved_file"] = None
        target["status"] = "pending"
    else:
        raise ValueError(f"Tindakan tidak sah: '{action}'.")

    _save_queue_state(state)
    return {
        "item": target,
        "queue": get_review_queue(),
    }
