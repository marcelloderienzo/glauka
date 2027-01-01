      positionEditor() {
        if (!this.editorNodeId) return;
        const m=this.layout.getLayout(this.editorNodeId);
        const node=this.state.findNode(this.editorNodeId);
        if(!m||!node){this.closeEditor(false);return;}
        const field=document.getElementById('inline-editor-input');
        const container=document.getElementById('inline-editor-container');
        if(!field||!container)return;
        const fastPath=arguments[0]===true;
        const zoom=this.renderer.camera.zoom;
        const font=Math.max(window.GlaukaMobile?16:1,(m.fontSize||16)*zoom);
        const lineHeight=(m.lineHeight||Math.ceil((m.fontSize||16)*1.24))*zoom;
        const vv=window.visualViewport;
        const viewportWidth=vv?.width||innerWidth;
        const viewportHeight=vv?.height||innerHeight;
        const left=vv?.offsetLeft||0,top=vv?.offsetTop||0;
        const art=window.NeuroMapCreativeCore?.objectGeometry(node,m);
        const buzanViewId=this.layout.presentationRoot?(this.layout._preferredViews?.get(node.id)||this.layout.continuationPlan?.aliases?.get(node.id)||node.id):node.id;
        const buzanLabel=this.state.branchStyle==='buzan-curve'?this.renderer._buzanLabels?.get(buzanViewId):null;
        const labelY=art?art.labelY+art.labelHeight/2:(buzanLabel?buzanLabel.center.y:m.y-2);
        const leftIcon=node.illustration?.svg?(m.iconSize||31)+(m.iconGap||9):0;
        const marksReserve=!art&&m.marksWidth?(m.marksWidth+(m.marksGap||8)):0;
        const icon=leftIcon-marksReserve;
        const textVal=String(field.value??node.text??'');
        // Keep DOM editor width locked to the live canvas node box so text never overflows the selection capsule.
        const innerW=Math.max(24,m.width-leftIcon-marksReserve);
        const baseW=art?.labelWidth?art.labelWidth:(marksReserve?innerW:Math.max(innerW,(m.textWidth||32)+28));
        const rawWidth=Math.max(24,baseW*zoom);
        const width=this._inlineEditState?.opening?Math.min(rawWidth,Math.max(60,viewportWidth-24)):rawWidth;
        const setImp=(prop,val)=>{if(field.style.getPropertyValue?.(prop)!==val)field.style.setProperty(prop,val,'important');};
        const family=window.GlaukaNodeText?.cssFamily(node)||'Inter, sans-serif';
        const weight=String(m.fontWeight||node.fontWeight||400);
        const fontStyle=node.fontItalic?'italic':'normal';
        const deco=[node.fontUnderline?'underline':'',node.fontStrike?'line-through':''].filter(Boolean).join(' ')||'none';
        const align=node.labelAlign||'center';
        const light=window.NeuroMapGraphics?.light?.();
        const color=window.GlaukaNodeText?.color(node)||((art||node.side==='root')?'#ffffff':light?'#152139':'#f1f5f9');
        const maxHeight=Math.max(48,Math.min(viewportHeight*0.72,viewportHeight-110));
        const styleKey=`${node.id}|${zoom}|${family}|${font}|${weight}|${fontStyle}|${deco}|${align}|${lineHeight}|${color}|${maxHeight}`;
        if(!this._inlineEditState||this._inlineEditState.styleKey!==styleKey){
          setImp('font-family',family);
          setImp('font-size',font+'px');
          setImp('font-weight',weight);
          setImp('font-style',fontStyle);
          setImp('text-decoration',deco);
          setImp('text-align',align);
          setImp('line-height',lineHeight+'px');
          setImp('white-space','pre-wrap');
          setImp('overflow-wrap','break-word');
          setImp('overflow-x','hidden');
          setImp('color',color);
          setImp('max-height',maxHeight+'px');
          if(this._inlineEditState)this._inlineEditState.styleKey=styleKey;
        }
        const wPx=Math.ceil(width)+'px';
        if(field.style.width!==wPx)field.style.width=wPx;
        const labelHeight=(art?.labelHeight||m.height-4)*zoom;
        const padX=Math.max(1,Math.min(6,Math.round(4*zoom)));
        let height;
        if(fastPath){
          const lineCount=Math.max(1,Array.isArray(m.lines)?m.lines.length:1);
          const rawTextH=Math.max(lineHeight,lineCount*lineHeight);
          const padY=Math.max(0,Math.floor((labelHeight-rawTextH)/2));
          setImp('padding',`${padY}px ${padX}px`);
          setImp('overflow-y','auto');
          const desiredHeight=Math.max(labelHeight,rawTextH+padY*2,textVal?lineHeight+padY*2:Math.max(12,28*zoom));
          const clampedHeight=Math.min(desiredHeight,maxHeight);
          const hPx=Math.ceil(clampedHeight)+'px';
          if(field.style.height!==hPx)field.style.height=hPx;
          height=clampedHeight;
        }else{
          // Probe intrinsic wrapped text height without padding or scrollbar width theft.
          setImp('overflow-y','hidden');
          setImp('padding',`0px ${padX}px`);
          field.style.height='1px';
          const rawTextH=Math.max(lineHeight,field.scrollHeight||0);
          const padY=Math.max(0,Math.floor((labelHeight-rawTextH)/2));
          setImp('padding',`${padY}px ${padX}px`);
          setImp('overflow-y','auto');
          const desiredHeight=Math.max(labelHeight,rawTextH+padY*2,textVal?lineHeight+padY*2:Math.max(12,28*zoom));
          const overflows=desiredHeight>maxHeight+1;
          const clampedHeight=Math.min(desiredHeight,maxHeight);
          field.style.height=Math.ceil(clampedHeight)+'px';
          if(!overflows&&field.scrollHeight&&field.clientHeight&&field.scrollHeight>field.clientHeight&&field.scrollHeight<=maxHeight){
            field.style.height=Math.ceil(field.scrollHeight)+'px';
          }
          height=Math.min(maxHeight,Math.max(clampedHeight,parseFloat(field.style.height)||clampedHeight));
        }
        let pos=this.renderer.worldToScreen(m.x+icon/2,labelY);
        // Keep the actual node visible above the keyboard, moving the camera
        // rather than opening a second editor somewhere else on screen.
        const minY=top+70+height/2,maxY=top+viewportHeight-30-height/2;
        const minX=left+12+width/2,maxX=left+viewportWidth-12-width/2;
        const dx=Math.max(minX,Math.min(maxX,pos.x))-pos.x;
        const dy=Math.max(minY,Math.min(Math.max(minY,maxY),pos.y))-pos.y;
        // Default: editing never changes the camera. Only bring offscreen nodes
        // into view when opening; panning/zooming thereafter keeps the box bound to the node.
        const follow=this._inlineEditState?this._inlineEditState.follow:(window.GlaukaMobile||(()=>{try{return localStorage.getItem('glauka.edit.autofocus.v1')==='1'}catch{return false}})());
        const opening=!!this._inlineEditState?.opening;
        if(Math.abs(dx)>.5||Math.abs(dy)>.5){
          if(follow&&(opening||!fastPath)){
            this.renderer.camera.x+=dx;this.renderer.camera.y+=dy;
            pos=this.renderer.worldToScreen(m.x+icon/2,labelY);this.requestRender();
          }else if(opening){
            pos={x:pos.x+dx,y:pos.y+dy};
          }
        }
        const boxLeft=Math.round(pos.x-width/2);
        const boxTop=Math.round(pos.y-height/2);
        const nextLeft=boxLeft+'px';
        const nextTop=boxTop+'px';
        if(container.style.left!==nextLeft)container.style.left=nextLeft;
        if(container.style.top!==nextTop)container.style.top=nextTop;
        const canvasRect=this.canvas?.getBoundingClientRect?.();
        const chromeBottom=document.querySelector?.('.top-chrome')?.getBoundingClientRect?.().bottom||0;
        const clipLeft=Math.max(left,canvasRect?canvasRect.left:0);
        const clipTop=Math.max(top,chromeBottom,canvasRect?canvasRect.top:0);
        const clipRight=Math.min(left+viewportWidth,canvasRect?canvasRect.right:viewportWidth);
        const clipBottom=Math.min(top+viewportHeight,canvasRect?canvasRect.bottom:viewportHeight);
        const boxRight=boxLeft+Math.ceil(width);
        const boxBottom=boxTop+Math.ceil(height);
        if(boxRight<=clipLeft||boxLeft>=clipRight||boxBottom<=clipTop||boxTop>=clipBottom){
          if(container.style.visibility!=='hidden')container.style.visibility='hidden';
          if(container.style.pointerEvents!=='none')container.style.pointerEvents='none';
          if(container.style.clipPath)container.style.clipPath='';
        }else{
          const cTop=Math.max(0,Math.ceil(clipTop-boxTop));
          const cRight=Math.max(0,Math.ceil(boxRight-clipRight));
          const cBottom=Math.max(0,Math.ceil(boxBottom-clipBottom));
          const cLeft=Math.max(0,Math.ceil(clipLeft-boxLeft));
          const clip=(cTop||cRight||cBottom||cLeft)?`inset(${cTop}px ${cRight}px ${cBottom}px ${cLeft}px)`:'';
          if(container.style.visibility)container.style.visibility='';
          if(container.style.pointerEvents)container.style.pointerEvents='';
          if(container.style.clipPath!==clip)container.style.clipPath=clip;
        }
        if(this._inlineEditState){
          const cam=this.renderer.camera;
          this._inlineEditState.camKey=`${cam.x}|${cam.y}|${cam.zoom}`;
        }
      }
      editSelected(initialText = null) {
        const node = this.state.findNode(this.state.selectedNodeId) || this.state.root;
        if (!node) return;
        this.closeEditor(true);
        this.editorNodeId = node.id;
        this.renderer.inlineEditingNodeId=node.id;
        this.renderer.inlineEditingContext=this.renderer.ctx;
        const metrics=this.layout.getLayout(node.id);
        const editAutoZoom=window.GlaukaMobile||(()=>{try{return localStorage.getItem('glauka.edit.autofocus.v1')==='1'}catch{return false}})();
        if(metrics&&editAutoZoom){
          const camera=this.renderer.camera;
          const readableZoom=Math.max(camera.zoom,(window.GlaukaMobile?16:14)/(metrics.fontSize||16));
          if(readableZoom>camera.zoom){
            const anchor=this.renderer.worldToScreen(metrics.x,metrics.y);
            camera.zoom=readableZoom;camera.x=anchor.x-metrics.x*readableZoom;
            camera.y=anchor.y-metrics.y*readableZoom;
          }
        }
        this._inlineEditState={
          follow:editAutoZoom,
          opening:true,
          camKey:'',
          width:metrics?.width||0,
          height:metrics?.height||0,
          lineCount:Array.isArray(metrics?.lines)?metrics.lines.length:1,
          styleKey:'',
          timer:null
        };
        this.requestRender();
        const field = document.getElementById('inline-editor-input');
        const container = document.getElementById('inline-editor-container');
        field.value = initialText === null ? node.text : initialText;
        container.style.visibility='';
        container.style.pointerEvents='';
        container.style.clipPath='';
        container.classList.remove('hidden');
        this.layout.editingLabel={id:node.id,text:field.value};
        this.recalculateAndRender();
        if(this._inlineEditState)this._inlineEditState.opening=false;
        const settled=this.layout.getLayout(node.id);
        if(settled&&this._inlineEditState){
          this._inlineEditState.width=settled.width||0;
          this._inlineEditState.height=settled.height||0;
          this._inlineEditState.lineCount=Array.isArray(settled.lines)?settled.lines.length:1;
        }
        field.focus({ preventScroll: true });
        if (initialText === null) field.select();
        this._inlineStyleDraft = this.nmCreateInlineStyleDraft(node, String(field.value ?? ''));
        if (typeof field.selectionStart === 'number' && typeof field.selectionEnd === 'number') {
          this._inlineStyleDraft.lastRange = { start: field.selectionStart, end: field.selectionEnd };
        }
        this.nmSyncInlineFormatUI?.();
      }
      nmInlineStyleBase(node) {
        const hex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
        return {
          bold: (node?.fontWeight ?? 400) >= 650,
          italic: Boolean(node?.fontItalic),
          underline: Boolean(node?.fontUnderline),
          strike: Boolean(node?.fontStrike),
          color: hex(globalThis.GlaukaNodeText?.color?.(node) ?? node?.fontColor),
          highlight: hex(globalThis.GlaukaNodeText?.highlight?.(node) ?? node?.fontHighlight),
        };
      }
      nmSanitizeInlineSpans(text, spans) {
        const sanitize = globalThis.GlaukaNodeText?.sanitizeStyles || globalThis.NeuroMapCore?.sanitizeTextStyles;
        if (sanitize) return sanitize(text, spans);
        const cap = globalThis.NeuroMapCaption;
        if (cap && String(text ?? '').length <= cap.MAX) return cap.sanitize(text, spans).spans;
        return Array.isArray(spans) ? spans : [];
      }
      nmEditSpans(text, spans, nextText) {
        const prevText = String(text ?? '');
        const next = String(nextText ?? '');
        const cap = globalThis.NeuroMapCaption;
        if (cap && prevText.length <= cap.MAX && next.length <= cap.MAX) {
          return cap.edit({ text: prevText, spans: spans || [] }, next);
        }
        if (!Array.isArray(spans) || !spans.length || !next.length) return { text: next, spans: [] };
        let prefix = 0;
        const minLen = Math.min(prevText.length, next.length);
        while (prefix < minLen && prevText[prefix] === next[prefix]) prefix++;
        let suffix = 0;
        while (suffix < minLen - prefix && prevText[prevText.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
        const oldEnd = prevText.length - suffix;
        const insLen = next.length - prefix - suffix;
        const delta = insLen - (oldEnd - prefix);
        const shifted = [];
        for (const s of spans) {
          if (!s || !Number.isFinite(s.start) || !Number.isFinite(s.end)) continue;
          const from = Math.max(0, Math.min(prevText.length, s.start));
          const to = Math.max(from, Math.min(prevText.length, s.end));
          if (to <= from) continue;
          const ns = from <= prefix ? from : from >= oldEnd ? from + delta : prefix;
          const ne = to <= prefix ? to : to >= oldEnd ? to + delta : prefix + insLen;
          const fs = Math.max(0, Math.min(next.length, ns));
          const fe = Math.max(fs, Math.min(next.length, ne));
          if (fe > fs) shifted.push({ ...s, start: fs, end: fe });
        }
        return { text: next, spans: this.nmSanitizeInlineSpans(next, shifted) };
      }
      nmApplySpanPatch(text, spans, start, end, patch) {
        const src = String(text ?? '');
        const cap = globalThis.NeuroMapCaption;
        if (cap && src.length <= cap.MAX) {
          const out = cap.apply({ text: src, spans: spans || [] }, start, end, patch, { preserveFalse: true });
          return this.nmSanitizeInlineSpans(out.text, out.spans);
        }
        const styleKeys = ['bold', 'italic', 'underline', 'strike', 'color', 'highlight'];
        const marks = new Array(src.length);
        for (const s of spans || []) {
          const from = Math.max(0, Math.min(src.length, s.start));
          const to = Math.max(from, Math.min(src.length, s.end));
          for (let i = from; i < to; i++) {
            const m = marks[i] ? { ...marks[i] } : {};
            for (const k of styleKeys) if (s[k] !== undefined) m[k] = s[k];
            marks[i] = m;
          }
        }
        for (let i = Math.max(0, start); i < Math.min(src.length, end); i++) {
          const next = { ...(marks[i] || {}) };
          for (const k of styleKeys) {
            if (k in patch) {
              if (patch[k] === null || patch[k] === undefined) delete next[k];
              else next[k] = patch[k];
            }
          }
          marks[i] = next;
        }
        const raw = [];
        for (let i = 0; i < marks.length; i++) {
          if (marks[i] && Object.keys(marks[i]).length) raw.push({ start: i, end: i + 1, ...marks[i] });
        }
        return this.nmSanitizeInlineSpans(src, raw);
      }
      nmCreateInlineStyleDraft(node, fieldText) {
        const nodeText = String(node?.text ?? '');
        const text = String(fieldText ?? nodeText);
        const initialSpans = text === nodeText ? this.nmSanitizeInlineSpans(text, node?.textStyles) : [];
        return {
          nodeId: node.id,
          text,
          spans: initialSpans,
          lastRange: { start: 0, end: 0 },
          dirty: false,
          keepOpen: false,
          holdTimer: null,
        };
      }
      nmSyncInlineStyleDraft(field = document.getElementById('inline-editor-input'), existingDraft = this._inlineStyleDraft) {
        if (!this.editorNodeId || !field) return null;
        const node = this.state.findNode(this.editorNodeId);
        if (!node) return null;
        const raw = String(field.value ?? '');
        let draft = existingDraft;
        if (!draft || draft.nodeId !== node.id) {
          draft = this.nmCreateInlineStyleDraft(node, raw);
          this._inlineStyleDraft = draft;
        }
        if (raw !== draft.text) {
          const edited = this.nmEditSpans(draft.text, draft.spans, raw);
          draft.text = edited.text;
          draft.spans = edited.spans;
        }
        if (document.activeElement === field && typeof field.selectionStart === 'number' && typeof field.selectionEnd === 'number') {
          draft.lastRange = { start: field.selectionStart, end: field.selectionEnd };
        }
        return draft;
      }
      nmCaptureInlineSelection(field = document.getElementById('inline-editor-input')) {
        const draft = this.nmSyncInlineStyleDraft(field);
        if (!draft || !field) return;
        if (typeof field.selectionStart === 'number' && typeof field.selectionEnd === 'number') {
          draft.lastRange = { start: field.selectionStart, end: field.selectionEnd };
        }
        this.nmSyncInlineFormatUI?.();
      }
      nmInlineSelectionRange(field = document.getElementById('inline-editor-input')) {
        if (!this.editorNodeId || !field) return null;
        const draft = this.nmSyncInlineStyleDraft(field);
        if (!draft) return null;
        const len = String(field.value ?? '').length;
        const useLive = document.activeElement === field && typeof field.selectionStart === 'number' && typeof field.selectionEnd === 'number';
        const rawStart = useLive ? field.selectionStart : (draft.lastRange?.start ?? 0);
        const rawEnd = useLive ? field.selectionEnd : (draft.lastRange?.end ?? 0);
        const start = Math.max(0, Math.min(len, rawStart));
        const end = Math.max(start, Math.min(len, rawEnd));
        if (start >= end) return null;
        return { start, end, draft };
      }
      nmInlineSelectionStyle(field = document.getElementById('inline-editor-input')) {
        const range = this.nmInlineSelectionRange(field);
        if (!range) return null;
        const node = this.state.findNode(this.editorNodeId);
        if (!node) return null;
        const base = this.nmInlineStyleBase(node);
        const spans = range.draft.spans || [];
        const eff = { start: range.start, end: range.end };
        for (const k of ['bold', 'italic', 'underline', 'strike', 'color', 'highlight']) {
          let first = base[k], uniform = true, started = false;
          for (let i = range.start; i < range.end; i++) {
            let val = base[k];
            for (const s of spans) {
              if (s.start <= i && s.end > i && s[k] !== undefined) val = s[k];
            }
            if (!started) { first = val; started = true; }
            else if (val !== first) { uniform = false; break; }
          }
          eff[k] = uniform ? first : (k === 'color' || k === 'highlight' ? null : false);
        }
        return eff;
      }
      nmHoldInlineEditor(durationMs = 800) {
        if (!this.editorNodeId) return;
        const draft = this.nmSyncInlineStyleDraft();
        if (!draft) return;
        if (draft.holdTimer) {
          clearTimeout(draft.holdTimer);
          draft.holdTimer = null;
        }
        draft.keepOpen = true;
        if (durationMs > 0 && typeof setTimeout === 'function') {
          draft.holdTimer = setTimeout(() => {
            if (draft.keepOpen) draft.keepOpen = false;
            draft.holdTimer = null;
          }, durationMs);
        }
      }
      nmReleaseInlineEditorHold() {
        const draft = this._inlineStyleDraft;
        if (!draft) return;
        if (draft.holdTimer) {
          clearTimeout(draft.holdTimer);
          draft.holdTimer = null;
        }
        draft.keepOpen = false;
      }
      nmUpdateInlineStyleBadge(field = document.getElementById('inline-editor-input')) {
        const container = field?.parentElement || document.getElementById('inline-editor-container');
        let badge = document.getElementById('inline-editor-style-badge');
        if (!this.editorNodeId || !this._inlineStyleDraft || !field || !container) {
          if (badge) {
            badge.hidden = true;
            badge.textContent = '';
          }
          return;
        }
        if (!badge || !badge.parentElement) {
          if (!badge && typeof document.createElement === 'function') {
            badge = document.createElement('div');
            badge.id = 'inline-editor-style-badge';
          }
          if (badge) {
            badge.setAttribute?.('role', 'status');
            badge.setAttribute?.('aria-live', 'polite');
            const setBadgeStyle = (prop, val) => {
              if (badge.style?.getPropertyValue?.(prop) !== val) badge.style?.setProperty?.(prop, val);
            };
            setBadgeStyle('position', 'absolute');
            setBadgeStyle('bottom', 'calc(100% + 4px)');
            setBadgeStyle('left', '50%');
            setBadgeStyle('transform', 'translateX(-50%)');
            setBadgeStyle('pointer-events', 'none');
            setBadgeStyle('white-space', 'nowrap');
            setBadgeStyle('font-size', '11px');
            setBadgeStyle('font-weight', '600');
            setBadgeStyle('line-height', '1.2');
            setBadgeStyle('padding', '2px 8px');
            setBadgeStyle('border-radius', '999px');
            setBadgeStyle('background', 'rgba(15, 23, 42, 0.92)');
            setBadgeStyle('color', '#f8fafc');
            setBadgeStyle('border', '1px solid rgba(148, 163, 184, 0.45)');
            setBadgeStyle('z-index', '2');
            if (!badge.parentElement) container.append?.(badge);
          }
        }
        if (!badge) return;
        const node = this.state.findNode(this.editorNodeId);
        const cur = this.nmInlineSelectionStyle(field);
        if (!node || !cur) {
          badge.hidden = true;
          badge.textContent = '';
          return;
        }
        const base = this.nmInlineStyleBase(node);
        const en = document.documentElement?.lang === 'en';
        const tokens = [];
        if (cur.bold && !base.bold) tokens.push(en ? 'B' : 'G');
        else if (!cur.bold && base.bold) tokens.push(en ? 'No B' : 'No G');
        if (cur.italic && !base.italic) tokens.push(en ? 'I' : 'C');
        else if (!cur.italic && base.italic) tokens.push(en ? 'No I' : 'No C');
        if (cur.underline && !base.underline) tokens.push(en ? 'U' : 'S');
        else if (!cur.underline && base.underline) tokens.push(en ? 'No U' : 'No S');
        if (cur.strike && !base.strike) tokens.push('S\u0336');
        else if (!cur.strike && base.strike) tokens.push(en ? 'No Strike' : 'No Barr.');
        if (cur.color && cur.color !== base.color) tokens.push(cur.color);
        if (cur.highlight && cur.highlight !== base.highlight) tokens.push((en ? 'HL ' : 'Evid. ') + cur.highlight);
        const hasDiff = tokens.length > 0;
        if (!hasDiff && !this._inlineStyleDraft.dirty) {
          badge.hidden = true;
          badge.textContent = '';
          return;
        }
        const summary = tokens.length ? tokens.join(' · ') : (en ? 'Style cleared' : 'Stile rimosso');
        badge.textContent = `${summary} · ${en ? 'Enter ✓' : 'Invio ✓'}`;
        badge.hidden = false;
      }
      nmSyncInlineFormatUI() {
        try { this.nmFormatRefresh?.(); } catch {}
        try { globalThis.NeuroMapCreativeModules?.inspector?.sync?.(this); } catch {}
        try { this.nmUpdateInlineStyleBadge?.(); } catch {}
      }
      nmApplyInlineTextStyle(prop, value) {
        const field = document.getElementById('inline-editor-input');
        const range = this.nmInlineSelectionRange(field);
        if (!range) {
          this.nmReleaseInlineEditorHold?.();
          return false;
        }
        const node = this.state.findNode(this.editorNodeId);
        if (!node) {
          this.nmReleaseInlineEditorHold?.();
          return false;
        }
        const { start, end, draft } = range;
        const base = this.nmInlineStyleBase(node);
        const cur = this.nmInlineSelectionStyle(field);
        const map = { bold: 'bold', fontWeight: 'bold', italic: 'italic', fontItalic: 'italic', underline: 'underline', fontUnderline: 'underline', strike: 'strike', fontStrike: 'strike', color: 'color', fontColor: 'color', highlight: 'highlight', fontHighlight: 'highlight' };
        let patch;
        if (prop === 'clear') {
          patch = { bold: null, italic: null, underline: null, strike: null, color: null, highlight: null };
        } else {
          const key = map[prop];
          if (!key) {
            this.nmReleaseInlineEditorHold?.();
            return false;
          }
          if (key === 'color' || key === 'highlight') {
            const hex = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
            patch = { [key]: !hex || hex === base[key] ? null : hex };
          } else {
            const target = value === undefined ? !cur[key] : (prop === 'fontWeight' && typeof value === 'number' ? value >= 650 : Boolean(value));
            patch = { [key]: target === base[key] ? null : target };
          }
        }
        draft.spans = this.nmApplySpanPatch(draft.text, draft.spans, start, end, patch);
        draft.dirty = true;
        this.nmReleaseInlineEditorHold();
        draft.lastRange = { start, end };
        if (typeof field.focus === 'function') field.focus({ preventScroll: true });
        if (typeof field.setSelectionRange === 'function') field.setSelectionRange(start, end);
        this.nmSyncInlineFormatUI();
        return true;
      }
      scheduleInlineRelayout() {
        if(!this.editorNodeId)return;
        const field=document.getElementById('inline-editor-input');
        const node=this.state.findNode(this.editorNodeId);
        const m=this.layout.getLayout(this.editorNodeId);
        if(!field||!node||!m)return;
        this.layout.editingLabel={id:this.editorNodeId,text:field.value};
        const next=this.layout.measureNode(node,m.depth??0);
        const nextLines=Array.isArray(next.lines)?next.lines.length:1;
        const st=this._inlineEditState||(this._inlineEditState={
          follow:window.GlaukaMobile||(()=>{try{return localStorage.getItem('glauka.edit.autofocus.v1')==='1'}catch{return false}})(),
          width:m.width||0,
          height:m.height||0,
          lineCount:Array.isArray(m.lines)?m.lines.length:1,
          styleKey:'',
          timer:null
        });
        if(next.width===st.width&&next.height===st.height&&nextLines===st.lineCount)return;
        const isRoot=node.side==='root'||m.depth===0;
        const viewId=this.layout.presentationRoot?(this.layout._preferredViews?.get(node.id)||this.layout.continuationPlan?.aliases?.get(node.id)):null;
        const visualSide=viewId?this.layout.viewNodes?.get(viewId)?.side:null;
        const side=isRoot?'root':(visualSide||m.side||node.side);
        const forward=Number.isFinite(m.attachInX)&&Number.isFinite(m.attachOutX)&&m.attachOutX!==m.attachInX
          ?(m.attachOutX>m.attachInX?1:-1)
          :(side==='left'?-1:1);
        const radial=this.state.branchStyle==='radial';
        const prevIn=(forward===1?m._nmOccupiedLeft:m._nmOccupiedRight)??((m.width||0)/2);
        const nextIn=(forward===1?next._nmOccupiedLeft:next._nmOccupiedRight)??((next.width||0)/2);
        if(!radial&&!node.isFloating&&!isRoot){
          m.x+=forward*(nextIn-prevIn);
        }
        Object.assign(m,next);
        if(!isRoot){
          if(radial&&Number.isFinite(m.radialAngle)){
            const ux=Math.cos(m.radialAngle),uy=Math.sin(m.radialAngle);
            m.attachInX=m.x-ux*Math.min(50,m.width*.25);
            m.attachInY=m.y-uy*Math.min(23,m.height*.4);
            m.attachOutX=m.x+ux*Math.min(50,m.width*.25);
            m.attachOutY=m.y+uy*Math.min(23,m.height*.4);
          }else{
            const offset=m.height/2-2;
            m.attachInX=m.x-forward*m.width/2;
            m.attachInY=m.y+offset;
            m.attachOutX=m.x+forward*m.width/2;
            m.attachOutY=m.y+offset;
          }
        }
        st.width=next.width;
        st.height=next.height;
        st.lineCount=nextLines;
        this._inlineTypingPass=true;
        try{
          this.positionEditor(true);
          if(!this.renderQueued)this.requestRender();
        }finally{
          this._inlineTypingPass=false;
        }
        clearTimeout(st.timer);
        clearTimeout(this._inlineRelayoutTimer);
        st.timer=this._inlineRelayoutTimer=setTimeout(()=>{
          st.timer=null;this._inlineRelayoutTimer=null;
          if(this.editorNodeId)this.relayoutInlineDraft();
        },220);
      }
      relayoutInlineDraft() {
        if(!this.editorNodeId)return;
        this.layout.typographyPreset=this.state.typographyPreset||'uniform';
        this.layout.typographyScale=Number(this.state.typographyScale)||1;
        this.layout.defaultLabelWrapChars=Number(this.state.defaultLabelWrapChars)||18;
        this.layout.branchStyle=this.state.branchStyle||'neon';
        this.layout.balanceBias=this.state.balanceBias??50;
        this.layout.compactness=this.state.compactness??100;
        this.layout.branchGapX=typeof nm68ClampGap==='function'?nm68ClampGap(this.state.branchGapX):this.state.branchGapX;
        this.layout.rootBranchGap=typeof nmClampRootBranchGap==='function'?nmClampRootBranchGap(this.state.rootBranchGap):14;
        this.splitMetrics=this.layout.computeLayout(this.state.root,this.state.thresholdY,this.state.images);
        const settled=this.layout.getLayout(this.editorNodeId);
        if(settled&&this._inlineEditState){
          this._inlineEditState.width=settled.width||0;
          this._inlineEditState.height=settled.height||0;
          this._inlineEditState.lineCount=Array.isArray(settled.lines)?settled.lines.length:1;
        }
        this._inlineTypingPass=true;
        try{
          this.positionEditor();
          this.requestRender();
        }finally{
          this._inlineTypingPass=false;
        }
      }
      closeEditor(commit) {
        if(this._inlineEditState?.timer)clearTimeout(this._inlineEditState.timer);
        clearTimeout(this._inlineRelayoutTimer);
        this._inlineRelayoutTimer=null;
        this._inlineEditState=null;
        this._inlineTypingPass=false;
        if (!this.editorNodeId) { this.nmReleaseInlineEditorHold?.(); this._inlineStyleDraft=null; return; }
        const id = this.editorNodeId;
        const field = document.getElementById('inline-editor-input');
        const rawText = String(field.value ?? '');
        const text = rawText.trim();
        const draft = this._inlineStyleDraft;
        this.nmReleaseInlineEditorHold?.();
        let nextSpans = null;
        let spansChanged = false;
        let hasInlineStyles = false;
        if (commit && draft && draft.nodeId === id && text) {
          this.nmSyncInlineStyleDraft?.(field, draft);
          const leadTrim = rawText.length - rawText.trimStart().length;
          const shifted = (draft.spans || [])
            .map(s => ({ ...s, start: s.start - leadTrim, end: s.end - leadTrim }))
            .filter(s => s.end > 0 && s.start < text.length);
          nextSpans = this.nmSanitizeInlineSpans ? this.nmSanitizeInlineSpans(text, shifted) : shifted;
          const node = this.state.findNode(id);
          const prevClean = node && this.nmSanitizeInlineSpans ? this.nmSanitizeInlineSpans(node.text, node.textStyles) : [];
          hasInlineStyles = nextSpans.length > 0 || prevClean.length > 0;
          spansChanged = Boolean(draft.dirty) || JSON.stringify(nextSpans) !== JSON.stringify(prevClean);
        }
        this._inlineStyleDraft = null;
        const styleBadge = document.getElementById('inline-editor-style-badge');
        if (styleBadge) { styleBadge.hidden = true; styleBadge.textContent = ''; }
        this.editorNodeId = null;
        this.layout.editingLabel=null;
        this.renderer.inlineEditingNodeId=null;
        this.renderer.inlineEditingContext=null;
        this.requestRender();
        const closeContainer = document.getElementById('inline-editor-container');
        closeContainer.classList.add('hidden');
        closeContainer.style.visibility='';
        closeContainer.style.pointerEvents='';
        closeContainer.style.clipPath='';
        if (document.activeElement === field) field.blur();
        if (commit && text) {
          const node = this.state.findNode(id);
          const textChanged = Boolean(node && text !== String(node.text || ''));
          if (node && (spansChanged || (textChanged && hasInlineStyles))) {
            this.state.pushHistory();
            node.text = text;
            if (nextSpans && nextSpans.length) node.textStyles = nextSpans;
            else delete node.textStyles;
            this.markChanged(); this.renderTabBar();
          } else if (this.state.updateNodeText(id, text)) {
            this.markChanged(); this.renderTabBar();
          } else this.recalculateAndRender();
        } else this.recalculateAndRender();
        this.nmSyncInlineFormatUI?.();
      }
