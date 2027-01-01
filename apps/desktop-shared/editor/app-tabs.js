      addTab(state, title = null, makeActive = true) {
        const maxTabs = globalThis.GlaukaNativeOpen?.MAX_TABS || 100;
        if (this.tabs.length >= maxTabs) {
          this.showToast?.(`Limite massimo di ${maxTabs} schede raggiunto: chiudine qualcuna prima di aprirne altre.`, 'ATTENZIONE');
          return null;
        }
        // Any explicit tab creation makes the first-run placeholder ineligible.
        this._nmHomePlaceholder=false;
        const tab = { id: 'tab_' + this.state.generateId(), state,
          title: title || state.root?.text || 'Mappa', camera: null,viewWorkspace:nmCleanViewWorkspace(null) };
        this.tabs.push(tab);
        if (makeActive) this.activateTab(tab.id, false);
        return tab;
      }
      saveActiveTabSnapshot() {
        const t = this.tabs.find(t => t.id === this.activeTabId);
        if (t) {
          // Replacing the actual project in a tab must never inherit the
          // previous project's remembered presentation/camera positions.
          if(t.state!==this.state)t.viewWorkspace=nmCleanViewWorkspace(null);
          t.state = this.state;
          t.title = this.state.root?.text || 'Mappa';
          t.camera = { ...this.renderer.camera };
        }
      }
      activateTab(id, fit = false) {
        if (this.activeTabId === id && !fit) return;
        this.closeEditor(true);
        this.saveActiveTabSnapshot();
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return;
        this.activeTabId = tab.id;
        this.state = tab.state;
        nm64ApplyWrapPreference(this.state);
        this.renderer.state = this.state;
        if (tab.camera) this.renderer.camera = { ...tab.camera };
        this.recalculateAndRender();
        if (fit || !tab.camera) this.fitToScreen();
        this.renderTabBar();
        this.aiStudio?.onActiveTabChanged?.();
      }
      renderTabBar() {
        this.saveActiveTabSnapshot();
        const host = document.getElementById('tabs-list');
        host.replaceChildren();
        for (const tab of this.tabs) {
          const b = document.createElement('div');
          b.className = 'tab-item' + (tab.id === this.activeTabId ? ' active' : '');
          b.title = tab.title;
          const text = document.createElement('span');
          text.className = 'tab-title';
          text.textContent = tab.title + (tab.state.isDirty ? ' •' : '');
          b.appendChild(text);
          b.addEventListener('click', () => this.activateTab(tab.id));
          b.addEventListener('auxclick', e => {if(e.button===1){e.preventDefault();e.stopPropagation();this.closeTab(tab.id);}});
          b.addEventListener('pointerdown',e=>{if(e.button===1){e.preventDefault();e.stopPropagation();}},true);
          const close = document.createElement('button');
          close.className = 'tab-close-btn'; close.type = 'button'; close.textContent = '×';
          close.setAttribute('aria-label', globalThis.GlaukaI18n?.translate('Chiudi scheda') || 'Chiudi scheda');
          close.title = close.getAttribute('aria-label');
          close.addEventListener('click', e => { e.stopPropagation(); this.closeTab(tab.id); });
          b.appendChild(close);
          host.appendChild(b);
        }
      }
      isBatchContainerPath(filePath) {
        return /\.(?:gk|glk)$/i.test(String(filePath || ''));
      }
      normalizeBundlePath(filePath) {
        if (globalThis.GlaukaNativeOpen?.pathKey) return globalThis.GlaukaNativeOpen.pathKey(filePath);
        const value = String(filePath || '').replace(/\\/g, '/');
        return /^[a-z]:\//i.test(value) || value.startsWith('//') ? value.toLowerCase() : value;
      }
      sameBundlePath(a, b) {
        return Boolean(a && b && this.normalizeBundlePath(a) === this.normalizeBundlePath(b));
      }
      isTabInWorkspaceBundle(tab) {
        const wb = this._workspaceBundle;
        if (!wb || !tab) return false;
        if (wb.filePath) return Boolean(tab.batchFile && tab.filePath && this.sameBundlePath(tab.filePath, wb.filePath));
        if (wb.fileHandle) return Boolean(tab.batchFile && tab.fileHandle === wb.fileHandle);
        return false;
      }
      attachTabToWorkspaceBundle(tab) {
        const wb = this._workspaceBundle;
        if (!tab || !wb) return false;
        if (wb.filePath && this.isBatchContainerPath(wb.filePath)) {
          tab.batchFile = true;
          tab.filePath = wb.filePath;
          tab.fileName = wb.fileName || null;
          if (wb.fileHandle) tab.fileHandle = wb.fileHandle;
          this._workspaceBundleDirty = true;
          return true;
        }
        if (!wb.filePath && wb.fileHandle) {
          tab.batchFile = true;
          tab.fileName = wb.fileName || null;
          tab.fileHandle = wb.fileHandle;
          this._workspaceBundleDirty = true;
          return true;
        }
        return false;
      }
      setWorkspaceBundle(bundle, dirty = false) {
        if (bundle && ((bundle.filePath && this.isBatchContainerPath(bundle.filePath)) || bundle.fileHandle)) {
          const count = Number.isInteger(bundle.originSheetCount) && bundle.originSheetCount > 0 ? bundle.originSheetCount : 0;
          this._workspaceBundle = {
            filePath: bundle.filePath || null,
            fileName: bundle.fileName || null,
            ...(bundle.fileHandle ? { fileHandle: bundle.fileHandle } : {}),
            ...(count > 0 ? { originSheetCount: count } : {})
          };
          this._workspaceBundleDirty = Boolean(dirty);
        } else {
          this._workspaceBundle = null;
          this._workspaceBundleDirty = false;
        }
      }
      syncWorkspaceBundleAfterTabRemoval(removedWasInBundle = false) {
        if (!this._workspaceBundle) return;
        const hasRemaining = this.tabs.some(t => this.isTabInWorkspaceBundle(t));
        if (!hasRemaining) {
          this._workspaceBundle = null;
          this._workspaceBundleDirty = false;
        } else if (removedWasInBundle) {
          this._workspaceBundleDirty = true;
        }
      }
      createNewTab(title = (globalThis.GlaukaI18n?.translate('Nuova Mappa')||'Nuova Mappa'), starter = false) {
        this.closeEditor(true); this.saveActiveTabSnapshot();
        const tab = this.addTab(this.newState(title, starter), title);
        this.attachTabToWorkspaceBundle(tab);
        this.renderTabBar(); this.scheduleSave();
        return tab;
      }
      duplicateTab() {
        this.closeEditor(true);
        const sourceTabId = this.activeTabId;
        const original = this.state;
        const suffix=globalThis.GlaukaI18n?.translate(' (copia)')||' (copia)';
        const s = this.newState(original.root.text + suffix);
        s.root = MindMapStateMachine.cloneTree(original.root);
        s.root.text += suffix;
        s.images = MindMapStateMachine.cloneImages(original.images);
        s.relationships = MindMapStateMachine.cloneRelationships(original.relationships);
        s.thresholdY = original.thresholdY;
        s.balanceBias=original.balanceBias??50;s.compactness=original.compactness??100;
        s.branchGapX = nm68ClampGap(original.branchGapX);
        s.rootBranchGap = nmClampRootBranchGap(original.rootBranchGap);
        s.strokeScale = original.strokeScale;
        s.activeThemeId = original.activeThemeId;
        s.typographyPreset=original.typographyPreset; s.typographyScale=original.typographyScale;
        s.branchStyle=original.branchStyle||'neon';s.defaultLabelWrapChars=original.defaultLabelWrapChars||nm64PreferredWrap();s.wrapCustom=Boolean(original.wrapCustom);
        s.selectedNodeId = s.root.id;
        this.saveActiveTabSnapshot();
        const tab = this.addTab(s, s.root.text);
        // Flashcards and learning history belong to the map: the copy
        // must carry its own, re-linked to the new tab.
        this.studyCards ||= [];
        this.studyCards.push(...(this.getStudyCardsForTab?.(sourceTabId)||[])
          .map(c=>({...c,id:'card-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9),sourceTabId:tab.id})));
        this.learningAttempts ||= [];
        this.learningAttempts.push(...this.learningAttempts.filter(x=>x.tabId===sourceTabId).map(x=>({...x,tabId:tab.id})));
        this.learningPlans ||= [];
        this.learningPlans.push(...this.learningPlans.filter(x=>x.tabId===sourceTabId).map(x=>({...x,tabId:tab.id})));
        this.attachTabToWorkspaceBundle(tab);
        this.recalculateAndRender(); this.fitToScreen(); this.renderTabBar(); this.scheduleSave();
      }
      closeTab(id = this.activeTabId) {
        const idx = this.tabs.findIndex(t => t.id === id);
        if (idx < 0) return;
        if (this.tabs[idx].state.isDirty && !confirm(globalThis.GlaukaI18n?.translate('Chiudere la scheda? Le modifiche non esportate potrebbero andare perse.')||'Chiudere la scheda? Le modifiche non esportate potrebbero andare perse.')) return;
        this.closeEditor(true);
        // Keep a bounded index for SAVED documents even after their tab closes.
        if(typeof NeuroMapAtlasLibrary!=='undefined'&&typeof NeuroMapKnowledgeCore!=='undefined'){
          this._nmAtlasArchive=NeuroMapAtlasLibrary.update(this._nmAtlasArchive,[this.tabs[idx]],NeuroMapKnowledgeCore);
        }
        this._nmViewWorkspaceArchive=nmArchiveViewWorkspaces(this._nmViewWorkspaceArchive,[this.tabs[idx]]);
        const closingTab = this.tabs[idx];
        const wasInBundle = this.isTabInWorkspaceBundle(closingTab);
        const closingPath = closingTab?.filePath || null;
        const isLinkedXmind = Boolean(closingPath && /\.xmind$/i.test(closingPath));
        const isLinkedBatch = Boolean(closingTab?.batchFile && closingPath && this.isBatchContainerPath(closingPath));
        const sameGroupBefore = (isLinkedBatch || isLinkedXmind)
          ? this.tabs.filter(t => t !== closingTab && t.filePath && this.sameBundlePath(t.filePath, closingPath) && (!isLinkedBatch || t.batchFile))
          : (wasInBundle ? this.tabs.filter(t => t !== closingTab && this.isTabInWorkspaceBundle(t)) : []);
        const preservedOriginCount = Math.max(
          Number(closingTab?.originSheetCount) || 0,
          wasInBundle ? (Number(this._workspaceBundle?.originSheetCount) || 0) : 0,
          ...sameGroupBefore.map(t => Number(t.originSheetCount) || 0)
        );
        const wasActive = id === this.activeTabId;
        this.tabs.splice(idx, 1);
        if (!this.tabs.length) {
          this.activeTabId = null;
          this._workspaceBundle = null;
          this._workspaceBundleDirty = false;
          const s = this.newState(); this.addTab(s, s.root.text); this.recalculateAndRender(); this.fitToScreen();
          this._nmHomePlaceholder=true;
          window.NeuroMapHome?.open?.();
        } else {
          this.syncWorkspaceBundleAfterTabRemoval(wasInBundle);
          if (sameGroupBefore.length > 0 && preservedOriginCount > sameGroupBefore.length) {
            for (const sib of sameGroupBefore) sib.originSheetCount = preservedOriginCount;
            if (wasInBundle && this._workspaceBundle) this._workspaceBundle.originSheetCount = preservedOriginCount;
            const en = typeof document !== 'undefined' && document.documentElement?.lang === 'en';
            const title = closingTab?.title || closingTab?.state?.root?.text || '';
            this.showToast?.(
              en
                ? `Tab closed (“${title}”). The file on disk still has ${preservedOriginCount} tabs; saving will ask before removing it.`
                : `Scheda chiusa («${title}»). Il file su disco contiene ancora ${preservedOriginCount} schede: salvando ti verrà chiesto prima di rimuoverla.`,
              en ? 'MULTI-TAB FILE' : 'FILE MULTI-SCHEDA'
            );
          }
          if (wasActive) {
            this.activeTabId = null;
            this.activateTab(this.tabs[Math.min(idx, this.tabs.length - 1)].id, false);
          }
        }
        this.renderTabBar(); this.scheduleSave();
      }
      closeAllTabs(options = {}) {
        if (!this.tabs.length) {
          this.activeTabId = null;
          this._workspaceBundle = null;
          this._workspaceBundleDirty = false;
          const s = this.newState();
          s.isDirty = false;
          this.addTab(s, s.root.text);
          this.recalculateAndRender();
          this.fitToScreen();
          this._nmHomePlaceholder = true;
          this.renderTabBar();
          window.NeuroMapHome?.open?.();
          return true;
        }
        if (!options?.skipConfirm && (this.tabs.some(t => t.state?.isDirty) || Boolean(this._workspaceBundleDirty))) {
          if (!confirm(globalThis.GlaukaI18n?.translate('Chiudere la scheda? Le modifiche non esportate potrebbero andare perse.') || 'Chiudere la scheda? Le modifiche non esportate potrebbero andare perse.')) return false;
        }
        this.closeEditor(true);
        this.nmSettings?.finish?.();
        const closingTabs = [...this.tabs];
        const closedIds = new Set(closingTabs.map(t => t.id));
        if (typeof NeuroMapAtlasLibrary !== 'undefined' && typeof NeuroMapKnowledgeCore !== 'undefined') {
          this._nmAtlasArchive = NeuroMapAtlasLibrary.update(this._nmAtlasArchive, closingTabs, NeuroMapKnowledgeCore);
        }
        this._nmViewWorkspaceArchive = nmArchiveViewWorkspaces(this._nmViewWorkspaceArchive, closingTabs);
        if (this.renderer?.releaseClosedRasterImages) {
          const candidates = [];
          const seen = new Set();
          const pushImages = list => {
            if (!Array.isArray(list)) return;
            for (const image of list) {
              if (typeof image?.src === 'string' && !seen.has(image.src)) {
                seen.add(image.src);
                candidates.push(image.src);
              }
            }
          };
          for (const tab of closingTabs) {
            pushImages(tab?.state?.images);
            for (const stack of [tab?.state?.undoStack, tab?.state?.redoStack]) {
              if (Array.isArray(stack)) for (const snapshot of stack) pushImages(snapshot?.images);
            }
          }
          if (candidates.length) this.renderer.releaseClosedRasterImages(candidates, new Set());
        }
        if (Array.isArray(this.studyCards)) this.studyCards = this.studyCards.filter(c => !closedIds.has(c?.sourceTabId));
        if (Array.isArray(this.learningAttempts)) this.learningAttempts = this.learningAttempts.filter(a => !closedIds.has(a?.tabId));
        if (Array.isArray(this.learningPlans)) this.learningPlans = this.learningPlans.filter(p => !closedIds.has(p?.tabId));
        this._workspaceBundle = null;
        this._workspaceBundleDirty = false;
        this.tabs = [];
        this.activeTabId = null;
        const s = this.newState();
        s.isDirty = false;
        this.addTab(s, s.root.text);
        this.recalculateAndRender();
        this.fitToScreen();
        this._nmHomePlaceholder = true;
        this.renderTabBar();
        window.NeuroMapHome?.open?.();
        const persisted = typeof this.persistWorkspace === 'function' ? this.persistWorkspace() : null;
        if (persisted && typeof persisted.then === 'function') return persisted.then(() => true, () => true);
        this.scheduleSave?.();
        return true;
      }
