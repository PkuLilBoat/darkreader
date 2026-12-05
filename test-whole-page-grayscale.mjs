import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from './node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const out = resolve(process.env.GRAYSCALE_TEST_OUTPUT || 'test-results/whole-page-grayscale');
await mkdir(out, {recursive: true});
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#ff0000"/></svg>';
const image = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const html = `<!doctype html><html><head><style>
body {margin:0;background:#ffffff;color:#111111;font:16px sans-serif;min-height:1800px}
.grid {display:flex;gap:10px;margin:20px} .tile {width:80px;height:80px;flex:none;border:0}
#bg {background-image:url('${image}')} #fixed {position:fixed;right:10px;top:180px;width:80px;height:40px;background:#f00}
#fullscreen:fullscreen {width:100vw;height:100vh;background:#ff0000}
#fullscreen {width:80px;height:80px;background:#ff0000} #late img {width:80px;height:80px}
</style></head><body><h1>Whole-page grayscale test</h1><div class="grid">
<img id="img" class="tile" src="${image}"><div id="bg" class="tile"></div><canvas id="canvas" class="tile" width="80" height="80"></canvas>
<svg id="svg" class="tile"><rect width="80" height="80" fill="#ff0000"/></svg><div id="shadow" class="tile"></div>
<iframe id="frame" class="tile" src="http://localhost:PORT/frame"></iframe><video id="video" class="tile" autoplay muted playsinline></video>
</div><div class="grid"><div id="late"></div><div id="fullscreen" onclick="this.requestFullscreen()"></div></div><div id="fixed"></div>
<script>let c=document.querySelector('canvas'); c.getContext('2d').fillStyle='#ff0000';c.getContext('2d').fillRect(0,0,80,80);
document.querySelector('video').srcObject=c.captureStream(10);
document.querySelector('#shadow').attachShadow({mode:'closed'}).innerHTML='<img width="80" height="80" src="${image}">';
window.addLate=()=>document.querySelector('#late').innerHTML='<img src="${image}">';</script></body></html>`;
const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    let content = html.replace('PORT', String(server.address().port));
    if (req.url === '/dark') {
        content = content.replace('<head>', '<head><meta name="color-scheme" content="dark">')
            .replace('background:#ffffff;color:#111111', 'background:#202020;color:#eeeeee');
    }
    res.end(req.url === '/frame' ? `<html><body style="margin:0"><img style="width:80px;height:80px" src="${image}"></body></html>` : content);
});
await new Promise(r => server.listen(0, '0.0.0.0', r));
const url = `http://127.0.0.1:${server.address().port}/test`;
let browser;
const report = {checks: [], screenshots: [], browser: ''};
function check(name, detail) { report.checks.push({name, detail}); console.log('PASS', name, detail ?? ''); }
try {
    browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, pipe:true,
        enableExtensions:true, args:['--enable-unsafe-extension-debugging','--no-first-run','--autoplay-policy=no-user-gesture-required'],
        defaultViewport:{width:1000,height:700,deviceScaleFactor:1}});
    report.browser = await browser.version();
    await browser.installExtension(resolve('build/release/chrome-mv3'));
    const extensions = await browser.extensions();
    assert.equal(extensions.size, 1);
    const id = [...extensions.keys()][0];
    const page = await browser.newPage();
    await page.goto(url);
    const popup = await browser.newPage();
    await popup.goto(`chrome-extension://${id}/ui/popup/index.html`);
    await popup.waitForSelector('.filter-settings');
    const send = (type, data) => popup.evaluate((type, data) => chrome.runtime.sendMessage({type,data}), type, data);
    const getData = async () => (await send('ui-bg-get-data')).data;
    await send('ui-bg-change-settings', {fetchNews:false,syncSettings:false,detectDarkTheme:false,previewNewDesign:false});
    await send('ui-bg-hide-highlights', ['mobile-links','anniversary']);
    const labels = await popup.$$eval('.filter-settings .track__label', els=>els.map(e=>e.textContent));
    assert.equal(labels.indexOf('Whole-page grayscale'), labels.indexOf('Grayscale')+1);
    check('New control immediately follows original Grayscale', labels);
    const setTheme = async (theme) => {
        await send('ui-bg-set-theme', theme);
        await popup.waitForFunction(async expected => {
            const {data} = await chrome.runtime.sendMessage({type:'ui-bg-get-data'});
            return Object.entries(expected).every(([k,v])=>data.settings.theme[k]===v);
        }, {}, theme);
        await new Promise(r=>setTimeout(r,250));
    };
    await setTheme({engine:'dynamicTheme',pageGrayscale:0,grayscale:20,sepia:55});
    // Exercise the real new control, including its existing five-point arrow step.
    await popup.evaluate(()=>[...document.querySelectorAll('.updown')].find(e=>e.textContent.includes('Whole-page grayscale')).querySelectorAll('button')[1].click());
    await popup.waitForFunction(async()=> (await chrome.runtime.sendMessage({type:'ui-bg-get-data'})).data.settings.theme.pageGrayscale===5);
    assert.equal((await getData()).settings.theme.grayscale,20);
    check('New control changes independently via actual UI', {pageGrayscale:5,grayscale:20});

    for (const engine of ['dynamicTheme','cssFilter','svgFilter','staticTheme']) {
        for (const strength of [0,50,100,0]) {
            await setTheme({engine,pageGrayscale:strength,grayscale:0,sepia:55});
            await page.reload({waitUntil:'networkidle0'});
            await page.waitForFunction(()=>document.querySelector('[data-darkreader-mode]'));
            await page.evaluate(()=>window.addLate());
            await page.waitForFunction(()=>document.querySelector('#late img')?.complete && document.querySelector('#video').readyState>=2);
            const filter=await page.evaluate(()=>getComputedStyle(document.documentElement).filter);
            if(strength) assert(filter.includes(`grayscale(${strength/100})`), `${engine}: ${filter}`);
            else assert(!filter.includes('grayscale('), `${engine}: ${filter}`);
            const frame=page.frames().find(f=>f.url().includes('/frame'));
            assert.equal(await frame.evaluate(()=>getComputedStyle(document.documentElement).filter),'none');
            if(strength || engine==='dynamicTheme') {
                const name=`${engine}-${strength}.png`;
                await page.screenshot({path:resolve(out,name)});
                report.screenshots.push(name);
                report[`${engine}-${strength}-samples`] = await page.evaluate(()=>Object.fromEntries(['img','bg','canvas','svg','shadow','frame','video','late','fixed'].map(id=>{
                    const r=document.getElementById(id).getBoundingClientRect();return [id,{x:Math.round(r.x+30),y:Math.round(r.y+30)}];
                })));
            }
            check(`${engine}: ${strength}% and iframe has no duplicate filter`,filter);
        }
        // Top-layer fullscreen must receive grayscale too, with no duplicate at 50%.
        await setTheme({pageGrayscale:50});
        await page.bringToFront();
        await page.click('#fullscreen');
        await page.waitForFunction(()=>document.fullscreenElement);
        await page.screenshot({path:resolve(out,`${engine}-fullscreen-50.png`)});
        check(`${engine}: fullscreen`, await page.$eval('#fullscreen', e=>getComputedStyle(e).filter));
        await page.evaluate(()=>document.exitFullscreen());
        await setTheme({pageGrayscale:100});
        await page.click('#fullscreen');
        await page.waitForFunction(()=>document.fullscreenElement);
        await page.screenshot({path:resolve(out,`${engine}-fullscreen-100.png`)});
        await page.evaluate(()=>document.exitFullscreen());
    }

    await setTheme({engine:'dynamicTheme',pageGrayscale:100});
    await page.bringToFront();
    await popup.reload({waitUntil:'networkidle0'});
    await popup.waitForSelector('.filter-settings');
    assert.equal((await getData()).settings.theme.pageGrayscale,100);
    check('Value survives popup reload');
    await page.reload({waitUntil:'networkidle0'});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)');
    check('Value survives website reload');
    await send('ui-bg-change-settings',{enabled:false});
    await page.waitForFunction(()=>!document.querySelector('.darkreader--page-grayscale'));
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).filter),'none');
    check('Disable removes all whole-page filter effects');
    await send('ui-bg-change-settings',{enabled:true});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)');
    check('Re-enable restores saved strength');
    await page.bringToFront();
    await popup.reload({waitUntil:'networkidle0'});
    await popup.waitForSelector('.custom-settings-toggle');
    await popup.$eval('.custom-settings-toggle',e=>e.click());
    await popup.waitForSelector('.custom-settings-toggle--checked');
    await popup.evaluate(()=>[...document.querySelectorAll('.updown')].find(e=>e.textContent.includes('Whole-page grayscale')).querySelectorAll('button')[0].click());
    await popup.waitForFunction(async()=>{
        const {data}=await chrome.runtime.sendMessage({type:'ui-bg-get-data'});
        return data.settings.customThemes.some(t=>t.theme.pageGrayscale===95);
    });
    assert.equal((await getData()).settings.theme.pageGrayscale,100);
    check('Per-site adjustment persists independently from global strength');
    await popup.$eval('.custom-settings-toggle',e=>e.click());
    await popup.waitForFunction(async()=>{
        const {data}=await chrome.runtime.sendMessage({type:'ui-bg-get-data'});
        return !data.settings.customThemes.some(t=>t.theme.pageGrayscale===95);
    });
    await popup.setViewport({width:330,height:760,deviceScaleFactor:2});
    await popup.screenshot({path:resolve(out,'popup.png'),fullPage:true});
    check('Popup layout',await popup.evaluate(()=>({bodyHeight:document.body.scrollHeight,viewportHeight:innerHeight,scrollWidth:document.body.scrollWidth,viewportWidth:innerWidth})));
    await send('ui-bg-change-settings',{previewNewDesign:true});
    await popup.waitForSelector('.theme-group__more-button');
    await popup.$eval('.theme-group__more-button',e=>e.click());
    const newLabels=await popup.$$eval('.theme-control__label',els=>els.map(e=>e.textContent));
    assert.equal(newLabels.indexOf('Whole-page grayscale'),newLabels.indexOf('Grayscale')+1);
    check('New design also places the independent slider below Grayscale');
    await send('ui-bg-change-settings',{previewNewDesign:false});
    // Reproduce native-dark detection with no manually enabled site exception.
    await send('ui-bg-change-settings',{detectDarkTheme:true,enabledFor:[],disabledFor:[]});
    const darkURL = url.replace('/test', '/dark');
    for (const engine of ['dynamicTheme','cssFilter','svgFilter','staticTheme']) {
        await setTheme({engine,pageGrayscale:100});
        await page.goto(darkURL,{waitUntil:'networkidle0'});
        await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)' &&
            document.documentElement.getAttribute('data-darkreader-mode')==='static');
        assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(32, 32, 32)');
        assert.equal((await getData()).settings.enabledFor.length,0);
        await page.screenshot({path:resolve(out,`${engine}-native-dark-100.png`)});
        check(`${engine}: native dark theme retains grayscale without recoloring the site`);
        await setTheme({pageGrayscale:50});
        await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(0.5)');
        check(`${engine}: native dark theme strength changes without reload`);
        await setTheme({pageGrayscale:0});
        await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='none');
        check(`${engine}: zero removes the filter while native dark theme remains`);
    }
    await setTheme({engine:'dynamicTheme',pageGrayscale:100});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)');
    await send('ui-bg-change-settings',{disabledFor:['127.0.0.1']});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='none');
    check('Explicitly disabled dark site remains unfiltered');
    await send('ui-bg-change-settings',{disabledFor:[],enabled:false});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='none');
    check('Global off removes grayscale on native-dark pages');
    await send('ui-bg-change-settings',{enabled:true});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)');
    await page.reload({waitUntil:'networkidle0'});
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)' &&
        document.documentElement.getAttribute('data-darkreader-mode')==='static');
    check('Native-dark grayscale survives reload and global re-enable');
    await page.bringToFront();
    await popup.reload({waitUntil:'networkidle0'});
    await popup.waitForSelector('.site-toggle--active');
    await popup.$eval('.site-toggle',e=>e.click());
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='none');
    assert((await getData()).settings.disabledFor.includes(new URL(url).host));
    check('Native-dark site button disables grayscale and records explicit exclusion');
    await popup.$eval('.site-toggle',e=>e.click());
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)');
    assert.equal((await getData()).settings.enabledFor.length,0);
    check('Native-dark site button re-enables grayscale without forcing dark recoloring');
    for (const [site,liveURL] of [['oil-book','https://book.oiloil.org/']]) {
        await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);
        await page.goto(liveURL,{waitUntil:'networkidle2',timeout:45000});
        await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)' &&
            document.documentElement.getAttribute('data-darkreader-mode')==='static',{timeout:15000});
        assert.equal((await getData()).settings.enabledFor.length,0);
        report[site]=await page.evaluate(()=>({url:location.href,filter:getComputedStyle(document.documentElement).filter,
            mode:document.documentElement.getAttribute('data-darkreader-mode'),images:[...document.images].filter(i=>i.complete&&i.naturalWidth>100).length}));
        await page.screenshot({path:resolve(out,`${site}-native-dark.png`)});
        check(`${site}: live dark site retains grayscale with no enabled-site exception`,report[site]);
    }
    try {
        await page.goto('https://www.bilibili.com/',{waitUntil:'domcontentloaded',timeout:30000});
        await page.waitForFunction(()=>getComputedStyle(document.documentElement).filter==='grayscale(1)',{timeout:15000});
        await new Promise(r=>setTimeout(r,2000));
        report.bilibili=await page.evaluate(()=>({title:document.title,url:location.href,images:[...document.images].filter(i=>i.complete&&i.naturalWidth>100).length,filter:getComputedStyle(document.documentElement).filter,text:document.body.innerText.slice(0,120)}));
        await page.screenshot({path:resolve(out,'bilibili-100.png')});
        check('Bilibili live page has full grayscale',report.bilibili);
    } catch(e) {report.bilibili={status:'unavailable',reason:e.message};console.log('BILIBILI',e.message);}
    await writeFile(resolve(out,'browser-tests.json'),JSON.stringify(report,null,2));
} finally {
    await browser?.close();
    server.close();
}
