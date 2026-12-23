# Afterglow

Your city as a rainy neon night, with a soundtrack made from what it's doing right now.

Two halves: **Afterglow** draws the city, **Citywave** (`js/sound.js`) plays it. No recordings, no models, no build step.

## Run it

    python3 -m http.server 8080

Open http://localhost:8080. When the page can reach the internet it loads live weather and lets you search any address. Without it, you get the bundled downtown Raleigh and pick the weather yourself.

## What drives what

| City | Music | Picture |
| --- | --- | --- |
| Weather | Scale, rain, wind, thunder | Rain, snow, fog, wet streets, lightning |
| Local hour | How busy everything is | Lit windows, haze, dusk |
| Traffic (estimated from the hour) | Tempo, drums, bass | Cars, ground and air |
| Lit windows | Bells | |
| Planes (simulated for now) | Long gliding notes | Blinking lights overhead |

## Files

- `js/map.js` place search, OpenStreetMap and weather
- `js/city.js` buildings, signs, traffic, hologram
- `js/sky.js` haze, clouds, rain, snow, wet ground
- `js/drift.js` the camera
- `js/post.js` bloom and tone
- `js/sound.js` the soundtrack
- `tools/make-raleigh.mjs` lays out the bundled city. Streets, squares and landmark towers follow the real downtown; heights are approximate and the smaller buildings are invented

## Tests

With the server on port 8801: `tests/audio.py` renders and measures every weather's music, `tests/live.py` runs address search against canned answers, `tests/shot.py` saves stills.

## Next

- Real aircraft. Browsers can't call the free flight feeds directly, so this needs a small proxy
- Clip export for sharing

Map data © OpenStreetMap contributors (ODbL). Weather by Open-Meteo. three.js is MIT. Inter and JetBrains Mono are OFL.
