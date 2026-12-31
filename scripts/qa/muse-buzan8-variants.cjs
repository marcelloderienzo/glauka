const {chromium}=require('@playwright/test');const path=require('node:path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:760},deviceScaleFactor:2});
const row=(name,desc,badge)=>`<div class="row"><div class="lab"><b>${name}</b><span>${desc}</span></div>
<div class="scene"><svg viewBox="0 0 520 90"><path d="M10 62 C150 62 220 40 330 40 L500 40" fill="none" stroke="#e11d48" stroke-width="13" stroke-linecap="round"/><text x="18" y="34" font-size="24" font-weight="600" fill="#17233b">Strategia</text></svg>${badge}</div>
<div class="scene dark"><svg viewBox="0 0 520 90"><path d="M10 62 C150 62 220 40 330 40 L500 40" fill="none" stroke="#38bdf8" stroke-width="13" stroke-linecap="round"/><text x="18" y="34" font-size="24" font-weight="600" fill="#f1f5f9">Strategia</text></svg>${badge}</div></div>`;
const B={
A:'<span class="bd a">+</span>',B:'<span class="bd b">+6</span>',C:'<span class="bd c">› 6</span>',
D:'<span class="bd d">6</span>',E:'<span class="bd e">+6 rami</span>',F:'<span class="bd f">⌄ 6</span>'};
await p.setContent(`<style>body{font-family:Inter,system-ui;margin:28px;background:#f6f7fb;color:#17233b}
h1{font-size:26px;margin:0 0 4px}p{color:#5b6b84;margin:0 0 18px}.row{display:grid;grid-template-columns:210px 1fr 1fr;gap:14px;align-items:center;margin:10px 0}
.lab b{display:block}.lab span{font-size:12px;color:#5b6b84}.scene{position:relative;background:#fff;border:1px solid #e2e8f0;border-radius:14px;height:92px}
.scene.dark{background:#101827}.scene svg{width:100%;height:92px}.bd{position:absolute;left:63%;top:44px;transform:translate(-50%,-50%);
display:grid;place-items:center;font-weight:750;font-size:13px;box-sizing:border-box}
.a{width:22px;height:22px;border-radius:50%;background:#fff;border:2px solid #6441df}
.b{min-width:38px;height:24px;padding:0 9px;border-radius:999px;background:#fff;border:2px solid #e11d48;color:#9f1239;box-shadow:0 3px 10px #0f172a33}
.dark .b{border-color:#38bdf8;color:#e0f2fe;background:#17233b}
.c{min-width:38px;height:24px;padding:0 9px;border-radius:999px;background:#e11d48;color:#fff}
.d{width:24px;height:24px;border-radius:50%;background:#17233b;color:#fff;border:2px solid #fff}
.e{height:24px;padding:0 10px;border-radius:999px;background:#fff;border:1.5px solid #94a3b8;font-size:12px}
.f{min-width:38px;height:24px;padding:0 9px;border-radius:8px;background:#fff;border:2px dashed #6441df;color:#4c1d95}
</style><h1>Badge rami nascosti — varianti a confronto</h1><p>Stesso ramo, 6 rami nascosti. Chiaro e scuro. Criteri: si capisce subito? quanti? sembra parte del ramo?</p>
${row('A · Solo + (attuale)','Non dice quanti rami mancano',B.A)}
${row('B · Pillola +6','Anello colore ramo, superficie chiara',B.B)}
${row('C · Chevron › 6','Pieno colore ramo',B.C)}
${row('D · Cerchio 6','Numero senza azione',B.D)}
${row('E · +6 rami','Parole esplicite, più ingombrante',B.E)}
${row('F · ⌄ 6 tratteggiato','Segno di apertura, bordo tratteggiato',B.F)}`);
await p.screenshot({path:path.join('docs/qa/muse-buzan8-audit/before/badge-variants.png')});
await b.close();console.log('ok')})();
