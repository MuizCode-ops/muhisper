import argparse
import asyncio
import os
import sys
from pathlib import Path

# Ensure root directory is on sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from backend.transcriber import WhisperTranscriber
from backend.document_generator import DocumentGenerator, DEFAULT_TEMPLATES
from backend.exporter import DocumentExporter


def main():
    parser = argparse.ArgumentParser(
        description="Malaysian Speech-to-Text & Document AI CLI (mesolitica/malaysian-whisper-base)"
    )
    subparsers = parser.add_subparsers(dest="command", help="Command to run")

    # Transcribe & Summarize Command
    run_parser = subparsers.add_parser("process", help="Transcribe audio and generate talking points / documents")
    run_parser.add_argument("audio", help="Path to input audio file (MP3, WAV, M4A, etc.)")
    run_parser.add_argument("--model", "-m", default="mesolitica/malaysian-whisper-small", choices=["mesolitica/malaysian-whisper-small", "mesolitica/malaysian-whisper-base"], help="Model size (default: small)")
    run_parser.add_argument("--prompt", help="Context / vocabulary hint (names, acronyms, topic)")
    run_parser.add_argument("--language", "-l", default="ms", choices=["ms", "en", "auto"], help="Language (default: ms)")
    run_parser.add_argument("--template", "-t", default="talking_points", choices=list(DEFAULT_TEMPLATES.keys()), help="Template type")
    run_parser.add_argument("--provider", "-p", default="offline", choices=["offline", "gemini", "ollama", "openai"], help="AI Provider")
    run_parser.add_argument("--api-key", "-k", default=os.environ.get("GEMINI_API_KEY") or os.environ.get("OPENAI_API_KEY"), help="API Key for Gemini or OpenAI")
    run_parser.add_argument("--export-docx", help="Output path for Word .docx document")
    run_parser.add_argument("--export-pdf", help="Output path for PDF document")
    run_parser.add_argument("--export-txt", help="Output path for plain text transcript")

    # Serve Command
    serve_parser = subparsers.add_parser("serve", help="Launch the Web Application server")
    serve_parser.add_argument("--host", default="127.0.0.1", help="Host to bind to (default: 127.0.0.1)")
    serve_parser.add_argument("--port", type=int, default=8000, help="Port to bind to (default: 8000)")

    args = parser.parse_args()

    if args.command == "serve" or len(sys.argv) == 1:
        import uvicorn
        port = getattr(args, "port", 8000)
        host = getattr(args, "host", "127.0.0.1")
        print(f"\n🚀 Melancarkan Web App di: http://{host}:{port}")
        uvicorn.run("backend.app:app", host=host, port=port, reload=False)
        return

    if args.command == "process":
        audio_path = Path(args.audio)
        if not audio_path.exists():
            print(f"❌ Error: Audio file '{args.audio}' does not exist.")
            sys.exit(1)

        print(f"🎙️ Transcribing '{audio_path.name}' using {args.model}...")
        transcriber = WhisperTranscriber.get_instance()
        res = transcriber.transcribe(str(audio_path), language=args.language, model_id=args.model, initial_prompt=args.prompt)

        print(f"✅ Transkripsi Selesai ({res['processing_time']}s, Durasi: {res['duration_seconds']}s):")
        print("-" * 60)
        print(res["text"])
        print("-" * 60)

        # Generate Document
        print(f"\n🤖 Menjana Dokumen menggunakan templat '{args.template}' (Provider: {args.provider})...")
        doc_gen = DocumentGenerator()
        doc_res = asyncio.run(
            doc_gen.generate_document(
                transcript=res["text"],
                template_id=args.template,
                provider=args.provider,
                api_key=args.api_key
            )
        )

        if not doc_res.get("success"):
            print(f"❌ Document Generation Error: {doc_res.get('error')}")
            sys.exit(1)

        print(f"✅ Dokumen Dijana:\n")
        print(doc_res["content"])

        exporter = DocumentExporter()
        title = doc_res["template"]

        if args.export_docx:
            data = exporter.export_docx(title, doc_res["content"], res["text"])
            with open(args.export_docx, "wb") as f:
                f.write(data)
            print(f"📄 Word Document disimpan ke: {args.export_docx}")

        if args.export_pdf:
            data = exporter.export_pdf(title, doc_res["content"], res["text"])
            with open(args.export_pdf, "wb") as f:
                f.write(data)
            print(f"📕 PDF disimpan ke: {args.export_pdf}")

        if args.export_txt:
            with open(args.export_txt, "w", encoding="utf-8") as f:
                f.write(res["text"])
            print(f"📝 Transkrip teks disimpan ke: {args.export_txt}")


if __name__ == "__main__":
    main()

