(function(root){
  function calculate(stock,kerf,rows){
    if(!Number.isFinite(stock)||stock<=0||stock>1000000)throw Error('Vul een geldige handelslengte in (1 t/m 1.000.000 mm).');
    if(!Number.isFinite(kerf)||kerf<0||kerf>10000||kerf>=stock)throw Error('Vul een geldige zaagsnede in, kleiner dan de handelslengte.');
    const groups=new Map();let totalPieces=0;
    for(const [i,row] of rows.entries()){
      if(row.length===''||row.qty==='')throw Error('Vul lengte en aantal in bij regel '+(i+1)+'.');
      const length=Number(row.length),qty=Number(row.qty);
      const left=Number(row.left??90),right=Number(row.linked?(row.left??90):(row.right??90));
      if(!Number.isFinite(left)||!Number.isFinite(right)||left<=0||left>=180||right<=0||right>=180)throw Error('Regel '+(i+1)+': vul voor beide hoeken een waarde tussen 0° en 180° in (90° is recht).');
      if(!Number.isFinite(length)||length<=0||!Number.isSafeInteger(qty)||qty<1)throw Error('Regel '+(i+1)+': gebruik een positieve lengte en een heel aantal stuks.');
      if(length+kerf>stock+1e-8)throw Error('Regel '+(i+1)+': het zaagstuk inclusief zaagsnede past niet in de handelslengte.');
      totalPieces+=qty;if(totalPieces>10000)throw Error('Voer maximaal 10.000 zaagstukken per berekening in.');
      const profile=(row.profile||'').trim().replace(/\s*[xX×]\s*/g,'x')||'Geen profiel opgegeven',key=profile.toLowerCase();
      if(!groups.has(key))groups.set(key,{profile,items:[]});
      const g=groups.get(key);
      for(let j=0;j<qty;j++)g.items.push({length,left,right});
    }
    const profiles=[];
    let bars=0,net=0,loss=0,waste=0;
    for(const g of groups.values()){
      const items=g.items.sort((a,b)=>b.length-a.length||a.left-b.left||a.right-b.right),bins=[];
      for(const item of items){
        const needed=item.length+kerf;
        let bin=bins.find(b=>b.remaining+1e-8>=needed);
        if(!bin){bin={cuts:[],remaining:stock};bins.push(bin);}
        bin.cuts.push(item);bin.remaining=Math.max(0,bin.remaining-needed);
      }
      const netG=items.reduce((a,b)=>a+b.length,0),lossG=items.length*kerf,wasteG=Math.max(0,bins.length*stock-netG-lossG);
      const patterns=new Map();
      bins.forEach((b,i)=>{
        const key=JSON.stringify(b.cuts),existing=patterns.get(key);
        if(existing){existing.count++;existing.numbers.push(i+1);}
        else patterns.set(key,{cuts:b.cuts,remaining:b.remaining,count:1,numbers:[i+1]});
      });
      profiles.push({profile:g.profile,pieces:items.length,bars:bins.length,net:netG,loss:lossG,waste:wasteG,util:100*netG/(stock*bins.length),patterns:Array.from(patterns.values())});
      bars+=bins.length;net+=netG;loss+=lossG;waste+=wasteG;
    }
    return {profiles,bars,pieces:totalPieces,net,loss,waste,util:bars?net/(bars*stock)*100:0,stock,kerf};
  }
  if(typeof module!=='undefined')module.exports=calculate;else root.calculateCuts=calculate;
})(typeof globalThis!=='undefined'?globalThis:this);
