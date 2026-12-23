# Verification

The full browser run used headless Google Chrome 159 on the host's Intel Iris Plus Graphics, ANGLE OpenGL ES 3.2 and a 1280 × 720 viewport. The WebGL canvas adjusts its internal resolution. These measurements sample four seconds per arena after 2.1 seconds of warmup with seven active bots and a stationary player. They describe this machine and run. Individual frames exceeded the 16.7 ms budget.

| Arena | Average FPS | Longest frame (ms) | Final canvas width (px) |
|---|---:|---:|---:|
| Grass 1 | 59.29 | 30 | 985 |
| Grass 2 | 60.12 | 26 | 985 |
| Pyramids 1 | 58.52 | 34 | 985 |
| Pyramids 2 | 59.78 | 30 | 857 |
| Canyon 1 | 60.03 | 43 | 857 |
| Canyon 2 | 60.19 | 19 | 857 |
| Arctic 1 | 57.05 | 87 | 793 |
| Techno 1 | 60.01 | 21 | 793 |

**Browser checks passed.** The run exercised fullscreen, a three-roll combo, promotion, shield activation and expiry. Two Chrome pages joined opposing teams, exchanged game state and chat, exercised Casual and Pro inputs, captured the mouse, steered independently, fired, jumped, observed tower progress and switched sides. No uncaught browser errors or console errors were reported.

**Simulation and WebSocket checks passed.** TypeScript checked the project, all weapon scenarios passed, eight matches ran to a result, and two WebSocket peers received matching snapshots. The physics tests include tap versus hold, front and back flips, barrel rolls, drift, launch ramps, speed scaling, forced flips, invulnerability, ramming and recovery.

The original executable reached its menu and level selector in the earlier offline test. The tests exercise this independent web implementation. They cannot establish an exact match to the original networked gameplay, arenas or timing.
