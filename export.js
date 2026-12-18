(function(root){
 const enc=new TextEncoder(),fmt=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2}).format(n);
 const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
 const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const sheetNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 function crc32(a){let crc=0xffffffff;for(const byte of a){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
 function zip(files){
  const chunks=[],dirs=[];let offset=0,centralSize=0;
  for(const [name,body] of Object.entries(files)){const n=enc.encode(name),data=enc.encode(body),crc=crc32(data);
   const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);h.set(n,30);chunks.push(h,data);
   const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);dirs.push(c);centralSize+=c.length;offset+=h.length+data.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,dirs.length,true);v.setUint16(10,dirs.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
  const bytes=new Uint8Array(offset+centralSize+22);let p=0;for(const chunk of [...chunks,...dirs,end]){bytes.set(chunk,p);p+=chunk.length;}return bytes;
 }
 function col(n){let out='';for(n++;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
 function sheet(rows,widths){
  return decl+'<worksheet xmlns="'+sheetNS+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const a=col(j)+(i+1),style=i===0?' s="1"':'';return typeof v==='number'&&Number.isFinite(v)?'<c r="'+a+'"'+style+'><v>'+v+'</v></c>':'<c r="'+a+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+xml(v??'')+'</t></is></c>';}).join('')+'</row>').join('')+'</sheetData></worksheet>';
 }
 function planRows(r,project){
  const rows=[['Project','Profiel','Handelslengte (mm)','Patroon','Kokers','Aantal gelijke kokers','Aantal per koker','Lengte (mm)','Hoek links (°)','Hoek rechts (°)','Zaagverlies per koker (mm)','Rest per koker (mm)']];
  for(const g of r.profiles)for(const [i,p] of g.patterns.entries()){const groups=new Map();for(const c of p.cuts){const key=JSON.stringify(c);const item=groups.get(key)||{...c,qty:0};item.qty++;groups.set(key,item);}for(const c of groups.values())rows.push([project,g.profile,r.stock,i+1,p.numbers.join(', '),p.count,c.qty,c.length,c.left,c.right,p.cuts.length*r.kerf,p.remaining]);}return rows;
 }
 function createXlsx(r,project,inputRows){
  const orders=[['Profiel','Te bestellen','Handelslengte (mm)','Zaagstukken','Netto (mm)','Zaagverlies (mm)','Rest (mm)','Benutting (%)'],...r.profiles.map(g=>[g.profile,g.bars,r.stock,g.pieces,g.net,g.loss,g.waste,Math.round(g.util*100)/100]),['TOTAAL',r.bars,r.stock,r.pieces,r.net,r.loss,r.waste,Math.round(r.util*100)/100],[],['Project',project],['Zaagsnede (mm)',r.kerf]];
  const input=[['Profiel','Lengte (mm)','Aantal','Hoek links (°)','Hoek rechts (°)'],...inputRows.map(c=>[c.profile,Number(c.length),Number(c.qty),Number(c.left??90),Number(c.linked?c.left??90:c.right??90)])];
  const books=[orders,input,planRows(r,project)],names=['Bestellijst','Zaaglijst','Zaagplan'];
  const files={
   '[Content_Types].xml':decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+books.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
   '_rels/.rels':decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
   'xl/workbook.xml':decl+'<workbook xmlns="'+sheetNS+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
   'xl/_rels/workbook.xml.rels':decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+books.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
   'xl/styles.xml':decl+'<styleSheet xmlns="'+sheetNS+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123D41"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'};
  const widths=[[24,15,23,15,17,19,17,17],[24,18,12,17,17],[24,22,23,12,34,22,20,18,19,19,29,25]];
  books.forEach((b,i)=>files['xl/worksheets/sheet'+(i+1)+'.xml']=sheet(b,widths[i]));return zip(files);
 }
 function createCsv(r,project){const cell=v=>{if(typeof v==='number')return String(v).replace('.',',');let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return '\uFEFF'+planRows(r,project).map(row=>row.map(cell).join(';')).join('\r\n');}
 function createJpg(r,project){
 const canvas=document.createElement('canvas'),W=1200,M=54,available=W-M*2,ctx=canvas.getContext('2d'),ops=[];let y=0;
 function text(t,size=24,bold=false,color='#203942'){ctx.font=(bold?'700 ':'400 ')+size+'px Arial';const words=String(t).split(/\s+/),lines=[];let cur='';for(const word of words){if(cur&&ctx.measureText(cur+' '+word).width>available){lines.push(cur);cur=word;}else cur+=(cur?' ':'')+word;}if(cur)lines.push(cur);for(const l of lines){const yy=y+size;ops.push(()=>{ctx.font=(bold?'700 ':'400 ')+size+'px Arial';ctx.fillStyle=color;ctx.fillText(l,M,yy,available);});y+=size+12;}}
 function rule(){const yy=y;ops.push(()=>{ctx.fillStyle='#dce5e7';ctx.fillRect(M,yy,available,2);});y+=20;}
 function bar(p){const yy=y,hh=40;ops.push(()=>{let x=M;for(const [i,c] of p.cuts.entries()){const w=c.length/r.stock*available;ctx.fillStyle=i%2?'#207f78':'#138b78';ctx.fillRect(x,yy,w,hh);if(w>85){ctx.font='600 19px Arial';ctx.fillStyle='white';ctx.fillText(fmt(c.length),x+6,yy+26,w-10);}x+=w;const k=r.kerf/r.stock*available;ctx.fillStyle='#efac52';ctx.fillRect(x,yy,k,hh);x+=k;}ctx.fillStyle='#dce5e7';ctx.fillRect(x,yy,p.remaining/r.stock*available,hh);});y+=56;}
 y=32;text('ZAAGPLAN PRO',42,true,'#007d6c');if(project)text(project,30,true);text('Handelslengte: '+fmt(r.stock)+' mm  |  Zaagsnede: '+fmt(r.kerf)+' mm');text('Bestellen: '+r.bars+' lengtes  |  Benut: '+fmt(r.util)+'%  |  '+r.pieces+' stuks',29,true);text('Netto '+fmt(r.net)+' mm  |  Rest '+fmt(r.waste)+' mm  |  Zaagverlies '+fmt(r.loss)+' mm');text('L/R = linker- en rechterhoek. 90° = recht.',20,false,'#617777');rule();text('Bestellijst',32,true);
 for(const g of r.profiles)text(g.profile+'  ·  '+g.bars+' lengtes  ·  '+g.pieces+' stuks');rule();text('Visueel zaagplan',32,true);
 for(const g of r.profiles){text(g.profile,26,true,'#007d6c');for(const p of g.patterns){text(p.count+'× patroon  ·  Rest per koker '+fmt(p.remaining)+' mm',24,true);bar(p);const groups=new Map();for(const c of p.cuts){const key=fmt(c.length)+' mm (L '+fmt(c.left)+'° / R '+fmt(c.right)+'°)';groups.set(key,(groups.get(key)||0)+1);}for(const [label,n] of groups)text(n+' × '+label,22);y+=12;}}
 y+=24;text('Hoeken zijn instructies; verstektoeslag zelf opnemen in de grootste lengte.',20,false,'#617777');y+=40;
 if(y>14000)throw Error('De zaaglijst is te groot voor één JPG. Kies PDF of Excel.');
 canvas.width=W;canvas.height=y;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,y);for(const op of ops)op();return canvas.toDataURL('image/jpeg',.92);
 }
 const api={createXlsx,createCsv,createJpg};if(typeof module!=='undefined')module.exports=api;else root.zaagExport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
