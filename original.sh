#!/bin/bash
# Optional original client viewer, Ubuntu x86_64. Isolate the legacy player and its display.
set -eu
cd "$(dirname "$0")"
base=$PWD
runtime="$PWD/.runtime"
mkdir -p "$runtime"
cd "$runtime"
if [[ ! -x wine/bin/wine ]]; then
  curl -fL https://github.com/Kron4ek/Wine-Builds/releases/download/11.0/wine-11.0-amd64-wow64.tar.xz -o wine.tar.xz
  echo '39574efa1132c3ca0d5c77dd2eddbe4a49cca0d6cc2c290ff4924493a1c40314  wine.tar.xz' | sha256sum -c -
  mkdir -p wine
  tar xf wine.tar.xz --strip-components=1 -C wine
  rm wine.tar.xz
fi
if [[ ! -x local/usr/bin/Xephyr || ! -x local/usr/bin/xdotool ]]; then
  apt download xserver-xephyr xdotool libxdo3
  for deb in xserver-xephyr*.deb xdotool*.deb libxdo3*.deb;do dpkg-deb -x "$deb" local;done
fi
[[ ! -e /tmp/.X11-unix/X88 ]] || { echo 'Display 88 already in use.'; exit 1; }
scratch=$(mktemp -d "$runtime"/session.XXXXXXXX)
mkdir "$scratch"/{game,state}
unzip -p "$base/teamtanks.zip" teamtanks.exe > "$scratch/game/teamtanks.exe"
echo "c4f2823499146f0ed3ea8c6e4eddc5f1669f83a27bf3ec2ca995ab1b1533009f  $scratch/game/teamtanks.exe" | sha256sum -c -
local/usr/bin/Xephyr :88 -screen 1024x768 -extension MIT-SHM -nolisten tcp -noreset -title 'Team Tanks 3.0 • Offline client viewer' &
viewer=$!
trap 'kill "$viewer" 2>/dev/null || true; rm -r -- "$scratch"' EXIT
for i in {1..100}; do if DISPLAY=:88 xwininfo -root >/dev/null 2>&1;then break;fi;sleep .1;done
kill -0 "$viewer"
(
export DISPLAY=:88 LD_LIBRARY_PATH="$runtime/local/usr/lib/x86_64-linux-gnu"
for i in {1..600};do
  id=$(xwininfo -root -tree | awk '/"teamtanks".*800x600/{print $1;exit}')
  if [[ -n "$id" ]];then
    sleep .5
    local/usr/bin/xdotool windowmove "$id" 0 0 windowsize "$id" 1024 768 windowfocus "$id"
    break
  fi
  sleep .2
done
) &
bwrap --unshare-all --die-with-parent --new-session --clearenv --ro-bind /usr /usr --symlink usr/lib /lib --symlink usr/lib64 /lib64 --symlink usr/bin /bin --ro-bind /etc/fonts /etc/fonts --ro-bind /etc/ld.so.cache /etc/ld.so.cache --proc /proc --dev /dev --tmpfs /tmp --ro-bind /tmp/.X11-unix/X88 /tmp/.X11-unix/X88 --ro-bind "$PWD/wine" /wine --ro-bind "$scratch/game" /game --bind "$scratch/state" /state --setenv WINEDEBUG -all --setenv DISPLAY :88 --setenv HOME /state --setenv WINEPREFIX /state/prefix --setenv LANG C.UTF-8 --setenv PATH /wine/bin:/usr/bin --setenv WINEDLLOVERRIDES "mscoree,mshtml,winemenubuilder.exe=" --chdir /game /wine/bin/wine teamtanks.exe
