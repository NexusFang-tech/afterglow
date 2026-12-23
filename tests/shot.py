# Steps the scene by hand and saves stills. usage: shot.py name w h mode mood seconds [intro]
import sys, asyncio
from playwright.async_api import async_playwright
jobs=[j.split(',') for j in sys.argv[1:]]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for name,w,h,mode,mood,secs,ui,*spot in jobs:
            pg=await b.new_page(viewport={'width':int(w),'height':int(h)})
            errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)[:900])); pg.on('console',lambda m:errs.append(m.text[:900]) if m.type in('error','warning') else None)
            await pg.goto('http://127.0.0.1:8801/index.html#still')
            try: await pg.wait_for_function('window.__afterglow',timeout=60000)
            except Exception as e: print(name,'no start',errs); continue
            r=await pg.evaluate('''([mode,mood,secs,ui,spot,cam,name])=>{ document.head.append(Object.assign(document.createElement('style'),{textContent:'*{transition:none!important}'+(name.startsWith('lineup')?'#intro,#bar,#now{display:none!important}':'')})); const A=window.__afterglow; A.at=[22.5,5]; let s=A.state(); if(spot){ s.use(s.home,s.home.spots.find(q=>q.name.startsWith(spot))); s=A.state(); } if(ui=='in')document.getElementById('quiet').click(); s.drift.mode=mode; document.querySelector(`[data-mood=${mood}]`).click(); s.drift.first=true;
              for(let i=0;i<4;i++)s.drift.update(secs/4>2?2:secs/4); s.drift.first=true; const t=performance.now(); for(let i=0;i<5;i++)A.tick(1); if(name.startsWith('lineup')){ const T=s.built.traffic, ms=[]; s.built.root.traverse(o=>{ if(o.isInstancedMesh&&o.geometry.attributes.iId) ms.push(o); }); const M=T.m.clone(), a=name.endsWith('b')?0.7:-2.3; ms.forEach((o,i)=>{ const live=T.body.includes(o), k=i%3, x=-746+(k-1)*3.6, z=-480+(live?-7.5:0), c=Math.cos(a), q=Math.sin(a); M.set(c,0,-q,x, 0,1,0,.5, q,0,c,z, 0,0,0,1); o.setMatrixAt(0,M); o.instanceMatrix.needsUpdate=true; }); T.fleet.done=()=>{}; T.update=()=>{}; } if(cam&&cam.endsWith('air')){ cam=cam.replace('/air',''); const p=cam.split('/').map(Number); s.air.list=[{heli:false,a:0.5,v:0,y:235,d:1,x:p[0]-60,z:p[2]-210},{heli:true,orbit:4.2,way:1,y:112,d:20,x:0,z:0,a:0,v:0,cx:p[0]+20,cz:p[2]-20}]; } s.U.uFlash.value=0; if(cam){ const c=cam.split('/').map(Number); s.drift.update=function(){ this.pos.set(c[0],c[1],c[2]); this.cam.position.copy(this.pos); this.cam.up.set(0,1,0); this.cam.lookAt(c[3],c[4],c[5]); this.cam.updateMatrixWorld(); }; } A.tick(.01); return {ms:(performance.now()-t)/6|0,calls:s.info.render.calls,tris:s.info.render.triangles}; }''',[mode,mood,float(secs),ui,spot[0] if spot else '',spot[1] if len(spot)>1 else '',name])
            await pg.wait_for_timeout(3200)
            await pg.evaluate('window.__afterglow.tick(.01)')
            await pg.screenshot(path=f'/tmp/shots/{name}.jpg',type='jpeg',quality=88)
            print(name,r,errs[:4]); await pg.close()
        await b.close()
asyncio.run(main())
