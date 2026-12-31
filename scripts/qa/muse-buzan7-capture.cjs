#!/usr/bin/env node
/* Buzan7: extreme text (>>300 chars), attached images, selection, drag.
   Usage: node scripts/qa/muse-buzan6-capture.cjs before|round1|round2|after
   Measures real glyph-box collisions vs other ribbons / labels / images. */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
if(!['before','round1','round2','after'].includes(phase)){console.error('usage: before|round1|round2|after');process.exit(2);}
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-buzan7-audit',phase);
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
/* Deterministic Italian filler of (about) n chars, unique head word per node. */
const SENT='il ramo deve restare leggibile anche quando il testo cresce molto e i vicini si spostano per fare spazio senza coprire nessuna lettera della mappa ';
function T(head,n){
  let s=head+': ';
  while(s.length<n)s+=SENT;
  s=s.slice(0,n);
  const cut=s.lastIndexOf(' ');
  return (cut>head.length+10?s.slice(0,cut):s).trim();
}
const leaf=(text)=>({text,children:[]});
const node=(text,children,sidePinned)=>sidePinned?{text,sidePinned,children}:{text,children};
const MAPS={
  rich:{text:'Mappa ricca italiana con tanto testo',children:[
    node(T('Strategia generale',420),[
      node(T('Visione condivisa',560),[leaf(T('Obiettivi misurabili',240)),leaf('Valori'),leaf(T('Traguardi trimestrali',380))]),
      node(T('Mercato e concorrenti',300),[leaf(T('Analisi prezzi',210)),leaf(T('Nicchie emergenti',330))]),
      leaf(T('Rischi principali',470))],'right'),
    node(T('Prodotto e rami organici',260),[
      node(T('Curve dolci stile Buzan',620),[leaf(T('Testo sul ramo',180)),leaf(T('Giunzioni pulite',290))]),
      leaf(T('Funzionamento offline completo',350))],'right'),
    node(T('Studio e ripasso',380),[
      node(T('Appunti di anatomia',540),[leaf(T('Sintesi finale',200)),leaf(T('Schemi riassuntivi',410))]),
      node('Flashcards',[leaf(T('Carte scadute da recuperare',260)),leaf('Statistiche')]),
      leaf(T('Quiz di autovalutazione',320))],'left'),
    node(T('Dati sicuri e salvataggi',300),[
      node(T('Recovery e multi scheda',480),[leaf(T('Backup automatico',230)),leaf('Sincronizzazione')]),
      leaf(T('Esportazione completa',360))],'left')]},
  single:{text:'Un solo ramo lunghissimo',children:[
    node('Contesto', [leaf('Breve uno'),leaf('Breve due')],'right'),
    node(T('Il ramo enorme',1650),[
      leaf(T('Figlio del ramo enorme',500)),leaf('Corto'),leaf(T('Altro figlio lungo',340))],'right'),
    node(T('Vicino sotto',280),[leaf('Sotto breve')],'right'),
    node(T('Lato sinistro lungo',520),[leaf(T('Figlio sinistro',300)),leaf('Altro')],'left'),
    leaf('Piccolo a sinistra')]},
  allLong:{text:'Tutti i rami lunghi',children:[
    node(T('Primo ramo lungo',700),[leaf(T('Figlio primo',450)),leaf(T('Secondo figlio',380))],'right'),
    node(T('Secondo ramo lungo',550),[leaf(T('Figlio secondo',600)),leaf(T('Altro figlio',320))],'right'),
    node(T('Terzo ramo lungo',800),[leaf(T('Figlio terzo',500))],'right'),
    node(T('Quarto ramo lungo',650),[leaf(T('Figlio quarto',420)),leaf(T('Extra quarto',300))],'left'),
    node(T('Quinto ramo lungo',480),[leaf(T('Figlio quinto',560))],'left'),
    node(T('Sesto ramo lungo',760),[leaf(T('Figlio sesto',390)),leaf(T('Extra sesto',310))],'left')]},
  word:{text:'Parola lunghissima senza spazi',children:[
    node('Antidisestablishmentarianismopneumonoultramicroscopicosilicovulcanoconiosiantidisestablishmentarianismopneumonoultramicroscopicoextraordinario',
      [leaf(T('Dopo la parola enorme',300)),leaf('Breve')],'right'),
    node(T('Vicino con testo lungo',430),[leaf(T('Figlio vicino',260))],'right'),
    node(T('Sinistra lunga',380),[leaf('Sinistra breve')],'left')]},
  images:{text:'Immagini agganciate e tanto testo',children:[
    node(T('Foto grandi sul ramo',460),[
      leaf(T('Paesaggio orizzontale con descrizione lunga',380)),
      leaf(T('Ritratto verticale con descrizione',340)),
      leaf(T('Dettaglio piccolo',220))],'right'),
    node(T('Grafici e schemi',300),[
      leaf(T('Andamento annuale delle vendite',420)),leaf('Confronto breve')],'right'),
    node(T('Appunti visivi',520),[
      leaf(T('Schema riassuntivo completo',360)),
      leaf(T('Mappa concettuale larga',300)),
      leaf('Bozza piccola')],'left'),
    node(T('Archivio documenti',280),[leaf(T('Allegati da controllare',240))],'left')]},
};
const SEED=(spec)=>{
  const a=window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  a.importHierarchy(spec.tree,{newTab:true});
  const s=a.state;
  s.branchStyle=spec.style||'buzan-curve';
  s.undoStack=[];s.redoStack=[];
  a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  document.getElementById('v6-hide-layout')?.click();
  return s.getAllNodes().map(n=>({id:n.id,text:n.text}));
};
/* Real collision measurer: glyph polygons (replicating drawBuzanLabel)
   vs other ribbons, other labels, images, root. Spatial grid, SAT. */
const MEASURE=()=>{
  const a=window.neuroMapApp,s=a.state,layout=a.layout,renderer=a.renderer;
  const ctx=layout.measureCtx;
  const glyphs=[],ribbons=[],images=[];
  const nodes=s.getAllNodes();
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const kidsOf=new Map();
  for(const n of nodes){const p=byId.get(n.parentId);if(p){const l=kidsOf.get(p.id)||[];l.push(n);kidsOf.set(p.id,l);}}
  let maxLines=0,totalChars=0;
  for(const n of nodes){
    totalChars+=String(n.text||'').length;
    if(n.side==='root')continue;
    const m=layout.getLayout(n.id);if(!m)continue;
    maxLines=Math.max(maxLines,(m.lines||[]).length);
    const parent=byId.get(n.parentId);if(!parent)continue;
    const sibs=(kidsOf.get(parent.id)||[]).filter(c=>!c.isSummary&&!c.isFloating);
    const g=renderer.computeBranchGeometry(parent,n,sibs.indexOf(n),sibs.length);
    if(!g)continue;
    const curve=NeuroMapGraphics.buzanCurve(g);
    const dir=n.side==='left'?-1:1;
    // ribbon segment polygons
    const C=curve.center,W=curve.widths;
    for(let i=0;i<C.length-3;i+=3){
      const A=C[i],B=C[i+3],dx=B.x-A.x,dy=B.y-A.y,len=Math.hypot(dx,dy)||1;
      const nx=-dy/len,ny=dx/len,ha=W[i]/2,hb=W[i+3]/2;
      ribbons.push({nodeId:n.id,poly:[
        {x:A.x+nx*ha,y:A.y+ny*ha},{x:B.x+nx*hb,y:B.y+ny*hb},
        {x:B.x-nx*hb,y:B.y-ny*hb},{x:A.x-nx*ha,y:A.y-ny*ha}]});
    }
    // glyph polygons, exactly like drawBuzanLabel
    const label=curve.label,lines=(m.lines&&m.lines.length?m.lines:[n.text]);
    const lineHeight=m.lineHeight||Math.ceil((m.fontSize||15)*1.24);
    ctx.save();
    ctx.font=`${n.fontItalic?'italic ':''}${m.fontWeight??400} ${m.fontSize||15}px Inter, -apple-system, sans-serif`;
    const asc=(m.fontSize||15)*0.78,desc=(m.fontSize||15)*0.24;
    lines.forEach((text,lineIndex)=>{
      const graphemes=typeof Intl!=='undefined'&&Intl.Segmenter
        ?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].map(x=>x.segment)
        :[...text];
      const widths=graphemes.map(ch=>ctx.measureText(ch).width);
      const total=widths.reduce((x,y)=>x+y,0)||1;
      const scale=Math.min(1,label.textWidth/total);
      const lineWidth=total*scale;
      const lift=(lines.length-1-lineIndex)*lineHeight;
      let cursor=0;
      graphemes.forEach((ch,i)=>{
        const center=(cursor+widths[i]/2)*scale;cursor+=widths[i];
        if(!ch.trim())return;
        const dist=NeuroMapGraphics.buzanGlyphDist
          ?NeuroMapGraphics.buzanGlyphDist(label,dir,lines.length,center,lineWidth)
          :label.endInset+(dir===1?lineWidth-center:label.textWidth-(lineWidth-center));
        const pt=NeuroMapGraphics.buzanLabelPoint({label},dist);
        const nx=Math.sin(pt.angle),ny=-Math.cos(pt.angle);
        const cx=pt.x+nx*lift,cy=pt.y+ny*lift;
        const ca=Math.cos(pt.angle),sa=Math.sin(pt.angle),hw=widths[i]*scale/2;
        const poly=[[-hw,-asc],[hw,-asc],[hw,desc],[-hw,desc]].map(([lx,ly])=>({
          x:cx+lx*ca-ly*sa,y:cy+lx*sa+ly*ca}));
        glyphs.push({nodeId:n.id,ch,poly});
      });
    });
    ctx.restore();
  }
  for(const img of s.images||[]){
    if(img.mode!=='attached')continue;
    const r=renderer.resolveImageWorldRect(img);if(!r)continue;
    images.push({nodeId:img.attachedNodeId,poly:[
      {x:r.x,y:r.y},{x:r.x+r.w,y:r.y},{x:r.x+r.w,y:r.y+r.h},{x:r.x,y:r.y+r.h}]});
  }
  const rootM=layout.getLayout(s.root.id);
  const rootPoly=rootM?[{x:rootM.x-rootM.width/2,y:rootM.y-rootM.height/2},
    {x:rootM.x+rootM.width/2,y:rootM.y-rootM.height/2},
    {x:rootM.x+rootM.width/2,y:rootM.y+rootM.height/2},
    {x:rootM.x-rootM.width/2,y:rootM.y+rootM.height/2}]:null;
  const bbox=p=>({minX:Math.min(...p.map(q=>q.x)),maxX:Math.max(...p.map(q=>q.x)),
    minY:Math.min(...p.map(q=>q.y)),maxY:Math.max(...p.map(q=>q.y))});
  const sat=(A,B)=>{
    for(const P of[A,B])for(let i=0;i<P.length;i++){
      const a=P[i],b=P[(i+1)%P.length];
      let nx=-(b.y-a.y),ny=b.x-a.x;const len=Math.hypot(nx,ny)||1;nx/=len;ny/=len;
      const pa=A.map(q=>q.x*nx+q.y*ny),pb=B.map(q=>q.x*nx+q.y*ny);
      const overlap=Math.min(Math.max(...pa),Math.max(...pb))-Math.max(Math.min(...pa),Math.min(...pb));
      if(overlap<=0.5)return false;
    }
    return true;
  };
  const gridOf=(items,cell=90)=>{
    const grid=new Map();
    items.forEach((it,idx)=>{
      it._bb=bbox(it.poly);
      const x0=Math.floor(it._bb.minX/cell),x1=Math.floor(it._bb.maxX/cell);
      const y0=Math.floor(it._bb.minY/cell),y1=Math.floor(it._bb.maxY/cell);
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
        const k=x+','+y;const l=grid.get(k)||[];l.push(idx);grid.set(k,l);
      }
    });
    return{grid,cell};
  };
  const near=(index,bb)=>{
    const out=new Set(),cell=index.cell;
    const x0=Math.floor(bb.minX/cell),x1=Math.floor(bb.maxX/cell);
    const y0=Math.floor(bb.minY/cell),y1=Math.floor(bb.maxY/cell);
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)
      for(const idx of index.grid.get(x+','+y)||[])out.add(idx);
    return out;
  };
  const rIdx=gridOf(ribbons),gIdx=gridOf(glyphs),iIdx=gridOf(images);
  const counts={glyphVsOtherRibbon:0,glyphVsOtherGlyph:0,glyphVsImage:0,
    glyphVsOwnImage:0,glyphVsRoot:0};
  const pairs={ribbon:new Set(),glyph:new Set(),image:new Set()};
  const examples=[];
  glyphs.forEach((gl,gi)=>{
    const bb=bbox(gl.poly);
    for(const ri of near(rIdx,bb)){
      const r=ribbons[ri];if(r.nodeId===gl.nodeId)continue;
      if(sat(gl.poly,r.poly)){counts.glyphVsOtherRibbon++;
        pairs.ribbon.add(gl.nodeId+'|'+r.nodeId);
        if(examples.length<8)examples.push({kind:'ribbon',ch:gl.ch,node:byId.get(gl.nodeId)?.text.slice(0,30),other:byId.get(r.nodeId)?.text.slice(0,30)});}
    }
    for(const oi of near(gIdx,bb)){
      if(oi<=gi)continue;const o=glyphs[oi];if(o.nodeId===gl.nodeId)continue;
      if(sat(gl.poly,o.poly)){counts.glyphVsOtherGlyph++;
        pairs.glyph.add([gl.nodeId,o.nodeId].sort().join('|'));}
    }
    for(const ii of near(iIdx,bb)){
      const im=images[ii];
      if(sat(gl.poly,im.poly)){
        if(im.nodeId===gl.nodeId)counts.glyphVsOwnImage++;else counts.glyphVsImage++;
        pairs.image.add(gl.nodeId+'|'+im.nodeId);
        if(examples.length<8)examples.push({kind:'image',ch:gl.ch,node:byId.get(gl.nodeId)?.text.slice(0,30),other:byId.get(im.nodeId)?.text.slice(0,30)});}
    }
    if(rootPoly&&sat(gl.poly,rootPoly))counts.glyphVsRoot++;
  });
  // node box overlaps (classic sanity)
  const boxes=nodes.filter(n=>n.side!=='root').map(n=>layout.getLayout(n.id)).filter(Boolean);
  let boxOverlaps=0;
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
    const A=boxes[i],B=boxes[j];
    const ox=Math.min(A.x+A.width/2,B.x+B.width/2)-Math.max(A.x-A.width/2,B.x-B.width/2);
    const oy=Math.min(A.y+A.height/2,B.y+B.height/2)-Math.max(A.y-A.height/2,B.y-B.height/2);
    if(ox>4&&oy>4)boxOverlaps++;
  }
  const total=counts.glyphVsOtherRibbon+counts.glyphVsOtherGlyph+counts.glyphVsImage+counts.glyphVsOwnImage+counts.glyphVsRoot;
  return{nodes:nodes.length,totalChars,maxLines,glyphs:glyphs.length,images:images.length,
    levelGapX:layout.levelGapX,primaryGapX:layout.primaryGapX,verticalGap:layout.verticalGap,
    counts,totalCollisions:total,
    pairs:{ribbon:pairs.ribbon.size,glyph:pairs.glyph.size,image:pairs.image.size},
    boxOverlaps,examples};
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
async function seed(page,map,style){
  const nodes=await page.evaluate(SEED,{tree:MAPS[map],style});
  await settle(page,600);
  const byPrefix={};
  for(const n of nodes)byPrefix[n.text.split(':')[0]]=n.id;
  return byPrefix;
}
async function zoomTo(page,id,zoom=1.15){
  await page.evaluate(({id,zoom})=>{
    const a=window.neuroMapApp,m=a.layout.getLayout(id);if(!m)return;
    a.renderer.camera.zoom=zoom;
    a.renderer.camera.x=innerWidth/2-m.x*zoom;
    a.renderer.camera.y=innerHeight/2-m.y*zoom;
    a.requestRender?.();a.recalculateAndRender?.();
  },{id,zoom});
  await settle(page,400);
}
async function addImages(page,ids){
  await page.evaluate((ids)=>{
    const a=window.neuroMapApp;
    const svg=(w,h,c1,c2,label)=>'data:image/svg+xml;utf8,'+encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="100%" height="100%" rx="14" fill="url(#g)"/><circle cx="${w*.72}" cy="${h*.3}" r="${Math.min(w,h)*.16}" fill="rgba(255,255,255,.85)"/><path d="M0 ${h} L${w*.35} ${h*.45} L${w*.6} ${h*.7} L${w} ${h*.4} L${w} ${h} Z" fill="rgba(15,23,42,.35)"/><text x="14" y="${h-14}" font-family="sans-serif" font-size="17" fill="white">${label}</text></svg>`);
    const put=(head,w,h,c1,c2,label,offset)=>{
      const id=ids[head];if(!id)return;
      const m=a.layout.getLayout(id);
      a.state.addImageItem({src:svg(w,h,c1,c2,label),width:w,height:h,naturalWidth:w,naturalHeight:h,
        aspectLocked:true,mode:'attached',attachedNodeId:id,
        offset:offset||{dx:0,dy:-84},worldPos:{x:m?.x||0,y:(m?.y||0)-100}},false);
    };
    // Default offset dy=-84 on long multi-line labels: the reported covering case.
    put('Paesaggio orizzontale con descrizione lunga',300,170,'#0ea5e9','#22c55e','orizzontale 300x170');
    put('Ritratto verticale con descrizione',130,240,'#f43f5e','#f59e0b','verticale 130x240');
    put('Dettaglio piccolo',90,90,'#8b5cf6','#ec4899','90x90');
    put('Foto grandi sul ramo',220,130,'#14b8a6','#0ea5e9','foto L1');
    put('Schema riassuntivo completo',200,200,'#f59e0b','#ef4444','quadrata 200');
    put('Mappa concettuale larga',340,120,'#6366f1','#06b6d4','larga 340x120');
    put('Bozza piccola',70,130,'#84cc16','#14b8a6','piccola');
    put('Andamento annuale delle vendite',260,150,'#06b6d4','#a855f7','sotto il ramo',{dx:40,dy:150});
    put('Appunti visivi',180,110,'#f97316','#eab308','spostata dx',{dx:190,dy:-84});
    a.state.selectedImageId=null;a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  },ids);
  await settle(page,700);
}

async function residuals(page){
  // Badge / junction close-up, collapsed, hover+selected expansion
  let ids=await seed(page,'rich');
  await zoomTo(page,ids['Strategia generale'],2.2);
  await attempt(page,'res-badge-zoom220',async()=>{});
  const pt=await page.evaluate((id)=>{const a=window.neuroMapApp,m=a.layout.getLayout(id);const q=a.renderer.worldToScreen(m.x,m.y);return{x:q.x,y:q.y};},ids['Strategia generale']);
  await page.mouse.move(pt.x,pt.y);await settle(page,400);
  await attempt(page,'res-badge-hover',async()=>{});
  await page.mouse.click(pt.x,pt.y);await settle(page,400);
  await attempt(page,'res-badge-selected',async()=>{});
  report.checks.badgeHit=await page.evaluate((id)=>{const a=window.neuroMapApp,b=a.renderer._nmBadgeGeom.get(id);const q=a.renderer.worldToScreen(b.cx,b.cy);const h=a.findHit?.(q.x,q.y);return{type:h?.type||null,id:h?.item?.id||h?.item?.logicalId||null,expected:id};},ids['Strategia generale']);
  report.checks.badgeClick=await page.evaluate((id)=>{
    const a=window.neuroMapApp;const box=a.renderer._nmBadgeGeom?.get(id);
    return{box,hitSlopPx:12};
  },ids['Strategia generale']);
  // click badge itself -> collapse, click again -> expand
  await page.evaluate(()=>{const a=window.neuroMapApp;a.renderer.camera.x-=260;a.renderer.camera.y+=160;a.recalculateAndRender?.();});
  await settle(page,400);
  const bp=await page.evaluate((id)=>{const a=window.neuroMapApp,b=a.renderer._nmBadgeGeom.get(id);return a.renderer.worldToScreen(b.cx,b.cy);},ids['Strategia generale']);
  await page.mouse.click(bp.x,bp.y);await settle(page,500);
  report.checks.badgeCollapse=await page.evaluate((id)=>window.neuroMapApp.state.findNode(id).collapsed,ids['Strategia generale']);
  await attempt(page,'res-badge-collapsed',async()=>{});
  const bp2=await page.evaluate((id)=>{const a=window.neuroMapApp,b=a.renderer._nmBadgeGeom.get(id);return a.renderer.worldToScreen(b.cx,b.cy);},ids['Strategia generale']);
  await page.mouse.click(bp2.x,bp2.y);await settle(page,500);
  report.checks.badgeExpand=await page.evaluate((id)=>window.neuroMapApp.state.findNode(id).collapsed,ids['Strategia generale']);
  // Styled mixed formatting + highlight + underline/strike, multilinea
  ids=await seed(page,'rich');
  await page.evaluate((ids)=>{
    const a=window.neuroMapApp;
    const n=a.state.findNode(ids['Visione condivisa']);
    n.textStyles=[{start:0,end:18,bold:true,color:'#e11d48'},{start:19,end:60,highlight:'#fde68a'},{start:61,end:95,italic:true,underline:true,color:'#2563eb'},{start:96,end:130,strike:true}];
    const n2=a.state.findNode(ids['Mercato e concorrenti']);
    n2.fontHighlight='#a7f3d0';n2.fontUnderline=true;
    const n3=a.state.findNode(ids['Curve dolci stile Buzan']);
    n3.markers=['star','check','flag'];
    a.markChanged();a.recalculateAndRender();
  },ids);
  await zoomTo(page,ids['Visione condivisa'],1.6);
  await attempt(page,'res-styled-zoom',async()=>{});
  report.checks['res-styled']=await page.evaluate(MEASURE);
  await zoomTo(page,ids['Curve dolci stile Buzan'],1.6);
  await attempt(page,'res-markers-zoom',async()=>{});
  // Tall subtree: many children one side
  await page.evaluate(()=>{
    const a=window.neuroMapApp;
    const kids=Array.from({length:14},(_,i)=>({text:'Figlio numero '+(i+1)+' del sottoalbero altissimo',children:[{text:'Nipote '+(i+1),children:[]}]}));
    a.importHierarchy({text:'Sottoalbero altissimo',children:[{text:'Ramo altissimo con tanti figli',sidePinned:'right',children:kids},{text:'Ramo corto',sidePinned:'left',children:[{text:'Breve',children:[]}]}]},{newTab:true});
    a.state.branchStyle='buzan-curve';a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  });
  await settle(page,600);
  report.checks['res-tall']=await page.evaluate(MEASURE);
  await attempt(page,'res-tall-full',async()=>{});
  // iMindMap replica-ish
  await page.evaluate(()=>{
    const a=window.neuroMapApp;
    a.importHierarchy({text:'Progetto',children:[
      {text:'Idee principali',sidePinned:'right',children:[{text:'Ricerca di mercato',children:[{text:'Interviste',children:[]},{text:'Dati vendita',children:[]}]},{text:'Prototipo rapido',children:[{text:'Schizzi',children:[]}]}]},
      {text:'Piano operativo',sidePinned:'right',children:[{text:'Tempi e costi',children:[]},{text:'Team e ruoli',children:[]}]},
      {text:'Rischi',sidePinned:'left',children:[{text:'Budget limitato',children:[]}]},
      {text:'Obiettivi',sidePinned:'left',children:[{text:'Lancio in primavera',children:[{text:'Comunicazione',children:[]}]}]}]},{newTab:true});
    a.state.branchStyle='buzan-curve';a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
  });
  await settle(page,600);
  await attempt(page,'res-imindmap-replica',async()=>{});
  await page.evaluate(()=>{const a=window.neuroMapApp;a.renderer.camera.zoom=2.2;a.requestRender?.();a.recalculateAndRender?.();});
  await attempt(page,'res-imindmap-zoom220',async()=>{});
}

async function desktop(browser){
  const{ctx,page}=await newPage(browser,{width:1440,height:900});
  await boot(page,DESKTOP);
  for(const map of['rich','single','allLong','word']){
    const ids=await seed(page,map);
    report.checks['desktop-'+map]=await page.evaluate(MEASURE);
    await attempt(page,'desktop-'+map+'-full',async()=>{});
    const focus=map==='rich'?ids['Visione condivisa']:map==='single'?ids['Il ramo enorme']
      :map==='allLong'?ids['Terzo ramo lungo']:Object.values(ids)[1];
    await attempt(page,'desktop-'+map+'-zoom',async()=>zoomTo(page,focus,map==='single'?0.85:1.15));
  }
  // selection / highlight click on a long branch
  let ids=await seed(page,'rich');
  await zoomTo(page,ids['Visione condivisa'],1.1);
  await attempt(page,'desktop-select-before',async()=>{});
  report.checks.selection=await page.evaluate((id)=>{
    const a=window.neuroMapApp,m=a.layout.getLayout(id);
    const pt=a.renderer.worldToScreen(m.x,m.y);
    return{x:pt.x,y:pt.y,id};
  },ids['Visione condivisa']).then(async(pt)=>{
    await page.mouse.click(pt.x,pt.y);
    await settle(page,500);
    return page.evaluate((id)=>({selected:window.neuroMapApp.state.selectedNodeId,
      expected:id,match:window.neuroMapApp.state.selectedNodeId===id}),pt.id);
  });
  await attempt(page,'desktop-select-click',async()=>{});
  // images
  ids=await seed(page,'images');
  await addImages(page,ids);
  report.checks['desktop-images']=await page.evaluate(MEASURE);
  await attempt(page,'desktop-images-full',async()=>{});
  await attempt(page,'desktop-images-zoom',async()=>zoomTo(page,ids['Paesaggio orizzontale con descrizione lunga'],1.0));
  await attempt(page,'desktop-images-zoom-left',async()=>zoomTo(page,ids['Schema riassuntivo completo'],1.0));
  // drag: mouse drag long+image branch toward another, photo mid-drag, then API reparent + undo
  await page.evaluate(()=>{window.neuroMapApp.fitToScreen?.();});
  await settle(page,500);
  await attempt(page,'desktop-drag-before',async()=>{});
  const dragPts=await page.evaluate((ids)=>{
    const a=window.neuroMapApp;
    const from=a.layout.getLayout(ids['Foto grandi sul ramo']);
    const to=a.layout.getLayout(ids['Grafici e schemi']);
    const f=a.renderer.worldToScreen(from.x,from.y),t=a.renderer.worldToScreen(to.x,to.y);
    return{fx:f.x,fy:f.y,tx:t.x,ty:t.y};
  },ids);
  try{
    await page.mouse.move(dragPts.fx,dragPts.fy);
    await page.mouse.down();
    await page.mouse.move((dragPts.fx+dragPts.tx)/2,(dragPts.fy+dragPts.ty)/2,{steps:12});
    await settle(page,350);
    await shot(page,'desktop-drag-preview');
    await page.mouse.move(dragPts.tx,dragPts.ty,{steps:12});
    await settle(page,350);
    await shot(page,'desktop-drag-hover');
    await page.mouse.up();
    await settle(page,600);
  }catch(e){report.failures.push({name:'mouse-drag',error:String(e.message||e).slice(0,300)});}
  report.checks.mouseDrag=await page.evaluate((ids)=>{
    const a=window.neuroMapApp,n=a.state.findNode(ids['Foto grandi sul ramo']);
    const p=a.state.findNode(n.parentId);
    return{parent:p?p.text.slice(0,40):null};
  },ids);
  await attempt(page,'desktop-drag-after-mouse',async()=>{});
  report.checks['desktop-after-mouse-drag']=await page.evaluate(MEASURE);
  // deterministic reparent of the long image branch under the left branch, then undo
  ids=await seed(page,'images');
  await addImages(page,ids);
  report.checks.reparent=await page.evaluate((ids)=>{
    const a=window.neuroMapApp;
    const before=a.state.findNode(ids['Foto grandi sul ramo']).parentId;
    const res=a.v5ReparentNode(ids['Foto grandi sul ramo'],ids['Appunti visivi'],false,true);
    a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
    const mid=a.state.findNode(ids['Foto grandi sul ramo']).parentId;
    return{res,before,mid,expected:ids['Appunti visivi']};
  },ids);
  await settle(page,500);
  report.checks['desktop-after-reparent']=await page.evaluate(MEASURE);
  await attempt(page,'desktop-drag-reparented',async()=>{});
  report.checks.undo=await page.evaluate((ids)=>{
    const a=window.neuroMapApp;
    a.state.undo();a.markChanged();a.recalculateAndRender();a.fitToScreen?.();
    const n=a.state.findNode(ids['Foto grandi sul ramo']);
    const p=a.state.findNode(n.parentId);
    return{parent:p?p.text.slice(0,40):null};
  },ids);
  await settle(page,500);
  await attempt(page,'desktop-drag-undo',async()=>{});
  // classic (xmind8) byte-compare anchor
  await seed(page,'rich','xmind8');
  await attempt(page,'desktop-classic-full',async()=>{});
  await residuals(page);
  await ctx.close();
  const dark=await newPage(browser,{width:1440,height:900,dark:true});
  await boot(dark.page,DESKTOP);
  await seed(dark.page,'rich');
  report.checks['desktop-dark-rich']=await dark.page.evaluate(MEASURE);
  await attempt(dark.page,'desktop-dark-rich-full',async()=>{});
  const dids=await seed(dark.page,'images');
  await addImages(dark.page,dids);
  await attempt(dark.page,'desktop-dark-images-full',async()=>{});
  await dark.ctx.close();
  const en=await newPage(browser,{width:1440,height:900,lang:'en'});
  await boot(en.page,DESKTOP);
  await seed(en.page,'rich');
  await attempt(en.page,'desktop-en-rich-full',async()=>{});
  await en.ctx.close();
}
async function android(browser){
  const{ctx,page}=await newPage(browser,{width:390,height:844,mobile:true});
  await boot(page,ANDROID);
  for(const map of['rich','single','allLong']){
    const ids=await seed(page,map);
    report.checks['android-'+map]=await page.evaluate(MEASURE);
    await attempt(page,'android-'+map+'-full',async()=>{});
    const focus=map==='rich'?ids['Visione condivisa']:map==='single'?ids['Il ramo enorme']:ids['Terzo ramo lungo'];
    await attempt(page,'android-'+map+'-zoom',async()=>zoomTo(page,focus,0.9));
  }
  const ids=await seed(page,'images');
  await addImages(page,ids);
  report.checks['android-images']=await page.evaluate(MEASURE);
  await attempt(page,'android-images-full',async()=>{});
  await attempt(page,'android-images-zoom',async()=>zoomTo(page,ids['Paesaggio orizzontale con descrizione lunga'],0.9));
  await ctx.close();
}
(async()=>{
  const spawned=await ensureServers();
  const browser=await chromium.launch();
  try{await desktop(browser);await android(browser);}
  finally{await browser.close();spawned.forEach(p=>p.kill());}
  report.finishedAt=new Date().toISOString();
  fs.writeFileSync(path.join(root,'docs/qa/muse-buzan7-audit',phase+'-audit.json'),JSON.stringify(report,null,2));
  console.log(phase,report.shots.length,'shots',report.failures.length,'failures',report.errors.length,'errors');
  for(const[k,v]of Object.entries(report.checks))
    if(v&&v.counts)console.log(' ',k,'collisions',v.totalCollisions,JSON.stringify(v.counts),'pairs',JSON.stringify(v.pairs),'box',v.boxOverlaps,'maxLines',v.maxLines,'gaps',v.levelGapX,v.primaryGapX,v.verticalGap);
  console.log(' selection',JSON.stringify(report.checks.selection),'mouseDrag',JSON.stringify(report.checks.mouseDrag),
    'reparent',JSON.stringify(report.checks.reparent),'undo',JSON.stringify(report.checks.undo));
})();
