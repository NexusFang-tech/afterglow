# Steps the scene by hand and saves stills. usage: shot.py name w h mode mood seconds [intro]
import sys, asyncio
from playwright.async_api import async_playwright
jobs=[j.split(',') for j in sys.argv[1:]]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for name,w,h,mode,mood,secs,ui in jobs:
            pg=await b.new_page(viewport={'width':int(w),'height':int(h)})
            errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)[:900])); pg.on('console',lambda m:errs.append(m.text[:900]) if m.type in('error','warning') else None)
            await pg.goto('http://127.0.0.1:8801/index.html#still')
            try: await pg.wait_for_function('window.__afterglow',timeout=60000)
            except Exception as e: print(name,'no start',errs); continue
            r=await pg.evaluate('''([mode,mood,secs,ui])=>{ const A=window.__afterglow,s=A.state(); if(ui=='in')document.getElementById('quiet').click(); s.drift.mode=mode; document.querySelector(`[data-mood=${mood}]`).click(); s.drift.first=true;
              for(let i=0;i<4;i++)s.drift.update(secs/4>2?2:secs/4); s.drift.first=true; const t=performance.now(); for(let i=0;i<5;i++)A.tick(1); s.U.uFlash.value=0; A.tick(.01); return {ms:(performance.now()-t)/6|0,calls:s.info.render.calls,tris:s.info.memory.geometries}; }''',[mode,mood,float(secs),ui])
            await pg.wait_for_timeout(2600)
            await pg.evaluate('window.__afterglow.tick(.01)')
            await pg.screenshot(path=f'/tmp/shots/{name}.jpg',type='jpeg',quality=88)
            print(name,r,errs[:4]); await pg.close()
        await b.close()
asyncio.run(main())
