#!/usr/bin/env node
/* Buzan8 UI audit: every surface, IT/EN light/dark, desktop+Android,
   collapsed badges both sides/levels, visible-text inventory. */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');const http=require('node:http');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','round1','after'].includes(phase)){console.error('before|round1|after');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-buzan8-audit',phase);
fs.mkdirSync(outDir,{recursive:true});
const DESKTOP='http://127.0.0.1:5174/index.html',ANDROID='http://127.0.0.1:5173/app/index.html';
const report={phase,shots:[],failures:[],errors:[],surfaces:{},checks:{}};
const up=url=>new Promise(res=>{const r=http.get(url,x=>{x.resume();res(x.statusCode<400)});r.on('error',()=>res(false));r.setTimeout(2500,()=>{r.destroy();res(false)})});
async function servers(){const sp=[];for(const[p,port,url]of[['macos',5174,DESKTOP],['android',5173,ANDROID]]){
 if(await up(url))continue;sp.push(spawn('python3',['scripts/dev/serve.py',p,'--port',String(port)],{cwd:root,stdio:'ignore'}));
 const d=Date.now()+120000;while(!(await up(url))){if(Date.now()>d)throw new Error('timeout '+p);await new Promise(r=>setTimeout(r,800))}}return sp}
const settle=async(page,ms=450)=>{await page.waitForTimeout(ms)};
async function shot(page,name){await settle(page,350);
 await page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled'});report.shots.push(name);console.log('shot',name);
 report.surfaces[name]=await page.evaluate(()=>{const seen=new Set(),out=[];
  for(const e of document.querySelectorAll('button,a,[role=button],[role=menuitem],h1,h2,h3,label,input[placeholder],textarea[placeholder],select')){
   const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;
   const st=getComputedStyle(e);if(st.visibility==='hidden'||st.display==='none'||+st.opacity<0.05)continue;
   const t=(e.innerText||e.value||e.placeholder||e.getAttribute('aria-label')||e.title||'').trim().replace(/\s+/g,' ').slice(0,140);
   if(!t||seen.has(t))continue;seen.add(t);
   out.push({t,id:e.id||'',w:Math.round(r.width),h:Math.round(r.height),fs:parseFloat(st.fontSize)||0});}
  return out;}).catch(()=>[]);}
async function attempt(page,name,fn){try{await fn();await shot(page,name)}catch(e){report.failures.push({name,error:String(e.message||e).slice(0,240)});console.log('FAIL',name,String(e.message||e).slice(0,140))}}
async function newPage(browser,{width,height,lang='it',dark=false,mobile=false}){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:lang==='en'?'en-US':'it-IT',isMobile:mobile,hasTouch:mobile});
 const page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));
 await page.addInitScript(({lang,dark})=>{localStorage.setItem('nm6_locale',lang);
  localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
  if(dark){localStorage.setItem('nm_ui_skin_v1',JSON.stringify({theme:'slate',contrast:'normal',readability:'compact'}));
   localStorage.setItem('nm615.canvas.theme','night');}},{lang,dark});
 return{ctx,page}}
async function boot(page,url,closeHome=true){await page.goto(url);
 await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});await settle(page,1000);
 if(closeHome)await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm-home-close')?.click();});
 await settle(page,400);}
const clickId=(page,id)=>page.evaluate(id=>{const e=document.getElementById(id);if(!e)throw new Error('missing '+id);e.click()},id);
const esc=async page=>{await page.keyboard.press('Escape');await settle(page,250)};
const BADGE_MAP={text:'Badge: rami nascosti',children:[
 {text:'Strategia',sidePinned:'right',children:[
   {text:'Visione',children:[{text:'Obiettivi',children:[]},{text:'Valori',children:[]}]},
   {text:'Mercato',children:[{text:'Prezzi',children:[]}]},{text:'Rischi',children:[]}]},
 {text:'Prodotto',sidePinned:'right',children:[{text:'Curve dolci',children:[{text:'Testo sul ramo',children:[]}]},{text:'Offline',children:[]}]},
 {text:'Studio',sidePinned:'left',children:[
   {text:'Anatomia',children:[{text:'Sintesi',children:[]},{text:'Schemi',children:[]},{text:'Quiz',children:[]}]},
   {text:'Flashcard',children:[{text:'Ripasso',children:[]}]}]},
 {text:'Archivio enorme',sidePinned:'left',children:Array.from({length:12},(_,i)=>({text:'Cartella '+(i+1),children:[{text:'Documento '+(i+1),children:[]}]}))}]};
async function seedBadge(page,style='buzan-curve'){
 await page.evaluate(()=>{document.querySelectorAll('.nm-panel,.nm615-shade').forEach(e=>e.classList.add('hidden'));
  document.getElementById('btn-close-inspector')?.click();});
 await page.evaluate(({tree,style})=>{const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(tree,{newTab:true});a.state.branchStyle=style;
  const byText=t=>a.state.getAllNodes().find(n=>n.text===t);
  for(const t of['Strategia','Visione','Studio','Archivio enorme','Prodotto']){const n=byText(t);if(n)n.collapsed=true;}
  a.state.selectedNodeId=byText('Strategia')?.id;
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.querySelectorAll('#inspector-sidebar,.nm-panel').forEach(e=>e.classList.add('collapsed','hidden'));},{tree:BADGE_MAP,style});
 await settle(page,600);}
async function badgeChecks(page,prefix){
 report.checks[prefix]=await page.evaluate(()=>{
  const a=window.neuroMapApp,out={};
  for(const n of a.state.getAllNodes()){if(!n.collapsed)continue;
   const b=a.renderer._nmBadgeGeom?.get(n.id);if(!b)continue;
   const q=a.renderer.worldToScreen(b.cx,b.cy);
   const hit=a.findHit?.(q.x,q.y);
   let hidden=0;const stack=[...(n.children||[])];const seen=new Set();
   while(stack.length){const c=stack.pop();if(seen.has(c.id))continue;seen.add(c.id);hidden++;stack.push(...(c.children||[]));}
   out[n.text]={label:b.label,rx:b.rx,ry:b.ry,hidden,hit:hit?.type||null,hitOk:(hit?.item?.id||hit?.item?.logicalId)===n.id};}
  return out;});}
async function desktop(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900});
 await boot(page,DESKTOP,false);
 await attempt(page,'ui-home-it',async()=>{});
 await attempt(page,'ui-editor-it',async()=>{await clickId(page,'nm-home-close')});
 for(const m of['file','edit','insert','view','tools','help']){
  await attempt(page,'ui-menu-'+m,async()=>{await clickId(page,'btn-menu-'+m)});await esc(page);}
 await attempt(page,'ui-inspector-format',async()=>{await clickId(page,'btn-toggle-inspector')});
 await attempt(page,'ui-settings',async()=>{await clickId(page,'gl-settings-quick')});await esc(page);
 await attempt(page,'ui-commands',async()=>{await clickId(page,'nm-orbit-command-trigger')});await esc(page);
 await attempt(page,'ui-search',async()=>{await clickId(page,'btn-spotlight')});await esc(page);
 await attempt(page,'ui-navigation',async()=>{await clickId(page,'nm614-open-navigation')});await esc(page);
 await attempt(page,'ui-study',async()=>{await clickId(page,'nm-learn-open')});await esc(page);
 await attempt(page,'ui-insert-draw',async()=>{await clickId(page,'nm-open-insert')});await esc(page);
 await attempt(page,'ui-ai',async()=>{await clickId(page,'btn-ai-settings')});await esc(page);
 await attempt(page,'ui-history',async()=>{await clickId(page,'gl-history-quick')});await esc(page);
 // paste studio via its real opener if present, else menu path recorded as failure
 await attempt(page,'ui-paste-studio',async()=>{await page.evaluate(()=>{
   if(typeof NM615==='undefined'||!NM615.pasteWizard)throw new Error('pasteWizard missing');
   NM615.pasteWizard(window.neuroMapApp,[
     {text:'Appunti di storia',children:Array.from({length:30},(_,i)=>({text:'Argomento '+(i+1),children:[{text:'Dettaglio',children:[]}]}))},
     {text:'Appunti di scienze',children:Array.from({length:20},(_,i)=>({text:'Tema '+(i+1),children:[]}))}]);});});
 await page.evaluate(()=>document.getElementById('gl-paste-studio')?.remove());
 // linked views: view picker buttons by text
 await attempt(page,'ui-view-picker',async()=>{await page.evaluate(()=>{
   const b=document.querySelector('.nm-view-trigger')||
     [...document.querySelectorAll('button')].find(e=>/Viste|Views/.test(e.textContent||''));
   if(!b)throw new Error('view trigger not found');b.click();});});
 await esc(page);
 for(const[name,mode]of[['ui-view-kanban','kanban'],['ui-view-org','orgchart']]){
  await attempt(page,name,async()=>{await page.evaluate(mode=>{
    const sel=document.querySelector('select[id*="view"]');
    const b=document.querySelector('.nm-view-choice[data-view="'+mode+'"]');
    if(b){b.click();return}
    if(sel){sel.value=mode;sel.dispatchEvent(new Event('change',{bubbles:true}));return}
    throw new Error('view choice not found '+mode);},mode);});
  await esc(page);}
 // badges
 await seedBadge(page);await badgeChecks(page,'badge-desktop-light');
 await attempt(page,'badge-desktop-light-full',async()=>{});
 await attempt(page,'badge-desktop-light-zoom',async()=>{await page.evaluate(()=>{const a=window.neuroMapApp;
   a.renderer.camera.zoom=1.9;a.requestRender?.();a.recalculateAndRender?.();})});
 await seedBadge(page,'xmind8');
 await attempt(page,'badge-classic-light-full',async()=>{});
 await ctx.close();
 const dark=await newPage(browser,{width:1440,height:900,dark:true});
 await boot(dark.page,DESKTOP,false);
 await attempt(dark.page,'ui-home-dark',async()=>{});
 await seedBadge(dark.page);await badgeChecks(dark.page,'badge-desktop-dark');
 await attempt(dark.page,'badge-desktop-dark-full',async()=>{});
 await dark.ctx.close();
 const en=await newPage(browser,{width:1440,height:900,lang:'en'});
 await boot(en.page,DESKTOP,false);
 await attempt(en.page,'ui-home-en',async()=>{});
 await attempt(en.page,'ui-menu-file-en',async()=>{await clickId(en.page,'nm-home-close');await clickId(en.page,'btn-menu-file')});
 await seedBadge(en.page);
 await attempt(en.page,'badge-desktop-en-full',async()=>{});
 await en.ctx.close();}
async function android(browser){
 const{ctx,page}=await newPage(browser,{width:390,height:844,mobile:true});
 await boot(page,ANDROID,false);
 await attempt(page,'ui-android-home',async()=>{});
 await seedBadge(page);await badgeChecks(page,'badge-android-light');
 await attempt(page,'badge-android-light-full',async()=>{});
 await attempt(page,'badge-android-light-zoom',async()=>{await page.evaluate(()=>{const a=window.neuroMapApp;
   a.renderer.camera.zoom=1.6;a.requestRender?.();a.recalculateAndRender?.();})});
 await ctx.close();
 const dark=await newPage(browser,{width:390,height:844,mobile:true,dark:true});
 await boot(dark.page,ANDROID);
 await seedBadge(dark.page);
 await attempt(dark.page,'badge-android-dark-full',async()=>{});
 await dark.ctx.close();}
(async()=>{const sp=await servers();const browser=await chromium.launch();
 try{await desktop(browser);await android(browser)}finally{await browser.close();sp.forEach(p=>p.kill())}
 fs.writeFileSync(path.join(root,'docs/qa/muse-buzan8-audit',phase+'-ui.json'),JSON.stringify(report,null,2));
 const texts=new Set();for(const v of Object.values(report.surfaces))for(const x of v)texts.add(x.t);
 console.log(phase,report.shots.length,'shots',report.failures.length,'failures',report.errors.length,'errors',
  Object.keys(report.surfaces).length,'surfaces',texts.size,'unique visible texts');
 console.log('failures',JSON.stringify(report.failures));
 console.log('badgeChecks',JSON.stringify(report.checks,null,1));})();
