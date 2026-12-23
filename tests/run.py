import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':320,'height':568}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8801/index.html'); await pg.wait_for_function('window.__afterglow',timeout=60000); await pg.click('#go',timeout=60000); await pg.wait_for_timeout(9000)
        print(await pg.evaluate("(()=>{const w=window.__afterglow.state().wave;return {ctx:w.c.state,beat:w.beat,mute:document.querySelector('#mute').textContent,idle:document.body.classList.contains('idle'),scale:document.querySelector('#view').width,overflow:document.querySelector('#bar').scrollWidth-document.querySelector('#bar').clientWidth}})()"))
        await pg.mouse.move(100,100); await pg.click('[data-mode=above]',force=True); await pg.click('[data-mood=storm]',force=True); await pg.wait_for_timeout(2500); await pg.click('#mute',force=True); await pg.wait_for_timeout(500)
        await pg.evaluate("document.querySelector('#where').click()"); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/shots/dialog.jpg',type='jpeg',quality=85)
        print(await pg.inner_text('#sky'),await pg.inner_text('#mute'),'errors',errs); await b.close()
asyncio.run(main())
