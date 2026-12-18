@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>&1 || set "PATH=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin;%PATH%"
node --test tests/*.test.mjs
exit /b %errorlevel%
