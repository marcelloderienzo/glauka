#!/usr/bin/env node
/* Bugfix10: shared left/right text, -> gap, collapse re-expand. before|after */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');const http=require('node:http');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','after'].includes(phase)){console.error('before|after');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-bugfix10-audit',phase);
fs.mkdirSync(outDir,{recursive:true});
const DESKTOP='http://127.0.0.1:5174/index.html',ANDROID='http://127.0.0.1:5173/app/index.html';
const report={phase,shots:[],failures:[],errors:[],checks:{},ops:[]};
const up=url=>new Promise(res=>{const r=http.get(url,x=>{x.resume();res(x.statusCode<400)});r.on('error',()=>res(false));r.setTimeout(2500,()=>{r.destroy();res(false)})});
async function servers(){const sp=[];for(const[p,port,url]of[['macos',5174,DESKTOP],['android',5173,ANDROID]]){
 if(await up(url))continue;sp.push(spawn('python3',['scripts/dev/serve.py',p,'--port',String(port)],{cwd:root,stdio:'ignore'}));
 const d=Date.now()+120000;while(!(await up(url))){if(Date.now()>d)throw new Error('timeout '+p);await new Promise(r=>setTimeout(r,800))}}return sp}
const settle=async(page,ms=450)=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}).catch(()=>{});await page.waitForTimeout(ms)};
async function shot(page,name){await settle(page,300);await page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled'});report.shots.push(name);console.log('shot',name)}
async function attempt(page,name,fn){try{await fn();await shot(page,name)}catch(e){report.failures.push({name,error:String(e.message||e).slice(0,300)});console.log('FAIL',name,String(e.message||e).slice(0,200))}}
function op(name,result){report.ops.push({name,result});console.log('op',name,JSON.stringify(result).slice(0,500))}
const leaf=t=>({text:t,children:[]});
const node=(t,c,s)=>s?{text:t,sidePinned:s,children:c}:{text:t,children:c};
/* Shared ancestor: one primary with many tall children -> distribution
   splits leaves left/right, ancestor view duplicated on both sides. */
function sharedTree(){
 const kids=[];
 const names=['1) condroblasti','2) lacune cartilaginee','cell. si allontanano ->','4) inclusione in lacune','5) matrice extracellulare','6) fibre collagene','7) proteoglicani','8) acqua e sali','9) pericondrio','10) crescita interstiziale','11) crescita apposizionale','12) cartilagine ialina','13) cartilagine elastica','14) fibrocartilagine','15) disco intervertebrale','16) menisco del ginocchio','17) sinfisi pubica','18) trachea e bronchi','19) padiglione auricolare','20) epiglottide','21) coste e sterno','22) superfici articolari','23) nuclei di ossificazione','24) piastra di crescita','25) condrociti ipertrofici','26) calcificazione','27) vasi sanguigni assenti','28) nutrimento per diffusione','29) riparazione lenta','30) artrosi precoce'];
 names.forEach((n,i)=>kids.push(node(n,[leaf(i===2?'3) sintesi ECM':'dettaglio '+(i+1)+' del tessuto')])) );
 return {text:'isl_2',children:[node('Cartilagine condivisa',kids),node('Altro ramo',[leaf('foglia altra')])]};
}
const ARROWS={text:'Simboli',children:[
 node('cell. si allontanano ->',[leaf('3) sintesi ECM')],'right'),
 node('freccia => doppia',[leaf('4) inclusione in lacune')],'right'),
 node('trattino - maggiore > separati',[leaf('figlio normale')],'right'),
 node('unicode → freccia vera',[leaf('figlio unicode')],'right'),
 node('senza simboli del tutto',[leaf('figlio semplice')],'right'),
 node('sinistra -> con freccia',[leaf('3) sintesi ECM sinistra')],'left'),
 node('sinistra => doppia',[leaf('figlio sinistra')],'left'),
 node('3) numero e parentesi',[leaf('figlio numero')],'left')]};
const COLLAPSE={text:'Riapri ramo',children:[
 node('Ramo da ridurre',[leaf('figlio uno'),node('figlio due',[leaf('nipote A'),leaf('nipote B')]),leaf('figlio tre')],'right'),
 node('Sinistra da ridurre',[leaf('sinistro uno'),leaf('sinistro due')],'left'),
 leaf('foglia libera')]};
const CLASSIC={text:'Classica intatta',children:[
 node('Preparativi',[leaf('Passaporto'),leaf('Valigia leggera')],'right'),
 node('Cibo',[leaf('Ramen'),leaf('Sushi')],'left')]};
async function newPage(browser,{width,height,lang='it',dark=false,mobile=false}){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:lang==='en'?'en-US':'it-IT',isMobile:mobile,hasTouch:mobile});
 const page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push({kind:'pageerror',message:e.message}));
 page.on('console',m=>{if(m.type()==='error')report.errors.push({kind:'console',message:m.text().slice(0,200)})});
 await page.addInitScript(({lang,dark})=>{localStorage.setItem('nm6_locale',lang);
  localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
  if(dark){localStorage.setItem('nm_ui_skin_v1',JSON.stringify({theme:'slate',contrast:'normal',readability:'compact'}));localStorage.setItem('nm615.canvas.theme','night')}},{lang,dark});
 return{ctx,page}}
async function boot(page,url){await page.goto(url);
 await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});await settle(page,800);
 await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm-home-close')?.click()});
 await settle(page,300)}
async function seed(page,tree,style,distHeight){
 const nodes=await page.evaluate(({tree,style,distHeight})=>{const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(tree,{newTab:true});a.state.branchStyle=style;
  if(distHeight)a.state.root.layoutDistribution={enabled:true,height:distHeight,minimumHeight:480,overflowMode:'expand'};
  a.state.undoStack=[];a.state.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return a.state.getAllNodes().map(n=>({id:n.id,text:n.text}))},{tree,style,distHeight});
 await settle(page,500);const by={};for(const n of nodes)by[n.text]=n.id;return by}
const inspectViews=page=>page.evaluate(()=>{
 const a=window.neuroMapApp,L=a.layout,R=a.renderer;
 const views=L.viewNodes?[...L.viewNodes.values()]:[];
 const byLogical={};
 for(const v of views){const m=L.nodeLayoutMap.get(v.id);
  (byLogical[v.logicalId||v.id]=byLogical[v.logicalId||v.id]||[]).push({viewId:v.id,text:v.text,side:v.side,x:m?Math.round(m.x):null,y:m?Math.round(m.y):null,w:m?Math.round(m.width):null,textWidth:m?Math.round(m.textWidth):null,lines:m?.lines,collapsed:!!v.collapsed,kids:(v.children||[]).length});}
 const shared=Object.entries(byLogical).filter(([,v])=>v.length>1).map(([id,v])=>({id,text:v[0].text,views:v}));
 const labels=R._buzanLabels?[...R._buzanLabels.entries()].map(([k,v])=>({key:k,dir:v.dir,midX:Math.round(v.mid.x),midY:Math.round(v.mid.y),textWidth:Math.round(v.textWidth)})):[];
 const badges=R._nmBadgeGeom?[...R._nmBadgeGeom.entries()].map(([k,v])=>({key:k,cx:Math.round(v.cx),cy:Math.round(v.cy),rx:v.rx,label:v.label})):[];
 return {presentation:!!L.presentationRoot,viewCount:views.length,sharedCount:shared.length,shared:shared.slice(0,6),
  labelCount:labels.length,badgeCount:badges.length,
  sharedLabels:shared.map(s=>({text:s.text,views:s.views.map(v=>v.side+':'+v.x),
    labelKeys:labels.filter(l=>l.key===s.id||s.views.some(v=>v.viewId===l.key)).map(l=>l.key+' dir'+l.dir+' mid'+l.midX)})),
  sharedBadges:shared.map(s=>({text:s.text,badgeKeys:badges.filter(b=>b.key===s.id||s.views.some(v=>v.viewId===b.key)).map(b=>b.key+' cx'+b.cx+' '+b.label)}))};
});
const labelGaps=page=>page.evaluate(()=>{
 const a=window.neuroMapApp,L=a.layout,R=a.renderer,out=[];
 const views=(L.viewNodes&&L.viewNodes.size)?[...L.viewNodes.values()]:a.state.getAllNodes();
 for(const v of views){const m=L.nodeLayoutMap.get(v.id);if(!m||v.side==='root')continue;
  const lab=R._buzanLabels?.get(v.id)||R._buzanLabels?.get(v.logicalId||v.id);
  if(!lab)continue;
  const dir=v.side==='left'?-1:1;
  const junctionX=m.x+dir*m.width/2;
  const textEndX=lab.mid.x+dir*(lab.textWidth/2);
  out.push({text:v.text,side:v.side,lines:(m.lines||[]).length,textWidth:Math.round(m.textWidth),
   nodeWidth:Math.round(m.width),gapToJunction:Math.round(dir*(junctionX-textEndX)),labelDir:lab.dir});}
 return out;
});
async function badgePoint(page,text,side){
 return page.evaluate(({text,side})=>{const a=window.neuroMapApp,L=a.layout,R=a.renderer;
  const views=L.viewNodes?[...L.viewNodes.values()]:[];
  const v=views.find(v=>v.text===text&&(!side||v.side===side));
  const logical=a.state.getAllNodes().find(n=>n.text===text);
  const m=v?L.nodeLayoutMap.get(v.id):L.getLayout(logical.id);
  const dir=(v?.side||logical.side)==='left'?-1:1;
  const geom=R._nmBadgeGeom;
  const box=geom?.get(v?.id)||[...(geom?.values()||[])].find(b=>b.logicalId===logical.id&&(!side||(dir===1?b.cx>=0:b.cx<0)))||geom?.get(logical.id);
  const cx=box?box.cx:m.x+dir*(m.width/2+11),cy=box?box.cy:m.y+m.height/2-2;
  return {...R.worldToScreen(cx,cy),zoom:R.camera.zoom,box:box?{cx:Math.round(box.cx),rx:box.rx,label:box.label}:null,
   nodePt:R.worldToScreen(m.x,m.y),collapsed:!!logical.collapsed,side:v?.side||logical.side};
 },{text,side});
}
const collapsedOf=(page,text)=>page.evaluate(t=>!!window.neuroMapApp.state.getAllNodes().find(n=>n.text===t)?.collapsed,text);

async function sharedScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900,dark:true});await boot(page,DESKTOP);
 await seed(page,sharedTree(),'buzan-curve',480);
 await attempt(page,'shared-full',async()=>{});
 report.checks['shared-inspect']=await inspectViews(page);
 op('shared-inspect',report.checks['shared-inspect']);
 report.checks['shared-gaps']=await labelGaps(page);
 op('shared-gaps-worst',[...report.checks['shared-gaps']].sort((a,b)=>b.gapToJunction-a.gapToJunction).slice(0,8));
 await ctx.close();
}
async function arrowScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900,dark:true});await boot(page,DESKTOP);
 await seed(page,ARROWS,'buzan-curve',null);
 await attempt(page,'arrows-full',async()=>{});
 report.checks['arrow-gaps']=await labelGaps(page);
 op('arrow-gaps',report.checks['arrow-gaps']);
 await ctx.close();
 const l=await newPage(browser,{width:1440,height:900});await boot(l.page,DESKTOP);
 await seed(l.page,ARROWS,'buzan-curve',null);
 await attempt(l.page,'arrows-light',async()=>{});
 await l.ctx.close();
}
async function collapseScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900,dark:true});await boot(page,DESKTOP);
 const ids=await seed(page,COLLAPSE,'buzan-curve',null);
 await attempt(page,'collapse-expanded',async()=>{});
 /* collapse via badge click (real mouse) */
 let pt=await badgePoint(page,'Ramo da ridurre','right');
 op('badge-pt-expanded',pt);
 await page.mouse.click(pt.x,pt.y);await settle(page,600);
 op('after-badge-click-collapse',{collapsed:await collapsedOf(page,'Ramo da ridurre')});
 await attempt(page,'collapse-collapsed',async()=>{});
 /* re-expand via badge pill click */
 pt=await badgePoint(page,'Ramo da ridurre','right');
 op('badge-pt-collapsed',pt);
 await page.mouse.click(pt.x,pt.y);await settle(page,600);
 op('after-badge-click-expand',{collapsed:await collapsedOf(page,'Ramo da ridurre')});
 await attempt(page,'collapse-reexpanded',async()=>{});
 /* collapse again, try double-click on node text */
 pt=await badgePoint(page,'Ramo da ridurre','right');
 await page.mouse.click(pt.x,pt.y);await settle(page,600);
 op('collapsed-again',{collapsed:await collapsedOf(page,'Ramo da ridurre')});
 pt=await badgePoint(page,'Ramo da ridurre','right');
 await page.mouse.dblclick(pt.nodePt.x,pt.nodePt.y);await settle(page,700);
 op('after-dblclick-node',{collapsed:await collapsedOf(page,'Ramo da ridurre'),
  editing:await page.evaluate(()=>!!document.querySelector('.inline-editor,textarea:focus,input:focus'))});
 await attempt(page,'collapse-after-dblclick',async()=>{});
 await page.keyboard.press('Escape');await settle(page,300);
 /* keyboard: select node, try Space / Enter / arrows */
 await page.evaluate(id=>{window.neuroMapApp.selectNode(id);window.neuroMapApp.canvas?.focus()},ids['Ramo da ridurre']);
 for(const key of [' ','Enter','ArrowRight','+']){
   const before=await collapsedOf(page,'Ramo da ridurre');
   await page.keyboard.press(key===' '?'Space':key);await settle(page,400);
   op('key-'+JSON.stringify(key),{before,after:await collapsedOf(page,'Ramo da ridurre')});
   await page.keyboard.press('Escape');await settle(page,200);
 }
 /* context menu wording */
 pt=await badgePoint(page,'Ramo da ridurre','right');
 await page.mouse.click(pt.nodePt.x,pt.nodePt.y,{button:'right'});await settle(page,600);
 await attempt(page,'collapse-context-menu',async()=>{});
 op('ctx-menu-text',await page.evaluate(()=>{const e=document.getElementById('ctx-toggle-collapse');
  return e?{text:e.textContent.trim(),hidden:e.hidden}:null}));
 await page.keyboard.press('Escape');await settle(page,300);
 /* zoom out small, badge click precision */
 await page.evaluate(()=>{const a=window.neuroMapApp;if(!a.state.getAllNodes().find(n=>n.text==='Ramo da ridurre').collapsed)a.state.toggleCollapse(a.state.getAllNodes().find(n=>n.text==='Ramo da ridurre').id);a.markChanged();a.recalculateAndRender();a.renderer.camera.zoom=.45;a.renderer.render()});
 await settle(page,500);
 await attempt(page,'collapse-zoom-small',async()=>{});
 pt=await badgePoint(page,'Ramo da ridurre','right');
 op('badge-pt-zoom45',pt);
 await page.mouse.click(pt.x,pt.y);await settle(page,600);
 op('zoom45-badge-expand',{collapsed:await collapsedOf(page,'Ramo da ridurre')});
 await ctx.close();
}
async function sharedCollapseScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900,dark:true});await boot(page,DESKTOP);
 await seed(page,sharedTree(),'buzan-curve',480);
 /* collapse shared ancestor, then try expand from each side badge */
 await page.evaluate(()=>{const a=window.neuroMapApp,n=a.state.getAllNodes().find(n=>n.text==='Cartilagine condivisa');
  a.state.toggleCollapse(n.id);a.markChanged();a.recalculateAndRender();a.fitToScreen?.()});
 await settle(page,600);
 await attempt(page,'shared-collapsed',async()=>{});
 report.checks['shared-collapsed-inspect']=await inspectViews(page);
 op('shared-collapsed-inspect',report.checks['shared-collapsed-inspect']);
 for(const side of ['right','left']){
   const pt=await badgePoint(page,'Cartilagine condivisa',side);
   op('shared-badge-'+side,pt);
   if(pt){await page.mouse.click(pt.x,pt.y);await settle(page,600);
     op('shared-expand-click-'+side,{collapsed:await collapsedOf(page,'Cartilagine condivisa')});
     if(!(await collapsedOf(page,'Cartilagine condivisa'))){
       /* collapse again for next side */
       await page.evaluate(()=>{const a=window.neuroMapApp,n=a.state.getAllNodes().find(n=>n.text==='Cartilagine condivisa');
        a.state.toggleCollapse(n.id);a.markChanged();a.recalculateAndRender();a.fitToScreen?.()});
       await settle(page,500);
     }
   }
 }
 await attempt(page,'shared-after-expand-attempts',async()=>{});
 await ctx.close();
}

function deepSharedTree(){
 const kids=[];for(let i=0;i<30;i++)kids.push(node('figlio profondo '+(i+1),[leaf('nipote '+(i+1))]));
 return {text:'isl_2',children:[node('Tessuto',[node('cell. si allontanano ->',kids),node('lacune cartilaginee',[leaf('4) inclusione in lacune')])]),node('Altro',[leaf('foglia')])]};
}
async function deepSharedScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900,dark:true});await boot(page,DESKTOP);
 await seed(page,deepSharedTree(),'buzan-curve',480);
 await attempt(page,'deep-shared-full',async()=>{});
 report.checks['deep-inspect']=await inspectViews(page);op('deep-inspect',report.checks['deep-inspect']);
 report.checks['deep-gaps']=await labelGaps(page);
 op('deep-gaps-worst',[...report.checks['deep-gaps']].sort((a,b)=>b.gapToJunction-a.gapToJunction).slice(0,8));
 /* collapse the deep shared node: badge presence per side */
 await page.evaluate(()=>{const a=window.neuroMapApp,n=a.state.getAllNodes().find(n=>n.text.startsWith('cell.'));
  a.state.toggleCollapse(n.id);a.markChanged();a.recalculateAndRender();a.fitToScreen?.()});
 await settle(page,600);
 await attempt(page,'deep-shared-collapsed',async()=>{});
 op('deep-collapsed-views',await page.evaluate(()=>{const a=window.neuroMapApp,L=a.layout;
  return {views:[...(L.viewNodes?.values()||[])].map(v=>({t:v.text,side:v.side,kids:(v.children||[]).length,collapsed:!!v.collapsed})),
   badges:[...(a.renderer._nmBadgeGeom?.entries()||[])].map(([k,v])=>k+' '+v.label+' cx'+Math.round(v.cx))}}));
 await ctx.close();
}
async function classicScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900});await boot(page,DESKTOP);
 await seed(page,CLASSIC,'xmind8',null);
 await attempt(page,'classic-full',async()=>{});
 await ctx.close();
}
async function androidScene(browser){
 const{ctx,page}=await newPage(browser,{width:390,height:844,dark:true,mobile:true});await boot(page,ANDROID);
 await seed(page,ARROWS,'buzan-curve',null);
 await attempt(page,'android-arrows',async()=>{});
 report.checks['android-arrow-gaps']=await labelGaps(page).catch(e=>({error:String(e).slice(0,150)}));
 op('android-arrow-gaps',report.checks['android-arrow-gaps']);
 await seed(page,COLLAPSE,'buzan-curve',null);
 await attempt(page,'android-collapse-expanded',async()=>{});
 let pt=await badgePoint(page,'Ramo da ridurre','right');
 op('android-badge-pt',pt);
 if(pt){await page.touchscreen.tap(pt.x,pt.y);await settle(page,700);
  op('android-tap-collapse',{collapsed:await collapsedOf(page,'Ramo da ridurre')});
  await attempt(page,'android-collapsed',async()=>{});
  pt=await badgePoint(page,'Ramo da ridurre','right');
  if(pt){await page.touchscreen.tap(pt.x,pt.y);await settle(page,700);
   op('android-tap-expand',{collapsed:await collapsedOf(page,'Ramo da ridurre')});
   await attempt(page,'android-reexpanded',async()=>{});}}
 await ctx.close();
}
async function extraScene(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900,dark:true});await boot(page,DESKTOP);
 await seed(page,sharedTree(),'buzan-curve',480);
 op('extra-svg-shared',await page.evaluate(async()=>{
  const r=await window.neuroMapApp.io.exportSVG({captureOnly:true});
  const svg=new TextDecoder().decode(r.data);
  return {bytes:r.data.length,textEls:(svg.match(/<text/g)||[]).length,hasApri:svg.includes('apri')};}));
 op('extra-png-shared',await page.evaluate(async()=>{
  const r=await window.neuroMapApp.io.exportPNG({captureOnly:true});
  return {bytes:r.data.length,width:r.width,height:r.height};}));
 op('extra-undo-collapse',await page.evaluate(()=>{
  const a=window.neuroMapApp,n=a.state.root.children[0];
  a.state.toggleCollapse(n.id);a.markChanged();const collapsed=n.collapsed;
  a.state.undo();a.markChanged();
  return {collapsed,afterUndo:a.state.root.children[0].collapsed};}));
 op('extra-save-reopen',await page.evaluate(()=>{
  const a=window.neuroMapApp;a.state.root.children[0].collapsed=true;
  const back=JSON.parse(JSON.stringify(a.state.root));
  a.state.root.children[0].collapsed=false;a.markChanged();
  return {collapsed:back.children[0].collapsed,kids:back.children[0].children.length,
   hiddenCountSaved:'hiddenCount' in back.children[0]};}));
 /* free branch collapsed */
 await seed(page,COLLAPSE,'buzan-curve',null);
 await page.evaluate(()=>{const a=window.neuroMapApp;
  a.state.root.children.push({id:'free1',text:'Libero da ridurre',side:'right',color:'#06b6d4',
   isFloating:true,floatingPosition:{x:-460,y:-220},collapsed:true,children:[
    {id:'f1',text:'sotto uno',side:'right',color:'#06b6d4',children:[]},
    {id:'f2',text:'sotto due',side:'right',color:'#06b6d4',children:[]}]});
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.()});
 await settle(page,600);await attempt(page,'free-collapsed',async()=>{});
 op('extra-free-badge',await page.evaluate(()=>
  [...(window.neuroMapApp.renderer._nmBadgeGeom?.values()||[])].map(v=>v.label)));
 /* classic collapsed + EN */
 await seed(page,COLLAPSE,'xmind8',null);
 await page.evaluate(()=>{const a=window.neuroMapApp;
  a.state.root.children[0].collapsed=true;a.markChanged();a.recalculateAndRender();a.fitToScreen?.()});
 await settle(page,600);await attempt(page,'classic-collapsed',async()=>{});
 op('extra-classic-badge',await page.evaluate(()=>
  [...(window.neuroMapApp.renderer._nmBadgeGeom?.values()||[])].map(v=>v.label)));
 await page.evaluate(()=>{document.documentElement.lang='en';window.neuroMapApp.markChanged()});
 await settle(page,500);await attempt(page,'classic-collapsed-en',async()=>{});
 op('extra-en-badge',await page.evaluate(()=>
  [...(window.neuroMapApp.renderer._nmBadgeGeom?.values()||[])].map(v=>v.label)));
 await ctx.close();
 const l=await newPage(browser,{width:1440,height:900});await boot(l.page,DESKTOP);
 await seed(l.page,sharedTree(),'buzan-curve',480);
 await attempt(l.page,'shared-light',async()=>{});
 op('extra-light-gaps-worst',[...await labelGaps(l.page)].sort((a,b)=>b.gapToJunction-a.gapToJunction).slice(0,3));
 await l.ctx.close();
}

(async()=>{
 const sp=await servers();const browser=await chromium.launch();
 try{
  await sharedScene(browser);
  await arrowScene(browser);
  await collapseScene(browser);
  await sharedCollapseScene(browser);
  await deepSharedScene(browser);
  await classicScene(browser);
  await androidScene(browser);
  await extraScene(browser);
 }finally{await browser.close();sp.forEach(p=>p.kill());}
 fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report,null,1));
 console.log('DONE',phase,'shots',report.shots.length,'failures',report.failures.length,'errors',report.errors.length);
})().catch(e=>{console.error(e);process.exit(1)});
