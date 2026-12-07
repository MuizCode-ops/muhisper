@echo off
title Malaysian Whisper STT & Document AI
cd /d "%~dp0"

echo ========================================================
echo   Malaysian Whisper Speech-to-Text & Document AI
echo   Model: mesolitica/malaysian-whisper-base
echo ========================================================
echo.
echo Memulakan pelayan web di http://localhost:8000 ...
echo Sila tunggu sebentar...
echo.

start "" "http://localhost:8000"
python cli.py serve --port 8000

pause

