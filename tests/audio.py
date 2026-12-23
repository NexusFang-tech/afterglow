# Renders the soundtrack offline and measures it for every weather.
import asyncio
from playwright.async_api import async_playwright
JS='''async()=>{ const {Citywave}=await import('/js/sound.js'); const out=[];
 for(const [mood,traffic,lights] of [['clear',.35,.5],['rain',.9,.75],['storm',1,.6],['fog',.15,.15],['snow',.5,.6]]){
  const S=45,sr=32000,c=new OfflineAudioContext(2,sr*S,sr),w=new Citywave(c); w.set({mood,traffic,lights,wind:.4}); w.out.gain.value=.85; w.near({life:.9,chop:.8}); w.next=.1; w.run(S-2); w.plane(.8); if(mood==='storm')w.thunder(12);
  const b=await c.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1); let pk=0,sq=0,clip=0,nan=0,df=0; const from=sr*8;
  for(let i=from;i<L.length;i++){ const a=Math.abs(L[i]); if(!(a<9))nan++; pk=Math.max(pk,a,Math.abs(R[i])); sq+=L[i]*L[i]; if(a>=.999)clip++; df+=(L[i]-R[i])**2; }
  let q=[]; for(let s=8;s<44;s+=4){ let e=0; for(let i=s*sr;i<(s+4)*sr;i++)e+=L[i]*L[i]; q.push(+(10*Math.log10(e/(4*sr))).toFixed(1)); }
  out.push([mood,'bpm',w.bpm|0,'peak',+pk.toFixed(2),'rms dB',+(10*Math.log10(sq/(L.length-from))).toFixed(1),'clipped',clip,'nan',nan,'stereo',+(df/sq).toFixed(2),q.join(' ')].join(' ')); }
 return out.join('\\n') }'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await b.new_page(); await pg.goto('http://127.0.0.1:8801/LICENSE-none'); print(await pg.evaluate(JS)); await b.close()
asyncio.run(main())
