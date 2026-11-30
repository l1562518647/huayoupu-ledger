/* Synthetic permission payloads verify the WebView UI; native grants remain Android-owned. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const webRoot=path.resolve(__dirname,'../app/src/main/assets/web');
const evidence=path.resolve(__dirname,'../output/quick-setup');
const initial={kind:'shake',stage:'accessibility',channel:'ocr',next:'accessibility',focusStep:'accessibility',
 enableAfter:true,automatic:true,target:'微信自动记账',permitted:false,batteryExempt:false,message:'',
 guide:{family:'xiaomi',device:'Xiaomi · 合成测试设备 · Android 16',sdk:36,
  accessibility:'可在系统设置中搜索“无障碍”，找到花有谱。',restricted:'进入应用信息，允许受限设置。',
  battery:'在电池设置中允许后台运行。',autostart:'在自启动设置中检查花有谱。',task_lock:'在最近任务中检查加锁选项。'},
 rows:['battery','autostart','task_lock'].map(key=>({key,done:false,skipped:false,manual:key!=='battery'}))};
async function show(page,state){
 await page.evaluate(data=>LedgerSetup.render(data),state);
 await page.locator('#detailDialog').evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{}))));
}
async function visibleInsideViewport(page,selector){
 const bounds=await page.locator(selector).boundingBox(),viewport=page.viewportSize();
 assert(bounds&&bounds.x>=-1&&bounds.x+bounds.width<=viewport.width+1,`${selector} is outside viewport width`);
 assert(bounds.y>=0&&bounds.y+bounds.height<=viewport.height+1,`${selector} requires scrolling`);
}
(async()=>{
 const browser=process.env.BROWSER_CDP_URL?await chromium.connectOverCDP(process.env.BROWSER_CDP_URL):await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 fs.mkdirSync(evidence,{recursive:true});
 try {
  for(const reducedMotion of ['no-preference','reduce'])for(const viewport of [{width:320,height:640},{width:393,height:852},{width:740,height:480}]){
   const page=await browser.newPage({viewport,reducedMotion});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(pathToFileURL(path.join(webRoot,'index.html')).href);
   await page.evaluate(()=>{
    document.body.classList.add('native-app');go('settings');window.setupActions=[];
    window.LedgerNative={setupAction(value){setupActions.push(value);if(value==='close')LedgerSetup.render({kind:'closed'})}};
   });
   await show(page,initial);
   assert.equal(await page.locator('.background-accordion').count(),0);
   assert.equal(await page.locator('.setup-help').getAttribute('open'),null);
   if(viewport.height>=640){await visibleInsideViewport(page,'#setup-primary');await visibleInsideViewport(page,'#setup-check')}
   assert.equal(await page.locator('#setup-check').textContent(),'稍后设置，先记账');
   if(viewport.width===393&&reducedMotion==='reduce')await page.screenshot({path:path.join(evidence,'after-permission.png')});
   await page.locator('#setup-primary').click();
   assert.deepEqual(await page.evaluate(()=>setupActions),['open']);
   await page.locator('#setup-check').click();
   assert.equal(await page.locator('#detailDialog').evaluate(e=>e.open),false);
   assert.equal(await page.locator('.workspace').getAttribute('aria-hidden'),null);
   assert.deepEqual(await page.evaluate(()=>setupActions),['open','close']);

   await show(page,initial);
   await page.locator('.setup-help>summary').click();
   const help=await page.locator('.setup-help').elementHandle();
   await show(page,initial);
   assert(await help.evaluate(e=>e.isConnected&&e.open),'Identical state must preserve the focused help DOM');
   await show(page,{...initial,message:'请开启页面识别'});
   assert(await page.locator('.setup-help').evaluate(e=>e.open),'Status refresh must preserve expanded help');
   await page.locator('[data-setup-action=restricted]').click();
   assert.equal(await page.evaluate(()=>setupActions.at(-1)),'restricted');
   await show(page,{...initial,kind:'core',stage:'restricted'});
   assert.equal(await page.locator('.restriction-steps>div').count(),3);
   await page.locator('#setup-check').click();
   assert.equal(await page.evaluate(()=>setupActions.at(-1)),'check');

   await show(page,{...initial,next:'connection',permitted:true,message:'已授权，服务连接中，请稍候'});
   assert((await page.locator('.system-hero p').textContent()).includes('连接后自动开启'));
   assert(!(await page.locator('#setup-title').textContent()).includes('已开启'));
   for(const automatic of [true,false]){
    const done={...initial,kind:'done',stage:'done',next:null,focusStep:null,permitted:true,automatic,target:automatic?'微信自动记账':'摇一摇识别'};
    await show(page,done);
    assert.equal(await page.locator('#setup-title').textContent(),done.target+'已开启');
    assert.equal(await page.locator('#setup-check').textContent(),'开始使用');
    assert((await page.locator('.background-summary').textContent()).includes('可选'));
    assert.equal(await page.locator('.background-accordion').count(),0);
    if(viewport.height>=640)await visibleInsideViewport(page,'#setup-check');
    if(viewport.width===393&&reducedMotion==='reduce'&&automatic)await page.screenshot({path:path.join(evidence,'after-done.png')});
   }
   await page.locator('.background-summary').click();
   assert.equal(await page.evaluate(()=>setupActions.at(-1)),'view:battery');
   await show(page,{...initial,stage:'background',next:'battery',focusStep:'battery',enableAfter:false,permitted:true});
   assert.equal(await page.locator('#setup-primary').textContent(),'去允许后台运行');
   assert.equal(await page.locator('#setup-check').textContent(),'重新检查权限');
   await page.locator('[data-setup-action=skip]').click();
   assert.equal(await page.evaluate(()=>setupActions.at(-1)),'skip');
   assert.equal(await page.locator('[data-setup-step=battery] .background-badge').textContent(),'待允许');
   await page.locator('.sms-sheet-close').click();
   assert.equal(await page.locator('#detailDialog').evaluate(e=>e.open),false);
   assert.deepEqual(errors,[]);
   console.log(`PASS quick setup ${viewport.width}x${viewport.height} motion=${reducedMotion}: defer, help, connection, success and optional checks`);
   await page.close();
  }
  if(process.env.SETUP_BASELINE){
   const page=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
   await page.goto(pathToFileURL(path.resolve(process.env.SETUP_BASELINE,'index.html')).href);
   await page.evaluate(()=>{document.body.classList.add('native-app');go('settings')});
   await show(page,initial);await page.screenshot({path:path.join(evidence,'before-permission.png')});
   await show(page,{...initial,kind:'done',stage:'done',next:null,focusStep:null,permitted:true});
   await page.screenshot({path:path.join(evidence,'before-done.png')});
   await page.close();
  }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
