'use strict';
const composeStateSource=require('../../../packages/editor-ui/tests/helpers/compose-state-source.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=composeStateSource('android');
const Core=require('../../../apps/desktop-shared/editor/source-lens-core.js');
const Work=require('../../../packages/editor-ui/work-core.js');
const State=new Function('NeuroMapCore','NeuroMapSourceCore','NeuroMapWorkCore',
 source+'\nreturn MindMapStateMachine;')({continuationSettings:v=>v},Core,Work);
const sha='a'.repeat(64);
const reference=()=>Core.normalize({id:'src_12345678',kind:'pdf',title:'Atlas',fileName:'source.pdf',
 sha256:sha,page:3,quote:'Original wording',createdAt:'2026-10-23T10:00:00Z'});
const hierarchy=()=>({id:'root',text:'Map',side:'root',children:[
 {id:'a',text:'First',side:'right',parentId:'root',children:[],sourceRefs:[reference()]},
 {id:'b',text:'Second',side:'right',parentId:'root',
  taskDependsOn:['a'],taskStatus:'doing',startDate:'2026-10-23',dueDate:'2026-10-25',children:[]}
]});
test('Android retains validated Source Lens citations and source fingerprint in snapshots',()=>{
 const old=hierarchy(),copy=State.cloneTree(old);
 assert.equal(copy.children[0].sourceRefs[0].sha256,sha);
 assert.equal(copy.children[0].sourceRefs[0].quote,'Original wording');
 copy.children[0].sourceRefs[0].quote='Edited';
 assert.equal(old.children[0].sourceRefs[0].quote,'Original wording');
});
test('Android keeps stable task dependencies and explicit dates when cloning',()=>{
 const value=State.cloneTree(hierarchy());
 assert.deepEqual(value.children[1].taskDependsOn,['a']);
 assert.equal(value.children[1].startDate,'2026-10-23');
 assert.equal(value.children[1].dueDate,'2026-10-25');
 assert.equal(value.children[1].taskStatus,'doing');
});
test('Android refuses dangling and cyclic dependencies without mutation',()=>{
 const state=new State();state.root=hierarchy();state.images=[];state.relationships=[];
 const before=JSON.stringify(state.root);
 assert.equal(state.setNodeTaskDependencies('a',['missing']),false);
 assert.equal(state.setNodeTaskDependencies('a',['b']),false);
 assert.equal(JSON.stringify(state.root),before);
 assert.equal(state.setNodeTaskDependencies('b',[]),true);
 assert.deepEqual(state.findNode('b').taskDependsOn,[]);
 assert.equal(state.undo(),true);
 assert.deepEqual(state.findNode('b').taskDependsOn,['a']);
});
test('Android import has guarded reference remapping for dependent fields',()=>{
 const composeAppSource=require('../../../packages/editor-ui/tests/helpers/compose-app-source.cjs');
const js=composeAppSource('android');
 for(const literal of ['const ids=new Map(),pairs=',"ids.get(id)","studyHotspots:(img.studyHotspots||[])","NeuroMapSourceCore.normalizeAll(topic.sourceRefs)"])
  assert.ok(js.includes(literal),'Missing '+literal);
});


test('collapsed subtrees count toward the 3,500-node safety limit',()=>{
 const state=new State();
 state.root={id:'root',text:'Root',children:[{id:'a',text:'Hidden',
  collapsed:true,children:[{id:'b',text:'Still present',children:[]}]}]};
 assert.equal(state.getAllNodes().length,2);
 assert.equal(state.getNodeCountIncludingCollapsed(),3);
});
test('PDF citations keep the 16-reference limit when copying snapshots',()=>{
 const many=Array.from({length:30},(_,i)=>({...reference(),id:'src_'+String(i).padStart(8,'0')}));
 const data={id:'root',text:'Root',sourceRefs:many,children:[]};
 assert.equal(State.cloneTree(data).sourceRefs.length,16);
});

test('Android and Desktop cloneRelationships sanitize and roundtrip controlPoints, lineStyle and arrowStyle',()=>{
 const desktopSource=composeStateSource('desktop-shared');
 const DesktopState=new Function('NeuroMapCore','NeuroMapSourceCore','NeuroMapWorkCore','nm70PreferredGap',
  desktopSource+'\nreturn MindMapStateMachine;')({continuationSettings:v=>v},Core,Work,()=>150);
 const input=[
  {
   id:'r1',fromId:'a',toId:'b',label:'Sculpted',color:'#38bdf8',
   controlPoints:{cp1:{dx:123.456,dy:-99999},cp2:{dx:-45.24,dy:88888}},
   lineStyle:'dotted',arrowStyle:'both'
  },
  {
   id:'r2',fromId:'a',toId:'b',label:'Defaults',color:'#f43f5e',
   controlPoints:{cp1:{dx:Number.NaN,dy:10},cp2:{dx:5,dy:5}},
   lineStyle:'dashed',arrowStyle:'end'
  },
  {
   id:'r3',fromId:'a',toId:'b',label:'Invalid',color:'#f43f5e',
   controlPoints:{cp1:{dx:Infinity,dy:0},cp2:{dx:0,dy:0}},
   lineStyle:'zigzag',arrowStyle:'triple'
  }
 ];
 for(const [name,Cls] of [['android',State],['desktop',DesktopState]]){
  const cloned=Cls.cloneRelationships(input);
  assert.deepEqual(cloned[0].controlPoints,{cp1:{dx:123.5,dy:-6000},cp2:{dx:-45.2,dy:6000}},name+' clamps & rounds');
  assert.equal(cloned[0].lineStyle,'dotted',name+' keeps dotted');
  assert.equal(cloned[0].arrowStyle,'both',name+' keeps both');
  assert.equal('controlPoints' in cloned[1],false,name+' drops NaN controlPoints');
  assert.equal('lineStyle' in cloned[1],false,name+' omits default dashed');
  assert.equal('arrowStyle' in cloned[1],false,name+' omits default end');
  assert.equal('controlPoints' in cloned[2],false,name+' drops Infinity controlPoints');
  assert.equal('lineStyle' in cloned[2],false,name+' drops invalid lineStyle');
  assert.equal('arrowStyle' in cloned[2],false,name+' drops invalid arrowStyle');
  const st=new Cls();st.root=hierarchy();st.images=[];st.relationships=Cls.cloneRelationships(input.slice(0,1));
  st.pushHistory();
  st.relationships[0].controlPoints.cp1.dx=250;
  st.relationships[0].lineStyle='long-dash';
  st.relationships[0].arrowStyle='none';
  assert.equal(st.undo(),true,name+' undo');
  assert.equal(st.relationships[0].controlPoints.cp1.dx,123.5);
  assert.equal(st.relationships[0].lineStyle,'dotted');
  assert.equal(st.relationships[0].arrowStyle,'both');
  assert.equal(st.redo(),true,name+' redo');
  assert.equal(st.relationships[0].controlPoints.cp1.dx,250);
  assert.equal(st.relationships[0].lineStyle,'long-dash');
  assert.equal(st.relationships[0].arrowStyle,'none');
 }
});
