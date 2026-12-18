(function(root){
function createZaagPdf(r,project){
 const fmt=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2}).format(n);
 const esc=s=>Array.from(String(s).normalize('NFC')).map(c=>{const code=c.charCodeAt(0);if(c==='('||c===')'||c==='\\')return '\\'+c;if(code>=32&&code<=126)return c;if(code>=160&&code<=255)return '\\'+code.toString(8).padStart(3,'0');return '?';}).join('');
 const pages=[];let stream='',y=0;
 const text=(x,pos,s,size=10,bold=false,color='0.14 0.21 0.25')=>{stream+=color+' rg BT /'+(bold?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+x+' '+pos+' Tm ('+esc(s)+') Tj ET\n';};
 const rect=(x,pos,w,h,c)=>{if(w>0)stream+=c+' rg '+x.toFixed(3)+' '+pos.toFixed(3)+' '+w.toFixed(3)+' '+h.toFixed(3)+' re f\n';};
 function finish(){text(42,27,'Zaagplan Pro  |  Alle lengtes in mm  |  Pagina '+(pages.length+1),9,false,'0.30 0.39 0.43');pages.push(stream);stream='';}
 function newPage(){if(stream)finish();rect(0,787,595,55,'0.06 0.18 0.22');text(42,808,'ZAAGPLAN PRO',20,true,'1 1 1');y=762;}
 function ensure(n){if(y-n<48)newPage();}
 function line(s,size=10,bold=false){ensure(size+6);text(42,y,s,size,bold);y-=size+6;}
 function wrap(s,max=92){const chunks=[];for(const word of String(s).split(/\s+/)){const last=chunks.length-1;if(last>=0&&chunks[last].length+word.length+1<=max)chunks[last]+=' '+word;else for(let i=0;i<word.length;i+=max)chunks.push(word.slice(i,i+max));}return chunks;}
 const wrapped=(s,size=10,bold=false)=>wrap(s,size>=13?66:92).forEach(t=>line(t,size,bold));
 newPage();
 if(project)wrapped('Project: '+project,14,true);
 line('Handelslengte: '+fmt(r.stock)+' mm   |   Zaagsnede: '+fmt(r.kerf)+' mm',11);
 line('Bestellen: '+r.bars+' lengtes   |   Benutting: '+fmt(r.util)+'%   |   Stuks: '+r.pieces,12,true);
 wrapped('Netto: '+fmt(r.net)+' mm   |   Rest: '+fmt(r.waste)+' mm   |   Zaagverlies: '+fmt(r.loss)+' mm');
 wrapped('L/R = linker- en rechterhoek. 90° = recht. Hoeken zijn instructies; verstektoeslag zelf opnemen in de grootste lengte.');
 y-=9;line('BESTELLIJST',13,true);
 for(const g of r.profiles)wrapped(g.profile+'  |  '+g.bars+' lengtes  |  '+g.pieces+' stuks  |  Benut '+fmt(g.util)+'%');
 y-=10;line('VISUEEL ZAAGPLAN',13,true);
 for(const g of r.profiles){
  ensure(85);wrapped(g.profile+' - '+g.bars+' lengtes',12,true);
  for(const p of g.patterns){
   const counts=new Map();for(const c of p.cuts){const key=fmt(c.length)+' mm (L '+fmt(c.left)+'° / R '+fmt(c.right)+'°)';counts.set(key,(counts.get(key)||0)+1);}
   const label=p.count+'x patroon | rest per koker '+fmt(p.remaining)+' mm | zaagverlies '+fmt(p.cuts.length*r.kerf)+' mm';
   ensure(60);wrapped(label,10,true);ensure(30);let x=42;
   for(const [i,c] of p.cuts.entries()){const w=c.length/r.stock*511;rect(x,y-14,w,17,i%2?'0.12 0.48 0.45':'0.07 0.55 0.47');if(w>=36)text(x+3,y-9,fmt(c.length),8,false,'1 1 1');x+=w;const k=r.kerf/r.stock*511;rect(x,y-14,k,17,'0.94 0.66 0.28');x+=k;}
   rect(x,y-14,p.remaining/r.stock*511,17,'0.85 0.89 0.90');y-=24;
   for(const [cut,n] of counts)wrapped(n+' x '+cut);
   y-=6;
  }y-=8;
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
