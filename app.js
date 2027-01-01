const SUPABASE_URL='https://sncisbnobenqcwqhqtrp.supabase.co', SUPABASE_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuY2lzYm5vYmVucWN3cWhxdHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyODkzNjEsImV4cCI6MjA4OTg2NTM2MX0.ykeRlccABUxXjkW7jd4jUy2F8Af3O9uU5Sxfg0B-oaU'; // clé publique "anon" : protégée par les règles RLS (setup.sql)
const EX={
'Pectoraux':['Développé couché barre','Développé couché haltères','Développé couché Smith','Développé incliné barre','Développé incliné haltères','Développé incliné Smith','Chest Press BasicFit','Écarté haltère','Écartés machine - Butterfly Chest BasicFit','Écarté poulie','Dips'],
'Dos':['Tractions prise pronation','Tractions prise pronation large','Tractions prise supination','Tractions prise neutre','Rowing barre','Rowing haltère','Tirage vertical','Tirage horizontal'],
'Épaules':['Développé militaire','Élévations latérales','Oiseau'],
'Jambes':['Squat','Ischio assis - machine','Ischio couché - machine','Soulevé de terre','Soulevé de terre roumain','Leg curl - machine','Leg extension - machine','Presse à cuisses','Step-up','Pistol Squat Box','Weigthed step-down','Glute-Ham Raise','Fentes','Mollets'],
'Bras':['Curl barre','Curl haltères','Dips triceps','Extensions triceps'],
'Grip':['Suspendu 1 bras - gauche','Suspendu 1 bras - droite','Dead Hang'],
'Abdos / Gainage':['Planche','Crunchs','Relevés de jambes']};
const BW=/^(Dips$|Tractions|Suspendu|Dead Hang)/, ALLT='Tractions (toutes prises)';
const $=id=>document.getElementById(id), db=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const read=(k,d)=>JSON.parse(localStorage.getItem(k))??d, write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let cache=read('cache',[]), queue=read('queue',[]), shown=50, charts={}, busy=false, since=0;
let durees=read('durees',{}), dwait=read('dwait',{});
const all=()=>[...cache,...queue].sort((a,b)=>a.date.localeCompare(b.date)||(a.id??1e15+a.tmp)-(b.id??1e15+b.tmp));
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const say=t=>$('msg').textContent=t;
const opts=(el,list,keep=el.value)=>{el.innerHTML=list.map(v=>`<option>${esc(v)}</option>`).join('');if(list.includes(keep))el.value=keep};

// Envoi des séries en attente, puis relecture de la base
async function sync(){
  if(busy||!navigator.onLine)return status();
  busy=true;
  try{
    const {data:{session}}=await db.auth.getSession(); if(!session)return;
    while(queue.length){
      const {tmp,...row}=queue[0];
      const {error}=await db.from('workouts').insert(row); if(error)throw error;
      queue=queue.filter(q=>q.tmp!==tmp);write('queue',queue);
    }
    let rows=[];
    for(let i=0;;i+=1000){
      const {data,error}=await db.from('workouts').select('*').order('id').range(i,i+999);
      if(error)throw error; rows.push(...data); if(data.length<1000)break;
    }
    cache=rows;write('cache',cache);
    for(const [date,duree_min] of Object.entries(dwait)){
      const {error}=await db.from('seances').upsert({date,duree_min}); if(error)throw error;
      delete dwait[date];write('dwait',dwait);
    }
    const d=await db.from('seances').select('*').order('date',{ascending:false}); if(d.error)throw d.error;
    durees=Object.fromEntries(d.data.map(x=>[x.date,x.duree_min]));write('durees',durees);
    render();status();
  }catch(e){say('Synchronisation impossible : '+e.message)}finally{busy=false}
}
const status=()=>say(queue.length?`${queue.length} série(s) gardée(s) sur l'appareil, à envoyer`:navigator.onLine?'':'Hors ligne');

const groups=()=>{const g=structuredClone(EX);[...read('custom',[]),...all()].forEach(r=>{g[r.groupe]??=[];if(!g[r.groupe].includes(r.exercice))g[r.groupe].push(r.exercice)});return g};
const STEPS=[['s','séries',1],['r','reps',1],['p','kg',1.25]];
$('steps').innerHTML=STEPS.map(([id,u,n])=>`<div class="step"><button data-i="${id}" data-d="${-n}">−</button><label><input id="${id}" type="number" inputmode="decimal" step="any" min="0"><span>${u}</span></label><button data-i="${id}" data-d="${n}">+</button></div>`).join('');
$('steps').onclick=e=>{const b=e.target.dataset;if(b.i)$(b.i).value=Math.max(0,+$(b.i).value+ +b.d)};

function prefill(){
  const l=all().filter(r=>r.exercice===$('ex').value).pop();
  $('s').value=l?.series??3;$('r').value=l?.reps??10;$('p').value=l?.poids_kg??0;
  $('last').textContent=l?`Dernière fois (${l.date.split('-').reverse().join('/')}) : ${l.series}×${l.reps} à ${+l.poids_kg} kg`:'Premier essai sur cet exercice';
}
const item=r=>`<div class="item"><div><b>${esc(r.exercice)}</b><small>${r.date.split('-').reverse().join('/')} : ${r.series}×${r.reps} à ${+r.poids_kg} kg ${esc(r.notes)}${r.id?'':' (en attente)'}</small></div>${r.id?`<button data-edit="${r.id}" aria-label="Modifier">✎</button>`:''}<button data-del="${r.id??'t'+r.tmp}" aria-label="Supprimer">✕</button></div>`;

function lists(){
  const g=groups();opts($('grp'),Object.keys(g));opts($('ex'),g[$('grp').value]);
  const used=[...new Set(all().map(r=>r.exercice))].sort();
  opts($('hf'),['Tous les exercices',...used]);
  opts($('pex'),used.some(e=>e.startsWith('Tractions'))?[...used,ALLT]:used);
}
function today(){$('desc').value=[...new Set(all().filter(r=>r.date===$('date').value).map(r=>r.exercice))].join(' / ');if(document.activeElement!==$('dur'))$('dur').value={...durees,...dwait}[$('date').value]??'';$('today').innerHTML=all().filter(r=>r.date===$('date').value).reverse().map(item).join('')||'Aucune série pour cette date.'}
function history(){
  const l=all().filter(r=>$('hf').selectedIndex<1||r.exercice===$('hf').value).reverse();
  $('hlist').innerHTML=l.slice(0,shown).map(item).join('');$('more').hidden=l.length<=shown;
}
function chart(id,type,data,label,horizontal){
  charts[id]?.destroy();
  charts[id]=new Chart($(id),{type,data:{labels:data.map(d=>d[0]),datasets:[{label,data:data.map(d=>d[1]),backgroundColor:'#3d7fe0',borderColor:'#3d7fe0'}]},options:{maintainAspectRatio:false,animation:false,indexAxis:horizontal?'y':'x',plugins:{legend:{display:false}}}});
}
function sumBy(rows,key,val){const m={};rows.forEach(r=>m[key(r)]=(m[key(r)]||0)+val(r));return Object.entries(m)}
const vol=r=>r.series*r.reps*r.poids_kg;
const monday=s=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return iso(d)};
function stats(){
  if($('stats').hidden)return;
  const from=iso(new Date(Date.now()-$('per').value*864e5)), rows=all().filter(r=>r.date>=from);
  const n=new Set(rows.map(r=>r.date)).size;
  $('sum').textContent=`${n} séances, ${rows.reduce((a,r)=>a+r.series,0)} séries, ${Math.round(rows.reduce((a,r)=>a+vol(r),0)).toLocaleString('fr')} kg soulevés`;
  const ds=Object.entries({...durees,...dwait}).filter(([d])=>d>=from).map(x=>x[1]);
  if(ds.length)$('sum').textContent+=`, ${Math.round(ds.reduce((a,b)=>a+b,0)/ds.length)} min en moyenne`;
  const ex=$('pex').value, bw=ex===ALLT||BW.test(ex), best={};
  rows.filter(r=>ex===ALLT?r.exercice.startsWith('Tractions'):r.exercice===ex).forEach(r=>{
    const v=bw?r.reps:Math.round(r.poids_kg*(1+r.reps/30)*10)/10; best[r.date]=Math.max(best[r.date]||0,v)});
  chart('c1','line',Object.entries(best),bw?'Reps max':'1RM estimé (kg)');
  chart('c2','bar',sumBy(rows,r=>monday(r.date),vol),'kg');
  chart('c3','bar',sumBy(rows,r=>r.groupe,r=>r.series),'Séries',true);
  const days=[...new Set(rows.map(r=>r.exercice+'|'+r.date))].map(k=>k.split('|')[0]);
  chart('c4','bar',sumBy(days,e=>e,()=>1).sort((a,b)=>b[1]-a[1]).slice(0,8),'Séances',true);
}
function render(){const typing=document.activeElement?.closest('#steps');lists();if(!typing)prefill();today();history();stats()}

$('save').onclick=()=>{
  const row={date:$('date').value,exercice:$('ex').value,groupe:$('grp').value,series:Math.round($('s').value),reps:Math.round($('r').value),poids_kg:+$('p').value,notes:$('note').value};
  if(!row.date||row.series<1||row.reps<1)return say('Indiquez une date, au moins 1 série et 1 rep.');
  queue.push({...row,tmp:Date.now()});write('queue',queue);$('note').value='';
  navigator.vibrate?.(40);since=Date.now();render();status();sync();
};
$('dsave').onclick=()=>{
  const date=$('date').value, m=Math.round($('dur').value);
  if(!date||!(m>0))return say('Indiquez une date et une durée en minutes.');
  dwait[date]=m;write('dwait',dwait);say('Durée enregistrée');sync();
};
setInterval(()=>{if(since){const s=(Date.now()-since)/1000|0;$('rest').textContent=`Repos : ${s/60|0}:${String(s%60).padStart(2,'0')}`}},1000);
document.addEventListener('click',async e=>{
  const {del,edit,t}=e.target.dataset;
  if(t){document.querySelectorAll('section:not(#login)').forEach(s=>s.hidden=s.id!==t);document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b===e.target));stats()}
  if(del&&confirm('Supprimer cette série ?')){
    if(del[0]==='t'){queue=queue.filter(q=>'t'+q.tmp!==del);write('queue',queue);render();status()}
    else{const {error}=await db.from('workouts').delete().eq('id',+del);error?say('Suppression impossible (connexion ?)'):sync()}
  }
  if(edit){
    const r=cache.find(r=>r.id==edit), v=prompt('Séries, reps, kg (séparés par des espaces)',`${r.series} ${r.reps} ${+r.poids_kg}`);
    if(!v)return; const [series,reps,poids_kg]=v.trim().replace(/,/g,'.').split(/\s+/).map(Number);
    if(!(series>0&&reps>0&&poids_kg>=0))return say('Saisie invalide, exemple : 3 10 42.5');
    const {error}=await db.from('workouts').update({series,reps,poids_kg}).eq('id',+edit);error?say('Modification impossible (connexion ?)'):sync();
  }
});
$('grp').onchange=()=>{opts($('ex'),groups()[$('grp').value]);prefill()};
$('ex').onchange=prefill;$('date').onchange=today;$('hf').onchange=()=>{shown=50;history()};$('more').onclick=()=>{shown+=50;history()};
$('per').onchange=$('pex').onchange=stats;
$('copy').onclick=()=>navigator.clipboard.writeText($('desc').value).then(()=>say('Description copiée'),()=>say('Copie refusée : sélectionnez le texte à la main'));
$('add').onclick=()=>{const n=prompt(`Nouvel exercice dans « ${$('grp').value} »`)?.trim();if(!n)return;write('custom',[...read('custom',[]),{groupe:$('grp').value,exercice:n}]);lists();$('ex').value=n;prefill()};
$('csv').onclick=()=>{const k=['date','exercice','groupe','series','reps','poids_kg','notes'];const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[k,...all().map(r=>k.map(c=>r[c]))].map(l=>l.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\n')],{type:'text/csv'}));a.download='muscu.csv';a.click()};
function show(ok){$('login').hidden=ok;$('app').hidden=!ok;document.querySelector('nav').hidden=!ok}
$('go').onclick=async()=>{const {error}=await db.auth.signInWithPassword({email:$('mail').value,password:$('pwd').value});if(error)return say('Connexion refusée : '+error.message);say('');show(true);sync()};
$('out').onclick=async()=>{if(queue.length||Object.keys(dwait).length)return say('Des séries ne sont pas encore envoyées.');await db.auth.signOut();localStorage.removeItem('cache');localStorage.removeItem('durees');location.reload()};
window.ononline=sync;window.onoffline=status;
document.onvisibilitychange=()=>{if(!document.hidden)sync()};
$('date').value=iso(new Date());render();
db.auth.getSession().then(({data})=>{show(!!data.session||(!navigator.onLine&&cache.length>0));status();sync()});
navigator.serviceWorker?.register('sw.js');
