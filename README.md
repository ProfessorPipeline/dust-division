# TeamTanks Armageddon

An unofficial web adaptation based on the provided [Gamevial TeamTanks](https://gamevial.itch.io/teamtanks) Windows package. The lobby incorporates the supplied title artwork. This project implements its own vehicle physics, eight arena layouts, weapons, bots and multiplayer server. The legacy package has no editable source or server. Geometry, timing, balancing, sound and rank thresholds are reconstructions.

![Three consecutive barrel rolls grant a supercharge in Grass 1](verification/supercharge.jpg)

## Play

**Solo** — Open the bundled index.html in Chrome or Edge with WebGL 2 enabled. Choose a terrain, enter your tank tag and press Play Solo. No installation, internet connection, or external assets are needed.

**Multiplayer** — In the project folder with Node.js 22+ and npm installed, run the following command. The first run on a fresh checkout downloads project dependencies.

```sh
npm start
```

Open [the lobby](http://127.0.0.1:4173) in two tabs and select Multiplayer and the same room in each. The server provides eight fixed rooms and a ninth that rotates through all eight maps. Up to eight humans can join, four per team. Bots fill vacant seats and take over when players leave. The server closes a match when its last human leaves.

The default server only accepts local connections. For friends on a trusted LAN, run `HOST=0.0.0.0 npm start` instead on Linux, then have them open the host's LAN address on port 4173. The server is intended for private play. There are no accounts, persistent records, or public matchmaking. Use `PORT` to change ports. The HUD pause menu freezes solo play. Online rounds continue.

## First round

Hold an uncontested Light Tower ring to take it. The team that owns more towers scores once a second. First to 120 wins, or the leader at four minutes. Equal scores at the timer produce a draw. Rounds restart after eight seconds.

**Try a barrel roll.** Hold Space and A or D together for about half a second. Release and land. Repeat twice, keeping the time between landings under 3.5 seconds. Clean stunts, jumps, airtime and fast slides build charge. Speed and jump height scale with the meter. Full charge or sufficient airtime height grants a golden shield, improved splash and ramming damage, and immunity until the meter drains to 54%.

| Action | Pro | Casual |
|---|---|---|
| Drive and turn | W A S D | Arrow keys |
| Aim turret | Mouse | Chassis heading, automatic elevation |
| Primary | Left click | Ctrl |
| Zoom, deploy utility or detonate | Right click | Hold Ctrl |
| Stock cannon without spending special ammo | X | X |
| Jump | Tap Space | Tap Space |
| Frontflip, backflip or roll | Hold Space + direction | Hold Space + direction |
| Accelerate and slide | Shift | Shift |

M changes mode, Q recenters the gun, C switches camera, R toggles radar and H folds the control strip. F toggles fullscreen. Tab or Enter opens chat, Enter sends and Esc cancels. Esc or P opens the menu. If the browser releases the mouse, click inside the game to capture it again.

Purple rings contain a single-slot weapon or utility. Repair works immediately. A new pickup replaces an equipped special. Exhaust its ammo to return to the cannon. Use secondary fire to set off Remote Mines or S.H.A.R.K. Steer S.H.A.R.K. with your turret. The daily weapon rotates at midnight UTC and receives extra spawns.

## Development and verification

- `npm run build` type-checks and bundles the standalone game and local server.
- `npm test` rebuilds, runs physics and weapon scenarios, tests kills, scoring and assists, simulates eight bot matches, then runs two WebSocket peers against a temporary server on port 4188.
- `npm run browser` requires the local server from `npm start` in another terminal and Google Chrome. It benchmarks all maps, then tests fullscreen, stunts, both control schemes, two-player chat, projectile sync, tower state and team switching. Use an empty server. Set `GAME_URL` to change the address.
- Simulation uses fixed 60 Hz ticks and the same match implementation in solo and multiplayer. The Node host steps Cannon bodies and weapon logic, validates control ranges and sends state at 20 Hz. Browsers interpolate snapshots and render independently. Rendering resolution adapts to frame timing.

## Original Windows client

**teamtanks.zip** is the supplied archive, unchanged. It contains one Windows Shockwave executable and no source or server. The game reaches the level selector offline, but no multiplayer match was available there.

On this Ubuntu desktop, run **bash original.sh** from the project directory to view the original client in an isolated window. Close the window to quit. The optional launcher uses Bubblewrap, a nested Xephyr display and a temporary Wine prefix with no network or sound. It requires X11 or Xwayland, xwininfo, xkbcomp, curl, unzip and Ubuntu package access for missing tools. On a fresh checkout it downloads a checksum-pinned Wine 11 build and extracts Xephyr and xdotool locally. Allow about 1.5 GB including temporary files. This is separate from the standalone browser game.

Three.js, Cannon and Barlow license notices accompany the game. Gamevial artwork and the original program remain the property of their respective owners.
