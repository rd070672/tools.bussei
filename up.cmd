@echo off
setlocal
set "GIT_PAGER=cat"
cd /d "%~dp0" || exit /b 1
set "DEPS=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies"
where git >nul 2>&1 || set "PATH=%DEPS%\native\git\cmd;%PATH%"
if /i "%~1"=="--check" (
  git status --short --branch
  if errorlevel 1 exit /b 1
  exit /b 0
)
if not "%~1"=="" (echo Usage: .\up [--check] & exit /b 2)
set "BRANCH="
set "TARGET="
for /f "delims=" %%B in ('git branch --show-current') do set "BRANCH=%%B"
for /f "delims=" %%R in ('git remote get-url --push origin') do set "TARGET=%%R"
if not "%BRANCH%"=="main" (echo Expected main. 1>&2 & exit /b 1)
if not "%TARGET%"=="https://rd070672@github.com/rd070672/tools.bussei.git" (echo Unexpected push target. 1>&2 & exit /b 1)
git diff --cached --quiet || exit /b 1
set "REMOTE=%BUSSEI_FETCHED_MAIN%"
if defined REMOTE goto fetched
git fetch --no-tags origin main || exit /b 1
for /f "delims=" %%S in ('git rev-parse FETCH_HEAD') do set "REMOTE=%%S"
if not defined REMOTE exit /b 1
:fetched
git merge-base --is-ancestor "%REMOTE%" HEAD || exit /b 1
rem Include removals of tracked Python scripts even when the directory is gone.
for /f "delims=" %%F in ('git ls-files --deleted -- scripts/*.py') do (
  git add -u -- "%%F" || exit /b 1
)
if "%BUSSEI_JA_ONLY%"=="1" (
  git add -- src .vitepress/theme .vitepress/old-addresses.mjs .vitepress/config.mts .vitepress/digest.mjs .vitepress/math-cache.mjs .vitepress/phase-equations.mjs tests package.json package-lock.json README.md up.cmd test.cmd .github/workflows/deploy.yml ":(exclude).vitepress/theme/english" || exit /b 1
) else (
  git add -- src .vitepress/theme .vitepress/old-addresses.mjs .vitepress/config.mts .vitepress/digest.mjs .vitepress/math-cache.mjs .vitepress/phase-equations.mjs tests package.json package-lock.json README.md up.cmd test.cmd .github/workflows/deploy.yml || exit /b 1
)
git -c core.whitespace=cr-at-eol diff --cached --check || exit /b 1
git diff --cached --quiet
if errorlevel 1 git commit -m "Update tools.bussei"
if errorlevel 1 exit /b 1
for /f "delims=" %%S in ('git rev-parse HEAD') do if "%%S"=="%REMOTE%" exit /b 0
git push origin main
exit /b %errorlevel%
