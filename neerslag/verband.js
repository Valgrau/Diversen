'use strict';
// Verband tussen de regen in Runkelen en het grondwater in de gekozen put. Gelijk in de Android- en de iPad-versie.
// regen: [{d, v}] per dag zonder gaten in de datums (v null als er geen meting is), grond: [[datum, m TAW]].
// normaalPeil: functie datum -> normaal peil. Zonder die functie is normaal het gemiddelde van dezelfde maand in de andere jaren.
function maakVerband(regen,grond,normaalPeil){
  const D=864e5,t0=Date.parse(regen[0].d),S=[0],M=[0];
  regen.forEach(({v},i)=>{S.push(S[i]+(v||0));M.push(M[i]+(v===null?1:0))});
  const nr=(d)=>Math.round((Date.parse(d)-t0)/D),dagenIn=(m)=>Math.round(m*365/12);
  // regen in de m maanden voor dag i, die dag zelf niet. Ontbreekt meer dan 5 % van de dagen, dan is er geen cijfer.
  const totaal=(i,m)=>{const n=dagenIn(m),a=i-n;if(a<0||i>regen.length)return null;const g=M[i]-M[a];return g>n*.05?null:(S[i]-S[a])*n/(n-g)};
  const gem=(a)=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null,jaar0=+regen[0].d.slice(0,4),jaar1=+regen[regen.length-1].d.slice(0,4)+1;
  // normaal: dezelfde tijd van het jaar in de andere jaren
  const regenNormaal=(d,m)=>{const a=[];for(let j=jaar0;j<=jaar1;j++)if(j!==+d.slice(0,4)){const v=totaal(nr(`${j}-${d.slice(5)==='02-29'?'02-28':d.slice(5)}`),m);if(v!==null)a.push(v)}return gem(a)};
  const perMnd={};for(const [d,p] of grond)((perMnd[d.slice(5,7)]??={})[d.slice(0,4)]??=[]).push(p);
  const grondNormaal=normaalPeil||((d)=>gem(Object.entries(perMnd[d.slice(5,7)]).filter(([j])=>j!==d.slice(0,4)).map((x)=>gem(x[1]))));
  // afwijkingen van normaal per grondwatermeting: x in mm regen, y in cm grondwater
  const punten=(m)=>grond.map(([d,p])=>{const mm=totaal(nr(d),m);if(mm===null)return null;const a=regenNormaal(d,m),b=grondNormaal(d);return a===null||b===null?null:{d,mm,x:mm-a,y:(p-b)*100}}).filter(Boolean);
  const past=(a)=>{const mx=gem(a.map((p)=>p.x)),my=gem(a.map((p)=>p.y));let xy=0,xx=0,yy=0;for(const p of a){xy+=(p.x-mx)*(p.y-my);xx+=(p.x-mx)**2;yy+=(p.y-my)**2}const h=xy/xx;return {h,b:my-h*mx,r:xy/Math.sqrt(xx*yy),n:a.length}};
  return {totaal,nr,punten,past,dagenIn};
}

if(typeof document!=='undefined'){
const REGENPER=[1,2,3,4,6,9,12,18,24];
let vm=12,vj='5';
const vbsleutel=(q)=>q===PUTTEN.metsteren?'neerslag-verband':'neerslag-verband-binderveld';
for(const q of Object.values(PUTTEN)){const k=lees(vbsleutel(q));if([3,4,6,9,12].includes(k))q.vm=k}
const mnd=(m)=>m===1?'1 maand':`${m} maanden`,teken1=(v,n=0)=>(Math.round(v*10**n)>0?'+':'')+nf(v,n).replace('-','−');
const meer=(v,een,groot,klein)=>Math.round(Math.abs(v))?`${nf(Math.abs(v),0)} ${een} ${v>0?groot:klein}`:null;
window.tekenVerband=()=>{
  vm=put.vm;vj=put.vbjaar;
  const grond=put.data,regen=reeks(),V=maakVerband(regen,grond,put.weinig?seizoen(grond):null),pt=V.punten(vm),f=V.past(pt),l=pt[pt.length-1];
  $('kiesvbregen').value=vm;kies($('kiesvbjaar'),put.vbjaren,vj,(w)=>{put.vbjaar=w;window.tekenVerband()});
  const a=meer(l.x,'mm','meer','minder'),b=meer(l.y,'cm','hoger','lager');
  $('vbzin').replaceChildren(`In de ${mnd(vm)} voor ${dl(l.d)} viel er `,vet(nf(l.mm,0)+' mm'),' regen, ',vet(a||'evenveel'),a?' dan':' als',' normaal. Het grondwater stond toen ',vet(b||'even hoog'),b?' dan':' als',' normaal.');
  const wat=Math.round(f.r*f.r*100);
  $('vbpuntzin').replaceChildren(`100 mm meer regen dan normaal in ${mnd(vm)} gaat samen met `,vet(`ongeveer ${nf(f.h*100,0)} cm hoger`),` grondwater. De regen verklaart zo ${wat} % van de verschillen tussen natte en droge periodes.`);
  tweeDelen($('vbsamen'),regen,V);
  wolk($('vbwolk'),pt,f);
  const r=REGENPER.map((m)=>{const q=V.past(V.punten(m));return {m,n:q.n,v:Math.max(0,q.r)**2*100}}),top=r.reduce((p,q)=>q.v>p.v?q:p),goed=r.filter((q)=>top.v-q.v<2),per=goed.length>1?`${goed[0].m} tot ${mnd(goed[goed.length-1].m)}`:mnd(top.m),drie=r.find((q)=>q.m===3);
  $('vbperzin').replaceChildren('De regen van de voorbije ',vet(per),` past het best bij het grondwater (ongeveer ${nf(top.v,0)} %). Met 3 maanden is dat ${nf(drie.v,0)} %.${put.weinig?` Dit steunt op maar ${drie.n} metingen en is dus minder zeker dan in Metsteren.`:''}`);
  balken($('vbper'),r.map((q)=>({v:q.v,lab:String(q.m),tip:[nf(q.v,0)+' % verklaard',`regen van ${mnd(q.m)}`]})),'Hoeveel van het grondwaterpeil de regen verklaart, per aantal maanden regen',true,50);
};
function doek(vak,H,label){const W=vak.clientWidth||320,s=document.createElementNS(NS,'svg');s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.setAttribute('height',H);s.setAttribute('role','img');s.setAttribute('aria-label',label);return [s,W]}
const stapVoor=(d,n)=>[.1,.25,.5,1,2,5,10,20,25,50,100,200,250,500,1000].find((q)=>d/q<=n)||2000;
function maakTip(){const t=document.createElement('div');t.className='tip';t.hidden=true;return [t,(regels)=>{t.replaceChildren(...regels.map((x)=>{const q=document.createElement('div');q.textContent=x;return q}));t.hidden=false}]}
function tabel(vak,kop,rijen){
  const tb=document.createElement('table'),k=tb.createTHead().insertRow();for(const t of kop){const q=document.createElement('th');q.scope='col';q.textContent=t;k.append(q)}
  const lijf=tb.createTBody();for(const r of rijen){const tr=lijf.insertRow();for(const t of r)tr.insertCell().textContent=t}
  vak.parentElement.querySelector('.tab').replaceChildren(tb);
}
// Regen boven, grondwater eronder, met dezelfde tijdas. Elk deel heeft zijn eigen schaal.
function tweeDelen(vak,regen,V){
  const grond=put.data,MAAIVELD=put.maaiveld;
  const eind=Date.parse(grond[grond.length-1][0]),t1=Math.max(eind,Date.parse(regen[regen.length-1].d)+DAG),e1=iso(t1),begin=vj==='99'?regen[0].d:`${+e1.slice(0,4)-vj}${e1.slice(4)}`,t0=Math.max(Date.parse(begin),Date.parse(regen[0].d));
  const g=grond.map(([d,p])=>({d,t:Date.parse(d),v:MAAIVELD-p,mm:V.totaal(V.nr(d),vm)})).filter((x)=>x.t>=t0);
  const stap=Math.max(1,Math.round((t1-t0)/DAG/700)),r=[];for(let i=V.nr(iso(t1));i>=V.nr(iso(t0));i-=stap){const mm=V.totaal(i,vm);r.unshift({t:Date.parse(regen[0].d)+i*DAG,v:mm===null?null:mm/vm})}
  const RT=26,RH=100,PT=168,PH=130,H=PT+PH+24,[s,W]=doek(vak,H,`Voortschrijdend gemiddelde van de regen over ${mnd(vm)} en grondwaterstand in ${put.naam}, ${dl(iso(t0))} tot en met ${dl(e1)}`),L=42,R=10,iw=W-L-R,x=(t)=>L+(t-t0)/(t1-t0)*iw;
  const as=(w,T,h,om)=>{const lo=Math.min(...w),hi=Math.max(...w),st=stapVoor(hi-lo,4),y0=Math.floor(lo/st+1e-6)*st,y1=Math.max(y0+st,Math.ceil(hi/st-1e-6)*st),y=(v)=>T+(om?v-y0:y1-v)/(y1-y0)*h;
    for(let i=0;y0+i*st<=y1+1e-9;i++){const v=y0+i*st;el(s,'line',{x1:L,x2:W-R,y1:y(v),y2:y(v),style:'stroke:var(--line)'});el(s,'text',{x:L-6,y:y(v)+4,'text-anchor':'end'},nf(v,st>=1?0:st===.25?2:1))}return y};
  const vol=regen.filter((q)=>q.v!==null),gr=som(vol.map((q)=>q.v))/vol.length*365/12,gg=som(grond.map((q)=>MAAIVELD-q[1]))/grond.length;
  const ry=as([...r.filter((q)=>q.v!==null).map((q)=>q.v),gr],RT,RH,false),gy=as([...g.map((q)=>q.v),gg],PT,PH,true);
  el(s,'text',{x:0,y:12,class:'w'},`Regen (mm per maand, gemiddeld over ${mnd(vm)})`);el(s,'text',{x:0,y:PT-14,class:'w'},'Grondwater (m onder de grond)');
  for(const y of [ry(gr),gy(gg)])el(s,'line',{x1:L,x2:W-R,y1:y,y2:y,style:'stroke:var(--mut);stroke-width:1.5;stroke-dasharray:4 4'});
  const jaren=(t1-t0)/(365*DAG),per=jaren>8?5:1,J=+iso(t0).slice(0,4);
  if(jaren<3){for(let k=1;k<40;k+=6){const u=Date.UTC(J,k-1,1);if(u>t0&&x(u)>L+12&&x(u)<W-24)el(s,'text',{x:x(u),y:H-6,'text-anchor':'middle'},`${kort(+iso(u).slice(5,7))} ${iso(u).slice(0,4)}`)}}
  else for(let j=J+1;j<=+e1.slice(0,4);j++)if(j%per===0&&x(Date.UTC(j,0,1))<W-16)el(s,'text',{x:x(Date.UTC(j,0,1)),y:H-6,'text-anchor':'middle'},j);
  const pad=(a,y)=>{let d='',pen='M';for(const q of a){if(q.v===null){pen='M';continue}d+=`${pen}${x(q.t).toFixed(1)},${y(q.v).toFixed(1)}`;pen='L'}return d};
  el(s,'path',{d:pad(r,ry),style:'fill:none;stroke:var(--s1);stroke-width:2;stroke-linejoin:round'});
  el(s,'path',{d:pad(g,gy),style:'fill:none;stroke:var(--s2);stroke-width:2;stroke-linejoin:round'});
  if(g.length<50)for(const q of g)el(s,'circle',{cx:x(q.t),cy:gy(q.v),r:4,style:'fill:var(--s2);stroke:var(--card);stroke-width:2'});
  const kr=el(s,'line',{y1:RT,y2:PT+PH,style:'stroke:var(--mut);visibility:hidden'}),stip=['--s1','--s2'].map((k)=>el(s,'circle',{r:5,style:`fill:var(${k});stroke:var(--card);stroke-width:2;visibility:hidden`}));
  const [tip,vul]=maakTip(),rt=(q)=>q.mm===null?'geen volledige regenmeting':`${nf(q.mm/vm,0)} mm per maand (samen ${nf(q.mm,0)} mm)`;
  koppel(s,tip,(e)=>{const px=e.clientX-s.getBoundingClientRect().left,q=g.reduce((p,c)=>Math.abs(x(c.t)-px)<Math.abs(x(p.t)-px)?c:p),X=x(q.t);
    vul([dl(q.d),'Regen '+rt(q),`Grondwater ${nf(q.v,2)} m onder de grond`]);const w=tip.offsetWidth;tip.style.left=Math.min(W-w,Math.max(0,X+12+w>W?X-12-w:X+12))+'px';
    kr.setAttribute('x1',X);kr.setAttribute('x2',X);kr.style.visibility='visible';
    [q.mm===null?null:ry(q.mm/vm),gy(q.v)].forEach((Y,i)=>{if(Y!==null){stip[i].setAttribute('cx',X);stip[i].setAttribute('cy',Y)}stip[i].style.visibility=Y===null?'hidden':'visible'})},
    ()=>{for(const q of [kr,...stip])q.style.visibility='hidden'},20);
  vak.replaceChildren(s,tip);
  tabel(vak,['Gemeten op','Regen per maand','Grondwater'],[...g].reverse().map((q)=>[dl(q.d),q.mm===null?'–':nf(q.mm/vm,0)+' mm',nf(q.v,2)+' m']));
}
// Elk punt is een grondwatermeting: hoeveel natter dan normaal tegenover hoeveel hoger dan normaal
function wolk(vak,pt,f){
  const H=280,T=26,B=40,L=42,R=10,[s,W]=doek(vak,H,`Afwijking van de regen over ${mnd(vm)} tegenover de afwijking van het grondwater, ${pt.length} metingen`),iw=W-L-R,ih=H-T-B;
  const as=(w)=>{const lo=Math.min(0,...w),hi=Math.max(0,...w),st=stapVoor(hi-lo,5);return [Math.floor(lo/st)*st,Math.ceil(hi/st)*st,st]};
  const [x0,x1,xs]=as(pt.map((p)=>p.x)),[y0,y1,ys]=as(pt.map((p)=>p.y)),x=(v)=>L+(v-x0)/(x1-x0)*iw,y=(v)=>T+(y1-v)/(y1-y0)*ih;
  for(let v=y0;v<=y1;v+=ys){el(s,'line',{x1:L,x2:W-R,y1:y(v),y2:y(v),style:`stroke:var(${v?'--line':'--mut'})`});el(s,'text',{x:L-6,y:y(v)+4,'text-anchor':'end'},teken1(v))}
  for(let v=x0;v<=x1;v+=xs){if(!v)el(s,'line',{x1:x(0),x2:x(0),y1:T,y2:T+ih,style:'stroke:var(--mut)'});el(s,'text',{x:Math.min(W-16,x(v)),y:T+ih+16,'text-anchor':'middle'},teken1(v))}
  el(s,'text',{x:0,y:12,class:'w'},'Grondwater tegenover normaal (cm)');el(s,'text',{x:W-R,y:H-4,'text-anchor':'end',class:'w'},'Regen tegenover normaal (mm)');
  const X=pt.map((p)=>p.x),a=Math.min(...X),b=Math.max(...X),laatste=pt[pt.length-1];
  for(const p of pt)el(s,'circle',{cx:x(p.x),cy:y(p.y),r:4,style:'fill:var(--s1);opacity:.5'});
  el(s,'line',{x1:x(a),x2:x(b),y1:y(f.b+f.h*a),y2:y(f.b+f.h*b),style:'stroke:var(--fg);stroke-width:2'});
  el(s,'circle',{cx:x(laatste.x),cy:y(laatste.y),r:6,style:'fill:var(--s2);stroke:var(--card);stroke-width:2'});
  const ring=el(s,'circle',{r:8,style:'fill:none;stroke:var(--fg);stroke-width:2;visibility:hidden'}),[tip,vul]=maakTip();
  koppel(s,tip,(e)=>{const q=s.getBoundingClientRect(),px=e.clientX-q.left,py=e.clientY-q.top,af=(p)=>(x(p.x)-px)**2+(y(p.y)-py)**2,p=pt.reduce((m,c)=>af(c)<af(m)?c:m),cx=x(p.x);
    vul([dl(p.d),`Regen ${teken1(p.x)} mm`,`Grondwater ${teken1(p.y)} cm`]);const w=tip.offsetWidth;tip.style.left=Math.min(W-w,Math.max(0,cx+14+w>W?cx-14-w:cx+14))+'px';
    ring.setAttribute('cx',cx);ring.setAttribute('cy',y(p.y));ring.style.visibility='visible'},()=>{ring.style.visibility='hidden'},14);
  vak.replaceChildren(s,tip);
  tabel(vak,['Gemeten op','Regen','Grondwater'],[...pt].reverse().map((p)=>[dl(p.d),teken1(p.x)+' mm',teken1(p.y)+' cm']));
}
$('kiesvbregen').onchange=()=>{put.vm=+$('kiesvbregen').value;bewaar(vbsleutel(put),put.vm);window.tekenVerband()};
window.tekenVerband();
}
