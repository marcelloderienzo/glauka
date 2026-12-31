#!/usr/bin/env node
/* Buzan6 harness: deterministic extreme-text / image / drag / click cases.
   Invariant: zero measured glyph collisions (same measurer as capture),
   junction continuity, flat label run, exact undo. Desktop + Android. */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('@playwright/test');
const root=path.resolve(__dirname,'..','..');
const DESKTOP='http://127.0.0.1:5174/index.html';
const ANDROID='http://127.0.0.1:5173/app/index.html';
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
/* Reuse the capture measurer verbatim so counts are comparable. */
const captureSrc=fs.readFileSync(path.join(__dirname,'muse-buzan6-capture.cjs'),'utf8');
const mStart=captureSrc.indexOf('const MEASURE=()=>{');
const mEnd=captureSrc.indexOf('\n};\nasync function settle');
if(mStart<0||mEnd<0)throw new Error('measurer not found in capture script');
const MEASURE=eval(captureSrc.slice(mStart+'const MEASURE='.length,mEnd+2));
const SENT='il ramo deve restare leggibile anche quando il testo cresce molto e i vicini si spostano per fare spazio senza coprire nessuna lettera ';
function T(head,n){let s=head+': ';while(s.length<n)s+=SENT;s=s.slice(0,n);
  const cut=s.lastIndexOf(' ');return (cut>head.length+10?s.slice(0,cut):s).trim();}
let seed=1234567;
const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const leaf=text=>({text,children:[]});
function randomTree(caseNo,maxLen){
  let counter=0;
  const make=(depth)=>{
    counter++;
    const len=rnd()<0.25?ri(3,40):ri(120,maxLen);
    const text=len<50?('N'+caseNo+'-'+counter):T('N'+caseNo+'-'+counter,len);
    const kids=depth>=3?0:ri(0,depth===0?4:3);
    const children=[];
    for(let i=0;i<kids;i++)children.push(make(depth+1));
    const node={text,children};
    if(depth===1)node.sidePinned=rnd()<0.5?'left':'right';
    return node;
  };
  const rootNode=make(0);
  if(!rootNode.children.length)rootNode.children.push(leaf(T('Riserva',400)));
  return rootNode;
}
const SEED=(spec)=>{
  const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(spec.tree,{newTab:false});
  const s=a.state;s.branchStyle='buzan-curve';s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return s.getAllNodes().map(n=>({id:n.id,text:n.text,parentId:n.parentId}));
};
const INVARIANTS=()=>{
  const a=window.neuroMapApp,s=a.state,layout=a.layout,renderer=a.renderer;
  const nodes=s.getAllNodes(),byId=new Map(nodes.map(n=>[n.id,n]));
  const kidsOf=new Map();
  for(const n of nodes){const p=byId.get(n.parentId);if(p){const l=kidsOf.get(p.id)||[];l.push(n);kidsOf.set(p.id,l);}}
  let junctionErrors=0,maxLabelAngle=0,gapErrors=0,checked=0;
  for(const n of nodes){
    if(n.side==='root')continue;
    const m=layout.getLayout(n.id),parent=byId.get(n.parentId);
    if(!m||!parent)continue;
    const sibs=(kidsOf.get(parent.id)||[]).filter(c=>!c.isSummary&&!c.isFloating);
    const g=renderer.computeBranchGeometry(parent,n,sibs.indexOf(n),sibs.length);
    if(!g)continue;
    const curve=NeuroMapGraphics.buzanCurve(g);checked++;
    if(Math.abs(curve.junction.x-m.attachOutX)>0.01||Math.abs(curve.junction.y-m.attachOutY)>0.01)junctionErrors++;
    if(parent.side!=='root'){
      const pm=layout.getLayout(parent.id);
      if(Math.abs(g.startX-pm.attachOutX)>0.01||Math.abs(g.startY-pm.attachOutY)>0.01)junctionErrors++;
    }
    if(Math.abs(curve.label.gapPx-2.2)>0.01)gapErrors++;
    // label-zone tangent must stay near-flat (text inside reserved lane)
    for(const pt of curve.label.path)
      if(pt.dist<=curve.label.endInset+curve.label.textWidth+2)
        maxLabelAngle=Math.max(maxLabelAngle,Math.abs(pt.angle));
  }
  return{checked,junctionErrors,gapErrors,maxLabelAngle:+maxLabelAngle.toFixed(4)};
};
async function settle(page,ms=260){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}).catch(()=>{});
  await page.waitForTimeout(ms);
}
async function boot(browser,url,width,height,mobile){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'it-IT',isMobile:mobile,hasTouch:mobile});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    localStorage.setItem('nm6_locale','it');
    localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
  });
  await page.goto(url);
  await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});
  await settle(page,800);
  await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));document.getElementById('nm-home-close')?.click();});
  return{ctx,page,errors};
}
async function runPlatform(browser,name,url,width,height,mobile){
  const{ctx,page,errors}=await boot(browser,url,width,height,mobile);
  const cats={};const failures=[];
  const record=(cat,ok,detail)=>{
    cats[cat]=cats[cat]||{cases:0,passed:0,collisions:0};
    cats[cat].cases++;if(ok)cats[cat].passed++;
    const coll=detail&&(detail.totalCollisions??detail.measure?.total??detail.collisions);if(coll)cats[cat].collisions+=coll;
    if(!ok)failures.push({platform:name,cat,detail:JSON.stringify(detail).slice(0,400)});
  };
  const check=async(cat,tree,extra,label)=>{
    const nodes=await page.evaluate(SEED,{tree});
    await settle(page,220);
    if(extra)await extra(nodes);
    const measure=await page.evaluate(MEASURE);
    const inv=await page.evaluate(INVARIANTS);
    const ok=measure.totalCollisions===0&&measure.boxOverlaps===0
      &&inv.junctionErrors===0&&inv.gapErrors===0&&inv.maxLabelAngle<=0.12;
    record(cat,ok,{label,measure:{total:measure.totalCollisions,counts:measure.counts,box:measure.boxOverlaps,maxLines:measure.maxLines},inv});
    return{nodes,measure,inv};
  };
  /* 1) single extreme branch, both sides, 300..2000 chars */
  for(const len of[300,600,1000,1500,2000])for(const side of['right','left']){
    await check('single-extreme',{text:'Singolo '+len,children:[
      {text:T('Enorme',len),sidePinned:side,children:[leaf(T('Figlio lungo',500)),leaf('Corto')]},
      {text:T('Vicino',420),sidePinned:side,children:[leaf('Breve')]},
      {text:T('Altro lato',520),sidePinned:side==='right'?'left':'right',children:[leaf(T('Figlio altro',300))]}]});
  }
  /* 2) all-long deterministic random trees */
  seed=987654;
  for(let i=0;i<40;i++)await check('random-all-long',randomTree(i,900));
  /* 3) single word without spaces */
  for(const len of[60,120,200,300]){
    await check('long-word',{text:'Parola '+len,children:[
      {text:'a'.repeat(len),sidePinned:'right',children:[leaf(T('Dopo',300))]},
      {text:T('Vicino parola',430),sidePinned:'right',children:[]},
      {text:T('Sinistra',380),sidePinned:'left',children:[leaf('Breve')]}]});
  }
  /* 4) images + long text, random sizes/offsets */
  seed=555111;
  for(let i=0;i<30;i++){
    const tree=randomTree(100+i,700);tree.text='Images case '+i;
    await check('images-long-text',tree,async(nodes)=>{
      const targets=nodes.filter(n=>n.text.length>150).slice(0,5);
      const imgs=targets.map(n=>({id:n.id,w:ri(60,360),h:ri(60,300),
        dx:ri(-200,200),dy:[ -84,-40,0,60,150,260][ri(0,5)]}));
      await page.evaluate((imgs)=>{
        const a=window.neuroMapApp;
        const svg=(w,h)=>'data:image/svg+xml;utf8,'+encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#38bdf8"/></svg>`);
        for(const im of imgs)
          a.state.addImageItem({src:svg(im.w,im.h),width:im.w,height:im.h,
            naturalWidth:im.w,naturalHeight:im.h,aspectLocked:true,mode:'attached',
            attachedNodeId:im.id,offset:{dx:im.dx,dy:im.dy},worldPos:{x:0,y:0}},false);
        a.state.selectedImageId=null;a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
      },imgs);
      await settle(page,220);
    });
  }
  /* 5) reparent big blocks (with image) + exact undo */
  seed=24680;
  for(let i=0;i<20;i++){
    const tree={text:'Drag '+i,children:[
      {text:T('Blocco grande',ri(500,1200)),sidePinned:'right',children:[leaf(T('Figlio blocco',400)),leaf('Corto')]},
      {text:T('Destinazione',ri(300,700)),sidePinned:i%2?'left':'right',children:[leaf(T('Figlio dest',350))]},
      {text:T('Terzo ramo',450),sidePinned:'left',children:[leaf('Breve')]}]};
    const nodes=await page.evaluate(SEED,{tree});
    await settle(page,220);
    const big=nodes.find(n=>n.text.startsWith('Blocco grande'));
    const dest=nodes.find(n=>n.text.startsWith('Destinazione'));
    await page.evaluate((id)=>{
      const a=window.neuroMapApp;
      const svg='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="100%" height="100%" fill="#f59e0b"/></svg>');
      a.state.addImageItem({src:svg,width:240,height:160,naturalWidth:240,naturalHeight:160,
        aspectLocked:true,mode:'attached',attachedNodeId:id,offset:{dx:0,dy:-84},worldPos:{x:0,y:0}},false);
      a.markChanged();a.recalculateAndRender();
    },big.id);
    await settle(page,220);
    const snap=await page.evaluate(()=>window.neuroMapApp.state.getAllNodes()
      .map(n=>[n.id,n.text,n.parentId].join('|')).sort().join('\n'));
    const moved=await page.evaluate(({big,dest})=>{
      const a=window.neuroMapApp;
      const res=a.v5ReparentNode(big,dest,false,true);
      a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
      return res;
    },{big:big.id,dest:dest.id});
    await settle(page,220);
    const measure=await page.evaluate(MEASURE);
    const inv=await page.evaluate(INVARIANTS);
    const undone=await page.evaluate(()=>{
      const a=window.neuroMapApp;
      a.state.undo();a.markChanged();a.recalculateAndRender();
      return a.state.getAllNodes().map(n=>[n.id,n.text,n.parentId].join('|')).sort().join('\n');
    });
    await settle(page,220);
    const measureAfterUndo=await page.evaluate(MEASURE);
    const ok=moved===true&&measure.totalCollisions===0&&inv.junctionErrors===0
      &&undone===snap&&measureAfterUndo.totalCollisions===0;
    record('drag-reparent-undo',ok,{moved,collisions:measure.totalCollisions,
      afterUndo:measureAfterUndo.totalCollisions,undoExact:undone===snap,inv});
  }
  /* 6) click / selection on long branches (real mouse) */
  for(let i=0;i<6;i++){
    const tree=randomTree(200+i,800);
    const nodes=await page.evaluate(SEED,{tree});
    await settle(page,300);
    const target=nodes.filter(n=>n.text.length>250)[0]||nodes[1];
    const pt=await page.evaluate((id)=>{
      const a=window.neuroMapApp,m=a.layout.getLayout(id);
      a.renderer.camera.zoom=1;
      a.renderer.camera.x=innerWidth/2-m.x;
      a.renderer.camera.y=innerHeight/2-m.y;
      a.recalculateAndRender?.();
      const p=a.renderer.worldToScreen(m.x,m.y);
      return{x:p.x,y:p.y};
    },target.id);
    await settle(page,300);
    await page.mouse.click(pt.x,pt.y);
    await settle(page,350);
    const selected=await page.evaluate(()=>window.neuroMapApp.state.selectedNodeId);
    record('click-select',selected===target.id,{selected,expected:target.id});
  }
  await ctx.close();
  return{name,cats,failures,errors};
}
(async()=>{
  const spawned=await ensureServers();
  const browser=await chromium.launch();
  const results=[];
  try{
    results.push(await runPlatform(browser,'desktop',DESKTOP,1440,900,false));
    results.push(await runPlatform(browser,'android',ANDROID,390,844,true));
  }finally{await browser.close();spawned.forEach(p=>p.kill());}
  let totalCases=0,totalPassed=0,totalCollisions=0;
  for(const r of results){
    console.log('==',r.name,'pageerrors',r.errors.length);
    for(const[cat,v]of Object.entries(r.cats)){
      console.log(' ',cat,v.passed+'/'+v.cases,'collisions',v.collisions);
      totalCases+=v.cases;totalPassed+=v.passed;totalCollisions+=v.collisions;
    }
    for(const f of r.failures.slice(0,10))console.log('  FAIL',f.cat,f.detail);
  }
  console.log('TOTAL',totalPassed+'/'+totalCases,'collisions',totalCollisions);
  fs.writeFileSync(path.join(root,'docs/qa/muse-buzan6-audit','harness.json'),
    JSON.stringify({finishedAt:new Date().toISOString(),results,totalCases,totalPassed,totalCollisions},null,2));
  if(totalPassed!==totalCases)process.exit(1);
})();
