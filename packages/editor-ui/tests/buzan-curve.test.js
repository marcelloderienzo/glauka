const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
new Function(require('./helpers/compose-graphics.cjs')())();
const geom=(dir=1,dy=-160,depth=1)=>({
  dir,startX:0,startY:0,
  endX:dir*180,endY:dy,
  underlineEndX:dir*320,underlineEndY:dy,
  startWidth:16,endWidth:4,strokeScale:1,
  cLayout:{x:dir*250,y:dy-14,depth,textWidth:120,fontSize:15,width:148},
});
test('buzan segment ends exactly at the junction, zero overshoot (right, up)',()=>{
  const c=NeuroMapGraphics.buzanCurve(geom(1,-160));
  assert.equal(c.junction.x,320);
  assert.equal(c.junction.y,-160);
  assert.equal(c.tip,c.junction);
  const last=c.center[c.center.length-1];
  assert.equal(last.x,320);assert.equal(last.y,-160);
  for(const p of [...c.upper,...c.lower])assert.ok(p.x<=320+3,'no spike beyond junction: '+p.x);
  assert.ok(c.angle<0&&c.angle>=-0.40,'label slopes up, clamped: '+c.angle);
  assert.ok(!/NaN|Infinity/.test(c.path));
});
test('buzan junction continuity: parent end width equals child start width',()=>{
  const widths=[1,2,3,4,5].map(d=>{
    const c=NeuroMapGraphics.buzanCurve(geom(1,-80,d));
    return [c.startWidth,c.endWidth];
  });
  for(let i=0;i<widths.length-1;i++)
    assert.equal(widths[i][1],widths[i+1][0],'level '+(i+1)+' end = level '+(i+2)+' start');
  assert.ok(widths[0][0]>=14,'primary trunk is thick');
  assert.ok(widths[2][1]<=2,'leaf junction is thin');
  const parent=NeuroMapGraphics.buzanCurve(geom(1,-160,1));
  const child=NeuroMapGraphics.buzanCurve({...geom(1,-260,2),
    startX:parent.junction.x,startY:parent.junction.y,
    underlineEndX:560,underlineEndY:-260,cLayout:{x:480,y:-274,depth:2}});
  assert.equal(child.start.x,parent.junction.x);
  assert.equal(child.start.y,parent.junction.y);
  assert.equal(child.startWidth,parent.endWidth);
});
test('buzan curve mirrors on the left without upside-down text or overshoot',()=>{
  const up=NeuroMapGraphics.buzanCurve(geom(-1,-160));
  const down=NeuroMapGraphics.buzanCurve(geom(-1,160));
  assert.ok(up.angle>0&&up.angle<=0.40,'left-up label readable: '+up.angle);
  assert.ok(down.angle<0&&down.angle>=-0.40,'left-down label readable: '+down.angle);
  assert.equal(up.junction.x,-320);
  for(const p of [...up.upper,...up.lower])assert.ok(p.x>=-320-3,'no spike beyond junction: '+p.x);
});
test('buzan taper is monotonic and finite for flat, steep and tiny branches',()=>{
  for(const dy of [0,-4,4,-600,600]){
    const c=NeuroMapGraphics.buzanCurve(geom(1,dy));
    assert.ok(Number.isFinite(c.angle)&&Math.abs(c.angle)<=0.73);
    assert.ok(!/NaN|Infinity/.test(c.path));
    for(let i=1;i<c.widths.length;i++)
      assert.ok(c.widths[i]<=c.widths[i-1]+1e-9,'width never grows toward junction');
  }
  const tiny=NeuroMapGraphics.buzanCurve({dir:1,startX:0,startY:0,endX:30,endY:6,
    underlineEndX:70,underlineEndY:6,startWidth:8,endWidth:3,strokeScale:1,
    cLayout:{x:50,y:-8,depth:3}});
  assert.ok(!/NaN|Infinity/.test(tiny.path));
  assert.equal(tiny.junction.x,70);
});
test('buzan shape cache invalidates on geometry change',()=>{
  global.Path2D=class{constructor(path){this.path=path;}};
  const node={},g=geom(1,-120);
  const first=NeuroMapGraphics.buzanShape(g,node);
  assert.equal(NeuroMapGraphics.buzanShape({...g},node),first);
  const moved=NeuroMapGraphics.buzanShape({...g,endY:-40,underlineEndY:-40},node);
  assert.notEqual(moved,first);
  assert.notEqual(moved.angle,first.angle);
});
test('radial is no longer selectable; legacy rendering remains for old maps',()=>{
  const root=path.resolve(__dirname,'..','..','..');
  const core=require(path.join(root,'packages/editor-ui/map-style-core.js'));
  assert.ok(!core.BRANCHES.includes('radial'),'radial removed from style branches');
  assert.ok(core.PRESETS.every(p=>p.branchStyle!=='radial'),'no radial preset');
  for(const rel of ['apps/desktop-shared/editor/media.js','apps/android/editor/media.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    const setter=src.split('nm54Style')[1]?.slice(0,300)||'';
    assert.ok(!/'radial'/.test(setter),rel+' style setter rejects radial');
  }
  const renderer=fs.readFileSync(path.join(root,'apps/desktop-shared/editor/renderer.js'),'utf8');
  assert.match(renderer,/branchStyle==='radial'/,'legacy radial maps still render');
});

test('buzan label baseline rests on the ribbon upper edge (gap 0-2px)',()=>{
  for(const dir of [1,-1])for(const dy of [-160,0,160])for(const depth of [1,2,3]){
    const c=NeuroMapGraphics.buzanCurve(geom(dir,dy,depth));
    assert.ok(Math.abs(c.label.gapPx)<=2,'gap within 2px: '+c.label.gapPx);
    // Every baseline sample is inside the ribbon outline vertically:
    // distance from centreline never exceeds half width.
    c.label.path.forEach((pt,i)=>{
      const d=Math.hypot(pt.x-c.center[i].x,pt.y-c.center[i].y);
      assert.ok(d<=c.widths[i]/2+1e-6,'baseline on ribbon at sample '+i);
      assert.ok(pt.y<=c.center[i].y+1e-6,'baseline on upper edge, sample '+i);
    });
  }
});
test('buzan glyph angle equals local tangent; label ends just before junction',()=>{
  const c=NeuroMapGraphics.buzanCurve(geom(1,-160,1));
  for(const dist of [10,40,80,120]){
    const pt=NeuroMapGraphics.buzanLabelPoint(c,dist);
    const near=c.label.path.reduce((a,b)=>Math.abs(b.dist-dist)<Math.abs(a.dist-dist)?b:a);
    assert.ok(Math.abs(pt.angle-near.angle)<0.05,'angle vs tangent at '+dist);
    assert.ok(Math.abs(Math.hypot(pt.x-c.junction.x,pt.y-c.junction.y)-dist)<14,
      'arc distance from junction at '+dist);
  }
  const end=NeuroMapGraphics.buzanLabelPoint(c,c.label.endInset);
  assert.ok(Math.hypot(end.x-c.junction.x,end.y-c.junction.y)<=10,'tip just beyond word');
  assert.ok(c.label.occupancy>0.25&&c.label.occupancy<1,'occupancy sane: '+c.label.occupancy);
  const left=NeuroMapGraphics.buzanCurve(geom(-1,-160,1));
  const lstart=NeuroMapGraphics.buzanLabelPoint(left,left.label.endInset);
  assert.ok(Math.hypot(lstart.x-left.junction.x,lstart.y-left.junction.y)<=10,'left label starts at junction');
  assert.ok(Math.abs(left.label.mid.angle)<0.65,'left text never upside down');
});
