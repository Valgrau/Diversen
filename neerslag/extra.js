'use strict';
// Weersvoorspelling, marktprijzen en het open- en dichtklappen van de onderdelen. Gelijk in de Android- en de iPad-versie.
const brusselsDag=(ms)=>new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Europe/Brussels'}); // jjjj-mm-dd
const eur=(v)=>v.toLocaleString('nl-BE',{minimumFractionDigits:3,maximumFractionDigits:3});
const vet=(t)=>{const e=document.createElement('b');e.textContent=t;return e};
const bewaar=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){/* opslag vol: volgende keer opnieuw ophalen */}};
const lees=(k)=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
async function haalJson(u){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
  try{const r=await fetch(u,{signal:c.signal,cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}
  finally{clearTimeout(t)}
}

// Weersvoorspelling voor Binderveld (Open-Meteo)
const WEER='https://api.open-meteo.com/v1/forecast?latitude=50.864&longitude=5.169&timezone=Europe%2FBrussels&timeformat=unixtime&forecast_days=7'
  +'&daily=precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant'
  +'&hourly=precipitation,temperature_2m,wind_speed_10m';
let weer=lees('neerslag-weer'),wk='dag',wfout=false;
const streek=(g)=>g==null?'':['N','NO','O','ZO','Z','ZW','W','NW'][Math.round(g/45)%8];
const heel=(v)=>v==null?'–':nf(v,0);
async function haalWeer(){
  try{
    const j=await haalJson(WEER),d=j.daily,h=j.hourly;
    if(!d||!h||!Array.isArray(d.time)||!d.time.length||!Array.isArray(h.time))throw new Error('onverwacht antwoord');
    weer={op:Date.now(),
      d:d.time.map((t,i)=>({t:t*1000,mm:d.precipitation_sum[i],kans:d.precipitation_probability_max[i],hi:d.temperature_2m_max[i],lo:d.temperature_2m_min[i],wind:d.wind_speed_10m_max[i],stoot:d.wind_gusts_10m_max[i],ri:d.wind_direction_10m_dominant[i]})),
      u:h.time.map((t,i)=>({t:t*1000,mm:h.precipitation[i],c:h.temperature_2m[i],w:h.wind_speed_10m[i]}))};
    wfout=false;bewaar('neerslag-weer',weer);
  }catch(e){console.log('voorspelling mislukt: '+e.message);wfout=true}
  tekenWeer();
}
function tekenWeer(){
  const nu=Date.now(),van=brusselsDag(nu),d=weer?weer.d.filter((x)=>brusselsDag(x.t)>=van&&x.mm!=null):[];
  $('weerinhoud').hidden=!d.length;
  $('wtijd').textContent=(wfout?'Nieuwe voorspelling ophalen is niet gelukt. ':'')+(d.length?`Voorspelling opgehaald op ${dl(brusselsDag(weer.op),false)} om ${klok(weer.op)}.`:wfout?'Tik op Vernieuwen als je verbinding hebt.':'De voorspelling wordt opgehaald.');
  if(!d.length){$('kortweer').textContent='';return}
  const naam=(x,i)=>{const k=brusselsDag(x.t);return k===van?'Vandaag':new Date(x.t).toLocaleDateString('nl-BE',{weekday:i?'long':'short',timeZone:'Europe/Brussels'})};
  const mm=som(d.map((x)=>x.mm)),nat=d.reduce((a,x)=>x.mm>a.mm?x:a);
  const m=d.find((x)=>brusselsDag(x.t)>van)||d[0];
  $('kortweer').textContent=`${m===d[0]?'vandaag':'morgen'} ${nf(m.mm)} mm, ${heel(m.hi)} °C`;
  $('wzin').replaceChildren(...(mm<.05?['Er wordt geen regen verwacht tot en met ',dl(brusselsDag(d[d.length-1].t),false),'.']
    :['Tot en met ',dl(brusselsDag(d[d.length-1].t),false),' wordt er samen ',vet(nf(mm)+' mm'),` regen verwacht, het meest op ${dl(brusselsDag(nat.t),false)} (${nf(nat.mm)} mm).`]));
  const tb=document.createElement('table');
  const kop=tb.createTHead().insertRow();
  for(const t of ['Dag','Regen','Temp.','Wind']){const c=document.createElement('th');c.scope='col';c.textContent=t;kop.append(c)}
  const lijf=tb.createTBody();
  const cel=(r,a,b)=>{const c=r.insertCell(),s=document.createElement('div');c.append(a);s.className='mut';s.textContent=b;c.append(s)};
  for(const x of d){const r=lijf.insertRow();
    cel(r,naam(x,1).replace(/^./,(l)=>l.toUpperCase()),dl(brusselsDag(x.t),false).replace(/ (...).*/,' $1'));
    cel(r,nf(x.mm)+' mm',x.kans==null?'':`kans ${heel(x.kans)} %`);
    cel(r,heel(x.hi)+' °C',`min. ${heel(x.lo)} °C`);
    cel(r,`${streek(x.ri)} ${heel(x.wind)} km/u`,`stoten ${heel(x.stoot)}`)}
  $('weertabel').replaceChildren(tb);
  const uur=wk!=='dag',a=uur?weer.u.filter((x)=>x.t>nu-36e5&&x.t<nu+47*36e5&&x.mm!=null):d;
  if(!a.length){$('weer').replaceChildren();return}
  balken($('weer'),uur?a.map((x)=>({v:x.mm,lab:klok(x.t),tip:[nf(x.mm)+' mm',`${dl(brusselsDag(x.t),false)}, ${klok(x.t)} tot ${klok(x.t+36e5)}`,`${heel(x.c)} °C, wind ${heel(x.w)} km/u`]}))
    :a.map((x)=>({v:x.mm,lab:naam(x,0).replace('Vandaag','nu'),tip:[nf(x.mm)+' mm',dl(brusselsDag(x.t),false)]})),uur?'Verwachte regen per uur, komende 48 uur':'Verwachte regen per dag',!uur,1);
}

// Marktprijzen: maximumprijzen voor diesel en stookolie (Statbel), aardgas voor gezinnen (Eurostat)
const STATBEL='https://bestat.statbel.fgov.be/bestat/api/views/';
const P_DAG=STATBEL+'ef2a5bfb-a361-47a6-b113-e3df26563404/result/JSON',P_MND=STATBEL+'484b00b2-4cf2-40b0-89ee-696a30aa4fa5/result/JSON';
const SOORT={diesel:'Diesel B7 (€/L)',olie:'Gasolie verwarming (H0/H7) (vanaf 2000 l) (€/L)',olieklein:'Gasolie verwarming (H0/H7) (minder dan 2000 l) (€/L)'};
const DMND=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
// prijzen: {op, dag:{soort:[[jjjj-mm-dd,€]]}, mnd:{soort:[[jjjj-mm,€]]}}
let prijzen=lees('neerslag-prijzen')||{op:0,dag:{},mnd:PRIJS.mnd},pfout=false,pk={diesel:'24',olie:'24'};
const voeg=(oud,nieuw)=>[...new Map([...(oud||[]),...nieuw])].sort((a,b)=>a[0]<b[0]?-1:1);
async function haalPrijzen(nu){
  // de maximumprijzen wijzigen hoogstens één keer per dag: niet bij elk openen opnieuw ophalen
  if(!nu&&!pfout&&Date.now()-prijzen.op<36e5)return tekenPrijzen();
  try{
    const [a,b]=await Promise.all([haalJson(P_DAG),haalJson(P_MND)]),n={op:Date.now(),dag:{},mnd:{}};
    for(const k in SOORT){
      const dag=a.facts.filter((x)=>x.Product===SOORT[k]&&Number.isFinite(x['Prijs incl. BTW'])).map((x)=>{
        const m=/^(\d\d)([a-z]{3})(\d\d)$/.exec(x.Dag.toLowerCase()),i=m?DMND.indexOf(m[2]):-1;
        if(i<0)throw new Error('onbekende datum '+x.Dag);
        return [`20${m[3]}-${String(i+1).padStart(2,'0')}-${m[1]}`,x['Prijs incl. BTW']]});
      const mnd=b.facts.filter((x)=>x.Product===SOORT[k]&&Number.isFinite(x['Gemiddelde prijs incl. BTW'])).map((x)=>[`${x.Jaar}-${x.Maand.trim().padStart(2,'0')}`,x['Gemiddelde prijs incl. BTW']]);
      if(!dag.length||!mnd.length)throw new Error('geen prijzen voor '+k);
      n.dag[k]=voeg([],dag);n.mnd[k]=voeg(voeg(PRIJS.mnd[k],prijzen.mnd[k]||[]),mnd);
    }
    prijzen=n;pfout=false;bewaar('neerslag-prijzen',n);
  }catch(e){console.log('prijzen mislukt: '+e.message);pfout=true}
  tekenPrijzen();
}
function tekenPrijzen(){
  const van=brusselsDag(Date.now()),kortp=[];
  for(const k of ['diesel','olie']){
    const dag=prijzen.dag[k]||[],nu=dag.filter((x)=>x[0]<=van).pop(),mnd=prijzen.mnd[k]||[];
    if(nu){
      $(k+'nu').textContent=eur(nu[1]);
      // de bron vult dagen zonder wijziging zelf in, dus zoek de eerste dag van de huidige prijs
      const g=dag.filter((x)=>x[0]<=van);let i=g.length-1;while(i>0&&Math.abs(g[i-1][1]-nu[1])<1e-6)i--;
      const na=dag.find((x)=>x[0]>van&&Math.abs(x[1]-nu[1])>1e-6);
      $(k+'dag').textContent=(i?`geldt sinds ${dl(g[i][0])}`:`prijs op ${dl(nu[0])}`)+(pfout?'. Nieuwe prijzen ophalen is niet gelukt.':'');
      const z=[],oud=g.filter((x)=>x[0]<=iso(Date.parse(nu[0])-21*DAG)).pop(),vj=mnd.find((x)=>x[0]===`${+van.slice(0,4)-1}${van.slice(4,7)}`);
      const verschil=(v)=>{const c=Math.round(v*100);return c?`${Math.abs(c)} cent ${c>0?'duurder':'goedkoper'}`:'even duur'},als=(v)=>Math.round(v*100)?'dan':'als';
      if(oud)z.push('Per liter is dat ',vet(verschil(nu[1]-oud[1])),` ${als(nu[1]-oud[1])} op ${dl(oud[0],false)}`);
      if(vj)z.push(z.length?' en ':'Per liter is dat ',vet(verschil(nu[1]-vj[1])),` ${als(nu[1]-vj[1])} gemiddeld in ${ml(vj[0])}`);
      if(z.length)z.push('.');
      if(na)z.push(` Vanaf ${dl(na[0],false)} wordt het ${eur(na[1])} euro.`);
      if(k==='olie'){const o=(prijzen.dag.olieklein||[]).filter((x)=>x[0]<=van).pop();if(o)z.push(` Bij minder dan 2000 liter is het ${eur(o[1])} euro per liter.`)}
      $(k+'zin').replaceChildren(...z);
      kortp.push(`${k==='olie'?'stookolie':k} ${nf(nu[1],2)} €`);
    }else $(k+'dag').textContent=pfout?'Ophalen mislukt. Tik op Vernieuwen als je verbinding hebt.':'De prijzen worden opgehaald.';
    const s=$('kies'+k);s.value=pk[k];
    const a=pk[k]==='30'?dag.filter((x)=>x[0]<=van).map(([d,v])=>({t:Date.parse(d),v,tip:[eur(v)+' euro per liter',dl(d)]}))
      :mnd.filter((x)=>x[0]<=van.slice(0,7)).slice(pk[k]==='24'?-24:0).map(([m,v])=>({t:Date.parse(m+'-01'),v,tip:[eur(v)+' euro per liter','gemiddeld in '+ml(m)]}));
    if(a.length>1)lijn($(k),a,`Maximumprijs in euro per liter, ${a[0].tip[1]} tot ${a[a.length-1].tip[1]}`,{dagen:pk[k]==='30'});
    else{const p=document.createElement('p');p.className='mut';p.textContent='De grafiek verschijnt zodra er verbinding is.';$(k).replaceChildren(p)}
  }
  $('kortprijs').textContent=kortp.join(', ');
}
// Aardgas: prijs per halfjaar in cent per kWh, en een maandindex (2025 = 100) die recenter is
const EUROSTAT='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/';
const G_HALF=EUROSTAT+'nrg_pc_202?geo=BE&nrg_cons=GJ20-199&tax=I_TAX&currency=EUR&unit=KWH&sinceTimePeriod=2015-S1',G_MND=EUROSTAT+'prc_hicp_minr?geo=BE&coicop18=CP04521&unit=I25&sinceTimePeriod=2020-01';
let gas=lees('neerslag-gas')||{op:0,...PRIJS.gas},gasfout=false,gk='m24';
// JSON-stat: alle andere dimensies hebben één waarde, dus de index is die van de tijd
const statreeks=(j)=>{
  if(j.size.slice(0,-1).some((n)=>n!==1)||j.id[j.id.length-1]!=='time')throw new Error('onverwacht antwoord');
  const a=Object.entries(j.dimension.time.category.index).sort((p,q)=>p[1]-q[1]).map(([t,i])=>[t,j.value[i]]).filter((x)=>Number.isFinite(x[1]));
  if(!a.length)throw new Error('geen cijfers');
  return a};
async function haalGas(nu){
  if(!nu&&!gasfout&&Date.now()-gas.op<36e5)return tekenGas();
  try{
    const [h,m]=await Promise.all([haalJson(G_HALF),haalJson(G_MND)]);
    gas={op:Date.now(),half:statreeks(h),mnd:statreeks(m)};gasfout=false;bewaar('neerslag-gas',gas);
  }catch(e){console.log('gas mislukt: '+e.message);gasfout=true}
  tekenGas();
}
function tekenGas(){
  const halfnaam=(t)=>`${t.endsWith('1')?'eerste':'tweede'} helft van ${t.slice(0,4)}`,[ht,hv]=gas.half[gas.half.length-1],[mt,mv]=gas.mnd[gas.mnd.length-1];
  const jr=ht.slice(0,4),in1=ht.endsWith('1'),zelfde=gas.mnd.filter(([t])=>t.startsWith(jr)&&(t.slice(5)<'07')===in1).map((x)=>x[1]);
  const vj=gas.mnd.find(([t])=>t===`${+mt.slice(0,4)-1}${mt.slice(4)}`);
  const pct=(v)=>{const p=Math.round(v*100);return p?`${Math.abs(p)} % ${p>0?'hoger':'lager'}`:'even hoog'},als=(v)=>Math.round(v*100)?'dan':'als';
  $('gasnu').textContent=nf(hv*100,2);
  $('gasdag').textContent=`gemiddeld in de ${halfnaam(ht)}, alles inbegrepen`+(gasfout?'. Nieuwe cijfers ophalen is niet gelukt.':'');
  const z=[];
  if(vj){const v=mv/vj[1]-1;z.push(`In ${ml(mt)} lag de gasprijs `,vet(pct(v)),` ${als(v)} een jaar eerder`)}
  if(vj&&zelfde.length===6&&mt>`${jr}-${in1?'06':'12'}`){const v=mv/(som(zelfde)/6)-1;z.push(' en ',vet(pct(v)),` ${als(v)} gemiddeld in de ${halfnaam(ht)}`)}
  if(z.length)z.push('.');
  $('gaszin').replaceChildren(...z);
  $('kiesgas').value=gk;
  const half=gk==='half',a=half?gas.half.map(([t,v])=>({t:Date.parse(t.slice(0,4)+(t.endsWith('1')?'-01-01':'-07-01')),v:v*100,tip:[nf(v*100,2)+' cent per kWh',halfnaam(t)]}))
    :gas.mnd.slice(gk==='m24'?-24:0).map(([t,v])=>({t:Date.parse(t+'-01'),v,tip:['index '+nf(v),ml(t)]}));
  $('gaskey').textContent=half?'Cent per kWh, alle belastingen en nettarieven inbegrepen':'Index van de gasprijs voor gezinnen: 100 is het gemiddelde van 2025';
  lijn($('gas'),a,`${half?'Gasprijs in cent per kWh':'Maandindex van de gasprijs'}, ${a[0].tip[1]} tot ${a[a.length-1].tip[1]}`);
}
$('kiesgas').onchange=()=>{gk=$('kiesgas').value;tekenGas()};
for(const k of ['diesel','olie'])$('kies'+k).onchange=()=>{pk[k]=$('kies'+k).value;tekenPrijzen()};
$('kiesweer').onchange=()=>{wk=$('kiesweer').value;tekenWeer()};

// Onderdelen open- en dichtklappen. De keuze blijft bewaard. Een grafiek kent haar breedte pas als het onderdeel open is.
const TEKEN={regen:()=>teken(),grondwater:()=>tekenGrond(),melsterbeek:()=>tekenBeek(),vertraging:()=>tekenVertraging(),weer:()=>tekenWeer(),prijzen:()=>{tekenPrijzen();tekenGas()}};
const deelstand=lees('neerslag-open')||{};
for(const d of document.querySelectorAll('details.deel')){
  if(d.dataset.deel in deelstand)d.open=deelstand[d.dataset.deel];
  let was=d.open;
  d.addEventListener('toggle',()=>{if(d.open===was)return;was=d.open;deelstand[d.dataset.deel]=d.open;bewaar('neerslag-open',deelstand);if(d.open)TEKEN[d.dataset.deel]()});
}
window.haalExtra=(nu)=>Promise.all([haalVertraging(),haalWeer(),haalPrijzen(nu),haalGas(nu)]);
window.tekenExtra=()=>{tekenVertraging();tekenWeer();tekenPrijzen();tekenGas()};
for(const k in TEKEN)TEKEN[k]();
window.haalExtra(false);
