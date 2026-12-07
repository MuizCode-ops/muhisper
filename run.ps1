# Malaysian Whisper STT & Document AI Launcher
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Malaysian Whisper Speech-to-Text & Document AI" -ForegroundColor Yellow
Write-Host "  Model: mesolitica/malaysian-whisper-base" -ForegroundColor Green
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Memulakan pelayan di http://localhost:8000 ..." -ForegroundColor White

Start-Process "http://localhost:8000"
python cli.py serve --port 8000

