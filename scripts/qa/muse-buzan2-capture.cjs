#!/usr/bin/env node
/* Buzan junction rebuild audit: replica of the iMindMap reference structure
   + rich map, classic-style proof, radial picker proof.
   Usage: node scripts/qa/muse-buzan2-capture.cjs before|round1|round2|after */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','round1','round2','after'].includes(phase)){console.error('usage: before|round1|round2|after');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-buzan2-audit',phase);
fs.mkdirSync(outDir,{recursive:true});
const DESKTOP='http://127.0.0.1:5174/index.html';
const ANDROID='http://127.0.0.1:5173/app/index.html';
const report={phase,startedAt:new Date().toISOString(),shots:[],failures:[],errors:[],checks:{}};
async function up(url){try{const r=await fetch(url);return r.ok;}catch{return false;}}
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
const REPLICA=(style)=>{
  const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  const leaf=(text)=>({text,children:[]});
  a.importHierarchy({text:'New York Conference 2018',children:[
    {text:'Audience',sidePinned:'left',children:[
      {text:'C-Suite',children:[leaf('CEO'),leaf('CFO'),leaf('CTO'),leaf('COO'),leaf('CMO')]},
      {text:'Locations',children:[leaf('USA')]},
      {text:'Sectors',children:[leaf('Technology'),leaf('Medical'),leaf('Oil & Gas'),leaf('Pharma')]}]},
    {text:'Equipment',sidePinned:'left',children:[
      {text:'IT',children:[leaf('Laptop')]},
      {text:'Stand',children:[leaf('Cover'),leaf('Vertical')]},
      leaf('Microphone'),leaf('Clicker'),leaf('USB')]},
    {text:'Location',sidePinned:'right',children:[leaf('Conference')]},
    {text:'Transport',sidePinned:'right',children:[leaf('Transfer'),leaf('Flight')]},
  ]},{newTab:true});
  const s=a.state,by={};s.getAllNodes().forEach(n=>{by[n.text]=n.id;});
  if(style)s.branchStyle=style;
  s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return by;
};
const RICH=(style)=>{
  const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  const leaf=(text)=>({text,children:[]});
  a.importHierarchy({text:'Idea centrale',children:[
    {text:'Strategia vincente',sidePinned:'right',children:[
      {text:'Visione chiara e condivisa da tutto il team nel lungo periodo',children:[leaf('Obiettivo 2027'),leaf('Valori µm · 10⁻⁶')]},
      {text:'Mercato',children:[leaf('Concorrenti diretti'),leaf('Prezzi e margini €'),leaf('Nicchie')]},
      leaf('Rischi')]},
    {text:'Prodotto',sidePinned:'right',children:[
      {text:'Rami organici',children:[leaf('Curve morbide'),leaf('Testo sul ramo'),leaf('Mobilità fluida')]},
      leaf('Offline')]},
    {text:'Studio profondo',sidePinned:'left',children:[
      {text:'Flashcards SM-2',children:[leaf('Ripasso oggi'),leaf('Statistiche')]},
      {text:'Appunti con link e simboli α β γ da ricordare',children:[leaf('Sintesi')]},
      leaf('Quiz')]},
    {text:'Dati sicuri',sidePinned:'left',children:[
      {text:'Salvataggi .gk/.glk',children:[leaf('Recovery'),leaf('Multi-scheda')]},
      leaf('Backup')]},
    {text:'Team',sidePinned:'right',children:[leaf('Marcello'),leaf('Qualità')]},
    {text:'Lancio',sidePinned:'left',children:[leaf('Release'),leaf('Comunicazione')]},
  ]},{newTab:true});
  const s=a.state,by={};s.getAllNodes().forEach(n=>{by[n.text]=n.id;});
  if(style)s.branchStyle=style;
  s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return by;
};
async function settle(page,ms=420){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}).catch(()=>{});
  await page.waitForTimeout(ms);
}
async function shot(page,name,clip){
  await settle(page);
  await page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled',...(clip?{clip}:{})});
  report.shots.push(name);console.log('shot',name);
}
async function attempt(page,name,fn,clip){
  try{await fn();await shot(page,name,clip);}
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
async function nodePoint(page,id,dy=0){
  return page.evaluate(({id,dy})=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);
    const p=a.renderer.worldToScreen(m.x,m.y);return{x:p.x,y:p.y+dy};},{id,dy});
}
async function zoomOn(page,id,zoom){
  await page.evaluate(({id,zoom})=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);
    a.renderer.camera.zoom=zoom;
    if(a.renderer.centerOn)a.renderer.centerOn(m.x,m.y);
    else{a.renderer.camera.x=window.innerWidth/2-m.x*zoom;a.renderer.camera.y=window.innerHeight/2-m.y*zoom;}
    a.requestRender?.();a.recalculateAndRender?.();},{id,zoom});
  await settle(page,450);
}
async function desktop(browser,{dark=false,lang='it',prefix}){
  const{ctx,page}=await newPage(browser,{width:1440,height:900,lang,dark});
  await boot(page,DESKTOP);
  let ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,650);
  await attempt(page,`${prefix}-replica-full`,async()=>{});
  if(!dark&&lang==='it'){
    await attempt(page,`${prefix}-replica-junction-l1`,async()=>{await zoomOn(page,ids['Audience'],1.6);});
    ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,500);
    await attempt(page,`${prefix}-replica-junction-l2`,async()=>{await zoomOn(page,ids['C-Suite'],1.9);});
    ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,500);
    await attempt(page,`${prefix}-replica-junction-right`,async()=>{await zoomOn(page,ids['Transport'],1.9);});
    ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,500);
    await attempt(page,`${prefix}-replica-equipment-fan`,async()=>{await zoomOn(page,ids['Equipment'],1.5);});
    // Rich map both sides + closeups
    ids=await page.evaluate(RICH,'buzan-curve');await settle(page,600);
    await attempt(page,`${prefix}-rich-full`,async()=>{});
    await attempt(page,`${prefix}-rich-junction-right`,async()=>{await zoomOn(page,ids['Mercato'],1.8);});
    ids=await page.evaluate(RICH,'buzan-curve');await settle(page,500);
    await attempt(page,`${prefix}-rich-junction-left`,async()=>{await zoomOn(page,ids['Flashcards SM-2'],1.8);});
    // Selected + editing on curve
    ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,500);
    await attempt(page,`${prefix}-replica-selected`,async()=>{
      await page.evaluate(id=>window.neuroMapApp.selectNode(id),ids['Audience']);await settle(page,350);});
    await attempt(page,`${prefix}-replica-editing`,async()=>{
      await page.evaluate(id=>{const a=window.neuroMapApp;a.selectNode(id);a.editSelected();},ids['C-Suite']);
      await page.waitForSelector('#inline-editor-input',{timeout:5000});});
    await page.keyboard.press('Escape').catch(()=>{});
    // Collapsed badge at junction
    ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,500);
    await attempt(page,`${prefix}-replica-collapsed`,async()=>{
      await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);n.collapsed=true;a.markChanged();a.recalculateAndRender();a.fitToScreen?.();},ids['Audience']);
      await settle(page,450);});
    // Drag during/after on replica
    ids=await page.evaluate(REPLICA,'buzan-curve');await settle(page,550);
    const from=await nodePoint(page,ids['Sectors']);
    const to=await nodePoint(page,ids['C-Suite'],-40);
    await attempt(page,`${prefix}-replica-drag-during`,async()=>{
      await page.mouse.move(from.x,from.y);await page.mouse.down();
      await page.mouse.move((from.x+to.x)/2,(from.y+to.y)/2,{steps:8});
      await page.mouse.move(to.x,to.y,{steps:10});await settle(page,380);});
    await page.mouse.up().catch(()=>{});
    await attempt(page,`${prefix}-replica-drag-after`,async()=>{await settle(page,450);});
    // Classic style proof (must stay identical) + radial picker proof
    ids=await page.evaluate(RICH,'xmind8');await settle(page,600);
    await attempt(page,`${prefix}-classic-full`,async()=>{});
    report.checks.stylePicker=await page.evaluate(()=>{
      const grid=document.getElementById('nm54-style-grid');
      const styles=grid?[...grid.querySelectorAll('button[data-style]')].map(b=>b.dataset.style):[];
      return{styles,hasRadial:styles.includes('radial')};
    });
    // Legacy radial map opens safely
    report.checks.legacyRadial=await page.evaluate(()=>{
      const a=window.neuroMapApp;a.state.branchStyle='radial';a.markChanged();a.recalculateAndRender();
      const nodes=a.state.getAllNodes().length;
      return{style:a.state.branchStyle,nodes};
    });
    await settle(page,500);
    await attempt(page,`${prefix}-legacy-radial-open`,async()=>{await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());});
  }
  await ctx.close();
}
async function android(browser,{dark=false,prefix}){
  const{ctx,page}=await newPage(browser,{width:390,height:844,lang:'it',dark,mobile:true});
  await boot(page,ANDROID);
  await page.evaluate(REPLICA,'buzan-curve');await settle(page,700);
  await attempt(page,`${prefix}-replica-full`,async()=>{});
  await page.evaluate(RICH,'buzan-curve');await settle(page,650);
  await attempt(page,`${prefix}-rich-full`,async()=>{});
  await ctx.close();
}
(async()=>{
  const spawned=await ensureServers();
  const browser=await chromium.launch();
  try{
    await desktop(browser,{prefix:'desktop-light-it'});
    await desktop(browser,{dark:true,prefix:'desktop-dark-it'});
    await desktop(browser,{lang:'en',prefix:'desktop-light-en'});
    await android(browser,{prefix:'android-light-it'});
    await android(browser,{dark:true,prefix:'android-dark-it'});
  }finally{
    await browser.close();
    spawned.forEach(p=>p.kill());
  }
  report.finishedAt=new Date().toISOString();
  fs.writeFileSync(path.join(root,'docs/qa/muse-buzan2-audit',phase+'-audit.json'),JSON.stringify(report,null,2));
  console.log(phase,report.shots.length,'shots',report.failures.length,'failures',report.errors.length,'errors',JSON.stringify(report.checks));
})();
