    NeuroMapApp.prototype.v6XMindSheets=function(tab){
      const related=tab?.filePath&&String(tab.fileName||'').toLowerCase().endsWith('.xmind')
        ?this.tabs.filter(t=>t.filePath===tab.filePath):[tab];
      this.saveActiveTabSnapshot();
      return related.filter(t=>t?.state?.root).sort((a,b)=>(a.originSheetIndex??0)-(b.originSheetIndex??0))
        .map(t=>({title:t.state.root.text,root:MindMapStateMachine.cloneTree(t.state.root),
          images:MindMapStateMachine.cloneImages(t.state.images),
          relationships:MindMapStateMachine.cloneRelationships(t.state.relationships),
          thresholdY:t.state.thresholdY,balanceBias:t.state.balanceBias??50,compactness:t.state.compactness??100,branchGapX:nm68ClampGap(t.state.branchGapX),rootBranchGap:(typeof nmClampRootBranchGap==='function'?nmClampRootBranchGap(t.state.rootBranchGap):(t.state.rootBranchGap!=null&&Number.isFinite(+t.state.rootBranchGap)?Math.round(Math.max(0,Math.min(48,+t.state.rootBranchGap))):14)),strokeScale:t.state.strokeScale,activeThemeId:t.state.activeThemeId,
          typographyPreset:t.state.typographyPreset,typographyScale:t.state.typographyScale,
          branchStyle:t.state.branchStyle||'neon',defaultLabelWrapChars:t.state.defaultLabelWrapChars||nm64PreferredWrap(),wrapCustom:!!t.state.wrapCustom,
          studyCards:this.getStudyCardsForTab?.(t.id)||[],
          learningAttempts:typeof NeuroMapLearningCore==='undefined'?[]:NeuroMapLearningCore.cleanAttempts(this.learningAttempts).filter(a=>a.tabId===t.id),
          learningPlan:typeof NeuroMapAdaptiveCore==='undefined'?null:NeuroMapAdaptiveCore.cleanPlans(this.learningPlans).find(p=>p.tabId===t.id)||null}));
    };
    NeuroMapApp.prototype.v6SetOrigin=function(origin,before,replaceTab,importedTabIds,deferRefresh=false,options={}){
      if(!origin?.path)return [];
      const created=this.tabs.filter(t=>!before.has(t.id));
      const targets=Array.isArray(importedTabIds)?importedTabIds.map(id=>this.tabs.find(t=>t.id===id)).filter(Boolean):(created.length?created:[this.tabs.find(t=>t.id===(replaceTab||this.activeTabId))].filter(Boolean));
      targets.forEach((t,i)=>{t.filePath=origin.path;t.fileName=origin.filename;t.originSheetIndex=i;t.originSheetCount=targets.length;});
      if(options?.linkWorkspaceBundle!==false&&targets.length&&targets.every(t=>t.batchFile)&&this.isBatchContainerPath?.(origin.path)){
        const hasOther=Boolean(this._workspaceBundle?.filePath&&!this.sameBundlePath?.(this._workspaceBundle.filePath,origin.path))||this.tabs.some(t=>!targets.includes(t)&&Boolean(t.filePath)&&!this.sameBundlePath?.(t.filePath,origin.path));
        if(!hasOther)this.setWorkspaceBundle?.({filePath:origin.path,fileName:origin.filename,originSheetCount:targets.length},false);
      }
      // Reopen with the last saved workspace presentation; never mutate the file's nodes.
      if(typeof NeuroMapAtlasLibrary!=='undefined'){
        const archived=new Map((this._nmViewWorkspaceArchive||[]).map(item=>[NeuroMapAtlasLibrary.keyFor(item),item.viewWorkspace]));
        for(const tab of targets){
          const saved=archived.get(NeuroMapAtlasLibrary.keyFor(tab));
          if(saved)tab.viewWorkspace=JSON.parse(JSON.stringify(saved));
        }
      }
      window.NeuroMapLinkedViews?.restoreFromTab?.(this,true);
      // The imported bytes came from an existing file: index that initial,
      // unmodified projection even though import marks its tab dirty.
      if(typeof NeuroMapAtlasLibrary!=='undefined'&&typeof NeuroMapKnowledgeCore!=='undefined'){
        const byKey=new Map(NeuroMapAtlasLibrary.clean(this._nmAtlasArchive).map(d=>[d.key,d]));
        for(const t of targets){if(t.state.undoStack.length||t.state.redoStack.length)continue;const s=NeuroMapAtlasLibrary.capture(t,NeuroMapKnowledgeCore,true);
          if(s)byKey.set(s.key,s);}
        this._nmAtlasArchive=NeuroMapAtlasLibrary.clean([...byKey.values()].sort((a,b)=>b.updatedAt-a.updatedAt));
      }
      if(!deferRefresh){this.renderTabBar();this.scheduleSave();}
      return targets;
    };
    // Import preparation can overlap; only this queue may mutate live tabs.
    NeuroMapApp.prototype.v6ImportNative=function(payload,newTab=true,context={}){
      if(!newTab)context={...context,targetTabId:context.targetTabId||this.activeTabId};
      const pending=(this._nmNativeImportTail||Promise.resolve()).then(()=>this.v6ApplyNative(payload,newTab,context));
      this._nmNativeImportTail=pending.catch(()=>{});return pending;
    };
    NeuroMapApp.prototype.v6ApplyNative=async function(payload,newTab=true,context={}){
      const outcome=context.outcome||{};
      const normalized=p=>window.GlaukaNativeOpen?.pathKey(p)||(()=>{const value=String(p||'').replace(/\\/g,'/');return /^[a-z]:\//i.test(value)||value.startsWith('//')?value.toLowerCase():value;})();
      if(newTab&&payload?.path){
        const existing=this.tabs.find(t=>t.filePath&&normalized(t.filePath)===normalized(payload.path));
        if(existing){
          if(!context.deferDuplicateActivation)this.activateTab(existing.id);
          if(!context.quiet)this.showToast('Progetto già aperto · '+existing.title,'FILE');
          Object.assign(outcome,{status:'ignored',code:'duplicate',tabId:existing.id});return true;
        }
      }
      if(!payload?.bytes)throw Error('Documento vuoto o non leggibile');
      const before=new Set(this.tabs.map(t=>t.id)),previous=newTab?this.activeTabId:context.targetTabId,created=[];
      const original=this.tabs.find(t=>t.id===previous),originalState=original?.state;
      if(!newTab&&!original)throw Error('La scheda da sostituire non è più aperta.');
      const originalView=original?.viewWorkspace,originalCamera=original?.camera,originalTitle=original?.title;
      const bytes=payload.bytes;
      const ext=String(payload.filename||'').split('.').pop().toLowerCase();
      let preparedHierarchy=payload.preparedHierarchy;
      if(!preparedHierarchy&&!payload.preparedArchive&&typeof this.parseTextHierarchy==='function'&&['gk','glk','neuromap','json'].includes(ext)){
        preparedHierarchy=this.parseTextHierarchy(new TextDecoder().decode(bytes),ext);
      }
      const preExistingTabs=[...this.tabs];
      const isPlaceholderOnly=Boolean(this._nmHomePlaceholder&&preExistingTabs.length===1&&!preExistingTabs[0].filePath&&!preExistingTabs[0].state?.isDirty);
      const isMultiBatch=Boolean(preparedHierarchy?.batch===true&&payload?.path&&this.isBatchContainerPath?.(payload.path));
      let isMultiXmind=false;
      if(ext==='xmind'&&payload?.path&&!context.forceCurrentWindow&&!isPlaceholderOnly&&typeof window.neuromapDesktop?.openInNewWindow==='function'){
        try{
          const archive=payload.preparedArchive||(await this.io?.parseZipArchiveInMemory?.(bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?bytes.buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
          if(archive){
            payload.preparedArchive=archive;
            if(archive.nativeWorkspaceText){
              const ws=JSON.parse(archive.nativeWorkspaceText||'{}');
              if(Array.isArray(ws.tabs)&&ws.tabs.length>1)isMultiXmind=true;
            }else if(archive.contentJsonText){
              const cj=JSON.parse(archive.contentJsonText||'[]');
              if(Array.isArray(cj)&&cj.length>1)isMultiXmind=true;
            }else if(archive.contentXmlText){
              const doc=new DOMParser().parseFromString(archive.contentXmlText,'text/xml');
              if(doc.querySelectorAll('sheet').length>1)isMultiXmind=true;
            }
          }
        }catch{}
      }
      const hasOtherAnyTabs=preExistingTabs.some(t=>!t.filePath||!this.sameBundlePath?.(t.filePath,payload.path));
      if(newTab&&!context.forceCurrentWindow&&(isMultiBatch||isMultiXmind)&&!isPlaceholderOnly&&hasOtherAnyTabs&&typeof window.neuromapDesktop?.openInNewWindow==='function'){
        await window.neuromapDesktop.openInNewWindow(payload.path);
        const en=document.documentElement?.lang==='en';
        this.showToast(
          en?`Opened in a new window: ${payload.filename||''}`:`Aperto in una nuova finestra: ${payload.filename||''}`,
          en?'NEW WINDOW':'NUOVA FINESTRA'
        );
        Object.assign(outcome,{status:'opened',openedInNewWindow:true});
        return true;
      }
      let bundleLinkMode=null;
      if(newTab&&isMultiBatch){
        const hasOtherSavedFiles=Boolean(this._workspaceBundle?.filePath&&!this.sameBundlePath?.(this._workspaceBundle.filePath,payload.path))||preExistingTabs.some(t=>Boolean(t.filePath)&&!this.sameBundlePath?.(t.filePath,payload.path));
        if(hasOtherSavedFiles&&typeof this.nmAsk==='function'){
          const en=document.documentElement.lang==='en';
          const choice=await this.nmAsk({
            title:globalThis.GlaukaI18n?.pair('Aprire il file multi-scheda come workspace?','Open multi-tab file as workspace?')??(en?'Open multi-tab file as workspace?':'Aprire il file multi-scheda come workspace?'),
            message:globalThis.GlaukaI18n?.pair('Ci sono già altri file aperti in questa finestra. Vuoi sostituire lo workspace corrente collegandolo a questo file, oppure aggiungere le schede senza collegare la finestra?','Other files are already open in this window. Do you want to replace the current workspace and link it to this file, or add the tabs without linking the window?')??(en?'Other files are already open in this window. Do you want to replace the current workspace and link it to this file, or add the tabs without linking the window?':'Ci sono già altri file aperti in questa finestra. Vuoi sostituire lo workspace corrente collegandolo a questo file, oppure aggiungere le schede senza collegare la finestra?'),
            choices:[
              {value:'replace',text:globalThis.GlaukaI18n?.pair('Sostituisci workspace','Replace workspace')??(en?'Replace workspace':'Sostituisci workspace'),primary:true},
              {value:'append',text:globalThis.GlaukaI18n?.pair('Aggiungi senza collegare','Add without linking')??(en?'Add without linking':'Aggiungi senza collegare')},
              {value:'cancel',text:globalThis.GlaukaI18n?.pair('Annulla','Cancel')??(en?'Cancel':'Annulla')}
            ]
          });
          if(choice==='cancel'||choice!=='replace'&&choice!=='append'){
            Object.assign(outcome,{status:'ignored',code:'cancelled'});return false;
          }
          if(choice==='replace'){
            if(this._workspaceBundleDirty||preExistingTabs.some(t=>t.state?.isDirty)){
              const dirtyChoice=await this.nmAsk({
                title:globalThis.GlaukaI18n?.pair('Salvare le modifiche correnti prima di sostituire lo workspace?','Save current changes before replacing the workspace?')??(en?'Save current changes before replacing the workspace?':'Salvare le modifiche correnti prima di sostituire lo workspace?'),
                message:globalThis.GlaukaI18n?.pair('Ci sono modifiche non salvate. «Non salvare» scarta le modifiche in memoria senza toccare i file originali.','There are unsaved changes. “Don’t Save” discards in-memory changes without touching original files.')??(en?'There are unsaved changes. “Don’t Save” discards in-memory changes without touching original files.':'Ci sono modifiche non salvate. «Non salvare» scarta le modifiche in memoria senza toccare i file originali.'),
                choices:[
                  {value:'save',text:globalThis.GlaukaI18n?.pair('Salva','Save')??(en?'Save':'Salva'),primary:true},
                  {value:'discard',text:globalThis.GlaukaI18n?.pair('Non salvare','Don’t Save')??(en?'Don’t Save':'Non salvare'),danger:true},
                  {value:'cancel',text:globalThis.GlaukaI18n?.pair('Annulla','Cancel')??(en?'Cancel':'Annulla')}
                ]
              });
              if(dirtyChoice==='cancel'||(dirtyChoice!=='save'&&dirtyChoice!=='discard')){
                Object.assign(outcome,{status:'ignored',code:'cancelled'});return false;
              }
              if(dirtyChoice==='save'){
                const saved=await this.saveAllTabs?.();
                if(!saved||this._workspaceBundleDirty||this.tabs.some(t=>t.state?.isDirty)){
                  Object.assign(outcome,{status:'ignored',code:'cancelled'});return false;
                }
              }
            }
            bundleLinkMode='replace';
          }else{
            bundleLinkMode='append-unlinked';
          }
        }else if(isPlaceholderOnly){
          bundleLinkMode='replace';
        }else{
          bundleLinkMode='link';
        }
      }
      // File-like read-only adapter avoids a second full-size File/Blob copy.
      const file={name:payload.filename||'Mappa.gk',size:bytes.byteLength,
        text:async()=>new TextDecoder().decode(bytes),
        arrayBuffer:async()=>bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?bytes.buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
      try{
        const imported=await this.importFiles([file],newTab,{throwOnError:true,quiet:!!context.quiet,nativeOpen:true,targetTabId:previous,
          preparedHierarchy,preparedArchive:payload.preparedArchive,
          onImportTab:tab=>created.push(tab.id)});
        if(!(imported>0)){Object.assign(outcome,{status:'ignored',code:'cancelled'});return false;}
        if(bundleLinkMode==='replace'){
          const replacedTabs=preExistingTabs.filter(t=>this.tabs.includes(t)&&!created.includes(t.id));
          if(replacedTabs.length){
            const isPlaceholder=replacedTabs.length===1&&!replacedTabs[0].filePath&&!replacedTabs[0].state?.isDirty&&!replacedTabs[0].state?.undoStack?.length;
            if(!isPlaceholder){
              if(typeof NeuroMapAtlasLibrary!=='undefined'&&typeof NeuroMapKnowledgeCore!=='undefined'){
                this._nmAtlasArchive=NeuroMapAtlasLibrary.update(this._nmAtlasArchive,replacedTabs,NeuroMapKnowledgeCore);
              }
              this._nmViewWorkspaceArchive=nmArchiveViewWorkspaces(this._nmViewWorkspaceArchive,replacedTabs);
            }
            const replacedIds=new Set(replacedTabs.map(t=>t.id));
            const candidates=replacedTabs.flatMap(t=>Array.isArray(t.state?.images)?t.state.images.map(img=>img?.src).filter(src=>typeof src==='string'):[]);
            this.tabs=this.tabs.filter(t=>!replacedIds.has(t.id));
            this.studyCards=(this.studyCards||[]).filter(c=>!replacedIds.has(c.sourceTabId));
            this.learningAttempts=(this.learningAttempts||[]).filter(a=>!replacedIds.has(a.tabId));
            this.learningPlans=(this.learningPlans||[]).filter(p=>!replacedIds.has(p.tabId));
            if(candidates.length&&this.renderer?.releaseClosedRasterImages){
              const retained=new Set();
              for(const t of this.tabs)for(const img of t.state?.images||[])if(img?.src)retained.add(img.src);
              this.renderer.releaseClosedRasterImages(candidates,retained);
            }
          }
        }
        const linkWorkspaceBundle=bundleLinkMode!=='append-unlinked';
        this.v6SetOrigin(payload,before,previous,created.length?created:undefined,false,{linkWorkspaceBundle});
        if(bundleLinkMode==='replace'||bundleLinkMode==='link'){
          this.setWorkspaceBundle?.({filePath:payload.path,fileName:payload.filename,originSheetCount:created.length||this.tabs.length},false);
        }
        if(bundleLinkMode==='replace')this.renderTabBar();
        Object.assign(outcome,{status:'opened',tabId:this.activeTabId,pathWarning:!!payload.pathWarning});return true;
      }catch(error){
        // Remove only tabs created by this import, never tabs the user created
        // while a read/dialog was pending. Original files are never written.
        if(created.length){
          const owned=new Set(created.filter(id=>!before.has(id)));this.tabs=this.tabs.filter(t=>!owned.has(t.id));
          this.studyCards=(this.studyCards||[]).filter(c=>!owned.has(c.sourceTabId));
          this.learningAttempts=(this.learningAttempts||[]).filter(c=>!owned.has(c.tabId));
          this.learningPlans=(this.learningPlans||[]).filter(c=>!owned.has(c.tabId));
          if(owned.has(this.activeTabId)){const target=this.tabs.find(t=>t.id===previous)||this.tabs.at(-1);if(target)this.activateTab(target.id);}
        }
        if(!newTab&&original&&original.state!==originalState){
          Object.assign(original,{state:originalState,viewWorkspace:originalView,camera:originalCamera,title:originalTitle});
          if(this.activeTabId===previous){this.state=originalState;this.renderer.state=originalState;this.recalculateAndRender();this.renderTabBar();}
        }
        throw error;
      }
    };
    NeuroMapApp.prototype.v6ReportNativeOpen=function(report){
      const core=window.GlaukaNativeOpen;if(!core)return;
      this._nmLastNativeOpenReport=report;
      const last=report.entries.filter(e=>e.status!=='failed'&&e.tabId).at(-1);
      if(last&&last.tabId!==this.activeTabId)this.activateTab(last.tabId);
      const locale=globalThis.GlaukaI18n?.locale?.()||'it',title=core.labels(locale).title;
      this.showToast(core.summary(report,locale),title);
      if(report.failed||report.entries.some(e=>e.pathWarning)||report.backupProtected===false){
        const signature=report.source==='external'?report.entries.map(e=>[e.deliveryId,e.status,e.code,e.message].join(':')).join('|'):null;
        const seen=this._nmNativeReportSeen||(this._nmNativeReportSeen=new Set());
        if(signature&&seen.has(signature))return;
        if(signature){seen.add(signature);if(seen.size>64)seen.delete(seen.values().next().value);}
        (this._nmNativeReportQueue||(this._nmNativeReportQueue=[])).push(report);
        this.v6ShowNextNativeReport();
      }
    };
    NeuroMapApp.prototype.v6ShowNextNativeReport=function(){
      if(this._nmNativeReportActive||!this._nmNativeReportQueue?.length)return;
      const overlay=document.getElementById('nm-decision-overlay');
      if(overlay&&!overlay.classList.contains('hidden')){
        if(!this._nmNativeReportObserver){
          this._nmNativeReportObserver=new MutationObserver(()=>{if(overlay.classList.contains('hidden')){this._nmNativeReportObserver.disconnect();this._nmNativeReportObserver=null;this.v6ShowNextNativeReport();}});
          this._nmNativeReportObserver.observe(overlay,{attributes:true,attributeFilter:['class']});
        }
        return;
      }
      const report=this._nmNativeReportQueue.shift(),core=window.GlaukaNativeOpen,locale=globalThis.GlaukaI18n?.locale?.()||'it';
      const backupWarning=report.backupProtected===false?(globalThis.GlaukaI18n?.translate('Autosalvataggio su disco non riuscito: esporta un backup JSON')||'Autosalvataggio su disco non riuscito: esporta un backup JSON'):'';
      this._nmNativeReportActive=true;
      Promise.resolve(this.nmAsk({title:core.labels(locale).title,message:core.summary(report,locale)+'\n\n'+core.details(report,locale)+(backupWarning?'\n'+backupWarning:''),choices:[{value:'close',text:globalThis.GlaukaI18n?.pair('Chiudi','Close')||'Close',primary:true}]})).finally(()=>{this._nmNativeReportActive=false;this.v6ShowNextNativeReport();});
    };
    NeuroMapApp.prototype.v6ImportNativeBatch=async function(files){
      const core=window.GlaukaNativeOpen;
      this.closeEditor(true);
      // Preserve the pre-existing unsaved workspace before adding documents.
      // A preferences/disk failure still allows a readable file to open, with
      // an explicit backup warning in the final report.
      // An all-duplicate/error selection cannot add or replace maps. Serializing
      // its entire existing workspace is expensive and protects no import.
      const backupRequired=files.some(file=>!file.error&&!file.ignored&&!(file.path&&this.tabs.some(tab=>tab.filePath&&core.pathKey(tab.filePath)===core.pathKey(file.path))));
      let backupProtected;
      if(backupRequired){backupProtected=false;try{backupProtected=(await this.persistWorkspace())===true;}catch(error){console.warn('Pre-import recovery copy:',error);}}
      const result=await core.run(files,{
        load:async file=>{
          if(file.path&&this.tabs.some(t=>t.filePath&&core.pathKey(t.filePath)===core.pathKey(file.path)))return file;
          const loaded=file.read?await file.read():file;
          if(loaded.bytes){
            const ext=(loaded.filename||'').split('.').pop().toLowerCase();
            if(ext==='xmind')loaded.preparedArchive=await this.io.parseZipArchiveInMemory(loaded.bytes.byteOffset===0&&loaded.bytes.byteLength===loaded.bytes.buffer.byteLength?loaded.bytes.buffer:loaded.bytes.buffer.slice(loaded.bytes.byteOffset,loaded.bytes.byteOffset+loaded.bytes.byteLength));
            else if(['gk','glk','neuromap','json'].includes(ext))loaded.preparedHierarchy=this.parseTextHierarchy(new TextDecoder().decode(loaded.bytes),ext);
          }
          return loaded;
        },
        apply:async payload=>{const outcome={};await this.v6ImportNative(payload,true,{quiet:true,deferDuplicateActivation:true,outcome});return outcome;},
        onProgress:(report,entry)=>{this.showToast(report.entries.length+'/'+files.length+' · '+entry.filename,'IMPORT');}
      });
      if(backupRequired)result.backupProtected=backupProtected;
      this.v6ReportNativeOpen(result);return result;
    };
    // Match the state updates to the selection, without N history snapshots.
