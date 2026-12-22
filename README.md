# Team Tanks Armageddon • Offline practice

Open **index.html** in a desktop browser, select **Play**, and choose a terrain. No installation, account, or server is needed for practice. On GitHub, download the raw HTML file first.

Drive into a tower ring and stay there until the light turns blue. Your team earns one point per second for each tower held. First to 90 wins. Green pickups repair armor and yellow ones grant rapid fire.

| Action | Key |
|---|---|
| Drive and turn | WASD or arrows |
| Aim | Mouse or Q / E |
| Recenter | R |
| Shoot | Left click or left Ctrl |
| Boost | Shift |
| Jump | Space |
| Fullscreen | F |
| Pause | P or Esc |

The browser game is an unofficial practice companion. The title and level screens use captures from the supplied Team Tanks 3.0 client. The 3D vehicles, training field, bots, scoring and physics run separately in JavaScript. Five terrain themes share a single layout. The browser build has no connection to Gamevial accounts or servers.

## Original Windows client

**teamtanks.zip** is the supplied archive, unchanged. It contains one Windows Shockwave executable and no source or server. The game reaches the level selector offline, but no multiplayer match was available there.

On this Ubuntu desktop, run **bash original.sh** from the project directory to view the original client in an isolated window. Close the window to quit. The optional launcher uses Bubblewrap, a nested Xephyr display and a temporary Wine prefix with no network or sound. It requires X11 or Xwayland, xwininfo, xkbcomp, curl, unzip and Ubuntu package access for missing tools. On a fresh checkout it downloads a checksum-pinned Wine 11 build and extracts Xephyr and xdotool locally. Allow about 1.5 GB including temporary files. This is separate from the standalone browser game.

## Rebuild practice mode

Use Node.js, run npm ci and npm run build. Three.js and Barlow license notices are included. Gamevial artwork and the original program remain the property of their respective owners.
