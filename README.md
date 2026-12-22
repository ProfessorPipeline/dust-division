# Dust Division

A single-player, 4v4 arcade tank battle in Copper Canyon. You and three blue bots face four red bots. The first team to score 15 knockouts wins.

Download **index.html** using GitHub’s **Download raw file** button and open it in a desktop browser with WebGL 2 enabled. The entire game runs offline. Click **Play Now** to capture your mouse. No editor or server is required.

| Action | Control |
|---|---|
| Drive and turn | W A S D or arrow keys |
| Aim horizontally | Mouse or Q / E |
| Recenter turret | R |
| Fire continuously | Hold left click or left Ctrl |
| Boost | Shift |
| Jump | Space |
| Toggle fullscreen | F or menu button |
| Pause and release mouse | P or Escape |

The cannon adjusts elevation when aligned with an enemy. Green crystals restore armor. Gold crystals grant nine seconds of rapid fire. Boost into a ramp for a longer launch. Press Space near the lip for extra height. Momentum carries through jumps, so line up before takeoff. The gold radar marker shows your position and aim.

## Development

Use Node.js and npm. Run `npm ci` followed by `npm run build` to regenerate the standalone index.html from screen.html and the JavaScript modules. The generated file includes Three.js and Barlow fonts. See THREE-LICENSE and FONT-LICENSE.
