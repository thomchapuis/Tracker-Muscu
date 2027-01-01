// Export FIT (séries, reps, charges) à importer sur strava.com/upload/select
const FIT_URL='https://cdn.jsdelivr.net/npm/@garmin/fitsdk@21.223.0/+esm';
// exercice : [catégorie FIT, variante FIT]
const FIT={
'Développé couché barre':[0,1],'Développé couché haltères':[0,6],'Développé couché Smith':[0,22],'Développé incliné barre':[0,8],'Développé incliné haltères':[0,9],'Développé incliné Smith':[0,10],'Chest Press BasicFit':[0],'Écarté haltère':[9,2],'Écartés machine - Butterfly Chest BasicFit':[9],'Écarté poulie':[9,0],'Dips':[30,2],
'Tractions prise pronation':[21,38],'Tractions prise pronation large':[21,26],'Tractions prise supination':[21,39],'Tractions prise neutre':[21,43],'Rowing barre':[23,45],'Rowing haltère':[23,2],'Tirage vertical':[21,13],'Tirage horizontal':[23,18],
'Développé militaire':[24,25],'Élévations latérales':[14,34],'Oiseau':[14,3],
'Squat':[28,6],'Ischio assis - machine':[15,0],'Ischio couché - machine':[15,0],'Soulevé de terre':[8,0],'Soulevé de terre roumain':[8,23],'Leg curl - machine':[15,0],'Leg extension - machine':[28],'Presse à cuisses':[28,0],'Step-up':[28,66],'Pistol Squat Box':[28,47],'Weigthed step-down':[28,67],'Glute-Ham Raise':[15],'Fentes':[17,32],'Mollets':[1,18],
'Curl barre':[7,3],'Curl haltères':[7,46],'Dips triceps':[30,2],'Extensions triceps':[30,39],
'Suspendu 1 bras - gauche':[3,0],'Suspendu 1 bras - droite':[3,0],'Dead Hang':[3,0],'Planche':[19,43],'Crunchs':[6,83],'Relevés de jambes':[16,1]};

function buildFit({Encoder,Profile},rows,start,seconds){
  const enc=new Encoder(), N=Profile.MesgNum, end=new Date(+start+seconds*1000);
  const sets=rows.flatMap(r=>Array(r.series).fill(r)), step=seconds/sets.length;
  const times={timestamp:end,startTime:start,totalElapsedTime:seconds,totalTimerTime:seconds,sport:'training',subSport:'strengthTraining'};
  enc.onMesg(N.FILE_ID,{type:'activity',manufacturer:'development',product:1,timeCreated:start});
  sets.forEach((r,i)=>{
    const [cat,sub]=FIT[r.exercice]??[65534], t=new Date(+start+i*step*1000);
    enc.onMesg(N.SET,{messageIndex:i,timestamp:t,startTime:t,duration:Math.min(step,45),setType:'active',repetitions:r.reps,weight:+r.poids_kg,category:[cat],...(sub!==undefined&&{categorySubtype:[sub]})});
  });
  enc.onMesg(N.LAP,{messageIndex:0,...times});
  enc.onMesg(N.SESSION,{messageIndex:0,firstLapIndex:0,numLaps:1,...times});
  enc.onMesg(N.ACTIVITY,{timestamp:end,numSessions:1,totalTimerTime:seconds});
  return enc.close();
}

if(typeof document!=='undefined') $('fit').onclick=async()=>{
  const date=$('date').value, rows=all().filter(r=>r.date===date), min=+$('dur').value;
  if(!rows.length||!(min>0))return say('Il faut au moins une série et la durée de la séance.');
  // Copié avant tout "await" : le navigateur exige que la copie suive directement le toucher
  const desc=[...new Set(rows.map(r=>r.exercice))].join(' / ');
  $('desc').value=desc;$('desc').hidden=false;
  const copie=navigator.clipboard?.writeText(desc).then(()=>true,()=>false)??Promise.resolve(false);
  try{
    const bytes=buildFit(await import(FIT_URL),rows,new Date(`${date}T${$('heure').value||'12:00'}`),Math.round(min*60));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));a.download=`muscu-${date}.fit`;a.click();
    const inconnus=[...new Set(rows.filter(r=>!FIT[r.exercice]).map(r=>r.exercice))];
    say('Fichier créé. '+(await copie?'Description copiée, à coller dans Strava':'Copiez la description ci-dessous')+(inconnus.length?`. Non reconnus par Strava : ${inconnus.join(', ')}`:''));
  }catch(e){say('Export impossible : '+e.message)}
};
