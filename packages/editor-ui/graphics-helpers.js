 function walkVisible(node,visit){
  const pending=[node],seen=new WeakSet();
  while(pending.length){const current=pending.pop();if(!current||seen.has(current))continue;seen.add(current);visit(current);
   if(!current.collapsed)for(let i=(current.children?.length||0)-1;i>=0;i--)pending.push(current.children[i]);
  }
 }
 // One geometry plan drives the preview and the saved file.
 function exportPlan(box,options={}){
  const padding=60,mapX=box.minX-padding,mapY=box.minY-padding;
  const mapW=Math.max(600,box.width+padding*2),mapH=Math.max(400,box.height+padding*2);
  if(options.format==='png'){
   const requested=[1,2,3].includes(Number(options.scale))?Number(options.scale):2;
   const scale=Math.min(requested,10000/mapW,10000/mapH,Math.sqrt(32000000/(mapW*mapH)));
   return {mapX,mapY,mapW,mapH,scale,width:Math.max(1,Math.floor(mapW*scale)),height:Math.max(1,Math.floor(mapH*scale))};
  }
  let pageW=options.paper==='a4'?841.89:1190.55,pageH=options.paper==='a4'?595.28:841.89;
  if(options.orientation==='portrait')[pageW,pageH]=[pageH,pageW];
  const margin=28,innerW=pageW-margin*2,innerH=pageH-margin*2;
  let worldPerPt=options.pagination==='tiles'?1:Math.max(mapW/innerW,mapH/innerH);
  let cols=Math.max(1,Math.ceil(mapW/(innerW*worldPerPt)-1e-9)),rows=Math.max(1,Math.ceil(mapH/(innerH*worldPerPt)-1e-9));
  while(cols*rows>48){worldPerPt*=1.22;cols=Math.ceil(mapW/(innerW*worldPerPt));rows=Math.ceil(mapH/(innerH*worldPerPt));}
  const fit=options.pagination!=='tiles';
  return {mapX,mapY,mapW,mapH,pageW,pageH,margin,innerW,innerH,worldPerPt,cols,rows,
   startX:mapX-(fit?Math.max(0,(innerW*worldPerPt-mapW)/2):0),startY:mapY-(fit?Math.max(0,(innerH*worldPerPt-mapH)/2):0)};
 }
 function viewport(){
  const r={left:18,top:18,right:innerWidth-18,bottom:innerHeight-22};
  const chrome=document.querySelector('.top-chrome')?.getBoundingClientRect();
  if(chrome&&chrome.bottom>0&&chrome.bottom<innerHeight-50)r.top=Math.max(r.top,Math.ceil(chrome.bottom)+12);
  const rail=document.getElementById('nm-workspace-rail')?.getBoundingClientRect();
  if(rail&&rail.width>0&&rail.height>0&&rail.bottom<innerHeight-50)r.top=Math.max(r.top,Math.ceil(rail.bottom)+12);
  const dock=document.getElementById('mobile-dock')?.getBoundingClientRect();
  if(dock&&dock.height>0&&dock.top>r.top+30)r.bottom=Math.min(r.bottom,dock.top-12);
  const tools=document.getElementById('nm614-right-dock')?.getBoundingClientRect();
  if(tools&&tools.width>0&&tools.left>180)r.right=Math.min(r.right,tools.left-12);
  const sidebar=document.getElementById('inspector-sidebar');
  if(sidebar&&!sidebar.classList.contains('collapsed')){
   const box=sidebar.getBoundingClientRect();
   // A full-width mobile inspector is an overlay; it has no canvas beside it.
   if(box.width>100&&box.left>=180)r.right=Math.min(r.right,box.left-17);
  }
  const drawing=document.getElementById('nm-drawing-toolbar');
  if(drawing&&!drawing.hidden){const box=drawing.getBoundingClientRect();if(box.width>0){if(innerWidth>650&&box.left>180)r.right=Math.min(r.right,box.left-12);else if(box.top>r.top+60)r.bottom=Math.min(r.bottom,box.top-12);}}
  const ai=document.getElementById('nm-ai-studio');
  if(ai&&!ai.classList.contains('hidden')&&!ai.classList.contains('minimized')){const box=ai.getBoundingClientRect();if(box.width>100&&box.left>=180)r.right=Math.min(r.right,box.left-16);}
  for(const panel of document.querySelectorAll('#nm-knowledge-panel,#nm-learn-panel,.hud-bottom-left')){
   if(panel.hidden||panel.classList.contains('hidden'))continue;const box=panel.getBoundingClientRect();
   if(box.width>100&&box.left>=180)r.right=Math.min(r.right,box.left-16);
  }
  const markerShelf=document.getElementById('nm62-assets');
  if(markerShelf&&!markerShelf.classList.contains('hidden')){const box=markerShelf.getBoundingClientRect();if(box.width>100&&box.left>=180)r.right=Math.min(r.right,box.left-16);}
  const library=document.getElementById('nm-creative-library-hub');
  const libraryPanel=library?.querySelector?.('.nm-creative-dialog');
  if(libraryPanel&&libraryPanel.getAttribute('aria-modal')==='false'){
   const box=libraryPanel.getBoundingClientRect();
   if(box.width>100&&box.left>=180)r.right=Math.min(r.right,box.left-16);
  }
  // The minimap is a corner HUD. Fit frames the map in the free canvas so a
  // node is not parked underneath it. A hidden radar keeps the full frame.
  // On a narrow window the radar is wide, so the reserve moves to the bottom
  // and the map keeps its width.
  const radar=document.getElementById('nm616-minimap-shell');
  if(radar&&!radar.hidden&&!radar.classList?.contains('hidden')){
   const box=radar.getBoundingClientRect?.();
   if(box&&box.width>40&&box.height>40){
    const gap=12,width=r.right-r.left,height=r.bottom-r.top;
    const right=Math.floor(box.left)-gap,bottom=Math.floor(box.top)-gap;
    if(box.left>r.left+width*0.55&&right-r.left>width*0.62)r.right=Math.min(r.right,right);
    else if(box.top>r.top+height*0.45&&bottom-r.top>height*0.62)r.bottom=Math.min(r.bottom,bottom);
   }
  }
  return r;
 }
 function fit(app,box,maxZoom=2.3){
  if(!box||![box.minX,box.maxX,box.minY,box.maxY].every(Number.isFinite))return false;
  const r=viewport(),w=Math.max(1,r.right-r.left),h=Math.max(1,r.bottom-r.top),pad=Math.min(20,w*.05,h*.05);
  const zoom=Math.max(.000001,Math.min(maxZoom,(w-pad*2)/Math.max(1,box.width),(h-pad*2)/Math.max(1,box.height)));
  app._teleportNonce=(app._teleportNonce||0)+1;app.stopTeleport?.();
  Object.assign(app.renderer.camera,{zoom,x:(r.left+r.right)/2-(box.minX+box.maxX)/2*zoom,y:(r.top+r.bottom)/2-(box.minY+box.maxY)/2*zoom});
  app.updateStatus();app.requestRender();app.positionEditor();return true;
 }
 function subtreeBounds(app,id){
  const node=app.state.findNode(id);if(!node)return null;
  const ids=new Set();walkVisible(node,n=>ids.add(n.id));
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const include=(x,y,w,h,pad)=>{minX=Math.min(minX,x-w/2-pad);maxX=Math.max(maxX,x+w/2+pad);minY=Math.min(minY,y-h/2-pad);maxY=Math.max(maxY,y+h/2+pad);};
  if(app.layout.presentationRoot){for(const [id,view]of app.layout.viewNodes)if(ids.has(view.logicalId||id)){const m=app.layout.nodeLayoutMap.get(id);if(m)include(m.x,m.y,m.width,m.height,12);}}
  else for(const id of ids){const m=app.layout.getLayout(id);if(m)include(m.x,m.y,m.width,m.height,12);}
  for(const image of app.state.images||[])if(image.mode==='attached'&&ids.has(image.attachedNodeId)){
   const r=app.renderer.resolveImageWorldRect(image);if(r)include(r.cx,r.cy,r.w,r.h,10);
  }
  if(minX===Infinity)return null;return {minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY};
 }
 function bounds(app,id=null){
  const base=id?subtreeBounds(app,id):app.layout.computeBoundingBox(app.state.images);if(!base)return null;
  const box={...base},ctx=app.layout.measureCtx,ids=new Set(),rootNode=id?app.state.findNode(id):app.state.root;
  walkVisible(rootNode,n=>ids.add(n.id));
  const include=(x,y,w=0,h=0,pad=12)=>{box.minX=Math.min(box.minX,x-w/2-pad);box.maxX=Math.max(box.maxX,x+w/2+pad);box.minY=Math.min(box.minY,y-h/2-pad);box.maxY=Math.max(box.maxY,y+h/2+pad);};
  walkVisible(rootNode,n=>{const m=app.layout.getLayout(n.id);if(m&&n.markers?.length)include(m.x+m.width/2+11+(Math.min(3,n.markers.length)-1)*19,m.y-m.height/2+4,18,18,2);if(n.boundary?.enabled){const b=app.layout.getSubtreeBoundingBox(n,false);if(b){include((b.minX+b.maxX)/2,(b.minY+b.maxY)/2,b.width+32,b.height+28,18);
   const title=String(n.boundary.title||'').trim().slice(0,110);if(title){ctx.save();ctx.font='600 13px Inter,system-ui,sans-serif';const w=Math.min(Math.max(85,ctx.measureText(title).width+24),Math.max(110,b.width+32));ctx.restore();include(b.minX-2+w/2,b.minY-29,w,24);}
  }}});
  for(const rel of [...(app.state.relationships||[]),...(app.layout.presentationRelations||[])]){if(!ids.has(app.layout.viewNodes?.get(rel.fromId)?.logicalId||rel.fromId)||!ids.has(app.layout.viewNodes?.get(rel.toId)?.logicalId||rel.toId))continue;const a=app.layout.getLayout(rel.fromId),b=app.layout.getLayout(rel.toId);if(!a||!b)continue;
   const c=app.renderer.computeRelationshipCurve(a,b,rel);include(c.x1,c.y1);include(c.x2,c.y2);include(c.cp1x,c.cp1y);include(c.cp2x,c.cp2y);
   ctx.save();ctx.font='600 11.5px Inter, -apple-system, sans-serif';const w=Math.max(54,ctx.measureText(rel.label||'Relazione').width+18);ctx.restore();include(c.labelX,c.labelY,w,22);
  }
  box.width=box.maxX-box.minX;box.height=box.maxY-box.minY;return box;
 }
 const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
 function svgLayers(renderer){
  const {state,layout}=renderer,boundaries=[],summaries=[],relationships=[],markers=[];
  walkVisible(layout.presentationRoot||state.root,node=>{
   const markerLayout=layout.getLayout(node.id),m=markerLayout,g=m?.bracketGeom;
    if(node.isSummary&&g){const {dir,baseX,tipX,minY,maxY,midY}=g,mid=(baseX+tipX)/2,r=Math.min(14,Math.max(4,(maxY-minY)/4));
     summaries.push(`<path d="M ${baseX} ${minY} Q ${mid} ${minY} ${mid} ${minY+r} L ${mid} ${midY-r} Q ${mid} ${midY} ${tipX} ${midY} Q ${mid} ${midY} ${mid} ${midY+r} L ${mid} ${maxY-r} Q ${mid} ${maxY} ${baseX} ${maxY} M ${tipX} ${midY} L ${m.x-dir*m.width/2} ${midY}" fill="none" stroke="${esc(node.color||'#10b981')}" stroke-width="${2.4*(state.strokeScale||1)}" stroke-linecap="round"/>`);
    }
   if(markerLayout)for(const [i,id] of (node.markers||[]).slice(0,3).entries()){
    const x=markerLayout.x+markerLayout.width/2+11+i*19,y=markerLayout.y-markerLayout.height/2+4;
    const symbol=root.NeuroMapMarkers?.symbols[id]||'•',color=/priority|warning/.test(id)?'#fbbf24':id==='done'||id==='check'?'#34d399':'#93c5fd';
    markers.push(`<circle cx="${x}" cy="${y}" r="9" fill="#090f1e"/><text x="${x}" y="${y+.5}" dominant-baseline="middle" text-anchor="middle" font-family="NeuroMapSymbols,Segoe UI Symbol,Apple Symbols,sans-serif" font-size="15" font-weight="700" fill="${color}">${esc(symbol)}</text>`);
   }
   if(node.boundary?.enabled){const b=layout.getSubtreeBoundingBox(node,false);if(b){
    const x=b.minX-16,y=b.minY-14,w=b.width+32,h=b.height+28,color=esc(node.boundary.color||node.color||'#a855f7');
    boundaries.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${color}" fill-opacity=".09" stroke="${color}" stroke-opacity=".78" stroke-width="1.8" stroke-dasharray="7 5"/>`);
    const title=String(node.boundary.title||'').trim().slice(0,110);
    if(title){const ctx=layout.measureCtx;ctx.save();ctx.font='600 13px Inter,system-ui,sans-serif';const measured=ctx.measureText(title).width,tw=Math.min(Math.max(85,measured+24),Math.max(110,w));ctx.restore();
     boundaries.push(`<rect x="${x+14}" y="${y-27}" width="${tw}" height="24" rx="8" fill="#111a31" stroke="${color}"/><text x="${x+26}" y="${y-11}" fill="#eef2ff" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="600" ${measured>tw-22?`textLength="${tw-22}" lengthAdjust="spacingAndGlyphs"`:""}>${esc(title)}</text>`);
    }
   }}

  });
  const geo=root.NeuroMapCanvasGeometry;
  for(const rel of [...(state.relationships||[]),...(layout.presentationRelations||[])]){const a=layout.getLayout(rel.fromId),b=layout.getLayout(rel.toId);if(!a||!b)continue;
   const c=renderer.computeRelationshipCurve(a,b,rel),color=esc(rel.color||'#f43f5e');
   const dash=geo?.relationshipDash?geo.relationshipDash(rel.lineStyle):(rel.lineStyle==='solid'?[]:rel.lineStyle==='dotted'?[2,4]:rel.lineStyle==='long-dash'?[12,6]:[6,4]);
   const arrowStyle=geo?.relationshipArrowStyle?geo.relationshipArrowStyle(rel.arrowStyle):(rel.arrowStyle==='none'||rel.arrowStyle==='both'?rel.arrowStyle:'end');
   const dashAttr=dash.length?` stroke-dasharray="${dash.join(' ')}"`:'';
   const capAttr=rel.lineStyle==='dotted'?' stroke-linecap="round"':'';
   const arrowPoly=(tipX,tipY,angle)=>`<polygon points="${tipX},${tipY} ${tipX-11*Math.cos(angle-Math.PI/6)},${tipY-11*Math.sin(angle-Math.PI/6)} ${tipX-11*Math.cos(angle+Math.PI/6)},${tipY-11*Math.sin(angle+Math.PI/6)}" fill="${color}"/>`;
   let arrows='';
   if(arrowStyle==='end'||arrowStyle==='both'){
    const endAngle=(c.tangentEnd&&Number.isFinite(c.tangentEnd.x)&&Number.isFinite(c.tangentEnd.y))
     ?Math.atan2(c.tangentEnd.y,c.tangentEnd.x)
     :(Math.hypot(c.x2-c.cp2x,c.y2-c.cp2y)>1e-4?Math.atan2(c.y2-c.cp2y,c.x2-c.cp2x):Math.atan2(c.y2-c.y1,c.x2-c.x1));
    arrows+=arrowPoly(c.x2,c.y2,endAngle);
   }
   if(arrowStyle==='both'){
    const startAngle=(c.tangentStart&&Number.isFinite(c.tangentStart.x)&&Number.isFinite(c.tangentStart.y))
     ?Math.atan2(-c.tangentStart.y,-c.tangentStart.x)
     :(Math.hypot(c.x1-c.cp1x,c.y1-c.cp1y)>1e-4?Math.atan2(c.y1-c.cp1y,c.x1-c.cp1x):Math.atan2(c.y1-c.y2,c.x1-c.x2));
    arrows+=arrowPoly(c.x1,c.y1,startAngle);
   }
   const label=rel.label||'Relazione',ctx=layout.measureCtx;ctx.save();ctx.font='600 11.5px Inter, -apple-system, sans-serif';const w=Math.max(54,ctx.measureText(label).width+18);ctx.restore();
   relationships.push(`<path d="M ${c.x1} ${c.y1} C ${c.cp1x} ${c.cp1y} ${c.cp2x} ${c.cp2y} ${c.x2} ${c.y2}" fill="none" stroke="${color}" stroke-width="2"${dashAttr}${capAttr}/>${arrows}<rect x="${c.labelX-w/2}" y="${c.labelY-11}" width="${w}" height="22" rx="11" fill="#0f172a" stroke="${color}"/><text x="${c.labelX}" y="${c.labelY+4}" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="600" font-family="Inter, -apple-system, sans-serif">${esc(label)}</text>`);
  }
  return {boundaries:boundaries.join('\n'),summaries:summaries.join('\n'),relationships:relationships.join('\n'),markers:(markers.length?'<defs><style>'+root.NeuroMapMarkers.fontCSS+'</style></defs>':'')+markers.join('\n')};
 }
 function light(){return document.body.classList.contains('nm615-light')||document.body.classList.contains('nm-android-light');}
 function background(){return getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim()||'#0b0f19';}
 // Offset the centre curve along its normals: vertical offsets produce fins on
 // steep bends. Canvas and SVG use this same outline, with a constant underline.
 const ribbonCache=new WeakMap();
 function ribbonPath(g,node){
  const signature=[g.startX,g.startY,g.cp1x,g.cp1y,g.cp2x,g.cp2y,g.endX,g.endY,g.startWidth,g.endWidth].join('|');
  const cached=node&&ribbonCache.get(node);if(cached?.signature===signature)return cached.path;
  // A nonzero union of round sections keeps tight curves round instead of
  // pinching normal-offset outlines into fins. Filled once, so overlaps have no seams.
  const points=[],pieces=[],f=n=>Number(n).toFixed(3);
  const point=(x,y,t)=>({x,y,r:(g.startWidth*(1-t)+g.endWidth*t)/2});
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const subdivide=(a,b,c,d,t0,t1,depth)=>{
   const dx=d.x-a.x,dy=d.y-a.y,len=Math.hypot(dx,dy)||1;
   const error=Math.max(Math.abs(dx*(b.y-a.y)-dy*(b.x-a.x)),Math.abs(dx*(c.y-a.y)-dy*(c.x-a.x)))/len;
   if(error<=.08||depth>=10){points.push(point(d.x,d.y,t1));return;}
   const ab=mid(a,b),bc=mid(b,c),cd=mid(c,d),abc=mid(ab,bc),bcd=mid(bc,cd),m=mid(abc,bcd),t=(t0+t1)/2;
   subdivide(a,ab,abc,m,t0,t,depth+1);subdivide(m,bcd,cd,d,t,t1,depth+1);
  };
  const a={x:g.startX,y:g.startY},b={x:g.cp1x,y:g.cp1y},c={x:g.cp2x,y:g.cp2y},d={x:g.endX,y:g.endY};
  points.push(point(a.x,a.y,0));subdivide(a,b,c,d,0,1,0);
  for(let i=0;i<points.length;i++){
   const p=points[i],r=f(p.r),x=f(p.x),y=f(p.y);
   pieces.push(`M ${f(p.x+p.r)} ${y} A ${r} ${r} 0 1 1 ${f(p.x-p.r)} ${y} A ${r} ${r} 0 1 1 ${f(p.x+p.r)} ${y} Z`);
   if(!i)continue;
   const a=points[i-1],dx=p.x-a.x,dy=p.y-a.y,len=Math.hypot(dx,dy);if(len<1e-6)continue;
   const nx=-dy/len,ny=dx/len;
   pieces.push(`M ${f(a.x+nx*a.r)} ${f(a.y+ny*a.r)} L ${f(a.x-nx*a.r)} ${f(a.y-ny*a.r)} L ${f(p.x-nx*p.r)} ${f(p.y-ny*p.r)} L ${f(p.x+nx*p.r)} ${f(p.y+ny*p.r)} Z`);
  }
  const path=pieces.join(' ');
  if(node)ribbonCache.set(node,{signature,path});
  return path;
 }
 function ribbonShape(g,node){
  const path=ribbonPath(g,node),entry=ribbonCache.get(node);
  return entry.shape||(entry.shape=new Path2D(path));
 }

 // Tony Buzan / iMindMap junction + label model: every segment ends
 // EXACTLY at the node's junction J and every child segment starts at that
 // same J. The label baseline rests a constant 2.2px above the upper edge
 // of the ribbon (sampled per point, so glyphs follow its curve like
 // iMindMap without sinking into it), never a centred floating box.
 // Thickness is a function of depth only, so a parent's end width equals
 // its children's start width. Pure geometry: canvas, SVG export and drag
 // preview agree.
 const BUZAN_WIDTHS=[[16.5,4.6],[4.6,2.8],[2.8,1.9],[1.9,1.45],[1.45,1.1]];
 function buzanImageOffset(image,metrics){
  // Buzan only: an attached picture must never cover its own label block.
  // The saved offset is untouched; the effective placement keeps the whole
  // picture above the label (or below it, if the user put it there), and
  // layout reserves that real footprint so neighbours move aside.
  const dx=Number(image?.offset?.dx)||0;
  const rawDy=Number(image?.offset?.dy);
  const dy=Number.isFinite(rawDy)?rawDy:-84;
  const h=Number(image?.height)>0?Number(image.height):100;
  const clear=(Number(metrics?.height)||38)/2+h/2+14;
  return {dx,dy:dy>0?Math.max(dy,clear):Math.min(dy,-clear)};
 }
 function buzanCurve(g){
  const dir=g.dir===1?1:-1;
  const depth=Math.max(1,g.cLayout?.depth||1);
  const scale=Math.max(.5,Math.min(2,Number(g.strokeScale)||1));
  const [w0,w1]=BUZAN_WIDTHS[Math.min(depth,BUZAN_WIDTHS.length)-1];
  const startWidth=w0*scale,endWidth=w1*scale;
  const start={x:g.startX,y:g.startY};
  const junction={x:g.underlineEndX,y:g.underlineEndY};
  const span=Math.max(30,Math.abs(junction.x-start.x));
  const dy=junction.y-start.y;
  const textWidth=Math.max(10,Number(g.cLayout?.textWidth)||
   Math.max(10,(Number(g.cLayout?.width)||120)-32));
  const fontSize=Number(g.cLayout?.fontSize)||15;
  const endInset=depth<=1?9:7;
  // Long-text geometry (the root fix for letters crossing other branches):
  // the branch completes its vertical travel in the gap BEFORE the label
  // column, then runs almost flat under the words to the junction. The
  // whole label block therefore stays inside the lane the layout reserved
  // for it, however many lines it has; sibling ribbons, which travel in
  // their own gap and flatten in their own lane, cannot cross it.
  // A gentle residual rise (<=10px over the whole label) keeps the soft
  // Buzan slope without leaving the reserved lane.
  const labelRun=Math.max(24,Math.min(span-16,endInset+textWidth+6));
  const run=Math.max(24,span-labelRun);
  const rise=Math.min(8,Math.abs(dy)*.045,textWidth*.06);
  const yFlat=junction.y-Math.sign(dy)*rise;
  const travel=yFlat-start.y;
  // Concave ease: leaves the parent heading for the child (radiating fan),
  // flattening continuously into the label run. If a picture attached to
  // the parent overhangs the junction, the branch first runs flat under
  // the picture and only then rises/descends, so it never crosses it.
  const overhang=Math.max(0,Number(g.imageOverhang)||0);
  const u0=Math.max(0,Math.min(.72,overhang/run));
  // Quintic Hermite ease: C2-smooth into the flat label run (no hockey-
  // stick corner), with a fuller initial tangent on primaries. When a
  // parent picture overhangs, the initial tangent is zero: the branch
  // runs flat under the picture, then bends away.
  const m0=u0>0?0:Math.max(.26,Math.min(depth<=1?1.08:.94,
   1.12*run/Math.max(48,Math.abs(travel))));
  const quintic=v=>m0*v+(10-6*m0)*v*v*v+(8*m0-15)*v*v*v*v+(6-3*m0)*v*v*v*v*v;
  const quinticSlope=v=>m0+3*(10-6*m0)*v*v+4*(8*m0-15)*v*v*v+5*(6-3*m0)*v*v*v*v;
  const ease=u=>{
   if(u<=0)return 0;if(u>=1)return 1;
   return quintic(Math.max(0,Math.min(1,(u-u0)/(1-u0))));
  };
  const easeSlope=u=>{
   if(u<=u0)return m0/(1-u0);
   if(u>=1)return 0;
   return quinticSlope(Math.max(0,Math.min(1,(u-u0)/(1-u0))))/(1-u0);
  };
  // q = outward distance from the parent junction, 0..span.
  // Residual rise eases in and out (smoothstep): slope is zero where the
  // travel curve flattens AND at the junction, so there is no corner
  // where the branch meets the label run or the badge.
  const smooth=v=>{v=Math.max(0,Math.min(1,v));return .5*v+.5*v*v*(3-2*v);};
  const smoothSlope=v=>{v=Math.max(0,Math.min(1,v));return .5+3*v*(1-v);};
  const yAt=q=>q<run?start.y+travel*ease(q/run)
   :yFlat+(junction.y-yFlat)*smooth((q-run)/labelRun);
  const slopeAt=q=>q<run?travel*easeSlope(q/run)/run
   :(junction.y-yFlat)*smoothSlope((q-run)/labelRun)/labelRun;
  const steps=160,upper=[],lower=[],center=[],widths=[],tangents=[];
  for(let i=0;i<=steps;i++){
   const q=span*i/steps,x=start.x+dir*q,y=yAt(q);
   const slope=slopeAt(q),len=Math.hypot(1,slope)||1;
   const tx=dir/len,ty=slope/len;
   // Cosine taper: thickness melts with zero slope at both ends, so a
   // parent tip and its children start as one continuous organic stem.
   const w=endWidth+(startWidth-endWidth)*Math.pow(.5+.5*Math.cos(Math.PI*q/span),.8);
   center.push({x,y});widths.push(w);tangents.push({x:tx,y:ty});
   let nx=-ty,ny=tx;
   if(ny>0){nx=-nx;ny=-ny;}
   upper.push({x:x+nx*w/2,y:y+ny*w/2});
   lower.push({x:x-nx*w/2,y:y-ny*w/2});
  }
  const distFromJunction=new Array(steps+1).fill(0);
  for(let i=steps-1;i>=0;i--)
   distFromJunction[i]=distFromJunction[i+1]+
    Math.hypot(center[i+1].x-center[i].x,center[i+1].y-center[i].y);
  // The word rests exactly a little ABOVE the ribbon: baseline is the
  // upper edge lifted by a constant 2.2px, glyphs never sink into the
  // branch and never float away from it.
  const lift=2.2*scale;
  const labelPath=center.map((p,i)=>{
   const t=tangents[i];
   let nx=-t.y,ny=t.x;
   if(ny>0){nx=-nx;ny=-ny;}
   const off=widths[i]/2+lift;
   const reading=dir===1?t:{x:-t.x,y:-t.y};
   return{x:p.x+nx*off,y:p.y+ny*off,
    angle:Math.max(-.72,Math.min(.72,Math.atan2(reading.y,reading.x))),
    dist:distFromJunction[i],width:widths[i]};
  });
  const label={
   path:labelPath,textWidth,fontSize,endInset,
   gapPx:lift,flatRun:labelRun,travelRun:run,
   occupancy:textWidth/Math.max(1,distFromJunction[0]),
   segmentLength:distFromJunction[0],
  };
  label.mid=buzanLabelPoint({label,dir},endInset+textWidth/2);
  // Centre of the WHOLE label block (selection capsule, styled labels):
  // upper lines stack above the bottom line, so shift up by half the stack.
  const lineCount=Math.max(1,(g.cLayout?.lines||[]).length||1);
  const lineHeight=Number(g.cLayout?.lineHeight)||Math.ceil(fontSize*1.24);
  label.center={x:label.mid.x,
   y:label.mid.y-(lineCount-1)*lineHeight/2-fontSize*.34,angle:label.mid.angle};
  const f=n=>Number(n).toFixed(2);
  // Rounded tip: a half-disc cap around the junction, bulging along the
  // end tangent by at most half the (thin) end width.
  const capPts=[],endT=tangents[steps];
  let capN={x:-endT.y,y:endT.x};if(capN.y>0){capN.x=-capN.x;capN.y=-capN.y;}
  for(let i=1;i<8;i++){
   const a=Math.PI*i/8,ca=Math.cos(a),sa=Math.sin(a);
   capPts.push({x:junction.x+(capN.x*ca+endT.x*sa)*endWidth/2,
                y:junction.y+(capN.y*ca+endT.y*sa)*endWidth/2});
  }
  const outline=[...upper,...capPts,...lower.slice().reverse()];
  const path='M '+outline.map(p=>f(p.x)+' '+f(p.y)).join(' L ')+' Z';
  const tangentDeg=tangents.map(t=>Math.atan2(t.y,Math.abs(t.x))*180/Math.PI);
  const cp1={x:start.x+dir*run*.4,y:yAt(run*.4)};
  const cp2={x:junction.x-dir*labelRun*.5,y:yAt(run+labelRun*.5)};
  return {path,upper,lower,center,widths,angle:label.mid.angle,start,
   tip:junction,junction,cp1,cp2,startWidth,endWidth,depth,dir,label,
   startAngle:Math.atan(slopeAt(0)),endAngle:Math.atan(slopeAt(span)),
   chordAngle:Math.atan2(dy,span),
   maxTangentDeg:Math.max(...tangentDeg.map(Math.abs))};
 }
 // Baseline point at an arc distance measured back from the junction.
 function buzanLabelPoint(curve,dist){
  const pts=curve?.label?.path||[];
  if(!pts.length)return{x:0,y:0,angle:0};
  const d=Math.max(0,Number(dist)||0);
  // pts run start->junction, so dist decreases along the array.
  if(d>=pts[0].dist)return{...pts[0]};
  for(let i=1;i<pts.length;i++){
   if(d>=pts[i].dist){
    const a=pts[i-1],b=pts[i],span=Math.max(1e-6,a.dist-b.dist);
    const t=(a.dist-d)/span;
    return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,
     angle:a.angle+(b.angle-a.angle)*t,width:a.width+(b.width-a.width)*t,dist:d};
   }
  }
  return{...pts[pts.length-1]};
 }
 function buzanGlyphDist(label,dir,lineCount,center,lineWidth){
  // Single word: ends at the junction tip (right) / spans the run (left).
  // Multi-line paragraph: lines align at the reading-start edge, ragged
  // at the other, like ordinary text resting on the branch.
  if(lineCount>1)return dir===1
   ?label.endInset+label.textWidth-center
   :label.endInset+center;
  const fromEnd=lineWidth-center;
  return label.endInset+(dir===1?fromEnd:label.textWidth-fromEnd);
 }
 function buzanShape(g,node){
  const signature=[g.startX,g.startY,g.endX,g.endY,g.underlineEndX,g.underlineEndY,g.dir,g.cLayout?.depth,g.cLayout?.textWidth,g.cLayout?.width,g.cLayout?.fontSize,g.strokeScale,g.imageOverhang||0].join('|');
  const cached=node&&ribbonCache.get(node);
  if(cached?.buzanSignature===signature)return cached.buzan;
  const curve=buzanCurve(g);
  const shape=typeof Path2D==='function'?new Path2D(curve.path):null;
  const out={...curve,shape};
  if(node)ribbonCache.set(node,{...(cached||{}),buzanSignature:signature,buzan:out});
  return out;
 }
 function separateSubtrees(layout,root){
  const effOff=(im,m)=>layout.branchStyle==='buzan-curve'?buzanImageOffset(im,m)
   :{dx:Number(im.offset?.dx)||0,dy:Number(im.offset?.dy??-84)||0};
  const images=new Map();
  for(const image of layout._nmImages||[])if(image.mode==='attached'){
   const list=images.get(image.attachedNodeId)||[];list.push(image);images.set(image.attachedNodeId,list);
  }
  const occupied=(node,m,dir)=>Math.max(m.width/2+(dir>0?Math.min(3,node.markers?.length||0)*19+2:0),...(images.get(node.logicalId||node.id)||[]).map(im=>im.width/2+dir*effOff(im,m).dx));
  const shift=(node,dx,dy)=>walkVisible(node,current=>{
   const m=layout.getLayout(current.id);if(!m)return;
   m.x+=dx;m.y+=dy;
   for(const key of ['attachInX','attachOutX'])if(Number.isFinite(m[key]))m[key]+=dx;
   for(const key of ['attachInY','attachOutY'])if(Number.isFinite(m[key]))m[key]+=dy;
   if(m.bracketGeom){for(const key of ['baseX','tipX'])m.bracketGeom[key]+=dx;for(const key of ['minY','maxY','midY'])m.bracketGeom[key]+=dy;}
  });
  const boxes=new WeakMap(),pending=[...(root.children||[]).filter(n=>n.isFloating).reverse().map(node=>({node,phase:0})),{node:root,phase:0}],seen=new WeakSet();
  const include=(box,b)=>{if(!b)return;for(const key of ['minX','minY'])box[key]=Math.min(box[key],b[key]);for(const key of ['maxX','maxY'])box[key]=Math.max(box[key],b[key]);};
  while(pending.length){
   const frame=pending.pop(),{node}=frame,m=layout.getLayout(node.id);if(!m)continue;
   if(frame.phase===0){
    if(seen.has(node))continue;seen.add(node);
    const box={minX:m.x-m.width/2,maxX:m.x+m.width/2,minY:m.y-m.height/2,maxY:m.y+m.height/2};
    if(node.markers?.length){box.maxX+=20+19*(Math.min(3,node.markers.length)-1);box.minY-=5;}
    for(const im of images.get(node.logicalId||node.id)||[]){
     const off=effOff(im,m),x=m.x+off.dx,y=m.y+off.dy;
     include(box,{minX:x-im.width/2,maxX:x+im.width/2,minY:y-im.height/2,maxY:y+im.height/2});
    }
    const children=node.collapsed?[]:(node.children||[]).filter(n=>!n.isFloating&&!n.isSummary);
    pending.push({node,box,children,phase:1});
    for(let i=children.length-1;i>=0;i--)pending.push({node:children[i],phase:0});
   }else if(frame.phase===1){
    const {box,children}=frame;
    const groups=node===root?[children.filter(n=>n.side!=='left'),children.filter(n=>n.side==='left').reverse()]:
     node.isFloating?[children.filter(n=>n.side!=='left'),children.filter(n=>n.side==='left')]:[children];
    if(node===root&&root.layoutMode==='columns')groups[1].reverse();
    for(const group of groups){let bottom=-Infinity;
     for(const child of group){const b=boxes.get(child),c=layout.getLayout(child.id);if(!b||!c)continue;
      const dir=child.side==='left'?-1:1,forward=dir*(c.x-m.x)-occupied(node,m,dir)-occupied(child,c,-dir);
      const dx=dir*Math.max(0,(layout.branchStyle==='buzan-curve'?8:20)-forward),dy=Math.max(0,bottom+Math.max(12,layout.verticalGap||0)-b.minY);
      if(dx||dy){shift(child,dx,dy);b.minX+=dx;b.maxX+=dx;b.minY+=dy;b.maxY+=dy;}
      bottom=b.maxY;include(box,b);
     }
    }
    const summaries=node.collapsed?[]:(node.children||[]).filter(n=>n.isSummary);
    pending.push({node,box,summaries,index:0,phase:2});
   }else{
    const {box,summaries,index}=frame;
    if(frame.completed)include(box,boxes.get(frame.completed));
    if(index<summaries.length){
     const child=summaries[index],summary=layout.getLayout(child.id),target=layout.getTargetNodesSubtreeBounds(node,child.summaryTargetIds||[]);
     if(summary&&target){
      const dir=child.side==='left'?-1:1,baseX=dir===1?target.maxX+10:target.minX-10,tipX=baseX+dir*24,midY=(target.minY+target.maxY)/2;
      shift(child,tipX+dir*(18+summary.width/2)-summary.x,midY-summary.y);
      summary.bracketGeom={dir,baseX,tipX,minY:target.minY+4,maxY:target.maxY-4,midY};
     }
     // Finish one summary before moving to the next, preserving bracket order.
     pending.push({...frame,index:index+1,completed:child});pending.push({node:child,phase:0});
    }else{
     if(node.boundary?.enabled){box.minX-=16;box.maxX+=16;box.minY-=node.boundary.title?41:14;box.maxY+=14;}
     boxes.set(node,box);
    }
   }
  }
  separateFloatingIslands(layout,root);
 }
 function separateFloatingIslands(layout,root){
  if(!layout||!root)return;
  const isRealFloater=n=>!!(n&&n.isFloating&&!(root.logicalId&&n.logicalId===root.logicalId));
  const floaters=(root.children||[]).filter(isRealFloater);
  if(!floaters.length)return;
  const map=layout.nodeLayoutMap,metricOf=id=>map instanceof Map?map.get(id):layout.getLayout?.(id);
  const images=new Map();
  for(const image of layout._nmImages||[])if(image&&image.mode==='attached'&&image.attachedNodeId){
   const list=images.get(image.attachedNodeId)||[];list.push(image);images.set(image.attachedNodeId,list);
  }
  const include=(box,b)=>{if(!b)return;box.minX=Math.min(box.minX,b.minX);box.maxX=Math.max(box.maxX,b.maxX);box.minY=Math.min(box.minY,b.minY);box.maxY=Math.max(box.maxY,b.maxY);};
  const nodeBox=(node,m)=>{
   const b={minX:m.x-m.width/2,maxX:m.x+m.width/2,minY:m.y-m.height/2,maxY:m.y+m.height/2};
   if(node.markers?.length){b.maxX+=20+19*(Math.min(3,node.markers.length)-1);b.minY-=5;}
   for(const im of images.get(node.logicalId||node.id)||[]){
    const off=layout.branchStyle==='buzan-curve'?buzanImageOffset(im,m)
     :{dx:Number(im.offset?.dx)||0,dy:Number(im.offset?.dy??-84)||0};
    const x=m.x+off.dx,y=m.y+off.dy;
    include(b,{minX:x-im.width/2,maxX:x+im.width/2,minY:y-im.height/2,maxY:y+im.height/2});
   }
   if(node.boundary?.enabled){b.minX-=16;b.maxX+=16;b.minY-=node.boundary.title?41:14;b.maxY+=14;}
   return b;
  };
  const subtreeBox=start=>{
   let box=null;const stack=[start],seen=new WeakSet();
   while(stack.length){
    const curr=stack.pop();if(!curr||seen.has(curr))continue;seen.add(curr);
    const m=metricOf(curr.id);
    if(m){const b=nodeBox(curr,m);if(!box)box={...b};else include(box,b);}
    if(!curr.collapsed)for(let i=(curr.children?.length||0)-1;i>=0;i--)stack.push(curr.children[i]);
   }
   return box;
  };
  const shiftIsland=(start,dx,dy)=>{
   const stack=[start],seen=new WeakSet();
   while(stack.length){
    const curr=stack.pop();if(!curr||seen.has(curr))continue;seen.add(curr);
    const m=metricOf(curr.id);
    if(m){
     m.x+=dx;m.y+=dy;
     for(const k of ['attachInX','attachOutX'])if(Number.isFinite(m[k]))m[k]+=dx;
     for(const k of ['attachInY','attachOutY'])if(Number.isFinite(m[k]))m[k]+=dy;
     if(m.bracketGeom){for(const k of ['baseX','tipX'])m.bracketGeom[k]+=dx;for(const k of ['minY','maxY','midY'])m.bracketGeom[k]+=dy;}
    }
    if(!curr.collapsed)for(let i=(curr.children?.length||0)-1;i>=0;i--)stack.push(curr.children[i]);
   }
  };
  const obstacles=[],rootMetric=metricOf(root.id);
  if(rootMetric)obstacles.push(nodeBox(root,rootMetric));
  for(const child of root.children||[]){
   if(!child||isRealFloater(child))continue;
   const b=subtreeBox(child);if(b)obstacles.push(b);
  }
  const marginX=42,marginY=32;
  for(const floater of floaters){
   const fb=subtreeBox(floater);if(!fb)continue;
   for(let iter=0;iter<16;iter++){
    const hits=obstacles.filter(o=>!(fb.maxX+marginX<=o.minX||fb.minX-marginX>=o.maxX||fb.maxY+marginY<=o.minY||fb.minY-marginY>=o.maxY));
    if(!hits.length)break;
    const u=hits.reduce((acc,o)=>({minX:Math.min(acc.minX,o.minX),maxX:Math.max(acc.maxX,o.maxX),minY:Math.min(acc.minY,o.minY),maxY:Math.max(acc.maxY,o.maxY)}),{minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity});
    const cx=(fb.minX+fb.maxX)/2,cy=(fb.minY+fb.maxY)/2;
    const cands=[
     {dx:(u.maxX+marginX)-fb.minX,dy:0,penalty:cx<0?40:0},
     {dx:(u.minX-marginX)-fb.maxX,dy:0,penalty:cx>0?40:0},
     {dx:0,dy:(u.maxY+marginY)-fb.minY,penalty:cy<0?40:0},
     {dx:0,dy:(u.minY-marginY)-fb.maxY,penalty:cy>0?40:0}
    ];
    cands.sort((a,b)=>(Math.abs(a.dx||a.dy)+a.penalty)-(Math.abs(b.dx||b.dy)+b.penalty));
    const best=cands[0];
    if(!best||(best.dx===0&&best.dy===0))break;
    shiftIsland(floater,best.dx,best.dy);
    fb.minX+=best.dx;fb.maxX+=best.dx;fb.minY+=best.dy;fb.maxY+=best.dy;
   }
   obstacles.push(fb);
  }
 }

 // Cache only intrinsic label metrics, before image/continuation decorators.
 // One entry per live node; typography edits and completed font loads invalidate it.
 let fontEpoch=0;
 if(typeof document!=='undefined'&&document.fonts){document.fonts.ready?.then(()=>fontEpoch++);document.fonts.addEventListener?.('loadingdone',()=>fontEpoch++);}
