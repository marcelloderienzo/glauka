'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm');
const composeGraphics=require('./helpers/compose-graphics.cjs');
const composeDrag=require('./helpers/compose-drag-preview.cjs');
const composeStateSource=require('./helpers/compose-state-source.cjs');
const fs=require('node:fs'),path=require('node:path');
const Core=require('../../map-core');

function loadGraphics(){
 const sandbox={globalThis:{},console,Math,Map,Set,Array,Object,Number,String,Boolean,JSON,Promise,Date};
 sandbox.globalThis=sandbox;
 sandbox.window=sandbox;
 vm.runInNewContext(composeGraphics(),sandbox);
 return sandbox.NeuroMapGraphics;
}

function loadDrag(){
 const ctx={};
 vm.runInNewContext(composeDrag(),{globalThis:ctx});
 return ctx.NeuroMapDrag;
}

function loadAppPlatform(platform){
 const graphics=loadGraphics();
 const colors=['#f43f5e','#8b5cf6','#06b6d4','#10b981','#f59e0b','#ec4899','#3b82f6','#84cc16','#f97316','#14b8a6'];
 const stateSrc=composeStateSource(platform);
 const State=new Function(
  'NeuroMapCore','localStorage','nm70PreferredGap','ColorUtils','HARMONIC_PALETTE','THEME_PALETTES',
  stateSrc+'\nreturn MindMapStateMachine;'
 )(Core,{getItem:()=>null,setItem:()=>{}},()=>150,{lighten:h=>h},colors,{default:colors});
 const layoutPath=path.join(__dirname,'..','..','..','apps',platform,'editor','layout.js');
 const layoutSrc=fs.readFileSync(layoutPath,'utf8');
 const measureCtx={font:'',measureText:t=>({width:Math.max(24,String(t||'').length*8)})};
 const doc={createElement:()=>({getContext:()=>measureCtx})};
 const gThis={NeuroMapGraphics:graphics,NeuroMapCore:Core,document:doc,window:{}};
 gThis.window=gThis;
 const clampGap=value=>Number.isFinite(+value)?Math.max(30,Math.min(220,+value)):150;
 const Layout=new Function(
  'globalThis','window','document','NeuroMapGraphics','NeuroMapCore','computeAutoNodeWidth','nm68ClampGap','Math',
  layoutSrc+'\nreturn OrganicLayoutEngine;'
 )(gThis,gThis.window,doc,graphics,Core,txt=>Math.max(68,String(txt||'').length*8+24),clampGap,Math);
 return {State,Layout};
}

function boxFor(m){
 return {minX:m.x-m.width/2,maxX:m.x+m.width/2,minY:m.y-m.height/2,maxY:m.y+m.height/2};
}

function boxesOverlap(a,b,pad=0){
 return a.maxX+pad>b.minX && b.maxX+pad>a.minX && a.maxY+pad>b.minY && b.maxY+pad>a.minY;
}

test('separateFloatingIslands pushes overlapping floating maps clear without mutating floatingPosition',()=>{
 const g=loadGraphics();
 const root={
  id:'root',side:'root',text:'Central',
  children:[
   {id:'c1',side:'right',parentId:'root',children:[]},
   {
    id:'f1',side:'right',parentId:'root',isFloating:true,floatingPosition:{x:120,y:0},
    children:[{id:'fc1',side:'right',parentId:'f1',children:[]}]
   },
   {
    id:'f2',side:'right',parentId:'root',isFloating:true,floatingPosition:{x:140,y:10},
    children:[{id:'fc2',side:'right',parentId:'f2',children:[]}]
   },
   {
    id:'f3',side:'right',parentId:'root',isFloating:true,floatingPosition:{x:-700,y:-500},
    children:[]
   }
  ]
 };
 const metrics=new Map([
  ['root',{x:0,y:0,width:140,height:40,attachInX:-70,attachOutX:70,attachInY:0,attachOutY:0}],
  ['c1',{x:200,y:0,width:120,height:34,attachInX:140,attachOutX:260,attachInY:0,attachOutY:0}],
  ['f1',{x:120,y:0,width:110,height:36,attachInX:65,attachOutX:175,attachInY:0,attachOutY:0}],
  ['fc1',{x:260,y:0,width:100,height:30,attachInX:210,attachOutX:310,attachInY:0,attachOutY:0}],
  ['f2',{x:140,y:10,width:110,height:36,attachInX:85,attachOutX:195,attachInY:10,attachOutY:10}],
  ['fc2',{x:280,y:10,width:100,height:30,attachInX:230,attachOutX:330,attachInY:10,attachOutY:10}],
  ['f3',{x:-700,y:-500,width:110,height:36,attachInX:-755,attachOutX:-645,attachInY:-500,attachOutY:-500}]
 ]);
 const layout={
  nodeLayoutMap:metrics,
  getLayout(id){return metrics.get(id)||null;},
  subtreeIds(n){const ids=[];const st=[n];while(st.length){const cur=st.pop();ids.push(cur.id);for(const ch of cur.children||[])st.push(ch);}return ids;},
  getSubtreeBoundingBox(n){
   let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   for(const id of this.subtreeIds(n)){const m=metrics.get(id);if(!m)continue;minX=Math.min(minX,m.x-m.width/2);maxX=Math.max(maxX,m.x+m.width/2);minY=Math.min(minY,m.y-m.height/2);maxY=Math.max(maxY,m.y+m.height/2);}
   return {minX,maxX,minY,maxY,width:maxX-minX,height:maxY-minY};
  },
  shiftSubtree(n,dx,dy){
   for(const id of this.subtreeIds(n)){const m=metrics.get(id);if(m){m.x+=dx;m.y+=dy;m.attachInX+=dx;m.attachOutX+=dx;m.attachInY+=dy;m.attachOutY+=dy;}}
  }
 };
 g.separateFloatingIslands(layout,root);
 assert.deepEqual(root.children[1].floatingPosition,{x:120,y:0});
 assert.deepEqual(root.children[2].floatingPosition,{x:140,y:10});
 const centralIds=['root','c1'],f1Ids=['f1','fc1'],f2Ids=['f2','fc2'];
 for(const a of centralIds)for(const b of [...f1Ids,...f2Ids])assert.equal(boxesOverlap(boxFor(metrics.get(a)),boxFor(metrics.get(b)),30),false,`${a} overlaps ${b}`);
 for(const a of f1Ids)for(const b of f2Ids)assert.equal(boxesOverlap(boxFor(metrics.get(a)),boxFor(metrics.get(b)),30),false,`${a} overlaps ${b}`);
 assert.equal(metrics.get('f3').x,-700);
 assert.equal(metrics.get('f3').y,-500);
});

for(const platform of ['desktop-shared','android']){
 test(`${platform}: floating root treats Enter/sibling creation and left/right branches as an independent map`,()=>{
  const {State:StateCtor,Layout:LayoutCtor}=loadAppPlatform(platform);
  assert.ok(StateCtor,'State class exported');
  assert.ok(LayoutCtor,'Layout class exported');
  const state=new StateCtor();
  state.initStarterTree('Central');
  const c=state.addChildNode(state.root.id,'Centrale');
  assert.ok(c);
  const f=state.addFloatingNode?state.addFloatingNode(180,10,'ECM'):(()=>{const n={id:state.generateId(),parentId:state.root.id,text:'ECM',isFloating:true,floatingPosition:{x:180,y:10},side:'right',children:[]};state.root.children.push(n);return n;})();
  const fc1=state.addSiblingNode(f.id,'fatta di');
  assert.equal(fc1.parentId,f.id,'Enter / sibling on floating root must create a child inside floating map');
  const fc2=state.addSiblingNode(fc1.id,'cellule');
  assert.equal(fc2.parentId,f.id,'Sibling of floating child must stay inside floating map');
  fc1.sidePinned='left';fc1.side='left';
  const fcLeftSib=state.addSiblingNode(fc1.id,'fibre');
  assert.equal(fcLeftSib.parentId,f.id);
  assert.equal(fcLeftSib.sidePinned,'left');

  const layout=new LayoutCtor();
  layout.computeLayout(state.root,state.thresholdY);
  const mf=layout.getLayout(f.id),mc1=layout.getLayout(fc1.id),mc2=layout.getLayout(fc2.id),mRoot=layout.getLayout(state.root.id),mC=layout.getLayout(c.id);
  assert.ok(mc1.x<mf.x,'left-pinned floating branch lies left of floating root');
  assert.ok(mc2.x>mf.x,'right floating branch lies right of floating root');
  for(const central of [mRoot,mC])for(const fl of [mf,mc1,mc2])assert.equal(boxesOverlap(boxFor(central),boxFor(fl),20),false,'floating map must not overlap central map');
 });
}

test('drag inside a floating island stays scoped to that floating island and supports left/right, child, and undo',()=>{
 const drag=loadDrag();
 const root={id:'root',side:'root',text:'Central',layoutMode:'fluid',children:[]};
 const central={id:'c1',parentId:'root',side:'right',text:'Ramo centrale',children:[]};
 const froot={id:'f1',parentId:'root',isFloating:true,floatingPosition:{x:520,y:80},side:'right',text:'ECM',children:[]};
 const fc1={id:'fc1',parentId:'f1',side:'right',text:'fatta di',children:[]};
 const fc2={id:'fc2',parentId:'f1',side:'right',text:'fibre',children:[]};
 froot.children.push(fc1,fc2);
 root.children.push(central,froot);
 const positions=new Map([
  ['root',[0,0,120,38]],
  ['c1',[200,0,110,32]],
  ['f1',[520,80,100,36]],
  ['fc1',[680,55,95,30]],
  ['fc2',[680,105,95,30]]
 ]);
 const layout={
  camera:{zoom:1},presentationRoot:null,nodeLayoutMap:new Map(),viewNodes:new Map(),primaryGapX:150,
  getLayout(id){const p=positions.get(id);return p?{x:p[0],y:p[1],width:p[2],height:p[3]}:null;},
  getSubtreeBoundingBox(n){
   let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   const st=[n];while(st.length){const cur=st.pop();const m=this.getLayout(cur.id);if(m){minX=Math.min(minX,m.x-m.width/2);maxX=Math.max(maxX,m.x+m.width/2);minY=Math.min(minY,m.y-m.height/2);maxY=Math.max(maxY,m.y+m.height/2);}for(const ch of cur.children||[])st.push(ch);}
   return {minX,maxX,minY,maxY,width:maxX-minX,height:maxY-minY};
  }
 };
 const state={
  root,undoStack:[],selectedNodeId:null,selectedNodeIds:[],
  findNode(id){const st=[this.root];while(st.length){const n=st.pop();if(n.id===id)return n;for(const ch of n.children||[])st.push(ch);}return null;},
  pushHistory(){this.undoStack.push(JSON.stringify(this.root));},
  normalizeChildrenOrder(p){p.children.forEach((n,i)=>n.customOrder=i);}
 };
 const app={
  state,layout,
  renderer:{camera:{zoom:1},worldToScreen:(x,y)=>({x:x+100,y:y+100}),screenToWorld:(x,y)=>({x:x-100,y:y-100})},
  findHit:(sx,sy)=>{
   const wx=sx-100,wy=sy-100;
   for(const [id,[nx,ny,w,h]] of positions)if(Math.abs(wx-nx)<=w/2&&Math.abs(wy-ny)<=h/2)return {type:'node',item:state.findNode(id)};
   return null;
  }
 };

 // 1) Drag fc1 to the left side of floating root f1 (world x = 400, y = 80 -> screen 500, 180)
 const leftIntent=drag.resolve(app,'fc1',500,180,{});
 assert.equal(leftIntent.kind,'place');
 assert.equal(leftIntent.parentId,'f1');
 assert.equal(leftIntent.side,'left');
 assert.equal(drag.apply(app,state,'fc1',leftIntent,app.renderer.screenToWorld(500,180),true),true);
 assert.equal(state.findNode('fc1').parentId,'f1');
 assert.equal(state.findNode('fc1').sidePinned,'left');
 assert.equal(state.findNode('fc1').side,'left');

 // 2) Drag fc1 onto fc2 with altKey to nest fc1 under fc2 inside the floating island (fc2 screen = 780, 205)
 const beforeChild=JSON.stringify(state.root);
 const childIntent=drag.resolve(app,'fc1',780,205,{altKey:true});
 assert.equal(childIntent.kind,'child');
 assert.equal(childIntent.targetId,'fc2');
 assert.equal(drag.apply(app,state,'fc1',childIntent,app.renderer.screenToWorld(780,205),true),true);
 assert.equal(state.findNode('fc1').parentId,'fc2');
 assert.equal(Boolean(state.findNode('fc1').isFloating),false);

 // Undo restores exact tree before child nest
 state.root=JSON.parse(state.undoStack.pop());
 assert.equal(JSON.stringify(state.root),beforeChild);

 // 3) Hovering fc1 near its floating root center keeps in-place (cannot self-nest floating child into own root body)
 const centerIntent=drag.resolve(app,'fc1',620,180,{});
 assert.equal(centerIntent.kind,'keep');

 // 4) Dragging the floating root itself to free canvas space keeps detach
 const detachIntent=drag.resolve(app,'f1',750,350,{});
 assert.equal(detachIntent.kind,'detach');
});
