# Runs the live path against canned map, search and weather answers.
import asyncio, json
from playwright.async_api import async_playwright
city=json.load(open('data/raleigh.json')); LAT,LON=35.6595,139.7005
import math; kx=111320*math.cos(math.radians(LAT)); g=lambda p:{'lat':LAT-p[1]/110574,'lon':LON+p[0]/kx}
near=[b for b in city['buildings'] if abs(b['p'][0][0])<330 and abs(b['p'][0][1])<330]
els=[{'type':'way','id':i,'tags':{'building':'yes',**([{'height':str(b['h'])},{'building:levels':'9'},{}][i%3])},'geometry':[g(p) for p in b['p']+[b['p'][0]]]} for i,b in enumerate(near)]
els+=[{'type':'way','id':9000+i,'tags':{'highway':'secondary','name':r['name']},'geometry':[g(p) for p in r['pts']]} for i,r in enumerate(city['roads'])]
H={'access-control-allow-origin':'*'}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':390,'height':844}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        async def om(r): await r.fulfill(json={'timezone':'Asia/Tokyo','current':{'temperature_2m':41.2,'weather_code':71,'cloud_cover':90,'wind_speed_10m':8,'is_day':1}},headers=H)
        async def nm(r): await r.fulfill(json=[] if 'nowhere' in r.request.url else [{'lat':str(LAT),'lon':str(LON),'name':'Shibuya','address':{'suburb':'Dogenzaka','city':'Shibuya'}}],headers=H)
        async def ov(r): await r.fulfill(json={'elements':els},headers=H)
        await pg.route('**/api.open-meteo.com/**',om); await pg.route('**/nominatim.openstreetmap.org/**',nm); await pg.route('**/overpass-api.de/**',ov)
        await pg.goto('http://127.0.0.1:8801/index.html#still'); await pg.wait_for_function("document.body.classList.contains('live')",timeout=60000)
        await pg.click('#quiet'); await pg.click('#where'); await pg.fill('#q','nowhere'); await pg.click('#build'); await pg.wait_for_function("document.querySelector('#msg').textContent.includes('find that')"); print('bad search:',await pg.inner_text('#msg'))
        await pg.fill('#q','Shibuya, Tokyo'); await pg.click('#build'); await pg.wait_for_function("!document.querySelector('#find').open",timeout=60000)
        await pg.evaluate("for(let i=0;i<5;i++)window.__afterglow.tick(1)"); await pg.wait_for_timeout(2500); await pg.evaluate("window.__afterglow.tick(.01)")
        print(await pg.inner_text('#now'),'| buildings',await pg.evaluate("window.__afterglow.state().place.buildings.length"),'errors',errs); await pg.screenshot(path='/tmp/shots/live.jpg',type='jpeg',quality=85); await b.close()
asyncio.run(main())
