import asyncio
import json
import os
import sys
import tempfile
import urllib.parse
from pathlib import Path
import numpy as np
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Body, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional, List, Dict, Any

# Ensure project root is on sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from backend.transcriber import (
    AVAILABLE_MODELS,
    DEFAULT_MODEL_ID,
    WhisperTranscriber,
    load_glossary,
    save_glossary,
)
from backend.dataset_collector import (
    QUEUE_DIR,
    build_dataset_zip_bytes,
    fetch_review_batch,
    get_dataset_stats,
    get_review_queue,
    save_verified_sample,
    stash_last_audio,
    submit_review_decision,
)
from backend.diarizer import assign_speakers, compute_meeting_analytics
from backend.meeting_store import (
    delete_meeting,
    get_meeting,
    list_meetings,
    save_meeting,
)
from backend.document_generator import DocumentGenerator, DEFAULT_TEMPLATES
from backend.exporter import DocumentExporter

app = FastAPI(
    title="Muhisper - Malaysian Speech-to-Text & Document AI",
    description="Offline Malaysian Malay & Manglish Speech-to-Text with faster-whisper CTranslate2 int8, custom LoRA fine-tuning, and Document AI",
    version="1.1.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

transcriber = WhisperTranscriber.get_instance()
doc_generator = DocumentGenerator()
exporter = DocumentExporter()


class DocumentRequest(BaseModel):
    transcript: str
    template_id: str = "talking_points"
    provider: str = "offline"
    api_key: Optional[str] = None
    custom_prompt: Optional[str] = None
    model_name: Optional[str] = None
    base_url: Optional[str] = None


class ExportRequest(BaseModel):
    title: str = "Dokumen Taklimat"
    content: str
    transcript: str = ""
    format: str = "docx"  # "docx", "pdf", "md", "txt"


@app.get("/api/status")
def get_status():
    """Returns system status, device information, engine, glossary, and model state."""
    sample_path = BASE_DIR / "samples" / "malaysian_speech_sample.mp3"
    return {
        "status": "ready",
        "current_model": transcriber.model_id,
        "engine": transcriber.engine_name,
        "available_models": AVAILABLE_MODELS,
        "glossary": load_glossary(),
        "device": transcriber.device,
        "has_sample_audio": sample_path.exists(),
        "templates": [
            {"id": k, "name": v["name"]}
            for k, v in DEFAULT_TEMPLATES.items()
        ] + [{"id": "custom", "name": "Custom User Prompt"}]
    }


@app.get("/api/glossary")
def get_glossary():
    return {"terms": load_glossary()}


@app.post("/api/glossary")
def update_glossary(payload: Dict[str, Any] = Body(...)):
    raw = payload.get("terms", [])
    if isinstance(raw, str):
        terms = [t.strip() for t in raw.split(",") if t.strip()]
    elif isinstance(raw, list):
        terms = [str(t).strip() for t in raw if str(t).strip()]
    else:
        raise HTTPException(status_code=400, detail="Format glosari tidak sah.")
    saved = save_glossary(terms)
    return {"terms": saved}


@app.get("/api/dataset/stats")
def dataset_stats():
    return get_dataset_stats()


@app.post("/api/dataset/save")
def dataset_save(payload: Dict[str, Any] = Body(...)):
    transcript = str(payload.get("transcript", "")).strip()
    language = str(payload.get("language", "ms")).strip() or "ms"
    try:
        return save_verified_sample(transcript, language=language)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gagal menyimpan sampel: {exc}")


@app.get("/api/dataset/export-zip")
def dataset_export_zip():
    stats = get_dataset_stats()
    if stats["clip_count"] == 0:
        raise HTTPException(status_code=400, detail="Dataset latihan masih kosong.")
    zip_bytes = build_dataset_zip_bytes()
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="malaysian_stt_dataset.zip"'},
    )


@app.get("/api/review/queue")
def review_queue_get():
    return get_review_queue()


@app.post("/api/review/decision")
def review_queue_decision(payload: Dict[str, Any] = Body(...)):
    item_id = str(payload.get("id", "")).strip()
    action = str(payload.get("action", "")).strip()
    transcript = str(payload.get("transcript", ""))
    language = str(payload.get("language", "ms")).strip() or "ms"
    if not item_id or not action:
        raise HTTPException(status_code=400, detail="Parameter 'id' dan 'action' diperlukan.")
    try:
        return submit_review_decision(item_id=item_id, action=action, transcript=transcript, language=language)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gagal mengemas kini semakan: {exc}")


@app.post("/api/review/fetch-more")
def review_queue_fetch_more(payload: Dict[str, Any] = Body(default={})):
    count = int(payload.get("count", 20))
    dataset = str(payload.get("dataset", "")).strip() or None
    try:
        if dataset:
            return fetch_review_batch(count=count, dataset=dataset)
        return fetch_review_batch(count=count)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gagal memuat turun klip tambahan: {exc}")


@app.get("/api/review/audio/{audio_file}")
def review_queue_audio(audio_file: str):
    safe_name = Path(audio_file).name
    wav_path = QUEUE_DIR / safe_name
    if not wav_path.exists() or wav_path.suffix.lower() != ".wav":
        raise HTTPException(status_code=404, detail="Fail audio semakan tidak ditemui.")
    return FileResponse(str(wav_path), media_type="audio/wav", filename=safe_name)


@app.get("/api/meetings")
def meetings_list(q: str = "", limit: int = 50):
    return {"meetings": list_meetings(query=q, limit=limit)}


@app.get("/api/meetings/{meeting_id}")
def meetings_get(meeting_id: str):
    item = get_meeting(meeting_id)
    if not item:
        raise HTTPException(status_code=404, detail="Rekod mesyuarat tidak ditemui.")
    return item


@app.post("/api/meetings")
def meetings_save(payload: Dict[str, Any] = Body(...)):
    transcript = str(payload.get("transcript", "")).strip()
    if not transcript:
        raise HTTPException(status_code=400, detail="Transkripsi kosong.")
    segments = payload.get("segments") or []
    duration_s = float(payload.get("duration_s", 0.0) or 0.0)
    analytics = payload.get("analytics")
    if not analytics:
        analytics = compute_meeting_analytics(segments, transcript, duration_s)
    saved = save_meeting(
        transcript=transcript,
        title=payload.get("title"),
        duration_s=duration_s,
        model_id=str(payload.get("model_id", "")),
        language=str(payload.get("language", "ms")),
        segments=segments,
        analytics=analytics,
        document_md=str(payload.get("document_md", "")),
        template_id=str(payload.get("template_id", "")),
        meeting_id=payload.get("id"),
    )
    return saved


@app.delete("/api/meetings/{meeting_id}")
def meetings_delete(meeting_id: str):
    deleted = delete_meeting(meeting_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Rekod mesyuarat tidak ditemui.")
    return {"deleted": True, "id": meeting_id}


@app.get("/favicon.ico")
def favicon_ico():
    fav = BASE_DIR / "frontend" / "favicon.svg"
    if fav.exists():
        return FileResponse(str(fav), media_type="image/svg+xml")
    raise HTTPException(status_code=404, detail="Favicon not found.")


@app.get("/review")
def review_page():
    review_html = BASE_DIR / "frontend" / "review.html"
    if not review_html.exists():
        raise HTTPException(status_code=404, detail="Halaman semakan tidak ditemui.")
    return FileResponse(str(review_html), media_type="text/html; charset=utf-8")


@app.websocket("/ws/live")
async def websocket_live_transcribe(websocket: WebSocket):
    """Real-time 16 kHz mono Int16 PCM WebSocket dictation endpoint."""
    await websocket.accept()
    params = websocket.query_params
    language = params.get("language") or "ms"
    model_id = transcriber.resolve_model_id(
        params.get("model_id") or "auto",
        language=language,
        mode="live",
    )
    initial_prompt = params.get("initial_prompt") or None

    try:
        await websocket.send_json({"type": "status", "state": "loading", "model_id": model_id})
        await asyncio.to_thread(transcriber.load_model, model_id)
        await websocket.send_json({
            "type": "ready",
            "model_id": model_id,
            "engine": transcriber.engine_name,
        })

        sample_rate = 16000
        all_chunks: List[np.ndarray] = []
        active_chunks: List[np.ndarray] = []
        active_samples = 0
        utt_start_s = 0.0
        total_samples = 0
        trailing_silence_s = 0.0
        has_speech_in_utt = False
        last_infer_samples = 0
        final_segments: List[Dict[str, Any]] = []
        infer_task: Optional[asyncio.Task] = None

        def _join_full(partial_text: str = "") -> str:
            parts = [seg["text"] for seg in final_segments if seg.get("text")]
            if partial_text:
                parts.append(partial_text)
            return " ".join(parts).strip()

        async def _run_inference(buf: np.ndarray, finalize: bool, start_s: float, end_s: float):
            res = await asyncio.to_thread(
                transcriber.transcribe_pcm_chunk,
                buf,
                language,
                model_id,
                initial_prompt,
            )
            txt = res.get("text", "").strip()
            if finalize:
                if txt:
                    final_segments.append({
                        "start": round(start_s, 2),
                        "end": round(end_s, 2),
                        "text": txt,
                    })
                await websocket.send_json({
                    "type": "final",
                    "text": txt,
                    "segments": final_segments,
                    "full_text": _join_full(),
                    "processing_time": res.get("processing_time", 0.0),
                })
            else:
                await websocket.send_json({
                    "type": "partial",
                    "text": txt,
                    "segments": final_segments,
                    "full_text": _join_full(txt),
                    "processing_time": res.get("processing_time", 0.0),
                })

        while True:
            msg = await websocket.receive()
            if msg["type"] == "websocket.disconnect":
                break

            if msg.get("text"):
                try:
                    ctrl = json.loads(msg["text"])
                except Exception:
                    ctrl = {}
                if ctrl.get("type") == "stop":
                    if infer_task and not infer_task.done():
                        await infer_task
                    if active_samples >= 4800 and has_speech_in_utt:
                        buf = np.concatenate(active_chunks)
                        end_s = total_samples / float(sample_rate)
                        await _run_inference(buf, True, utt_start_s, end_s)
                    full_audio = np.concatenate(all_chunks) if all_chunks else None
                    if full_audio is not None:
                        try:
                            stash_last_audio(full_audio, sample_rate=sample_rate)
                        except Exception:
                            pass
                    dur_s = round(total_samples / float(sample_rate), 2)
                    full_text = _join_full()
                    diarized_segs = assign_speakers(full_audio, final_segments, sample_rate=sample_rate)
                    analytics = compute_meeting_analytics(diarized_segs, full_text, dur_s)
                    await websocket.send_json({
                        "type": "done",
                        "text": full_text,
                        "segments": diarized_segs,
                        "analytics": analytics,
                        "duration_seconds": dur_s,
                    })
                    break
                continue

            raw_bytes = msg.get("bytes")
            if not raw_bytes:
                continue

            pcm = np.frombuffer(raw_bytes, dtype=np.int16).astype(np.float32) / 32768.0
            if len(pcm) == 0:
                continue

            all_chunks.append(pcm)
            total_samples += len(pcm)
            chunk_dur = len(pcm) / float(sample_rate)
            rms = float(np.sqrt(np.mean(pcm ** 2)))

            if rms >= 0.012:
                if not has_speech_in_utt:
                    utt_start_s = max(0.0, (total_samples - len(pcm)) / float(sample_rate))
                has_speech_in_utt = True
                trailing_silence_s = 0.0
                active_chunks.append(pcm)
                active_samples += len(pcm)
            elif has_speech_in_utt:
                trailing_silence_s += chunk_dur
                active_chunks.append(pcm)
                active_samples += len(pcm)

            if infer_task and infer_task.done():
                # Propagate any exception cleanly
                _ = infer_task.exception()
                infer_task = None

            if has_speech_in_utt and infer_task is None:
                utt_dur = active_samples / float(sample_rate)
                should_finalize = (trailing_silence_s >= 0.85 and utt_dur >= 0.8) or (utt_dur >= 10.0)
                should_partial = (active_samples - last_infer_samples) >= int(sample_rate * 2.0)

                if should_finalize:
                    buf = np.concatenate(active_chunks)
                    end_s = total_samples / float(sample_rate)
                    active_chunks = []
                    active_samples = 0
                    last_infer_samples = 0
                    trailing_silence_s = 0.0
                    has_speech_in_utt = False
                    infer_task = asyncio.create_task(_run_inference(buf, True, utt_start_s, end_s))
                elif should_partial:
                    buf = np.concatenate(active_chunks)
                    last_infer_samples = active_samples
                    end_s = total_samples / float(sample_rate)
                    infer_task = asyncio.create_task(_run_inference(buf, False, utt_start_s, end_s))

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        try:
            await websocket.send_json({"type": "error", "detail": str(exc)})
        except Exception:
            pass


@app.post("/api/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: str = Form("ms"),
    model_id: Optional[str] = Form("auto"),
    initial_prompt: Optional[str] = Form(None),
    timestamps: Any = Form(True)
):
    """
    Transcribes an uploaded audio file (or mic recording) using Malaysian Whisper.
    """
    try:
        content = await file.read()
        if not content or len(content) == 0:
            raise HTTPException(status_code=400, detail="Fail audio kosong atau tidak dapat dibaca.")

        use_timestamps = str(timestamps).lower() in ("true", "1", "yes")

        # Save to temporary file with extension
        suffix = Path(file.filename or "recording.webm").suffix or ".webm"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        try:
            result = transcriber.transcribe(
                audio_source=tmp_path,
                language=language,
                model_id=model_id or "auto",
                initial_prompt=initial_prompt,
                return_timestamps=use_timestamps
            )
            result["filename"] = file.filename
            return result
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Ralat Transkripsi: {str(e)}")


@app.post("/api/polish-transcript")
async def polish_transcript(req: Dict[str, Any] = Body(...)):
    """
    Polishes punctuation, capitalization, and minor phonetic errors in transcript.
    """
    raw_text = req.get("text", "").strip()
    if not raw_text:
        raise HTTPException(status_code=400, detail="Teks transkripsi kosong.")

    provider = req.get("provider", "offline")
    api_key = req.get("api_key")

    prompt = (
        "Anda adalah pakar penyunting transkripsi Bahasa Melayu dan Manglish. "
        "Sila kemas kini teks transkripsi pertuturan di bawah dengan membetulkan tanda baca, huruf besar/kecil, "
        "dan kesilapan fonetik kecil. JANGAN ubah maksud perbualan atau buang perkataan penting. "
        "Kembalikan HANYA teks transkripsi yang telah dikemaskini tanpa sebarang mukadimah atau penerangan.\n\n"
        f"Teks Asal:\n\"\"\"{raw_text}\"\"\""
    )

    result = await doc_generator.generate_document(
        transcript=raw_text,
        template_id="custom",
        provider=provider,
        api_key=api_key,
        custom_prompt=prompt
    )
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("error", "Gagal mengemas kini teks."))
    return {"polished_text": result["content"].strip()}


@app.post("/api/transcribe-sample")
async def transcribe_sample(
    language: str = Body("ms", embed=True),
    timestamps: bool = Body(True, embed=True)
):
    """
    Quick test route that transcribes the included Malaysian speech sample.
    """
    sample_path = BASE_DIR / "samples" / "malaysian_speech_sample.mp3"
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample audio file not found on disk.")

    result = transcriber.transcribe(
        audio_source=str(sample_path),
        language=language,
        return_timestamps=timestamps
    )
    result["filename"] = "malaysian_speech_sample.mp3"
    return result


@app.post("/api/generate-document")
async def generate_document(req: DocumentRequest):
    """
    Generates structured talking points, minutes, or briefing note from transcript.
    """
    result = await doc_generator.generate_document(
        transcript=req.transcript,
        template_id=req.template_id,
        provider=req.provider,
        api_key=req.api_key,
        custom_prompt=req.custom_prompt,
        model_name=req.model_name,
        base_url=req.base_url
    )
    if not result.get("success", False):
        raise HTTPException(status_code=400, detail=result.get("error", "Generation failed."))
    return result


@app.post("/api/export")
async def export_document(req: ExportRequest):
    """
    Exports generated document to Word (.docx), PDF (.pdf), Markdown (.md), or Plain Text (.txt).
    """
    fmt = req.format.lower().strip()
    safe_title = "".join(c for c in req.title if c.isalnum() or c in (" ", "_", "-")).strip() or "Dokumen"

    if fmt == "docx":
        data = exporter.export_docx(req.title, req.content, req.transcript)
        filename = f"{safe_title}.docx"
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        return Response(
            content=data,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    elif fmt == "pdf":
        data = exporter.export_pdf(req.title, req.content, req.transcript)
        filename = f"{safe_title}.pdf"
        media_type = "application/pdf"
        return Response(
            content=data,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    elif fmt == "md":
        data = exporter.export_markdown(req.title, req.content, req.transcript)
        filename = f"{safe_title}.md"
        media_type = "text/markdown; charset=utf-8"
        return Response(
            content=data.encode("utf-8"),
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    elif fmt == "txt":
        data = exporter.export_text(req.title, req.content, req.transcript)
        filename = f"{safe_title}.txt"
        media_type = "text/plain; charset=utf-8"
        return Response(
            content=data.encode("utf-8"),
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    else:
        raise HTTPException(status_code=400, detail=f"Unsupported format '{fmt}'. Choose 'docx', 'pdf', 'md', or 'txt'.")


# Serve sample audio files
samples_dir = BASE_DIR / "samples"
if samples_dir.exists():
    app.mount("/samples", StaticFiles(directory=str(samples_dir)), name="samples")

# Serve Frontend static assets
frontend_dir = BASE_DIR / "frontend"
if frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")

