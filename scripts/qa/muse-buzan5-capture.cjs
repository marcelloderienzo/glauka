#!/usr/bin/env node
/* Buzan5: long text, images, drag chains. Usage: node scripts/qa/muse-buzan5-capture.cjs before|alt-extend|alt-wrap|after */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','alt-extend','alt-wrap','after'].includes(phase)){console.error('usage');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-buzan5-audit',phase);
fs.mkdirSync(outDir,{recursive:true});
const DESKTOP='http://127.0.0.1:5174/index.html';
const ANDROID='http://127.0.0.1:5173/app/index.html';
const report={phase,startedAt:new Date().toISOString(),shots:[],failures:[],errors:[],checks:{}};
const http=require('node:http');
function up(url){return new Promise(res=>{const req=http.get(url,r=>{r.resume();res(r.statusCode<400);});req.on('error',()=>res(false));req.setTimeout(3000,()=>{req.destroy();res(false);});});}
async function ensureServers(){
  const spawned=[];
  for(const[platform,port,url]of[['macos',5174,DESKTOP],['android',5173,ANDROID]]){
    if(await up(url))continue;
    spawned.push(spawn('python3',['scripts/dev/serve.py',platform,'--port',String(port)],{cwd:root,stdio:'ignore'}));
    const deadline=Date.now()+180000;
    while(!(await up(url))){if(Date.now()>deadline)throw new Error('server timeout '+platform);await new Promise(r=>setTimeout(r,1000));}
  }
  return spawned;
}
const leaf=(text)=>({text,children:[]});
const MAPS={
  richLong:{text:'Mappa ricca italiana',children:[
    {text:'Strategia',sidePinned:'right',children:[
      {text:'Visione chiara e condivisa da tutto il team nel lungo periodo con obiettivi misurabili e verificabili ogni trimestre',children:[leaf('Obiettivo 2027'),leaf('Valori condivisi')]},
      {text:'Mercato',children:[leaf('Concorrenti diretti e indiretti sul territorio nazionale'),leaf('Prezzi e margini'),leaf('Nicchie')]},
      leaf('Rischi principali da monitorare con attenzione costante')]},
    {text:'Prodotto',sidePinned:'right',children:[
      {text:'Rami organici dolci come quelli di iMindMap con il testo appoggiato poco sopra la curva del ramo',children:[leaf('Curve morbide'),leaf('Testo sul ramo')]},
      leaf('Offline')]},
    {text:'Studio',sidePinned:'left',children:[
      {text:'Appunti con link e simboli da ricordare bene prima dell esame finale di anatomia comparata',children:[leaf('Sintesi')]},
      {text:'Flashcards',children:[leaf('Ripasso di oggi con tutte le carte scadute da recuperare'),leaf('Statistiche')]},
      leaf('Quiz')]},
    {text:'Dati sicuri e salvataggi automatici con recovery completo',sidePinned:'left',children:[
      {text:'Salvataggi',children:[leaf('Recovery'),leaf('Multi-scheda con sincronizzazione')]},
      leaf('Backup')]}]},
  images:{text:'Progetto con immagini',children:[
    {text:'Foto grandi',sidePinned:'right',children:[leaf('Paesaggio orizzontale'),leaf('Ritratto verticale'),leaf('Dettaglio')]},
    {text:'Grafici',sidePinned:'right',children:[leaf('Andamento annuale delle vendite nel dettaglio'),leaf('Confronto')]},
    {text:'Appunti visivi',sidePinned:'left',children:[leaf('Schema riassuntivo'),leaf('Mappa concettuale'),leaf('Bozza')]},
    {text:'Archivio',sidePinned:'left',children:[leaf('Documenti'),leaf('Allegati vari da controllare')]}]},
  drag:{text:'Agganci',children:[
    {text:'Alfa',sidePinned:'right',children:[leaf('Alfa uno'),leaf('Alfa due')]},
    {text:'Beta',sidePinned:'right',children:[leaf('Beta uno'),leaf('Beta due')]},
    {text:'Gamma',sidePinned:'left',children:[leaf('Gamma uno'),leaf('Gamma due')]},
    {text:'Delta',sidePinned:'left',children:[leaf('Delta uno')]}]},
};
const SEED=(spec)=>{
  const a=window.neuroMapApp;
  if(spec.mode)window.__buzanLongTextMode=spec.mode;else delete window.__buzanLongTextMode;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(spec.tree,{newTab:true});
  const s=a.state,by={};s.getAllNodes().forEach(n=>{by[n.text]=n.id;});
  s.branchStyle=spec.style||'buzan-curve';
  s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return by;
};
const MEASURE=()=>{
  const a=window.neuroMapApp,s=a.state;
  const rows=[];let overlaps=0;const boxes=[];
  s.getAllNodes().forEach(n=>{
    if(n.side==='root')return;
    const m=a.layout.getLayout(n.id);if(!m)return;
    const label=a.renderer._buzanLabels?.get(n.logicalId||n.id);
    rows.push({text:n.text.slice(0,40),lines:(m.lines||[]).length,textWidth:Math.round(m.textWidth),
      gapPx:label?label.gapPx:null,angleDeg:label?+(label.center.angle*180/Math.PI).toFixed(1):null});
    boxes.push({id:n.id,x:m.x,y:m.y,w:m.width,h:m.height});
  });
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
    const A=boxes[i],B=boxes[j];
    const ox=Math.min(A.x+A.w/2,B.x+B.w/2)-Math.max(A.x-A.w/2,B.x-B.w/2);
    const oy=Math.min(A.y+A.h/2,B.y+B.h/2)-Math.max(A.y-A.h/2,B.y-B.h/2);
    if(ox>4&&oy>4)overlaps++;
  }
  return{labels:rows.length,multiLine:rows.filter(r=>r.lines>1).length,
    horizontalMulti:rows.filter(r=>r.lines>1&&r.gapPx===null).length,
    maxTextWidth:Math.max(...rows.map(r=>r.textWidth)),overlaps,rows};
};
async function settle(page,ms=420){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}).catch(()=>{});
  await page.waitForTimeout(ms);
}
async function shot(page,name){
  await settle(page);
  await page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled'});
  report.shots.push(name);console.log('shot',name);
}
async function attempt(page,name,fn){
  try{await fn();await shot(page,name);}
  catch(e){report.failures.push({name,error:String(e.message||e).slice(0,300)});console.log('FAIL',name,String(e.message||e).slice(0,160));}
}
async function newPage(browser,{width,height,lang='it',dark=false,mobile=false}){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:lang==='en'?'en-US':'it-IT',isMobile:mobile,hasTouch:mobile});
  const page=await ctx.newPage();
  page.on('pageerror',e=>report.errors.push({kind:'pageerror',message:e.message}));
  page.on('console',m=>{if(m.type()==='error')report.errors.push({kind:'console.error',message:m.text().slice(0,300)});});
  await page.addInitScript(({lang,dark})=>{
    localStorage.setItem('nm6_locale',lang);
    localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
    if(dark){localStorage.setItem('nm_ui_skin_v1',JSON.stringify({theme:'slate',contrast:'normal',readability:'compact'}));
      localStorage.setItem('nm615.canvas.theme','night');}
  },{lang,dark});
  return{ctx,page};
}
async function boot(page,url){
  await page.goto(url);
  await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});
  await settle(page,900);
  await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm-home-close')?.click();});
}
const mode=phase==='alt-extend'?'extend':phase==='alt-wrap'?'wrap':phase==='after'?'hybrid':null;
async function seed(page,map,style){
  const ids=await page.evaluate(SEED,{tree:MAPS[map],style,mode});
  await settle(page,600);
  return ids;
}
async function addImages(page,ids){
  await page.evaluate((ids)=>{
    const a=window.neuroMapApp;
    const svg=(w,h,c1,c2,label)=>'data:image/svg+xml;utf8,'+encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="100%" height="100%" rx="14" fill="url(#g)"/><circle cx="${w*.72}" cy="${h*.3}" r="${Math.min(w,h)*.16}" fill="rgba(255,255,255,.85)"/><path d="M0 ${h} L${w*.35} ${h*.45} L${w*.6} ${h*.7} L${w} ${h*.4} L${w} ${h} Z" fill="rgba(15,23,42,.35)"/><text x="14" y="${h-14}" font-family="sans-serif" font-size="17" fill="white">${label}</text></svg>`);
    const put=(text,w,h,c1,c2,label)=>{
      const id=ids[text];if(!id)return;
      const m=a.layout.getLayout(id);
      a.state.addImageItem({src:svg(w,h,c1,c2,label),width:w,height:h,naturalWidth:w,naturalHeight:h,
        aspectLocked:true,mode:'attached',attachedNodeId:id,
        offset:{dx:0,dy:-((m?.height||36)/2+h/2+14)},worldPos:{x:m?.x||0,y:(m?.y||0)-100}},false);
    };
    put('Paesaggio orizzontale',260,150,'#0ea5e9','#22c55e','orizzontale 260x150');
    put('Ritratto verticale',120,220,'#f43f5e','#f59e0b','verticale');
    put('Dettaglio',90,90,'#8b5cf6','#ec4899','90x90');
    put('Grafici',200,120,'#14b8a6','#0ea5e9','grafico L1');
    put('Schema riassuntivo',180,180,'#f59e0b','#ef4444','quadrata');
    put('Mappa concettuale',300,110,'#6366f1','#06b6d4','larga 300x110');
    put('Bozza',70,130,'#84cc16','#14b8a6','piccola');
    a.state.selectedImageId=null;a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  },ids);
  await settle(page,700);
}
async function desktop(browser){
  const{ctx,page}=await newPage(browser,{width:1440,height:900});
  await boot(page,DESKTOP);
  let ids=await seed(page,'richLong');
  report.checks.richLong=await page.evaluate(MEASURE);
  await attempt(page,'desktop-richLong-full',async()=>{});
  await attempt(page,'desktop-richLong-zoom',async()=>{
    await page.evaluate(()=>{const a=window.neuroMapApp;a.renderer.camera.zoom=1.5;
      a.renderer.camera.x=720;a.renderer.camera.y=450;a.requestRender?.();a.recalculateAndRender?.();});
    await settle(page,400);});
  ids=await seed(page,'images');
  await addImages(page,ids);
  report.checks.images=await page.evaluate(MEASURE);
  await attempt(page,'desktop-images-full',async()=>{});
  ids=await seed(page,'drag');
  await attempt(page,'desktop-drag-before',async()=>{});
  // Chain: Beta under Alfa uno, Gamma under Beta uno, Delta under Gamma uno
  report.checks.dragChain=await page.evaluate((ids)=>{
    const a=window.neuroMapApp;const out=[];
    out.push(a.v5ReparentNode(ids['Beta'],ids['Alfa uno'],false,true));
    out.push(a.v5ReparentNode(ids['Gamma'],ids['Beta uno'],false,true));
    out.push(a.v5ReparentNode(ids['Delta'],ids['Gamma uno'],false,true));
    a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
    const parentOf=t=>{const n=a.state.findNode(ids[t]);const p=a.state.findNode(n.parentId);return p?p.text:null;};
    return{results:out,betaParent:parentOf('Beta'),gammaParent:parentOf('Gamma'),deltaParent:parentOf('Delta')};
  },ids);
  await settle(page,500);
  await attempt(page,'desktop-drag-chain',async()=>{});
  await attempt(page,'desktop-drag-undo',async()=>{
    await page.evaluate(()=>{const a=window.neuroMapApp;a.state.undo();a.markChanged();a.recalculateAndRender();a.fitToScreen?.();});
    await settle(page,400);});
  ids=await seed(page,'richLong','xmind8');
  await attempt(page,'desktop-classic-full',async()=>{});
  await ctx.close();
  const dark=await newPage(browser,{width:1440,height:900,dark:true});
  await boot(dark.page,DESKTOP);
  await seed(dark.page,'richLong');
  await attempt(dark.page,'desktop-dark-richLong-full',async()=>{});
  await dark.ctx.close();
}
async function android(browser){
  const{ctx,page}=await newPage(browser,{width:390,height:844,mobile:true});
  await boot(page,ANDROID);
  await seed(page,'richLong');
  report.checks.androidRichLong=await page.evaluate(MEASURE);
  await attempt(page,'android-richLong-full',async()=>{});
  const ids=await seed(page,'images');
  await addImages(page,ids);
  await attempt(page,'android-images-full',async()=>{});
  await ctx.close();
}
(async()=>{
  const spawned=await ensureServers();
  const browser=await chromium.launch();
  try{await desktop(browser);await android(browser);}
  finally{await browser.close();spawned.forEach(p=>p.kill());}
  report.finishedAt=new Date().toISOString();
  fs.writeFileSync(path.join(root,'docs/qa/muse-buzan5-audit',phase+'-audit.json'),JSON.stringify(report,null,2));
  console.log(phase,report.shots.length,'shots',report.failures.length,'failures',report.errors.length,'errors',
    JSON.stringify({rich:report.checks.richLong&&{multi:report.checks.richLong.multiLine,horiz:report.checks.richLong.horizontalMulti,maxW:report.checks.richLong.maxTextWidth,overlaps:report.checks.richLong.overlaps},
      images:report.checks.images&&{overlaps:report.checks.images.overlaps},drag:report.checks.dragChain}));
})();
