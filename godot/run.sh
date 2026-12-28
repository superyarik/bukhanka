#!/bin/sh
# Launch this project with the standard Godot 4 editor, including from Finder.
set -eu
project_dir=$(CDPATH= cd -P "$(dirname "$0")" && pwd)
engine=${GODOT4:-}
if [ -z "$engine" ]; then
    for candidate in "/Applications/Godot.app/Contents/MacOS/Godot" "$HOME/Applications/Godot.app/Contents/MacOS/Godot" godot4 godot; do
        if command -v "$candidate" >/dev/null 2>&1; then
            engine=$candidate
            break
        fi
    done
fi
if [ -z "$engine" ] || ! command -v "$engine" >/dev/null 2>&1; then
    echo 'Установите Godot 4.8 Standard или задайте GODOT4. Можно открыть project.godot в редакторе и нажать F5.' >&2
    exit 1
fi
case $("$engine" --version) in
    4.*) ;;
    *) echo 'Для проекта нужен Godot 4. Проверенная версия — 4.8 Standard.' >&2; exit 1 ;;
esac
for asset in project.godot test.tscn test.gd expedition.gd expedition.gdshader expedition.json pivots.json colliders.json vehicle/UAZ-v10-LOD0.glb vehicle/UAZ-v10-LOD1.glb vehicle/UAZ-v10-LOD2.glb vehicle/UAZ-v10-LOD3.glb vehicle/UAZ-Expedition-LOD0.glb vehicle/UAZ-Expedition-LOD1.glb vehicle/UAZ-Expedition-LOD2.glb vehicle/UAZ-Expedition-LOD3.glb yard/driver.glb yard/mechanisms.wav; do
    if [ ! -s "$project_dir/$asset" ]; then
        echo "Не найден $asset. Распакуйте весь архив в одну папку." >&2
        exit 1
    fi
done
# Godot imports only changed and missing resources. Never rely on a .godot
# directory copied from another platform or a partially completed import.
echo 'Godot проверяет модели, текстуры и звук…'
"$engine" --headless --path "$project_dir" --import
echo 'Z — смена машины. 5 / 6 / 7 / L / F6 — пассажирская / оранжевая / защитная / 65 лет / Mint.'
echo 'WASD — за руль. Пробел — тормоз. C — вид сзади. B — кабина. Tab — клавиши.'
exec "$engine" --path "$project_dir" "$@"
