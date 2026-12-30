/* NeuroMap 6.14: durable single-tab and batch saving, right-hand tools dock. */
const NM614 = {
  serialize(app,tab){
    const state=tab.state;
    return {
      schema:'NeuroMapArchitect-SingleTab-v6',savedAt:new Date().toISOString(),
      thresholdY:state.thresholdY,balanceBias:state.balanceBias??50,
      compactness:state.compactness??100,branchGapX:nm68ClampGap(state.branchGapX),
      rootBranchGap:(typeof nmClampRootBranchGap==='function'?nmClampRootBranchGap(state.rootBranchGap):(state.rootBranchGap!=null&&Number.isFinite(+state.rootBranchGap)?Math.round(Math.max(0,Math.min(48,+state.rootBranchGap))):14)),
      strokeScale:state.strokeScale||1,activeThemeId:state.activeThemeId||null,
      typographyPreset:state.typographyPreset||'uniform',typographyScale:state.typographyScale||1,
      branchStyle:state.branchStyle||'neon',defaultLabelWrapChars:state.defaultLabelWrapChars||nm64PreferredWrap(),wrapCustom:!!state.wrapCustom,
      studyCards:app.getStudyCardsForTab?.(tab.id)||[],
      learningAttempts:(typeof NeuroMapLearningCore==='undefined'?[]:NeuroMapLearningCore.cleanAttempts(app.learningAttempts)).filter(a=>a.tabId===tab.id),
      learningPlan:typeof NeuroMapAdaptiveCore==='undefined'?null:NeuroMapAdaptiveCore.cleanPlans(app.learningPlans).find(p=>p.tabId===tab.id)||null,
      root:MindMapStateMachine.cloneTree(state.root),images:MindMapStateMachine.cloneImages(state.images),
      relationships:MindMapStateMachine.cloneRelationships(state.relationships)
    };
  },
  workspaceDocument(app,tabs){
    return {
      schema:'NeuroMapArchitect-WorkspaceBatch-v6',
      savedAt:new Date().toISOString(),
      activeTabId:app.activeTabId,
      tabs:tabs.filter(t=>t?.state?.root).map(t=>({
        id:t.id,
        title:t.state.root.text,
        ...this.serialize(app,t),
        root:MindMapStateMachine.cloneTree(t.state.root)
      }))
    };
  },
  fingerprint(app,tab){const s=tab.state;
    return NeuroMapSafeJSON.stringify([s.root,s.images,s.relationships,s.thresholdY,s.balanceBias,s.compactness,s.branchGapX,s.rootBranchGap,
      s.strokeScale,s.activeThemeId,s.typographyPreset,s.typographyScale,s.branchStyle,s.defaultLabelWrapChars,s.wrapCustom,
      // Flashcards belong to the saved project too: edits during async I/O must not be marked saved.
      app.getStudyCardsForTab?.(tab.id)||[],
      (typeof NeuroMapLearningCore==='undefined'?[]:NeuroMapLearningCore.cleanAttempts(app.learningAttempts)).filter(a=>a.tabId===tab.id),
      typeof NeuroMapAdaptiveCore==='undefined'?null:NeuroMapAdaptiveCore.cleanPlans(app.learningPlans).find(p=>p.tabId===tab.id)||null]);
  },
  isBatchContainerPath(filePath){
    return /\.(?:gk|glk)$/i.test(String(filePath||''));
  },
  pathKey(filePath){
    const value=String(filePath||'').replace(/\\/g,'/');
    return /^[a-z]:\//i.test(value)||value.startsWith('//')?value.toLowerCase():value;
  },
  samePath(a,b){
    return Boolean(a&&b&&this.pathKey(a)===this.pathKey(b));
  },
  resolveBundleTarget(app,tab,saveAs=false){
    if(saveAs||!tab)return null;
    const wb=app._workspaceBundle;
    if(tab.batchFile&&tab.filePath&&this.isBatchContainerPath(tab.filePath)){
      return {filePath:tab.filePath,fileName:tab.fileName||null,fileHandle:tab.fileHandle||null};
    }
    if(!tab.filePath&&wb&&((wb.filePath&&this.isBatchContainerPath(wb.filePath))||wb.fileHandle)){
      return {filePath:wb.filePath||null,fileName:wb.fileName||null,fileHandle:wb.fileHandle||null};
    }
    if(tab.batchFile&&!tab.filePath&&tab.fileHandle){
      return {filePath:null,fileName:tab.fileName||null,fileHandle:tab.fileHandle};
    }
    return null;
  },
  bundleTabsFor(app,target,fallbackTab){
    const list=[];
    const wb=app._workspaceBundle;
    for(const t of app.tabs||[]){
      if(!t?.state?.root)continue;
      if(target?.filePath){
        const sameTab=Boolean(t.batchFile&&t.filePath&&this.samePath(t.filePath,target.filePath));
        const unlinkedInBundle=Boolean(!t.filePath&&wb?.filePath&&this.samePath(wb.filePath,target.filePath));
        if(sameTab||unlinkedInBundle)list.push(t);
      }else if(target?.fileHandle){
        const sameTab=Boolean(t.batchFile&&t.fileHandle===target.fileHandle);
        const unlinkedInBundle=Boolean(!t.filePath&&wb?.fileHandle===target.fileHandle);
        if(sameTab||unlinkedInBundle)list.push(t);
      }
    }
    if(fallbackTab&&fallbackTab.state?.root&&!list.includes(fallbackTab))list.push(fallbackTab);
    return list;
  },
  async performSave(app,tab,saveAs=false){
    if(!tab||!tab.state?.root)return {ok:false};
    try{
      app.saveActiveTabSnapshot();
      const bundleTarget=this.resolveBundleTarget(app,tab,saveAs);
      const batch=Boolean(bundleTarget);
      const linked=!batch && !!tab.filePath && /\.xmind$/i.test(tab.filePath);
      const siblings=batch?this.bundleTabsFor(app,bundleTarget,tab):(linked?app.tabs.filter(t=>this.samePath(t.filePath,tab.filePath)):[tab]);
      const bundleOriginCount=batch&&app._workspaceBundle&&((bundleTarget.filePath&&this.samePath(app._workspaceBundle.filePath,bundleTarget.filePath))||(bundleTarget.fileHandle&&app._workspaceBundle.fileHandle===bundleTarget.fileHandle))?(Number(app._workspaceBundle.originSheetCount)||0):0;
      const expectedCount=(batch||linked)&&!saveAs?Math.max(0,bundleOriginCount,...siblings.map(t=>Number(t.originSheetCount)||0)):0;
      if(expectedCount>siblings.length&&typeof app.nmAsk==='function'){
        const en=document.documentElement?.lang==='en';
        const missing=expectedCount-siblings.length;
        const choice=await app.nmAsk({
          title:en?`File originally had ${expectedCount} tabs`:`Il file conteneva ${expectedCount} schede`,
          message:en?`${missing} tab(s) from this file are currently closed. Saving in place would remove them from disk.`:`${missing} sched${missing===1?'a':'e'} di questo file risult${missing===1?'a':'ano'} chius${missing===1?'a':'e'}. Sovrascrivendo verrebbero rimosse dal file.`,
          choices:[
            {value:'saveAs',text:en?'Save As…':'Salva con nome…',primary:true},
            {value:'overwrite',text:en?'Overwrite anyway':'Sovrascrivi comunque',danger:true},
            {value:'cancel',text:en?'Cancel':'Annulla'}
          ]
        });
        if(choice==='saveAs')return this.performSave(app,tab,true);
        if(choice!=='overwrite')return {ok:false,cancelled:true};
      }
      const savedFingerprints=new Map(siblings.map(t=>[t.id,this.fingerprint(app,t)]));
      const savedBundleOrder=batch?siblings.map(t=>t.id).join('\0'):null;
      const payload=batch?this.workspaceDocument(app,siblings):this.serialize(app,tab);
      const targetFilePath=batch?(bundleTarget.filePath||null):(tab.filePath||null);
      const originalName=(batch?bundleTarget.fileName:tab.fileName)||app.io.sanitizeFilename(tab.state.root.text)+'.gk';
      const filename=saveAs&&/\.(neuromap|glk)$/i.test(originalName)?originalName.replace(/\.(neuromap|glk)$/i,'.gk'):originalName;
      if(window.neuromapDesktop){
        const wasInWorkspaceBundle=Boolean(saveAs&&app._workspaceBundle?.filePath&&tab.batchFile&&tab.filePath&&this.samePath(tab.filePath,app._workspaceBundle.filePath));
        const previousBundlePath=wasInWorkspaceBundle?app._workspaceBundle.filePath:null;
        const result=await window.neuromapDesktop.saveProject({json:NeuroMapSafeJSON.stringify(payload),filename,
          filePath:targetFilePath,saveAs:!!saveAs,
          xmindSheets:app.v6XMindSheets?.(tab)});
        if(!result||result.cancelled)return {ok:false,cancelled:true};
        // Never clear a dirty indicator if the user continued editing while saving.
        const savedXmindMulti=linked&&saveAs&&siblings.length>1;
        const group=((linked||batch)&&!saveAs)||savedXmindMulti?siblings:[tab];
        if(batch){
          for(const t of group){t.filePath=result.path;t.fileName=result.name;t.batchFile=true;t.originSheetCount=group.length;}
          const wbPath=app._workspaceBundle?.filePath;
          if(wbPath&&this.samePath(wbPath,targetFilePath||result.path)){
            app._workspaceBundle={filePath:result.path,fileName:result.name,originSheetCount:group.length};
            const currentOrder=this.bundleTabsFor(app,app._workspaceBundle,tab).map(t=>t.id).join('\0');
            if(currentOrder===savedBundleOrder)app._workspaceBundleDirty=false;
          }
        }else{
          tab.filePath=result.path;tab.fileName=result.name;
          if(saveAs){
            tab.batchFile=false;
            if(wasInWorkspaceBundle){
              const remaining=app.tabs.filter(t=>t!==tab&&t.batchFile&&t.filePath&&this.samePath(t.filePath,previousBundlePath));
              if(remaining.length){
                app._workspaceBundleDirty=true;
                for(const r of remaining)r.originSheetCount=remaining.length;
                if(app._workspaceBundle&&this.samePath(app._workspaceBundle.filePath,previousBundlePath)){
                  app._workspaceBundle.originSheetCount=remaining.length;
                }
              }
              else{app._workspaceBundle=null;app._workspaceBundleDirty=false;}
            }
          }
        }
        for(const t of group){
          t.state.isDirty=this.fingerprint(app,t)!==savedFingerprints.get(t.id);
        }
        if(typeof NeuroMapAtlasLibrary!=='undefined'&&typeof NeuroMapKnowledgeCore!=='undefined'){
          try{
            const byKey=new Map(NeuroMapAtlasLibrary.clean(app._nmAtlasArchive).map(d=>[d.key,d]));
            for(const t of group){
              const snap=NeuroMapAtlasLibrary.capture(t,NeuroMapKnowledgeCore,true);
              if(snap)byKey.set(snap.key,snap);
            }
            app._nmAtlasArchive=NeuroMapAtlasLibrary.clean([...byKey.values()].sort((a,b)=>b.updatedAt-a.updatedAt));
          }catch(_){}
        }
        app.renderTabBar();app.scheduleSave();
        return {ok:true,tabId:tab.id,name:result.name,path:result.path,batch};
      }
      // Browser fallback: the active tab can use its native file handle. Do not switch tabs.
      const json=NeuroMapSafeJSON.stringify(payload,2);
      if(typeof window.showSaveFilePicker==='function'){
        const wasInWorkspaceBundle=Boolean(saveAs&&app._workspaceBundle?.fileHandle&&tab.batchFile&&tab.fileHandle===app._workspaceBundle.fileHandle);
        const previousHandle=wasInWorkspaceBundle?app._workspaceBundle.fileHandle:null;
        let handle=!saveAs?(batch?bundleTarget.fileHandle:tab.fileHandle):null;
        if(!handle)handle=await showSaveFilePicker({suggestedName:filename,
          types:[{description:'Progetto Glauka',accept:{'application/json':['.gk','.glk','.neuromap','.json']}}]});
        const writer=await handle.createWritable();
        try{await writer.write(json);await writer.close();}catch(error){await writer.abort?.().catch(()=>{});throw error;}
        const group=(linked||batch)&&!saveAs?siblings:[tab];
        if(batch){
          for(const t of group){t.fileHandle=handle;t.fileName=handle.name||t.fileName||filename;t.batchFile=true;t.originSheetCount=group.length;}
          if(app._workspaceBundle&&(!app._workspaceBundle.fileHandle||app._workspaceBundle.fileHandle===bundleTarget.fileHandle||app._workspaceBundle.fileHandle===handle)){
            app._workspaceBundle={filePath:app._workspaceBundle.filePath||null,fileName:handle.name||app._workspaceBundle.fileName||filename,fileHandle:handle,originSheetCount:group.length};
            const currentOrder=this.bundleTabsFor(app,app._workspaceBundle,tab).map(t=>t.id).join('\0');
            if(currentOrder===savedBundleOrder)app._workspaceBundleDirty=false;
          }
        }else{
          tab.fileHandle=handle;
          if(saveAs){
            tab.batchFile=false;
            if(wasInWorkspaceBundle){
              const hasRemaining=app.tabs.some(t=>t!==tab&&t.batchFile&&t.fileHandle===previousHandle);
              if(hasRemaining)app._workspaceBundleDirty=true;
              else{app._workspaceBundle=null;app._workspaceBundleDirty=false;}
            }
          }
        }
        for(const t of group)t.state.isDirty=this.fingerprint(app,t)!==savedFingerprints.get(t.id);
      } else {
        app.io.triggerDownload(new Blob([json],{type:'application/json'}),filename);
        tab.state.isDirty=this.fingerprint(app,tab)!==savedFingerprints.get(tab.id);
      }
      app.renderTabBar();app.scheduleSave();
      return {ok:true,tabId:tab.id,name:filename,batch};
    }catch(error){
      if(error?.name==='AbortError')return {ok:false,cancelled:true};
      console.error('NeuroMap 6.14 save failure:',error);
      app.showToast('Impossibile salvare «'+tab.state.root.text+'»: '+error.message,'ERRORE');
      // Emergency workspace export only when saving service itself is unreachable.
      if(/non raggiungibile|Failed to fetch|NetworkError|fetch failed/i.test(String(error?.message))&&app.nmAsk){
        const action=await app.nmAsk({title:'Servizio di salvataggio non disponibile',
          message:'Il servizio sul PC non risponde. Nessuna scheda viene indicata come salvata; esporta subito un backup di tutte le schede in JSON.',
          choices:[{value:'cancel',text:'Resta nella mappa'},{value:'backup',text:'Esporta backup JSON',primary:true}]});
        if(action==='backup')app.io.exportBatchWorkspaceJSON();
      }
      return {ok:false,error};
    }
  },
  enqueue(app,job){
    app._nm614SavingCount=(app._nm614SavingCount||0)+1;
    const run=async()=>{try{return await job();}finally{app._nm614SavingCount=Math.max(0,(app._nm614SavingCount||1)-1);}};
    const tail=app._nm614Saving||Promise.resolve();
    const next=tail.then(run,run);
    app._nm614Saving=next.catch(()=>{});
    return next;
  },
  prepareSave(app){
    try{app.closeEditor(true);app.saveActiveTabSnapshot();return true;}
    catch(error){
      console.error('NeuroMap save preparation failed:',error);
      app.showToast('Impossibile preparare il salvataggio: '+error.message,'ERRORE');
      return false;
    }
  },
  async saveOne(app,saveAs=false){
    if(!this.prepareSave(app))return false;
    const id=app.activeTabId;
    const result=await this.enqueue(app,()=>this.performSave(app,app.tabs.find(t=>t.id===id),saveAs));
    if(result.ok)app.showToast('Scheda salvata: '+result.name,'SALVATO');
    return !!result.ok;
  },
  async saveAll(app){
    if(!this.prepareSave(app))return false;
    if(!app.tabs.length)return false;
    const ids=app.tabs.map(t=>t.id);
    return this.enqueue(app,async()=>{
      let ok=0,failed=0,cancelled=false;
      const savedXmind=new Set(),savedBatch=new Set();
      for(const id of ids){
        const tab=app.tabs.find(t=>t.id===id);if(!tab)continue;
        if(tab.filePath&&/\.xmind$/i.test(tab.filePath)&&savedXmind.has(this.pathKey(tab.filePath))){ok++;continue;}
        const bundleTarget=this.resolveBundleTarget(app,tab,false);
        const batchKey=bundleTarget?.filePath?this.pathKey(bundleTarget.filePath):(bundleTarget?.fileHandle||null);
        if(batchKey&&savedBatch.has(batchKey)){ok++;continue;}
        const result=await this.performSave(app,tab,false);
        if(result.cancelled){cancelled=true;break;}
        if(result.ok){
          ok++;
          if(bundleTarget){
            if(batchKey)savedBatch.add(batchKey);
            if(result.path)savedBatch.add(this.pathKey(result.path));
          }
          if(tab.filePath&&/\.xmind$/i.test(tab.filePath))savedXmind.add(this.pathKey(tab.filePath));
        }
        else failed++;
      }
      app.renderTabBar();
      app.showToast(`Salvataggio schede: ${ok}/${ids.length} riuscito${failed?' · '+failed+' errori':''}${cancelled?' · interrotto':''}`,
        failed?'ERRORE':cancelled?'INTERROTTO':'SALVA TUTTE');
      return !failed&&!cancelled&&ok===ids.length;
    });
  },
  async saveAllInOne(app){
    if(!this.prepareSave(app))return false;
    if(!app.tabs.length)return false;
    const ids=app.tabs.map(t=>t.id);
    return this.enqueue(app,async()=>{
      const tabs=ids.map(id=>app.tabs.find(t=>t.id===id)).filter(t=>t?.state?.root);
      if(!tabs.length)return false;
      const savedFingerprints=new Map(tabs.map(t=>[t.id,this.fingerprint(app,t)]));
      const savedOrder=tabs.map(t=>t.id).join('\0');
      const payload=this.workspaceDocument(app,tabs);
      const filename='Glauka-mappe.gk';
      try{
        if(window.neuromapDesktop){
          const result=await window.neuromapDesktop.saveProject({json:NeuroMapSafeJSON.stringify(payload),filename,filePath:null,saveAs:true});
          if(!result||result.cancelled)return false;
          for(const t of tabs){
            t.filePath=result.path;t.fileName=result.name;t.batchFile=true;t.originSheetCount=tabs.length;
            t.state.isDirty=this.fingerprint(app,t)!==savedFingerprints.get(t.id);
          }
          app._workspaceBundle={filePath:result.path,fileName:result.name,originSheetCount:tabs.length};
          app._workspaceBundleDirty=app.tabs.filter(t=>t?.state?.root).map(t=>t.id).join('\0')!==savedOrder;
          app.renderTabBar();app.scheduleSave();
          app.showToast('Tutte le schede sono in un unico file: '+result.name,'SALVATO');
          return true;
        }
        const json=NeuroMapSafeJSON.stringify(payload,2);
        if(typeof window.showSaveFilePicker==='function'){
          const handle=await showSaveFilePicker({suggestedName:filename,types:[{description:'Progetto Glauka',accept:{'application/json':['.gk','.glk']}}]});
          const writer=await handle.createWritable();
          try{await writer.write(json);await writer.close();}catch(error){await writer.abort?.().catch(()=>{});throw error;}
          for(const t of tabs){
            t.fileHandle=handle;t.batchFile=true;t.fileName=handle.name||filename;t.originSheetCount=tabs.length;
            t.state.isDirty=this.fingerprint(app,t)!==savedFingerprints.get(t.id);
          }
          app._workspaceBundle={filePath:null,fileName:handle.name||filename,fileHandle:handle,originSheetCount:tabs.length};
          app._workspaceBundleDirty=app.tabs.filter(t=>t?.state?.root).map(t=>t.id).join('\0')!==savedOrder;
        }else{
          const dlOk=await app.io.triggerDownload(new Blob([json],{type:'application/json'}),filename);
          if(dlOk===false)return false;
          for(const t of tabs){t.state.isDirty=this.fingerprint(app,t)!==savedFingerprints.get(t.id);}
        }
        app.renderTabBar();app.scheduleSave();
        app.showToast('Tutte le schede sono in un unico file .gk','SALVATO');
        return true;
      }catch(error){
        if(error?.name==='AbortError')return false;
        app.showToast('Impossibile salvare il file unico: '+error.message,'ERRORE');
        return false;
      }
    });
  },
  mountDock(){
    const chrome=document.querySelector('.top-chrome'),bar=document.querySelector('.topbar.nm-ribbon');
    const actions=bar?.querySelector('.nm-status-actions'),strip=actions?.querySelector('.v4-toolstrip');
    const style=document.getElementById('btn-toggle-inspector');
    if(!chrome||!actions||!strip||!style||document.getElementById('nm614-right-dock'))return;
    const dock=document.createElement('nav');dock.id='nm614-right-dock';
    dock.setAttribute('aria-label','Strumenti rapidi Glauka');
    const fly=document.createElement('section');fly.id='nm614-navigation-flyout';fly.hidden=true;
    // Give the flyout a real first-frame anchor.  Without this, the fallback
    // CSS top (102px) can be painted once before the toolbar measurement is
    // available, making the compass menu visibly jump when opened.
    const initialDockTop=Math.max(72,Math.ceil(chrome.getBoundingClientRect().bottom)+11);
    document.documentElement.style.setProperty('--nm614-dock-top',initialDockTop+'px');
    fly.style.visibility='hidden';
    fly.setAttribute('aria-label','Navigazione della mappa');
    const flyTitle=document.createElement('div');flyTitle.className='nm614-fly-title';
    const flyCaption=document.createElement('strong');flyCaption.textContent='Esplora la mappa';flyTitle.append(flyCaption);
    const close=document.createElement('button');close.type='button';close.textContent='×';close.title='Chiudi navigazione';
    close.addEventListener('click',()=>open(false));flyTitle.append(close);fly.append(flyTitle);
    const navRow=document.createElement('div');navRow.className='nm614-fly-buttons';
    for(const id of ['nm67-prev-main','nm67-next-main']){const b=document.getElementById(id);if(b)navRow.append(b);}
    const hint=document.createElement('p');hint.className='nm614-nav-hint';hint.textContent='Passa da un concetto all’altro e centralo sullo schermo.';fly.append(hint,navRow);
    for(const selector of ['.nm69-nav-level','.nm612-nav-order']){
      const el=strip.querySelector(selector);if(el)fly.append(el);
    }
    const toggle=document.createElement('button');toggle.id='nm614-open-navigation';toggle.type='button';
    toggle.innerHTML='<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M16 8 L14 14 L8 16 L10 10 Z"/><path d="M12 2 V4 M22 12 H20 M12 22 V20 M2 12 H4"/></svg>';toggle.title='Navigazione: rami, livelli e ordine';toggle.setAttribute('aria-label','Apri navigazione rami');
    toggle.setAttribute('aria-expanded','false');
    const open=shown=>{fly.hidden=!shown;toggle.setAttribute('aria-expanded',String(shown));};
    toggle.addEventListener('click',()=>open(fly.hidden));
    fly.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();open(false);toggle.focus();}e.stopPropagation();});
    const spotlight=document.getElementById('btn-spotlight');if(spotlight)dock.append(spotlight);
    dock.append(toggle);
    for(const id of ['btn-flashcards','nm62-toolbar-assets','btn-illustrate','btn-ai-settings']){
      const b=document.getElementById(id);if(b)dock.append(b);
    }
    dock.append(style);document.body.append(dock,fly);
    document.addEventListener('pointerdown',e=>{if(!fly.hidden&&!fly.contains(e.target)&&!toggle.contains(e.target))open(false);});
    document.addEventListener('keydown',e=>{
  if(e.target?.closest?.('.nm-creative-shade,#nm-drawing-toolbar,#nm-ai-studio'))return;if(e.key==='Escape'&&!fly.hidden)open(false);});
    let appliedDockTop=initialDockTop;
    const position=()=>{
      if(!fly.hidden)return;
      const y=Math.max(72,Math.ceil(chrome.getBoundingClientRect().bottom)+11);
      // Ignore a one-pixel toolbar flicker. Opening the compass must not
      // move the menu; a real toolbar resize still updates the anchor.
      if(Math.abs(y-appliedDockTop)>=8){
        appliedDockTop=y;
        document.documentElement.style.setProperty('--nm614-dock-top',y+'px');
      }
      fly.style.visibility='visible';};
    position();window.addEventListener('resize',position);
    new ResizeObserver(position).observe(chrome);
  }
};
NeuroMapApp.prototype.saveActiveTabSafe=function(saveAs=false){return NM614.saveOne(this,saveAs);};
NeuroMapApp.prototype.saveAllTabs=function(){return NM614.saveAll(this);};
NeuroMapApp.prototype.saveAllInOneFile=function(){return NM614.saveAllInOne(this);};
function nm614MountBatchSave(){
  const anchor=document.getElementById('menu-save-all-tabs');
  if(!anchor||document.getElementById('menu-save-workspace'))return;
  const button=document.createElement('button');
  button.id='menu-save-workspace';button.type='button';button.className='dropdown-item';
  const label=document.createElement('span');
  label.dataset.it='Salva tutto in un unico file (.gk)…';
  label.dataset.en='Save everything in one file (.gk)…';
  label.setAttribute('data-glauka-ui-pair','');
  label.textContent=globalThis.GlaukaI18n?.pair?.(label.dataset.it,label.dataset.en)||label.dataset.it;
  button.append(label);
  button.addEventListener('click',()=>{window.neuroMapApp?.hideMenus?.();window.neuroMapApp?.saveAllInOneFile?.();});
  anchor.after(button);
}
function nm614ScheduleBatchSave(){
  if(typeof document==='undefined')return;
  const run=()=>setTimeout(nm614MountBatchSave);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);
  else run();
}
nm614ScheduleBatchSave();
NeuroMapApp.prototype.saveToFile=function(as=false){return as?this.saveAllTabs():this.saveActiveTabSafe(false);};
MindMapIOManager.prototype.saveProjectFile=function(as=false){return NM614.saveOne(this.app,as);};
// Stop legacy listeners from mapping Ctrl+Shift+S to Save As.
const nm614OriginalExec=nm66ExecuteShortcut;
nm66ExecuteShortcut=function(app,action,event){
  if(action==='saveAs'){app.saveAllTabs();return true;}
  return nm614OriginalExec(app,action,event);
};
const nm614SaveAction=NM66_ACTIONS.find(x=>x.id==='saveAs');
if(nm614SaveAction)nm614SaveAction.label='Salva tutte le schede';
