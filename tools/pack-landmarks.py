# Packs landmark models from a checkout of github.com/alexwohlbruck/landmarks
# (CC0-1.0) into what Afterglow loads.
#   python3 -I tools/pack-landmarks.py <catalog dir> <raleigh dir>
# world.json    every CC0 model worldwide: file, place, turn, name
# raleigh.bin   the downtown Raleigh models themselves, so they work offline
import json, glob, math, os, struct, sys
CAT, RAL = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'landmarks')
os.makedirs(OUT, exist_ok=True)
rows = []
for f in sorted(glob.glob(CAT + '/landmarks/*.json')):
    d = json.load(open(f)); mf = f'{CAT}/models/{d.get("model")}.json'
    if not os.path.exists(mf): continue
    m = json.load(open(mf))
    if m.get('license') != 'CC0-1.0' or not m.get('file', '').startswith('models/'): continue
    rows.append([m['file'][7:-4], round(d['lat'], 6), round(d['lng'], 6), round(d.get('bearing', 0), 1), round(d.get('scale', 1), 3), d['name']])
json.dump(rows, open(OUT + '/world.json', 'w'), separators=(',', ':'), ensure_ascii=False)
LAT, LON = 35.7804, -78.6391
head, blob = [], b''
for f in sorted(glob.glob(RAL + '/models/*.glb')):
    d = json.load(open(f.replace('/models/', '/catalog/landmarks/').replace('.glb', '.json')))
    x = (d['lng'] - LON) * 111320 * math.cos(math.radians(LAT)); z = (LAT - d['lat']) * 110574
    if math.hypot(x, z) > 1300: continue
    b = open(f, 'rb').read(); b += b'\0' * (-len(b) % 4)
    head.append({'id': d['id'], 'name': d['name'], 'lat': d['lat'], 'lon': d['lng'], 'turn': d.get('bearing', 0), 'scale': d.get('scale', 1), 'at': len(blob), 'len': len(b)}); blob += b
h = json.dumps(head, ensure_ascii=False).encode(); h += b' ' * (-len(h) % 4)
open(OUT + '/raleigh.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob)
print(len(rows), 'world', os.path.getsize(OUT + '/world.json'), '|', len(head), 'raleigh', len(blob))
