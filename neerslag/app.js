'use strict';
const API='https://download.waterinfo.be/tsmdownload/KiWIS/KiWIS?service=kisters&type=queryServices&request=getTimeseriesValues&datasource=1&format=json&returnfields=Timestamp,Value';
const TS_DAG=35129042,TS_UUR=35136042,TS_BEEK=196416042,TS_BEEKMAX=196394042,DAG=864e5;
const MND=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const $=(id)=>document.getElementById(id);
const nf=(v,n=1)=>(Math.round(Number(v)*100+1e-6)/100).toLocaleString('nl-BE',{minimumFractionDigits:n,maximumFractionDigits:n});
const dl=(s,y=true)=>`${+s.slice(8,10)} ${MND[+s.slice(5,7)-1]}${y?' '+s.slice(0,4):''}`;
const ml=(s)=>`${MND[+s.slice(5,7)-1]} ${s.slice(0,4)}`;
const kort=(m)=>MND[m-1].replace('maart','mrt').slice(0,3);
const iso=(ms)=>new Date(ms).toISOString().slice(0,10);
const wdag=(t)=>iso(Date.parse(t)+36e5); // meetdag: middernacht tot middernacht in wintertijd (UTC+1)
const klok=(ms)=>new Date(ms).toLocaleTimeString('nl-BE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Brussels'});
const som=(a)=>a.reduce((s,v)=>s+v,0);

const nacht=matchMedia('(prefers-color-scheme:dark)'),kleur=()=>document.documentElement.classList.toggle('donker',nacht.matches);
kleur();nacht.addEventListener('change',kleur);

// Dagcijfers: meegeleverde historiek, aangevuld met wat eerder werd opgehaald.
const dagen=new Map();
{const t=Date.parse(HIST.start);HIST.v.forEach((v,i)=>dagen.set(iso(t+i*DAG),v))}
let uren=[],opgehaald=0,bezig=false,fout=false;
try{const c=JSON.parse(localStorage.getItem('neerslag-cache')||'null');
  if(c){c.dag.forEach(([d,v])=>dagen.set(d,v));uren=c.uur;opgehaald=c.op}}catch(e){/* cache onleesbaar: historiek volstaat */}

function reeks(){
  const k=[...dagen.keys()].sort(),t0=Date.parse(k[0]),n=Math.round((Date.parse(k[k.length-1])-t0)/DAG)+1;
  return Array.from({length:n},(_,i)=>{const d=iso(t0+i*DAG);return {d,v:dagen.has(d)?dagen.get(d):null}});
}
function perMaand(r){
  const m=new Map();
  for(const {d,v} of r){const k=d.slice(0,7);if(!m.has(k))m.set(k,{m:k,mm:0,n:0});if(v!==null){const o=m.get(k);o.mm+=v;o.n++}}
  const a=[...m.values()];
  for(const o of a){o.dagen=new Date(Date.UTC(+o.m.slice(0,4),+o.m.slice(5),0)).getUTCDate();o.vol=o.n===o.dagen;if(!o.n)o.mm=null}
  for(const o of a){const s=a.filter((p)=>p.vol&&p.m.slice(5)===o.m.slice(5));o.gem=s.length?som(s.map((p)=>p.mm))/s.length:null}
  return a;
}
function kern(r){
  const d=r.filter((x)=>x.v!==null),z=d[d.length-1],y=+z.d.slice(0,4),md=z.d.slice(5),mm=z.d.slice(5,7);
  const per=(j,van)=>d.filter((x)=>x.d>=`${j}-${van}`&&x.d<=`${j}-${md}`).map((x)=>x.v);
  const gem=(van,mis)=>{const s=[];for(let j=2008;j<y;j++){const p=per(j,van),n=Math.round((Date.parse(`${j}-${md}`)-Date.parse(`${j}-${van}`))/DAG)+1;if(p.length>=n-mis)s.push(som(p))}return s.length?som(s)/s.length:null};
  const g=iso(Date.parse(z.d)-29*DAG),d30=d.filter((x)=>x.d>=g).map((x)=>x.v),top=d.reduce((a,x)=>x.v>a.v?x:a);
  return {dag:z.d,dag_mm:z.v,maand:som(per(y,mm+'-01')),maand_gem:gem(mm+'-01',0),jaar:som(per(y,'01-01')),jaar_gem:gem('01-01',7),d30:som(d30),nat:d30.filter((v)=>v>=1).length,top};
}

async function haal(q){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
  try{const r=await fetch(API+q,{signal:c.signal,cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);
    const j=await r.json();if(!Array.isArray(j)||!j[0]||!Array.isArray(j[0].data))throw new Error('onverwacht antwoord');
    return j[0].data.map(([t,v])=>[t,v===null||v===''?null:Number(v)])}
  finally{clearTimeout(t)}
}
async function ververs(knop){
  if(bezig)return;bezig=true;status();
  const beekKlaar=Promise.all([haalBeek(),haalGrond()]);const extra=window.haalExtra&&window.haalExtra(!!knop);
  try{
    // 60 dagen overlap, zodat ook latere correcties van Waterinfo doorkomen
    const van=iso(Date.parse([...dagen.keys()].sort().pop())-60*DAG);
    const [d,u]=await Promise.all([haal(`&ts_id=${TS_DAG}&from=${van}`),haal(`&ts_id=${TS_UUR}&period=PT52H`)]);
    d.forEach(([t,v])=>dagen.set(wdag(t),v));uren=u;opgehaald=Date.now();fout=false;
    const eind=iso(Date.parse(HIST.start)+(HIST.v.length-61)*DAG);
    try{localStorage.setItem('neerslag-cache',JSON.stringify({dag:[...dagen].filter(([k])=>k>=eind),uur:uren,op:opgehaald}))}catch(e){/* opslag vol: volgende keer opnieuw ophalen */}
  }catch(e){console.log('ophalen mislukt: '+e.message);fout=true}
  await beekKlaar;if(extra)await extra;
  bezig=false;teken();
}
window.ververs=ververs;

function status(){
  $('knop').disabled=bezig;$('knop').textContent=bezig?'Laden…':'Vernieuwen';
  const van=wdag(new Date().toISOString()),nu=uren.filter(([t,v])=>v!==null&&wdag(t)===van);
  $('nu').textContent=nu.length?nf(som(nu.map((x)=>x[1]))):'—';
  let t=nu.length?`gemeten tot ${klok(Date.parse(nu[nu.length-1][0])+36e5)}`:bezig?'cijfers worden opgehaald':'nog geen meting van vandaag';
  if(fout&&!bezig)t='Ophalen mislukt. Controleer je internetverbinding en tik op Vernieuwen. '+(opgehaald?`Laatst bijgewerkt op ${dl(wdag(new Date(opgehaald).toISOString()))} om ${klok(opgehaald)}.`:'Je ziet de meegeleverde cijfers.');
  $('tot').textContent=t;$('kortregen').textContent=nu.length?`vandaag ${$('nu').textContent} mm`:'';
}

const NS='http://www.w3.org/2000/svg';
const el=(p,n,a,txt)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(txt!=null)e.textContent=txt;p.append(e);return e};
function schaal(max){const p=10**Math.floor(Math.log10(max/3)),s=[1,2,5,10].map((f)=>f*p).find((x)=>x*4>=max);return {s,top:Math.ceil(max/s)*s}}
// Tikken toont de waarde. Weg gaat ze met een tik op dezelfde plaats, op het label zelf of naast de grafiek, of door te scrollen.
let sluitTip=null;
document.addEventListener('pointerdown',(e)=>{if(sluitTip&&!e.target.closest('.plot svg'))sluitTip()},true);
addEventListener('scroll',()=>{if(sluitTip)sluitTip()},{passive:true});
function koppel(s,tip,toon,wis,marge){
  let x0=0,dicht=false;
  const sluit=()=>{tip.hidden=true;wis();if(sluitTip===sluit)sluitTip=null};
  const open=(e)=>{if(sluitTip&&sluitTip!==sluit)sluitTip();sluitTip=sluit;x0=e.clientX;toon(e)};
  s.addEventListener('pointerdown',(e)=>{dicht=e.pointerType!=='mouse'&&!tip.hidden&&Math.abs(e.clientX-x0)<marge;if(dicht)sluit();else open(e)});
  s.addEventListener('pointermove',(e)=>{if(!dicht)open(e)});
  s.addEventListener('pointercancel',sluit);
  s.addEventListener('pointerleave',(e)=>{if(e.pointerType==='mouse')sluit()});
}
// rijen: {v, gem?, zacht?, lab, tip:[waarde, wanneer, ...]}
function balken(vak,rows,label,alle,min){
  const W=vak.clientWidth||320,H=230,T=22,B=24,L=30,iw=W-L-2,ih=H-T-B;
  const {s:stap,top}=schaal(Math.max(min,...rows.map((r)=>Math.max(r.v||0,r.gem||0))));
  const y=(v)=>T+ih-v/top*ih,st=iw/rows.length,gap=Math.min(st*.25,Math.max(2,st*.2)),bw=Math.min(st-gap,40);
  const x=(i)=>L+i*st+(st-bw)/2;
  const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.setAttribute('height',H);s.setAttribute('role','img');s.setAttribute('aria-label',label);
  for(let t=0;t<=top+1e-9;t+=stap){el(s,'line',{x1:L,x2:W,y1:y(t),y2:y(t),style:'stroke:var(--line)'});el(s,'text',{x:L-6,y:y(t)+4,'text-anchor':'end'},nf(t,stap<1?1:0))}
  const om=Math.ceil(rows.length/(iw/(alle?25:58))),mx=rows.reduce((a,r,i)=>(r.v??-1)>(rows[a].v??-1)?i:a,0);
  const gs=rows.map((r,i)=>{
    const g=el(s,'g',{}),X=x(i),mid=X+bw/2;
    if(r.v===null)el(g,'rect',{x:L+i*st,width:st,y:T,height:ih,style:'fill:var(--gap);opacity:.35'});
    else if(r.v>0){const t=y(r.v),c=Math.min(4,T+ih-t,bw/2);el(g,'path',{d:`M${X},${T+ih}V${t+c}Q${X},${t} ${X+c},${t}H${X+bw-c}Q${X+bw},${t} ${X+bw},${t+c}V${T+ih}Z`,style:`fill:var(--s1);opacity:${r.zacht?.45:1}`})}
    if(r.gem!=null)el(g,'line',{x1:X-2,x2:X+bw+2,y1:y(r.gem),y2:y(r.gem),style:'stroke:var(--fg);stroke-width:2'});
    if(r.v!==null&&(alle||(i===mx&&r.v>0))){const h=alle&&r.gem>r.v&&y(r.v)-y(r.gem)<20?r.gem:r.v;
      el(g,'text',{x:Math.min(W-14,Math.max(L+12,mid)),y:y(h)-6,'text-anchor':'middle',class:'w'},nf(r.v,alle?0:1)+(r.zacht?'*':''))}
    if(i%om===0&&(alle||mid<W-18))el(s,'text',{x:Math.max(alle?0:L+8,mid),y:H-6,'text-anchor':'middle'},r.lab);
    return g});
  const tip=document.createElement('div');tip.className='tip';tip.hidden=true;
  const toon=(e)=>{const i=Math.max(0,Math.min(rows.length-1,Math.floor((e.clientX-s.getBoundingClientRect().left-L)/st)));
    tip.replaceChildren(...rows[i].tip.map((t)=>{const d=document.createElement('div');d.textContent=t;return d}));
    tip.hidden=false;const c=x(i)+bw/2,w=tip.offsetWidth;tip.style.left=Math.max(0,c+12+w>W?c-12-w:c+12)+'px';
    gs.forEach((g,j)=>g.style.opacity=j===i?1:.5)};
  koppel(s,tip,toon,()=>gs.forEach((g)=>{g.style.opacity=1}),Math.max(10,st/2));
  vak.replaceChildren(s,tip);
  const tb=document.createElement('table');
  for(const r of [...rows].reverse()){const tr=tb.insertRow();tr.insertCell().textContent=r.tip[1];tr.insertCell().textContent=r.tip[0]}
  vak.parentElement.querySelector('.tab').replaceChildren(tb);
}

let kd='30',kj='12';
function kies(s,ops,v,f){s.replaceChildren(...ops.map(([t,w])=>new Option(t,w)));s.value=v;s.onchange=()=>f(s.value)}
function teken(){
  status();
  const r=reeks(),m=perMaand(r),k=kern(r),vandaag=wdag(new Date().toISOString());
  const zet=(id,t)=>{$(id).textContent=t};
  zet('dagnaam',k.dag===iso(Date.parse(vandaag)-DAG)?'Gisteren':'Laatste volledige dag');
  zet('dag_mm',nf(k.dag_mm));zet('dag',dl(k.dag));zet('d30_mm',nf(k.d30));zet('d30_nat',`${k.nat} dagen met minstens 1 mm`);
  zet('jaarnaam',k.dag.slice(0,4)===vandaag.slice(0,4)?'Dit jaar':'Jaar '+k.dag.slice(0,4));
  zet('jaar_mm',nf(k.jaar,0));zet('jaar_gem',k.jaar_gem===null?'':`gemiddeld ${nf(k.jaar_gem,0)} mm in dezelfde periode`);
  zet('top_mm',nf(k.top.v));zet('top',dl(k.top.d));
  const b=(t)=>{const e=document.createElement('b');e.textContent=t;return e},v=k.maand-k.maand_gem;
  $('zin').replaceChildren(`In ${MND[+k.dag.slice(5,7)-1]} viel er tot en met ${dl(k.dag,false)} `,b(nf(k.maand)+' mm'),
    ...(k.maand_gem===null?['.']:['. Dat is ',b(`${nf(Math.abs(v))} mm ${v<0?'minder':'meer'}`),' dan gemiddeld in dezelfde periode.']));
  kies($('kiesdag'),[['Laatste 30 dagen','30'],['Laatste 90 dagen','90'],...m.filter((x)=>x.n).reverse().map((x)=>[ml(x.m),x.m])],kd,(w)=>{kd=w;gDag()});
  kies($('kiesjaar'),[['Laatste 12 maanden','12'],...[...new Set(m.map((x)=>x.m.slice(0,4)))].reverse().map((j)=>[j,j])],kj,(w)=>{kj=w;gMaand()});
  const gDag=()=>{const a=kd.length<4?r.slice(-kd):r.filter((x)=>x.d.startsWith(kd));
    balken($('dagen'),a.map((x)=>({v:x.v,lab:`${+x.d.slice(8)} ${kort(+x.d.slice(5,7))}`,tip:[x.v===null?'geen meting':nf(x.v)+' mm',dl(x.d)]})),`Neerslag per dag, ${dl(a[0].d)} tot en met ${dl(a[a.length-1].d)}`,false,5)};
  const gMaand=()=>{const a=kj==='12'?m.slice(-12):m.filter((x)=>x.m.startsWith(kj));
    balken($('maanden'),a.map((x)=>({v:x.mm,gem:x.gem,zacht:!x.vol,lab:kort(+x.m.slice(5)),tip:[x.mm===null?'geen meting':nf(x.mm)+' mm',ml(x.m),...(x.gem===null?[]:[`gemiddeld ${nf(x.gem)} mm`]),...(x.vol?[]:[`${x.n} van ${x.dagen} dagen gemeten`])]})),`Neerslag per maand, ${ml(a[0].m)} tot en met ${ml(a[a.length-1].m)}`,true,5)};
  gDag();gMaand();
  tekenUren();
  if(window.tekenVerband)window.tekenVerband();
}
// Vandaag (zelfde meetdag als het cijfer bovenaan) of de laatste 12, 24 of 48 uur, tot en met het laatste gemeten uur. Ontbrekende uren blijven zichtbaar als "geen meting".
let ku='48';
try{const k=localStorage.getItem('neerslag-uren');if(['dag','12','24','48'].includes(k))ku=k}catch(e){/* keuze niet leesbaar: 48 uur */}
function tekenUren(){
  $('kiesuren').value=ku;
  const op=new Map(uren.map(([t,v])=>[Date.parse(t),v])),met=[...op].filter((x)=>x[1]!==null).map((x)=>x[0]);
  const vandaag=wdag(new Date().toISOString()),eind=Math.max(...met),isdag=ku==='dag',begin=Date.parse(vandaag)-36e5;
  if(!met.length||(isdag&&eind<begin)){
    $('uren_mm').textContent='—';$('urentijd').textContent='';$('uren').parentElement.querySelector('.tab').replaceChildren();
    const p=document.createElement('p');p.className='mut';p.textContent=bezig?'Uurcijfers worden opgehaald.':met.length?'Er is nog geen meting van vandaag.':'De uurcijfers verschijnen zodra er verbinding is.';$('uren').replaceChildren(p);return}
  const n=isdag?Math.round((eind-begin)/36e5)+1:+ku,a=Array.from({length:n},(_,i)=>{const t=eind-(n-1-i)*36e5;return [t,op.get(t)??null]});
  const dag=(t)=>new Date(t).toLocaleDateString('nl-BE',{day:'numeric',month:'long',timeZone:'Europe/Brussels'}),g=a.filter((x)=>x[1]!==null);
  $('uren_mm').textContent=nf(som(g.map((x)=>x[1])));
  $('urentijd').textContent=`van ${dag(a[0][0])} ${klok(a[0][0])} tot ${dag(eind+36e5)} ${klok(eind+36e5)}`+(g.length<n?`, ${g.length} van ${n} uren gemeten`:'');
  balken($('uren'),a.map(([t,w])=>({v:w,lab:klok(t),tip:[w===null?'geen meting':nf(w,2)+' mm',`${dag(t)}, ${klok(t)} tot ${klok(t+36e5)}`]})),`Neerslag per uur, ${isdag?'vandaag':`laatste ${n} uur`}`,false,1);
}
$('kiesuren').onchange=()=>{ku=$('kiesuren').value;try{localStorage.setItem('neerslag-uren',ku)}catch(e){/* opslag vol */}tekenUren()};
$('knop').onclick=ververs;

// Grondwater: [datum, peil in m TAW] per put. "weinig": te weinig metingen voor een gemiddelde per maand.
const PUTTEN={
  metsteren:{naam:'Metsteren',maaiveld:40.53,data:GROND,opslag:'neerslag-grond',bron:'grondwater.json',min:100,weinig:false,jaar:'1',vbjaar:'5',vm:12,
    jaren:[['Laatste jaar','1'],['Laatste 5 jaar','5'],['Sinds 2006','99']],vbjaren:[['Laatste 2 jaar','2'],['Laatste 5 jaar','5'],['Sinds 2008','99']]},
  binderveld:{naam:'Binderveld',maaiveld:30.51,data:GROND2,opslag:'neerslag-grond-binderveld',bron:'grondwater-binderveld.json',min:30,weinig:true,jaar:'99',vbjaar:'99',vm:4,
    jaren:[['Laatste 5 jaar','5'],['Laatste 10 jaar','10'],['Sinds 2004','99']],vbjaren:[['Laatste 5 jaar','5'],['Laatste 10 jaar','10'],['Sinds 2008','99']]}};
let put=PUTTEN.metsteren;
try{put=PUTTEN[localStorage.getItem('neerslag-put')]||put}catch(e){/* keuze niet leesbaar: Metsteren */}
for(const q of Object.values(PUTTEN))try{const c=JSON.parse(localStorage.getItem(q.opslag)||'null');if(c&&c.length>=q.data.length)q.data=c}catch(e){/* cache onleesbaar: meegeleverde metingen volstaan */}
// DOV laat ophalen vanuit een webpagina niet toe. Een dagelijkse taak bewaart de metingen daarom in de repository.
// GitHub Pages publiceert wijzigingen van zo'n taak niet vanzelf, dus wordt dat bestand rechtstreeks gelezen.
const GRONDBRON='https://raw.githubusercontent.com/Valgrau/Diversen/main/neerslag/';
async function leesGrond(u,min){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
  try{
    const r=await fetch(u,{signal:c.signal,cache:'no-cache'});if(!r.ok)throw new Error('HTTP '+r.status);
    const a=await r.json();
    if(!Array.isArray(a)||a.length<min||!a.every((x)=>/^\d{4}-\d\d-\d\d$/.test(x[0])&&Number.isFinite(x[1])))throw new Error('onverwacht antwoord');
    return a;
  }finally{clearTimeout(t)}
}
async function haalGrond(){
  await Promise.all(Object.values(PUTTEN).map(async(q)=>{
    try{q.data=await leesGrond(GRONDBRON+q.bron,q.min);q.fout=false;try{localStorage.setItem(q.opslag,JSON.stringify(q.data))}catch(e){/* opslag vol */}}
    catch(e){console.log('grondwater mislukt: '+e.message);q.fout=true;
      try{const a=await leesGrond(q.bron,q.min);if(a[a.length-1][0]>q.data[q.data.length-1][0])q.data=a}catch(f){/* laatst bekende metingen blijven staan */}}
  }));
  tekenGrond();
}
// Dag van het jaar als hoek, voor de seizoenslijn
const hoek=(d)=>2*Math.PI*(Date.parse(d)-Date.parse(d.slice(0,4)+'-01-01'))/DAG/365.25;
// Normaal peil bij weinig metingen: een vloeiende lijn over het jaar, berekend uit alle metingen samen (kleinste kwadraten)
function seizoen(data){
  const X=data.map(([d])=>[1,Math.cos(hoek(d)),Math.sin(hoek(d))]),m=[0,1,2].map((i)=>[...[0,1,2].map((j)=>som(X.map((r)=>r[i]*r[j]))),som(X.map((r,k)=>r[i]*data[k][1]))]);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(j!==i){const f=m[j][i]/m[i][i];for(let k=i;k<4;k++)m[j][k]-=f*m[i][k]}
  const c=m.map((r,i)=>r[3]/r[i]);return (d)=>c[0]+c[1]*Math.cos(hoek(d))+c[2]*Math.sin(hoek(d));
}
function tekenGrond(){
  const grond=put.data,MV=put.maaiveld,[d,p]=grond[grond.length-1],mnd=d.slice(5,7),jr={};
  for(const k of document.querySelectorAll('#putkeuze button'))k.setAttribute('aria-pressed',PUTTEN[k.value]===put);
  for(const e of document.querySelectorAll('[data-put]'))e.hidden=PUTTEN[e.dataset.put]!==put;
  for(const e of document.querySelectorAll('.putnaam'))e.textContent=put.naam;
  $('gw').textContent=nf(MV-p,2);$('kortgrond').textContent=`${put.naam}, ${nf(MV-p,2)} m diep`+(put.weinig?` in ${ml(d)}`:'');
  $('gwdag').textContent=`gemeten op ${dl(d)}`+(put.weinig?', de laatste meting':'')+(put.fout?'. Nieuwe metingen ophalen is niet gelukt.':'');
  for(const [e,v] of grond)if(e.slice(5,7)===mnd&&e.slice(0,4)<d.slice(0,4))(jr[e.slice(0,4)]??=[]).push(v);
  const g=Object.values(jr).map((a)=>som(a)/a.length),cm=Math.round((p-(put.weinig?seizoen(grond)(d):som(g)/g.length))*100);
  const b=document.createElement('b');b.textContent=cm?`${Math.abs(cm)} cm ${cm<0?'lager':'hoger'}`:'even hoog';
  $('gwzin').replaceChildren(put.weinig?'Het grondwater stond toen ':'Het grondwater staat ',b,cm?' dan':' als',put.weinig?' normaal in die tijd van het jaar.':` gemiddeld in ${MND[+mnd-1]} sinds 2006.`);
  kies($('kiesgrond'),put.jaren,put.jaar,(w)=>{put.jaar=w;tekenGrond()});
  const van=`${+d.slice(0,4)-put.jaar}${d.slice(4)}`,a=grond.filter((x)=>x[0]>=van).map(([e,v])=>({t:Date.parse(e),v:MV-v,tip:[nf(MV-v,2)+' m onder de grond',dl(e)]}));
  lijn($('grond'),a,`Grondwaterstand in ${put.naam} in meter onder de grond, ${a[0].tip[1]} tot en met ${dl(d)}`,{omlaag:true});
  if(window.tekenVerband)window.tekenVerband();
}
for(const k of document.querySelectorAll('#putkeuze button'))k.onclick=()=>{put=PUTTEN[k.value];try{localStorage.setItem('neerslag-put',k.value)}catch(e){/* opslag vol */}tekenGrond()};
// a: {t, v, tip:[waarde, wanneer]}; opties: omlaag (as omgekeerd), drempels [[waarde, naam]], uren (tijdas in uren), dagen (tijdas per week)
function lijn(vak,a,label,o={}){
  const W=vak.clientWidth||320,H=230,T=12,B=24,L=42,R=8,iw=W-L-R,ih=H-T-B;
  const lo=Math.min(...a.map((r)=>r.v)),hi=Math.max(...a.map((r)=>r.v)),st=hi-lo>3?schaal(hi-lo).s:hi-lo>1.2?.5:hi-lo>.5?.25:hi-lo>.15?.1:.05,y0=Math.floor(lo/st)*st,y1=Math.max(y0+st,Math.ceil(hi/st)*st);
  const y=(m)=>T+(o.omlaag?m-y0:y1-m)/(y1-y0)*ih,t0=a[0].t,t1=a[a.length-1].t,x=(t)=>L+(t-t0)/(t1-t0)*iw;
  const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.setAttribute('height',H);s.setAttribute('role','img');s.setAttribute('aria-label',label);
  for(let i=0;y0+i*st<=y1+1e-9;i++){const m=y0+i*st;el(s,'line',{x1:L,x2:W-R,y1:y(m),y2:y(m),style:'stroke:var(--line)'});el(s,'text',{x:L-6,y:y(m)+4,'text-anchor':'end'},nf(m,st===.25||st===.05?2:st<1?1:0))}
  for(const [m,naam] of o.drempels||[])if(m>=y0&&m<=y1){el(s,'line',{x1:L,x2:W-R,y1:y(m),y2:y(m),style:'stroke:var(--fg);stroke-width:1.5;stroke-dasharray:5 4'});el(s,'text',{x:L+4,y:y(m)-5,class:'w'},naam)}
  const jaren=(t1-t0)/(365*DAG),D0=new Date(t0);
  if(o.uren){const dag=t1-t0>3*DAG,sp=dag?DAG:DAG/2;for(let u=Math.ceil((t0+36e5)/sp)*sp-36e5;u<t1;u+=sp)if(x(u)<W-20&&x(u)>L+12)el(s,'text',{x:x(u),y:H-6,'text-anchor':'middle'},dag||klok(u)==='00:00'?dl(wdag(iso2(u)),false).replace(/ (...).*/,' $1'):klok(u))}
  else if(o.dagen)for(let u=t0;u<=t1;u+=7*DAG){if(x(u)<W-16)el(s,'text',{x:Math.max(L+10,x(u)),y:H-6,'text-anchor':'middle'},`${+iso(u).slice(8)} ${kort(+iso(u).slice(5,7))}`)}
  else if(jaren<2)for(let k=1;k<30;k+=jaren>1.2?6:3){const u=Date.UTC(D0.getUTCFullYear(),D0.getUTCMonth()+k,1);if(u<t1&&x(u)<W-20){const e=iso(u);el(s,'text',{x:x(u),y:H-6,'text-anchor':'middle'},kort(+e.slice(5,7))+(e.slice(5,7)<'04'?' '+e.slice(0,4):''))}}
  else{const per=jaren>8?5:1;for(let j=D0.getUTCFullYear()+1;j<=new Date(t1).getUTCFullYear();j++)if(j%per===0&&x(Date.UTC(j,0,1))<W-16)el(s,'text',{x:x(Date.UTC(j,0,1)),y:H-6,'text-anchor':'middle'},j)}
  el(s,'path',{d:a.map((r,i)=>`${i?'L':'M'}${x(r.t).toFixed(1)},${y(r.v).toFixed(1)}`).join(''),style:'fill:none;stroke:var(--s1);stroke-width:2;stroke-linejoin:round'});
  const stip=(r)=>el(s,'circle',{cx:x(r.t),cy:y(r.v),r:4,style:'fill:var(--s1);stroke:var(--card);stroke-width:2'});
  if(a.length<50)a.forEach(stip);else stip(a[a.length-1]);
  const kr=el(s,'line',{y1:T,y2:T+ih,style:'stroke:var(--mut);visibility:hidden'}),pt=el(s,'circle',{r:5,style:'fill:var(--s1);stroke:var(--card);stroke-width:2;visibility:hidden'});
  const tip=document.createElement('div');tip.className='tip';tip.hidden=true;
  const toon=(e)=>{const px=e.clientX-s.getBoundingClientRect().left,r=a.reduce((p,q)=>Math.abs(x(q.t)-px)<Math.abs(x(p.t)-px)?q:p),X=x(r.t);
    tip.replaceChildren(...r.tip.map((t)=>{const d=document.createElement('div');d.textContent=t;return d}));tip.hidden=false;
    const w=tip.offsetWidth;tip.style.left=Math.min(W-w,Math.max(0,X+12+w>W?X-12-w:X+12))+'px';
    kr.setAttribute('x1',X);kr.setAttribute('x2',X);pt.setAttribute('cx',X);pt.setAttribute('cy',y(r.v));kr.style.visibility=pt.style.visibility='visible'};
  koppel(s,tip,toon,()=>{kr.style.visibility=pt.style.visibility='hidden'},20);
  vak.replaceChildren(s,tip);
  const tb=document.createElement('table');for(const r of [...a].reverse()){const tr=tb.insertRow();tr.insertCell().textContent=r.tip[1];tr.insertCell().textContent=r.tip[0]}
  vak.parentElement.querySelector('.tab').replaceChildren(tb);
}

// Melsterbeek: peil in m TAW, station L09_15K
const WAAK=27,ALARM=27.5;
const iso2=(ms)=>new Date(ms).toISOString();
let beek=null,bd='2',bfout=false;
try{beek=JSON.parse(localStorage.getItem('neerslag-beek')||'null')}catch(e){/* cache onleesbaar */}
async function haalBeek(){
  try{
    const [k,j]=await Promise.all([haal(`&ts_id=${TS_BEEK}&period=P7D`),haal(`&ts_id=${TS_BEEKMAX}&period=P1Y`)]);
    const g=([,v])=>v!==null&&isFinite(v),n={k:k.filter(g),j:j.filter(g)};
    if(!n.k.length)throw new Error('geen metingen');
    beek=n;bfout=false;try{localStorage.setItem('neerslag-beek',JSON.stringify(n))}catch(e){/* opslag vol */}
  }catch(e){console.log('beek mislukt: '+e.message);bfout=true}
  tekenBeek();
}
function tekenBeek(){
  if(!beek){$('bktijd').textContent=bfout?'Ophalen mislukt. Tik op Vernieuwen als je verbinding hebt.':'cijfers worden opgehaald';return}
  const [t,v]=beek.k[beek.k.length-1],T=Date.parse(t),oud=beek.k.find(([u])=>Date.parse(u)>=T-DAG),b=(x)=>{const e=document.createElement('b');e.textContent=x;return e};
  $('bk').textContent=nf(v,2);$('kortbeek').textContent=`${nf(v,2)} m TAW`;
  $('bktijd').textContent=`gemeten op ${dl(wdag(t),false)} om ${klok(T)}`+(bfout?'. Nieuwe cijfers ophalen is niet gelukt.':'');
  const cm=Math.round((v-oud[1])*100),w=Math.round((WAAK-v)*100);
  $('bkzin').replaceChildren(...(v>=ALARM?['Het peil staat ',b('boven de alarmdrempel'),' van 27,50 m.']:v>=WAAK?['Het peil staat ',b('boven de waakdrempel'),' van 27,00 m.']:['Het peil staat ',b(`${w} cm onder de waakdrempel`),' van 27,00 m.']),
    ` In 24 uur is het ${cm?`${Math.abs(cm)} cm ${cm>0?'gestegen':'gedaald'}`:'gelijk gebleven'}.`);
  const jaar=bd==='365',a=(jaar?beek.j:beek.k.filter(([u])=>Date.parse(u)>=T-bd*DAG)).map(([u,x])=>({t:Date.parse(u),v:x,tip:[nf(x,2)+' m TAW',jaar?dl(wdag(u)):`${dl(wdag(u),false)}, ${klok(Date.parse(u))}`]}));
  $('bkkey').textContent=jaar?'Hoogste peil van elke dag':'Peil om het kwartier';
  if(a.length>1)lijn($('beek'),a,`Waterpeil van de Melsterbeek in Rummen, ${a[0].tip[1]} tot en met ${a[a.length-1].tip[1]}`,{uren:!jaar,drempels:[[WAAK,'waakdrempel'],[ALARM,'alarmdrempel']]});
}
$('kiesbeek').onchange=()=>{bd=$('kiesbeek').value;tekenBeek()};

let bw=innerWidth;addEventListener('resize',()=>{if(innerWidth!==bw){bw=innerWidth;teken();tekenGrond();tekenBeek();window.tekenExtra()}});
teken();tekenGrond();tekenBeek();ververs();

// Opnieuw ophalen als de app weer op het scherm komt
document.addEventListener('visibilitychange',()=>{if(!document.hidden)ververs()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch((e)=>console.log('offline niet beschikbaar: '+e.message));
