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
  assert.ok(c.angle<0&&c.angle>=-0.42,'label slopes gently up: '+c.angle);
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
  assert.ok(up.angle>0&&up.angle<=0.42,'left-up label readable: '+up.angle);
  assert.ok(down.angle<0&&down.angle>=-0.42,'left-down label readable: '+down.angle);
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

test('buzan label baseline rests a little ABOVE the ribbon (gap 1.5-3px)',()=>{
  for(const dir of [1,-1])for(const dy of [-160,0,160])for(const depth of [1,2,3]){
    const c=NeuroMapGraphics.buzanCurve(geom(dir,dy,depth));
    assert.ok(c.label.gapPx>=1.5&&c.label.gapPx<=3,'gap just above edge: '+c.label.gapPx);
    // Baseline samples sit outside the ribbon outline by exactly the lift:
    // glyphs never sink into the branch and never float away from it.
    c.label.path.forEach((pt,i)=>{
      const d=Math.hypot(pt.x-c.center[i].x,pt.y-c.center[i].y);
      assert.ok(Math.abs(d-(c.widths[i]/2+c.label.gapPx))<1e-6,
        'baseline lift exact at sample '+i+': '+d);
      assert.ok(pt.y<=c.center[i].y+1e-6,'baseline above centreline, sample '+i);
    });
  }
});
test('buzan centreline is a soft arc: gentle end tangent, fuller taper, round tip',()=>{
  for(const dy of [-320,-160,160,320]){
    const c=NeuroMapGraphics.buzanCurve(geom(1,dy,1));
    // Final run flattens well below the chord angle (no diagonal stick).
    assert.ok(Math.abs(c.endAngle)<Math.abs(c.chordAngle)*.55,
      'end tangent flattens: '+c.endAngle+' vs chord '+c.chordAngle);
    assert.ok(Math.abs(c.endAngle)<=.34,'end tangent capped soft');
    assert.ok(Math.abs(c.startAngle)>Math.abs(c.endAngle),'leaves fuller, lands flat');
    // Tangent angle changes monotonically: one gentle arc, no kink/S-wiggle.
    const angs=c.center.map((_,i)=>{
      const a=c.center[Math.max(0,i-1)],b=c.center[Math.min(c.center.length-1,i+1)];
      return Math.atan2(b.y-a.y,Math.abs(b.x-a.x));
    });
    for(let i=1;i<angs.length;i++){
      const step=angs[i]-angs[i-1];
      assert.ok(Math.abs(step)<.09,'no angular kink at '+i+': '+step);
    }
    // Organic taper stays fuller than a linear wedge at mid-segment.
    const mid=c.widths[Math.floor(c.widths.length/2)];
    assert.ok(mid>(c.startWidth+c.endWidth)/2,'mid width fuller than wedge: '+mid);
    // Rounded tip bulges at most half the thin end width past J.
    assert.ok(c.endWidth<=5.0,'thin tip');
  }
  const steep=NeuroMapGraphics.buzanCurve(geom(1,-600,2));
  assert.ok(Math.abs(steep.endAngle)<=.1,'deep fan lands flat under the label');
  // Extreme vertical travel happens in the gap before the label column:
  // the tangent there may be steep, but the label zone itself is flat.
  const fan=NeuroMapGraphics.buzanCurve(geom(1,-260,2));
  for(const pt of fan.label.path)
    if(pt.dist<=fan.label.endInset+fan.label.textWidth)
      assert.ok(Math.abs(pt.angle)<=.12,'label zone near-flat: '+pt.angle);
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
  assert.ok(Math.hypot(end.x-c.junction.x,end.y-c.junction.y)<=12,'tip just beyond word');
  assert.ok(c.label.occupancy>0.25&&c.label.occupancy<1,'occupancy sane: '+c.label.occupancy);
  const left=NeuroMapGraphics.buzanCurve(geom(-1,-160,1));
  const lstart=NeuroMapGraphics.buzanLabelPoint(left,left.label.endInset);
  assert.ok(Math.hypot(lstart.x-left.junction.x,lstart.y-left.junction.y)<=12,'left label starts at junction');
  assert.ok(Math.abs(left.label.mid.angle)<0.65,'left text never upside down');
});
test('buzan long text: hybrid wrap and multi-line curve labels on both platforms',()=>{
  const root=path.resolve(__dirname,'..','..','..');
  for(const rel of ['apps/desktop-shared/editor/layout.js','apps/android/editor/layout.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(src.includes("buzanMode==='hybrid'"),rel+' hybrid long-text mode');
    assert.ok(src.includes('Math.min(760,400+Math.max(0,chars-500)'),rel+' adaptive cap widens for extreme text');
  }
  for(const rel of ['apps/desktop-shared/editor/renderer.js','apps/android/editor/renderer.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(!src.includes('(m.lines||[]).length<=1&&!node.illustration'),rel+' multi-line labels stay on the curve');
    assert.ok(src.includes('lines.forEach((text,lineIndex)'),rel+' every line drawn glyph by glyph');
  }
  for(const rel of ['apps/desktop-shared/editor/io.js','apps/android/editor/io.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(!src.includes("branchStyle==='buzan-curve'&&lines.length<=1"),rel+' SVG export multi-line on curve');
  }
  const install=fs.readFileSync(path.join(root,'packages/editor-ui/graphics-install.js'),'utf8');
  assert.ok(install.includes('this.branchStyle||null'),'measurement cache key includes branch style');
});

test('buzan extreme text: travel completes before the label, block stays in lane',()=>{
  for(const dir of[1,-1])for(const dy of[-900,-420,420,900]){
    const c=NeuroMapGraphics.buzanCurve({dir,startX:0,startY:0,
      endX:dir*760,endY:dy,underlineEndX:dir*980,underlineEndY:dy,
      startWidth:5,endWidth:2,strokeScale:1,
      cLayout:{x:dir*610,y:dy-180,depth:2,textWidth:700,fontSize:15,width:724,
        lines:Array(24).fill('riga'),lineHeight:19}});
    // Every label-zone baseline point sits within the gentle rise of the
    // junction level: the 24-line block cannot leave its reserved lane.
    for(const pt of c.label.path){
      if(pt.dist>c.label.endInset+c.label.textWidth+2)continue;
      assert.ok(Math.abs(pt.angle)<=.05,'flat under extreme text: '+pt.angle);
      assert.ok(Math.abs(pt.y-dy)<=16,'baseline at junction level: '+pt.y+' vs '+dy);
    }
    // Selection centre is the middle of the whole stacked block.
    assert.ok(Math.abs((c.label.mid.y-c.label.center.y)-23*19/2)<8,
      'capsule centred on block');
  }
});
test('buzan paragraph alignment: multi-line aligns at reading start',()=>{
  const label={endInset:7,textWidth:400};
  // Right side multi-line: first glyph at left edge, short line ragged right.
  assert.equal(NeuroMapGraphics.buzanGlyphDist(label,1,5,10,380),397);
  assert.equal(NeuroMapGraphics.buzanGlyphDist(label,1,5,110,120),297);
  // Left side multi-line: first glyph at junction-side left edge.
  assert.equal(NeuroMapGraphics.buzanGlyphDist(label,-1,5,10,380),17);
  assert.equal(NeuroMapGraphics.buzanGlyphDist(label,-1,5,110,120),117);
  // Single word still ends at the tip on the right.
  assert.equal(NeuroMapGraphics.buzanGlyphDist(label,1,1,110,120),17);
});
test('buzan attached image never covers its label; branch runs under parent image',()=>{
  const metrics={width:420,height:320};
  const above=NeuroMapGraphics.buzanImageOffset({offset:{dx:30,dy:-84},height:170},metrics);
  assert.equal(above.dx,30);
  assert.ok(above.dy+85<=-160-14,'image bottom clears label top: '+above.dy);
  const below=NeuroMapGraphics.buzanImageOffset({offset:{dx:0,dy:60},height:120},metrics);
  assert.ok(below.dy-60>=160+14,'image top clears label bottom: '+below.dy);
  const dflt=NeuroMapGraphics.buzanImageOffset({height:100},metrics);
  assert.ok(dflt.dy+50<=-174,'default offset also clears long labels');
  // Parent picture overhanging the junction: child branch stays flat
  // under it, then bends to its junction.
  const c=NeuroMapGraphics.buzanCurve({dir:1,startX:0,startY:0,
    endX:300,endY:-420,underlineEndX:520,underlineEndY:-420,
    startWidth:5,endWidth:2,strokeScale:1,imageOverhang:90,
    cLayout:{x:410,y:-434,depth:2,textWidth:180,fontSize:15,width:204}});
  for(const pt of c.center)if(pt.x<=80)
    assert.ok(Math.abs(pt.y)<=2,'flat under parent picture at x='+pt.x+': '+pt.y);
  assert.equal(c.junction.y,-420);
});
test('buzan extreme-text wiring mirrored on both platforms',()=>{
  const root=path.resolve(__dirname,'..','..','..');
  for(const rel of ['apps/desktop-shared/editor/renderer.js','apps/android/editor/renderer.js',
                    'apps/desktop-shared/editor/io.js','apps/android/editor/io.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(src.includes('buzanGlyphDist'),rel+' shared glyph alignment');
  }
  for(const rel of ['apps/desktop-shared/editor/renderer.js','apps/android/editor/renderer.js',
                    'apps/desktop-shared/editor/layout.js','apps/android/editor/layout.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(src.includes('buzanImageOffset'),rel+' effective image offset');
  }
});
test('buzan residuals: elegant badge dot, styled glyphs on curve, both platforms',()=>{
  const root=path.resolve(__dirname,'..','..','..');
  const premium=fs.readFileSync(path.join(root,'packages/editor-ui/canvas-premium.js'),'utf8');
  assert.ok(premium.includes('buzanIdle')&&premium.includes('rx: 3.4'),'badge is a small dot at rest');
  assert.ok(premium.includes('!node.collapsed && !isSelected && !isHovered'),'badge expands on hover/selection/collapsed');
  assert.ok(premium.includes('padPx == null ? 12 : padPx'),'badge hit area unchanged');
  for(const rel of ['apps/desktop-shared/editor/renderer.js','apps/android/editor/renderer.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(src.includes('styleRunsForLines(node,lines'),'styled runs per glyph: '+rel);
    assert.ok(!src.includes("!node.textStyles?.length&&!node.fontHighlight"),'styled labels no longer fall back to rotated block: '+rel);
    assert.ok(src.includes('buzanIdle?3.4:'),'fallback badge dot: '+rel);
    assert.ok(src.includes("'+'+Math.max(1,hidden)"),'fallback collapsed pill counts hidden branches: '+rel);
  }
  for(const rel of ['apps/desktop-shared/editor/io.js','apps/android/editor/io.js']){
    const src=fs.readFileSync(path.join(root,rel),'utf8');
    assert.ok(src.includes('buzanSvgLabel'),'SVG styled glyphs on curve: '+rel);
    assert.ok(!src.includes("!node.fontUnderline&&!node.fontStrike?this._buzanLabels"),'SVG underline/strike stay on curve: '+rel);
  }
  const drag=fs.readFileSync(path.join(root,'packages/editor-ui/drag-preview-preview.js'),'utf8');
  assert.ok(drag.includes("branchStyle==='buzan-curve'?.5:.64"),'buzan drag ghost lighter');
});
