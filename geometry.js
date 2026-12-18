(function(root){
  // Angles are measured from the long side: 90° is square.
  // Both ends are shown inward for acute angles, outward for obtuse angles.
  // Clamp extreme angles on very short diagrams to keep the silhouette visible.
  function offset(angle,height){
    const a=Number(angle);
    if(!Number.isFinite(a)||a<=0||a>=180||Math.abs(a-90)<1e-8)return 0;
    return height/Math.tan(a*Math.PI/180);
  }
  function insets(c,height){
    const l=offset(c.left,height),r=offset(c.right,height);
    return {lt:Math.max(0,l),lb:Math.max(0,-l),rt:Math.max(0,r),rb:Math.max(0,-r)};
  }
  function points(c,width,height){
    const p=insets(c,height),lim=width*.42;
    const clamp=n=>Math.min(n,lim);
    return [[clamp(p.lt),0],[width-clamp(p.rt),0],[width-clamp(p.rb),height],[clamp(p.lb),height]];
  }
  function clip(c,height){
    const p=insets(c,height);
    const css=n=>n?'min('+n.toFixed(3)+'px, 42%)':'0px';
    return 'polygon('+css(p.lt)+' 0%, calc(100% - '+css(p.rt)+') 0%, calc(100% - '+css(p.rb)+') 100%, '+css(p.lb)+' 100%)';
  }
  function stockShapes(pattern,stock,width,height){
    const scale=width/stock,cuts=pattern.cuts;
    const shapes=cuts.map((c,i)=>{
      const w=c.length*scale,x=c.start*scale;
      const display={left:c.flipped?180-c.left:c.left,right:c.flipped?180-c.right:c.right};
      const pts=c.height===null?points(display,w,height).map(([dx,y])=>[x+dx,y]):[[x+c.lt*scale,0],[x+w-c.rt*scale,0],[x+w-c.rb*scale,height],[x+c.lb*scale,height]];
      return {points:pts,cut:c,index:i,center:x+w/2};
    });
    const seams=[];
    for(let i=1;i<shapes.length;i++){
      const a=shapes[i-1],b=shapes[i],prev=a.cut,next=b.cut;
      if(!next.sharedBefore)continue;
      const rc=(prev.start+prev.length-(prev.rt+prev.rb)/2)*scale;
      const lc=(next.start+(next.lt+next.lb)/2)*scale;
      const prevCenter=(prev.start+(prev.lt+prev.lb)/2)*scale,nextCenter=(next.start+next.length-(next.rt+next.rb)/2)*scale;
      const signed=(prev.rb-prev.rt);
      let d=0;
      if(prev.height&&Math.abs(signed)>1e-8)d=Math.sign(signed)*Math.min(Math.abs(signed)/prev.height*height/2,Math.max(0,rc-prevCenter)*.30,Math.max(0,nextCenter-lc)*.30);
      a.points[1]=[rc+d,0];a.points[2]=[rc-d,height];b.points[0]=[lc+d,0];b.points[3]=[lc-d,height];
      seams.push({points:[a.points[1],b.points[0],b.points[3],a.points[2]],width:Math.max(0,lc-rc)});
    }
    shapes.forEach(s=>{const p=s.points;s.center=(p[0][0]+p[1][0]+p[2][0]+p[3][0])/4;});
    return {shapes,seams,restStart:(stock-pattern.remaining)*scale};
  }
  const api={points,clip,stockShapes};if(typeof module!=='undefined')module.exports=api;else root.zaagGeometry=api;
})(typeof globalThis!=='undefined'?globalThis:this);
