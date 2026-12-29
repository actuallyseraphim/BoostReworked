#!/usr/bin/env bash
# Recompile Panorama files on save. Usage: ./panowatch [addon]
set -euo pipefail

addon=${1:-boost_rework}
root="$HOME/.local/share/dota2-workshop-tools"
pfx="$root/.dota2_tools/rc_prefix"
proton="$HOME/.steam/steam/steamapps/common/Proton - Experimental"
dir="$root/content/dota_addons/$addon/panorama"

[[ -d $dir ]] || { echo "no such directory: $dir" >&2; exit 1; }
[[ -f $pfx/pfx/system.reg ]] || { echo "compiler prefix missing: $pfx" >&2; exit 1; }
command -v inotifywait >/dev/null || { echo "install inotify-tools" >&2; exit 1; }

compile() {
  (
    cd "$root/game/bin/win64"
    WINEPREFIX="$pfx/pfx" WINEDEBUG=-all DXVK_LOG_LEVEL=none \
    WINEDLLOVERRIDES="dxgi,d3d11,d3d10core,d3d9,d3d12,d3d12core=n,b" \
    "$proton/files/bin/wine" resourcecompiler.exe -f -nop4 \
      -game "Z:$root/game/dota" -i "Z:$1"
  ) </dev/null 2>&1   # keep wine from eating the watcher's input
}

echo "watching $dir"
inotifywait -m -q -r -e close_write,moved_to --format '%w%f' "$dir" |
while IFS= read -r f; do
  case $f in
    *.js|*.xml|*.css)
      echo "[$(date +%T)] ${f#"$dir"/}"
      compile "$f" | grep -iE 'compiled,|error|failed' || echo "  no summary, compiler probably crashed"
      ;;
  esac
done
