# Afterglow

Your city as a rainy neon night, with a soundtrack made from what it's doing right now.

Two halves: **Afterglow** draws the city, **Citywave** (`js/sound.js`) plays it. No recordings, no build step.

## Run it

    python3 -m http.server 8080

Open http://localhost:8080. When the page can reach the internet it loads live weather and lets you search any address. Without it, you get the bundled downtown Raleigh and pick the weather yourself.

## What drives what

| City | Music | Picture |
| --- | --- | --- |
| Weather | Scale, rain, wind, thunder | Rain, snow, fog, wet streets, lightning, umbrellas |
| Local hour | How busy everything is | Lit windows, haze, dusk |
| Traffic (estimated from the hour) | Tempo, drums, bass | Cars that queue, stop at red lights and stop signs. A few fly |
| Lit windows | Bells | |
| Bars and restaurants nearby (`js/busy.js`, estimated from hour, day and weather) | Crowd murmur, a beat through the wall | People outside the door |
| Aircraft (real through `worker/`, simulated without it) | Long gliding notes, rotor chop | Airliners and helicopters |

## Real and not real

- Landmarks: 3,115 real models worldwide from the CC0 [Landmarks](https://github.com/alexwohlbruck/landmarks) collection, fetched when you visit. 27 of downtown Raleigh ship with the page
- Live places: real streets, footprints, heights where mapped, venue names, parks and water. Unmeasured heights are guessed
- Suburbs load a wider area with mapped woods, yards, driveways and parking. Individual trees, driveways, parked cars and eave lights are filled in
- Airports get their real runways, taxiways, aprons and terminals. Parked planes, landings and take-offs are simulated
- Traffic lights and stop signs are placed by street size, not surveyed
- Bundled Raleigh: real street plan, landmarks and venue names; the ordinary buildings are filled in
- Red Hat Amphitheater: a stand-in at 205 W. Lenoir St until someone models the new one

## Files

- `js/map.js` place search, map tiles and weather
- `js/net.js` where streets cross, and the traffic light timing
- `js/landmarks.js` loads and relights the landmark models
- `js/city.js` buildings, signs, hologram
- `js/paving.js` sidewalks, curbs, lane lines, crosswalks
- `js/nature.js` woods, yards and the far edge. `js/airport.js` gates, bridges and signs
- `js/street.js` lamps, lights, stop signs, people, trees, cars
- `js/air.js` planes and helicopters. `js/amp.js` the amphitheater and light beams
- `js/sky.js`, `js/post.js` weather, wet ground, bloom and tone. `js/drift.js` the camera
- `js/sound.js` the soundtrack
- `js/config.js` addresses of the two optional live feeds
- `worker/air.js` Cloudflare Worker for live aircraft
- `tools/` rebuild the bundled map and the landmark files

## Updating the site

Run `node tools/stamp.mjs` before every push so browsers load the new files as one set. `tools/check.html?at=lat,lon` draws a flat map of any place, builds it, and shows ten minutes of driving.

## Tests

With the server on port 8801: `tests/audio.py` renders and measures every weather's music, `tests/live.py` builds a live city from saved map tiles, `tests/run.py` runs it in real time, `tests/shot.py` saves stills.

## Next

- Live road traffic (needs a keyed provider behind a worker)
- Live crowd levels. Google doesn't offer its busyness data to developers; `BUSY` in `js/config.js` takes any feed that answers with 0 to 1 per venue name
- Clip export for sharing

Map data © OpenStreetMap contributors (ODbL), tiles by OpenFreeMap © OpenMapTiles. Landmark models by Alex Wohlbruck, CC0. Weather by Open-Meteo. Aircraft by adsb.lol (ODbL). three.js is MIT. Inter and JetBrains Mono are OFL.
