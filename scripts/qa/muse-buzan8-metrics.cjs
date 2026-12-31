/* Curve softness metrics from the real buzanCurve, synthetic geometries. */
const fs=require('node:fs');const {spawn}=require('node:child_process');const http=require('node:http');
const {chromium}=require('@playwright/test');
const phase=process.argv[2];
const up=url=>new Promise(res=>{const r=http.get(url,x=>{x.resume();res(x.statusCode<400)});r.on('error',()=>res(false));r.setTimeout(2000,()=>{r.destroy();res(false)})});
(async()=>{let sp=null;const url='http://127.0.0.1:5174/index.html';
 if(!(await up(url))){sp=spawn('python3',['scripts/dev/serve.py','macos','--port','5174'],{stdio:'ignore'});
  const d=Date.now()+90000;while(!(await up(url))){if(Date.now()>d)throw new Error('timeout');await new Promise(r=>setTimeout(r,800))}}
 const b=await chromium.launch();const p=await b.newPage();
 await p.goto(url);await p.waitForFunction(()=>window.NeuroMapGraphics?.buzanCurve);
 const out=await p.evaluate(()=>{
  const cases=[];
  for(const depth of[1,2,3])for(const dy of[-260,-120,-40,0,40,120,260])for(const span of[180,320,520]){
   const g={dir:1,startX:0,startY:0,underlineEndX:span,underlineEndY:dy,
     cLayout:{depth,textWidth:Math.min(300,span-60),width:span-28,fontSize:15,lines:['x']}};
   const c=NeuroMapGraphics.buzanCurve(g);
   let maxTurn=0,sumTurn=0;
   const ang=[];for(let i=1;i<c.center.length;i++)ang.push(Math.atan2(c.center[i].y-c.center[i-1].y,c.center[i].x-c.center[i-1].x));
   for(let i=1;i<ang.length;i++){const t=Math.abs(ang[i]-ang[i-1])*180/Math.PI;maxTurn=Math.max(maxTurn,t);sumTurn+=t;}
   const w=c.widths,n=w.length;
   cases.push({depth,dy,span,maxTurnDeg:+maxTurn.toFixed(3),meanTurnDeg:+(sumTurn/ang.length).toFixed(4),
     maxTangentDeg:+c.maxTangentDeg.toFixed(2),
     taperStartSlope:+((w[1]-w[0])/(span/160)).toFixed(4),
     taperEndSlope:+((w[n-1]-w[n-2])/(span/160)).toFixed(4),
     gapPx:c.label.gapPx,startWidth:c.startWidth,endWidth:c.endWidth});
  }
  const agg=k=>({max:Math.max(...cases.map(c=>Math.abs(c[k]))),
    mean:+(cases.reduce((a,c)=>a+Math.abs(c[k]),0)/cases.length).toFixed(4)});
  return{cases,summary:{maxTurnDeg:agg('maxTurnDeg'),meanTurnDeg:agg('meanTurnDeg'),
    maxTangentDeg:agg('maxTangentDeg'),taperStartSlope:agg('taperStartSlope'),
    taperEndSlope:agg('taperEndSlope'),gapPx:cases[0].gapPx}};});
 fs.writeFileSync(`docs/qa/muse-buzan8-audit/${phase}-metrics.json`,JSON.stringify(out,null,2));
 console.log(phase,JSON.stringify(out.summary));
 await b.close();sp?.kill();})();
