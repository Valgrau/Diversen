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
// Voor een korte periode: elke stijging van minstens 3 cm, met de hevigste regen (minstens 0,5 mm in een uur) in de 12 uur voor de top.
// Een top telt pas als het peil daarna weer 3 cm gezakt is.
function zoekStijgingen(regen,peil){
  const uit=[];let op=false,dal=null,top=null,vorig=0;
  for(const t of [...peil.keys()].sort((a,b)=>a-b)){const v=peil.get(t);
    if(!op){if(!dal||v<=dal[1])dal=[t,v];else if(v-dal[1]>=.03){op=true;top=[t,v]}continue}
    if(v>top[1])top=[t,v];
    if(top[1]-v<.03)continue;
    let b=null,s=null,mm=0;
    for(let u=Math.max(Math.ceil((top[0]-12*UUR)/UUR)*UUR,vorig);u+UUR/2<top[0];u+=UUR){const x=regen.get(u)||0;mm+=x;if(x>=.2&&s===null)s=u;if(x>=.5&&(!b||x>b[1]))b=[u,x]}
    if(b){const hoofd=b[0]+UUR/2;vorig=b[0]+UUR;uit.push({s,mm:Math.round(mm*10)/10,hoofd,top:top[0],cm:Math.round((top[1]-dal[1])*100),na:(top[0]-hoofd)/UUR})}
    op=false;dal=[t,v];
  }
  return uit;
}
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
let vb={tot:VERTR.tot,e:VERTR.e.map(([s,mm,h,t,cm,st])=>({s:s*UUR,mm,hoofd:(s+h)*UUR,top:(s+t)*UUR,cm,start:st,na:t-h})),reeks:VERTR.reeks,kort:null,lijn:null},vfout=false,vkies=null,vper='alle';
try{if(localStorage.getItem('neerslag-vtperiode')==='14')vper='14'}catch(e){/* geen opslag */}
const meng=(oud,nieuw)=>[...new Map([...oud,...nieuw].map((x)=>[x.s,x]))].map((x)=>x[1]).sort((a,b)=>a.s-b.s);
try{const c=JSON.parse(localStorage.getItem('neerslag-vertraging')||'null');
  if(c&&c.tot>vb.tot)vb={tot:c.tot,e:meng(vb.e,c.e),reeks:meng(vb.reeks,c.reeks).slice(-AANTAL),kort:c.kort||null,lijn:c.lijn||null}}catch(e){/* cache onleesbaar: meegeleverde buien volstaan */}
// De laatste 16 dagen ophalen, of meer als het langer geleden is: met 4 dagen overlap voor buien die toen nog bezig waren
window.haalVertraging=async()=>{
  try{
    const van=iso(Math.min(vb.tot-4*DAG,Date.now()-16*DAG)),m=(a)=>new Map(a.filter(([,v])=>v!==null&&isFinite(v)).map(([t,v])=>[Date.parse(t),v]));
    const [r,p]=(await Promise.all([haal(`&ts_id=${TS_UUR}&from=${van}`),haal(`&ts_id=${TS_BEEK}&from=${van}`)])).map(m);
    if(!r.size||!p.size)throw new Error('geen metingen');
    // een bui die al bezig was aan het begin van de opgehaalde periode is niet volledig
    const grens=Math.min(...r.keys())+12*UUR,n=zoekBuien(r,p).filter((b)=>b.s>=grens),oud=(x)=>x.s<grens;
    vb={tot:Math.max(vb.tot,Math.min(Math.max(...r.keys()),Math.max(...p.keys()))),e:[...vb.e.filter(oud),...n],reeks:[...vb.reeks.filter(oud),...n.map((b)=>reeksBui(b,r,p))].slice(-AANTAL),
      kort:zoekStijgingen(r,p).filter((b)=>b.top>=Date.now()-14*DAG).map((b)=>reeksBui(b,r,p)),lijn:tweeReeksen(r,p)};
    vfout=false;
    try{localStorage.setItem('neerslag-vertraging',JSON.stringify({...vb,e:vb.e.filter((x)=>x.s>=VERTR.tot-5*DAG)}))}catch(e){/* opslag vol: volgende keer opnieuw ophalen */}
  }catch(e){console.log('vertraging mislukt: '+e.message);vfout=true}
  tekenVertraging();
};
// Regen en peil per uur, vanaf middernacht (wintertijd) 14 dagen geleden
function tweeReeksen(r,p){
  const van=Date.parse(wdag(iso2(Date.now())))-UUR-14*DAG,a=[],b=[];
  for(let t=van;t<=Date.now();t+=UUR){a.push(r.get(t)??null);b.push(p.get(t)??null)}
  return {van,r:a,p:b};
}
const duur=(v)=>{const h=Math.round(v*2)/2;return nf(h,h%1?1:0)};
const precies=(v)=>{const m=Math.round(v*60),u=Math.floor(m/60);return `${u} uur${m%60?` ${m%60} min`:''}`};
window.tekenVertraging=()=>{
  const b=(t)=>{const e=document.createElement('b');e.textContent=t;return e},alle=vb.e.map((x)=>x.na),kort14=vper==='14';
  const mid=duur(deelwaarde(alle,.5)),rec=(vb.kort||[]).filter((x)=>x.top>=Date.now()-14*DAG),na=kort14?rec.map((x)=>x.na):alle,n=na.length;
  $('kortvertraging').textContent=`ongeveer ${mid} uur`;
  for(const k of document.querySelectorAll('#vtkeuze button'))k.setAttribute('aria-pressed',k.value===vper);
  $('vt').textContent=n?duur(deelwaarde(na,.5)):'—';
  const mis=vfout?'. Nieuwe metingen ophalen is niet gelukt.':'';
  if(!kort14){
    $('vtzin').replaceChildren('Bij de helft van de buien duurt het ',b(`${duur(deelwaarde(na,.25))} tot ${duur(deelwaarde(na,.75))} uur`),`. Het water begint meestal al ongeveer ${duur(deelwaarde(vb.e.map((x)=>x.start),.5))} uur na de eerste regen duidelijk te stijgen.`);
    $('vtbron').textContent=`Berekend uit ${n} buien sinds 2016`+mis;
  }else{
    const lo=n&&duur(Math.min(...na)),hi=n&&duur(Math.max(...na));
    $('vtzin').replaceChildren(...(n?['De beek steeg ',b(`${n} keer`),` door regen. Het hoogste peil kwam ${lo===hi?lo:`${lo} tot ${hi}`} uur na de hevigste regen. Over alle buien sinds 2016 is dat ongeveer ${mid} uur.`]
      :[vb.kort?'De beek is de laatste 14 dagen niet duidelijk gestegen door regen.':vfout?'Tik op Vernieuwen als je verbinding hebt.':'De metingen worden opgehaald.']));
    $('vtbron').textContent=(n?`Berekend uit ${n} ${n===1?'stijging':'stijgingen'} in de laatste 14 dagen`:'Laatste 14 dagen')+mis;
  }
  tekenCurves(kort14);
  $('vthoeblok').hidden=!n;$('buikaart').hidden=!n;
  if(!n)return;
  const wat=kort14?['stijging','stijgingen']:['bui','buien'];$('vthoekey').textContent=`Aantal ${wat[1]} per vertraging, in uren`;
  const vak=Array.from({length:10},(_,i)=>na.filter((v)=>{const k=Math.max(1,Math.round(v));return i===9?k>=10:k===i+1}).length);
  balken($('vthoe'),vak.map((m,i)=>({v:m,lab:i===9?'10+':`${i+1}`,tip:[`${m} ${m===1?wat[0]:wat[1]}`,i===9?'10 uur of langer':`ongeveer ${i+1} uur`]})),`Aantal ${wat[1]} per vertraging in uren`,true,kort14?4:5);
  const a=[...(kort14?rec:vb.reeks)].reverse(),s=$('kiesbui');
  if(!a.some((x)=>x.top===vkies))vkies=null; // niets gekozen: altijd de nieuwste
  s.replaceChildren(...a.map((x)=>new Option(kort14?`${dl(brusselsDag2(x.top),false)} om ${klok(x.top)}, ${x.cm} cm`:`${dl(brusselsDag2(x.s))}, ${nf(x.mm)} mm`,x.top)));s.value=vkies??a[0].top;
  s.onchange=()=>{vkies=+s.value;toon()};
  const toon=()=>{const x=a.find((y)=>y.top===+s.value),dag=brusselsDag2(x.hoofd)===brusselsDag2(x.top)?'':' de volgende dag';
    $('buizin').replaceChildren(`De hevigste regen viel rond ${klok(x.hoofd)}. Het hoogste peil kwam${dag} om ${klok(x.top)}, `,b(`${precies(x.na)} later`),`. De beek steeg ${x.cm} cm.`);
    buiGrafiek($('bui'),x)};
  toon();
};
// Regen en beek als percentage van het begin van de 14 dagen.
// Regen per uur is meestal 0 en kan dus niet op 100 % beginnen. Daarom telt de regenlijn op: 100 % is de regen van de 30 dagen ervoor, in een droge periode 60 of 90 dagen.
// Het peil in m TAW zou amper bewegen. De beeklijn gebruikt daarom de waterhoogte boven de bodem, die Waterinfo op 26,00 m TAW legt.
const BODEM=26;
function tekenCurves(aan){
  const c=vb.lijn,i0=c?c.p.findIndex((v)=>v!==null&&v-BODEM>=.03):-1,ok=aan&&c&&i0>=0&&i0<48&&c.van>Date.now()-17*DAG;
  let nd=0,basis=0;
  if(ok)for(nd of [30,60,90]){basis=0;for(let i=1;i<=nd;i++)basis+=dagen.get(iso(c.van+UUR-i*DAG))||0;if(basis>=15)break}
  $('curvekaart').hidden=!ok||basis<=0;if($('curvekaart').hidden)return;
  const h0=c.p[i0]-BODEM,laatste=c.r.reduce((m,v,i)=>v!==null?i:m,0);let mm=0;
  // een uurcijfer telt pas mee op het einde van dat uur
  const a=c.p.map((v,i)=>{if(i)mm+=c.r[i-1]||0;return {t:c.van+i*UUR,mm,regen:i<=laatste+1?100+mm/basis*100:null,beek:v===null?null:(v-BODEM)/h0*100,cm:v===null?null:(v-BODEM)*100}});
  const b=(t)=>{const e=document.createElement('b');e.textContent=t;return e},pc=(v)=>`${nf(v,0)} %`,wr=a.filter((x)=>x.regen!==null).pop(),wb=a.filter((x)=>x.beek!==null),eb=wb[wb.length-1],tb=wb.reduce((p,x)=>x.beek>p.beek?x:p),dag=(t)=>`${dl(brusselsDag2(t),false)} om ${klok(t)}`;
  $('curvezin').replaceChildren('De regen staat nu op ',b(pc(wr.regen)),`: er viel ${nf(wr.mm)} mm bij. De beek stond op ${dag(eb.t)} op `,b(pc(eb.beek)),tb===eb?', haar hoogste punt tot dan.':`. Haar hoogste punt was ${pc(tb.beek)}, op ${dag(tb.t)}.`);
  $('curveuitleg').textContent=`Regen: 100 % is de ${nf(basis)} mm die viel in de ${nd} dagen voor ${dl(brusselsDag2(c.van),false)}. Elke bui komt erbij, dus de lijn stijgt als het regent en blijft vlak als het droog is. Beek: 100 % is het water dat toen ${nf(h0*100,0)} cm boven de bodem stond (26,00 m TAW volgens Waterinfo).`;
  curveGrafiek($('curves'),a,pc);
}
function curveGrafiek(vak,a,pc){
  const W=vak.clientWidth||320,H=270,T=12,B=24,L=48,R=10,iw=W-L-R,ih=H-T-B,N=a.length-1,x=(i)=>L+i/N*iw;
  const w=a.flatMap((r)=>[r.regen,r.beek]).filter((v)=>v!==null),lo=Math.min(100,...w),hi=Math.max(110,...w),st=[10,20,25,50,100,200,250,500,1000,2000,5000].find((q)=>(hi-lo)/q<=5)||10000,y0=Math.floor(lo/st)*st,y1=Math.ceil(hi/st)*st,y=(v)=>T+(y1-v)/(y1-y0)*ih;
  const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.setAttribute('height',H);s.setAttribute('role','img');s.setAttribute('aria-label','Regen en waterhoogte van de Melsterbeek in de laatste 14 dagen, in procent van het begin');
  for(let v=y0;v<=y1;v+=st){el(s,'line',{x1:L,x2:W-R,y1:y(v),y2:y(v),style:'stroke:var(--line)'});el(s,'text',{x:L-6,y:y(v)+4,'text-anchor':'end'},pc(v))}
  el(s,'line',{x1:L,x2:W-R,y1:y(100),y2:y(100),style:'stroke:var(--mut);stroke-dasharray:4 4'});
  const om=iw<500?4:2;for(let i=0;i<=N;i+=24*om)if(x(i)<W-16)el(s,'text',{x:Math.max(L+4,x(i)),y:H-6,'text-anchor':'middle'},dl(brusselsDag2(a[i].t+UUR),false).replace(/ (...).*/,' $1'));
  for(const [k,kl] of [['regen','--s1'],['beek','--s2']]){let d='',pen='M';a.forEach((r,i)=>{if(r[k]===null){pen='M';return}d+=`${pen}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`;pen='L'});el(s,'path',{d,style:`fill:none;stroke:var(${kl});stroke-width:2;stroke-linejoin:round`})}
  const kr=el(s,'line',{y1:T,y2:T+ih,style:'stroke:var(--mut);visibility:hidden'}),pt=['--s1','--s2'].map((k)=>el(s,'circle',{r:5,style:`fill:var(${k});stroke:var(--card);stroke-width:2;visibility:hidden`}));
  const tip=document.createElement('div');tip.className='tip';tip.hidden=true;
  const regen=(r)=>r.regen===null?'geen meting':`${pc(r.regen)} (+${nf(r.mm)} mm)`,beek=(r)=>r.beek===null?'geen meting':`${pc(r.beek)} (${nf(r.cm,0)} cm)`,wan=(r)=>`${dl(brusselsDag2(r.t),false)}, ${klok(r.t)}`;
  const toon=(e)=>{const i=Math.max(0,Math.min(N,Math.round((e.clientX-s.getBoundingClientRect().left-L)/iw*N))),r=a[i],X=x(i);
    tip.replaceChildren(...[wan(r),'Regen '+regen(r),'Beek '+beek(r)].map((t)=>{const q=document.createElement('div');q.textContent=t;return q}));tip.hidden=false;
    const tw=tip.offsetWidth;tip.style.left=Math.min(W-tw,Math.max(0,X+12+tw>W?X-12-tw:X+12))+'px';kr.setAttribute('x1',X);kr.setAttribute('x2',X);kr.style.visibility='visible';
    [r.regen,r.beek].forEach((v,j)=>{if(v!==null){pt[j].setAttribute('cx',X);pt[j].setAttribute('cy',y(v))}pt[j].style.visibility=v===null?'hidden':'visible'})};
  koppel(s,tip,toon,()=>{for(const q of [kr,...pt])q.style.visibility='hidden'},20);
  vak.replaceChildren(s,tip);
  const tb=document.createElement('table'),kop=tb.createTHead().insertRow();for(const t of ['Tijd','Regen','Beek']){const q=document.createElement('th');q.scope='col';q.textContent=t;kop.append(q)}
  const lijf=tb.createTBody();for(let i=N;i>=0;i--)if(i===N||i%6===0){const tr=lijf.insertRow();for(const t of [wan(a[i]),regen(a[i]),beek(a[i])])tr.insertCell().textContent=t}
  vak.parentElement.querySelector('.tab').replaceChildren(tb);
}
for(const k of document.querySelectorAll('#vtkeuze button'))k.onclick=()=>{vper=k.value;try{localStorage.setItem('neerslag-vtperiode',vper)}catch(e){/* opslag vol */}tekenVertraging()};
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
