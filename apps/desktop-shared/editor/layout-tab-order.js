NeuroMapApp.prototype.nm69MoveTab=function(fromId,toId,after=false){
  if(!fromId||!toId||fromId===toId)return false;
  this.saveActiveTabSnapshot();
  const source=this.tabs.findIndex(t=>t.id===fromId),target=this.tabs.findIndex(t=>t.id===toId);
  if(source<0||target<0)return false;
  const beforeOrder=this.tabs.filter(t=>this.isTabInWorkspaceBundle?.(t)).map(t=>t.id).join('\0');
  const [moving]=this.tabs.splice(source,1);
  let pos=target-(source<target?1:0)+(after?1:0);
  this.tabs.splice(Math.max(0,Math.min(this.tabs.length,pos)),0,moving);
  if(this._workspaceBundle){
    const afterOrder=this.tabs.filter(t=>this.isTabInWorkspaceBundle?.(t)).map(t=>t.id).join('\0');
    if(afterOrder!==beforeOrder)this._workspaceBundleDirty=true;
  }
  this.renderTabBar();this.scheduleSave(); // only tab order; no change to map's isDirty
  const el=[...document.querySelectorAll('#tabs-list .tab-item')].find(e=>e.dataset.nm69TabId===fromId);
  el?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  return true;
};
function nm69ResolveTabDrop(items,dragEl,dragId,clientX){
  if(!Number.isFinite(clientX))return null;
  if(dragEl&&typeof dragEl.getBoundingClientRect==='function'){
    const selfRect=dragEl.getBoundingClientRect();
    if(selfRect&&selfRect.width>0&&clientX>=selfRect.left&&clientX<=selfRect.right)return null;
  }
  const candidates=[];
  for(const el of items){
    const id=el?.dataset?.nm69TabId;
    if(!id||id===dragId||typeof el.getBoundingClientRect!=='function')continue;
    const rect=el.getBoundingClientRect();
    if(!rect||!(rect.width>0))continue;
    candidates.push({el,id,left:rect.left,right:rect.right,width:rect.width});
  }
  if(!candidates.length)return null;
  candidates.sort((a,b)=>a.left-b.left);
  const first=candidates[0];
  if(clientX<=first.left)return {el:first.el,targetId:first.id,after:false};
  const last=candidates[candidates.length-1];
  if(clientX>=last.right)return {el:last.el,targetId:last.id,after:true};
  for(const c of candidates){
    if(clientX>=c.left&&clientX<=c.right){
      return {el:c.el,targetId:c.id,after:clientX>c.left+c.width/2};
    }
    if(clientX<c.left){
      return {el:c.el,targetId:c.id,after:false};
    }
  }
  return {el:last.el,targetId:last.id,after:true};
}
const nm69OldRenderTabs=NeuroMapApp.prototype.renderTabBar;
NeuroMapApp.prototype.renderTabBar=function(...args){
  if(this._nm69DragState?.cleanup)this._nm69DragState.cleanup();
  const ret=nm69OldRenderTabs.apply(this,args);
  const items=[...document.querySelectorAll('#tabs-list .tab-item')];
  for(let i=0;i<items.length;i++){
    const item=items[i],tab=this.tabs[i];if(!tab)continue;
    item.dataset.nm69TabId=tab.id;
    item.draggable=false;
    item.title=(tab.title||'Scheda')+' · trascina per riordinare';
    item.addEventListener('pointerdown',e=>{
      if(!e||e.button!==0||e.isPrimary===false)return;
      if(e.target?.closest?.('.tab-close-btn, button'))return;
      const hostWin=typeof window!=='undefined'?window:null;
      if(!hostWin?.addEventListener)return;
      if(this._nm69DragState?.cleanup)this._nm69DragState.cleanup();
      const pointerId=e.pointerId;
      const startX=e.clientX,startY=e.clientY;
      let active=false,cleaned=false,currentTarget=null;
      const clearClasses=()=>{
        document.querySelectorAll('#tabs-list .tab-item').forEach(el=>
          el.classList?.remove?.('nm69-dragging','nm69-drop-before','nm69-drop-after'));
        document.body?.classList?.remove?.('nm69-tab-reordering');
      };
      const applyTarget=next=>{
        const prev=currentTarget;
        if(prev?.el===next?.el&&prev?.after===next?.after)return;
        if(prev?.el)prev.el.classList?.remove?.('nm69-drop-before','nm69-drop-after');
        currentTarget=next;
        if(next?.el){
          next.el.classList?.toggle?.('nm69-drop-before',!next.after);
          next.el.classList?.toggle?.('nm69-drop-after',Boolean(next.after));
        }
      };
      const onMove=ev=>{
        if(cleaned||ev.pointerId!==pointerId)return;
        if(!active){
          if(Math.hypot(ev.clientX-startX,ev.clientY-startY)<6)return;
          active=true;
          this._nm69DraggingTab=tab.id;
          try{item.setPointerCapture?.(pointerId);}catch{}
          item.classList?.add?.('nm69-dragging');
          document.body?.classList?.add?.('nm69-tab-reordering');
        }
        ev.preventDefault?.();
        const host=document.getElementById('tabs-list');
        if(host&&host.scrollWidth>host.clientWidth&&typeof host.getBoundingClientRect==='function'){
          const hostRect=host.getBoundingClientRect();
          const maxScroll=Math.max(0,host.scrollWidth-host.clientWidth);
          if(ev.clientX<hostRect.left+28)host.scrollLeft=Math.max(0,(host.scrollLeft||0)-14);
          else if(ev.clientX>hostRect.right-28)host.scrollLeft=Math.min(maxScroll,(host.scrollLeft||0)+14);
        }
        const liveItems=[...document.querySelectorAll('#tabs-list .tab-item')];
        applyTarget(nm69ResolveTabDrop(liveItems,item,tab.id,ev.clientX));
      };
      const cleanup=()=>{
        if(cleaned)return;
        cleaned=true;
        hostWin.removeEventListener?.('pointermove',onMove);
        hostWin.removeEventListener?.('pointerup',onUp);
        hostWin.removeEventListener?.('pointercancel',onCancel);
        hostWin.removeEventListener?.('blur',onBlur);
        hostWin.removeEventListener?.('keydown',onKeyDown,true);
        try{item.releasePointerCapture?.(pointerId);}catch{}
        clearClasses();
        if(this._nm69DragState?.cleanup===cleanup)this._nm69DragState=null;
        this._nm69DraggingTab=null;
        currentTarget=null;
      };
      const suppressNextClick=()=>{
        if(!document?.addEventListener)return;
        let done=false;
        let timer=null;
        const swallow=ev=>{
          if(done)return;
          done=true;
          if(timer)clearTimeout(timer);
          document.removeEventListener?.('click',swallow,true);
          ev.preventDefault?.();
          ev.stopPropagation?.();
        };
        document.addEventListener('click',swallow,true);
        timer=setTimeout(()=>{
          if(done)return;
          done=true;
          document.removeEventListener?.('click',swallow,true);
        },80);
      };
      const onUp=ev=>{
        if(cleaned||ev.pointerId!==pointerId)return;
        const wasActive=active;
        const target=currentTarget;
        cleanup();
        if(wasActive){
          suppressNextClick();
          if(target&&target.targetId&&target.targetId!==tab.id){
            this.nm69MoveTab(tab.id,target.targetId,Boolean(target.after));
          }
        }
      };
      const onCancel=ev=>{
        if(cleaned||ev.pointerId!==pointerId)return;
        cleanup();
      };
      const onBlur=()=>{
        if(cleaned)return;
        cleanup();
      };
      const onKeyDown=ev=>{
        if(cleaned||ev.key!=='Escape')return;
        if(active)ev.preventDefault?.();
        cleanup();
      };
      this._nm69DragState={cleanup};
      hostWin.addEventListener('pointermove',onMove);
      hostWin.addEventListener('pointerup',onUp);
      hostWin.addEventListener('pointercancel',onCancel);
      hostWin.addEventListener('blur',onBlur);
      hostWin.addEventListener('keydown',onKeyDown,true);
    });
  }
  return ret;
};
// Opening a native existing file must not set the 'unsaved edits' indicator.
// The XMind content is interpreted into NeuroMap's own layout, but disk is untouched until Save.
const nm69OldSetOrigin=NeuroMapApp.prototype.v6SetOrigin;
NeuroMapApp.prototype.v6SetOrigin=function(origin,before,replaceTab,importedTabIds,_defer,options){
  const opened=nm69OldSetOrigin.call(this,origin,before,replaceTab,importedTabIds,true,options)||[];
  if(!origin?.path)return;
  // A user may edit an earlier chapter while a multi-map import continues.
  // Its history belongs to the user and must never be cleared or marked saved.
  for(const tab of opened)if(!tab.state.undoStack.length&&!tab.state.redoStack.length)tab.state.isDirty=false;
  this.renderTabBar();this.scheduleSave();
  return opened;
};
const nm69OldBindUI=NeuroMapApp.prototype.bindUI;
NeuroMapApp.prototype.bindUI=function(...args){
  const result=nm69OldBindUI.apply(this,args);
  const picker=document.getElementById('nm69-nav-level');
  if(picker){
    picker.value=String(nm69ReadLevel());this._nm69NavLevel=Number(picker.value);
    picker.addEventListener('change',()=>{
      const level=this.nm69NavigationLevel();this._nm69NavLevel=level;
      this._nm69LastNavId=null;this._nm69LastNavLevel=level;
      try{localStorage.setItem(NM69_NAV_KEY,String(level));}catch{}
      this.showToast('Navigazione impostata su livello '+level,'NAVIGAZIONE');
    });
  }
  return result;
};
/* ==================== end NeuroMap Architect 6.9 ==================== */

