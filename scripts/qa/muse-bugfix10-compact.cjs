#!/usr/bin/env node
/* Buzan vs classic footprint, same rich map, same scale. before|after */
const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');const http=require('node:http');
const {chromium}=require('@playwright/test');
const phase=process.argv[2]||'after';
const root=path.resolve(__dirname,'..','..');
const outDir=path.join(root,'docs/qa/muse-bugfix10-audit',phase);
fs.mkdirSync(outDir,{recursive:true});
const DESKTOP='http://127.0.0.1:5174/index.html',ANDROID='http://127.0.0.1:5173/app/index.html';
const up=url=>new Promise(res=>{const r=http.get(url,x=>{x.resume();res(x.statusCode<400)});r.on('error',()=>res(false));r.setTimeout(2500,()=>{r.destroy();res(false)})});
async function servers(){const sp=[];for(const[p,port,url]of[['macos',5174,DESKTOP],['android',5173,ANDROID]]){
 if(await up(url))continue;sp.push(spawn('python3',['scripts/dev/serve.py',p,'--port',String(port)],{cwd:root,stdio:'ignore'}));
 const d=Date.now()+120000;while(!(await up(url))){if(Date.now()>d)throw new Error('timeout '+p);await new Promise(r=>setTimeout(r,800))}}return sp}
const leaf=t=>({text:t,children:[]});
const node=(t,c,s)=>s?{text:t,sidePinned:s,children:c}:{text:t,children:c};
function richTree(){
 const primaries=['Anatomia','Fisiologia','Patologia','Diagnosi','Terapia','Prevenzione'];
 return {text:'Cartilagine',children:primaries.map((p,i)=>{
  const kids=[];
  for(let k=0;k<6;k++)kids.push(node(p+' punto '+(k+1)+' ->',[
   leaf('dettaglio '+(k+1)+' del tessuto'),leaf('nota clinica '+(k+1))]));
  return node(p,kids,i%2?'left':'right');})};
}
async function newPage(browser,{width,height,mobile=false}){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:'it-IT',isMobile:mobile,hasTouch:mobile});
 const page=await ctx.newPage();
 page.on('pageerror',e=>console.log('PAGEERROR',e.message));
 await page.addInitScript(()=>{localStorage.setItem('nm6_locale','it');
  localStorage.setItem('neuromap.motion.v1',JSON.stringify({branches:false,interface:false}));
  localStorage.setItem('nm_ui_skin_v1',JSON.stringify({theme:'slate',contrast:'normal',readability:'compact'}));
  localStorage.setItem('nm615.canvas.theme','night')});
 return{ctx,page}}
async function boot(page,url){await page.goto(url);
 await page.waitForFunction(()=>window.neuroMapApp?.state?.root,{timeout:30000});
 await page.waitForTimeout(800);
 await page.evaluate(()=>{document.querySelectorAll('.nm6-shade').forEach(e=>e.classList.add('hidden'));
  document.getElementById('nm-home-close')?.click()});await page.waitForTimeout(300)}
async function seed(page){await page.evaluate(tree=>{const a=window.neuroMapApp;
  a.importHierarchy(tree,{newTab:true});
  a.state.root.layoutDistribution={enabled:false,height:960,minimumHeight:480,overflowMode:'expand'};
  a.markChanged()},richTree());await page.waitForTimeout(400)}
async function measure(page,style,gap,compact){
 return page.evaluate(({style,gap,compact})=>{const a=window.neuroMapApp;
  a.state.branchStyle=style;a.state.branchGapX=gap;a.state.compactness=compact;
  a.markChanged();a.recalculateAndRender();
  const ms=[...a.layout.nodeLayoutMap.values()];
  const minX=Math.min(...ms.map(m=>m.x-m.width/2)),maxX=Math.max(...ms.map(m=>m.x+m.width/2));
  const minY=Math.min(...ms.map(m=>m.y-m.height/2)),maxY=Math.max(...ms.map(m=>m.y+m.height/2));
  // glyph/label collisions: label boxes overlap count
  let overlaps=0;const boxes=ms.filter(m=>m.depth>0);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
   const A=boxes[i],B=boxes[j];
   if(Math.abs(A.x-B.x)<(A.width+B.width)/2-4&&Math.abs(A.y-B.y)<(A.height+B.height)/2-2)overlaps++;}
  return {style,gap,compact,w:Math.round(maxX-minX),h:Math.round(maxY-minY),
   area:Math.round((maxX-minX)*(maxY-minY)/1000),overlaps,
   levelGapX:a.layout.levelGapX,primaryGapX:a.layout.primaryGapX,verticalGap:a.layout.verticalGap};
 },{style,gap,compact})}
async function shotAt(page,name,zoom){
 await page.evaluate(z=>{const a=window.neuroMapApp;
  a.renderer.camera.zoom=z;a.renderer.camera.x=innerWidth/2;a.renderer.camera.y=innerHeight/2;
  a.renderer.render()},zoom);
 await page.waitForTimeout(450);
 await page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled'});
 console.log('shot',name)}
(async()=>{
 const sp=await servers();const browser=await chromium.launch();
 const results=[];
 try{
  const{ctx,page}=await newPage(browser,{width:1440,height:900});await boot(page,DESKTOP);await seed(page);
  for(const [style,gap,compact] of [
    ['xmind8',150,100],['buzan-curve',150,100],
    ['buzan-curve',30,100],['buzan-curve',60,100],['buzan-curve',90,100],
    ['buzan-curve',120,100],['buzan-curve',180,100],['buzan-curve',220,100],
    ['buzan-curve',90,70],['buzan-curve',90,130],['xmind8',90,100],['xmind8',60,70],
  ]){const r=await measure(page,style,gap,compact);results.push(r);console.log(JSON.stringify(r))}
  // same-scale photos: classic default, buzan default, slider sweep
  await measure(page,'xmind8',150,100);await shotAt(page,'compact-classic-default',0.42);
  await measure(page,'buzan-curve',150,100);await shotAt(page,'compact-buzan-default',0.42);
  for(const gap of [30,60,90,120,180,220]){
   await measure(page,'buzan-curve',gap,100);await shotAt(page,'compact-buzan-gap'+gap,0.42);}
  await ctx.close();
  const m=await newPage(browser,{width:390,height:844,mobile:true});await boot(m.page,ANDROID);await seed(m.page);
  for(const [style,gap,compact] of [['xmind8',150,100],['buzan-curve',150,100],['buzan-curve',90,100]]){
   const r=await measure(m.page,style,gap,compact);results.push({...r,android:true});
   console.log('android',JSON.stringify(r));}
  await measure(m.page,'buzan-curve',90,100);await shotAt(m.page,'compact-android-buzan',0.32);
  await m.ctx.close();
 }finally{await browser.close();sp.forEach(p=>p.kill())}
 fs.writeFileSync(path.join(outDir,'compact-report.json'),JSON.stringify(results,null,1));
 console.log('DONE compact',phase);
})().catch(e=>{console.error(e);process.exit(1)});
