import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "meetings.db"


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS meetings (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                duration_s REAL DEFAULT 0.0,
                model_id TEXT DEFAULT '',
                language TEXT DEFAULT 'ms',
                transcript TEXT NOT NULL,
                segments_json TEXT DEFAULT '[]',
                analytics_json TEXT DEFAULT '{}',
                document_md TEXT DEFAULT '',
                template_id TEXT DEFAULT ''
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_meetings_created ON meetings(created_at DESC)"
        )


def _auto_title(transcript: str, fallback: str = "Mesyuarat") -> str:
    clean = " ".join((transcript or "").strip().split())
    if not clean:
        return fallback
    words = clean.split()[:7]
    title = " ".join(words)
    if len(clean.split()) > 7:
        title += "..."
    return title


def save_meeting(
    transcript: str,
    title: Optional[str] = None,
    duration_s: float = 0.0,
    model_id: str = "",
    language: str = "ms",
    segments: Optional[List[Dict[str, Any]]] = None,
    analytics: Optional[Dict[str, Any]] = None,
    document_md: str = "",
    template_id: str = "",
    meeting_id: Optional[str] = None,
) -> Dict[str, Any]:
    init_db()
    mid = meeting_id or f"mtg_{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    final_title = (title or "").strip() or _auto_title(transcript)
    seg_json = json.dumps(segments or [], ensure_ascii=False)
    ana_json = json.dumps(analytics or {}, ensure_ascii=False)

    with _connect() as conn:
        existing = conn.execute("SELECT id, created_at FROM meetings WHERE id = ?", (mid,)).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE meetings
                SET title = ?, duration_s = ?, model_id = ?, language = ?,
                    transcript = ?, segments_json = ?, analytics_json = ?,
                    document_md = ?, template_id = ?
                WHERE id = ?
                """,
                (
                    final_title,
                    float(duration_s or 0.0),
                    model_id or "",
                    language or "ms",
                    transcript or "",
                    seg_json,
                    ana_json,
                    document_md or "",
                    template_id or "",
                    mid,
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO meetings (
                    id, title, created_at, duration_s, model_id, language,
                    transcript, segments_json, analytics_json, document_md, template_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    mid,
                    final_title,
                    now,
                    float(duration_s or 0.0),
                    model_id or "",
                    language or "ms",
                    transcript or "",
                    seg_json,
                    ana_json,
                    document_md or "",
                    template_id or "",
                ),
            )
    return get_meeting(mid)  # type: ignore[return-value]


def _row_to_dict(row: sqlite3.Row, include_full: bool = True) -> Dict[str, Any]:
    transcript = row["transcript"] or ""
    analytics = {}
    try:
        analytics = json.loads(row["analytics_json"] or "{}")
    except Exception:
        analytics = {}

    item: Dict[str, Any] = {
        "id": row["id"],
        "title": row["title"],
        "created_at": row["created_at"],
        "duration_s": round(float(row["duration_s"] or 0.0), 1),
        "model_id": row["model_id"] or "",
        "language": row["language"] or "ms",
        "word_count": len(transcript.split()) if transcript.strip() else 0,
        "speaker_count": len(analytics.get("speakers", [])),
        "has_document": bool((row["document_md"] or "").strip()),
        "snippet": (transcript[:140] + "...") if len(transcript) > 140 else transcript,
    }
    if include_full:
        try:
            item["segments"] = json.loads(row["segments_json"] or "[]")
        except Exception:
            item["segments"] = []
        item["transcript"] = transcript
        item["analytics"] = analytics
        item["document_md"] = row["document_md"] or ""
        item["template_id"] = row["template_id"] or ""
    return item


def list_meetings(query: str = "", limit: int = 50) -> List[Dict[str, Any]]:
    init_db()
    q = (query or "").strip()
    with _connect() as conn:
        if q:
            like = f"%{q}%"
            rows = conn.execute(
                """
                SELECT * FROM meetings
                WHERE title LIKE ? OR transcript LIKE ? OR document_md LIKE ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (like, like, like, max(1, min(int(limit), 200))),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM meetings ORDER BY created_at DESC LIMIT ?",
                (max(1, min(int(limit), 200)),),
            ).fetchall()
    return [_row_to_dict(r, include_full=False) for r in rows]


def get_meeting(meeting_id: str) -> Optional[Dict[str, Any]]:
    init_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM meetings WHERE id = ?", (meeting_id,)).fetchone()
    if not row:
        return None
    return _row_to_dict(row, include_full=True)


def delete_meeting(meeting_id: str) -> bool:
    init_db()
    with _connect() as conn:
        cur = conn.execute("DELETE FROM meetings WHERE id = ?", (meeting_id,))
        return cur.rowcount > 0
