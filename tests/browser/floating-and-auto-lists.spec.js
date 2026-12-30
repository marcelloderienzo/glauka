const {test,expect}=require('@playwright/test');
for(const platform of ['desktop','android']){
 async function boot(page){await page.setViewportSize({width:platform==='android'?393:1280,height:852});await page.addInitScript(()=>{localStorage.setItem('nm6_welcome_seen','1');localStorage.setItem('nm6_locale','it');});await page.goto(platform==='android'?'http://127.0.0.1:5173/app/index.html':'http://127.0.0.1:5174/index.html');await page.waitForFunction(()=>window.neuroMapApp?.renderer&&window.NeuroMapCaption?.automaticListsEnabled);await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));neuroMapApp.importHierarchy({text:'Mappa',children:[{text:'Ramo centrale',children:[]}]},{newTab:true});});}
 test(platform+' independent branches do not inherit central continuation limits',async({page})=>{
  await boot(page);const result=await page.evaluate(async()=>{
   const a=neuroMapApp,s=a.state,r=s.root;r.layoutMode='clockwise';r.layoutDistribution={enabled:true,height:480,overflowMode:'expand'};
   const external=s.addChildNode(r.id,a.layout,'Argomento libero');external.isFloating=true;external.floatingPosition={x:900,y:300};a.markChanged();
   // Unknown-parent projections have no continuation page for independent topics.
   const natural=a.layout.predictContinuation?.(external.id);
   a.layout.predictContinuation=()=>({blocked:true});a.nmAsk=async()=> 'cancel';
   const child=s.addChildNode(external.id,a.layout,'Figlio libero');const grandchild=child&&s.addChildNode(child.id,a.layout,'Nipote libero');
   const rejected=s.addChildNode(r.children[0].id,a.layout,'Da bloccare');await Promise.resolve();
   return {child:child?.text,grandchild:grandchild?.text,rejected:rejected===null,floating:external.isFloating,mode:r.layoutMode,naturalBlocked:natural?.blocked};
  });expect(result.child).toBe('Figlio libero');expect(result.grandchild).toBe('Nipote libero');expect(result.rejected).toBe(true);expect(result.floating).toBe(true);expect(result.mode).toBe('clockwise');
 });
 test(platform+' typed numbering is literal until automatic lists are explicitly enabled',async({page})=>{
  await boot(page);expect(await page.evaluate(()=>NeuroMapCaption.automaticListsEnabled())).toBe(false);
  await page.evaluate(()=>{neuroMapApp.selectNode(neuroMapApp.state.root.children[0].id);neuroMapApp.editSelected();});
  const input=page.locator('#inline-editor-input');await input.fill('1) Primo');await input.press('Enter');await expect(input).toBeHidden();expect(await page.evaluate(()=>neuroMapApp.state.root.children[0].text)).toBe('1) Primo');
  await page.locator(platform==='android'?'#glauka-style-open':'#btn-toggle-inspector').click();
  const setting=page.locator('#glauka-automatic-lists');
  if(!await setting.isVisible().catch(()=>false)){
   const more=page.locator('#inspector-sidebar .glauka-text-more > summary');
   if(await more.isVisible().catch(()=>false)){await more.scrollIntoViewIfNeeded();await more.click();}
  }
  await setting.scrollIntoViewIfNeeded();
  await setting.check();await expect(setting).toBeChecked();
  await page.evaluate(()=>neuroMapApp.editSelected());await input.fill('1) Primo');await input.press('End');await input.press('Enter');await expect(input).toHaveValue('1) Primo\n2) ');await input.press('Escape');
  await page.reload();await page.waitForFunction(()=>window.NeuroMapCaption?.automaticListsEnabled);expect(await page.evaluate(()=>NeuroMapCaption.automaticListsEnabled())).toBe(true);
 });
 test(platform+' floating maps never overlap central map and stay interactive as independent maps',async({page})=>{
  await boot(page);
  const res=await page.evaluate(()=>{
   const a=neuroMapApp;
   a.importHierarchy({text:'Tessuti',children:[
    {text:'Epiteliale',children:[{text:'Rivestimento',children:[]}]},
    {text:'Connettivo',children:[{text:'Matrice',children:[]},{text:'Cellule',children:[]}]},
    {text:'Muscolare',children:[]}
   ]},{newTab:true});
   const s=a.state;
   const ecm=s.addFloatingNode?s.addFloatingNode(180,10,'ECM'):(()=>{const n={id:s.generateId(),parentId:s.root.id,text:'ECM',isFloating:true,floatingPosition:{x:180,y:10},side:'right',children:[]};s.root.children.push(n);return n;})();
   const child1=s.addSiblingNode(ecm.id,a.layout);
   child1.text='fatta di';
   const child2=s.addSiblingNode(child1.id,a.layout);
   child2.text='fibre';
   child1.sidePinned='left';child1.side='left';
   a.recalculateAndRender();
   const box=id=>{const m=a.layout.getLayout(id);return m?{x:m.x,y:m.y,minX:m.x-m.width/2,maxX:m.x+m.width/2,minY:m.y-m.height/2,maxY:m.y+m.height/2}:null;};
   const overlap=(b1,b2)=>b1&&b2&&b1.maxX>b2.minX&&b2.maxX>b1.minX&&b1.maxY>b2.minY&&b2.maxY>b1.minY;
   const centralIds=[],floatIds=[ecm.id,child1.id,child2.id];
   const walk=(n)=>{if(n.isFloating)return;centralIds.push(n.id);for(const c of n.children||[])walk(c);};
   walk(s.root);
   let anyOverlap=false;
   for(const cid of centralIds)for(const fid of floatIds)if(overlap(box(cid),box(fid)))anyOverlap=true;
   return {
    parent1:child1?.parentId===ecm.id,
    parent2:child2?.parentId===ecm.id,
    anyOverlap,
    leftSide:box(child1.id).x<box(ecm.id).x,
    rightSide:box(child2.id).x>box(ecm.id).x
   };
  });
  expect(res.parent1).toBe(true);
  expect(res.parent2).toBe(true);
  expect(res.anyOverlap).toBe(false);
  expect(res.leftSide).toBe(true);
  expect(res.rightSide).toBe(true);
 });
 test(platform+' dragging a floating branch onto another side stays inside that floating map with clear preview and Undo',async({page})=>{
  await boot(page);
  const setup=await page.evaluate(()=>{
   const a=neuroMapApp;
   a.importHierarchy({text:'Tessuti',children:[
    {text:'Epiteliale',children:[]},
    {text:'Muscolare',children:[]}
   ]},{newTab:true});
   const s=a.state;
   const ecm=s.addFloatingNode?s.addFloatingNode(460,120,'ECM'):(()=>{const n={id:s.generateId(),parentId:s.root.id,text:'ECM',isFloating:true,floatingPosition:{x:460,y:120},side:'right',children:[]};s.root.children.push(n);return n;})();
   const child1=s.addSiblingNode(ecm.id,a.layout);
   child1.text='fatta di';
   const child2=s.addSiblingNode(child1.id,a.layout);
   child2.text='fibre';
   a.recalculateAndRender();
   a.fitToScreen();
   a.requestRender();
   const m1=a.layout.getLayout(child1.id),mEcm=a.layout.getLayout(ecm.id),mEp=a.layout.getLayout(s.root.children[0].id),mMu=a.layout.getLayout(s.root.children[1].id);
   const start=a.renderer.worldToScreen(m1.x,m1.y);
   const dest=a.renderer.worldToScreen(mEcm.x-Math.max(120,mEcm.width),mEcm.y);
   const ep=a.renderer.worldToScreen(mEp.x,mEp.y);
   const muDest=a.renderer.worldToScreen(mMu.x,mMu.y-mMu.height*0.6);
   return {rootId:s.root.id,ecmId:ecm.id,child1Id:child1.id,start,dest,ep,muDest};
  });
  await page.mouse.move(setup.start.x,setup.start.y);
  await page.mouse.down();
  await page.mouse.move(setup.dest.x,setup.dest.y,{steps:12});
  const preview=page.locator('#nm-drag-preview');
  await expect(preview).toHaveAttribute('data-drop','valid');
  await expect(preview).toHaveAttribute('data-intent','place');
  await expect(preview).toHaveAttribute('data-parent-id',setup.ecmId);
  await expect(page.locator('#nm-drag-status')).toContainText('ECM');
  await page.mouse.up();
  const after=await page.evaluate(({ecmId,child1Id})=>{
   const a=neuroMapApp,n=a.state.findNode(child1Id),m1=a.layout.getLayout(child1Id),mEcm=a.layout.getLayout(ecmId);
   return {parentId:n?.parentId,sidePinned:n?.sidePinned,leftOfEcm:m1.x<mEcm.x};
  },setup);
  expect(after.parentId).toBe(setup.ecmId);
  expect(after.sidePinned).toBe('left');
  expect(after.leftOfEcm).toBe(true);
  await page.evaluate(()=>{neuroMapApp.state.undo();neuroMapApp.recalculateAndRender();});
  const afterUndo=await page.evaluate(({ecmId,child1Id})=>{
   const a=neuroMapApp,n=a.state.findNode(child1Id),m1=a.layout.getLayout(child1Id),mEcm=a.layout.getLayout(ecmId);
   return {parentId:n?.parentId,sidePinned:n?.sidePinned,rightOfEcm:m1.x>mEcm.x};
  },setup);
  expect(afterUndo.parentId).toBe(setup.ecmId);
  expect(afterUndo.sidePinned).not.toBe('left');
  expect(afterUndo.rightOfEcm).toBe(true);

  await page.mouse.move(setup.ep.x,setup.ep.y);
  await page.mouse.down();
  await page.mouse.move(setup.muDest.x,setup.muDest.y,{steps:10});
  await expect(preview).toHaveAttribute('data-drop','valid');
  const statusText=await page.locator('#nm-drag-status').textContent();
  expect((statusText||'').trim().length).toBeGreaterThan(3);
  await page.mouse.up();
 });
}
