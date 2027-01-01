#!/usr/bin/env node
/* Critici9: 4-critic panel mission. Classic ops, Buzan text blocks,
   free branches, images, surfaces. Usage: node ... before|round1|round2|after */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');const http=require('node:http');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','round1','round2','after'].includes(phase)){console.error('before|round1|round2|after');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-critici9-audit',phase);
fs.mkdirSync(outDir,{recursive:true});
const DESKTOP='http://127.0.0.1:5174/index.html',ANDROID='http://127.0.0.1:5173/app/index.html';
const report={phase,startedAt:new Date().toISOString(),shots:[],failures:[],errors:[],checks:{},ops:[]};
const up=url=>new Promise(res=>{const r=http.get(url,x=>{x.resume();res(x.statusCode<400)});r.on('error',()=>res(false));r.setTimeout(2500,()=>{r.destroy();res(false)})});
async function servers(){const sp=[];for(const[p,port,url]of[['macos',5174,DESKTOP],['android',5173,ANDROID]]){
 if(await up(url))continue;sp.push(spawn('python3',['scripts/dev/serve.py',p,'--port',String(port)],{cwd:root,stdio:'ignore'}));
 const d=Date.now()+120000;while(!(await up(url))){if(Date.now()>d)throw new Error('timeout '+p);await new Promise(r=>setTimeout(r,800))}}return sp}
const settle=async(page,ms=450)=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}).catch(()=>{});await page.waitForTimeout(ms)};
async function shot(page,name){await settle(page,350);await page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled'});report.shots.push(name);console.log('shot',name)}
async function attempt(page,name,fn){try{await fn();await shot(page,name)}catch(e){report.failures.push({name,error:String(e.message||e).slice(0,300)});console.log('FAIL',name,String(e.message||e).slice(0,160))}}
function op(name,result){report.ops.push({name,result});console.log('op',name,JSON.stringify(result).slice(0,220))}
/* reuse buzan8 glyph-collision measurer verbatim */
const b8=fs.readFileSync(path.join(root,'scripts/qa/muse-buzan8-capture.cjs'),'utf8');
const MEASURE_SRC=b8.slice(b8.indexOf('const MEASURE='),b8.indexOf('async function settle')).replace('const MEASURE=','').replace(/;\s*$/,'');
const measure=page=>page.evaluate(src=>eval('('+src+')()'),MEASURE_SRC);
const SENT='il ramo deve restare leggibile anche quando il testo cresce molto e i vicini si spostano per fare spazio senza coprire nessuna lettera della mappa ';
function T(head,n){let s=head+': ';while(s.length<n)s+=SENT;s=s.slice(0,n);const c=s.lastIndexOf(' ');return (c>head.length+10?s.slice(0,c):s).trim()}
const leaf=t=>({text:t,children:[]});const node=(t,c,s)=>s?{text:t,sidePinned:s,children:c}:{text:t,children:c};
const MAPS={
 classic:{text:'Viaggio in Giappone',children:[
  node('Preparativi',[leaf('Passaporto e documenti'),node('Valigia leggera ma completa per due settimane di viaggio tra città e montagna',[leaf('Scarpe comode'),leaf('Giacca impermeabile')]),leaf('Assicurazione sanitaria')],'right'),
  node('Città da vedere',[leaf('Tokyo'),leaf('Kyoto e i suoi templi antichi con giardini curati e strade silenziose al mattino presto'),leaf('Osaka')],'right'),
  node('Cibo',[leaf('Ramen'),leaf('Sushi al mercato del pesce'),leaf('Dolci di riso')],'left'),
  node('Budget',[leaf('Voli'),leaf('Hotel'),leaf('Treni e metro')],'left')]},
 text:{text:'Blocchi di testo',children:[
  node('A',[leaf('x')],'right'),
  node(T('Dieci parole circa per provare',60),[leaf(T('Figlio medio',180))],'right'),
  node(T('Testo lungo duecento caratteri',200),[leaf(T('Figlio lungo',300)),leaf('Corto')],'right'),
  node(T('Testo lunghissimo seicento',600),[leaf(T('Figlio del lunghissimo',420))],'right'),
  node(T('Sinistra lunga quattrocento',400),[leaf(T('Figlia sinistra',260)),leaf('Breve')],'left'),
  node('Emoji 😀🎉🚀 e simboli ★✓♥ con testo che continua abbastanza a lungo da andare a capo sul ramo curvo dolce',[leaf('Figlio emoji 🎈')],'left'),
  node('نص عربي طويل يمتد على الفرع المنحني ويجب أن يبقى مقروءا دون أن يغطي الفروع المجاورة أبدا في الخريطة كلها',[leaf('ابن عربي')],'left')]},
 huge:{text:'Testo enorme',children:[
  node(T('Duemila caratteri sul ramo',2000),[leaf(T('Figlio enorme',500)),leaf('Piccolo')],'right'),
  node(T('Vicino sotto',300),[leaf('Sotto')],'right'),
  node('Antidisestablishmentarianismopneumonoultramicroscopicosilicovulcanoconiosiantidisestablishmentarianismopneumonoultramicroscopicoextraordinario',[leaf(T('Dopo parola enorme',280))],'left'),
  node(T('Sinistra enorme',900),[leaf(T('Figlia sinistra enorme',380))],'left')]},
};
async function newPage(browser,{width,height,lang='it',dark=false,mobile=false}){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:lang==='en'?'en-US':'it-IT',isMobile:mobile,hasTouch:mobile});
 const page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push({kind:'pageerror',message:e.message}));
 page.on('console',m=>{if(m.type()==='error')report.errors.push({kind:'console',message:m.text().slice(0,200)})});
 await page.addInitScript(({lang,dark})=>{localStorage.setItem('nm6_locale',lang);
  localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
  if(dark){localStorage.setItem('nm_ui_skin_v1',JSON.stringify({theme:'slate',contrast:'normal',readability:'compact'}));localStorage.setItem('nm615.canvas.theme','night')}},{lang,dark});
 return{ctx,page}}
async function boot(page,url,closeHome=true){await page.goto(url);
 await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});await settle(page,900);
 if(closeHome)await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm-home-close')?.click()});
 await settle(page,350)}
async function seed(page,map,style){const nodes=await page.evaluate(({tree,style})=>{const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(tree,{newTab:true});a.state.branchStyle=style;a.state.undoStack=[];a.state.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return a.state.getAllNodes().map(n=>({id:n.id,text:n.text}))},{tree:MAPS[map],style});
 await settle(page,550);const by={};for(const n of nodes)by[n.text.split(':')[0]]=n.id;return by}
const ptOf=(page,id)=>page.evaluate(id=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);return m?a.renderer.worldToScreen(m.x,m.y):null},id);
const snap=page=>page.evaluate(()=>{const a=window.neuroMapApp;
 const walk=n=>({t:n.text,f:!!n.isFloating,fp:n.floatingPosition||null,c:n.collapsed?1:0,ch:(n.children||[]).map(walk)});
 return JSON.stringify({root:walk(a.state.root),imgs:(a.state.images||[]).map(i=>({m:i.mode,a:i.attachedNodeId?1:0,w:i.width,h:i.height}))})});
async function drag(page,from,to,steps=16){await page.mouse.move(from.x,from.y);await page.mouse.down();
 await page.mouse.move((from.x+to.x)/2,(from.y+to.y)/2,{steps});await settle(page,300);
 await page.mouse.move(to.x,to.y,{steps});await settle(page,300);await page.mouse.up();await settle(page,550)}
async function addImage(page,id,w=240,h=150,label='foto'){await page.evaluate(({id,w,h,label})=>{const a=window.neuroMapApp;
 const svg='data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#22c55e"/></linearGradient></defs><rect width="100%" height="100%" rx="14" fill="url(#g)"/><circle cx="${w*.72}" cy="${h*.3}" r="${Math.min(w,h)*.16}" fill="rgba(255,255,255,.85)"/><path d="M0 ${h} L${w*.35} ${h*.45} L${w*.6} ${h*.7} L${w} ${h*.4} L${w} ${h} Z" fill="rgba(15,23,42,.35)"/><text x="14" y="${h-14}" font-family="sans-serif" font-size="17" fill="white">${label}</text></svg>`);
 const m=a.layout.getLayout(id);
 a.state.addImageItem({src:svg,width:w,height:h,naturalWidth:w,naturalHeight:h,aspectLocked:true,mode:'attached',attachedNodeId:id,offset:{dx:0,dy:-84},worldPos:{x:m?.x||0,y:(m?.y||0)-100}},false);
 a.markChanged();a.recalculateAndRender()},{id,w,h,label});await settle(page,500)}

async function classicOps(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900});await boot(page,DESKTOP);
 let ids=await seed(page,'classic','xmind8');
 await attempt(page,'classic-full',async()=>{});
 report.checks['classic-measure']=await measure(page).catch(e=>({error:String(e).slice(0,120)}));
 /* 1 drag reorder: drag 'Cibo' down below 'Budget' (left side) */
 const before1=await snap(page);
 await attempt(page,'classic-drag-reorder-mid',async()=>{
  const f=await ptOf(page,ids['Budget']),t=await ptOf(page,ids['Cibo']);
  await page.mouse.move(f.x,f.y);await page.mouse.down();
  await page.mouse.move(f.x,t.y+70,{steps:16});await settle(page,350);});
 await page.mouse.up();await settle(page,550);
 await attempt(page,'classic-drag-reorder-after',async()=>{});
 op('classic-drag-reorder',{changed:(await snap(page))!==before1,
  order:await page.evaluate(()=>window.neuroMapApp.state.root.children.map(c=>c.text))});
 /* undo exact */
 await page.keyboard.press('Control+z');await settle(page,500);
 op('classic-undo-exact',{exact:(await snap(page))===before1});
 await page.keyboard.press('Control+Shift+z');await settle(page,500);
 op('classic-redo',{order:await page.evaluate(()=>window.neuroMapApp.state.root.children.map(c=>c.text))});
 await page.keyboard.press('Control+z');await settle(page,500);
 /* 2 reparent mouse: drag Tokyo onto Cibo */
 ids=await seed(page,'classic','xmind8');
 await attempt(page,'classic-reparent-mid',async()=>{
  const f=await ptOf(page,ids['Tokyo']),t=await ptOf(page,ids['Cibo']);
  await page.mouse.move(f.x,f.y);await page.mouse.down();
  await page.mouse.move(t.x,t.y,{steps:18});await settle(page,400);});
 await page.mouse.up();await settle(page,550);
 await attempt(page,'classic-reparent-after',async()=>{});
 op('classic-reparent-mouse',await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);
  return{parent:a.state.findNode(n.parentId)?.text}},ids['Tokyo']));
 /* 3 drag branch to empty canvas (detach to free?) */
 const f3=await ptOf(page,ids['Osaka']);
 await drag(page,f3,{x:180,y:760});
 await attempt(page,'classic-drag-to-empty',async()=>{});
 op('classic-drag-to-empty',await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);
  return{parent:a.state.findNode(n.parentId)?.text,floating:!!n.isFloating}},ids['Osaka']));
 /* 4 Alt+arrows reorder */
 ids=await seed(page,'classic','xmind8');
 const p4=await ptOf(page,ids['Cibo']);await page.mouse.click(p4.x,p4.y);await settle(page,350);
 await page.keyboard.press('Alt+ArrowDown');await settle(page,450);
 await attempt(page,'classic-alt-arrow',async()=>{});
 op('classic-alt-arrow-down',{order:await page.evaluate(()=>window.neuroMapApp.state.root.children.map(c=>c.text))});
 await page.keyboard.press('Alt+ArrowUp');await settle(page,450);
 op('classic-alt-arrow-up',{order:await page.evaluate(()=>window.neuroMapApp.state.root.children.map(c=>c.text))});
 /* 5 edit long text: dblclick node, select all, type long, Enter */
 const p5=await ptOf(page,ids['Valigia leggera ma completa per due settimane di viaggio tra città e montagna']);
 await page.mouse.dblclick(p5.x,p5.y);await settle(page,500);
 await attempt(page,'classic-edit-open',async()=>{});
 await page.keyboard.press('Control+a');
 await page.keyboard.type('Valigia leggera ma completa per due settimane tra città, montagna e mare, con spazio per i regali da riportare a casa a tutti');
 await settle(page,400);
 await attempt(page,'classic-edit-long-typing',async()=>{});
 await page.keyboard.press('Enter');await settle(page,550);
 await attempt(page,'classic-edit-long-done',async()=>{});
 op('classic-edit-long',await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().map(n=>n.text).filter(t=>t.startsWith('Valigia'))));
 /* 6 image attach/detach/reattach/resize */
 ids=await seed(page,'classic','xmind8');
 await addImage(page,ids['Tokyo'],260,160,'Tokyo foto');
 await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());await settle(page,450);
 await attempt(page,'classic-image-attached',async()=>{});
 op('classic-image-attach',await page.evaluate(()=>window.neuroMapApp.state.images.map(i=>({mode:i.mode,node:window.neuroMapApp.state.findNode(i.attachedNodeId)?.text}))));
 /* drag image away from node */
 const imgPt=await page.evaluate(()=>{const a=window.neuroMapApp,i=a.state.images[0];const r=a.renderer.resolveImageWorldRect(i);return a.renderer.worldToScreen(r.cx,r.cy)});
 await drag(page,imgPt,{x:imgPt.x+260,y:imgPt.y+190});
 await attempt(page,'classic-image-dragged',async()=>{});
 op('classic-image-drag',await page.evaluate(()=>window.neuroMapApp.state.images.map(i=>({mode:i.mode,offset:i.offset,worldPos:i.worldPos}))));
 /* detach via toggleImageMode then reattach to selected other node */
 await page.evaluate(()=>{const a=window.neuroMapApp;a.state.selectedImageId=a.state.images[0].id;a.toggleImageMode()});await settle(page,450);
 await attempt(page,'classic-image-detached',async()=>{});
 op('classic-image-detach',await page.evaluate(()=>window.neuroMapApp.state.images.map(i=>({mode:i.mode}))));
 await page.evaluate(id=>{const a=window.neuroMapApp;a.state.selectedNodeId=id;a.state.selectedNodeIds=[id];
  a.state.selectedImageId=a.state.images[0].id;a.toggleImageMode()},ids['Osaka']);await settle(page,450);
 await attempt(page,'classic-image-reattached-other',async()=>{});
 op('classic-image-reattach',await page.evaluate(()=>window.neuroMapApp.state.images.map(i=>({mode:i.mode,node:window.neuroMapApp.state.findNode(i.attachedNodeId)?.text}))));
 /* resize via handle drag (close panel first so it cannot cover handles) */
 await page.evaluate(()=>{document.querySelectorAll('#image-controls').forEach(e=>e.classList.add('hidden'));const b=[...document.querySelectorAll('button')].find(e=>e.closest('[class*=img]')&&/×|Chiudi/.test(e.textContent));});await settle(page,300);
 const handle=await page.evaluate(()=>{const a=window.neuroMapApp,i=a.state.images[0];const r=a.renderer.resolveImageWorldRect(i);
  return a.renderer.worldToScreen(r.x+r.w,r.y+r.h)});
 await drag(page,handle,{x:handle.x+110,y:handle.y+70});
 await attempt(page,'classic-image-resized',async()=>{});
 op('classic-image-resize',await page.evaluate(()=>window.neuroMapApp.state.images.map(i=>({w:i.width,h:i.height}))));
 /* save/reopen roundtrip via serialize in state */
 op('classic-roundtrip',await page.evaluate(()=>{const a=window.neuroMapApp;
  const s=a.state;const before=JSON.stringify(s.getAllNodes().map(n=>[n.id,n.text,n.parentId,!!n.isFloating]));
  const data=typeof s.serialize==='function'?s.serialize():(typeof s.toJSON==='function'?s.toJSON():null);
  return{hasSerialize:typeof s.serialize,hasToJSON:typeof s.toJSON,nodes:s.getAllNodes().length,beforeLen:before.length,dataKeys:data?Object.keys(data).slice(0,12):null}}));
 await ctx.close();
}
async function buzanText(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900});await boot(page,DESKTOP);
 let ids=await seed(page,'text','buzan-curve');
 report.checks['buzan-text']=await measure(page);
 await attempt(page,'buzan-text-full',async()=>{});
 await page.evaluate(id=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);
  a.renderer.camera.zoom=1.25;a.renderer.camera.x=innerWidth/2-m.x*1.25;a.renderer.camera.y=innerHeight/2-m.y*1.25;
  a.recalculateAndRender?.()},ids['Testo lungo duecento caratteri']);await settle(page,450);
 await attempt(page,'buzan-text-zoom',async()=>{});
 /* selection click on long label */
 const p=await ptOf(page,ids['Testo lungo duecento caratteri']);
 await page.mouse.click(p.x,p.y);await settle(page,450);
 await attempt(page,'buzan-text-selected',async()=>{});
 op('buzan-select',await page.evaluate(id=>({sel:window.neuroMapApp.state.selectedNodeId===id}),ids['Testo lungo duecento caratteri']));
 /* editing caret */
 await page.mouse.dblclick(p.x,p.y);await settle(page,550);
 await attempt(page,'buzan-text-editing',async()=>{});
 op('buzan-editing',await page.evaluate(()=>{const e=document.querySelector('textarea,input,[contenteditable="true"]');
  const vis=[...document.querySelectorAll('textarea,[contenteditable="true"]')].filter(x=>x.getBoundingClientRect().width>10);
  return{editors:vis.map(x=>({tag:x.tagName,cls:x.className.slice(0,60),val:(x.value||x.innerText||'').slice(0,60),w:Math.round(x.getBoundingClientRect().width),h:Math.round(x.getBoundingClientRect().height)}))}}));
 await page.keyboard.press('End');await page.keyboard.type(' — aggiunta in coda per vedere il caret');
 await settle(page,450);await attempt(page,'buzan-text-editing-typed',async()=>{});
 await page.keyboard.press('Enter');await settle(page,550);
 await attempt(page,'buzan-text-editing-done',async()=>{});
 report.checks['buzan-text-after-edit']=await measure(page);
 /* styled formatting */
 ids=await seed(page,'text','buzan-curve');
 await page.evaluate(ids=>{const a=window.neuroMapApp;
  const n=a.state.findNode(ids['Testo lunghissimo seicento']);
  n.textStyles=[{start:0,end:24,bold:true,color:'#e11d48'},{start:25,end:90,highlight:'#fde68a'},{start:91,end:150,italic:true,underline:true,color:'#2563eb'},{start:151,end:200,strike:true}];
  const n2=a.state.findNode(ids['Sinistra lunga quattrocento']);n2.fontHighlight='#a7f3d0';n2.fontUnderline=true;n2.markers=['star','check'];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.()},ids);await settle(page,550);
 await attempt(page,'buzan-text-styled',async()=>{});
 report.checks['buzan-styled']=await measure(page);
 /* huge */
 ids=await seed(page,'huge','buzan-curve');
 report.checks['buzan-huge']=await measure(page);
 await attempt(page,'buzan-huge-full',async()=>{});
 await page.evaluate(id=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);
  a.renderer.camera.zoom=0.9;a.renderer.camera.x=innerWidth/2-m.x*0.9;a.renderer.camera.y=innerHeight/2-m.y*0.9;
  a.recalculateAndRender?.()},ids['Duemila caratteri sul ramo']);await settle(page,450);
 await attempt(page,'buzan-huge-zoom',async()=>{});
 await ctx.close();
 const dark=await newPage(browser,{width:1440,height:900,dark:true});await boot(dark.page,DESKTOP);
 await seed(dark.page,'text','buzan-curve');
 await attempt(dark.page,'buzan-text-dark',async()=>{});
 await dark.ctx.close();
}
async function freeBranches(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900});await boot(page,DESKTOP);
 let ids=await seed(page,'classic','buzan-curve');
 await attempt(page,'free-before',async()=>{});
 /* 1 double-click empty canvas */
 await page.mouse.dblclick(220,720);await settle(page,600);
 await attempt(page,'free-dblclick-created',async()=>{});
 op('free-dblclick',await page.evaluate(()=>{const a=window.neuroMapApp;
  return a.state.getAllNodes().filter(n=>n.isFloating).map(n=>({text:n.text,pos:n.floatingPosition,parent:a.state.findNode(n.parentId)?.text}))}));
 await page.keyboard.press('Escape');await settle(page,300);
 /* type into it if editor open, else select+type */
 await page.keyboard.type('Idee per il weekend');await settle(page,350);
 await page.keyboard.press('Enter');await settle(page,550);
 await attempt(page,'free-renamed',async()=>{});
 op('free-renamed',await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().filter(n=>n.isFloating).map(n=>n.text)));
 /* 2 right-click empty -> context menu */
 await page.mouse.click(1180,180,{button:'right'});await settle(page,600);
 await attempt(page,'free-ctx-menu',async()=>{});
 op('free-ctx-menu',await page.evaluate(()=>[...document.querySelectorAll('button,[role=menuitem]')]
  .filter(e=>e.getBoundingClientRect().width>10&&getComputedStyle(e).display!=='none')
  .map(e=>(e.innerText||'').trim()).filter(t=>/liber|free|floating|nuov/i.test(t)).slice(0,8)));
 await page.evaluate(()=>{const b=document.getElementById('ctx-canvas-new-floating');if(b)b.click()});await settle(page,600);
 await attempt(page,'free-ctx-created',async()=>{});
 op('free-ctx-created',await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().filter(n=>n.isFloating).map(n=>n.text)));
 await page.keyboard.press('Escape');await settle(page,300);
 /* 3 give first free branch children + long text + image via keyboard/API mix */
 const freeId=await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().find(n=>n.isFloating)?.id);
 await page.evaluate(id=>{const a=window.neuroMapApp;a.state.selectedNodeId=id;a.state.selectedNodeIds=[id];a.recalculateAndRender?.()},freeId);
 await page.keyboard.press('Tab');await settle(page,550);
 await attempt(page,'free-child-tab',async()=>{});
 op('free-child-tab',await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);
  return{children:(n.children||[]).map(c=>c.text),sel:a.state.findNode(a.state.selectedNodeId)?.text}},freeId));
 await page.keyboard.type('Primo figlio del ramo libero con una descrizione abbastanza lunga da andare a capo più volte sul ramo');
 await page.keyboard.press('Enter');await settle(page,550);
 await page.evaluate(id=>{const a=window.neuroMapApp;
  const kid=a.state.addChildNode(id,a.layout,'Secondo figlio');a.markChanged();a.recalculateAndRender()},freeId).catch(e=>op('free-addchild-api',{error:String(e).slice(0,150)}));
 await settle(page,450);
 await addImage(page,freeId,220,140,'libero');
 await page.evaluate(()=>window.neuroMapApp.fitToScreen?.());await settle(page,450);
 await attempt(page,'free-with-children-image',async()=>{});
 report.checks['free-measure']=await measure(page).catch(e=>({error:String(e).slice(0,120)}));
 /* 4 drag free branch to new position */
 const fp=await ptOf(page,freeId);
 await drag(page,fp,{x:fp.x+180,y:fp.y-140});
 await attempt(page,'free-moved',async()=>{});
 op('free-moved',await page.evaluate(id=>{const n=window.neuroMapApp.state.findNode(id);
  return{floating:!!n.isFloating,pos:n.floatingPosition}},freeId));
 /* 5 drag free branch onto a map branch (attach) */
 const fp2=await ptOf(page,freeId),tp=await ptOf(page,ids['Cibo']);
 await attempt(page,'free-attach-mid',async()=>{await page.mouse.move(fp2.x,fp2.y);await page.mouse.down();
  await page.mouse.move(tp.x,tp.y,{steps:18});await settle(page,400)});
 await page.mouse.up();await settle(page,600);
 await attempt(page,'free-attached',async()=>{});
 op('free-attach',await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);
  return{floating:!!n.isFloating,parent:a.state.findNode(n.parentId)?.text}},freeId));
 /* 6 detach again via the branch context menu (discoverable, no Alt) */
 const fp3=await ptOf(page,freeId);
 if(fp3){await page.mouse.click(fp3.x,fp3.y,{button:'right'});await settle(page,600);
  await attempt(page,'free-detach-menu',async()=>{});
  op('free-detach-menu-label',await page.evaluate(()=>document.getElementById('ctx-detach-branch-label')?.textContent));
  await page.evaluate(()=>document.getElementById('ctx-detach-branch')?.click());await settle(page,600);}
 await attempt(page,'free-detached-again',async()=>{});
 op('free-detach',await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);
  return{floating:!!n.isFloating,parent:a.state.findNode(n.parentId)?.text}},freeId));
 /* 7 collapse badge */
 await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);n.collapsed=true;
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.()},freeId);await settle(page,500);
 await attempt(page,'free-collapsed-badge',async()=>{});
 op('free-badge',await page.evaluate(id=>{const a=window.neuroMapApp,b=a.renderer._nmBadgeGeom?.get(id);
  return b?{label:b.label}:null},freeId));
 await page.evaluate(id=>{const a=window.neuroMapApp,n=a.state.findNode(id);n.collapsed=false;
  a.markChanged();a.recalculateAndRender()},freeId);await settle(page,400);
 /* 8 export SVG contains free text; minimap visible? */
 op('free-export-svg',await page.evaluate(async()=>{const a=window.neuroMapApp;
  try{const r=await a.io.exportSVG({captureOnly:true});const s=typeof r==='string'?r:(r?.data?new TextDecoder().decode(r.data):(r?.svg||r?.text||''));
   return{len:s.length,hasFree:/w.*e.*e.*k.*e.*n.*d/s.test(s)||s.includes('weekend'),hasChild:/P.*r.*i.*m.*o/s.test(s)}}catch(e){return{error:String(e).slice(0,160)}}}));
 op('free-minimap',await page.evaluate(()=>{const m=document.getElementById('nm616-minimap-shell');
  return m?{visible:m.getBoundingClientRect().width>10,cls:m.className.slice(0,80)}:null}));
 /* 9 delete + undo */
 const beforeDel=await snap(page);
 await page.evaluate(id=>{const a=window.neuroMapApp;a.state.selectedNodeId=id;a.state.selectedNodeIds=[id]},freeId);
 await page.keyboard.press('Delete');await settle(page,550);
 await attempt(page,'free-deleted',async()=>{});
 op('free-delete',await page.evaluate(id=>({exists:!!window.neuroMapApp.state.findNode(id)}),freeId));
 await page.keyboard.press('Control+z');await settle(page,550);
 await attempt(page,'free-delete-undo',async()=>{});
 op('free-delete-undo',{exact:(await snap(page))===beforeDel});
 /* 10 paste a branch onto empty? copy free, paste */
 await page.evaluate(id=>{const a=window.neuroMapApp;a.state.selectedNodeId=id;a.state.selectedNodeIds=[id]},freeId);
 await page.keyboard.press('Control+c');await settle(page,300);
 await page.mouse.click(700,190);await settle(page,300);
 await page.keyboard.press('Control+v');await settle(page,700);
 await attempt(page,'free-paste',async()=>{});
 op('free-paste',await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().filter(n=>n.isFloating).map(n=>n.text)));
 await ctx.close();
}
async function surfaces(browser){
 const{ctx,page}=await newPage(browser,{width:1440,height:900});await boot(page,DESKTOP,false);
 await attempt(page,'surf-home-it',async()=>{});
 await page.evaluate(()=>document.getElementById('nm-home-close')?.click());await settle(page,450);
 for(const m of['file','edit','insert','view','tools','help']){
  await attempt(page,'surf-menu-'+m,async()=>{await page.evaluate(id=>document.getElementById(id)?.click(),'btn-menu-'+m)});
  await page.keyboard.press('Escape');await settle(page,250);}
 await attempt(page,'surf-settings',async()=>{await page.evaluate(()=>document.getElementById('gl-settings-quick')?.click())});
 await page.keyboard.press('Escape');await settle(page,250);
 /* empty map */
 await page.evaluate(()=>{const a=window.neuroMapApp;a.importHierarchy({text:'Nuova mappa',children:[]},{newTab:true});
  a.state.branchStyle='buzan-curve';a.markChanged();a.recalculateAndRender();a.fitToScreen?.()});await settle(page,500);
 await attempt(page,'surf-empty-map',async()=>{});
 /* right-click node menu */
 const ids=await seed(page,'classic','buzan-curve');
 const p=await ptOf(page,ids['Cibo']);
 await page.mouse.click(p.x,p.y,{button:'right'});await settle(page,600);
 await attempt(page,'surf-node-ctx',async()=>{});
 op('surf-node-ctx-texts',await page.evaluate(()=>[...document.querySelectorAll('button,[role=menuitem]')]
  .filter(e=>e.getBoundingClientRect().width>10&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden')
  .map(e=>(e.innerText||'').trim().replace(/\s+/g,' ')).filter(Boolean).slice(0,40)));
 await page.keyboard.press('Escape');
 await ctx.close();
 const en=await newPage(browser,{width:1440,height:900,lang:'en'});await boot(en.page,DESKTOP,false);
 await attempt(en.page,'surf-home-en',async()=>{});
 await en.ctx.close();
}
async function android(browser){
 const{ctx,page}=await newPage(browser,{width:390,height:844,mobile:true});await boot(page,ANDROID,false);
 await attempt(page,'android-home',async()=>{});
 let ids=await seed(page,'classic','xmind8');
 await attempt(page,'android-classic',async()=>{});
 ids=await seed(page,'text','buzan-curve');
 report.checks['android-buzan-text']=await measure(page).catch(e=>({error:String(e).slice(0,120)}));
 await attempt(page,'android-buzan-text',async()=>{});
 /* free branch on android: double tap empty */
 await page.touchscreen.tap(70,700);await page.waitForTimeout(180);await page.touchscreen.tap(70,700);await settle(page,700);
 await attempt(page,'android-free-doubletap',async()=>{});
 op('android-free-doubletap',await page.evaluate(()=>window.neuroMapApp.state.getAllNodes().filter(n=>n.isFloating).map(n=>n.text)));
 await page.keyboard.press('Escape').catch(()=>{});await page.evaluate(()=>{window.neuroMapApp.closeEditor?.(true);window.neuroMapApp.fitToScreen?.()});await settle(page,600);
 /* touch drag a branch */
 const p=await ptOf(page,ids['Testo lungo duecento caratteri']);
 if(p){await page.touchscreen.tap(p.x,p.y);await settle(page,450);
  await attempt(page,'android-tap-select',async()=>{});
  op('android-tap-select',await page.evaluate(id=>({sel:window.neuroMapApp.state.selectedNodeId===id}),ids['Testo lungo duecento caratteri']))}
 await ctx.close();
 const dark=await newPage(browser,{width:390,height:844,mobile:true,dark:true});await boot(dark.page,ANDROID);
 await seed(dark.page,'classic','buzan-curve');
 await attempt(dark.page,'android-dark-buzan',async()=>{});
 await dark.ctx.close();
}
(async()=>{const sp=await servers();const browser=await chromium.launch();
 try{await classicOps(browser);await buzanText(browser);await freeBranches(browser);await surfaces(browser);await android(browser)}
 finally{await browser.close();sp.forEach(p=>p.kill())}
 report.finishedAt=new Date().toISOString();
 fs.writeFileSync(path.join(root,'docs/qa/muse-critici9-audit',phase+'-audit.json'),JSON.stringify(report,null,2));
 console.log(phase,report.shots.length,'shots',report.failures.length,'failures',report.errors.length,'errors',report.ops.length,'ops');
 console.log('failures',JSON.stringify(report.failures));
 console.log('checks',JSON.stringify(Object.fromEntries(Object.entries(report.checks).map(([k,v])=>[k,v&&v.counts?v.counts:v])),null,1));})();
