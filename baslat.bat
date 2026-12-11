@echo off
rem Uygulamayi bilgisayarda acar: http://localhost:8000
rem Kapatmak icin bu pencereyi kapat.
cd /d "%~dp0"
start "" http://localhost:8000
python -m http.server 8000
