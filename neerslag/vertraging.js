'use strict';
// Vertraging tussen regen in Runkelen en het peil van de Melsterbeek in Rummen. Gelijk in de Android- en de iPad-versie.
const UUR=36e5;
// regen: Map(begin van het uur in ms -> mm), peil: Map(ms -> m TAW, om het kwartier). Geeft de buien waarbij de vertraging duidelijk te meten is.
// Een bui: minstens 5 mm in hoogstens 12 uur, met 6 droge uren ervoor en erna, waarop de beek minstens 10 cm stijgt.
function zoekBuien(regen,peil){
  const groep=[];let g=null;
  for(const t of [...regen.keys()].sort((a,b)=>a-b)){const v=regen.get(t);if(!(v>=.2))continue;
    if(g&&t-g.e<=6*UUR){g.e=t;g.mm+=v;if(v>g.max){g.max=v;g.pt=t}}else groep.push(g={s:t,e:t,mm:v,max:v,pt:t})}
  const uit=[];
  groep.forEach((b,i)=>{
    if(b.mm<5||b.e-b.s>11*UUR)return;
    // de top moet vallen binnen 18 uur na de regen en voor een volgende bui kan meespelen
    const na=groep.slice(i+1).find((x)=>x.mm>=3),eind=Math.min(b.e+19*UUR,na?na.s+3*UUR:Infinity),p=[];
    for(let t=b.s;t<=eind;t+=UUR/4)if(peil.has(t))p.push([t,peil.get(t)]);
    if(p.length<.9*(eind-b.s)/(UUR/4)||p[p.length-1][0]<eind-UUR/2)return;
    const top=p.reduce((a,x)=>x[1]>a[1]?x:a),voor=p.filter((x)=>x[0]<=top[0]),dal=voor.reduce((a,x)=>x[1]<=a[1]?x:a),hoofd=b.pt+UUR/2;
    if(top[1]-dal[1]<.1||top[0]>eind-UUR||top[0]<=hoofd)return;
    const st=voor.find((x)=>x[0]>dal[0]&&x[1]>=dal[1]+.03);
    uit.push({s:b.s,mm:Math.round(b.mm*10)/10,hoofd,top:top[0],cm:Math.round((top[1]-dal[1])*100),start:Math.max(0,(st[0]-b.s)/UUR),na:(top[0]-hoofd)/UUR});
  });
  return uit;
}
const deelwaarde=(a,p)=>{const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*p,f=Math.floor(i);return s[f]+((s[f+1]??s[f])-s[f])*(i-f)};
// Regen per uur en peil per halfuur rond een bui, voor de grafiek. Begint 2 uur voor de regen en loopt tot 6 uur na de top.
function reeksBui(b,regen,peil){
  const van=b.s-2*UUR,tot=Math.max(b.top+6*UUR,b.hoofd+12*UUR),r=[],p=[];
  for(let t=van;t<tot;t+=UUR)r.push(regen.get(t)??null);
  for(let t=van;t<=tot;t+=UUR/2)p.push(peil.get(t)??null);
  return {...b,van,r,p};
}

if(typeof document!=='undefined'){
const AANTAL=10; // zoveel buien zijn apart te bekijken
// meegeleverde buien: [begin in uren sinds 1970, mm, hevigste uur, top, stijging in cm, begin van de stijging], tijden in uren na het begin
let vb={tot:VERTR.tot,e:VERTR.e.map(([s,mm,h,t,cm,st])=>({s:s*UUR,mm,hoofd:(s+h)*UUR,top:(s+t)*UUR,cm,start:st,na:t-h})),reeks:VERTR.reeks},vfout=false,vkies=null;
const meng=(oud,nieuw)=>[...new Map([...oud,...nieuw].map((x)=>[x.s,x]))].map((x)=>x[1]).sort((a,b)=>a.s-b.s);
try{const c=JSON.parse(localStorage.getItem('neerslag-vertraging')||'null');
  if(c&&c.tot>vb.tot)vb={tot:c.tot,e:meng(vb.e,c.e),reeks:meng(vb.reeks,c.reeks).slice(-AANTAL)}}catch(e){/* cache onleesbaar: meegeleverde buien volstaan */}
// Alleen de dagen sinds de vorige keer ophalen, met 4 dagen overlap voor buien die toen nog bezig waren
window.haalVertraging=async()=>{
  try{
    const van=iso(vb.tot-4*DAG),m=(a)=>new Map(a.filter(([,v])=>v!==null&&isFinite(v)).map(([t,v])=>[Date.parse(t),v]));
    const [r,p]=(await Promise.all([haal(`&ts_id=${TS_UUR}&from=${van}`),haal(`&ts_id=${TS_BEEK}&from=${van}`)])).map(m);
    if(!r.size||!p.size)throw new Error('geen metingen');
    // een bui die al bezig was aan het begin van de opgehaalde periode is niet volledig
    const grens=Math.min(...r.keys())+12*UUR,n=zoekBuien(r,p).filter((b)=>b.s>=grens),oud=(x)=>x.s<grens;
    vb={tot:Math.max(vb.tot,Math.min(Math.max(...r.keys()),Math.max(...p.keys()))),e:[...vb.e.filter(oud),...n],reeks:[...vb.reeks.filter(oud),...n.map((b)=>reeksBui(b,r,p))].slice(-AANTAL)};
    vfout=false;
    try{localStorage.setItem('neerslag-vertraging',JSON.stringify({...vb,e:vb.e.filter((x)=>x.s>=VERTR.tot-5*DAG)}))}catch(e){/* opslag vol: volgende keer opnieuw ophalen */}
  }catch(e){console.log('vertraging mislukt: '+e.message);vfout=true}
  tekenVertraging();
};
const duur=(v)=>{const h=Math.round(v*2)/2;return nf(h,h%1?1:0)};
const precies=(v)=>{const m=Math.round(v*60),u=Math.floor(m/60);return `${u} uur${m%60?` ${m%60} min`:''}`};
window.tekenVertraging=()=>{
  const na=vb.e.map((x)=>x.na),b=(t)=>{const e=document.createElement('b');e.textContent=t;return e},mid=duur(deelwaarde(na,.5));
  $('vt').textContent=mid;$('kortvertraging').textContent=`ongeveer ${mid} uur`;
  $('vtzin').replaceChildren('Bij de helft van de buien duurt het ',b(`${duur(deelwaarde(na,.25))} tot ${duur(deelwaarde(na,.75))} uur`),`. Het water begint meestal al ongeveer ${duur(deelwaarde(vb.e.map((x)=>x.start),.5))} uur na de eerste regen duidelijk te stijgen.`);
  $('vtbron').textContent=`Berekend uit ${na.length} buien sinds 2016`+(vfout?'. Nieuwe metingen ophalen is niet gelukt.':'');
  const vak=Array.from({length:10},(_,i)=>na.filter((v)=>{const k=Math.max(1,Math.round(v));return i===9?k>=10:k===i+1}).length);
  balken($('vthoe'),vak.map((n,i)=>({v:n,lab:i===9?'10+':`${i+1}`,tip:[`${n} ${n===1?'bui':'buien'}`,i===9?'10 uur of langer':`ongeveer ${i+1} uur`]})),'Aantal buien per vertraging in uren',true,5);
  const a=[...vb.reeks].reverse(),s=$('kiesbui');
  if(!a.some((x)=>x.s===vkies))vkies=null; // niets gekozen: altijd de nieuwste bui
  s.replaceChildren(...a.map((x)=>new Option(`${dl(brusselsDag2(x.s))}, ${nf(x.mm)} mm`,x.s)));s.value=vkies??a[0].s;
  s.onchange=()=>{vkies=+s.value;toon()};
  const toon=()=>{const x=a.find((y)=>y.s===+s.value),dag=brusselsDag2(x.hoofd)===brusselsDag2(x.top)?'':' de volgende dag';
    $('buizin').replaceChildren(`De hevigste regen viel rond ${klok(x.hoofd)}. Het hoogste peil kwam${dag} om ${klok(x.top)}, `,b(`${precies(x.na)} later`),`. De beek steeg ${x.cm} cm.`);
    buiGrafiek($('bui'),x)};
  toon();
};
const brusselsDag2=(ms)=>new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Europe/Brussels'});
// Regen boven, peil eronder, met dezelfde tijdas
function buiGrafiek(vak,b){
  const W=vak.clientWidth||320,L=42,R=10,iw=W-L-R,RT=24,RH=62,PT=140,PH=110,H=PT+PH+24;
  const t0=b.van,t1=b.van+(b.p.length-1)*UUR/2,x=(t)=>L+(t-t0)/(t1-t0)*iw,bw=iw*UUR/(t1-t0);
  const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.setAttribute('height',H);s.setAttribute('role','img');
  s.setAttribute('aria-label',`Regen en peil van de Melsterbeek bij de bui van ${dl(brusselsDag2(b.s))}: ${precies(b.na)} vertraging`);
  const rm=Math.max(1,Math.ceil(Math.max(...b.r.map((v)=>v||0)))),ry=(v)=>RT+RH-v/rm*RH;
  const pv=b.p.filter((v)=>v!==null),lo=Math.min(...pv),hi=Math.max(...pv),st=[.05,.1,.25,.5,1].find((q)=>(hi-lo)/q<=4)||2,y0=Math.floor(lo/st+1e-6)*st,y1=Math.max(y0+st,Math.ceil(hi/st-1e-6)*st),py=(v)=>PT+(y1-v)/(y1-y0)*PH;
  el(s,'text',{x:0,y:12,class:'w'},'Regen (mm per uur)');el(s,'text',{x:0,y:PT-14,class:'w'},'Peil (m TAW)');
  for(const v of [0,rm]){el(s,'line',{x1:L,x2:W-R,y1:ry(v),y2:ry(v),style:'stroke:var(--line)'});el(s,'text',{x:L-6,y:ry(v)+4,'text-anchor':'end'},v)}
  for(let i=0;y0+i*st<=y1+1e-9;i++){const v=y0+i*st;el(s,'line',{x1:L,x2:W-R,y1:py(v),y2:py(v),style:'stroke:var(--line)'});el(s,'text',{x:L-6,y:py(v)+4,'text-anchor':'end'},nf(v,2))}
  const sp=(t1-t0)/UUR>30?12:6;
  for(let t=t0;t<=t1;t+=UUR)if(+klok(t).slice(0,2)%sp===0&&x(t)>L+8&&x(t)<W-18)el(s,'text',{x:x(t),y:H-6,'text-anchor':'middle'},klok(t));
  for(const t of [b.hoofd,b.top])el(s,'line',{x1:x(t),x2:x(t),y1:t===b.hoofd?RT:RT+RH+14,y2:PT+PH,style:'stroke:var(--fg);stroke-width:1.5;stroke-dasharray:4 4'});
  b.r.forEach((v,i)=>{if(v>0){const X=x(t0+i*UUR)+1,w=Math.max(1,bw-2),h=ry(v),c=Math.min(3,w/2,RT+RH-h);el(s,'path',{d:`M${X},${RT+RH}V${h+c}Q${X},${h} ${X+c},${h}H${X+w-c}Q${X+w},${h} ${X+w},${h+c}V${RT+RH}Z`,style:'fill:var(--s1)'})}});
  // de vertraging zelf, tussen de twee grafieken
  const my=RT+RH+20,xa=x(b.hoofd),xb=x(b.top);el(s,'line',{x1:xa,x2:xb,y1:my,y2:my,style:'stroke:var(--fg);stroke-width:2'});
  const naast=xb+105<W;el(s,'text',{x:naast?xb+6:xa-6,y:my+4,'text-anchor':naast?'start':'end',class:'w'},`${precies(b.na)} later`);
  let d='',pen='M';b.p.forEach((v,i)=>{if(v===null){pen='M';return}d+=`${pen}${x(t0+i*UUR/2).toFixed(1)},${py(v).toFixed(1)}`;pen='L'});
  el(s,'path',{d,style:'fill:none;stroke:var(--s1);stroke-width:2;stroke-linejoin:round'});
  const kr=el(s,'line',{y1:RT,y2:PT+PH,style:'stroke:var(--mut);visibility:hidden'}),pt=el(s,'circle',{r:5,style:'fill:var(--s1);stroke:var(--card);stroke-width:2;visibility:hidden'});
  const tip=document.createElement('div');tip.className='tip';tip.hidden=true;
  const rij=(i)=>{const t=t0+i*UUR/2,v=b.p[i],r=b.r[Math.floor(i/2)];return [v===null?'geen meting':nf(v,2)+' m TAW',`${dl(brusselsDag2(t),false)}, ${klok(t)}`,r==null?'geen regenmeting':`${nf(r)} mm regen in dat uur`]};
  const toon=(e)=>{const px=e.clientX-s.getBoundingClientRect().left,i=Math.max(0,Math.min(b.p.length-1,Math.round((px-L)/iw*(b.p.length-1)))),X=x(t0+i*UUR/2);
    tip.replaceChildren(...rij(i).map((t)=>{const q=document.createElement('div');q.textContent=t;return q}));tip.hidden=false;
    const w=tip.offsetWidth;tip.style.left=Math.min(W-w,Math.max(0,X+12+w>W?X-12-w:X+12))+'px';
    kr.setAttribute('x1',X);kr.setAttribute('x2',X);kr.style.visibility='visible';
    if(b.p[i]===null)pt.style.visibility='hidden';else{pt.setAttribute('cx',X);pt.setAttribute('cy',py(b.p[i]));pt.style.visibility='visible'}};
  koppel(s,tip,toon,()=>{kr.style.visibility=pt.style.visibility='hidden'},20);
  vak.replaceChildren(s,tip);
  const tb=document.createElement('table');
  for(let i=b.p.length-1;i>=0;i--){const q=rij(i),tr=tb.insertRow();tr.insertCell().textContent=q[1];tr.insertCell().textContent=q[0];tr.insertCell().textContent=b.r[Math.floor(i/2)]==null?'–':nf(b.r[Math.floor(i/2)])+' mm'}
  vak.parentElement.querySelector('.tab').replaceChildren(tb);
}
}
