const $=id=>document.getElementById(id);
const defaultState=()=>({stock:5880,kerf:0,project:'',rows:[{profile:'40x40x3',length:1250,qty:10}]});
let state=defaultState(),result=null,toastTimer;
try{const stored=JSON.parse(localStorage.getItem('zaagplan-pro-v1'));if(stored&&Array.isArray(stored.rows)&&stored.rows.every(r=>r&&typeof r==='object'))state={...state,...stored};}catch{}
const number=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2}).format(n);
const pct=n=>new Intl.NumberFormat('nl-NL',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n)+'%';
const mm=n=>number(n)+' mm';
const angle=n=>number(n)+'°';
const cutText=c=>mm(c.length)+' (L '+angle(c.left)+' / R '+angle(c.right)+')';
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
function save(){try{localStorage.setItem('zaagplan-pro-v1',JSON.stringify(state));$('save-status').textContent='Lokaal opgeslagen';}catch{$('save-status').textContent='Opslaan niet beschikbaar';}}
function notify(message){$('toast').hidden=false;$('toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2500);}
function makeInput(value,placeholder,type,label,onInput){
 const input=el('input');input.type=type;input.value=value;input.placeholder=placeholder;input.setAttribute('aria-label',label);
 if(type==='number'){input.min='1';input.step=label.startsWith('Aantal')?'1':'any';}else input.maxLength=80;
 input.addEventListener('input',()=>{onInput(input.value);update();});return input;
}
function renderRows(){
 const wrap=$('rows');wrap.replaceChildren();
 state.rows.forEach((row,i)=>{
  const card=el('div','cut-card'),div=el('div','cut-row');
  row.left=row.left??90;row.right=row.right??90;row.linked=!!row.linked;
  div.append(makeInput(row.profile||'','Bijv. 40x40x3','text','Profiel regel '+(i+1),v=>row.profile=v),makeInput(row.length??'','1250','number','Lengte regel '+(i+1),v=>row.length=v),makeInput(row.qty??'','1','number','Aantal regel '+(i+1),v=>row.qty=v));
  const remove=el('button','remove','×');remove.title='Verwijder regel '+(i+1);remove.setAttribute('aria-label',remove.title);remove.onclick=()=>{state.rows.splice(i,1);renderRows();update();};div.append(remove);card.append(div);
  const angles=el('div','angle-row'),leftLabel=el('label','angle-field','Links (°)'),rightLabel=el('label','angle-field','Rechts (°)'),button=el('button','link-angles',row.linked?'Gelijk ✓':'Gelijk');
  button.type='button';button.setAttribute('aria-pressed',String(row.linked));button.title='Koppel de twee hoeken';
  const left=makeInput(row.left,'90','number','Linkerhoek regel '+(i+1),v=>{row.left=v;if(row.linked){row.right=v;right.value=v;}}),right=makeInput(row.right,'90','number','Rechterhoek regel '+(i+1),v=>row.right=v);
  [left,right].forEach(input=>{input.min='0.1';input.max='179.9';input.step='any';});
  right.disabled=row.linked;
  button.onclick=()=>{row.linked=!row.linked;if(row.linked){row.right=row.left;right.value=row.left;}right.disabled=row.linked;button.textContent=row.linked?'Gelijk ✓':'Gelijk';button.setAttribute('aria-pressed',String(row.linked));update();};
  leftLabel.append(left);rightLabel.append(right);angles.append(leftLabel,rightLabel,button);card.append(angles);wrap.append(card);
 });
 $('row-count').textContent=state.rows.length+' '+(state.rows.length===1?'regel':'regels');
}
function applyState(){$('stock').value=state.stock;$('kerf').value=state.kerf;$('project').value=state.project;renderRows();update();}
function renderPlan(r){
 const plans=$('plans');plans.replaceChildren();
 if(!r.profiles.length){plans.append(el('div','empty','Voeg een zaagstuk toe om het zaagplan te bekijken.'));return;}
 for(const g of r.profiles){
  const block=el('div','profile-block'),title=el('div','profile-title');title.append(el('strong','',g.profile),el('span','',g.bars+' '+(g.bars===1?'lengte':'lengtes')+' · Rest '+mm(g.waste)));block.append(title);
  for(const p of g.patterns){
   const pattern=el('div','pattern'),head=el('div','pattern-header');
   const used=p.cuts.reduce((a,b)=>a+b.length,0);
   head.append(el('b','',p.count===1?'Koker '+p.numbers[0]:p.count+'× identiek zaagpatroon'),el('span','',p.count>1?'Rest per koker '+mm(p.remaining):'Rest '+mm(p.remaining)));
   const bar=el('div','bar');bar.setAttribute('role','img');bar.setAttribute('aria-label',p.cuts.map(cutText).join(', ')+'; rest '+mm(p.remaining));
   const segment=(length,kind,label,tooltip)=>{
    if(length<=0)return;const s=el('div','seg '+kind, label);s.style.flex='0 0 '+(length/r.stock*100)+'%';s.title=tooltip;bar.append(s);
   };
   p.cuts.forEach((c,i)=>{const l=c.length;segment(l,'piece'+(i%2?' alt':''),l/r.stock>=.075?number(l):'', 'Zaagstuk '+cutText(c));segment(r.kerf,'kerf','', 'Zaagsnede '+mm(r.kerf));});
   segment(p.remaining,'rest',p.remaining/r.stock>=.095?'Rest '+number(p.remaining):'','Reststuk '+mm(p.remaining));
   const counts=new Map();p.cuts.forEach(c=>{const key=cutText(c);counts.set(key,(counts.get(key)||0)+1);});
   const words=Array.from(counts,([label,n])=>n+' × '+label).join('  ·  ');
   pattern.append(head,bar,el('div','pattern-text',words+'  |  Benut '+mm(used)+(r.kerf?'  |  Zaagverlies '+mm(p.cuts.length*r.kerf):'')+(p.count>1?'  |  Kokers '+p.numbers.join(', '):'')));block.append(pattern);
  }plans.append(block);
 }
}
function renderResult(r){
 $('error').hidden=true;$('bars').textContent=number(r.bars);$('util').textContent=pct(r.util);$('waste').textContent=number(r.waste);$('stock-summary').textContent='à '+mm(r.stock)+' per lengte';$('used-summary').textContent=mm(r.net)+' netto';$('waste-summary').textContent='Excl. '+mm(r.loss)+' zaagverlies';$('util-meter').style.width=r.util+'%';$('net').textContent=mm(r.net);$('loss').textContent=mm(r.loss);$('pieces').textContent=number(r.pieces);$('order-sub').textContent=r.profiles.length+' '+(r.profiles.length===1?'profiel':'profielen')+' · '+mm(r.stock)+' handelslengte';$('plan-sub').textContent='Zaagverdeling per koker · '+mm(r.stock);
 const table=$('order');table.replaceChildren();if(!r.profiles.length){const tr=el('tr'),td=el('td','empty','Nog geen zaagstukken');td.colSpan=4;tr.append(td);table.append(tr);}
 r.profiles.forEach(g=>{const tr=el('tr');[g.profile,number(g.pieces),number(g.bars)+' '+(g.bars===1?'lengte':'lengtes'),pct(g.util)].forEach(t=>tr.append(el('td','',t)));table.append(tr);});renderPlan(r);
 const insight=$('single-insight'),same=state.rows.length>0&&r.profiles.length===1&&state.rows.every(row=>Number(row.length)===Number(state.rows[0].length));insight.hidden=!same;if(same){const len=Number(state.rows[0].length),max=Math.floor((r.stock+1e-8)/(len+r.kerf));insight.textContent='Uit één volle koker: maximaal '+max+' × '+mm(len)+' · Rest '+mm(Math.max(0,r.stock-max*(len+r.kerf)));}
}
function update(){
 save();document.querySelectorAll('[data-stock]').forEach(b=>b.classList.toggle('active',Number(b.dataset.stock)===Number(state.stock)));document.querySelectorAll('[data-kerf]').forEach(b=>b.classList.toggle('active',state.kerf!==''&&Number(b.dataset.kerf)===Number(state.kerf)));
 try{result=calculateCuts(state.stock===''?NaN:Number(state.stock),state.kerf===''?NaN:Number(state.kerf),state.rows);renderResult(result);}
 catch(e){result=null;$('single-insight').hidden=true;$('error').hidden=false;$('error').textContent=e.message;['bars','util','waste','net','loss','pieces','stock-summary','used-summary','waste-summary'].forEach(id=>$(id).textContent='—');$('util-meter').style.width='0';$('order').replaceChildren();$('plans').replaceChildren(el('div','empty','Corrigeer de invoer om een nieuw zaagplan te berekenen.'));$('order-sub').textContent='Berekening niet beschikbaar';$('plan-sub').textContent='Berekening niet beschikbaar';}
 $('copy').disabled=$('download').disabled=$('print').disabled=!result||!result.pieces;
}
$('stock').oninput=e=>{state.stock=e.target.value;update();};$('kerf').oninput=e=>{state.kerf=e.target.value;update();};$('project').oninput=e=>{state.project=e.target.value;save();};
document.querySelectorAll('[data-stock]').forEach(b=>b.onclick=()=>{state.stock=Number(b.dataset.stock);$('stock').value=state.stock;update();});document.querySelectorAll('[data-kerf]').forEach(b=>b.onclick=()=>{state.kerf=Number(b.dataset.kerf);$('kerf').value=state.kerf;update();});
$('add').onclick=()=>{state.rows.push({profile:state.rows.at(-1)?.profile||'',length:'',qty:1});renderRows();update();$('rows').lastElementChild.querySelectorAll('input')[1].focus();};
$('reset').onclick=()=>{if(confirm('Wil je alle invoer wissen en opnieuw beginnen?')){state={stock:5880,kerf:0,project:'',rows:[]};applyState();}};
function report(){
 const r=result;let s='ZAAGPLAN'+(state.project?' — '+state.project:'')+'\nHandelslengte: '+mm(r.stock)+' | Zaagsnede: '+mm(r.kerf)+'\nBestellen: '+r.bars+' lengtes | Benutting: '+pct(r.util)+'\nNetto: '+mm(r.net)+' | Zaagverlies: '+mm(r.loss)+' | Rest: '+mm(r.waste)+'\n';
 for(const g of r.profiles){s+='\n'+g.profile+': '+g.bars+' lengtes, '+g.pieces+' stuks\n';for(const p of g.patterns)s+=p.count+'× koker: '+p.cuts.map(cutText).join(' + ')+' | Rest '+mm(p.remaining)+'\n';}return s;
}
$('copy').onclick=async()=>{if(!result)return;try{await navigator.clipboard.writeText(report());notify('Overzicht gekopieerd.');}catch{notify('Kopiëren is niet beschikbaar. Gebruik Download.');}};
function fileName(ext){return 'zaagplan'+(state.project?'-'+state.project.replace(/[^\p{L}\p{N}-]+/gu,'-'):'')+'.'+ext;}
function downloadFile(url,ext,revoke=false){const a=el('a');a.href=url;a.download=fileName(ext);document.body.append(a);a.click();a.remove();if(revoke)setTimeout(()=>URL.revokeObjectURL(url),120000);}
let exportUrl=null;
$('download').onclick=()=>{if(!result||!result.pieces)return;$('export-error').hidden=true;$('export-ready').hidden=true;$('export-dialog').showModal();};
$('close-export').onclick=()=>$('export-dialog').close();
document.querySelectorAll('[data-format]').forEach(button=>button.onclick=()=>{
 const f=button.dataset.format;try{
  let data,type;if(f==='jpg'){const encoded=zaagExport.createJpg(result,state.project).split(',')[1];if(!encoded)throw Error('Afbeelding maken lukt niet. Kies PDF.');data=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));type='image/jpeg';}
  else if(f==='xlsx'){data=zaagExport.createXlsx(result,state.project,state.rows);type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';}else if(f==='pdf'){data=createZaagPdf(result,state.project);type='application/pdf';}else{data=zaagExport.createCsv(result,state.project);type='text/csv;charset=utf-8';}
  if(exportUrl)URL.revokeObjectURL(exportUrl);exportUrl=URL.createObjectURL(new Blob([data],{type}));$('export-link').href=exportUrl;$('export-link').download=fileName(f);$('export-link').textContent='Download '+fileName(f);$('export-open').href=exportUrl;$('export-open').hidden=!(f==='jpg'||f==='pdf');$('export-ready').hidden=false;$('export-error').hidden=true;downloadFile(exportUrl,f);
 }catch(e){$('export-ready').hidden=true;$('export-error').hidden=false;$('export-error').textContent=e.message||'Download mislukt. Probeer een ander formaat.';}
});
let pdfUrl=null;
function preparePdf(){if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(new Blob([createZaagPdf(result,state.project)],{type:'application/pdf'}));$('open-pdf').href=pdfUrl;}
$('print').onclick=()=>{if(!result||!result.pieces)return;preparePdf();$('print-dialog').showModal();};
$('close-print').onclick=()=>$('print-dialog').close();
$('download-pdf').onclick=()=>{const a=el('a');a.href=pdfUrl;a.download='zaagplan'+(state.project?'-'+state.project.replace(/[^\p{L}\p{N}-]+/gu,'-'):'')+'.pdf';document.body.append(a);a.click();a.remove();};
$('native-print').onclick=()=>{$('print-dialog').close();$('print-meta').textContent=(state.project?'Project: '+state.project+' · ':'')+'Handelslengte: '+mm(result.stock)+' · Zaagsnede: '+mm(result.kerf)+' · L/R = linker- en rechterhoek';const before=document.title;document.title='Zaagplan'+(state.project?' - '+state.project:'');window.print();document.title=before;};
applyState();
