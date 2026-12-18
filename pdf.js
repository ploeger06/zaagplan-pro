(function(root){
const geo=typeof module!=='undefined'?require('./geometry.js'):root.zaagGeometry;
function createZaagPdf(r,project){
 const fmt=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2}).format(n);
 const esc=s=>Array.from(String(s).normalize('NFC')).map(c=>{const code=c.charCodeAt(0);if(c==='('||c===')'||c==='\\')return '\\'+c;if(code>=32&&code<=126)return c;if(code>=160&&code<=255)return '\\'+code.toString(8).padStart(3,'0');return '?';}).join('');
 const pages=[];let stream='',y=0;
 const text=(x,pos,s,size=10,bold=false,color='0.14 0.21 0.25')=>{stream+=color+' rg BT /'+(bold?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+x+' '+pos+' Tm ('+esc(s)+') Tj ET\n';};
 const rect=(x,pos,w,h,c)=>{if(w>0)stream+=c+' rg '+x.toFixed(3)+' '+pos.toFixed(3)+' '+w.toFixed(3)+' '+h.toFixed(3)+' re f\n';};
 const polygon=(x,pos,h,c,pts)=>{const points=pts.map(([dx,dy])=>[(x+dx).toFixed(3),(pos+h-dy).toFixed(3)]);stream+=c+' rg '+points[0].join(' ')+' m '+points.slice(1).map(p=>p.join(' ')+' l').join(' ')+' h f\n';};
 function finish(){text(42,27,'Zaagplan Pro  |  Alle lengtes in mm  |  Pagina '+(pages.length+1),9,false,'0.30 0.39 0.43');pages.push(stream);stream='';}
 function newPage(){if(stream)finish();rect(0,787,595,55,'0.06 0.18 0.22');text(42,808,'ZAAGPLAN PRO',20,true,'1 1 1');y=762;}
 function ensure(n){if(y-n<48)newPage();}
 function line(s,size=10,bold=false){ensure(size+6);text(42,y,s,size,bold);y-=size+6;}
 function wrap(s,max=92){const chunks=[];for(const word of String(s).split(/\s+/)){const last=chunks.length-1;if(last>=0&&chunks[last].length+word.length+1<=max)chunks[last]+=' '+word;else for(let i=0;i<word.length;i+=max)chunks.push(word.slice(i,i+max));}return chunks;}
 const wrapped=(s,size=10,bold=false)=>wrap(s,size>=13?66:92).forEach(t=>line(t,size,bold));
 newPage();
 if(project)wrapped('Project: '+project,14,true);
 line('Handelslengte nieuw: '+fmt(r.stock)+' mm   |   Zaagsnede: '+fmt(r.kerf)+' mm',11);
 line('Bestellen: '+r.buyBars+' lengtes   |   Uit voorraad: '+r.fromStock+'   |   Benutting: '+fmt(r.util)+'%   |   Stuks: '+r.planned+'/'+r.pieces,12,true);
 if(r.unplacedCount)wrapped('LET OP: '+r.unplacedCount+' stukken niet ingepland. Controleer beschikbare lengtes.',11,true);
 wrapped('Som stuklengtes: '+fmt(r.net)+' mm   |   Rest: '+fmt(r.waste)+' mm   |   Zaagverlies: '+fmt(r.loss)+' mm');
 wrapped('Verstekbesparing: '+fmt(r.saved)+' mm | '+r.shared+' gedeelde schuine sneden.');
 wrapped('L/R = linker- en rechterhoek. 90° = recht. Omdraaien = om de lengteas. Grootste stuklengte; controleer trim- en opspantoeslagen.');
 y-=9;line('BESTELLIJST',13,true);
 for(const g of r.profiles)wrapped(g.profile+'  |  '+g.fromStock+' uit voorraad  |  '+g.buyBars+' bestellen  |  '+g.pieces+' stuks  |  Benut '+fmt(g.util)+'%');
 if(r.totalInventory){y-=10;line('VOORRAADVERBRUIK',13,true);for(const v of r.inventory)wrapped(v.profile+' | '+fmt(v.length)+' mm | '+v.available+' beschikbaar | '+v.used+' gebruikt | '+v.unused+' over');}
 y-=10;line('VISUEEL ZAAGPLAN',13,true);
 for(const g of r.profiles){
  ensure(85);wrapped(g.profile+' - '+g.fromStock+' voorraad, '+g.buyBars+' nieuw',12,true);
  for(const p of g.patterns){
   const label=p.count+'x '+(p.source==='inventory'?'voorraad':'nieuw')+' '+fmt(p.capacity)+' mm | rest '+fmt(p.remaining)+' mm | zaagverlies '+fmt(p.loss)+' mm | bespaard '+fmt(p.saved)+' mm';
   ensure(60);wrapped(label,10,true);ensure(30);
   const shapes=geo.stockShapes(p,p.capacity,511,17);
   rect(42,y-14,511,17,'0.96 0.97 0.97');rect(42+shapes.restStart,y-14,511-shapes.restStart,17,'0.85 0.89 0.90');
   for(const s of shapes.shapes){polygon(42,y-14,17,s.index%2?'0.12 0.48 0.45':'0.07 0.55 0.47',s.points);const c=s.cut,w=c.length/p.capacity*511;if(w>=48){const label=fmt(c.length)+(c.flipped?' *':'');text(42+s.center-label.length*2.15,y-9,label,8,false,'1 1 1');}}
   for(const s of shapes.seams)if(s.width>1e-8)polygon(42,y-14,17,'0.94 0.66 0.28',s.points);
   y-=24;
   for(const [i,c] of p.cuts.entries())wrapped((i+1)+'. '+fmt(c.length)+' mm (L '+fmt(c.left)+'° / R '+fmt(c.right)+'°)'+(c.flipped?' * Omgedraaid':''));
   y-=6;
  }for(const c of g.unplaced)wrapped("NIET INGEPLAND: "+c.qty+" x "+fmt(c.length)+" mm (L "+fmt(c.left)+"° / R "+fmt(c.right)+"°)",10,true);y-=8;
 }
 finish();
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const kids=[];
 for(const p of pages){const pageId=objs.length+1,contentId=pageId+1;kids.push(pageId+' 0 R');objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+contentId+' 0 R >>','<< /Length '+p.length+' >>\nstream\n'+p+'endstream');}
 objs[1]='<< /Type /Pages /Count '+pages.length+' /Kids [ '+kids.join(' ')+' ] >>';
 let doc='%PDF-1.4\n',offsets=[0];for(let i=0;i<objs.length;i++){offsets.push(doc.length);doc+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n';}
 const start=doc.length;doc+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return doc;
}
if(typeof module!=='undefined')module.exports=createZaagPdf;else root.createZaagPdf=createZaagPdf;
})(typeof globalThis!=='undefined'?globalThis:this);
