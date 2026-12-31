#!/usr/bin/env node
/* Deterministic branch-focused visual audit + stress for Glauka.
   Usage: node scripts/qa/muse-branch-capture.cjs before|round1|round2|after
   Real Chromium DSF2, desktop 1440x900 + Android 390x844, light/dark, IT/EN. */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('@playwright/test');
const phase = process.argv[2];
if (!['before','round1','round2','after'].includes(phase)) { console.error('usage: muse-branch-capture.cjs before|round1|round2|after'); process.exit(2); }
const root = path.resolve(__dirname, '..', '..');
const outDir = path.join(root, 'docs/qa/muse-branch-audit', phase);
fs.mkdirSync(outDir, { recursive: true });
const DESKTOP = 'http://127.0.0.1:5174/index.html';
const ANDROID = 'http://127.0.0.1:5173/app/index.html';
const STYLE = phase==='before' ? 'buzan' : 'buzan-curve';
const report = { phase, startedAt: new Date().toISOString(), shots: [], failures: [], errors: [], stress: {} };
async function up(url){ try{ const r=await fetch(url); return r.ok; }catch{ return false; } }
async function ensureServers(){
  const spawned=[];
  for (const [platform,port,url] of [['macos',5174,DESKTOP],['android',5173,ANDROID]]){
    if (await up(url)) continue;
    spawned.push(spawn('python3',['scripts/dev/serve.py',platform,'--port',String(port)],{cwd:root,stdio:'ignore'}));
    const deadline=Date.now()+180000;
    while(!(await up(url))){ if(Date.now()>deadline) throw new Error('server timeout '+platform); await new Promise(r=>setTimeout(r,1000)); }
  }
  return spawned;
}
const SEED = (style) => {
  const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  const leaf=(text,extra={})=>({text,children:[],...extra});
  a.importHierarchy({ text:'Idea centrale', children:[
    {text:'Strategia vincente',sidePinned:'right',children:[
      {text:'Visione chiara e condivisa da tutto il team nel lungo periodo',children:[leaf('Obiettivo 2027'),leaf('Valori µm · 10⁻⁶')]},
      {text:'Mercato',children:[leaf('Concorrenti diretti'),leaf('Prezzi e margini €'),leaf('Nicchie')]},
      leaf('Rischi')]},
    {text:'Prodotto',sidePinned:'right',children:[
      {text:'Rami organici',children:[leaf('Curve morbide'),leaf('Testo sul ramo'),leaf('Mobilità fluida')]},
      {text:'Viste collegate',children:[leaf('Kanban'),leaf('Organigramma')]},
      leaf('Offline')]},
    {text:'Studio profondo',sidePinned:'left',children:[
      {text:'Flashcards SM-2',children:[leaf('Ripasso oggi'),leaf('Statistiche')]},
      {text:'Appunti con link e simboli α β γ da ricordare',children:[leaf('Sintesi')]},
      leaf('Quiz')]},
    {text:'Dati sicuri',sidePinned:'left',children:[
      {text:'Salvataggi .gk/.glk',children:[leaf('Recovery'),leaf('Multi-scheda')]},
      {text:'Import XMind/OPML',children:[leaf('Compatibilità totale')]},
      leaf('Backup')]},
    {text:'Team',sidePinned:'right',children:[leaf('Marcello'),leaf('Qualità')]},
    {text:'Lancio',sidePinned:'left',children:[leaf('Release'),leaf('Comunicazione')]},
  ]},{newTab:true});
  const s=a.state,by={};
  s.getAllNodes().forEach(n=>{by[n.text]=n.id;});
  try{s.addRelationship(by['Rami organici'],by['Flashcards SM-2'],'alimenta');}catch{}
  const strat=s.findNode(by['Strategia vincente']); if(strat) strat.boundary={enabled:true,title:'Area strategica'};
  if(style) s.branchStyle=style;
  s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();
  if(a.fitToScreen)a.fitToScreen();
  a.selectNode(by['Rami organici']);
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
async function reset(page){
  await page.keyboard.press('Escape').catch(()=>{});
  await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
    const back=document.getElementById('nm-view-back');if(back&&back.offsetParent)back.click();
    const pm=document.getElementById('paste-modal');if(pm)pm.classList.add('hidden');}).catch(()=>{});
  await page.waitForTimeout(180);
}
async function nodePoint(page,id,dy=0){
  return page.evaluate(({id,dy})=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);
    const p=a.renderer.worldToScreen(m.x,m.y);return{x:p.x,y:p.y+dy,w:m.width*a.renderer.camera.zoom,h:m.height*a.renderer.camera.zoom};},{id,dy});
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
}
const MASSIVE = Array.from({length:8},(_,i)=>`# Area incollata ${i+1}\n`+
  Array.from({length:4},(_,j)=>`- Argomento ${i+1}.${j+1} con testo abbastanza lungo da verificare il layout\n  - Dettaglio ${i+1}.${j+1}.1\n  - Dettaglio ${i+1}.${j+1}.2`).join('\n')).join('\n');
async function openPaste(page,text){
  await page.evaluate((t)=>{
    const a=window.neuroMapApp;
    const btn=document.getElementById('btn-import-paste'); if(btn)btn.click();
    const pm=document.getElementById('paste-modal'); if(pm)pm.classList.remove('hidden');
    const ta=document.getElementById('paste-modal-textarea');
    if(ta){ta.value=t;ta.dispatchEvent(new Event('input',{bubbles:true}));}
  },text);
  await settle(page,650);
}
async function desktop(browser,{dark=false,lang='it',prefix}){
  const{ctx,page}=await newPage(browser,{width:1440,height:900,lang,dark});
  await boot(page,DESKTOP);
  await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm-home-close')?.click();});
  let ids=await page.evaluate(SEED,STYLE);await settle(page,650);
  await attempt(page,`${prefix}-buzan-full`,async()=>{});
  if(!dark&&lang==='it'){
    for(const style of ['neon','thickparents','xmind8','simple','radial','elbow','straight','arc','dashed','wave','fork']){
      await attempt(page,`${prefix}-style-${style}`,async()=>{
        await page.evaluate(s=>{const a=window.neuroMapApp;a.state.branchStyle=s;a.markChanged();a.recalculateAndRender();a.fitToScreen?.();},style);
      });
    }
    ids=await page.evaluate(SEED,STYLE);await settle(page,600);
    await attempt(page,`${prefix}-buzan-closeup`,async()=>{
      await page.evaluate(()=>{const a=window.neuroMapApp;a.renderer.camera.zoom=1.35;a.recalculateAndRender?.();a.requestRender?.();});
    },{x:430,y:120,width:980,height:660});
    await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());await settle(page,350);
    for(const[label,key]of[['right','Rami organici'],['left','Flashcards SM-2'],['long','Visione chiara e condivisa da tutto il team nel lungo periodo']]){
      await attempt(page,`${prefix}-buzan-edit-${label}`,async()=>{
        await reset(page);ids=await page.evaluate(SEED,STYLE);await settle(page,450);
        await page.evaluate(id=>{const a=window.neuroMapApp;a.selectNode(id);a.editSelected();},ids[key]);
        await page.waitForSelector('#inline-editor-input',{timeout:5000});
      });
      await page.keyboard.press('Escape').catch(()=>{});
    }
    // Layout modes with buzan (clockwise/balanced/fluid/columns/right/left)
    for(const mode of ['clockwise','balanced','fluid','columns','right','left']){
      await attempt(page,`${prefix}-buzan-layout-${mode}`,async()=>{
        ids=await page.evaluate(SEED,STYLE);await settle(page,400);
        await page.evaluate(m=>{const a=window.neuroMapApp;a.state.root.layoutMode=m;a.markChanged();a.recalculateAndRender();a.fitToScreen?.();},mode);
      });
    }
    // Linked views showing branches
    for(const mode of ['orgchart','concept-tree','kanban']){
      await attempt(page,`${prefix}-buzan-view-${mode}`,async()=>{
        await reset(page);ids=await page.evaluate(SEED,STYLE);await settle(page,450);
        await page.evaluate(m=>window.NeuroMapLinkedViews.setMode(window.neuroMapApp,m),mode);
        await settle(page,650);
        const fit=page.locator('#nm-view-zoom-fit');
        if(await fit.isVisible().catch(()=>false))await fit.click().catch(()=>{});
      });
    }
    await reset(page);
    // Drag sequences in buzan
    const drag=async(name,fromKey,toKey,dy,alt=false)=>{
      await attempt(page,name+'-during',async()=>{
        ids=await page.evaluate(SEED,STYLE);await settle(page,550);
        const from=await nodePoint(page,ids[fromKey]);
        const to=await nodePoint(page,ids[toKey],dy);
        await page.mouse.move(from.x,from.y);await page.mouse.down();
        await page.mouse.move((from.x+to.x)/2,(from.y+to.y)/2,{steps:8});
        if(alt)await page.keyboard.down('Alt');
        await page.mouse.move(to.x,to.y,{steps:10});
        await settle(page,380);
        report.stress[name]=await page.evaluate(()=>{
          const el=document.getElementById('nm-drag-preview'),st=document.getElementById('nm-drag-status');
          return{preview:!!el,intent:el?.dataset?.intent||null,status:st?.textContent?.trim()||null};
        });
      });
      await page.mouse.up().catch(()=>{});
      if(alt)await page.keyboard.up('Alt').catch(()=>{});
      await attempt(page,name+'-after',async()=>{await settle(page,420);});
    };
    await drag(`${prefix}-drag-reorder`,'Mercato','Visione chiara e condivisa da tutto il team nel lungo periodo',-48);
    await drag(`${prefix}-drag-alt-reparent`,'Quiz','Rami organici',0,true);
    await drag(`${prefix}-drag-side-switch`,'Team','Lancio',70);
    await drag(`${prefix}-drag-deep-reparent`,'Curve morbide','Studio profondo',0,true).catch(()=>{});
    // Alt+Arrow stress: 40 moves, verify no node loss / order churn
    await attempt(page,`${prefix}-alt-arrow-stress-after`,async()=>{
      ids=await page.evaluate(SEED,STYLE);await settle(page,500);
      const before=await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().length);
      await page.evaluate(id=>window.neuroMapApp.selectNode(id),ids['Mercato']);
      for(let i=0;i<10;i++){await page.keyboard.press('Alt+ArrowDown');await page.waitForTimeout(60);}
      for(let i=0;i<10;i++){await page.keyboard.press('Alt+ArrowUp');await page.waitForTimeout(60);}
      await page.evaluate(id=>window.neuroMapApp.selectNode(id),ids['Team']);
      for(let i=0;i<10;i++){await page.keyboard.press('Alt+ArrowDown');await page.waitForTimeout(60);}
      for(let i=0;i<10;i++){await page.keyboard.press('Alt+ArrowUp');await page.waitForTimeout(60);}
      await settle(page,450);
      report.stress.altArrow=await page.evaluate((before)=>{
        const a=window.neuroMapApp,nodes=a.state.getAllNodes();
        return{before,after:nodes.length,uniqueIds:new Set(nodes.map(n=>n.id)).size,
          rootChildren:a.state.root.children.map(c=>c.text)};
      },before);
      await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());
    });
    // Undo/redo after stress
    report.stress.undoRedo=await page.evaluate(()=>{
      const a=window.neuroMapApp;const snap=()=>a.state.root.children.map(c=>c.text).join('|');
      const s0=snap();a.undo();const s1=snap();a.redo();const s2=snap();
      return{changedOnUndo:s0!==s1,restoredOnRedo:s0===s2};
    });
    // External floating island + repeated drag stress
    await attempt(page,`${prefix}-buzan-floating-island`,async()=>{
      ids=await page.evaluate(SEED,STYLE);await settle(page,500);
      await page.evaluate(()=>{
        const a=window.neuroMapApp,s=a.state;
        const ext=s.addChildNode(s.root.id,a.layout,'Mappa esterna');
        ext.isFloating=true;ext.floatingPosition={x:760,y:330};ext.side='right';
        s.addChildNode(ext.id,a.layout,'Isola libera');
        s.addChildNode(ext.id,a.layout,'Senza centro');
        a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
      });
      await settle(page,500);
    });
    await attempt(page,`${prefix}-drag-repeat12-after`,async()=>{
      ids=await page.evaluate(SEED,STYLE);await settle(page,550);
      for(let i=0;i<12;i++){
        const from=await nodePoint(page,ids['Mercato']);
        await page.mouse.move(from.x,from.y);await page.mouse.down();
        await page.mouse.move(from.x+10,from.y+(i%2?46:-46),{steps:6});
        await page.mouse.up();await page.waitForTimeout(170);
      }
      report.stress.dragRepeat12=await page.evaluate(()=>{
        const nodes=window.neuroMapApp.state.getAllNodes();
        return{nodes:nodes.length,unique:new Set(nodes.map(n=>n.id)).size};
      });
      await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());await settle(page,400);
    });
    // Paste dialog + massive paste onto rich existing map
    ids=await page.evaluate(SEED,STYLE);await settle(page,500);
    await page.evaluate(id=>window.neuroMapApp.selectNode(id),ids['Prodotto']);
    await attempt(page,`${prefix}-paste-dialog-filled`,async()=>{await openPaste(page,MASSIVE);});
    const countBefore=await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().length);
    await attempt(page,`${prefix}-paste-massive-after`,async()=>{
      await page.click('#btn-confirm-paste-current');await settle(page,800);
      await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());await settle(page,450);
    });
    report.stress.massivePaste=await page.evaluate((before)=>{
      const a=window.neuroMapApp,nodes=a.state.getAllNodes();
      const finite=nodes.every(n=>{const m=a.layout.getLayout(n.id);return !m||(Number.isFinite(m.x)&&Number.isFinite(m.y));});
      return{before,after:nodes.length,added:nodes.length-before,uniqueIds:new Set(nodes.map(n=>n.id)).size,finite};
    },countBefore);
    report.stress.pasteUndo=await page.evaluate((before)=>{
      const a=window.neuroMapApp;a.undo();
      return{before,afterUndo:a.state.getAllNodes().length};
    },countBefore);
  }
  if(lang==='en'&&!dark){
    ids=await page.evaluate(SEED,STYLE);await settle(page,500);
    await attempt(page,`${prefix}-paste-dialog`,async()=>{await openPaste(page,MASSIVE);});
  }
  await ctx.close();
}
async function android(browser,{dark=false,lang='it',prefix}){
  const{ctx,page}=await newPage(browser,{width:390,height:844,lang,dark,mobile:true});
  await boot(page,ANDROID);
  await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm6-welcome-start')?.click();});
  await settle(page,600);
  let ids=await page.evaluate(SEED,STYLE);await settle(page,650);
  await attempt(page,`${prefix}-buzan-full`,async()=>{});
  if(!dark&&lang==='it'){
    await attempt(page,`${prefix}-buzan-edit`,async()=>{
      await page.evaluate(id=>{const a=window.neuroMapApp;a.selectNode(id);a.editSelected();},ids['Rami organici']);
      await page.waitForSelector('#inline-editor-input',{timeout:5000});
    });
    await page.keyboard.press('Escape').catch(()=>{});
    ids=await page.evaluate(SEED,STYLE);await settle(page,500);
    await page.evaluate(id=>window.neuroMapApp.selectNode(id),ids['Prodotto']);
    await attempt(page,`${prefix}-paste-dialog-filled`,async()=>{await openPaste(page,MASSIVE);});
    await attempt(page,`${prefix}-paste-massive-after`,async()=>{
      const b=page.locator('#btn-confirm-paste-current');
      if(await b.isVisible().catch(()=>false))await b.click();
      await settle(page,800);
      await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());await settle(page,450);
    });
    await attempt(page,`${prefix}-buzan-view-kanban`,async()=>{
      await reset(page);ids=await page.evaluate(SEED,STYLE);await settle(page,450);
      await page.evaluate(()=>window.NeuroMapLinkedViews.setMode(window.neuroMapApp,'kanban'));
      await settle(page,650);
    });
    await reset(page);
  }
  if(lang==='en'&&!dark){
    ids=await page.evaluate(SEED,STYLE);await settle(page,500);
    await attempt(page,`${prefix}-paste-dialog`,async()=>{await openPaste(page,MASSIVE);});
  }
  await ctx.close();
}
(async()=>{
  const spawned=await ensureServers();
  const browser=await chromium.launch({args:['--no-sandbox']});
  try{
    await desktop(browser,{prefix:'desktop-light-it'});
    await desktop(browser,{dark:true,prefix:'desktop-dark-it'});
    await desktop(browser,{lang:'en',prefix:'desktop-light-en'});
    await android(browser,{prefix:'android-light-it'});
    await android(browser,{dark:true,prefix:'android-dark-it'});
    await android(browser,{lang:'en',prefix:'android-light-en'});
  }finally{await browser.close();spawned.forEach(c=>c.kill());}
  report.finishedAt=new Date().toISOString();report.shotCount=report.shots.length;
  fs.writeFileSync(path.join(root,'docs/qa/muse-branch-audit',phase+'-audit.json'),JSON.stringify(report,null,2));
  console.log(`DONE ${phase}: ${report.shots.length} shots, ${report.failures.length} failures, ${report.errors.length} console/page errors`);
  console.log(JSON.stringify(report.stress,null,1));
  if(report.failures.length)console.log(JSON.stringify(report.failures,null,1));
  if(report.errors.length)console.log(JSON.stringify(report.errors.slice(0,20),null,1));
})().catch(e=>{console.error(e);process.exit(1);});
