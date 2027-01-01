// SPDX-License-Identifier: MIT
// Deterministic factory test cards, not production photographs.
(function(root,build){
  if(typeof module==='object'&&module.exports)module.exports=build(require('./vision.js'));
  else root.VisitImages=build(root.VisitVision);
})(globalThis,function(V){
  'use strict';
  const W=384,H=256;
  const products=['lantern','carton','plush'];
  function make(type,defect=false){
    if(type==='lantern'){
      const x=V.sample(defect?'defect':'clean');
      return defect?x.sample:x.reference;
    }
    if(!products.includes(type))throw Error('Unknown card');
    const pixels=new Uint8ClampedArray(W*H*4);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const d=(x0,y0)=>Math.hypot(x-x0,y-y0);
      const rect=(x0,y0,w,h)=>x>=x0&&x<x0+w&&y>=y0&&y<y0+h;
      let color=0xf1ede4;
      if(type==='carton'){
        if(rect(45,36,290,191))color=0x885630;
        if(rect(48,39,284,184))color=0xc8935a;
        if(rect(48,45,284,20)||rect(48,200,284,14))color=0x9a643f;
        if(rect(65,89,91,60))color=0x704621;
        if(rect(71,95,79,48))color=0xc8935a;
        if(rect(165,39,31,184))color=0xe6ba7b;
        if(rect(215,76,97,110))color=0xf5f2ee;
        if(rect(222,87,51,4)||rect(222,97,71,3)||rect(222,107,39,3))color=0x2c2825;
        if(rect(223,130,80,43)&&((x*7)%13)<7&&!(defect&&rect(236,135,39,30)))color=0x24282c;
        if(defect && rect(236,135,39,30))color=0xce6d43;
      }else{
        // Round inspection target for an embroidered face.
        if(d(116,63)<38||d(264,63)<38)color=0x79412c;
        if(d(116,63)<25||d(264,63)<25)color=0xdfa276;
        if(d(190,134)<103)color=0x723721;
        if(d(190,134)<98)color=0xbc7346;
        if(d(190,167)<48)color=0xf3cca0;
        if(d(190,152)<16||rect(188,152,4,29))color=0x47261c;
        if(d(147,109)<12||(!defect&&d(233,109)<12))color=0x291e19;
        if(d(144,106)<4||(!defect&&d(230,106)<4))color=0xf9f6e8;
        if((Math.abs(d(175,174)-16)<2||Math.abs(d(205,174)-16)<2)&&y>174)color=0x412c20;
      }
      const k=(y*W+x)*4;
      for(let c=0;c<3;c++)pixels[k+c]=((color>>(16-c*8))&255)+(y%3-1);
      pixels[k+3]=255;
    }
    return pixels;
  }
  function camera(input,angle=0,light=0,dx=0,dy=0,noise=0){
    const out=new Uint8ClampedArray(input.length),a=angle*Math.PI/180,co=Math.cos(a),sn=Math.sin(a);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const u=x-W/2-dx,v=y-H/2-dy;
      const xx=Math.min(W-1,Math.max(0,Math.round(u*co-v*sn+W/2)));
      const yy=Math.min(H-1,Math.max(0,Math.round(u*sn+v*co+H/2)));
      const k=(y*W+x)*4,p=(yy*W+xx)*4;
      const jitter=(((x*17+y*13)%11)-5)*noise;
      for(let c=0;c<3;c++)out[k+c]=input[p+c]+light+jitter;
      out[k+3]=255;
    }
    return out;
  }
  const checks=[
    ['same','clear',false],['dimmer','clear',false,0,-17],['brighter','clear',false,0,10],
    ['shift','clear',false,0,0,4,-3],['noise','clear',false,0,0,0,0,2],
    ['defect','suspect',true],['defect-dim','suspect',true,0,-10],
    ['rotated','retake',false,12],['dark','retake',false,0,-100],['far','retake',false,0,0,47,-26]
  ];
  function assess(product){
    const master=make(product),damage=make(product,true);
    return checks.map(([id,expected,bad,...args])=>{
      const observed=V.compare(master,camera(bad?damage:master,...args),W,H);
      return {product,id,expected,actual:observed.status,boxes:observed.boxes.length};
    });
  }
  return {make,camera,assess,products,checks};
});
