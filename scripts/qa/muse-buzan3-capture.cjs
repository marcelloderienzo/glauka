#!/usr/bin/env node
/* Buzan text-on-branch audit: replicas of Marcello's iMindMap references.
   Usage: node scripts/qa/muse-buzan3-capture.cjs before|round1|round2|after */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','round1','round2','after'].includes(phase)){console.error('usage: before|round1|round2|after');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-buzan3-audit',phase);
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
const SEED=(spec)=>{
  const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(spec.tree,{newTab:true});
  const s=a.state,by={};s.getAllNodes().forEach(n=>{by[n.text]=n.id;});
  if(spec.style)s.branchStyle=spec.style;
  s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return by;
};
const leaf=(text)=>({text,children:[]});
const MAPS={
  imindmap7:{text:'iMindMap 7',children:[
    {text:'Interface hints',sidePinned:'right',children:[]},
    {text:'New user interface',sidePinned:'right',children:[]},
    {text:'Skins',sidePinned:'right',children:[]},
    {text:'Sketch on canvas',sidePinned:'right',children:[]},
    {text:'New properties panel',sidePinned:'right',children:[]},
    {text:'Select area to print',sidePinned:'right',children:[]},
    {text:'DropTask integration',sidePinned:'left',children:[]},
    {text:'Presentation templates',sidePinned:'left',children:[]},
    {text:'Branch art',sidePinned:'left',children:[]},
    {text:'Improved image library',sidePinned:'left',children:[]},
    {text:'Insert target',sidePinned:'left',children:[]},
    {text:'1-click branch drawing',sidePinned:'left',children:[]},
    {text:'New branch target editor',sidePinned:'left',children:[]}]},
  features:{text:'iMindmap',children:[
    {text:'Colours',sidePinned:'right',children:[]},
    {text:'Shapes',sidePinned:'right',children:[leaf('Normal'),leaf('Box branch')]},
    {text:'But NOT',sidePinned:'right',children:[leaf('Icons'),leaf('Task management')]},
    {text:'Relationships',sidePinned:'left',children:[leaf('From'),leaf('To')]},
    {text:'Hyperlinks',sidePinned:'left',children:[]},
    {text:'Notes',sidePinned:'left',children:[]}]},
  goal:{text:'Goal Setting',children:[
    {text:'Career',sidePinned:'right',children:[leaf('Target'),leaf('When'),leaf('How')]},
    {text:'Health',sidePinned:'right',children:[]},
    {text:'Growth',sidePinned:'left',children:[leaf('Now'),leaf('Target')]},
    {text:'People',sidePinned:'left',children:[leaf('Target'),leaf('When'),leaf('How')]}]},
  newyork:{text:'New York Conference 2018',children:[
    {text:'Equipment',sidePinned:'left',children:[
      {text:'IT',children:[leaf('Laptop')]},
      {text:'Stand',children:[leaf('Cover'),leaf('Vertical')]},
      leaf('Microphone'),leaf('Clicker'),leaf('USB')]},
    {text:'Audience',sidePinned:'left',children:[
      {text:'C-Suite',children:[leaf('CEO'),leaf('CFO'),leaf('CTO'),leaf('COO'),leaf('CMO')]},
      {text:'Locations',children:[leaf('USA')]},
      {text:'Sectors',children:[leaf('Technology'),leaf('Medical'),leaf('Oil & Gas'),leaf('Pharma')]}]},
    {text:'Location',sidePinned:'right',children:[leaf('Conference')]},
    {text:'Transport',sidePinned:'right',children:[leaf('Transfer'),leaf('Flight')]}]},
  rich:{text:'Idea centrale',children:[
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
    {text:'Lancio',sidePinned:'left',children:[leaf('Release'),leaf('Comunicazione')]}]},
};
const MEASURE=()=>{
  const a=window.neuroMapApp,s=a.state,r=a.renderer;
  const rows=[];
  const walk=(parent)=>{
    const kids=(parent.children||[]).filter(n=>!n.isSummary&&!n.isFloating);
    kids.forEach((child,i)=>{
      const m=a.layout.getLayout(child.id);
      const g=r.computeBranchGeometry(parent,child,i,kids.length);
      if(m&&g&&window.NeuroMapGraphics?.buzanCurve){
        const curve=NeuroMapGraphics.buzanCurve(g);
        const label=r._buzanLabels?.get(child.logicalId||child.id);
        let gap,angleDiff=null,occupancy=null;
        if(label&&Number.isFinite(label.gapPx)){
          gap=label.gapPx;angleDiff=label.angleDiffDeg;occupancy=label.occupancy;
        }else{
          // Legacy estimate: alphabetic baseline of centred text vs upper
          // ribbon edge interpolated at the label centre x.
          const baselineY=m.y+((m.depth||1)<=1?-4:0)+(m.fontSize||15)*0.35;
          let topY=curve.junction.y-curve.endWidth/2,best=1e9;
          for(const p of curve.upper){const d=Math.abs(p.x-m.x);if(d<best){best=d;topY=p.y;}}
          gap=topY-baselineY;
          occupancy=m.textWidth/Math.max(1,Math.abs(curve.junction.x-g.startX));
        }
        rows.push({text:child.text,depth:m.depth,side:child.side,
          gapPx:+gap.toFixed(2),
          angleDeg:+(curve.angle*180/Math.PI).toFixed(2),
          angleDiffDeg:angleDiff==null?null:+angleDiff.toFixed(2),
          occupancy:occupancy==null?null:+occupancy.toFixed(3),
          segmentPx:+Math.abs(curve.junction.x-g.startX).toFixed(1),
          textWidth:+m.textWidth.toFixed(1)});
      }
      if(!child.collapsed)walk(child);
    });
  };
  walk(s.root);
  const gaps=rows.map(x=>x.gapPx).sort((x,y)=>x-y);
  const occ=rows.map(x=>x.occupancy).filter(Number.isFinite).sort((x,y)=>x-y);
  const pick=(arr,q)=>arr.length?arr[Math.min(arr.length-1,Math.floor(q*arr.length))]:null;
  return{count:rows.length,
    gapMedian:pick(gaps,.5),gapP90:pick(gaps,.9),gapMax:gaps[gaps.length-1]??null,
    gapAbsMedian:pick(gaps.map(Math.abs).sort((x,y)=>x-y),.5),
    occupancyMedian:pick(occ,.5),rows};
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
async function seed(page,map,style='buzan-curve'){
  const ids=await page.evaluate(SEED,{tree:MAPS[map],style});
  await settle(page,600);
  return ids;
}
async function zoomOn(page,id,zoom){
  await page.evaluate(({id,zoom})=>{
    const a=window.neuroMapApp,m=a.layout.getLayout(id);
    a.renderer.camera.zoom=zoom;
    if(a.renderer.centerOn)a.renderer.centerOn(m.x,m.y);
    else{a.renderer.camera.x=window.innerWidth/2-m.x*zoom;a.renderer.camera.y=window.innerHeight/2-m.y*zoom;}
    a.requestRender?.();a.recalculateAndRender?.();
  },{id,zoom});
  await settle(page,450);
}
async function desktop(browser,{dark=false,lang='it',prefix}){
  const{ctx,page}=await newPage(browser,{width:1440,height:900,lang,dark});
  await boot(page,DESKTOP);
  for(const map of['imindmap7','features','goal','newyork','rich']){
    const ids=await seed(page,map);
    await attempt(page,`${prefix}-${map}-full`,async()=>{});
    if(!dark&&lang==='it'){
      report.checks[map]=await page.evaluate(MEASURE);
      const zoomTargets={imindmap7:'New branch target editor',features:'Shapes',goal:'Career',newyork:'Audience',rich:'Mercato'};
      await attempt(page,`${prefix}-${map}-zoom`,async()=>{await zoomOn(page,ids[zoomTargets[map]],2.2);});
      const ids2=await seed(page,map);
      const leftTargets={imindmap7:'Presentation templates',features:'Relationships',goal:'People',newyork:'C-Suite',rich:'Flashcards SM-2'};
      await attempt(page,`${prefix}-${map}-zoom-left`,async()=>{await zoomOn(page,ids2[leftTargets[map]],2.2);});
    }
  }
  if(!dark&&lang==='it'){
    let ids=await seed(page,'goal');
    await attempt(page,`${prefix}-goal-selected`,async()=>{
      await page.evaluate(id=>window.neuroMapApp.selectNode(id),ids['Career']);await settle(page,350);});
    await attempt(page,`${prefix}-goal-editing`,async()=>{
      await page.evaluate(id=>{const a=window.neuroMapApp;a.selectNode(id);a.editSelected();},ids['Career']);
      await page.waitForSelector('#inline-editor-input',{timeout:5000});});
    await page.keyboard.press('Escape').catch(()=>{});
    ids=await seed(page,'rich','xmind8');
    await attempt(page,`${prefix}-classic-full`,async()=>{});
    report.checks.stylePicker=await page.evaluate(()=>{
      const grid=document.getElementById('nm54-style-grid');
      const styles=grid?[...grid.querySelectorAll('button[data-style]')].map(b=>b.dataset.style):[];
      return{styles,hasRadial:styles.includes('radial')};
    });
  }
  await ctx.close();
}
async function android(browser,{dark=false,prefix}){
  const{ctx,page}=await newPage(browser,{width:390,height:844,lang:'it',dark,mobile:true});
  await boot(page,ANDROID);
  for(const map of['imindmap7','goal','newyork']){
    await seed(page,map);
    await attempt(page,`${prefix}-${map}-full`,async()=>{});
    if(!dark)report.checks['android-'+map]=await page.evaluate(MEASURE);
  }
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
  fs.writeFileSync(path.join(root,'docs/qa/muse-buzan3-audit',phase+'-audit.json'),JSON.stringify(report,null,2));
  const summary=Object.fromEntries(Object.entries(report.checks)
    .filter(([,v])=>v&&typeof v==='object'&&'gapMedian'in v)
    .map(([k,v])=>[k,{gapMedian:v.gapMedian,gapAbsMedian:v.gapAbsMedian,gapMax:v.gapMax,occupancyMedian:v.occupancyMedian}]));
  console.log(phase,report.shots.length,'shots',report.failures.length,'failures',report.errors.length,'errors',JSON.stringify(summary));
})();
