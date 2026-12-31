const {test}=require('node:test');
const assert=require('node:assert/strict');
new Function(require('./helpers/compose-graphics.cjs')())();
const geom=(dir=1,dy=-160)=>({
  dir,startX:0,startY:0,
  endX:dir*180,endY:dy,
  underlineEndX:dir*320,underlineEndY:dy,
  startWidth:16,endWidth:4,
  cLayout:{x:dir*250,y:dy-14,depth:1},
});
test('buzan curve rises, tapers and carries a readable label angle (right, up)',()=>{
  const c=NeuroMapGraphics.buzanCurve(geom(1,-160));
  assert.ok(c.angle<0&&c.angle>=-0.40,'label slopes up, clamped: '+c.angle);
  assert.ok(c.startWidth>c.midWidth&&c.midWidth>1.6,'two-stage taper');
  assert.ok(!/NaN|Infinity/.test(c.path));
  assert.ok(c.tip.x>320,'soft tip beyond the word');
  // Curve centre at the label runs under the word with the label slope.
  const near=c.center.reduce((a,p)=>Math.abs(p.x-250)<Math.abs(a.x-250)?p:a);
  assert.ok(Math.abs(near.y-(-160))<26,'curve passes under label: '+near.y);
});
test('buzan curve mirrors on the left without upside-down text',()=>{
  const up=NeuroMapGraphics.buzanCurve(geom(-1,-160));
  const down=NeuroMapGraphics.buzanCurve(geom(-1,160));
  assert.ok(up.angle>0&&up.angle<=0.40,'left-up label reads down toward centre: '+up.angle);
  assert.ok(down.angle<0&&down.angle>=-0.40,'left-down label readable: '+down.angle);
  assert.ok(up.tip.x<-320);
});
test('buzan curve stays finite for flat, steep and tiny branches',()=>{
  for(const dy of [0,-4,4,-600,600]){
    const c=NeuroMapGraphics.buzanCurve(geom(1,dy));
    assert.ok(Number.isFinite(c.angle)&&Math.abs(c.angle)<=0.40);
    assert.ok(!/NaN|Infinity/.test(c.path));
  }
  const tiny=NeuroMapGraphics.buzanCurve({dir:1,startX:0,startY:0,endX:30,endY:6,
    underlineEndX:70,underlineEndY:6,startWidth:8,endWidth:3,cLayout:{x:50,y:-8,depth:3}});
  assert.ok(!/NaN|Infinity/.test(tiny.path));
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
