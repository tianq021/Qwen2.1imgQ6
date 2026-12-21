'use strict';

// All artwork comes from the image chosen in the gallery. This draws the trim and type only.
const CardArt = (() => {
  const frames = {
    lace:  {name:'月光蕾丝', base:'#100e2c', mid:'#36356b', gem:'#90ebff', colors:['#bda2de','#ffe9c9','#adccff','#faefff','#d6adf6','#92e0f4','#f3dbb0']},
    gold:  {name:'鎏金蔷薇', base:'#260e1c', mid:'#64303c', gem:'#fc8a9f', colors:['#ad6a37','#ffe7ac','#c18148','#ffefd3','#e6a76e','#fff1bb','#ba7236']},
    night: {name:'星海', base:'#051725', mid:'#164657', gem:'#acfcea', colors:['#4c9bab','#d0fffb','#88d2ef','#fff8dc','#92edcf','#768ed7']},
    plain: {name:'无边框', base:'#11121b', mid:'#32394f', gem:'#dde2fa', colors:['#aaaabb','#fdf1d8','#d0dcff']}
  };
  Object.assign(frames,CardDesign.frames);
  function scheme(layout){return CardDesign.palettes[layout.palette]||frames[layout.frame]||frames.lace}
  function canvas(){
    const el=document.createElement('canvas');
    el.width=1024;el.height=1536;return el;
  }
  function font(size){return '500 '+size+'px "Songti SC","STSong","SimSun",serif'}
  function paint(surface,layout,picture,reverse=false,preview=null){
    const c=surface.getContext('2d'),p=scheme(layout);
    // Missing flags belong to existing cards. A hidden name also frees the space in contain mode.
    const title=(!reverse&&layout.show_front_title===false)?'':layout.title.trim();
    const lace=layout.frame==='lace',simple=layout.frame==='plain';
    const metal=c.createLinearGradient(14,10,989,1480);
    p.colors.forEach((color,i)=>metal.addColorStop(i/(p.colors.length-1),color));
    const bg=c.createRadialGradient(530,570,30,512,740,955);
    bg.addColorStop(0,p.mid);bg.addColorStop(1,p.base);
    c.save();c.setTransform(1,0,0,1,0,0);
    if(preview){
      const [x,y,w,h]=preview;
      c.scale(surface.width/w,surface.height/h);c.translate(-x,-y);
    }
    c.fillStyle=bg;c.fillRect(0,0,1024,1536);
    c.textAlign='center';c.textBaseline='middle';c.lineCap='round';c.lineJoin='round';
    function path(d,width=2,fill=null,ink=metal){
      const shape=new Path2D(d);
      if(fill){c.fillStyle=fill;c.fill(shape)}
      if(width){c.strokeStyle=ink;c.lineWidth=width;c.stroke(shape)}
    }
    function oval(x,y,a,b,width=2,fill=null,ink=metal){
      c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);
      if(fill){c.fillStyle=fill;c.fill()}
      if(width){c.strokeStyle=ink;c.lineWidth=width;c.stroke()}
    }
    function at(x,y,angle,scale,draw){
      c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);draw();c.restore();
    }
    function jewel(x,y,r){
      const glass=c.createRadialGradient(x-r*.38,y-r*.42,1,x,y,r*1.2);
      glass.addColorStop(0,'#fff');glass.addColorStop(.32,p.gem);glass.addColorStop(.83,p.mid);glass.addColorStop(1,'#eedfff');
      oval(x,y,r,r,1.5,glass);
    }
    function flower(){
      for(let i=0;i<6;i++)at(0,0,i*Math.PI/3,1,()=>{
        path('M0 0C-30 -18 -28 -44 0 -49C28 -44 30 -18 0 0Z',2,p.mid);
        path('M0 -3Q-18 -18 -5 -39Q-7 -21 0 -3M0 -3Q19 -25 6 -37',1.3);
      });
      jewel(0,0,10);
    }
    function butterfly(){
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        path('M0 8C-14 -47 -109 -113 -156 -103C-127 -68 -172 -12 -70 7C-111 56 -91 64 -105 90C-80 77 -19 99 -1 11Z',3,p.mid);
        path('M-3 9Q-87 -18 -155 -102Q-44 -75 -3 9L-70 7M-8 11Q-54 18 -105 90Q-47 55 -8 11M-6 -1Q-15 -53 -37 -56',2);
        jewel(-36,-55,4);c.restore();
      }
      path('M0 -24Q-19 9 0 45Q19 9 0 -24',3,p.gem);
    }
    function line(text,y,size,width,ink=metal){
      c.font=font(size);c.fillStyle=ink;c.fillText(text,512,y,width);
    }
    const detail=CardDesign.tools({c,p,metal,path,oval,at,jewel,flower});
    function border(){
      if(CardDesign.frames[layout.frame]){detail.border(layout.frame);return}
      function rect(inset,width,radius){
        c.beginPath();c.roundRect(inset,inset,1024-2*inset,1536-2*inset,radius);
        c.strokeStyle=metal;c.lineWidth=width;c.stroke();
      }
      rect(8,5,20);rect(17,1.8,18);rect(37,3,34);
      if(lace){
        rect(48,1.25,36);
        for(const [x,y,a,size] of [[0,0,0,1024],[1024,0,1,1536],[1024,1536,2,1024],[0,1536,3,1536]]){
          at(x,y,a*Math.PI/2,1,()=>{
            for(let i=96;i<size-75;i+=52)at(i,0,0,1,()=>{
              path('M-26 24Q0 83 26 24M-26 35Q0 0 26 35M-14 38Q0 58 14 38',1.7);
              oval(0,20,3.5,3.5,0,'#fff4db');jewel(0,53,4);
            });
          });
        }
      }
      for(const [x,y,sx,sy] of [[0,0,1,1],[1024,0,-1,1],[0,1536,1,-1],[1024,1536,-1,-1]]){
        c.save();c.translate(x,y);c.scale(sx,sy);
        path('M21 260Q61 58 251 21Q152 26 114 69Q136 49 144 73Q114 53 54 155Q42 126 68 115Q30 149 21 260Z',2,p.base);
        path('M23 191Q85 127 73 81Q28 53 39 113Q45 83 58 92M191 23Q127 85 81 73Q53 28 113 39Q83 45 92 58',2);
        if(layout.frame==='night'){
          path('M80 16Q81 76 144 80Q81 83 80 142Q78 84 17 80Q77 77 80 16Z',2,p.mid);
          jewel(80,80,10);
        }else{
          at(73,68,.3,1.13,flower);at(129,51,-.3,.54,flower);at(48,129,.7,.45,flower);
        }
        c.restore();
      }
      at(512,45,0,.48,butterfly);
      path('M512 53Q479 104 512 108Q545 104 512 53Z',2,p.mid);
      jewel(512,91,8);
    }

    if(preview&&!reverse){
      if(!simple)border();
      else path('M57 143L105 95L151 138L190 100L233 143 M49 31H231V164H49Z',6);
      c.restore();return;
    }
    if(!reverse){
      const pad=simple?0:37;
      const contain=layout.fit==='contain';
      const w=1024-2*pad,top=contain&&!simple?101:pad;
      const h=1536-top-(contain&&title?166:pad);
      const iw=picture.naturalWidth,ih=picture.naturalHeight;
      const ratio=(contain?Math.min:Math.max)(w/iw,h/ih)*layout.zoom;
      const dw=iw*ratio,dh=ih*ratio;
      if(contain){
        c.save();c.globalAlpha=.38;
        c.filter='blur(42px)';c.drawImage(picture,-60,-60,1144,1656);c.restore();
      }
      c.save();c.beginPath();c.roundRect(pad,pad,1024-pad*2,1536-pad*2,simple?0:36);c.clip();
      c.imageSmoothingQuality='high';
      c.drawImage(picture,pad+(w-dw)*layout.x/100,top+(h-dh)*layout.y/100,dw,dh);
      if(!simple){
        const vignette=c.createLinearGradient(0,0,0,1536);
        vignette.addColorStop(0,p.base+'80');vignette.addColorStop(.14,p.base+'00');
        vignette.addColorStop(.81,p.base+'00');vignette.addColorStop(1,p.base+'aa');
        c.fillStyle=vignette;c.fillRect(0,0,1024,1536);
      }
      c.restore();
      if(!simple)border();
      if(title){
        c.font=font(62);
        const half=Math.max(180,Math.min(384,c.measureText(title).width/2+79));
        c.beginPath();c.roundRect(512-half,1369,2*half,117,49);
        c.fillStyle=p.base+'f5';c.fill();c.lineWidth=3;c.strokeStyle=metal;c.stroke();
        for(const sign of [-1,1])jewel(512+sign*(half-30),1428,8);
        line(title,1431,62,half*2-99);
      }
    }else{
      if(!simple)border();
      const pattern=layout.pattern||'butterfly';
      if(pattern==='butterfly'){
        for(let i=0;i<40;i++)at(512,492,i*Math.PI/20,1,()=>{
          path('M0 -184Q-145 -235 0 -307Q145 -235 0 -184Z M0 -202Q-72 -225 0 -299Q72 -225 0 -202Z',1.25);
          oval(0,-311,4,4,0,p.gem);
        });
        for(const r of [168,179,315,322])oval(512,492,r,r,1.5);
        at(512,492,0,.85,butterfly);
      }else detail.reverseArt(pattern);
      line(title||'幻彩卡片',918,78,767);
      path('M275 998H474M550 998H749M500 998L512 986L524 998L512 1010Z',2);
      const rows=[];
      c.font=font(40);
      for(const raw of layout.caption.split('\n')){
        let value='';
        for(const ch of raw){
          if(c.measureText(value+ch).width>780){rows.push(value);value=''}
          value+=ch;
        }
        rows.push(value);
      }
      const step=Math.min(61,365/rows.length);
      rows.forEach((value,i)=>line(value,1208+(i-(rows.length-1)/2)*step,Math.min(40,step*.84),794,'#f8f1ed'));
      if(pattern==='butterfly'&&!CardDesign.frames[layout.frame]&&!CardDesign.palettes[layout.palette])at(512,1422,0,.28,butterfly);
      else detail.tail(pattern,!layout.caption.trim());
    }
    c.restore();
  }
  function sample(surface,layout,reverse){
    const aspect=reverse?1:1.6;
    surface.width=reverse?144:192;surface.height=surface.width/aspect;
    paint(surface,{...layout,title:'',caption:''},null,reverse,reverse?[152,127,720,720]:[0,0,288,180]);
  }
  function offline(layout,front,reverse){
    // Only rasterized canvases are embedded. Neither the prompt nor any local paths enter the file.
    const titleNode=document.createElement('span');
    titleNode.textContent=layout.title||'未题名';
    const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>幻彩卡片 · ${titleNode.innerHTML}</title>
<style>
*{box-sizing:border-box}body{margin:0;display:grid;place-items:center;min-height:100vh;min-height:100svh;font:14px "Microsoft YaHei",sans-serif}
main{width:100%;text-align:center}#card-host{margin:auto}
:root{color-scheme:dark}
body{background:radial-gradient(ellipse at 22% 10%,#1a304a99,transparent 57%),radial-gradient(ellipse at 88% 80%,#40253880,transparent 60%),#080a15;color:#ece5dc;overflow-x:hidden}
main{padding:15px 0}
h1{display:flex;gap:15px;align-items:center;justify-content:center;font:normal 15px/20px SimSun,serif;letter-spacing:.44em;text-indent:.44em;margin:0 0 22px}
h1:before,h1:after{content:"";width:52px;height:1px;background:linear-gradient(90deg,transparent,#dfc593)}
h1:after{transform:rotate(180deg)}
#card-host{width:min(86vw,calc((100svh - 180px)*.664),820px)}
footer{margin:24px auto 0;display:grid;grid-template-columns:auto auto auto auto;gap:10px 8px;justify-content:center;align-items:stretch;width:fit-content;max-width:100%}
button,select{color:#ede6db;background:#ffffff09;border:1px solid #e9ebff38;border-radius:22px;line-height:1.15;font:13px "Microsoft YaHei UI",sans-serif;cursor:pointer;padding:8px 14px}
button:hover,select:hover{background:#e4efff19}
[aria-pressed="true"]{border-color:#ffdc9b8c;color:#ffdda7;background:#ffe5b411}
footer span{grid-column:1/-1;grid-row:2;color:#b7c2da;font-size:12px;letter-spacing:.04em;display:flex;align-items:center;justify-content:center;gap:10px}
#auto{padding:4px 10px;font-size:12px;color:#ecd5a2}
#auto[aria-pressed=true]{color:#fff1cf;background:#ffe5b41f}
#picker{display:flex;background:#07091677;border:1px solid #e9ebff38;border-radius:22px;overflow:hidden}
#picker>*{border:none;border-radius:0;padding:7px 9px}
#picker button{font:18px/1 Georgia,serif;color:#ffdda7}
select{appearance:none;text-align:center;text-align-last:center}
option,optgroup{background:#191932;color:#ece5de}
:focus-visible{outline:2px solid #9fe2ff;outline-offset:-2px}
@media(max-width:400px){footer{gap:10px 5px}button{padding:8px 9px}#picker>*{padding:7px 6px}}
@media(max-width:330px){button,select{font-size:12px}button{padding:7px}}
@media(max-height:530px){h1,footer small{display:none}footer{margin-top:12px;gap:5px}#card-host{width:min(76vw,calc((100svh - 110px)*.66))}main{padding:8px 0}}
footer small{font:inherit}</style>
<main><h1>幻彩卡片</h1><div id="card-host"></div>
<footer><button id="reverse">翻面</button><button id="reset">回正</button><button id="foil" aria-pressed="false">光效</button>
<div id="picker"><button id="prev" aria-label="上一种光效">‹</button><select id="effect" aria-label="切换光效"></select><button id="next" aria-label="下一种光效">›</button></div>
<span><small>拖动旋转，点击 ‹ › 切换光效</small><button id="auto" aria-pressed="false" title="每 5 秒切换一次光效">自动切换</button></span></footer></main>
<script>
${paintCardMotion.toString()}
${applyCardFinish.toString()}
${mountFoilCard.toString()}
const a=new Image(),b=new Image();a.alt='卡片正面';b.alt='卡片背面';
a.src='${front.toDataURL()}';b.src='${reverse.toDataURL()}';
let lit=${JSON.stringify(layout.foil&&layout.intensity>0)};
const card=mountFoilCard(document.getElementById('card-host'),a,b,lit,${JSON.stringify(layout.effect)},${layout.intensity||100},${JSON.stringify(CardArt.scheme(layout).gem)});
document.getElementById('reverse').onclick=()=>card.flip();
document.getElementById('reset').onclick=()=>card.reset();
const button=document.getElementById('foil'),picker=document.getElementById('effect');
const names=${JSON.stringify(CardDesign.effects)};
for(const [name,keys] of Object.entries(${JSON.stringify(CardDesign.effectGroups)})){
  const group=document.createElement('optgroup');group.label=name;
  for(const key of keys)group.append(new Option(names[key],key));
  picker.append(group);
}
picker.value=${JSON.stringify(layout.effect)};
function setLight(value){
  lit=value;card.foil(lit);button.setAttribute('aria-pressed',String(lit));
}
const cycle=document.getElementById('auto');
let timer=0;
function autoplay(on){
  clearInterval(timer);timer=0;
  cycle.setAttribute('aria-pressed',String(on));
  cycle.textContent=on?'停止切换':'自动切换';
  if(on){
    if(!lit)setLight(true);
    timer=setInterval(()=>{if(!document.hidden)change(1,true)},5000);
  }
}
cycle.onclick=()=>autoplay(!timer);
window.addEventListener('pagehide',()=>autoplay(false));
function change(step,automatic=false){
  if(!automatic)autoplay(false);
  const n=picker.options.length;
  picker.selectedIndex=(picker.selectedIndex+step+n)%n;
  card.lighting(picker.value,${layout.intensity||100},${JSON.stringify(CardArt.scheme(layout).gem)});
  setLight(true);
}
button.setAttribute('aria-pressed',String(lit));
button.onclick=()=>{autoplay(false);setLight(!lit)};
picker.onchange=()=>change(0);
document.getElementById('prev').onclick=()=>change(-1);
document.getElementById('next').onclick=()=>change(1);
<\/script></html>`;
    return new Blob([page],{type:'text/html;charset=utf-8'});
  }
  return {canvas,paint,frames,scheme,sample,offline};
})();
