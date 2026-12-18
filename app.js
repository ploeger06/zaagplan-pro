const $=id=>document.getElementById(id);
const androidApp=new URLSearchParams(location.search).get("app")==="android"&&typeof window.AndroidZaag!=="undefined";
const defaultState=()=>({stock:5880,kerf:0,allowFlip:true,useInventory:true,inventory:[],project:'',rows:[{profile:'40x40x3',length:1250,qty:10}]});
let state=defaultState(),result=null,toastTimer;
try{const stored=JSON.parse(localStorage.getItem('zaagplan-pro-v1'));if(stored&&Array.isArray(stored.rows)&&stored.rows.every(r=>r&&typeof r==='object'))state={...state,...stored};}catch{}
if(!Array.isArray(state.inventory)||!state.inventory.every(r=>r&&typeof r==='object'))state.inventory=[];
const number=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2}).format(n);
const pct=n=>new Intl.NumberFormat('nl-NL',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n)+'%';
const mm=n=>number(n)+' mm';
const angle=n=>number(n)+'°';
const cutText=c=>mm(c.length)+' (L '+angle(c.left)+' / R '+angle(c.right)+')';
function rowDiagram(){const preview=el('div','row-diagram'),drawing=el('div','scaled-drawing'),caption=el('div','drawing-caption');preview.append(drawing,caption);return preview;}
function profileDimensions(row){
 const raw=String(row.profile||'').replace(/,/g,'.'),round=raw.match(/(?:ø|⌀|diam(?:eter)?\s*)\s*(\d+(?:\.\d+)?)(?:\s*[x×]\s*(\d+(?:\.\d+)?))?/i),m=raw.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)(?:\s*[x×]\s*(\d+(?:\.\d+)?))?/i);
 let w=round?Number(round[1]):m?Number(m[1]):null,h=round?w:m?Number(m[2]):null,t=round?Number(round[2]):m?Number(m[3]):null;
 const override=row.height!==''&&row.height!=null?Number(row.height):null;
 if(m&&!round&&override===w&&w!==h)[w,h]=[h,w];
 return {w,h,t,round:!!round,cutHeight:override??h};
}
function drawingFor(row){
 const d=profileDimensions(row),left=Number(row.left??90),right=Number(row.linked?(row.left??90):(row.right??90)),length=Number(row.length),valid=length>0&&left>0&&left<180&&right>0&&right<180;
 if(!valid)return {svg:'<div class="front-unknown">Vul een geldige lengte en hoeken in</div>',note:''};
 const hasProfile=d.w>0&&d.h>0,known=d.cutHeight>0,h=known?d.cutHeight:40,w=hasProfile?d.w:h;
 const cot=a=>Math.abs(a-90)<1e-8?0:1/Math.tan(a*Math.PI/180),lo=h*cot(left),ro=h*cot(right),lt=Math.max(0,lo),lb=Math.max(0,-lo),rt=Math.max(0,ro),rb=Math.max(0,-ro);
 if(known&&Math.max(lt+rt,lb+rb)>length+1e-7)return {svg:'<div class="front-unknown">De verstekken kruisen elkaar</div>',note:'Controleer de lengte en zaaghoogte.'};
 const natural=Math.min(64/Math.max(h,d.h||h,w),178/Math.max(Math.abs(lo)+Math.abs(ro),1));
 const scale=Math.min(natural,196/Math.min(length,Math.max(h*5,Math.abs(lo)+Math.abs(ro)+h*2)));
 const sw=Math.min(202,length*scale),sh=h*scale,fh=hasProfile?d.h*scale:0,fw=hasProfile?d.w*scale:0,sy=62-sh/2,sx=10+(202-sw)/2,fy=62-fh/2,fx=282-fw/2,shortened=length*scale>202.001;
 const L=known?lt*scale:Math.min(lt*scale,sw*.35),B=known?lb*scale:Math.min(lb*scale,sw*.35),R=known?rt*scale:Math.min(rt*scale,sw*.35),Q=known?rb*scale:Math.min(rb*scale,sw*.35);
 const path='M'+(sx+L)+' '+sy+' L'+(sx+sw-R)+' '+sy+' L'+(sx+sw-Q)+' '+(sy+sh)+' L'+(sx+B)+' '+(sy+sh)+' Z';
 const c=sx+(Math.max(L,B)+sw-Math.max(R,Q))/2,br=shortened?'<path d="M'+(c-4)+' '+(sy-2)+' l6 '+(sh*.30)+' l-8 '+(sh*.40)+' l6 '+(sh*.30+4)+'" fill="none" stroke="#f3f7f6" stroke-width="4"/><path d="M'+(c-4)+' '+(sy-2)+' l6 '+(sh*.30)+' l-8 '+(sh*.40)+' l6 '+(sh*.30+4)+'" fill="none" stroke="#41645f" stroke-width=".7"/>':'';
 const th=d.t>0&&d.t*2<Math.min(d.w,d.h)?d.t*scale:0;
 const front=hasProfile?(d.round?'<circle cx="282" cy="62" r="'+fw/2+'" fill="#648d8b" stroke="#264e52"/>'+(th?'<circle cx="282" cy="62" r="'+(fw/2-th)+'" fill="#f3f7f6" stroke="#264e52" stroke-width=".7"/>':''):'<rect x="'+fx+'" y="'+fy+'" width="'+fw+'" height="'+fh+'" fill="#648d8b" stroke="#264e52"/>'+(th?'<rect x="'+(fx+th)+'" y="'+(fy+th)+'" width="'+(fw-2*th)+'" height="'+(fh-2*th)+'" fill="#f3f7f6" stroke="#264e52" stroke-width=".7"/>':'')):'';
 const dims=hasProfile?'<g stroke="#526f70" fill="none" stroke-width=".7"><path d="M'+fx+' '+(fy+fh+5)+' v6 M'+(fx+fw)+' '+(fy+fh+5)+' v6 M'+fx+' '+(fy+fh+8)+' H'+(fx+fw)+'"/><path stroke="#007d6c" d="M'+(fx+fw+4)+' '+fy+' h7 M'+(fx+fw+4)+' '+(fy+fh)+' h7 M'+(fx+fw+8)+' '+fy+' V'+(fy+fh)+'"/></g><text x="282" y="115">'+number(d.w)+' mm</text><text x="'+(fx+fw+16)+'" y="62" transform="rotate(-90 '+(fx+fw+16)+' 62)" fill="#007d6c">'+number(d.h)+' mm</text>'+(th?'<text x="282" y="128">wand '+number(d.t)+' mm</text>':''):'<text x="282" y="61">Kokermaat</text><text x="282" y="74">onbekend</text>';
 const headings='<text x="10" y="12" text-anchor="start" font-weight="700">Zijaanzicht</text><text x="282" y="12" font-weight="700">Vooraanzicht</text><text x="10" y="24" text-anchor="start">L '+angle(left)+'</text><text x="212" y="24" text-anchor="end">R '+angle(right)+'</text>';
 const svg='<svg viewBox="0 0 338 134" xmlns="http://www.w3.org/2000/svg" aria-label="Zij- en vooraanzicht op dezelfde schaal"><g font-family="system-ui,sans-serif" font-size="10" fill="#49666b" text-anchor="middle">'+headings+'<path d="M229 17 V128" stroke="#dce5e7"/><path d="'+path+'" fill="#148b77" stroke="#126b60" stroke-width=".7"/>'+br+'<path d="M'+sx+' '+(sy+sh+5)+' v6 M'+(sx+sw)+' '+(sy+sh+5)+' v6 M'+sx+' '+(sy+sh+8)+' H'+(sx+sw)+'" fill="none" stroke="#526f70" stroke-width=".7"/><text x="111" y="115">'+mm(length)+'</text><text x="111" y="128">Zaaghoogte '+(known?mm(h):'onbekend')+'</text>'+front+dims+'</g></svg>';
 const note=!known?'Schematisch: vul de zaaghoogte in voor een tekening op schaal.':!hasProfile?'Zaaghoogte op schaal, vooraanzicht onbekend.':Math.abs(h-d.h)>1e-7?'Afwijkende zaaghoogte; controleer het zaagvlak.':shortened?'Zelfde schaal; alleen het lange middenstuk is ingekort.':'Beide aanzichten op dezelfde schaal.';
 return {svg,note};
}
function updateDiagrams(){document.querySelectorAll('.row-diagram').forEach((preview,i)=>{const row=state.rows[i];if(!row)return;const {svg,note}=drawingFor(row);preview.querySelector('.scaled-drawing').innerHTML=svg;preview.querySelector('.drawing-caption').textContent=note;const h=zaagProfileHeight(row.profile),hInput=preview.parentElement.querySelector('.height-field input');hInput.placeholder=h?number(h)+' (auto)':'Bijv. 40';});}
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
  leftLabel.append(left);rightLabel.append(right);angles.append(leftLabel,rightLabel,button);const heightLabel=el("label","height-field","Zaaghoogte (mm)");heightLabel.append(makeInput(row.height??"","","number","Zaaghoogte regel "+(i+1),v=>row.height=v));card.append(angles,heightLabel,rowDiagram());wrap.append(card);
 });
 $('row-count').textContent=state.rows.length+' '+(state.rows.length===1?'regel':'regels');
}
function renderInventory(){
 const wrap=$('inventory-rows');wrap.replaceChildren();
 state.inventory.forEach((row,i)=>{
  const div=el('div','cut-row inventory-row');
  div.append(makeInput(row.profile||'','Bijv. 40x40x3','text','Voorraad profiel regel '+(i+1),v=>row.profile=v),makeInput(row.length??'','2500','number','Voorraad lengte regel '+(i+1),v=>row.length=v),makeInput(row.qty??1,'1','number','Aantal voorraad regel '+(i+1),v=>row.qty=v));
  const remove=el('button','remove','×');remove.title='Verwijder voorraadregel '+(i+1);remove.setAttribute('aria-label',remove.title);remove.onclick=()=>{state.inventory.splice(i,1);renderInventory();update();};div.append(remove);wrap.append(div);
 });
 if(!state.inventory.length)wrap.append(el('div','inventory-empty','Nog geen voorraad toegevoegd.'));
 $('inventory-fields').classList.toggle('inventory-disabled',state.useInventory===false);
}
function applyState(){$('stock').value=state.stock;$('kerf').value=state.kerf;$('project').value=state.project;$('allow-flip').checked=state.allowFlip!==false;$('use-inventory').checked=state.useInventory!==false;renderInventory();renderRows();update();}
function renderPlan(r){
 const plans=$('plans');plans.replaceChildren();
 if(!r.profiles.length){plans.append(el('div','empty','Voeg een zaagstuk toe om het zaagplan te bekijken.'));return;}
 for(const g of r.profiles){
  const block=el('div','profile-block'),title=el('div','profile-title');title.append(el('strong','',g.profile),el('span','',g.fromStock+' voorraad · '+g.buyBars+' nieuw · Rest '+mm(g.waste)));block.append(title);
  for(const p of g.patterns){
   const capacity=p.capacity,source=p.source==='inventory'?'Voorraad':'Nieuw';
   const pattern=el('div','pattern'),head=el('div','pattern-header');
   head.append(el('b','',p.count===1?source+' '+p.numbers[0]+' · '+mm(capacity):p.count+'× '+source.toLowerCase()+' · '+mm(capacity)),el('span','',p.count>1?'Rest per koker '+mm(p.remaining):'Rest '+mm(p.remaining)));
   const bar=el('div','bar');bar.setAttribute('role','img');bar.setAttribute('aria-label',p.cuts.map(c=>cutText(c)+(c.flipped?' (omgedraaid)':'')).join(', ')+'; rest '+mm(p.remaining));
   const geom=zaagGeometry.stockShapes(p,capacity,1000,100);
   const poly=(points,cls)=>{const node=el('span',cls);node.style.clipPath='polygon('+points.map(([x,y])=>x/10+'% '+y+'%').join(',')+')';bar.append(node);return node;};
   if(p.remaining>0){const rest=el('span','stock-rest',p.remaining/capacity>.12?'Rest '+number(p.remaining):'');rest.style.left=geom.restStart/10+'%';bar.append(rest);}
   geom.shapes.forEach(s=>{const c=s.cut,node=poly(s.points,'stock-shape'+(s.index%2?' alt':''));node.title=cutText(c)+(c.flipped?' · omgedraaid':'');if(c.length/capacity>.065){const label=el('span','stock-label',number(c.length)+(c.flipped?' ↻':''));label.style.left=s.center/10+'%';bar.append(label);}});
   geom.seams.forEach(s=>{if(s.width>1e-8)poly(s.points,'stock-seam');});
   geom.shapes.forEach(s=>{const c=s.cut;if(c.kRight>0&&!p.cuts[s.index+1]?.sharedBefore){const x=(c.start+c.length)/capacity*1000,k=c.kRight/capacity*1000;poly([[x,0],[x+k,0],[x+k,100],[x,100]],'stock-seam');}});
   const counts=new Map();p.cuts.forEach(c=>{const key=cutText(c);counts.set(key,(counts.get(key)||0)+1);});
   const words=Array.from(counts,([label,n])=>n+' × '+label).join('  ·  ');
   const flipped=p.cuts.filter(c=>c.flipped).length;
   pattern.append(head,bar,el('div','pattern-text',words+'  |  Benutte lengte '+mm(p.used)+(p.loss?'  |  Zaagverlies '+mm(p.loss):'')+(p.saved>0?'  |  Bespaard '+mm(p.saved):'')+(flipped?'  |  ↻ '+flipped+' omgedraaid':'')+(p.count>1?'  |  '+source+' '+p.numbers.join(', '):'')));block.append(pattern);
  }plans.append(block);
 }
}
function renderResult(r){
 $('error').hidden=true;$('bars').textContent=number(r.buyBars);$('util').textContent=pct(r.util);$('waste').textContent=number(r.waste);$('stock-summary').textContent=r.fromStock?number(r.fromStock)+' uit voorraad · '+mm(r.stock)+' per nieuwe lengte':'à '+mm(r.stock)+' per nieuwe lengte';$('used-summary').textContent=mm(r.material)+' materiaalequivalent';$('waste-summary').textContent='Excl. '+mm(r.loss)+' zaagverlies';$('util-meter').style.width=r.util+'%';$('net').textContent=mm(r.net);$('loss').textContent=mm(r.loss);$('pieces').textContent=number(r.planned)+(r.unplacedCount?' / '+number(r.pieces):'');$('order-sub').textContent=r.profiles.length+' '+(r.profiles.length===1?'profiel':'profielen')+' · Nieuwe lengtes '+mm(r.stock);$('plan-sub').textContent='Zaagverdeling per beschikbare lengte';
 const table=$('order');table.replaceChildren();if(!r.profiles.length){const tr=el('tr'),td=el('td','empty','Nog geen zaagstukken');td.colSpan=5;tr.append(td);table.append(tr);}
 r.profiles.forEach(g=>{const tr=el('tr');[g.profile,number(g.pieces),number(g.fromStock),number(g.buyBars),pct(g.util)].forEach(t=>tr.append(el('td','',t)));table.append(tr);});renderPlan(r);
 const status=$('inventory-status');status.hidden=!r.totalInventory||!r.pieces;status.className='inventory-status '+(r.buyBars||r.unplacedCount?'short':'enough');
 if(!status.hidden){status.replaceChildren(el('strong','',r.unplacedCount?'Nog niet alle stukken passen':r.buyBars?'Voorraad alleen is niet voldoende voor dit plan':'Je voorraad is voldoende voor dit zaagplan'),el('p','',number(r.stockPieces)+' van '+number(r.pieces)+' zaagstukken uit eigen voorraad · '+number(r.buyBars)+(r.buyBars===1?' nieuwe lengte nodig':' nieuwe lengtes nodig')));}
 const missing=$('unplaced');missing.hidden=!r.unplacedCount;missing.textContent=r.unplacedCount?'Niet ingepland: '+r.profiles.flatMap(g=>g.unplaced.map(c=>g.profile+' '+c.qty+'× '+cutText(c))).join(' · ')+'. Voeg langere voorraad toe of wijzig de handelslengte.':'';
 $('inventory-result').hidden=!r.totalInventory;const inv=$('inventory-table');inv.replaceChildren();
 $('inventory-sub').textContent=number(r.fromStock)+' gebruikt · '+number(r.unusedInventory)+' volledige lengtes over';
 for(const item of r.inventory){const tr=el('tr');[item.profile,mm(item.length),item.available,item.used,item.unused].forEach(t=>tr.append(el('td','',String(t))));inv.append(tr);}
 const nest=$('nest-info');nest.hidden=!r.saved&&!r.missingHeight;nest.textContent=(r.saved>0?'Verstekbesparing: '+mm(r.saved)+' · '+r.shared+' gedeelde schuine sneden. ':'')+(r.missingHeight?'Voor '+r.missingHeight+' stukken is de zaaghoogte onbekend; vul deze in voor verstekbesparing.':'');
 const insight=$('single-insight'),same=state.rows.length>0&&r.profiles.length===1&&r.profiles[0].patterns.length>0&&state.rows.every(row=>Number(row.length)===Number(state.rows[0].length));insight.hidden=!same;if(same){const p=r.profiles[0].patterns.reduce((best,p)=>p.cuts.length>best.cuts.length?p:best);insight.textContent='Meeste stuks per lengte in dit plan: '+p.cuts.length+' × '+mm(Number(state.rows[0].length))+' · Rest '+mm(p.remaining);}
}
function update(){
 updateDiagrams();save();$('inventory-count').textContent=number(state.inventory.reduce((sum,row)=>sum+(Number.isFinite(Number(row.qty))&&Number(row.qty)>0?Number(row.qty):0),0))+' lengtes';document.querySelectorAll('[data-stock]').forEach(b=>b.classList.toggle('active',Number(b.dataset.stock)===Number(state.stock)));document.querySelectorAll('[data-kerf]').forEach(b=>b.classList.toggle('active',state.kerf!==''&&Number(b.dataset.kerf)===Number(state.kerf)));
 try{result=calculateCuts(state.stock===''?NaN:Number(state.stock),state.kerf===''?NaN:Number(state.kerf),state.rows,state.allowFlip!==false,state.useInventory===false?[]:state.inventory);renderResult(result);}
 catch(e){result=null;$('single-insight').hidden=true;$('nest-info').hidden=true;$('inventory-status').hidden=true;$('inventory-result').hidden=true;$('unplaced').hidden=true;$('error').hidden=false;$('error').textContent=e.message;['bars','util','waste','net','loss','pieces','stock-summary','used-summary','waste-summary'].forEach(id=>$(id).textContent='—');$('util-meter').style.width='0';$('order').replaceChildren();$('plans').replaceChildren(el('div','empty','Corrigeer de invoer om een nieuw zaagplan te berekenen.'));$('order-sub').textContent='Berekening niet beschikbaar';$('plan-sub').textContent='Berekening niet beschikbaar';}
 $('copy').disabled=$('download').disabled=$('print').disabled=!result||!result.pieces;
}
$('use-inventory').onchange=e=>{state.useInventory=e.target.checked;renderInventory();update();};$('add-inventory').onclick=()=>{state.inventory.push({profile:state.inventory.at(-1)?.profile||state.rows.at(-1)?.profile||'',length:'',qty:1});state.useInventory=true;$('use-inventory').checked=true;renderInventory();update();$('inventory-rows').lastElementChild.querySelectorAll('input')[1].focus();};$('allow-flip').onchange=e=>{state.allowFlip=e.target.checked;update();};$('stock').oninput=e=>{state.stock=e.target.value;update();};$('kerf').oninput=e=>{state.kerf=e.target.value;update();};$('project').oninput=e=>{state.project=e.target.value;save();};
document.querySelectorAll('[data-stock]').forEach(b=>b.onclick=()=>{state.stock=Number(b.dataset.stock);$('stock').value=state.stock;update();});document.querySelectorAll('[data-kerf]').forEach(b=>b.onclick=()=>{state.kerf=Number(b.dataset.kerf);$('kerf').value=state.kerf;update();});
$('add').onclick=()=>{state.rows.push({profile:state.rows.at(-1)?.profile||'',length:'',qty:1});renderRows();update();$('rows').lastElementChild.querySelectorAll('input')[1].focus();};
$('reset').onclick=()=>{if(confirm('Wil je een nieuwe zaaglijst beginnen? Je voorraad blijft bewaard.')){state={...state,project:'',rows:[]};applyState();}};
function report(){
 const r=result;let s='ZAAGPLAN'+(state.project?' — '+state.project:'')+'\nHandelslengte voor nieuw materiaal: '+mm(r.stock)+' | Zaagsnede: '+mm(r.kerf)+'\nBestellen: '+r.buyBars+' lengtes | Uit voorraad: '+r.fromStock+' lengtes | Benutting: '+pct(r.util)+'\nSom stuklengtes: '+mm(r.net)+' | Zaagverlies: '+mm(r.loss)+' | Rest: '+mm(r.waste)+'\n';
 if(r.unplacedCount)s+='LET OP: '+r.unplacedCount+' stukken niet ingepland.\n';
 if(r.totalInventory){s+='\nVOORRAAD\n';for(const v of r.inventory)s+=v.profile+' '+mm(v.length)+': '+v.used+' gebruikt, '+v.unused+' over van '+v.available+'\n';}
 for(const g of r.profiles){s+='\n'+g.profile+': '+g.fromStock+' voorraad, '+g.buyBars+' nieuw, '+g.pieces+' stuks\n';for(const p of g.patterns)s+=p.count+'× '+(p.source==='inventory'?'voorraad':'nieuw')+' '+mm(p.capacity)+': '+p.cuts.map(c=>cutText(c)+(c.flipped?' (omgedraaid)':'')).join(' + ')+' | Rest '+mm(p.remaining)+' | Verstekbesparing '+mm(p.saved)+' | Zaagverlies '+mm(p.loss)+'\n';for(const c of g.unplaced)s+='NIET INGEPLAND: '+c.qty+'× '+cutText(c)+'\n';}return s;
}
$('copy').onclick=async()=>{if(!result)return;try{if(androidApp)window.AndroidZaag.copyText(report());else if(typeof window.DesktopZaag!=="undefined")await window.DesktopZaag.copyText(report());else await navigator.clipboard.writeText(report());notify('Overzicht gekopieerd.');}catch{notify('Kopiëren is niet beschikbaar. Gebruik Download.');}};
function fileName(ext){return 'zaagplan'+(state.project?'-'+state.project.replace(/[^\p{L}\p{N}-]+/gu,'-'):'')+'.'+ext;}
function downloadFile(url,ext,revoke=false){
 if(androidApp){fetch(url).then(r=>r.blob()).then(blob=>{const reader=new FileReader();reader.onload=()=>window.AndroidZaag.saveFile(fileName(ext),blob.type||'application/octet-stream',String(reader.result).split(',')[1]);reader.onerror=()=>notify('Bestand maken mislukt.');reader.readAsDataURL(blob);}).catch(()=>notify('Bestand maken mislukt.'));return;}
 const a=el('a');a.href=url;a.download=fileName(ext);document.body.append(a);a.click();a.remove();if(revoke)setTimeout(()=>URL.revokeObjectURL(url),120000);}
let exportUrl=null;
$('download').onclick=()=>{if(!result||!result.pieces)return;$('export-error').hidden=true;$('export-ready').hidden=true;$('export-dialog').showModal();};
$('close-export').onclick=()=>$('export-dialog').close();
document.querySelectorAll('[data-format]').forEach(button=>button.onclick=()=>{
 const f=button.dataset.format;try{
  let data,type;if(f==='jpg'){const encoded=zaagExport.createJpg(result,state.project).split(',')[1];if(!encoded)throw Error('Afbeelding maken lukt niet. Kies PDF.');data=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));type='image/jpeg';}
  else if(f==='xlsx'){data=zaagExport.createXlsx(result,state.project,state.rows);type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';}else if(f==='pdf'){data=createZaagPdf(result,state.project);type='application/pdf';}else{data=zaagExport.createCsv(result,state.project);type='text/csv;charset=utf-8';}
  if(exportUrl)URL.revokeObjectURL(exportUrl);exportUrl=URL.createObjectURL(new Blob([data],{type}));$('export-link').href=exportUrl;$('export-link').download=fileName(f);$('export-link').textContent='Download '+fileName(f);$('export-open').href=exportUrl;$('export-open').hidden=androidApp||!(f==='jpg'||f==='pdf');if(androidApp)$('export-link').onclick=e=>{e.preventDefault();downloadFile(exportUrl,f);};$('export-ready').hidden=false;$('export-error').hidden=true;downloadFile(exportUrl,f);
 }catch(e){$('export-ready').hidden=true;$('export-error').hidden=false;$('export-error').textContent=e.message||'Download mislukt. Probeer een ander formaat.';}
});
let pdfUrl=null;
function preparePdf(){if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(new Blob([createZaagPdf(result,state.project)],{type:'application/pdf'}));$('open-pdf').href=pdfUrl;$('open-pdf').hidden=androidApp;}
$('print').onclick=()=>{if(!result||!result.pieces)return;preparePdf();$('print-dialog').showModal();};
$('close-print').onclick=()=>$('print-dialog').close();
$('download-pdf').onclick=()=>downloadFile(pdfUrl,'pdf');
$('native-print').onclick=()=>{$('print-dialog').close();$('print-meta').textContent=(state.project?'Project: '+state.project+' · ':'')+'Handelslengte: '+mm(result.stock)+' · Zaagsnede: '+mm(result.kerf)+' · L/R = linker- en rechterhoek';const before=document.title;document.title='Zaagplan'+(state.project?' - '+state.project:'');if(androidApp)window.AndroidZaag.printPage();else window.print();document.title=before;};
applyState();
