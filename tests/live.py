# Runs the live path against real map tiles saved on disk, with canned search
# and weather. usage: live.py <folder of z14 tiles named x-y.pbf> lat lon
import asyncio, os, re, sys
from playwright.async_api import async_playwright
D,LAT,LON=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]); T=sys.argv[4] if len(sys.argv)>4 else 'live'; H={'access-control-allow-origin':'*'}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':390,'height':844}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        async def om(r): await r.fulfill(json={'timezone':'Europe/Zurich','current':{'temperature_2m':41.2,'weather_code':0,'cloud_cover':90,'wind_speed_10m':8,'is_day':1}},headers=H)
        async def nm(r): await r.fulfill(json=[] if 'nowhere' in r.request.url else [{'lat':str(LAT),'lon':str(LON),'name':'Zürich','address':{'suburb':'Altstadt','city':'Zürich','country_code':'ch'}}],headers=H)
        async def tl(r):
            u=r.request.url
            if u.endswith('/planet'): return await r.fulfill(json={'tiles':['https://tiles.openfreemap.org/planet/x/{z}/{x}/{y}.pbf']},headers=H)
            m=re.search(r'/14/(\d+)/(\d+)\.pbf',u); m=[0,int(m[1]),int(m[2])]
            if 4500<m[1]<4650: xs=sorted({int(q.split('-')[0]) for q in os.listdir(D)}); ys=sorted({int(q.split('-')[1][:-4]) for q in os.listdir(D)}); m=[0,xs[len(xs)//2]+m[1]-4613,ys[len(ys)//2]+m[2]-6446]
            f=f'{D}/{m[1]}-{m[2]}.pbf'
            await (r.fulfill(body=open(f,'rb').read(),headers=H) if os.path.exists(f) else r.fulfill(status=404,headers=H))
        await pg.route('**/api.open-meteo.com/**',om); await pg.route('**/nominatim.openstreetmap.org/**',nm); await pg.route('**/tiles.openfreemap.org/**',tl)
        await pg.goto('http://127.0.0.1:8801/index.html#still'); await pg.wait_for_function("document.body.classList.contains('live')",timeout=60000)
        await pg.add_style_tag(content='*{transition:none!important}')
        await pg.wait_for_function("!window.__afterglow.state().place.simplified",timeout=60000); print('downtown went live:',await pg.evaluate("(()=>{const s=window.__afterglow.state(); return [s.place.label,s.place.kind,s.built.buildings.length,s.built.marks.length]})()"))
        await pg.click('#quiet'); await pg.click('#where'); await pg.click('#near button:nth-child(3)'); await pg.wait_for_function("!document.querySelector('#find').open",timeout=60000); print('picked:',await pg.inner_text('#place')); await pg.click('#where'); await pg.screenshot(path='/tmp/shots/places.jpg',type='jpeg',quality=85)
        await pg.fill('#q','nowhere'); await pg.click('#build'); await pg.wait_for_function("document.querySelector('#msg').textContent.includes('find that')"); print('bad search:',await pg.inner_text('#msg'))
        await pg.fill('#q','Zürich'); await pg.click('#build'); await pg.wait_for_function("!document.querySelector('#find').open",timeout=60000)
        for mode in ('street','above','skyline'):
            await pg.evaluate("m=>{const A=window.__afterglow; A.at=[20.5,5]; const L=A.state().air; if(L.strip){ L.list=[]; L.nextR=0; } A.state().drift.mode=m; A.state().drift.first=true; for(let i=0;i<5;i++)A.tick(1)}",mode); await pg.wait_for_timeout(2600); await pg.evaluate("window.__afterglow.tick(.01)"); await pg.screenshot(path=f'/tmp/shots/{T}-{mode}.jpg',type='jpeg',quality=85)
        if T=='air': # gate view
            for k,(o,h,lk) in enumerate([(30,7,5),(95,30,2)]):
                await pg.evaluate("([o,h,lk])=>{const A=window.__afterglow,s=A.state(),g=s.built.gate,m=s.built.root.children.find(q=>q.isInstancedMesh&&q.geometry.attributes.aK&&!q.geometry.attributes.iId),M=s.built.holo.matrix.clone(); let b=null,d=1e9; for(let i=0;i<m.count;i++){m.getMatrixAt(i,M); const e=M.elements,l=Math.hypot(e[12]-g[0],e[14]-g[1]); if(l<d){d=l;b=[e[12],e[14]];}} const n=[(g[0]-b[0])/d,(g[1]-b[1])/d]; s.drift.mode='street'; s.drift.update=function(){this.pos.set(b[0]+n[0]*o-n[1]*30,h,b[1]+n[1]*o+n[0]*30); this.cam.position.copy(this.pos); this.cam.up.set(0,1,0); this.cam.lookAt(b[0],lk,b[1]); this.cam.updateMatrixWorld();}; A.tick(.1)}",[o,h,lk]); await pg.wait_for_timeout(2300); await pg.evaluate("window.__afterglow.tick(.01)"); await pg.screenshot(path=f'/tmp/shots/gate{k}.jpg',type='jpeg',quality=88)
        print((await pg.inner_text('#now')).replace('\n',' | '), await pg.evaluate("(()=>{const s=window.__afterglow.state(); return {shown:s.built.buildings.length, venues:s.built.venues.length, marks:s.built.marks.length}})()"),'errors',errs); await b.close()
asyncio.run(main())
