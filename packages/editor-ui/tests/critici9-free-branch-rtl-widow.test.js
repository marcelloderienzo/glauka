'use strict';
/* Critici9 regressions: widow control, drag-to-empty detach, RTL shaping,
   plain-language free-branch copy. */
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Core=require('../../map-core');
const vm=require('node:vm');
const composeDrag=require('./helpers/compose-drag-preview.cjs');
const root=path.join(__dirname,'..','..','..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');

test('wrap never strands one short word on the last line',()=>{
  const lines=Core.wrapLabelText('Dieci parole circa per provare: il ramo deve restare',44);
  assert.ok(lines.length>1);
  assert.notEqual(lines[lines.length-1],'restare');
  assert.equal(lines.join(' '),'Dieci parole circa per provare: il ramo deve restare');
  const long=Core.wrapLabelText('il ramo deve restare leggibile anche quando il testo cresce molto e i vicini si spostano per fare spazio senza coprire nessuna lettera della mappa il ramo deve restare',44);
  assert.ok(long[long.length-1].split(' ').length>=2,long.join(' | '));
  assert.equal(long.join(' '),'il ramo deve restare leggibile anche quando il testo cresce molto e i vicini si spostano per fare spazio senza coprire nessuna lettera della mappa il ramo deve restare');
});

test('Alt+drag far into empty canvas detaches; plain far drop stays attached (product contract)',()=>{
  const ctx={};vm.runInNewContext(composeDrag(),{globalThis:ctx});
  const drag=ctx.NeuroMapDrag;
  const nodes={
    root:{id:'root',side:'root',text:'Centro',children:[]},
    a:{id:'a',parentId:'root',side:'right',text:'Ramo',children:[]},
    b:{id:'b',parentId:'root',side:'right',text:'Altro',children:[]},
  };
  nodes.root.children=[nodes.a,nodes.b];
  const metrics={root:{x:0,y:0,width:160,height:54},a:{x:300,y:-80,width:120,height:38},b:{x:300,y:80,width:120,height:38}};
  const app={
    state:{root:nodes.root,branchStyle:'buzan-curve',
      findNode:id=>nodes[id]||null,getAllNodes:()=>Object.values(nodes)},
    layout:{getLayout:id=>metrics[id]||null,viewNodes:new Map()},
    renderer:{camera:{zoom:1,x:720,y:450},
      worldToScreen:(x,y)=>({x:x+720,y:y+450}),
      screenToWorld:(x,y)=>({x:x-720,y:y-450})},
    findHit:()=>null,
  };
  // Plain far drop: stays attached to the map (empty-side contract).
  const far=drag.resolve(app,'a',150,780,{});
  assert.notEqual(far.kind,'detach');
  // Alt+far drop: explicit detach into a free branch.
  const alt=drag.resolve(app,'a',150,780,{altKey:true});
  assert.equal(alt.kind,'detach');
  // Near the map (below sibling): still a lane placement, not a detach.
  const near=drag.resolve(app,'a',1020,600,{});
  assert.notEqual(near.kind,'detach');
});

test('Buzan label shapes RTL lines whole instead of per glyph (desktop+android)',()=>{
  for(const rel of ['apps/desktop-shared/editor/renderer.js','apps/android/editor/renderer.js']){
    const src=read(rel);
    assert.match(src,/direction='rtl'/,rel);
    assert.match(src,/u0590/,rel);
    assert.match(src,/node\.isFloating&&plain/,rel+' free-root pill');
    assert.match(src,/!node\.objectArt&&!node\.isFloating/,rel+' floating label not mirrored');
  }
});

test('free-branch copy is plain language (ramo libero, not nodo/Canvas)',()=>{
  const ctxMenu=read('apps/desktop-shared/editor/context-menu-refresh.js');
  assert.match(ctxMenu,/Nuovo ramo libero qui/);
  assert.match(ctxMenu,/Spazio vuoto/);
  assert.doesNotMatch(ctxMenu,/Nuovo nodo libero/);
  assert.match(read('apps/desktop-shared/editor/app-summary-image.js'),/text:'Ramo libero'/);
  assert.match(read('apps/android/editor/app-bind-ui.js'),/text:'Ramo libero'/);
  const hint=read('packages/editor-ui/drag-preview-preview.js');
  assert.match(hint,/Lascia qui: ramo libero, senza collegamento/);
});
