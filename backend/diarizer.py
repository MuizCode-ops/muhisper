"""Offline acoustic speaker diarization and Read-AI-style meeting analytics.

Runs 100% locally on CPU using NumPy spectral voice-timbre embeddings (zero
gated Hugging Face tokens or extra model downloads).
"""

import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np


def _segment_voice_embedding(audio: np.ndarray, sr: int = 16000) -> Optional[np.ndarray]:
    """Computes a compact 26-dim log-spectral + energy + ZCR voice fingerprint."""
    if audio is None or len(audio) < int(sr * 0.25):
        return None

    x = audio.astype(np.float32)
    x = x - float(np.mean(x))
    rms = float(np.sqrt(np.mean(x ** 2)))
    if rms < 1e-4:
        return None
    x = x / (rms + 1e-6)

    # Frame into 25ms windows with 10ms hop
    win_len = int(sr * 0.025)
    hop_len = int(sr * 0.010)
    if len(x) < win_len:
        return None

    num_frames = 1 + (len(x) - win_len) // hop_len
    if num_frames <= 0:
        return None

    # Cap frames for speed on very long segments
    step = max(1, num_frames // 150)
    window = np.hanning(win_len).astype(np.float32)

    n_fft = 512
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    # 24 log-spaced frequency bands from 80 Hz to 7600 Hz (captures pitch + formants)
    band_edges = np.geomspace(80.0, 7600.0, 25)

    band_specs = []
    zcrs = []
    for idx in range(0, num_frames, step):
        start = idx * hop_len
        frame = x[start : start + win_len]
        if len(frame) < win_len:
            break
        # Skip silent frames inside the segment
        if float(np.sqrt(np.mean(frame ** 2))) < 0.2:
            continue
        mag = np.abs(np.fft.rfft(frame * window, n=n_fft)) ** 2
        band_vals = []
        for b in range(24):
            mask = (freqs >= band_edges[b]) & (freqs < band_edges[b + 1])
            val = float(np.mean(mag[mask])) if np.any(mask) else 1e-9
            band_vals.append(np.log1p(val))
        band_specs.append(band_vals)
        zcrs.append(float(np.mean(np.abs(np.diff(np.signbit(frame).astype(np.float32))))))

    if not band_specs:
        return None

    mean_spec = np.mean(np.array(band_specs, dtype=np.float32), axis=0)
    # Spectral centroid proxy + zero-crossing rate
    zcr_mean = float(np.mean(zcrs))
    zcr_std = float(np.std(zcrs))
    vec = np.concatenate([mean_spec, np.array([zcr_mean * 4.0, zcr_std * 4.0], dtype=np.float32)])
    norm = float(np.linalg.norm(vec))
    if norm < 1e-6:
        return None
    return vec / norm


def _cosine_distance(a: np.ndarray, b: np.ndarray) -> float:
    return float(1.0 - np.clip(np.dot(a, b), -1.0, 1.0))


def assign_speakers(
    audio_f32: Optional[np.ndarray],
    segments: List[Dict[str, Any]],
    sample_rate: int = 16000,
    max_speakers: int = 4,
    distance_threshold: float = 0.055,
) -> List[Dict[str, Any]]:
    """Assigns Speaker 1..N labels to timestamped segments using acoustic centroids."""
    if not segments:
        return []

    if audio_f32 is None or len(audio_f32) == 0:
        for seg in segments:
            seg.setdefault("speaker", "Speaker 1")
        return segments

    centroids: List[np.ndarray] = []
    counts: List[int] = []
    last_speaker_idx = 0

    for seg in segments:
        start_s = float(seg.get("start", 0.0) or 0.0)
        end_s = float(seg.get("end", start_s) or start_s)
        s_idx = max(0, int(start_s * sample_rate))
        e_idx = min(len(audio_f32), int(end_s * sample_rate))
        emb = _segment_voice_embedding(audio_f32[s_idx:e_idx], sr=sample_rate)

        if emb is None:
            seg["speaker"] = f"Speaker {last_speaker_idx + 1}"
            continue

        if not centroids:
            centroids.append(emb.copy())
            counts.append(1)
            last_speaker_idx = 0
            seg["speaker"] = "Speaker 1"
            continue

        dists = [_cosine_distance(emb, c) for c in centroids]
        best_idx = int(np.argmin(dists))
        best_dist = dists[best_idx]

        if best_dist > distance_threshold and len(centroids) < max_speakers:
            centroids.append(emb.copy())
            counts.append(1)
            last_speaker_idx = len(centroids) - 1
        else:
            # Update running centroid
            n = counts[best_idx]
            updated = (centroids[best_idx] * n + emb) / float(n + 1)
            norm = float(np.linalg.norm(updated))
            centroids[best_idx] = updated / norm if norm > 1e-6 else updated
            counts[best_idx] = n + 1
            last_speaker_idx = best_idx

        seg["speaker"] = f"Speaker {last_speaker_idx + 1}"

    return segments


ACTION_PATTERNS = [
    r"\b(perlu|kena|mesti|akan|sila|pastikan|hantar|kemaskini|sediakan|follow[\s-]?up|action|deadline|tindakan|tarikh akhir|minggu depan|esok|segera|will|need to|should|assign)\b",
]


def extract_action_items(segments: List[Dict[str, Any]], transcript: str) -> List[Dict[str, str]]:
    """Extracts likely action items / next steps from Malay & English speech."""
    items: List[Dict[str, str]] = []
    seen = set()

    if segments:
        for seg in segments:
            text = (seg.get("text") or "").strip()
            if len(text.split()) < 4:
                continue
            if any(re.search(pat, text, flags=re.IGNORECASE) for pat in ACTION_PATTERNS):
                key = text.lower()
                if key not in seen:
                    seen.add(key)
                    items.append(
                        {
                            "speaker": seg.get("speaker", "Speaker 1"),
                            "time": f"{float(seg.get('start', 0.0)):.1f}s",
                            "text": text,
                        }
                    )
    elif transcript:
        for sentence in re.split(r"[.!?\n]+", transcript):
            text = sentence.strip()
            if len(text.split()) < 4:
                continue
            if any(re.search(pat, text, flags=re.IGNORECASE) for pat in ACTION_PATTERNS):
                key = text.lower()
                if key not in seen:
                    seen.add(key)
                    items.append({"speaker": "Speaker 1", "time": "0.0s", "text": text})

    return items[:10]


def compute_meeting_analytics(
    segments: List[Dict[str, Any]],
    transcript: str,
    total_duration_s: float,
) -> Dict[str, Any]:
    """Computes Read-AI-style meeting metrics: speaker talk-time, WPM, and action items."""
    words_total = len((transcript or "").split()) if (transcript or "").strip() else 0
    dur = max(0.0, float(total_duration_s or 0.0))

    speaker_stats: Dict[str, Dict[str, Any]] = {}
    speech_dur_total = 0.0

    for seg in segments or []:
        spk = seg.get("speaker") or "Speaker 1"
        s_dur = max(0.2, float(seg.get("end", 0.0)) - float(seg.get("start", 0.0)))
        w_cnt = len((seg.get("text") or "").split())
        speech_dur_total += s_dur

        if spk not in speaker_stats:
            speaker_stats[spk] = {"speaker": spk, "duration_s": 0.0, "words": 0, "turns": 0}
        speaker_stats[spk]["duration_s"] += s_dur
        speaker_stats[spk]["words"] += w_cnt
        speaker_stats[spk]["turns"] += 1

    if not speaker_stats and words_total > 0:
        speaker_stats["Speaker 1"] = {
            "speaker": "Speaker 1",
            "duration_s": dur or 1.0,
            "words": words_total,
            "turns": 1,
        }
        speech_dur_total = dur or 1.0

    denom = speech_dur_total if speech_dur_total > 0 else 1.0
    speakers_list = []
    for spk, st in speaker_stats.items():
        d = st["duration_s"]
        wpm = round((st["words"] / (d / 60.0)), 0) if d > 0.5 else 0
        speakers_list.append(
            {
                "speaker": spk,
                "duration_s": round(d, 1),
                "talk_pct": round((d / denom) * 100.0, 1),
                "words": st["words"],
                "turns": st["turns"],
                "wpm": int(wpm),
            }
        )
    speakers_list.sort(key=lambda x: x["duration_s"], reverse=True)

    overall_wpm = int(round(words_total / (dur / 60.0))) if dur > 1.0 else 0
    speech_density = round(min(100.0, (speech_dur_total / dur) * 100.0), 1) if dur > 0 else 0.0

    return {
        "total_words": words_total,
        "duration_s": round(dur, 1),
        "overall_wpm": overall_wpm,
        "speech_density_pct": speech_density,
        "speakers": speakers_list,
        "action_items": extract_action_items(segments or [], transcript or ""),
    }
