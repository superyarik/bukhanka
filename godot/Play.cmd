@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "ENGINE="
if not "%~1"=="" set "ENGINE=%~f1"
if not defined ENGINE if defined GODOT4 set "ENGINE=%GODOT4%"
if not defined ENGINE for %%E in (godot4.exe godot.exe) do if not defined ENGINE if not "%%~$PATH:E"=="" set "ENGINE=%%~$PATH:E"
if not defined ENGINE (
  echo Open project.godot in Godot 4.8 Standard and press F5.
  echo Or drop the Godot editor EXE onto Play.cmd.
  goto error
)
if not exist "%ENGINE%" goto error
for %%F in (project.godot test.tscn test.gd expedition.gd expedition.gdshader expedition.json pivots.json colliders.json vehicle\UAZ-v10-LOD0.glb vehicle\UAZ-v10-LOD1.glb vehicle\UAZ-v10-LOD2.glb vehicle\UAZ-v10-LOD3.glb vehicle\UAZ-Expedition-LOD0.glb vehicle\UAZ-Expedition-LOD1.glb vehicle\UAZ-Expedition-LOD2.glb vehicle\UAZ-Expedition-LOD3.glb yard\driver.glb yard\mechanisms.wav) do if not exist "%%F" (
  echo Missing %%F. Extract the entire ZIP into one folder.
  goto error
)
echo Preparing Godot assets...
"%ENGINE%" --headless --path . --import
if errorlevel 1 goto error
echo Z cycles vehicles. 5 passenger, 6 orange expedition, 7 olive expedition, L 65th anniversary, F6 Mint.
"%ENGINE%" --path .
if errorlevel 1 goto error
popd
exit /b 0

:error
echo Check README.md for setup and troubleshooting.
popd
pause
exit /b 1
