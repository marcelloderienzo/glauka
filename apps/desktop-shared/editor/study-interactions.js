    // AI study deck: a question persists even as maps grow; changed/deleted
    // sources become "da aggiornare", not silently deleted or rescheduled.
    NeuroMapApp.prototype.v5Deck=function(){
      const filter=$v5('flash-filter')?.value||'due';
      const now=Date.now();
      const dueAt=c=>Number.isFinite(c?.sr?.dueAt)&&c.sr.dueAt>0?c.sr.dueAt:0;
      let subtreeIds=null;
      if(filter==='subtree'){
        const activeTab=Array.isArray(this.tabs)?this.tabs.find(t=>t.id===this.activeTabId):null;
        const root=activeTab?.state?.findNode?.(activeTab?.state?.selectedNodeId)||activeTab?.state?.root;
        if(root){
          subtreeIds=new Set();
          const walk=[root];
          while(walk.length){const n=walk.pop();if(!n||subtreeIds.has(n.id))continue;subtreeIds.add(n.id);for(const ch of n.children||[])walk.push(ch);}
        }
      }
      return (Array.isArray(this.studyCards)?this.studyCards:[]).filter(c=>{
        if(!c||typeof c!=='object')return false;
        if(filter==='active'&&c.sourceTabId!==this.activeTabId)return false;
        if(filter==='subtree'&&(c.sourceTabId!==this.activeTabId||(subtreeIds&&!subtreeIds.has(c.sourceNodeId))))return false;
        if(filter==='review'&&c.srStatus!==1&&c.srStatus!==2)return false;
        if(filter==='due'&&(this.v5Staleness(c)!=='fresh'||dueAt(c)>now))return false;
        if(filter==='stale'&&this.v5Staleness(c)==='fresh')return false;
        return true;
      }).sort((a,b)=>dueAt(a)-dueAt(b)||
        String(a.id||'').localeCompare(String(b.id||'')));
    };
    NeuroMapApp.prototype.v5CurrentCard=function(){return (this._v5Deck||[])[this._v5CardIndex||0]||null;};
    NeuroMapApp.prototype.v5CardStatus=function(message){$v5('v5-study-status').textContent=message;};
    NeuroMapApp.prototype.openFlashcards=function(){
      this.closeFind();this.closeEditor(true);
      $v5('flash-modal').classList.remove('hidden');
      this.restartFlashcards();
    };
    NeuroMapApp.prototype.restartFlashcards=function(){
      this._v5Deck=this.v5Deck();this._v5CardIndex=0;this._flashShowAnswer=false;
      this._v5Requeued=new Set();this.renderFlashcard();
    };
    NeuroMapApp.prototype.v5AncestorPath=function(tab,node){
      if(!tab?.state||!node)return '';
      const path=[];let cur=tab.state.findNode(node.parentId);
      while(cur){path.unshift(cur.text);cur=tab.state.findNode(cur.parentId);}
      const title=String(tab.title||'').trim().toLocaleLowerCase();
      if(path.length&&title&&String(path[0]||'').trim().toLocaleLowerCase()===title)path.shift();
      return path.join(' › ').slice(0,400);
    };
    NeuroMapApp.prototype.v5FormatCardBreadcrumb=function(card){
      const tr=(it,en)=>globalThis.GlaukaI18n?.pair(it,en)??it;
      const tab=this.tabs?.find?.(t=>t.id===card?.sourceTabId);
      const node=card&&this.v5FindStudyNode?.(card);
      const base=tab?.title||tr("Scheda non aperta","Project not open");
      let parts=[];
      if(tab&&node){
        parts=this.v5AncestorPath(tab,node).split(' › ').filter(Boolean);
      }else{
        parts=String(card?.breadcrumb||'').split(' › ').map(s=>s.trim()).filter(Boolean);
        if(!node&&!card?.parentBreadcrumb&&parts.length>=2)parts.pop();
      }
      const combined=[];
      for(const seg of [base,...parts]){
        const clean=String(seg||'').trim();if(!clean)continue;
        if(combined.length&&combined[combined.length-1].toLocaleLowerCase()===clean.toLocaleLowerCase())continue;
        combined.push(clean);
      }
      return combined.join(' › ')||tr("Concetto","Concept");
    };
    NeuroMapApp.prototype.renderFlashcard=function(){
      const tr=(it,en)=>globalThis.GlaukaI18n?.pair(it,en)??it;
      const c=this.v5CurrentCard(),body=$v5('flash-card-content');body.replaceChildren();
      const deck=this._v5Deck||[];
      $v5('flash-progress').textContent=tr('Carta','Card')+' '+(c?this._v5CardIndex+1:0)+' / '+deck.length;
      $v5('flash-flip-card')?.classList?.toggle('is-back',Boolean(c&&this._flashShowAnswer));
      $v5('flash-rating').classList.toggle('hidden',!c||!this._flashShowAnswer);
      $v5('flash-teleport').disabled=!c||!this.v5FindStudyNode(c);
      $v5('flash-reveal').disabled=!c;$v5('v5-remove-card').disabled=!c;
      $v5('v5-card-update').disabled=!c||this.v5Staleness(c)==='fresh';
      this.v5CardStatus(this.studyCards.length+' '+tr('carte salvate','saved cards')+' · '+(this.studyCards||[]).filter(x=>this.v5Staleness(x)!=='fresh').length+' '+tr('da aggiornare','need updating')+' · '+tr('dati inclusi nei backup JSON','data included in JSON backups'));
      if(!c){const empty=document.createElement('div');empty.className='flash-empty';
        empty.textContent=this.studyCards?.length?tr("Nessuna carta in questo filtro. Usa “Tutte”, oppure genera nuove domande.","No cards match this filter. Choose All or create new questions."):tr("Il mazzo è vuoto. Crea la tua prima flashcard, chiedi gratis a Google AI Mode o usa la tua API.","Your deck is empty. Create a manual card, generate free with Google AI Mode, or use your API.");
        body.append(empty);return;}
      const status=this.v5Staleness(c);
      const eyebrow=document.createElement('div');eyebrow.className='flash-eyebrow';
      eyebrow.textContent=this._flashShowAnswer?tr("Risposta","Answer"):tr("Domanda","Question");body.append(eyebrow);
      if(status!=='fresh'){const stale=document.createElement('div');stale.className='v5-card-stale';
        stale.textContent=status==='missing'?tr("⚠ Nodo di origine non trovato · carta conservata","⚠ Source concept not found · card retained"):tr("⚠ Mappa modificata · verifica o rigenera la risposta","⚠ Map changed · check or regenerate the answer");body.append(stale);}
      const loc=document.createElement('div');loc.className='flash-breadcrumb';loc.textContent=this.v5FormatCardBreadcrumb(c);body.append(loc);
      const name=document.createElement('h3');name.className='flash-heading';name.textContent=this._flashShowAnswer?c.answer:c.question;body.append(name);
      if(!this._flashShowAnswer){const p=document.createElement('p');p.className='flash-hint';p.textContent=globalThis.GlaukaMobile?tr("Prova a rispondere, poi tocca Mostra risposta per controllare.","Try answering, then tap Show answer to check."):tr("Prova a rispondere a voce, poi premi Spazio per controllare.","Try answering aloud, then press Space to check.");body.append(p);}
      else{const t=document.createElement('div');t.className='v5-note';
        const dueDate=new Date(Number(c.sr?.dueAt));
        const due=c.sr?.dueAt&&Number.isFinite(dueDate.getTime())?dueDate.toLocaleDateString(globalThis.GlaukaI18n?.locale?.()||'it-IT'):tr('non ancora ripassata','not reviewed yet');
        const states=[tr('Non studiata','Not studied'),tr('Da ripassare','Needs review'),tr('Incerta','Uncertain'),tr('Consolidata','Confident')];
        t.textContent=tr('Ultimo stato','Last rating')+': '+(states[c.srStatus||0]||states[0])+' · '+tr('Ripasso previsto','Next review')+': '+due;body.append(t);}
      let slot=document.getElementById('flash-source-slot');
      if(!slot){slot=document.createElement('div');slot.id='flash-source-slot';$v5('flash-flip-card')?.after(slot);}
      slot.replaceChildren();
      if(c.source)globalThis.NeuroMapSourceUI?.chip?.(slot,c.source);

    };
    NeuroMapApp.prototype.revealFlashcard=function(){if(!this.v5CurrentCard())return;this._flashShowAnswer=!this._flashShowAnswer;this.renderFlashcard();};
    NeuroMapApp.prototype.rateFlashcard=function(score){
      const c=this.v5CurrentCard();if(!c)return;
      // Invalid or synthetic ratings must never change persisted SRS progress.
      if(!Number.isInteger(score)||score<1||score>3)return;
      if(!this._flashShowAnswer){this.revealFlashcard();return;}
      if(this.v5Staleness(c)!=='fresh'){this.showToast('Controlla e aggiorna questa carta prima di valutarla','FLASHCARD');return;}
      const old=c.sr&&typeof c.sr==='object'?c.sr:{};
      const interval=Number.isFinite(old.intervalDays)&&old.intervalDays>=0?
        Math.min(3650,old.intervalDays):0;
      const oldEf=Number.isFinite(old.easeFactor)?Math.max(1.3,Math.min(3.0,old.easeFactor)):2.5;
      const oldReps=Number.isSafeInteger(old.reps)&&old.reps>=0?old.reps:0;
      // SM-2 scheduling: tracks easeFactor (1.3-3.0, default 2.5) and reps.
      const next=score===1?0:Math.min(3650,score===2?
        Math.max(1,Math.round(interval*.7)):Math.max(3,Math.round(interval*oldEf)||3));
      const easeFactor=score===1?Math.max(1.3,+(oldEf-0.2).toFixed(2)):
        score===2?Math.max(1.3,+(oldEf-0.15).toFixed(2)):
        Math.min(3.0,+(oldEf+0.1).toFixed(2));
      const reps=score===1?0:oldReps+1;
      const count=value=>Number.isSafeInteger(value)&&value>=0?
        Math.min(Number.MAX_SAFE_INTEGER-1,value):0;
      const now=Date.now();
      const dueAt=now+(score===1?4/24:next)*86400000;
      c.srStatus=score;
      c.sr={lastReviewedAt:now,dueAt,intervalDays:next,easeFactor,reps,
        reviews:count(old.reviews)+1,lapses:count(old.lapses)+(score===1?1:0)};
      if(score===1&&!this._v5Requeued?.has(c.id)&&this._v5Deck.length<500){
        (this._v5Requeued ||= new Set()).add(c.id);
        this._v5Deck.splice(Math.min(this._v5CardIndex+3,this._v5Deck.length),0,c);
      }
      this._v5CardIndex++;this._flashShowAnswer=false;this.scheduleSave();this.renderFlashcard();
    };
    NeuroMapApp.prototype.v5DeleteCard=function(){
      const c=this.v5CurrentCard();if(!c)return;
      const msg=globalThis.GlaukaI18n?.translate('Eliminare questa flashcard e la sua cronologia?')||'Eliminare questa flashcard e la sua cronologia?';
      const tr=(it,en)=>globalThis.GlaukaI18n?.pair(it,en)??it;
      const apply=()=>{this.studyCards=this.studyCards.filter(x=>x.id!==c.id);this.scheduleSave();this.restartFlashcards();};
      if(this.nmAsk)return this.nmAsk({title:tr('Elimina flashcard','Delete flashcard'),message:msg,choices:[{value:'cancel',text:tr('Annulla','Cancel')},{value:'delete',text:tr('Elimina','Delete'),danger:true}]}).then(v=>{if(v==='delete')apply();});
      if(confirm(msg))apply();
    };
    NeuroMapApp.prototype.v5NextReviewLabel=function(card,score){
      const tr=(it,en)=>globalThis.GlaukaI18n?.pair(it,en)??it;
      if(score===1)return tr('4 ore','4 hrs');
      const old=card?.sr&&typeof card.sr==='object'?card.sr:{};
      const interval=Number.isFinite(old.intervalDays)&&old.intervalDays>=0?Math.min(3650,old.intervalDays):0;
      const oldEf=Number.isFinite(old.easeFactor)?Math.max(1.3,Math.min(3.0,old.easeFactor)):2.5;
      const days=score===2?Math.max(1,Math.round(interval*.7)):Math.max(3,Math.round(interval*oldEf)||3);
      return days===1?tr('1 giorno','1 day'):days+' '+tr('giorni','days');
    };
    NeuroMapApp.prototype.v5CreateManualCard=function(input){
      const q=v5SafeText(input?.question).slice(0,240),a=v5SafeText(input?.answer).slice(0,700);
      if(!q||!a)return null;
      const tab=this.tabs.find(t=>t.id===(input?.tabId||this.activeTabId))||this.tabs[0];
      if(!tab?.state)return null;
      const node=tab.state.findNode(input?.nodeId||tab.state.selectedNodeId)||tab.state.root;
      if(!node)return null;
      const source=globalThis.NeuroMapLearningCore?.nodeSource?.(node)||null;
      const card={
        id:v5CardId(),
        question:q,
        answer:a,
        sourceNodeId:node.id,
        sourceTabId:tab.id,
        sourceSignature:this.v5Signature(node,tab.state),
        breadcrumb:this.v5AncestorPath(tab,node),
        parentBreadcrumb:true,
        createdAt:Date.now(),
        manual:true,
        srStatus:0,
        sr:{dueAt:0,lastReviewedAt:0,intervalDays:0,reviews:0,lapses:0},
        ...(source?{source}:{})
      };
      this.studyCards ||= [];
      this.studyCards.push(card);
      this.scheduleSave();
      return card;
    };
    NeuroMapApp.prototype.v5UpdateManualCard=function(cardId,input){
      const card=(this.studyCards||[]).find(x=>x&&x.id===cardId);
      if(!card)return null;
      const q=v5SafeText(input?.question).slice(0,240),a=v5SafeText(input?.answer).slice(0,700);
      if(!q||!a)return null;
      card.question=q;
      card.answer=a;
      const tab=this.tabs.find(t=>t.id===card.sourceTabId);
      const node=tab?.state?.findNode?.(card.sourceNodeId);
      if(tab&&node)card.sourceSignature=this.v5Signature(node,tab.state);
      this.scheduleSave();
      return card;
    };
    NeuroMapApp.prototype.v5SpeakFlashcard=function(){
      const speechApi=globalThis.NeuroMapSpeech;
      const engine=speechApi?.getSharedEngine?.(globalThis)||globalThis.__glaukaSpeechEngine||(speechApi?.createSpeechEngine?speechApi.createSpeechEngine(globalThis):null);
      const st=engine?.state?.()?.state;
      if(this._v5FlashSpeaking&&(st==='playing'||st==='loading')){
        this._v5FlashSpeaking=false;engine?.stop?.();this.renderFlashcard?.();return false;
      }
      const c=this.v5CurrentCard();if(!c)return false;
      const txt=String(this._flashShowAnswer?c.answer:c.question||'').trim();
      if(!txt)return false;
      const lang=document.documentElement?.lang==='en'?'en-US':'it-IT';
      const clean=speechApi?.cleanSpeechText?speechApi.cleanSpeechText(txt,lang):txt;
      const cfg=globalThis.NeuroMapAppSettings?.quickSpeech?.read?.(globalThis,this);
      let mode=cfg?.mode;
      if(!mode){
        try{
          const raw=localStorage.getItem('glauka.explain.ttsMode.v1')||'';
          mode=raw==='voicestudio'?'glauka-studio':raw;
        }catch{}
        if(!mode)mode=this.aiStudio?._neuralStatus?.installed?'neural':(globalThis.neuromapDesktop?.edgeTts||this.aiStudio?'edge':'native');
      }
      let voice=cfg?.voice||'';
      if(mode==='neural'&&!this.aiStudio?._neuralStatus?.installed){
        mode=(globalThis.neuromapDesktop?.edgeTts||this.aiStudio)?'edge':'native';
        voice=cfg?.voices?.[mode]||'';
      }
      if(mode!=='native'&&typeof this.aiStudio?.speakWithMode==='function'){
        const started=this.aiStudio.speakWithMode(clean,{mode,voice,lang,rate:1,isPreview:true,explain:false});
        if(started!==false){this._v5FlashSpeaking=true;return true;}
      }
      if(engine?.isSupported?.()){
        this._v5FlashSpeaking=true;
        engine.speak(clean,{mode:'native',lang,rate:1,voiceURI:voice});
        return true;
      }
      this._v5FlashSpeaking=false;
      return false;
    };
    NeuroMapApp.prototype.v5ResolveTargetTabs=function(scopeValue){
      const all=Array.isArray(this.tabs)?this.tabs.filter(t=>t?.state?.root):[];
      const active=all.find(t=>t.id===this.activeTabId)||all[0];
      if(!active)return [];
      if(scopeValue==='all')return all;
      if(scopeValue==='selectedTabs'){
        const picked=new Set(Array.isArray(this._v5SelectedTabIds)?this._v5SelectedTabIds:[]);
        const filtered=all.filter(t=>picked.has(t.id));
        return filtered.length?filtered:[active];
      }
      return [active];
    };
    NeuroMapApp.prototype.v5BuildMarkdownOutline=function(tab,startNode,onlyNode=false,maxChars=Infinity,includeNotes=false){
      if(!startNode)return '';
      const capped=Number.isFinite(maxChars)&&maxChars>0;
      const title=v5SafeText(tab?.title||startNode.text||'Mappa');
      if(onlyNode){
        const note=includeNotes?v5SafeText(startNode.notes):'';
        return `# ${title}\n- ${v5SafeText(startNode.text)}${note?` — ${note}`:''}`;
      }
      const sections=[];
      const rootChildren=Array.isArray(startNode.children)?startNode.children:[];
      const walkBranch=(node,depth,out,limit)=>{
        if(!node||out.length>=limit)return;
        const txt=v5SafeText(node.text);
        const note=includeNotes?v5SafeText(node.notes):'';
        if(txt){
          const indent='  '.repeat(Math.max(0,Math.min(depth,12)));
          out.push(note?`${indent}- ${txt} — _${note}_`:`${indent}- ${txt}`);
        }
        for(const ch of node.children||[]){
          if(out.length>=limit)break;
          walkBranch(ch,depth+1,out,limit);
        }
      };
      if(!rootChildren.length){
        const rootNote=includeNotes?v5SafeText(startNode.notes):'';
        return `# ${title}${rootNote?`\n- ${rootNote}`:''}`;
      }
      const perBranchLimit=capped?Math.max(12,Math.floor(240/Math.max(1,rootChildren.length))):Infinity;
      const header=`# ${v5SafeText(startNode.text||title)}`;
      const rootNotes=includeNotes?v5SafeText(startNode.notes):'';
      if(rootNotes)sections.push(`${header}\n> ${rootNotes}`);
      else sections.push(header);
      rootChildren.forEach((branch,idx)=>{
        const rawTitle=v5SafeText(branch.text).replace(/^\d+[.)]\s+/,'');
        const branchTitle=rawTitle||`Ramo ${idx+1}`;
        const branchNote=includeNotes?v5SafeText(branch.notes):'';
        const lines=[`## ${idx+1}. ${branchTitle}${branchNote?` — _${branchNote}_`:''}`];
        for(const ch of branch.children||[])walkBranch(ch,0,lines,perBranchLimit);
        sections.push(lines.join('\n'));
      });
      let md=sections.join('\n\n');
      if(capped&&md.length>maxChars){
        // Preserve EVERY top-level branch heading while proportionally trimming deep leaves.
        const cap=Math.max(240,Math.floor((maxChars-header.length-80)/Math.max(1,rootChildren.length)));
        const balanced=[sections[0]];
        for(let i=1;i<sections.length;i++)balanced.push(sections[i].slice(0,cap));
        md=balanced.join('\n\n').slice(0,maxChars);
      }
      return md;
    };
    NeuroMapApp.prototype.v5BuildGoogleCardsPrompt=function(scopeValue,count,styleValue){
      const targetTabs=this.v5ResolveTargetTabs(scopeValue);
      if(!targetTabs.length)return null;
      const nCards=v5Bound(Number(count)||10,3,30);
      let style=styleValue||$v5('v5-study-prompt-style')?.value||'';
      if(!style){try{style=localStorage.getItem('glauka.study.promptStyle.v1')||'';}catch{}}
      if(!['balanced','detailed','core'].includes(style))style='balanced';
      const en=document.documentElement?.lang==='en';
      let firstStart=null;
      const mdSections=[];
      for(const tab of targetTabs){
        const selected=tab.state.findNode(tab.state.selectedNodeId);
        const startNode=targetTabs.length===1&&(scopeValue==='node'||scopeValue==='selected')?(selected||tab.state.root):tab.state.root;
        if(!firstStart)firstStart=startNode;
        mdSections.push(this.v5BuildMarkdownOutline(tab,startNode,targetTabs.length===1&&scopeValue==='node',Infinity));
      }
      const body=mdSections.join('\n\n');
      const titles=targetTabs.map(t=>t.title||'Map').join(', ').slice(0,120);
      const styleDirectives={
        balanced: en
          ? 'Approach (BALANCED): First grasp the global meaning and context of the entire map. Cover the map in the exact order of its branches, balancing the cards across branches while prioritizing what is genuinely most important, central, or exam-relevant. Rephrase concepts naturally so every card is clear and engaging for any learner (never copy raw labels mechanically).'
          : 'Modalità (BILANCIATO): Comprendi prima il contesto generale di tutta la mappa. Segui rigorosamente l’ordine dei rami distribuendo le domande tra tutte le sezioni principali, ma dai priorità ai concetti davvero importanti, ai collegamenti causa-effetto e alle distinzioni chiave. Riformula leggermente titoli e concetti in modo chiaro e naturale per renderli utili a chiunque studi.',
        detailed: en
          ? 'Approach (DETAILED BRANCH-BY-BRANCH): Walk methodically through every branch and sub-branch in exact map order. Tie each question closely to the concrete details, mechanisms, conditions, lists, and notes of its specific branch while writing smart, non-trivial questions.'
          : 'Modalità (DETTAGLIATO RAMO PER RAMO): Segui sistematicamente ogni ramo e sottoramo nell’ordine esatto della mappa. Collega strettamente ciascuna domanda ai dettagli, meccanismi, criteri e note del proprio ramo, evitando domande banali o copiate parola per parola.',
        core: en
          ? 'Approach (CORE PILLARS): Focus only on the high-yield pillars, foundational principles, and key comparisons across branches in map order, omitting minor details.'
          : 'Modalità (ESSENZIALE): Concentrati solo sui pilastri fondamentali, sulle idee portanti e sui confronti chiave tra rami, seguendo l’ordine della mappa e tralasciando i dettagli secondari.',
      };
      const header=en
        ?`Create ${nCards} high-quality active-recall flashcards based ONLY on the Markdown mind map below (${titles}).\n\nInstructions:\n1. ${styleDirectives[style]}\n2. Respect the branch sequence of the map from first branch to last.\n3. Output in clean structured Markdown grouped by branch headings (\`## Branch Name\`), and put every flashcard on a single bullet line as \`- Clear question? | Concise, accurate answer\` (no extra intro or outro).\n\nMarkdown Mind Map:\n\n`
        :`Crea ${nCards} flashcard efficaci di richiamo attivo basate ESCLUSIVAMENTE sulla mappa concettuale Markdown seguente (${titles}).\n\nIndicazioni:\n1. ${styleDirectives[style]}\n2. Mantieni sempre l’ordine dei rami della mappa dal primo all’ultimo.\n3. Rispondi in Markdown pulito diviso per rami (\`## Nome ramo\`), scrivendo ogni flashcard su una riga puntata nel formato \`- Domanda chiara? | Risposta completa e sintetica\` (senza preamboli o commenti finali).\n\nMappa completa in Markdown:\n\n`;
      const fullPrompt=header+body;
      return {tab:targetTabs[0],tabs:targetTabs,startNode:firstStart,style,fullPrompt,url:'https://www.google.com/search?udm=50'};
    };
    NeuroMapApp.prototype.v5OpenGoogleAIModeFlashcards=function(){
      const scope=$v5('v5-study-scope')?.value||'active';
      const count=$v5('v5-study-count')?.value||10;
      const style=$v5('v5-study-prompt-style')?.value||'balanced';
      const built=this.v5BuildGoogleCardsPrompt(scope,count,style);
      if(!built)return null;
      try{
        const ta=document.createElement('textarea');
        ta.value=built.fullPrompt;
        ta.setAttribute('readonly','');
        ta.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';
        document.body?.appendChild(ta);
        ta.select();
        document.execCommand?.('copy');
        ta.remove();
      }catch{}
      try{globalThis.navigator?.clipboard?.writeText?.(built.fullPrompt)?.catch?.(()=>{});}catch{}
      this._v5AwaitingGooglePaste=true;
      window.open?.(built.url,'_blank','noopener,noreferrer');
      this.v5CardStatus(
        globalThis.GlaukaI18n?.pair(
          `Google AI Mode aperto · prompt Markdown completo copiato (${built.fullPrompt.length} caratteri): incollalo nella barra di Google AI Mode, poi premi «Incolla risultato» qui sotto.`,
          `Google AI Mode opened · full Markdown prompt copied (${built.fullPrompt.length} chars): paste it into Google AI Mode, then press “Paste result” below.`
        )
      );
      return built;
    };
    NeuroMapApp.prototype.v5ImportTextCards=function(rawText,scopeValue){
      const raw=String(rawText||'').trim();
      if(!raw)return 0;
      const scope=scopeValue||$v5('v5-study-scope')?.value||'active';
      const targetTabs=this.v5ResolveTargetTabs(scope);
      const primaryTab=this.tabs.find(t=>t.id===this.activeTabId)||targetTabs[0];
      if(!primaryTab?.state)return 0;
      const nodePool=[];
      for(const t of targetTabs){
        const list=t.state.getAllNodes?t.state.getAllNodes():[t.state.root].filter(Boolean);
        for(const n of list)nodePool.push({tab:t,node:n});
      }
      const fallbackNode=primaryTab.state.findNode(primaryTab.state.selectedNodeId)||primaryTab.state.root;
      const pairs=[];
      const stripMd=s=>v5SafeText(String(s||'').replace(/^\s*(?:[-*•]+|\d+[.)])\s+/,'').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/^`+|`+$/g,''));
      const stripQA=s=>stripMd(s).replace(/^\s*(?:domanda|question|fronte|front|risposta|answer|retro|back|d|q|r|a)\s*[:\-]\s*/i,'').trim();
      // 1. Try JSON payload first.
      let parsedJson=false;
      try{
        const cleanJson=raw.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim();
        if(cleanJson.startsWith('{')||cleanJson.startsWith('[')){
          const doc=JSON.parse(cleanJson);
          const list=Array.isArray(doc)?doc:doc?.cards;
          if(Array.isArray(list)){
            for(const row of list){
              if(row&&typeof row==='object'){
                const q=stripQA(row.question||row.q||row.front),a=stripQA(row.answer||row.a||row.back);
                if(q&&a)pairs.push({q,a,branchHint:''});
              }
            }
            parsedJson=pairs.length>0;
          }
        }
      }catch{}
      // 2. Fallback: Markdown branches + Question | Answer, Q\tA, or D:/R: / Q:/A: blocks.
      if(!parsedJson){
        const qRe=/^\s*(?:domanda|question|fronte|front|d|q)\s*[:\-]\s*(.+)$/i;
        const aRe=/^\s*(?:risposta|answer|retro|back|r|a)\s*[:\-]\s*(.+)$/i;
        let pendingQ='';
        let activeBranchHint='';
        for(const line of raw.split(/\r?\n/)){
          const cleanLine=line.trim();
          if(!cleanLine||/^[-*_]{3,}$/.test(cleanLine)||/^```/.test(cleanLine))continue;
          const headingMatch=/^#{1,6}\s+(.+)$/.exec(cleanLine);
          if(headingMatch&&!cleanLine.includes('|')){
            activeBranchHint=stripMd(headingMatch[1]).replace(/^\d+[.)]\s*/,'').replace(/^ramo\s*\d*\s*[:\-]\s*/i,'').trim();
            pendingQ='';
            continue;
          }
          const noBullet=cleanLine.replace(/^\s*(?:[-*•]+|\d+[.)])\s+/,'').replace(/\*\*([^*]+)\*\*/g,'$1');
          const delim=noBullet.includes('|')?'|':(noBullet.includes('\t')?'\t':null);
          if(delim){
            const parts=noBullet.split(delim);
            const q=stripQA(parts[0]),a=stripQA(parts.slice(1).join(' '));
            const isHeader=/^(?:domanda|question|fronte|front|-+)$/i.test(q)&&/^(?:risposta|answer|retro|back|-+)$/i.test(a);
            if(!isHeader&&q&&a){pairs.push({q,a,branchHint:activeBranchHint});pendingQ='';continue;}
            if(isHeader){pendingQ='';continue;}
          }
          const qm=qRe.exec(noBullet);
          if(qm){pendingQ=stripMd(qm[1]);continue;}
          const am=aRe.exec(noBullet);
          if(am&&pendingQ){pairs.push({q:pendingQ,a:stripMd(am[1]),branchHint:activeBranchHint});pendingQ='';continue;}
        }
      }
      if(!pairs.length)return 0;
      const matchNode=(q,a,branchHint)=>{
        const hay=(q+' '+a+' '+(branchHint||'')).toLocaleLowerCase();
        const hintLow=String(branchHint||'').trim().toLocaleLowerCase();
        let bestTab=primaryTab,best=fallbackNode,bestScore=0;
        for(const item of nodePool){
          const label=String(item.node?.text||'').trim().toLocaleLowerCase();
          if(label.length<3)continue;
          const bonus=(item.tab.id===primaryTab.id?0.1:0)+(hintLow&&hintLow===label?8:(hintLow&&hintLow.includes(label)?3:0));
          if(hay.includes(label)&&(label.length+bonus)>bestScore){bestTab=item.tab;best=item.node;bestScore=label.length+bonus;}
        }
        return {tab:bestTab,node:best};
      };
      this.studyCards ||= [];
      const existing=new Set(this.studyCards.map(c=>String(c.sourceTabId||'')+'|'+String(c.question||'').toLocaleLowerCase()));
      let added=0;
      for(const {q,a,branchHint} of pairs.slice(0,80)){
        const qClean=q.slice(0,240),aClean=a.slice(0,700);
        if(qClean.length<3||aClean.length<1)continue;
        const target=matchNode(qClean,aClean,branchHint);
        const key=(target.tab?.id||primaryTab.id)+'|'+qClean.toLocaleLowerCase();
        if(existing.has(key))continue;
        const card=this.v5CreateManualCard({question:qClean,answer:aClean,tabId:target.tab?.id||primaryTab.id,nodeId:target.node?.id});
        if(card){card.manual=false;card.googleAiMode=true;existing.add(key);added++;}
      }
      if(added){this.scheduleSave();this.restartFlashcards();}
      return added;
    };
    NeuroMapApp.prototype.v5AcceptChanged=function(){
      const card=this.v5CurrentCard(),node=card&&this.v5FindStudyNode(card);if(!card||!node)return;
      const msg=globalThis.GlaukaI18n?.translate('Confermare che questa domanda e risposta sono ancora corrette per il nodo aggiornato?')||'Confermare che questa domanda e risposta sono ancora corrette per il nodo aggiornato?';
      const tr=(it,en)=>globalThis.GlaukaI18n?.pair(it,en)??it;
      const apply=()=>{const tab=this.tabs.find(t=>t.id===card.sourceTabId);card.sourceSignature=this.v5Signature(node,tab?.state);card.srStatus=0;card.sr={dueAt:0,lastReviewedAt:0,intervalDays:0,reviews:0,lapses:0};this.scheduleSave();this.restartFlashcards();};
      if(this.nmAsk)return this.nmAsk({title:tr('Conferma','Confirm'),message:msg,choices:[{value:'cancel',text:tr('Annulla','Cancel')},{value:'ok',text:tr('Conferma','Confirm'),primary:true}]}).then(v=>{if(v==='ok')apply();});
      if(confirm(msg))apply();
    };
    NeuroMapApp.prototype.v5ExportCards=function(){
      const payload={schema:'NeuroMap-StudyDeck-v1',createdAt:new Date().toISOString(),
        tabs:this.tabs.map(t=>({id:t.id,title:t.title})),cards:this.studyCards||[]};
      this.io.triggerDownload(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'neuromap_flashcards.json');
      this.showToast('Archivio flashcard esportato sul computer','FLASHCARD');
    };
    NeuroMapApp.prototype.v5ImportCards=async function(file){
      const doc=JSON.parse(await file.text());
      if(doc.schema!=='NeuroMap-StudyDeck-v1'||!Array.isArray(doc.cards)||doc.cards.length>3500)throw Error('Archivio di studio non valido o troppo grande');
      const mapped=[];const known=new Map(this.tabs.map(t=>[t.id,t]));
      for(const raw of doc.cards){
        const original=doc.tabs?.find(t=>t.id===raw.sourceTabId);
        const found=known.get(raw.sourceTabId)||this.tabs.find(t=>t.title===original?.title&&t.state.findNode(raw.sourceNodeId));
        if(!found)continue;
        const node=found.state.findNode(raw.sourceNodeId);
        if(!node||!raw.question||!raw.answer)continue;
        const rawSr=raw.sr&&typeof raw.sr==='object'?raw.sr:{};
        const num=v=>Number.isFinite(+v)&&+v>=0?+v:0;
        const srStatus=Number.isInteger(raw.srStatus)&&raw.srStatus>=0&&raw.srStatus<=3?raw.srStatus:0;
        mapped.push({
          id:v5CardId(),
          sourceTabId:found.id,
          sourceNodeId:String(raw.sourceNodeId),
          question:String(raw.question).slice(0,240),
          answer:String(raw.answer).slice(0,700),
          breadcrumb:typeof raw.breadcrumb==='string'?raw.breadcrumb.slice(0,200):'',
          sourceSignature:typeof raw.sourceSignature==='string'?raw.sourceSignature.slice(0,120):this.v5Signature(node,found.state),
          srStatus,
          sr:{dueAt:num(rawSr.dueAt),lastReviewedAt:num(rawSr.lastReviewedAt),intervalDays:Math.min(3650,num(rawSr.intervalDays)),easeFactor:Number.isFinite(+rawSr.easeFactor)?Math.max(1.3,Math.min(3.0,+rawSr.easeFactor)):2.5,reps:Math.floor(num(rawSr.reps)),reviews:Math.floor(num(rawSr.reviews)),lapses:Math.floor(num(rawSr.lapses))},
          manual:Boolean(raw.manual),
          googleAiMode:Boolean(raw.googleAiMode),
          createdAt:num(raw.createdAt)||Date.now()
        });
      }
      if(!mapped.length)throw Error('Nessun nodo di origine corrispondente nelle schede aperte. Importa prima le mappe originali.');
      const fingerprints=new Set(this.studyCards.map(c=>c.sourceTabId+'|'+c.sourceNodeId+'|'+c.question.toLocaleLowerCase()));
      let added=0;for(const card of mapped){const k=card.sourceTabId+'|'+card.sourceNodeId+'|'+card.question.toLocaleLowerCase();
        if(!fingerprints.has(k)){this.studyCards.push(card);fingerprints.add(k);added++;}}
      this.scheduleSave();this.restartFlashcards();this.showToast(added+' carte aggiunte','FLASHCARD');
    };
    NeuroMapApp.prototype.v5StudyContext=function(tab,root,limit=95,onlyNode=false){
      const studyRow=n=>{
        const row={id:n.id,parentId:n.parentId,text:n.text};
        const source=globalThis.NeuroMapLearningCore?.nodeSource?.(n);
        if(source)row.source={fileName:source.fileName,page:source.page,quote:source.quote,sha256:source.sha256};
        return row;
      };
      if(onlyNode&&root){
        return {lines:JSON.stringify(studyRow(root)),ids:new Set([root.id]),total:1,sampled:1};
      }
      // Wide maps are sampled across ALL main branches instead of taking only
      // the first 95 depth-first nodes. This bounds prompt cost and avoids
      // omitting an entire branch in large imported XMind projects.
      // Personal notes stay on the device: they are not part of the prompt.
      const all=[],queue=[{n:root,depth:0}];let index=0;
      while(index<queue.length && all.length<3500){
        const entry=queue[index++];all.push(entry);
        if(entry.depth<95)for(const child of entry.n.children||[])queue.push({n:child,depth:entry.depth+1});
      }
      const keep=Math.min(24,Math.floor(limit/3),all.length);
      const front=all.slice(0,keep),rest=all.slice(keep);
      const sample=[...front],slots=Math.min(limit-keep,rest.length);
      const cursor=(this._v5ContextCursor?.[tab.id]||0);
      for(let i=0;i<slots;i++){
        const idx=Math.floor(i*rest.length/slots+cursor)%rest.length;
        sample.push(rest[idx]);
      }
      if(rest.length && slots<rest.length){
        this._v5ContextCursor ||= {};
        this._v5ContextCursor[tab.id]=(cursor+Math.max(1,Math.floor(rest.length/slots/2)))%rest.length;
      }
      const ids=new Set(sample.map(x=>x.n.id));
      const lines=sample.map(({n,depth})=>'  '.repeat(Math.min(depth,6))+JSON.stringify(studyRow(n)));
      return {lines:lines.join('\n').slice(0,11500),ids,total:all.length,sampled:sample.length};
    };
    // Guardrail for occasional malformed/truncated model JSON (especially reasoning models).
    // Repair ONLY structural punctuation; never synthesize medical study content.
    function nm67StudyJSON(raw){
      const text=String(raw||'').replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
      let cleaned=text.replace(/^```(?:json)?[ \t]*\r?\n?/i,'').replace(/\r?\n?```[ \t]*$/,'').trim();
      const candidates=[cleaned];
      const first=Math.min(...['{','['].map(ch=>{const i=cleaned.indexOf(ch);return i<0?Infinity:i;}));
      const end=Math.max(cleaned.lastIndexOf('}'),cleaned.lastIndexOf(']'));
      if(Number.isFinite(first)&&end>first)candidates.push(cleaned.slice(first,end+1));
      // Only repair punctuation OUTSIDE quoted strings to preserve medical text.
      const repairSyntax=value=>{
        let out='',quoted=false,escape=false,stack=[];
        for(let i=0;i<value.length;i++){
          const ch=value[i];
          if(quoted){out+=ch;if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')quoted=false;continue;}
          if(ch==='"'){quoted=true;out+=ch;continue;}
          let next='';for(let j=i+1;j<value.length;j++){if(!/\s/.test(value[j])){next=value[j];break;}}
          if(ch===','&&(next==='}'||next===']'))continue;
          if(ch==='{'||ch==='[')stack.push(ch);
          else if(ch==='}'||ch===']')stack.pop();
          out+=ch;
          if(ch==='}'&&next==='{'&&stack.at(-1)==='[')out+=',';
        }
        return out;
      };
      const normalized=candidates.flatMap(value=>[value,repairSyntax(value)]);
      for(const attempt of normalized){try{
        const doc=JSON.parse(attempt);
        if(Array.isArray(doc)||Array.isArray(doc?.cards))return doc;
      }catch(_) { /* try another safe candidate */ }}
      const cardStart=/["']cards["']\s*:\s*\[/.exec(cleaned);
      if(cardStart){
        // Recover only COMPLETE individually parseable card objects. An
        // incomplete final object is never silently invented or stored.
        let position=cardStart.index+cardStart[0].length;
        const recovered=[];let quote=false,escaped=false,depth=0,start=-1;
        for(;position<cleaned.length && recovered.length<30;position++){
          const ch=cleaned[position];
          if(quote){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quote=false;continue;}
          if(ch==='"'){quote=true;continue;}
          if(ch==='{'){if(depth===0)start=position;depth++;}
          else if(ch==='}'&&depth>0){depth--;
            if(depth===0&&start>=0){try{const c=JSON.parse(cleaned.slice(start,position+1));
              if(c&&typeof c==='object'&&!Array.isArray(c))recovered.push(c);
            }catch(_){}start=-1;}}
          if(ch===']'&&depth===0)break;
        }
        if(recovered.length>0)return {cards:recovered,__recovered:true};
      }
      const error=new Error('Il provider ha restituito un JSON non valido o interrotto.');
      error.code='STUDY_AI_JSON';throw error;
    }
    NeuroMapApp.prototype.v5ParseAICards=function(raw,tab,ids){
      const doc=nm67StudyJSON(raw);
      const rows=Array.isArray(doc)?doc:doc?.cards;
      if(!Array.isArray(rows))throw Error('La risposta AI deve contenere un elenco cards.');
      const cards=rows.slice(0,35).map(item=>{
        if(!item||typeof item!=='object')return null;
        const node=tab.state.findNode(item.sourceId||item.sourceNodeId||item.nodeId);
        if(!node||!ids.has(node.id))return null;
        const question=v5SafeText(item.question).slice(0,240),answer=v5SafeText(item.answer).slice(0,700);
        if(question.length<7||answer.length<2)return null;
        const source=globalThis.NeuroMapLearningCore?.nodeSource?.(node)||null;
        return {id:v5CardId(),question,answer,sourceNodeId:node.id,sourceTabId:tab.id,
          sourceSignature:this.v5Signature(node,tab.state),breadcrumb:this.v5AncestorPath(tab,node),
          parentBreadcrumb:true,
          createdAt:Date.now(),srStatus:0,sr:{dueAt:0,lastReviewedAt:0,intervalDays:0,reviews:0,lapses:0},
          ...(source?{source}:{})};
      }).filter(Boolean);
      if(doc?.__recovered&&cards.length){this.v5CardStatus('Recuperate '+cards.length+' carte complete da una risposta AI imperfetta: controlla l’anteprima.');}
      return cards;
    };
    NeuroMapApp.prototype.nm67GenerateStudyBatch=async function(system,prompt,tab,ids,maxTokens){
      const options={maxTokens,timeout:85000,temperature:0.10,structured:true};
      let raw='';
      try{raw=await this.aiClient.chat(system,prompt,options);}
      catch(error){
        // Retry once only when the provider returned an empty final message.
        if(error.code!=='AI_EMPTY_CONTENT')throw error;
        this.v5CardStatus('Il modello non ha prodotto testo: riprovo con un budget maggiore…');
        raw=await this.aiClient.chat(system,prompt,{...options,maxTokens:Math.min(6000,maxTokens+1700)});
      }
      try{return this.v5ParseAICards(raw,tab,ids);}
      catch(firstError){
        if(firstError.code!=='STUDY_AI_JSON')throw firstError;
        this.v5CardStatus('Riparo la struttura JSON senza modificare i contenuti…');
        const correction='Correggi ESCLUSIVAMENTE la sintassi JSON. Mantieni sourceId, question e answer esattamente come ricevuti; scarta soltanto gli elementi incompleti. Rendi un oggetto JSON {"cards":[...]}.\n'+raw.slice(0,16000);
        const repaired=await this.aiClient.chat('Sei un validatore JSON, non creare domande o nuove risposte.',correction,
          {maxTokens:Math.min(6000,maxTokens+1100),timeout:85000,temperature:0,structured:true});
        return this.v5ParseAICards(repaired,tab,ids);
      }
    };
    NeuroMapApp.prototype.v5GenerateCards=async function(){
      if(this._v5GenRunning)return;
      if(globalThis.nmProduct?.guard&&!nmProduct.guard())return;
      if(!this.aiClient.settings.baseUrl||!this.aiClient.settings.model){this.showToast('Configura prima endpoint e modello in ✨ AI Settings','FLASHCARD');return;}
      const choice=$v5('v5-study-scope').value, count=v5Bound(Number($v5('v5-study-count').value)||10,3,30);
      const style=$v5('v5-study-prompt-style')?.value||'balanced';
      const tab=this.tabs.find(t=>t.id===this.activeTabId);
      const selected=tab.state.findNode(tab.state.selectedNodeId);
      const tasks=(choice==='all'||choice==='selectedTabs')?this.v5ResolveTargetTabs(choice).map(t=>({tab:t,root:t.state.root})):
        choice==='node'?[{tab,root:selected||tab.state.root,onlyNode:!!selected}]:
        choice==='selected'?[{tab,root:selected||tab.state.root}]:
        [{tab,root:tab.state.root}];
      const perTabCount=tasks.length>1?Math.max(3,Math.ceil(count/tasks.length)):count;
      const button=$v5('v5-generate-cards');button.disabled=true;this._v5GenRunning=true;
      const styleGuide=style==='detailed'
        ?'Modalità DETTAGLIATO: segui l’ordine dei rami e collega strettamente le domande ai dettagli specifici di ciascun ramo.'
        :(style==='core'
          ?'Modalità ESSENZIALE: concentrati solo sui concetti portanti, cause e confronti principali nell’ordine dei rami.'
          :'Modalità BILANCIATO: comprendi il contesto generale, segui l’ordine dei rami privilegiando i concetti più importanti e riformulando con chiarezza per lo studio.');
      const all=[];try{
        for(let i=0;i<tasks.length;i++){
          const item=tasks[i];this.v5CardStatus(`Generazione AI ${i+1}/${tasks.length}: ${item.tab.title}…`);
          const ctx=this.v5StudyContext(item.tab,item.root,95,!!item.onlyNode);
          if(ctx.sampled<ctx.total)this.v5CardStatus(`Scheda ${i+1}/${tasks.length}: campione distribuito su ${ctx.sampled}/${ctx.total} nodi (limite di costo per richiesta). Ripeti per coprirne altri.`);
          const system='Sei un esaminatore attento alla precisione. Formula domande di richiamo attivo sui contenuti FORNITI, senza aggiungere informazioni non presenti. Rispondi solo JSON valido, senza Markdown.';
          const user=`Scheda: ${item.tab.title}. ${styleGuide} Genera ${perTabCount} domande DIFFERENTI nell’ordine dei rami che valutino collegamenti, cause, spiegazioni o confronto fra concetti, non mere elencazioni. Usa soltanto i dati contenuti nella mappa. Gli appunti personali non sono nel testo e non vanno inventati. Se un nodo riporta source, quella è l'unica pagina citabile. Per ogni carta restituisci: {"sourceId":"id esatto di un nodo", "question":"domanda concisa nella lingua selezionata", "answer":"risposta rigorosa nella lingua selezionata, basata sulla mappa"}. JSON di forma {"cards":[...]}. Non inventare dati: dove manca evidenza fai una domanda limitata ai termini presenti. Ogni sourceId deve appartenere all'elenco dato.\nMAPPA:\n${ctx.lines}`;
          const cards=await this.nm67GenerateStudyBatch(system,user,item.tab,ctx.ids,Math.min(5400,1100+perTabCount*285));
          all.push(...cards);
        }
        if(!all.length)throw Error('Nessuna carta AI valida. Controlla che il provider riporti gli ID dei nodi.');
        this._v5PendingCards=all;
        $v5('v5-study-preview-text').value=JSON.stringify(all.map(c=>({sourceTabId:c.sourceTabId,sourceNodeId:c.sourceNodeId,question:c.question,answer:c.answer})),null,2);
        $v5('v5-study-preview-count').textContent=`${all.length} carte proposte · puoi correggerle prima del salvataggio`;
        this.v5PaintStudyPreview();
        $v5('v5-study-preview').classList.remove('hidden');
        this.v5CardStatus('Domande pronte. Controlla e conferma l’anteprima.');
      }catch(error){console.warn('Generazione flashcard:',error);this.v5CardStatus('Errore: '+error.message);this.showToast(error.message,'FLASHCARD AI');}
      finally{button.disabled=false;this._v5GenRunning=false;}
    };
    NeuroMapApp.prototype.v5RegenerateStale=async function(){
      if(this._v5GenRunning)return;
      if(globalThis.nmProduct?.guard&&!nmProduct.guard())return;
      if(!this.aiClient.settings.baseUrl||!this.aiClient.settings.model){this.showToast('Configura prima ✨ AI Settings','FLASHCARD');return;}
      const old=(this.studyCards||[]).filter(c=>this.v5Staleness(c)==='stale');
      if(!old.length){this.showToast('Nessuna carta con origine modificata. Le carte senza nodo restano archiviate.','STUDIO');return;}
      const groups=[];
      for(const card of old){let g=groups.find(x=>x.tab.id===card.sourceTabId);
        if(!g){const tab=this.tabs.find(t=>t.id===card.sourceTabId);if(!tab)continue;
          g={tab,cards:[]};groups.push(g);}
        if(g.cards.length<10)g.cards.push(card);
      }
      const groupsToRun=groups.slice(0,8),button=$v5('v5-regenerate-stale');button.disabled=true;this._v5GenRunning=true;
      const proposals=[];
      try{
        for(let j=0;j<groupsToRun.length;j++){
          const {tab,cards}=groupsToRun[j];
          this.v5CardStatus(`Aggiorno le carte obsolete ${j+1}/${groupsToRun.length} · ${tab.title}…`);
          const ids=new Set(cards.map(c=>c.sourceNodeId));
          const entries=cards.map(c=>{
            const n=tab.state.findNode(c.sourceNodeId);
            const path=[];let v=n;for(let k=0;v&&k<12;k++){path.unshift(v.text);v=tab.state.findNode(v.parentId);}
            return {sourceId:n.id,path:path.join(' › '),node:n.text,
              children:(n.children||[]).map(x=>x.text).slice(0,18),
              previousQuestion:c.question,previousAnswer:c.answer};
          });
          const system='Sei un esaminatore. Riesamina domande preesistenti dopo modifiche alle mappe. Usa solo il nuovo contesto, senza inventare fatti. Restituisci soltanto JSON valido.';
          const prompt=`Per ciascuna voce restituisci una domanda e una risposta aggiornate, mantenendo sourceId esatto. Se la vecchia domanda è ancora corretta, puoi riutilizzarla. Restituisci {"cards":[{"sourceId":"...","question":"...","answer":"..."}]}. Voce aggiornate:\n${JSON.stringify(entries)}`;
          proposals.push(...await this.nm67GenerateStudyBatch(system,prompt,tab,ids,Math.min(5200,900+cards.length*280)));
        }
        if(!proposals.length)throw Error('Il provider non ha restituito domande aggiornate valide.');
        this._v5PendingCards=proposals;
        $v5('v5-study-preview-text').value=JSON.stringify(proposals.map(c=>({sourceTabId:c.sourceTabId,sourceNodeId:c.sourceNodeId,question:c.question,answer:c.answer})),null,2);
        $v5('v5-study-preview-count').textContent=`${proposals.length} carte riviste · controllale prima di confermare`;
        this.v5PaintStudyPreview();
        $v5('v5-study-preview').classList.remove('hidden');
      }catch(error){this.showToast(error.message,'AI STUDIO');this.v5CardStatus(error.message);}
      finally{button.disabled=false;this._v5GenRunning=false;}
    };
    NeuroMapApp.prototype.v5PaintStudyPreview=function(){
      const text=$v5('v5-study-preview-text');if(!text)return;
      if(!document.getElementById('v5-study-preview-css')){
        const sheet=document.createElement('style');sheet.id='v5-study-preview-css';
        sheet.textContent='.v5-study-preview-list{display:grid;gap:8px;max-height:min(52vh,420px);overflow:auto;margin:0 0 8px}.v5-study-draft{display:grid;gap:6px;border:1px solid var(--nm-skin-stroke,#74869e);border-radius:12px;padding:8px}.v5-study-draft input,.v5-study-draft textarea{width:100%;box-sizing:border-box;min-width:0}.v5-study-draft textarea{min-height:44px;max-height:72px}.v5-study-draft .v4-secondary{width:max-content;justify-self:start;background:transparent;font-weight:500}#v5-study-preview .v5-study-top{position:sticky;bottom:0;z-index:2;padding-top:6px}#v5-study-preview-apply.v4-primary{min-width:11rem;font-weight:700}@media(max-width:980px),(max-height:560px){.v5-review-modal{max-height:calc(100dvh - 12px);overflow:auto}.v5-study-preview-list{max-height:none;overflow:visible}}';
        document.head.append(sheet);
      }
      let host=document.getElementById('v5-study-preview-list');
      if(!host){host=document.createElement('div');host.id='v5-study-preview-list';host.className='v5-study-preview-list';text.before(host);}
      host.replaceChildren();
      let rows;try{rows=JSON.parse(text.value);}catch(_){return;}
      if(!Array.isArray(rows))return;
      const tr=(it,en)=>globalThis.GlaukaI18n?.pair(it,en)??it;
      rows.forEach((row,index)=>{
        const card=document.createElement('div');card.className='v5-study-draft';
        const q=document.createElement('input');q.value=row.question||'';q.maxLength=240;q.setAttribute('aria-label',tr('Domanda','Question'));
        const a=document.createElement('textarea');a.value=row.answer||'';a.maxLength=700;a.rows=2;a.setAttribute('aria-label',tr('Risposta','Answer'));
        const write=()=>{row.question=q.value;row.answer=a.value;text.value=JSON.stringify(rows,null,2);};
        q.addEventListener('input',write);a.addEventListener('input',write);
        const drop=document.createElement('button');drop.type='button';drop.className='v4-secondary';drop.textContent=tr('Scarta','Discard');
        drop.addEventListener('click',()=>{rows.splice(index,1);text.value=JSON.stringify(rows,null,2);this.v5PaintStudyPreview();});
        card.append(q,a);
        const pending=(this._v5PendingCards||[]).find(c=>c.sourceNodeId===row.sourceNodeId&&c.sourceTabId===row.sourceTabId);
        if(pending?.source)globalThis.NeuroMapSourceUI?.chip?.(card,pending.source);
        card.append(drop);host.append(card);
      });
      text.hidden=true;
    };
    NeuroMapApp.prototype.v5CommitCards=function(){
      let changed;try{changed=JSON.parse($v5('v5-study-preview-text').value);}catch(_){this.showToast('JSON nell’anteprima non valido','FLASHCARD');return;}
      if(!Array.isArray(changed)||changed.length>160){this.showToast('L’anteprima deve contenere fino a 160 carte','FLASHCARD');return;}
      const expected=new Map((this._v5PendingCards||[]).map(c=>[c.sourceTabId+'|'+c.sourceNodeId,c]));
      const newCards=[];
      for(const item of changed){const baseline=expected.get(item.sourceTabId+'|'+item.sourceNodeId);
        if(!baseline)continue;
        const q=v5SafeText(item.question).slice(0,240),a=v5SafeText(item.answer).slice(0,700);
        if(!q||!a)continue;
        newCards.push({...baseline,id:v5CardId(),question:q,answer:a});
      }
      if(!newCards.length){this.showToast('Nessuna domanda valida da salvare','FLASHCARD');return;}
      let fresh=0,updated=0;
      for(const c of newCards){const old=this.studyCards.find(x=>x.sourceTabId===c.sourceTabId&&x.sourceNodeId===c.sourceNodeId&&x.question.toLocaleLowerCase()===c.question.toLocaleLowerCase());
        if(old){if(old.answer!==c.answer || old.sourceSignature!==c.sourceSignature){
          old.answer=c.answer;old.sourceSignature=c.sourceSignature;old.breadcrumb=c.breadcrumb;old.srStatus=0;
          old.sr={dueAt:0,lastReviewedAt:0,intervalDays:0,reviews:old.sr?.reviews||0,lapses:old.sr?.lapses||0};updated++;}}
        else{this.studyCards.push(c);fresh++;}
      }
      $v5('v5-study-preview').classList.add('hidden');this._v5PendingCards=[];
      this.scheduleSave();$v5('flash-filter').value='all';this.restartFlashcards();
      this.showToast(`${fresh} nuove carte, ${updated} risposte aggiornate · esporta il mazzo per backup`,'STUDIO AI');
    };

    // Track cards when a node's content changes; fingerprint check is live, no
    // expensive traversal or card re-generation on every keypress.
    const v5Close0=NeuroMapApp.prototype.closeTab;
    NeuroMapApp.prototype.closeTab=function(id){const previous=this.tabs.length;
      const result=v5Close0.call(this,id);
      if(this.tabs.length<previous){this.v5CardStatusIfOpen();}
      return result;
    };
    NeuroMapApp.prototype.v5CardStatusIfOpen=function(){if(!$v5('flash-modal').classList.contains('hidden'))this.restartFlashcards();};
    const v5Del0=NeuroMapApp.prototype.deleteSelected;
    NeuroMapApp.prototype.deleteSelected=function(){
      if(this.state.selectedRelationshipId){this.v5DeleteRelation();return;}
      v5Del0.call(this);
    };
    const v5SelectNode0=NeuroMapApp.prototype.selectNode;
    NeuroMapApp.prototype.selectNode=function(...args){this.v5CloseRelation();return v5SelectNode0.apply(this,args);};

    const v5Bind0=NeuroMapApp.prototype.bindUI;
    NeuroMapApp.prototype.bindUI=function(){
      v5Bind0.call(this);
      const on=(id,fn)=>$v5(id)?.addEventListener('click',fn);
      on('v5-reset-map-fonts',()=>{const nodes=this.state.getAllNodes().filter(n=>n.fontSize!=null);
        if(!nodes.length)return;this.state.pushHistory();nodes.forEach(n=>n.fontSize=null);this.markChanged();this.showToast('Profilo tipografico riapplicato a tutta la mappa','STILE');});
      on('v5-font-reset',()=>{const nodes=this.v5BulkNodes().filter(n=>n.fontSize!=null);
        if(!nodes.length)return;this.state.pushHistory();nodes.forEach(n=>n.fontSize=null);this.markChanged();});
      $v5('v5-font-preset').addEventListener('change',e=>this.v5SetPreset(e.target.value));
      let scaleStart=false;
      $v5('v5-font-scale').addEventListener('pointerdown',()=>{if(!scaleStart){this.state.pushHistory();scaleStart=true;}});
      $v5('v5-font-scale').addEventListener('input',e=>{
        if(!scaleStart){this.state.pushHistory();scaleStart=true;}
        this.state.typographyScale=Number(e.target.value)/100;
        $v5('v5-font-scale-value').textContent=e.target.value+'%';
        if(!this._v5ScaleFrame)this._v5ScaleFrame=requestAnimationFrame(()=>{this._v5ScaleFrame=null;this.recalculateAndRender();});
      });
      $v5('v5-font-scale').addEventListener('change',()=>{scaleStart=false;this.markChanged();});
      // Capture cancels the v4 single-node slider handler; keep one undo step.
      const slider=$v5('inspector-fontsize-slider');let fontStart=false;
      slider.addEventListener('pointerdown',()=>{if(!fontStart){this.state.pushHistory();fontStart=true;}},true);
      slider.addEventListener('input',e=>{
        e.stopImmediatePropagation();if(!fontStart){this.state.pushHistory();fontStart=true;}
        this.v5BulkFont(Number(slider.value));
      },true);
      slider.addEventListener('change',e=>{e.stopImmediatePropagation();fontStart=false;this.markChanged();},true);
      on('v5-rel-close',()=>this.v5CloseRelation());
      $v5('v5-rel-label').addEventListener('change',e=>this.v5ChangeRelation({label:e.target.value.trim()||'Relazione'}));
      $v5('v5-rel-label').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}if(e.key==='Escape')this.v5CloseRelation();});
      $v5('v5-rel-color').addEventListener('change',e=>this.v5ChangeRelation({color:e.target.value}));
      $v5('v5-rel-line-style')?.addEventListener('change',e=>{const v=e.target.value;this.v5ChangeRelation({lineStyle:['solid','dotted','long-dash'].includes(v)?v:undefined});});
      $v5('v5-rel-arrow-style')?.addEventListener('change',e=>{const v=e.target.value;this.v5ChangeRelation({arrowStyle:['none','both'].includes(v)?v:undefined});});
      on('v5-rel-reset-curve',()=>this.v5ResetRelationCurve());
      on('v5-rel-reverse',()=>{const r=this.state.findRelationship(this.state.selectedRelationshipId);
        if(r){const patch={fromId:r.toId,toId:r.fromId};
          if(r.controlPoints?.cp1&&r.controlPoints?.cp2)patch.controlPoints={cp1:{...r.controlPoints.cp2},cp2:{...r.controlPoints.cp1}};
          this.v5ChangeRelation(patch);}});
      on('v5-rel-delete',()=>this.v5DeleteRelation());
      // Contextual Google AI Mode (full branch path context) and Google Images (term) under the AI section.
      const nodeActions=document.getElementById('ctx-group-node');
      if(nodeActions){
        const buildGoogleAIModeBtn=()=>{
          const b=document.createElement('button');b.id='v5-ctx-google-ai';b.type='button';b.className='ctx-item';
          const sp=document.createElement('span');sp.textContent='Cerca con Google (AI Mode)';b.append(sp);
          b.onclick=()=>{
            const node=this.state?.findNode?.(this.state.selectedNodeId)||this.state?.root;
            const label=String(node?.text||'').replace(/\s+/g,' ').trim();
            if(!label){this.hideMenus();return;}
            const path=this.aiNodePath?this.aiNodePath(node):label;
            const kids=(node?.children||[]).slice(0,6).map(c=>String(c?.text||'').replace(/\s+/g,' ').trim()).filter(Boolean);
            const kidsPart=kids.length?` (sottorami: ${kids.join(', ')})`:'';
            const q=`Spiega il concetto "${label}" nel contesto "${path}"${kidsPart}`;
            window.open?.('https://www.google.com/search?udm=50&q='+encodeURIComponent(q.slice(0,900)),'_blank','noopener,noreferrer');
            this.hideMenus();
          };
          return b;
        };
        const buildGoogleImagesBtn=()=>{
          const b=document.createElement('button');b.id='v5-ctx-google-images';b.type='button';b.className='ctx-item';
          const sp=document.createElement('span');sp.textContent='Cerca immagini su Google';b.append(sp);
          b.onclick=()=>{
            const node=this.state?.findNode?.(this.state.selectedNodeId)||this.state?.root;
            const term=String(node?.text||'').replace(/\s+/g,' ').trim();
            if(!term){this.hideMenus();return;}
            window.open?.('https://www.google.com/search?tbm=isch&q='+encodeURIComponent(term.slice(0,180)),'_blank','noopener,noreferrer');
            this.hideMenus();
          };
          return b;
        };
        const aiAudit=document.getElementById('btn-ai-audit');
        const aiBtnG=buildGoogleAIModeBtn(),imgBtnG=buildGoogleImagesBtn();
        if(aiAudit?.parentElement){
          aiAudit.after(aiBtnG,imgBtnG);
        }else{
          nodeActions.append(aiBtnG,imgBtnG);
        }
      }
      const canvas=this.canvas;
      const activePointers=new Set();
      globalThis.addEventListener?.('blur',()=>activePointers.clear());
      // Hit testing + dragging are intercepted in capture phase so pan and image drag keep working unchanged.
      canvas.addEventListener('pointerdown',e=>{
        activePointers.add(e.pointerId);
        if(activePointers.size>1){
          if(this._v5Candidate||this._v5RelHandleDrag)this.nmCancelDrag();
          return;
        }
        // Recall owns canvas gestures; do not start a competing node drag.
        const recall=this.renderer._nmLearnRecall;
        if(recall?.state===this.state&&recall.tabId===this.activeTabId)return;
        // Alt is an explicit nesting/detach modifier, even when held BEFORE
        // pointerdown. Capture it here to avoid the native canvas pan handler.
        if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey)return;
        const handleHit=this.v5RelationHandleHit?.(e.clientX,e.clientY,{pointerType:e.pointerType});
        if(handleHit){
          const rel=handleHit.item;
          const fromL=this.layout.getLayout(rel.fromId),toL=this.layout.getLayout(rel.toId);
          if(!fromL||!toL)return;
          e.preventDefault();e.stopImmediatePropagation();canvas.focus?.({preventScroll:true});
          const initialSnapshot=this.state.createSnapshot();
          const originalControlPoints=rel.controlPoints?.cp1&&rel.controlPoints?.cp2
            ?{cp1:{...rel.controlPoints.cp1},cp2:{...rel.controlPoints.cp2}}:null;
          let baseOffsets;
          if(originalControlPoints){
            baseOffsets={cp1:{...originalControlPoints.cp1},cp2:{...originalControlPoints.cp2}};
          }else{
            const c=this.renderer.computeRelationshipCurve(fromL,toL,rel);
            const geo=globalThis.NeuroMapCanvasGeometry;
            if(geo?.relationshipControlOffsets&&geo?.rectFromLayout){
              baseOffsets=geo.relationshipControlOffsets(geo.rectFromLayout(fromL),geo.rectFromLayout(toL),c);
            }else{
              const rnd=v=>Math.round(v5Bound(v,-6000,6000)*10)/10;
              baseOffsets={cp1:{dx:rnd(c.cp1x-fromL.x),dy:rnd(c.cp1y-fromL.y)},cp2:{dx:rnd(c.cp2x-toL.x),dy:rnd(c.cp2y-toL.y)}};
            }
          }
          this._v5RelHandleDrag={state:this.state,tabId:this.activeTabId,relId:rel.id,handle:handleHit.handle,
            pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,moved:false,initialSnapshot,originalControlPoints,baseOffsets};
          this.renderer.hoveredRelHandle={relId:rel.id,handle:handleHit.handle};
          canvas.style.cursor='grabbing';
          canvas.setPointerCapture?.(e.pointerId);
          this.requestRender();return;
        }
        const hit=this.findHit(e.clientX,e.clientY);
        if(hit?.type==='relationship'){
          e.preventDefault();e.stopImmediatePropagation();canvas.focus({preventScroll:true});this.v5SelectRelation(hit.item.id);return;
        }
        if(hit?.type==='node'&&hit.item.side!=='root'&&!this.relationshipSourceId){
          const nodeIds=NeuroMapDrag.dragIds(this,hit.item.id);
          if(!nodeIds.length)return;
          if(e.altKey){
            e.preventDefault();e.stopImmediatePropagation();
            canvas.focus({preventScroll:true});this.hideMenus();this.closeEditor(true);
            if(!this.state.selectedNodeIds.includes(hit.item.id))this.selectNode(hit.item.id);
          }
          this._v5Candidate={state:this.state,root:this.state.root,tabId:this.activeTabId,nodeIds,nodeId:NeuroMapDrag.dragAnchor(this.state,hit.item.id,nodeIds),startX:e.clientX,startY:e.clientY,pointerId:e.pointerId,moving:false,targetId:null};
          canvas.setPointerCapture(e.pointerId);
        }
      },true);
      canvas.addEventListener('pointermove',e=>{
        const hd=this._v5RelHandleDrag;
        if(hd&&e.pointerId===hd.pointerId){
          e.stopImmediatePropagation();e.preventDefault();
          if(hd.state!==this.state||hd.tabId!==this.activeTabId){this.v5CancelRelHandleDrag?.();return;}
          if(!hd.moved&&Math.hypot(e.clientX-hd.startX,e.clientY-hd.startY)<=2)return;
          hd.moved=true;
          const rel=this.state.findRelationship(hd.relId);
          const anchorL=rel&&this.layout.getLayout(hd.handle==='cp1'?rel.fromId:rel.toId);
          if(!rel||!anchorL)return;
          const world=this.renderer.screenToWorld(e.clientX,e.clientY);
          const dx=Math.round(v5Bound(world.x-anchorL.x,-6000,6000)*10)/10;
          const dy=Math.round(v5Bound(world.y-anchorL.y,-6000,6000)*10)/10;
          if(!rel.controlPoints||!rel.controlPoints.cp1||!rel.controlPoints.cp2){
            rel.controlPoints={cp1:{...hd.baseOffsets.cp1},cp2:{...hd.baseOffsets.cp2}};
          }
          rel.controlPoints[hd.handle]={dx,dy};
          canvas.style.cursor='grabbing';
          this.requestRender();return;
        }
        const d=this._v5Candidate;
        if(d&&e.pointerId===d.pointerId){
          const dist=Math.hypot(e.clientX-d.startX,e.clientY-d.startY);
          if(dist>7)d.moving=true;
          if(d.moving){e.stopImmediatePropagation();e.preventDefault();
            const dragHit=this.findHit(e.clientX,e.clientY);
            const hoverId=dragHit?.type==='node'?dragHit.item.id:null;
            if(d.hoverId!==hoverId||!hoverId||Math.hypot(e.clientX-(d.hoverX??e.clientX),e.clientY-(d.hoverY??e.clientY))>6){
              d.hoverId=hoverId;d.hoverSince=Date.now();d.hoverX=e.clientX;d.hoverY=e.clientY;
            }
            d.dropIntent=this.nm612ResolveDrop(d.nodeId,e.clientX,e.clientY,{
              nodeIds:d.nodeIds,altKey:e.altKey,childIntent:!!hoverId&&Date.now()-d.hoverSince>=380
            });
            d.targetId=d.dropIntent?.targetId||null;
            this.nm612DropIndicator(d.dropIntent,e.clientX,e.clientY);
            this.v5DragVisual(d,e.clientX,e.clientY);
            canvas.style.cursor='grabbing';return;
          }
        }
        const hh=this.v5RelationHandleHit?.(e.clientX,e.clientY,{pointerType:e.pointerType});
        const nextH=hh?{relId:hh.item.id,handle:hh.handle}:null;
        const prevH=this.renderer.hoveredRelHandle||null;
        if((prevH?.relId||null)!==(nextH?.relId||null)||(prevH?.handle||null)!==(nextH?.handle||null)){
          this.renderer.hoveredRelHandle=nextH;
          if(nextH)canvas.style.cursor='grab';
          else if(prevH)canvas.style.cursor='grab';
          this.requestRender();
        }
        const r=this.v5RelationHit(e.clientX,e.clientY);
        const id=r?.item.id||null;if(this.state.hoveredRelationshipId!==id){this.state.hoveredRelationshipId=id;this.requestRender();}
      },true);
      const finish=e=>{
        activePointers.delete(e.pointerId);
        const hd=this._v5RelHandleDrag;
        if(hd&&e.pointerId===hd.pointerId){
          e.preventDefault();e.stopImmediatePropagation();
          this._v5RelHandleDrag=null;
          try{if(e.pointerId!=null&&canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch{}
          canvas.style.cursor='grab';
          if(hd.moved&&hd.state===this.state&&hd.tabId===this.activeTabId){
            this.state.pushHistorySnapshot(hd.initialSnapshot);
            this.v5SyncRelationPanel?.(this.state.findRelationship(hd.relId));
            this.markChanged();
          }else{
            this.requestRender();
          }
          return;
        }
        const d=this._v5Candidate;if(!d||e.pointerId!==d.pointerId)return;
        this._v5Candidate=null;
        this.v5DragVisualClear();this.nm612DropIndicator(null);
        try{if(e.pointerId!=null&&canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch{}
        if(!d.moving)return;
        e.preventDefault();e.stopImmediatePropagation();
        if(d.state!==this.state||d.tabId!==this.activeTabId){canvas.style.cursor='grab';return;}
        const releaseHit=this.findHit(e.clientX,e.clientY);
        const releaseId=releaseHit?.type==='node'?releaseHit.item.id:null;
        const stablePreview=d.dropIntent&&d.previewX!=null&&d.previewY!=null&&Math.hypot(e.clientX-d.previewX,e.clientY-d.previewY)<=6&&Boolean(d.previewAlt)===Boolean(e.altKey);
        const intent=stablePreview?d.dropIntent:this.nm612ResolveDrop(d.nodeId,e.clientX,e.clientY,{
          nodeIds:d.nodeIds,altKey:e.altKey,childIntent:!!releaseId&&releaseId===d.hoverId&&Date.now()-d.hoverSince>=380
        });
        const success=this.nmDragCommit(d.nodeId,intent,e.clientX,e.clientY,d.nodeIds);
        if(success){const en=document.documentElement?.lang==='en';this.showToast(en?('Branch '+(intent.kind==='detach'?'detached':'moved')+' · Ctrl+Z to undo'):('Ramo '+(intent.kind==='detach'?'sganciato':'spostato')+' · Ctrl+Z annulla'),en?'BRANCH':'RAMI');}
        canvas.style.cursor='grab';
      };
      canvas.addEventListener('pointerup',finish,true);
      canvas.addEventListener('pointercancel',e=>{
        activePointers.delete(e.pointerId);
        if(this._v5RelHandleDrag?.pointerId===e.pointerId){this.v5CancelRelHandleDrag?.();return;}
        if(this._v5Candidate?.pointerId===e.pointerId)this.nmCancelDrag();
      },true);
      canvas.addEventListener('lostpointercapture',e=>{activePointers.delete(e.pointerId);},true);
      canvas.addEventListener('dblclick',e=>{const hit=this.v5RelationHit(e.clientX,e.clientY);
        if(hit){e.stopImmediatePropagation();this.v5SelectRelation(hit.item.id);$v5('v5-rel-label').focus();$v5('v5-rel-label').select();}},true);
      canvas.addEventListener('contextmenu',e=>{const hit=this.v5RelationHit(e.clientX,e.clientY);
        if(hit){e.preventDefault();e.stopImmediatePropagation();this.v5SelectRelation(hit.item.id);}},true);
      document.addEventListener('keydown',e=>{
  if(e.target?.closest?.('.nm-creative-shade,#nm-drawing-toolbar,#nm-ai-studio'))return;
        if(e.key==='Escape' && this._v5RelHandleDrag){e.preventDefault();e.stopImmediatePropagation();this.v5CancelRelHandleDrag?.();return;}
        if(e.key==='Escape' && this._v5Candidate){this.nmCancelDrag();}
      },true);
      // v4 flashcard keyboard navigation uses _flashDeck; skip those handlers
      // and use the new cross-tab deck instead.
      $v5('flash-filter').replaceChildren(...[
        ['due','In scadenza / mai studiate'],['all','Tutte le carte'],['active','Solo scheda attiva'],['subtree','Sotto-albero selezionato'],['review','Difficili da ripassare'],['stale','Da aggiornare / nodo mancante']
      ].map(([value,label])=>{const el=document.createElement('option');el.value=value;el.textContent=label;return el;}));
      $v5('flash-filter').value='due';
      on('v5-generate-cards',()=>this.v5GenerateCards());
      on('v5-regenerate-stale',()=>this.v5RegenerateStale());
      on('v5-export-cards',()=>this.v5ExportCards());
      on('v5-import-cards',()=> $v5('v5-import-file').click());
      $v5('v5-import-file').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;
        try{await this.v5ImportCards(file);}catch(err){this.showToast(err.message,'FLASHCARD');}});
      on('v5-remove-card',()=>this.v5DeleteCard());
      on('v5-card-update',()=>this.v5AcceptChanged());
      on('v5-study-preview-close',()=>$v5('v5-study-preview').classList.add('hidden'));
      on('v5-study-preview-apply',()=>this.v5CommitCards());
      // Keep Esc local to the preview, without closing the study player underneath.
      document.addEventListener('keydown',e=>{
  if(e.target?.closest?.('.nm-creative-shade,#nm-drawing-toolbar,#nm-ai-studio'))return;if(e.key==='Escape'&&!$v5('v5-study-preview').classList.contains('hidden')){
        e.preventDefault();e.stopImmediatePropagation();$v5('v5-study-preview').classList.add('hidden');}},true);
      on('flash-teleport',()=>{const c=this.v5CurrentCard();if(!c)return;
        if(!this.v5FindStudyNode(c)){this.showToast('Il nodo di origine non esiste più','STUDIO');return;}
        this.closeFlashcards();this.teleportToNode(c.sourceNodeId,c.sourceTabId);
      });
      // Suppress v4's legacy teleport callback (calls this.flashcardNode)
      // by intercepting before bubble handlers of the same element.
      $v5('flash-teleport').addEventListener('click',e=>{
        e.stopImmediatePropagation();e.preventDefault();const c=this.v5CurrentCard();if(!c)return;
        if(!this.v5FindStudyNode(c))return;
        this.closeFlashcards();this.teleportToNode(c.sourceNodeId,c.sourceTabId);
      },true);
      $v5('flash-modal').addEventListener('keydown',e=>{
        if(e.target.matches('input,textarea,select'))return;
        if(['ArrowLeft','ArrowRight'].includes(e.key)){
          e.preventDefault();e.stopImmediatePropagation();
          this._v5CardIndex=v5Bound((this._v5CardIndex||0)+(e.key==='ArrowRight'?1:-1),0,Math.max(0,(this._v5Deck?.length||0)-1));
          this._flashShowAnswer=false;this.renderFlashcard();
        }
      },true);
      // v4 already handles Space and 1/2/3 via overridable methods.
    };

