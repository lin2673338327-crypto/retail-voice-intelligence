@echo off
setlocal
cd /d "%~dp0"
echo Open http://127.0.0.1:5174/ in your browser when ready.
python -X utf8 serve.py
if errorlevel 1 pause
