(function(root){
  const EPS=1e-7;
  const cot=a=>Math.abs(a-90)<EPS?0:1/Math.tan(a*Math.PI/180);
  function profileHeight(name){
    const s=String(name||'').trim().replace(/,/g,'.');
    const round=s.match(/(?:ø|⌀|diam(?:eter)?\s*)\s*(\d+(?:\.\d+)?)/i);if(round)return Number(round[1]);
    const rectangular=s.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/i);return rectangular?Number(rectangular[2]):null;
  }
  const profileName=name=>String(name||"").trim().replace(/,/g,".").replace(/\s*[xX×]\s*/g,"x");
  function calculate(stock,kerf,rows,allowFlip=true,inventory=[]){
    if(!Number.isFinite(stock)||stock<=0||stock>1000000)throw Error('Vul een geldige handelslengte in.');
    if(!Number.isFinite(kerf)||kerf<0||kerf>=stock)throw Error('Vul een geldige zaagsnede in, kleiner dan de handelslengte.');
    const groups=new Map(),inventoryMap=new Map();let totalPieces=0,totalInventory=0;
    for(const [i,row] of inventory.entries()){
      const profile=profileName(row.profile),length=Number(row.length),qty=Number(row.qty);
      if(!profile||!Number.isFinite(length)||length<=0||length>1000000||!Number.isSafeInteger(qty)||qty<1)throw Error('Voorraadregel '+(i+1)+': vul profiel, lengte en een heel aantal in.');
      totalInventory+=qty;if(totalInventory>10000)throw Error('Voer maximaal 10.000 voorraadlengtes in.');
      const key=profile.toLowerCase(),id=JSON.stringify([key,length]);
      if(!inventoryMap.has(id))inventoryMap.set(id,{id,key,profile,length,available:0,used:0});
      inventoryMap.get(id).available+=qty;
    }
    const stockEntries=Array.from(inventoryMap.values());
    const projected=a=>kerf===0?0:kerf/Math.sin(a*Math.PI/180);
    for(const [i,row] of rows.entries()){
      const length=Number(row.length),qty=Number(row.qty),left=Number(row.left??90),right=Number(row.linked?(row.left??90):(row.right??90));
      if(!Number.isFinite(left)||!Number.isFinite(right)||left<=0||left>=180||right<=0||right>=180)throw Error('Regel '+(i+1)+': vul hoeken tussen 0° en 180° in.');
      if(!Number.isFinite(length)||length<=0||!Number.isSafeInteger(qty)||qty<1)throw Error('Regel '+(i+1)+': gebruik een positieve lengte en een heel aantal stuks.');
      const profile=profileName(row.profile)||'Geen profiel opgegeven',key=profile.toLowerCase();
      const height=row.height===''||row.height==null?profileHeight(profile):Number(row.height);
      if(height!==null&&(!Number.isFinite(height)||height<=0))throw Error('Regel '+(i+1)+': zaaghoogte moet positief zijn.');
      if(height!==null&&Math.abs(cot(left))*height+Math.abs(cot(right))*height>2*length+EPS)throw Error('Regel '+(i+1)+': de hoeken zijn te scherp voor deze lengte en zaaghoogte.');
      totalPieces+=qty;if(totalPieces>10000)throw Error('Voer maximaal 10.000 zaagstukken per berekening in.');
      if(!groups.has(key))groups.set(key,{profile,key,items:[]});
      const g=groups.get(key);
      if(height!==null&&g.items.some(c=>c.height!==null&&Math.abs(c.height-height)>EPS))throw Error('Gebruik dezelfde zaaghoogte voor gelijke kokermaten.');
      const leftOffset=height===null?0:height*cot(left),rightOffset=height===null?0:height*cot(right);
      const lt=Math.max(0,leftOffset),lb=Math.max(0,-leftOffset),rt=Math.max(0,rightOffset),rb=Math.max(0,-rightOffset);
      if(height!==null&&(lt+rt>length+EPS||lb+rb>length+EPS))throw Error('Regel '+(i+1)+': de schuine uiteinden kruisen elkaar. Controleer lengte en hoogte.');
      const item={length,left,right,height,lt,lb,rt,rb,kLeft:projected(left),kRight:projected(right),flipped:false};
      for(let j=0;j<qty;j++)g.items.push(item);
    }
    const profiles=[];let bars=0,buyBars=0,fromStock=0,stockUsedLength=0,net=0,loss=0,waste=0,saved=0,shared=0,missingHeight=0,material=0,totalCapacity=0,unplacedCount=0,stockPieces=0;
    for(const g of groups.values()){
      const entries=stockEntries.filter(e=>e.key===g.key);
      const orientations=item=>{
        if(!allowFlip||item.height==null||Math.abs(item.lt-item.lb)<EPS&&Math.abs(item.rt-item.rb)<EPS)return [item];
        return [item,{...item,flipped:true,lt:item.lb,lb:item.lt,rt:item.rb,rb:item.rt}];
      };
      const blank=(capacity,entry=null)=>({capacity,entry,cuts:[],used:0,loss:0,saved:0,shared:0});
      const initial=()=>entries.flatMap(e=>Array.from({length:Math.min(e.available,g.items.length)},()=>blank(e.length,e))).sort((a,b)=>a.capacity-b.capacity);
      function placement(b,c){
        const prev=b.cuts.at(-1);
        if(!prev){const used=c.length+c.kRight;return used<=b.capacity+EPS?{b,c,start:0,used,overlap:0,extra:0,match:false,saving:0}:null;}
        const known=prev.height!==null&&c.height!==null&&Math.abs(prev.height-c.height)<EPS;
        const bothSquare=Math.abs(prev.right-90)<EPS&&Math.abs(c.left-90)<EPS;
        const matches=bothSquare||(known&&Math.abs((prev.rt-prev.rb)-(c.lb-c.lt))<EPS);
        const overlap=known?Math.min(prev.rt+c.lt,prev.rb+c.lb):0,extra=matches?0:c.kLeft;
        const start=b.used-overlap+extra,used=start+c.length+c.kRight;
        if(used>b.capacity+EPS)return null;
        return {b,c,start,used,overlap,extra,match:matches,saving:overlap+(matches&&!bothSquare?c.kLeft:0)};
      }
      function append(candidate){
        const {b,c,start,used,overlap,extra,match}=candidate;
        b.cuts.push({...c,start,overlapBefore:overlap,extraBefore:extra,sharedBefore:match});
        b.used=used;b.loss+=c.kRight+extra;b.saved+=overlap;if(match&&overlap>EPS)b.shared++;
      }
      function pack(items,preferSaving,preferOpen){
        const bins=initial(),unplaced=[];
        for(const item of items){
          let chosen=null;const opts=orientations(item);
          const better=(a,b)=>{
            if(!!a.b.entry!==!!b.b.entry)return !!a.b.entry;
            const aRest=a.b.capacity-a.used,bRest=b.b.capacity-b.used;
            if(preferSaving&&Math.abs(a.saving-b.saving)>EPS)return a.saving>b.saving;
            if(preferOpen&&!!a.b.cuts.length!==!!b.b.cuts.length)return !!a.b.cuts.length;
            return aRest<bRest-EPS||(Math.abs(aRest-bRest)<EPS&&a.saving>b.saving+EPS);
          };
          const seen=new Set();
          for(const b of bins){
            const prev=b.cuts.at(-1),key=b.cuts.length?null:JSON.stringify([b.entry?.id,b.capacity]);
            if(key!==null){if(seen.has(key))continue;seen.add(key);}
            for(const c of opts){const v=placement(b,c);if(v&&(!chosen||better(v,chosen)))chosen=v;}
          }
          if(!chosen){const b=blank(stock),v=placement(b,opts[0]);if(v){bins.push(b);chosen=v;}else unplaced.push(item);}
          if(chosen)append(chosen);
        }
        return {bins:bins.filter(b=>b.cuts.length),unplaced};
      }
      const ordered=[...g.items].sort((a,b)=>b.length-a.length||a.left-b.left||a.right-b.right);
      const options=[pack(ordered,true,true),pack(ordered,false,false)];
      if(ordered.length<=1800){const byAngles=[...ordered].sort((a,b)=>Math.min(a.left,a.right)-Math.min(b.left,b.right)||Math.max(a.left,a.right)-Math.max(b.left,b.right)||b.length-a.length);options.push(pack(byAngles,true,false));if(entries.length){options.push(pack([...ordered].reverse(),false,true),pack(ordered,true,false));}}
      function score(o){
        const bought=o.bins.filter(b=>!b.entry),owned=o.bins.filter(b=>b.entry);
        return [o.unplaced.length,bought.length,bought.reduce((s,b)=>s+b.cuts.reduce((t,c)=>t+c.length,0),0),o.bins.reduce((s,b)=>s+b.capacity,0),o.bins.reduce((s,b)=>s+b.used,0),owned.length];
      }
      const compare=(a,b)=>{const x=score(a),y=score(b);for(let i=0;i<x.length;i++)if(Math.abs(x[i]-y[i])>EPS)return x[i]-y[i];return 0;};
      options.sort(compare);
      // A bounded exact search for straight pieces can recover a stock-only solution
      // when the greedy choices happen to leave awkward offcuts.
      if(entries.length&&(options[0].unplaced.length||options[0].bins.some(b=>!b.entry))&&ordered.length<=36&&ordered.every(c=>c.left===90&&c.right===90)){
        const bins=initial(),remaining=bins.map(b=>b.capacity),assignment=[],need=ordered.reduce((s,c)=>s+c.length+c.kRight,0);
        if(bins.length<=20&&remaining.reduce((s,x)=>s+x,0)+EPS>=need){let visits=0;
          function search(i){
            if(i===ordered.length)return true;
            if(++visits>30000)return false;
            const size=ordered[i].length+ordered[i].kRight,seen=new Set();
            const ix=remaining.map((v,j)=>({v,j})).filter(a=>a.v+EPS>=size).sort((a,b)=>a.v-b.v);
            for(const {v,j} of ix){const k=v.toFixed(7);if(seen.has(k))continue;seen.add(k);remaining[j]-=size;assignment[i]=j;if(search(i+1))return true;remaining[j]+=size;if(visits>30000)break;}
            return false;
          }
          if(search(0)){ordered.forEach((c,i)=>append(placement(bins[assignment[i]],c)));options.unshift({bins:bins.filter(b=>b.cuts.length),unplaced:[]});}
        }
      }
      const {bins,unplaced}=options[0];
      // Source labels and original lengths remain attached to every physical bar.
      bins.sort((a,b)=>Number(!!b.entry)-Number(!!a.entry)||a.capacity-b.capacity);
      for(const b of bins)if(b.entry)b.entry.used++;
      const bought=bins.filter(b=>!b.entry),owned=bins.filter(b=>b.entry);
      const allocated=bins.flatMap(b=>b.cuts),netG=allocated.reduce((s,c)=>s+c.length,0),lossG=bins.reduce((s,b)=>s+b.loss,0),savedG=bins.reduce((s,b)=>s+b.saved,0),sharedG=bins.reduce((s,b)=>s+b.shared,0),wasteG=bins.reduce((s,b)=>s+Math.max(0,b.capacity-b.used),0),capacityG=bins.reduce((s,b)=>s+b.capacity,0);
      const materialG=allocated.reduce((s,c)=>s+c.length-(c.lt+c.lb+c.rt+c.rb)/2,0),missingG=g.items.filter(c=>c.height===null&&(c.left!==90||c.right!==90)).length;
      const patterns=new Map();let ownNumber=0,buyNumber=0;
      bins.forEach(b=>{const source=b.entry?'inventory':'purchase',num=b.entry?++ownNumber:++buyNumber,key=JSON.stringify([source,b.capacity,b.cuts]),existing=patterns.get(key);if(existing){existing.count++;existing.numbers.push(num);}else patterns.set(key,{source,capacity:b.capacity,cuts:b.cuts,remaining:Math.max(0,b.capacity-b.used),used:b.used,loss:b.loss,saved:b.saved,shared:b.shared,count:1,numbers:[num]});});
      const missing=new Map();for(const c of unplaced){const key=JSON.stringify([c.length,c.left,c.right]);const item=missing.get(key)||{length:c.length,left:c.left,right:c.right,qty:0};item.qty++;missing.set(key,item);}
      const stockPiecesG=owned.reduce((s,b)=>s+b.cuts.length,0),stockLengthG=owned.reduce((s,b)=>s+b.capacity,0);
      profiles.push({profile:g.profile,pieces:g.items.length,planned:allocated.length,bars:bins.length,buyBars:bought.length,fromStock:owned.length,stockPieces:stockPiecesG,stockUsedLength:stockLengthG,net:netG,loss:lossG,waste:wasteG,saved:savedG,shared:sharedG,missingHeight:missingG,material:materialG,util:capacityG?100*materialG/capacityG:0,patterns:Array.from(patterns.values()),unplaced:Array.from(missing.values()),unplacedCount:unplaced.length});
      bars+=bins.length;buyBars+=bought.length;fromStock+=owned.length;stockUsedLength+=stockLengthG;stockPieces+=stockPiecesG;totalCapacity+=capacityG;unplacedCount+=unplaced.length;net+=netG;loss+=lossG;waste+=wasteG;saved+=savedG;shared+=sharedG;missingHeight+=missingG;material+=materialG;
    }
    const inventorySummary=stockEntries.map(({profile,length,available,used})=>({profile,length,available,used,unused:available-used}));
    return {profiles,bars,buyBars,fromStock,stockPieces,stockUsedLength,totalCapacity,inventory:inventorySummary,totalInventory,unusedInventory:totalInventory-fromStock,unplacedCount,pieces:totalPieces,planned:totalPieces-unplacedCount,net,loss,waste,saved,shared,missingHeight,material,util:totalCapacity?material/totalCapacity*100:0,stock,kerf,allowFlip};
  }
  if(typeof module!=='undefined'){module.exports=calculate;module.exports.profileHeight=profileHeight;}else{root.calculateCuts=calculate;root.zaagProfileHeight=profileHeight;}
})(typeof globalThis!=='undefined'?globalThis:this);
