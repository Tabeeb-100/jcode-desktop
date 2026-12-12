@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0.."
rem verify-v2.cmd - Jcode Desktop v2 verification (Windows cmd.exe only)
rem Usage: scripts\verify-v2.cmd            quick checks only (default)
rem        scripts\verify-v2.cmd pack        quick checks + electron-builder dir build
rem        scripts\verify-v2.cmd full        alias for pack
rem Exit code: 0 = all FAIL-level checks passed, 1 = at least one failure.
rem WARN items do not fail the run (missing node_modules on a fresh clone).

set "MODE=%~1"
if "%MODE%"=="" set "MODE=quick"
if /i "%MODE%"=="full" set "MODE=pack"
set FAILURES=0
set WARNINGS=0

echo ============================================================
echo  Jcode Desktop verify-v2  mode=%MODE%
echo  cwd: %CD%
echo ============================================================

rem ---------- toolchain ----------
echo.
echo [1/5] Toolchain
where node >nul 2>nul
if errorlevel 1 goto :no_node
for /f "delims=" %%v in ('node --version 2^>nul') do echo   node      %%v
for /f "delims=" %%v in ('npm --version 2^>nul') do echo   npm       %%v
goto :node_ok
:no_node
echo   FAIL: node not found on PATH. Install Node LTS first.
set /a FAILURES+=1
goto :after_node
:node_ok
:after_node

rem ---------- node --check ----------
echo.
echo [2/5] Syntax: node --check on app JS ^(not node_modules^)
if errorlevel 1 rem placeholder no-op
where node >nul 2>nul
if errorlevel 1 goto :skip_syntax
for %%f in (main.js preload.js renderer\app.js renderer\stage.js) do call :check_js "%%f"
goto :syntax_done
:skip_syntax
echo   SKIP: node missing, syntax checks skipped.
:syntax_done

rem ---------- package.json parse ----------
echo.
echo [3/5] package.json parses as JSON
if exist package.json (
  node -e "JSON.parse(require('fs').readFileSync('package.json','utf8'));console.log('  OK  package.json')" 2>nul
  if errorlevel 1 (
    echo   FAIL  package.json - JSON parse error
    set /a FAILURES+=1
  )
) else (
  echo   FAIL  package.json - missing at repo root
  set /a FAILURES+=1
)

rem ---------- referenced assets ----------
echo.
echo [4/5] Referenced assets exist
echo   Sources: main.js ^(preload.js, assets\icon.ico, renderer\index.html^),
echo            renderer\index.html ^(logo.png, styles.css, stage.css,
echo            swarm-mesh.jpg, app.js, stage.js^), renderer\app.js ^(logo.png^),
echo            package.json build ^(main.js, preload.js, assets/**,
echo            renderer/**, assets\icon.ico^)
for %%f in (main.js preload.js package.json renderer\index.html renderer\styles.css renderer\stage.css renderer\app.js renderer\stage.js renderer\logo.png renderer\swarm-mesh.jpg assets\icon.ico) do if exist "%%f" (echo   OK    %%f) else (echo   FAIL  %%f - MISSING & set /a FAILURES+=1)
for %%f in (assets\logo-256.png renderer\logo-full.jpg assets\logo.jpg assets\swarm-mesh.jpg) do if exist "%%f" (echo   OK    %%f ^(optional^)) else (echo   WARN  %%f - missing ^(optional^) & set /a WARNINGS+=1)
if exist "node_modules\electron\dist\electron.exe" (
  echo   OK    node_modules\electron\dist\electron.exe
) else (
  echo   WARN  node_modules\electron - run: npm install
  set /a WARNINGS+=1
)
if exist "node_modules\.bin\electron-builder.cmd" (
  echo   OK    node_modules\.bin\electron-builder.cmd
) else (
  echo   WARN  electron-builder not installed - run: npm install
  set /a WARNINGS+=1
)

rem ---------- optional: electron-builder dir build ----------
echo.
echo [5/5] electron-builder dir build
if /i not "%MODE%"=="pack" (
  echo   SKIP  mode=%MODE% - run: scripts\verify-v2.cmd pack
  echo         ^(builds dist\win-unpacked\Jcode.exe via: npm run dist:dir^)
  goto :build_done
)
echo   Running: call npm run dist:dir
echo   ^(equivalent: node_modules\.bin\electron-builder.cmd --win dir --x64^)
call npm run dist:dir
if errorlevel 1 (
  echo   FAIL  electron-builder --win dir exited non-zero
  set /a FAILURES+=1
  goto :build_done
)
if exist "dist\win-unpacked\Jcode.exe" (
  echo   OK    dist\win-unpacked\Jcode.exe produced
  for %%f in ("dist\win-unpacked\Jcode.exe") do echo         size: %%~zf bytes
) else (
  echo   FAIL  dist\win-unpacked\Jcode.exe not found after build
  set /a FAILURES+=1
)
:build_done

rem ---------- summary ----------
echo.
echo ============================================================
echo  RESULT: failures=!FAILURES!  warnings=!WARNINGS!
if not "!FAILURES!"=="0" (
  echo  VERDICT: FAIL - fix FAIL lines above ^(or note pre-existing
  echo           failures in docs\agents\build-qa.md^). Other lanes'
  echo           files are not edited by this script.
  endlocal & exit /b 1
)
echo  VERDICT: PASS ^(quick checks^)
echo  Next: launch + screenshots - see docs\agents\build-qa.md
endlocal & exit /b 0

:check_js
node --check "%~1" >nul 2>nul
if errorlevel 1 (
  echo   FAIL  %~1 - node --check failed
  set /a FAILURES+=1
) else (
  echo   OK    %~1
)
exit /b 0
