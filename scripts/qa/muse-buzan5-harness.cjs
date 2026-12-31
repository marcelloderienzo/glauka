#!/usr/bin/env node
/* Buzan5 10k harness: real app APIs in the real page, seeded and counted.
   Usage: node scripts/qa/muse-buzan5-harness.cjs [desktop|android] */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');
const http=require('node:http');
const {chromium}=require('@playwright/test');
const target=process.argv[2]||'desktop';
const root=path.resolve(__dirname,'..','..');
const URLS={desktop:'http://127.0.0.1:5174/index.html',android:'http://127.0.0.1:5173/app/index.html'};
function up(url){return new Promise(res=>{const req=http.get(url,r=>{r.resume();res(r.statusCode<400);});req.on('error',()=>res(false));req.setTimeout(3000,()=>{req.destroy();res(false);});});}
async function ensureServer(){
  if(await up(URLS[target]))return null;
  const platform=target==='android'?'android':'macos',port=target==='android'?5173:5174;
  const child=spawn('python3',['scripts/dev/serve.py',platform,'--port',String(port)],{cwd:root,stdio:'ignore'});
  const deadline=Date.now()+180000;
  while(!(await up(URLS[target]))){if(Date.now()>deadline)throw new Error('server timeout');await new Promise(r=>setTimeout(r,1000));}
  return child;
}
const HARNESS=()=>{
  const a=window.neuroMapApp;let s=a.state;
  let seed=20261231;
  const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
  const pick=arr=>arr[Math.floor(rnd()*arr.length)];
  const counts={},failures=[];
  const count=(cat,n=1)=>{counts[cat]=(counts[cat]||0)+n;};
  const fail=(cat,detail)=>{if(failures.length<60)failures.push({cat,detail:String(detail).slice(0,220)});counts[cat+'_fail']=(counts[cat+'_fail']||0)+1;};
  const words=['ramo','dolce','curva','testo','appoggiato','iMindMap','strategia','mercato','studio','anatomia','Ωμέγα','café','naïve','2027','€','µm','αβγ','🚀','👨‍👩‍👧‍👦','مرحبا','שלום','日本語','supercalifragilistichespiralidoso','x'];
  const makeText=(len)=>{
    if(len<=1)return pick(words).slice(0,1)||'x';
    let t='';
    while(t.length<len)t+=(t?' ':'')+pick(words);
    return t.slice(0,len).trim()||'x';
  };
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  delete window.__buzanLongTextMode;

  // --- 1) Geometry: 3200 distinct curve cases ---
  for(let i=0;i<3200;i++){
    const dir=rnd()<.5?1:-1,depth=1+Math.floor(rnd()*5);
    const span=60+rnd()*700,dy=(rnd()-.5)*Math.min(900,span*2.2); // realistic lane geometry
    const textWidth=20+rnd()*420;
    const g={dir,startX:0,startY:0,endX:dir*span*.7,endY:dy,
      underlineEndX:dir*span,underlineEndY:dy,startWidth:16,endWidth:4,
      strokeScale:.5+rnd()*1.5,
      cLayout:{depth,textWidth,fontSize:11+rnd()*10,width:textWidth+30,
        lines:rnd()<.3?['a','b']:['a']}};
    const c=NeuroMapGraphics.buzanCurve(g);
    count('geometria_curve');
    if(c.junction.x!==dir*span||c.junction.y!==dy)fail('geometria_curve','junction '+i);
    if(/NaN|Infinity/.test(c.path))fail('geometria_curve','path NaN '+i);
    if(Math.abs(c.label.gapPx-2.2*g.strokeScale)>.01)fail('geometria_curve','gap '+c.label.gapPx);
    if(Math.abs(c.angle)>.73)fail('geometria_curve','angle '+c.angle);
    for(let k=1;k<c.widths.length;k++)if(c.widths[k]>c.widths[k-1]+1e-9){fail('geometria_curve','taper grows '+i);break;}
    // tangent smoothness: no kink > 6 degrees between samples
    let maxStep=0;
    for(let k=1;k<c.center.length;k++){
      const a1=Math.atan2(c.center[k].y-c.center[k-1].y,Math.abs(c.center[k].x-c.center[k-1].x));
      if(k>1){const a0=Math.atan2(c.center[k-1].y-c.center[k-2].y,Math.abs(c.center[k-1].x-c.center[k-2].x));
        maxStep=Math.max(maxStep,Math.abs(a1-a0)*180/Math.PI);}
    }
    if(maxStep>6)fail('geometria_curve','kink '+maxStep.toFixed(1)+'deg case '+i);
  }

  // --- 2) Wrap/hybrid measure: 1600 texts ---
  a.importHierarchy({text:'Harness',children:[{text:'base',sidePinned:'right',children:[]}]},{newTab:false});
  s=a.state;s.branchStyle='buzan-curve';a.layout.branchStyle='buzan-curve';
  const probe=s.getAllNodes().find(n=>n.text==='base');
  for(let i=0;i<1600;i++){
    const len=1+Math.floor(rnd()*300);
    const depth=1+Math.floor(rnd()*4);
    const text=rnd()<.08?'parola'.repeat(1+Math.floor(rnd()*30)):makeText(len);
    probe.text=text;probe.labelWrapChars=null;
    const m=a.layout.measureNode(probe,depth);
    count('testo_lungo_wrap');
    const cap=depth<=1?400:340;
    const singleWord=!/\s/.test(text);
    if(m.textWidth>cap+26&&!singleWord)fail('testo_lungo_wrap','width '+Math.round(m.textWidth)+' cap '+cap+' len '+len);
    if(!m.lines.length||m.lines.some(l=>typeof l!=='string'))fail('testo_lungo_wrap','lines '+i);
    if(m.lines.join(' ').replace(/\s+/g,' ').trim().length<Math.min(text.replace(/\s+/g,' ').trim().length,10)&&len>10)
      fail('testo_lungo_wrap','text lost len '+len);
    if(!Number.isFinite(m.width+m.height+m.textWidth))fail('testo_lungo_wrap','non finite '+i);
  }
  probe.text='base';

  // --- helpers for tree cases ---
  const buildTree=(nPrim,maxDepth,longText)=>{
    const mk=(d)=>{
      const node={text:makeText(longText?20+Math.floor(rnd()*140):3+Math.floor(rnd()*24)),children:[]};
      if(d<maxDepth){const k=Math.floor(rnd()*4);for(let j=0;j<k;j++)node.children.push(mk(d+1));}
      return node;
    };
    const rootNode={text:'Centro '+Math.floor(rnd()*1e6),children:[]};
    for(let j=0;j<nPrim;j++){const p=mk(1);p.sidePinned=rnd()<.5?'left':'right';rootNode.children.push(p);}
    return rootNode;
  };
  const invariants=(cat)=>{
    const nodes=s.getAllNodes();const ids=new Set();let bad=0;
    const boxes=[];
    for(const n of nodes){
      if(ids.has(n.id))bad++;
      ids.add(n.id);
      const m=a.layout.getLayout(n.id);
      if(!m||!Number.isFinite(m.x+m.y+m.width+m.height))bad++;
      else if(n.side!=='root')boxes.push(m);
    }
    let overlaps=0;
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const A=boxes[i],B=boxes[j];
      const ox=Math.min(A.x+A.width/2,B.x+B.width/2)-Math.max(A.x-A.width/2,B.x-B.width/2);
      const oy=Math.min(A.y+A.height/2,B.y+B.height/2)-Math.max(A.y-A.height/2,B.y-B.height/2);
      if(ox>6&&oy>6)overlaps++;
    }
    if(bad)fail(cat,'bad nodes '+bad);
    return{overlaps,nodes:nodes.length};
  };
  const relayout=()=>{a.layout.branchStyle='buzan-curve';a.layout.defaultLabelWrapChars=Number(s.defaultLabelWrapChars)||18;a.layout.computeLayout(s.root,s.thresholdY,s.images);};
  const seedTree=(tree)=>{
    a.importHierarchy(tree,{newTab:false});
    s=a.state;s.branchStyle='buzan-curve';s.undoStack=[];s.redoStack=[];
    relayout();
  };

  // --- 3) Random tree layouts: 1800 ---
  let overlapCases=0,overlapTotal=0;
  for(let i=0;i<1800;i++){
    seedTree(buildTree(2+Math.floor(rnd()*6),2+Math.floor(rnd()*3),rnd()<.35));
    count('layout_alberi');
    const inv=invariants('layout_alberi');
    if(inv.overlaps){overlapCases++;overlapTotal+=inv.overlaps;}
  }
  counts.layout_overlap_cases=overlapCases;counts.layout_overlap_total=overlapTotal;

  // --- 4) Images: 1000 attach/layout/remove ---
  seedTree(buildTree(4,3,false));
  const imgSrc='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="100%" height="100%" fill="#0ea5e9"/></svg>');
  for(let i=0;i<1000;i++){
    const nodes=s.getAllNodes().filter(n=>n.side!=='root');
    const node=pick(nodes);
    const w=40+rnd()*320,h=40+rnd()*320;
    const m=a.layout.getLayout(node.id);
    const img=s.addImageItem({src:imgSrc,width:w,height:h,naturalWidth:w,naturalHeight:h,
      aspectLocked:true,mode:'attached',attachedNodeId:node.id,
      offset:{dx:(rnd()-.5)*80,dy:-((m?.height||36)/2+h/2+14)},
      worldPos:{x:m?.x||0,y:(m?.y||0)-100}},false);
    relayout();
    count('immagini');
    const inv=invariants('immagini');
    if(inv.overlaps)counts.immagini_overlap_cases=(counts.immagini_overlap_cases||0)+1;
    if(img)s.deleteImage(img.id);
    if(i%25===0){seedTree(buildTree(4,3,rnd()<.3));}
  }
  a.recalculateAndRender();

  // --- 5) Drag/reparent/chain/undo: 1600 ops ---
  seedTree({text:'Drag',children:[
    {text:'Alfa',sidePinned:'right',children:[{text:'Alfa uno',children:[]},{text:'Alfa due',children:[]}]},
    {text:'Beta',sidePinned:'right',children:[{text:'Beta uno',children:[]},{text:'Beta due',children:[]}]},
    {text:'Gamma',sidePinned:'left',children:[{text:'Gamma uno',children:[]},{text:'Gamma due',children:[]}]},
    {text:'Delta',sidePinned:'left',children:[{text:'Delta uno',children:[]},{text:'Delta due',children:[]}]}]});
  const serialize=()=>JSON.stringify(s.root,(k,v)=>['id','parentId','color','colorIndex','side','sidePinned','manualOffset','isFloating','floatingPosition'].includes(k)?undefined:v);
  for(let i=0;i<1600;i++){
    const nodes=s.getAllNodes().filter(n=>n.side!=='root');
    const src=pick(nodes),dst=pick(s.getAllNodes());
    const before=serialize();const undoDepth=s.undoStack.length;
    const ok=a.v5ReparentNode(src.id,dst.id,rnd()<.5,rnd()<.7);
    relayout();
    count('drag_agganci');
    invariants('drag_agganci');
    // cycle check: every parent chain reaches root
    for(const n of s.getAllNodes()){
      let cur=n,steps=0;
      while(cur&&cur.side!=='root'&&steps<200){cur=s.findNode(cur.parentId);steps++;}
      if(steps>=200){fail('drag_agganci','cycle at '+i);break;}
    }
    if(ok&&rnd()<.5){
      s.undo();relayout();count('undo');
      if(serialize()!==before)fail('undo','undo not exact case '+i);
      if(rnd()<.5){s.redo();relayout();count('redo');}
    }
    if(i%40===39)seedTree(buildTree(4,3,rnd()<.3));
  }

  // --- 6) Paste/collapse/Alt-reorder/zoom: 1200 ops ---
  seedTree(buildTree(5,3,true));
  for(let i=0;i<1200;i++){
    const op=i%4;
    if(op===0){
      const before=s.getAllNodes().length;
      const chunk=buildTree(1+Math.floor(rnd()*3),2,rnd()<.4);
      // paste = import as new tab content merged check via hierarchy count
      const countNodes=(n)=>1+(n.children||[]).reduce((acc,c)=>acc+countNodes(c),0);
      a.importHierarchy(chunk,{newTab:false});
      s=a.state;s.branchStyle='buzan-curve';relayout();
      count('paste_massivo');
      if(s.getAllNodes().length!==countNodes(chunk))fail('paste_massivo','count mismatch '+i);
      invariants('paste_massivo');
    }else if(op===1){
      const nodes=s.getAllNodes().filter(n=>(n.children||[]).length);
      if(nodes.length){const n=pick(nodes);n.collapsed=!n.collapsed;relayout();}
      count('collapse_expand');invariants('collapse_expand');
    }else if(op===2){
      // Alt+arrow equivalent: sibling reorder through reparent-onto-sibling
      const nodes=s.getAllNodes().filter(n=>n.side!=='root');
      const src=nodes.length?pick(nodes):null;const parent=src?s.findNode(src.parentId):null;
      const sibs=(parent?.children||[]).filter(c=>c.id!==src.id);
      if(src&&sibs.length)a.v5ReparentNode(src.id,pick(sibs).id,rnd()<.5,false);
      relayout();count('alt_riordino');invariants('alt_riordino');
    }else{
      a.renderer.camera.zoom=.2+rnd()*2.6;
      a.renderer.camera.x=(rnd()-.5)*800;a.renderer.camera.y=(rnd()-.5)*600;
      a.requestRender?.();count('zoom_pan');
      if(!Number.isFinite(a.renderer.camera.zoom+a.renderer.camera.x+a.renderer.camera.y))fail('zoom_pan','camera NaN');
    }
    if(i%60===59)seedTree(buildTree(5,3,rnd()<.4));
  }

  const total=Object.entries(counts).filter(([k])=>!k.endsWith('_fail')&&!k.includes('overlap')).reduce((acc,[,v])=>acc+v,0);
  return{counts,total,failures,seedFinal:seed};
};
(async()=>{
  const server=await ensureServer();
  const browser=await chromium.launch();
  const errors=[];
  try{
    const ctx=await browser.newContext({viewport:target==='android'?{width:390,height:844}:{width:1440,height:900},
      isMobile:target==='android',hasTouch:target==='android',locale:'it-IT'});
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push('pageerror: '+e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text().slice(0,200));});
    await page.addInitScript(()=>{
      localStorage.setItem('nm6_locale','it');
      localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
    });
    await page.goto(URLS[target]);
    await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});
    await page.waitForTimeout(900);
    const started=Date.now();
    const result=await page.evaluate(HARNESS);
    result.target=target;result.durationMs=Date.now()-started;result.pageErrors=errors;
    const out=path.join(root,'docs/qa/muse-buzan5-audit','harness-'+target+'.json');
    fs.mkdirSync(path.dirname(out),{recursive:true});
    fs.writeFileSync(out,JSON.stringify(result,null,2));
    console.log(target,'total',result.total,'counts',JSON.stringify(result.counts));
    console.log('failures',result.failures.length,JSON.stringify(result.failures.slice(0,10)));
    console.log('pageErrors',errors.length,errors.slice(0,5));
  }finally{await browser.close();if(server)server.kill();}
})();
