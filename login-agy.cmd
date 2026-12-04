@echo off
REM Login de la Antigravity CLI. Usa la ruta completa para no depender del PATH
REM ni de la politica de ejecucion de PowerShell (los .ps1 estan bloqueados).
REM Se abre la CLI, imprime una URL de Google, inicias sesion y listo: las
REM corridas headless del puente MCP reutilizan esas credenciales.
echo Iniciando sesion en Antigravity CLI...
echo.
"%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.AntigravityCLI_Microsoft.Winget.Source_8wekyb3d8bbwe\agy.exe"
