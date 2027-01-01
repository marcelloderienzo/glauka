 function clear(app){if(app._nmDragFrame)cancelAnimationFrame(app._nmDragFrame);app._nmDragFrame=0;clearTimeout(app._nmDragDwellTimer);app._nmDragDwellKey=null;
  app._nmDragPreview?.canvas.remove();app._nmDragPreview=null;app._nmDragCache=null;
  app._nmDragStatus?.remove();app._nmDragStatus=null;app._nmDragInvalid?.remove();app._nmDragInvalid=null;app._v5Ghost?.remove();app._v5Ring?.remove();app._v5Ghost=null;app._v5Ring=null;
  const old=document.getElementById('nm612-drop-indicator');if(old)old.style.display='none';
 }
 function markInvalid(app,x,y,reason){clear(app);if(typeof document==='undefined'||!document.body?.append)return;
  const en=document.documentElement?.lang==='en',el=document.createElement('div');
  el.id='nm-drag-invalid';el.className='nm6-skiptranslate';el.setAttribute('role','status');el.dataset.drop='invalid';
  el.textContent=reason==='self'?(globalThis.GlaukaI18n?.pair("Non puoi spostare un ramo dentro se stesso","Cannot move a branch into itself")??(en?'Cannot move a branch into itself':'Non puoi spostare un ramo dentro se stesso')):(globalThis.GlaukaI18n?.pair("Spostamento non disponibile","This move is not available")??(en?'This move is not available':'Spostamento non disponibile'));
  const color=globalThis.NeuroMapCanvasPremium?.colors?.().dropInvalid||'#ad2039';
  // Fixed bottom HUD: the message must never cover the drop zone it describes.
  el.style.cssText='position:fixed;left:50%;bottom:84px;transform:translateX(-50%);pointer-events:none;z-index:44;max-width:min(92vw,420px);padding:8px 14px;border-radius:999px;border:1px solid '+color+';background:rgba(20,16,24,.94);color:#f8e8ea;font:600 13px/1.35 system-ui;text-align:center;box-shadow:0 12px 30px #0006;';
  document.body.append(el);app._nmDragInvalid=el;
 }
 function clipText(text,max=24){const s=String(text||'').trim();return s.length>max?s.slice(0,max-1)+'…':s;}
 function rrect(ctx,x,y,w,h,r){
  const rad=Math.max(0,Math.min(r,w/2,h/2));
  ctx.beginPath();ctx.moveTo(x+rad,y);ctx.lineTo(x+w-rad,y);ctx.quadraticCurveTo(x+w,y,x+w,y+rad);
  ctx.lineTo(x+w,y+h-rad);ctx.quadraticCurveTo(x+w,y+h,x+w-rad,y+h);ctx.lineTo(x+rad,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-rad);ctx.lineTo(x,y+rad);ctx.quadraticCurveTo(x,y,x+rad,y);ctx.closePath();
 }
 function label(app,intent){
  const en=document.documentElement.lang==='en',target=intent.targetId&&app.state.findNode(intent.targetId),name=target?.text||'';
  if(intent.kind==='child')return ((globalThis.GlaukaI18n?.pair("Sotto-ramo di ","Child of ")??(en?'Child of ':'Sotto-ramo di ')))+clipText(name,36);
  const parent=intent.parentId&&app.state.findNode(intent.parentId);
  if(intent.kind==='place'){
   if(parent?.isFloating){
    const dirLabel=intent.side==='left'?(globalThis.GlaukaI18n?.pair("A sinistra in ","Left in ")??(en?'Left in ':'A sinistra in ')):(globalThis.GlaukaI18n?.pair("A destra in ","Right in ")??(en?'Right in ':'A destra in '));
    return dirLabel+'"'+clipText(parent.text,20)+'"';
   }
   if(intent.parentId===app.state.root.id)return ((globalThis.GlaukaI18n?.pair("Sposta a ","Move to ")??(en?'Move to ':'Sposta a ')))+(intent.side==='left'?(en?'left':'sinistra'):(en?'right':'destra'));
   if(parent)return ((globalThis.GlaukaI18n?.pair("Sposta dentro ","Move inside ")??(en?'Move inside ':'Sposta dentro ')))+'"'+clipText(parent.text,22)+'"';
   return (globalThis.GlaukaI18n?.pair("Riordina tra i rami dello stesso livello","Reorder among siblings")??(en?'Reorder among siblings':'Riordina tra i rami dello stesso livello'));
  }
  if(intent.kind==='reorder'){
   const reversed=(app.layout.presentationRoot||target?.parentId===app.state.root.id||parent?.isFloating)&&(intent.side||target?.side)==='left'&&app.state.branchStyle!=='radial';
   const base=(intent.after!==reversed?(globalThis.GlaukaI18n?.pair("Inserisci sotto ","Insert after ")??(en?'Insert after ':'Inserisci sotto ')):(globalThis.GlaukaI18n?.pair("Inserisci sopra ","Insert before ")??(en?'Insert before ':'Inserisci sopra ')))+clipText(name,22);
   return parent&&parent.id!==app.state.root.id?base+' · "'+clipText(parent.text,18)+'"':base;
  }
  return (globalThis.GlaukaI18n?.pair("Lascia qui: ramo libero, senza collegamento","Drop here: free branch, not connected")??(en?'Drop here: free branch, not connected':'Lascia qui: ramo libero, senza collegamento'));
 }
 function preview(app,d,x,y){
  const nodeIds=d.nodeIds||[d.nodeId],intent=d.dropIntent||resolve(app,d.nodeId,x,y,{nodeIds});if(!intent||!validKinds.has(intent.kind)){markInvalid(app,x,y,intent?.reason);return;}
  if(d){d.previewX=x;d.previewY=y;d.previewAlt=Boolean(d.altKey);}
  app._nmDragInvalid?.remove();app._nmDragInvalid=null;
  const tone=globalThis.NeuroMapCanvasPremium?.colors?.()||null,validTone=tone?.dropValid||'#5eead4',hintTone=tone?.dropValid||'rgba(125,211,252,.85)';
  const world=app.renderer.screenToWorld(x,y);
  const followsPointer=intent.kind==='detach'||nodeIds.length>1&&intent.kind==='place'&&intent.parentId===app.state.root.id;
  const key=[nodeIds.join(','),intent.kind,intent.targetId,intent.after,intent.side,intent.parentId,intent.beforeId,intent.afterId,app._nmDragRevision,followsPointer?world.x:0,followsPointer?world.y:0].join('|');
  let p=app._nmDragPreview;
  if(app._nmDragCache!==key||!p){
   const state=Object.assign(Object.create(Object.getPrototypeOf(app.state)),app.state,{root:app.state.constructor.cloneTree(app.state.root)});
   const measurements=root.NeuroMapGraphics?.copyMeasurements?.(app.layout,app.state.root,state.root);
   if(!applyGroup(app,state,nodeIds,intent,world,false,d.nodeId)){clear(app);return;}
   for(const key of ['selectedNodeId','selectedImageId','selectedRelationshipId','hoveredNodeId','hoveredImageId','hoveredRelationshipId','hoveredBadgeNodeId'])state[key]=null;state.selectedNodeIds=[];
   const layout=new app.layout.constructor();for(const [key,value] of Object.entries(app.layout))if(['string','number','boolean'].includes(typeof value))layout[key]=value;
   if(measurements)layout._nmMeasurements=measurements;
   layout._nmImages=state.images;layout.computeLayout(state.root,state.thresholdY);
   const canvas=p?.canvas||document.createElement('canvas');canvas.id='nm-drag-preview';canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:38;width:100%;height:100%;';
   if(!canvas.isConnected)document.body.append(canvas);
   p={canvas,state,layout,nodeId:d.nodeId,nodeIds,intent:{...intent},parentId:state.findNode(d.nodeId).parentId};app._nmDragPreview=p;app._nmDragCache=key;
  }
  const {canvas,state,layout}=p,dpr=app.renderer.dpr||1;
  if(canvas.width!==Math.round(innerWidth*dpr)||canvas.height!==Math.round(innerHeight*dpr)){canvas.width=Math.round(innerWidth*dpr);canvas.height=Math.round(innerHeight*dpr);}
  canvas.dataset.sourceIds=JSON.stringify(nodeIds);canvas.dataset.count=String(nodeIds.length);canvas.dataset.intent=intent.kind;canvas.dataset.drop='valid';canvas.dataset.sourceId=d.nodeId;canvas.dataset.targetId=intent.targetId||'';canvas.dataset.parentId=p.parentId;
  const ctx=canvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.scale(dpr,dpr);ctx.translate(app.renderer.camera.x,app.renderer.camera.y);ctx.scale(app.renderer.camera.zoom,app.renderer.camera.zoom);ctx.globalAlpha=app.state.branchStyle==='buzan-curve'?.5:.64;
  // A reorder placeholder sits in the visible insertion gap. The committed
  // layout remains separately available: existing topics reflow only at drop.
  let displayLayout=layout;
  if(nodeIds.length===1&&(intent.kind==='reorder'||intent.kind==='place'&&state.findNode(d.nodeId).parentId!==state.root.id)&&intent.targetId&&!layout.presentationRoot){
   const target=app.layout.getLayout(intent.targetId),m=layout.getLayout(d.nodeId),targetPoint=app.renderer.worldToScreen(target.x,target.y),above=y<targetPoint.y,z=app.renderer.camera.zoom;
   const desired=target.y+(above?-1:1)*(target.height/2+m.height/2+8/z),dy=desired-m.y,ids=subtree(state.findNode(d.nodeId));
   displayLayout=Object.assign(Object.create(Object.getPrototypeOf(layout)),layout,{nodeLayoutMap:new Map(layout.nodeLayoutMap)});
   for(const id of ids){const m=layout.getLayout(id);if(!m)continue;const shifted={...m,y:m.y+dy,attachInY:m.attachInY+dy,attachOutY:m.attachOutY+dy};
    if(m.bracketGeom)shifted.bracketGeom={...m.bracketGeom,minY:m.bracketGeom.minY+dy,maxY:m.bracketGeom.maxY+dy,midY:m.bracketGeom.midY+dy};displayLayout.nodeLayoutMap.set(id,shifted);
   }
  }
  p.displayLayout=displayLayout;
  const renderer=Object.assign(Object.create(app.renderer),{canvas,ctx,layout:displayLayout,state,camera:{...app.renderer.camera},pulse:null,dragHoverNodeId:null,snapTargetNodeId:null,relationshipDraft:null});
  renderer.getOrLoadImage=src=>app.renderer.getOrLoadImage(src);
  const roots=nodeIds.map(id=>state.findNode(id)),ids=excludedFor(state,nodeIds);
  state.images=app.state.images.filter(i=>i.mode==='attached'&&ids.has(i.attachedNodeId));
  renderer.drawImagesLayer('back');
  for(const source of roots){const parent=state.findNode(source.parentId);
   if(layout.presentationRoot){
    const views=[...layout.viewNodes.values()].filter(n=>(n.logicalId||n.id)===source.id);
    for(const view of views){const parentView=layout.viewNodes.get(view.parentId);renderer.drawBoundariesRecursive(view);if(parentView)renderer.drawTaperingBranch(parentView,view,0,1);renderer.drawSummariesRecursive(view);renderer.drawNode(view);}
   }else{
    renderer.drawBoundariesRecursive(source);
    if(!source.isFloating){const siblings=parent.children.filter(n=>!n.isSummary&&!n.isFloating&&(parent===state.root?n.side===source.side:true)),index=siblings.indexOf(source),visual=parent===state.root&&source.side==='left'?siblings.length-1-index:index;
     renderer.drawTaperingBranch(parent,source,visual,siblings.length);
    }else if(!source.collapsed){const children=source.children.filter(n=>!n.isSummary);children.forEach((n,i)=>renderer.drawTaperingBranch(source,n,i,children.length));}
    renderer.drawSummariesRecursive(source);renderer.drawNode(source);
    const future=layout.getLayout(parent.id),current=app.layout.getLayout(parent.id);
    if(future&&current&&Math.hypot(future.x-current.x,future.y-current.y)>1){ctx.save();ctx.globalAlpha=.12;renderer.drawNode({...parent,children:[]});ctx.restore();}
   }
  }
  renderer.drawImagesLayer('front');
  ctx.restore();
  const z=app.renderer.camera.zoom||1;
  let metric=displayLayout.getLayout(d.nodeId);
  if(!metric&&displayLayout.viewNodes){
   const alias=[...displayLayout.viewNodes.values()].find(n=>(n.logicalId||n.id)===d.nodeId);
   if(alias)metric=displayLayout.getLayout(alias.id);
  }
  const marker=metric?app.renderer.worldToScreen(metric.x,metric.y):app.renderer.worldToScreen(world.x,world.y);
  let snapDistance=0;
  const destParent=intent.kind!=='detach'&&p.parentId?app.state.findNode(p.parentId):null;
  const pm=destParent&&app.layout.getLayout(destParent.id),pp=pm&&app.renderer.worldToScreen(pm.x,pm.y);
  ctx.save();ctx.scale(dpr,dpr);
  if(pm&&pp&&intent.kind!=='detach'){
   const pw=pm.width*z,ph=pm.height*z;
   ctx.save();ctx.strokeStyle=validTone;ctx.fillStyle=validTone;ctx.lineWidth=2;ctx.globalAlpha=.10;
   rrect(ctx,pp.x-pw/2-4,pp.y-ph/2-4,pw+8,ph+8,10);ctx.fill();ctx.globalAlpha=.85;ctx.stroke();ctx.restore();
  }
  if(pp&&metric&&intent.kind!=='detach'){
   const gx=marker.x,gy=marker.y,dx=gx-pp.x,dy=gy-pp.y,cx1=pp.x+dx*0.45,cx2=gx-dx*0.35;
   ctx.save();ctx.strokeStyle=validTone;ctx.lineWidth=2.2;ctx.globalAlpha=.75;ctx.setLineDash([6,4]);
   ctx.beginPath();ctx.moveTo(pp.x,pp.y);ctx.bezierCurveTo(cx1,pp.y,cx2,gy,gx,gy);ctx.stroke();ctx.restore();
  }
  if(intent.kind==='place'||intent.kind==='reorder'){
   snapDistance=Math.hypot(marker.x-x,marker.y-y);
   const mw=(metric?metric.width*z:96),mh=(metric?metric.height*z:32);
   ctx.save();ctx.strokeStyle=validTone;ctx.fillStyle=validTone;
   if(snapDistance>30){
    ctx.globalAlpha=.65;ctx.lineWidth=1.75;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(marker.x,marker.y);ctx.stroke();ctx.globalAlpha=1;
   }
   ctx.lineWidth=1.5;ctx.setLineDash([4,4]);ctx.globalAlpha=.78;rrect(ctx,marker.x-mw/2-3,marker.y-mh/2-3,mw+6,mh+6,8);ctx.stroke();
   ctx.setLineDash([]);ctx.globalAlpha=.95;ctx.lineWidth=3;
   const barW=Math.max(46,mw*0.55);ctx.beginPath();ctx.moveTo(marker.x-barW/2,marker.y);ctx.lineTo(marker.x+barW/2,marker.y);ctx.stroke();
   if(intent.kind==='place'&&(intent.parentId===app.state.root.id||destParent?.isFloating)&&(intent.side==='left'||intent.side==='right')){
    const dir=intent.side==='left'?-1:1;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(marker.x+dir*24,marker.y-16);ctx.lineTo(marker.x+dir*24,marker.y+16);ctx.stroke();
   }
   ctx.beginPath();ctx.arc(marker.x,marker.y,5,0,2*Math.PI);ctx.fill();ctx.restore();
  }
  if(intent.kind==='detach'&&metric){
   const mw=metric.width*z,mh=metric.height*z;
   ctx.save();ctx.strokeStyle=validTone;ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.globalAlpha=.85;
   rrect(ctx,marker.x-mw/2-5,marker.y-mh/2-5,mw+10,mh+10,10);ctx.stroke();ctx.restore();
  }
  if(intent.targetId&&intent.kind!=='place'){const m=app.layout.getLayout(intent.viewId||intent.targetId),pt=m&&app.renderer.worldToScreen(m.x,m.y);if(pt){
   ctx.save();ctx.strokeStyle=hintTone;ctx.fillStyle=hintTone;ctx.lineWidth=2;
   if(intent.kind==='child'){
    ctx.setLineDash([]);rrect(ctx,pt.x-m.width*z/2-4,pt.y-m.height*z/2-4,m.width*z+8,m.height*z+8,9);ctx.stroke();
    const ix=pt.x+m.width*z/2+14,iy=pt.y;
    ctx.beginPath();ctx.arc(ix,iy,9,0,2*Math.PI);ctx.fill();
    ctx.strokeStyle='#0f172a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(ix-4,iy);ctx.lineTo(ix+4,iy);ctx.moveTo(ix,iy-4);ctx.lineTo(ix,iy+4);ctx.stroke();
   }else{
    const above=y<pt.y,lineY=pt.y+(above?-1:1)*(m.height*z/2+4);
    ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(pt.x-m.width*z/2-10,lineY);ctx.lineTo(pt.x+m.width*z/2+10,lineY);ctx.stroke();
   }
   ctx.restore();
  }}
  if(d.hoverId&&d.hoverId!==d.nodeId&&intent.kind!=='child'){
   const hm=app.layout.getLayout(d.hoverId),hp=hm&&app.renderer.worldToScreen(hm.x,hm.y);
   if(hm&&hp){ctx.save();ctx.strokeStyle=hintTone;ctx.lineWidth=1.5;ctx.globalAlpha=.55;ctx.setLineDash([3,3]);rrect(ctx,hp.x-hm.width*z/2-4,hp.y-hm.height*z/2-4,hm.width*z+8,hm.height*z+8,9);ctx.stroke();ctx.restore();}
  }
  ctx.restore();
  if(!app._nmDragStatus){const status=document.createElement('div');status.id='nm-drag-status';status.className='nm6-skiptranslate';status.setAttribute('role','status');status.style.cssText='position:fixed;left:50%;bottom:84px;transform:translateX(-50%);pointer-events:none;z-index:44;max-width:min(92vw,460px);padding:8px 14px;border:1px solid #58768f;border-radius:999px;background:linear-gradient(145deg,#102940f2,#132c42ef);color:#e0f4ff;font:600 13px/1.35 system-ui;text-align:center;box-shadow:0 12px 30px #0006;backdrop-filter:blur(12px);';document.body.append(status);app._nmDragStatus=status;}
  const en=document.documentElement.lang==='en';
  app._nmDragStatus.textContent=(nodeIds.length>1?nodeIds.length+(en?' branches · ':' rami · '):'')+label(app,intent)+(snapDistance>60?((globalThis.GlaukaI18n?.pair(" · Adatta allo spazio libero"," · Snaps to free space")??(en?' · Snaps to free space':' · Adatta allo spazio libero'))):'');
 }
 function install(App){const p=App.prototype,recalculate=p.recalculateAndRender;
  p.recalculateAndRender=function(...args){if(this._v5Candidate&&(this._v5Candidate.state!==this.state||this._v5Candidate.root&&this._v5Candidate.root!==this.state.root))this.nmCancelDrag();this._nmDragRevision=(this._nmDragRevision||0)+1;return recalculate.apply(this,args);};
  p.nm612ResolveDrop=function(id,x,y,modifiers){return resolve(this,id,x,y,modifiers||{});};p.nm612DropIndicator=function(){};
  p.v5DragVisual=function(d,x,y){
   d._nmLastPoint={x,y};const key=d.hoverId?d.nodeId+':'+d.hoverId+':'+d.hoverSince:null;
   if(this._nmDragDwellKey!==key){clearTimeout(this._nmDragDwellTimer);this._nmDragDwellKey=key;
    if(key)this._nmDragDwellTimer=setTimeout(()=>{
     if(this._v5Candidate!==d||d.state!==this.state||d.tabId!==this.activeTabId||!d.moving)return;
     const point=d._nmLastPoint;d.dropIntent=resolve(this,d.nodeId,point.x,point.y,{childIntent:true,nodeIds:d.nodeIds});d.targetId=d.dropIntent?.targetId||null;preview(this,d,point.x,point.y);
    },Math.max(0,390-(Date.now()-d.hoverSince)));
   }
   if(d.nodeIds?.length>1){
    // Coalesce group projections per frame; always draw the latest pointer.
    if(!this._nmDragFrame)this._nmDragFrame=requestAnimationFrame(()=>{
     this._nmDragFrame=0;if(this._v5Candidate!==d||d.state!==this.state)return;
     const point=d._nmLastPoint;preview(this,d,point.x,point.y);
    });
   }else preview(this,d,x,y);
  };p.v5DragVisualClear=function(){clear(this);};
  p.nmDragCommit=function(id,intent,x,y,nodeIds=[id]){if(!applyGroup(this,this.state,nodeIds,intent,this.renderer.screenToWorld(x,y),true,id))return false;this.markChanged();return true;};
  p.nmCancelDrag=function(){const d=this._v5Candidate;this._v5Candidate=null;clear(this);try{if(d&&d.pointerId!=null&&this.canvas.hasPointerCapture?.(d.pointerId))this.canvas.releasePointerCapture(d.pointerId);}catch{}this.v5CancelRelHandleDrag?.();this.canvas.style.cursor='grab';};
  const bind=p.bindUI;p.bindUI=function(...args){const result=bind.apply(this,args);window.addEventListener('blur',()=>this.nmCancelDrag());document.addEventListener('visibilitychange',()=>{if(document.hidden)this.nmCancelDrag();});this.canvas.addEventListener('lostpointercapture',e=>{if(this._v5Candidate?.pointerId===e.pointerId||this._v5RelHandleDrag?.pointerId===e.pointerId)this.nmCancelDrag();});return result;};
 }
