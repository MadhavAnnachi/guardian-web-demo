#!/usr/bin/env bash
# Rebuild site/ from guardian-v2.
#   GUARDIAN_V2  path to a guardian-v2 checkout (default: ../guardian-v2 next to this repo)
#   UNITY        Unity 6000.7 editor executable with the WebGL module
#   PROJECT      Unity project to build (default: $GUARDIAN_V2/unity/GuardianXR). On WSL, point this at a
#                Windows-side copy and pass the matching Windows path in PROJECT_ARG.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
v2="${GUARDIAN_V2:-$here/../guardian-v2}"
project="${PROJECT:-$v2/unity/GuardianXR}"
project_arg="${PROJECT_ARG:-$project}"
: "${UNITY:?set UNITY to the Unity 6000.7 editor executable}"

# 1. The in-page bridge, bundled from guardian-v2/bridge/src.
(cd "$here/sim" && npm ci --silent && GUARDIAN_V2="$v2" node build.mjs)

# 2. The page template goes into the Unity project (git-ignored there).
tpl="$project/Assets/WebGLTemplates/Guardian"
rm -rf "$tpl" && mkdir -p "$tpl" && cp -r "$here/template/." "$tpl/"

# 3. Unity WebGL player.
"$UNITY" -batchmode -quit -projectPath "$project_arg" \
  -executeMethod Guardian.XR.Editor.GuardianBuild.BuildWebGL -logFile -

# 4. Publish into site/.
rm -rf "$here/site" && cp -r "$project/Builds/WebGL" "$here/site"
rm -f "$here/site/vercel.json"
commit="$(git -C "$v2" rev-parse --short HEAD 2>/dev/null || echo unknown)"
printf 'Built from guardian-v2 %s on %s\n' "$commit" "$(date -u +%Y-%m-%dT%H:%MZ)" > "$here/site/BUILD.txt"
echo "site/ rebuilt from guardian-v2 $commit"
