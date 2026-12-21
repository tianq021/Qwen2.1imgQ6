'use strict';

// Pure drawing routine shared by the editor, thumbnails and offline viewer.
// Positions use a 400 x 600 artboard. Seeded offsets keep the two faces in sync.
function paintCardMotion(c,kind,t,u,v,tint,trail=null){
  const {sin,cos,PI}=Math,tau=PI*2;
  const frac=x=>x-Math.floor(x);
  const rnd=n=>frac(sin(n*78.233+2.17)*43758.5453);
  const edge=(n,w)=>n%2?400-w:w;
  const aimX=200+u*187,aimY=300+v*283;
  c.save();
  c.lineCap='round';c.lineJoin='round';
  function dot(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();
  }
  function glow(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function star(x,y,r,color){
    glow(x,y,2*r,color+'68');
    c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x,y,x+r*.76,y);
    c.quadraticCurveTo(x,y,x,y+r);c.quadraticCurveTo(x,y,x-r*.76,y);
    c.quadraticCurveTo(x,y,x,y-r);c.fillStyle=color;c.fill();
    dot(x,y,.23*r,'#fff');
  }
  function stroke(color,width=1){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  function falling(n){
    const snow=kind==='snow',maple=kind==='maple';
    const depth=rnd(n+7),phase=t*(.7+depth*.48)+n*1.73;
    const y=680*frac(rnd(n)+t*(.036+depth*.045)*(snow?.79:1))-40;
    const x=edge(n,26+rnd(n+91)*65)+sin(phase)*32+u*depth*18;
    const r=(snow?2:6)+depth*(maple?10:7);
    c.save();c.translate(x,y+v*9);c.rotate(snow?phase*.32:phase*.87+sin(phase)*.7);
    c.scale(r*(snow?1:.3+.7*Math.abs(cos(phase*.88))),r);
    c.globalAlpha=.44+.53*depth;
    if(snow){
      if(depth<.52){dot(0,0,.36,'#effbff');glow(0,0,1.5,'#98dfffaa')}
      else{
        glow(0,0,1.7,'#73d8ff99');c.beginPath();
        for(let a=0;a<6;a++){
          c.rotate(PI/3);c.moveTo(0,0);c.lineTo(0,1);
          c.moveTo(-.26,.78);c.lineTo(0,.53);c.lineTo(.26,.78);
        }
        stroke('#e4fcff',.124);
      }
    }else{
      const g=c.createLinearGradient(-.8,-.6,.6,.94);
      g.addColorStop(0,maple?'#ffe18f':'#fff6fa');g.addColorStop(.6,maple?'#ff7631':'#ffa9cf');
      g.addColorStop(1,maple?'#ae1935':'#d34b8c');
      c.fillStyle=g;c.beginPath();
      if(maple){
        c.moveTo(0,.52);
        for(const [a,b] of [[-.69,.51],[-.4,.23],[-.99,-.1],[-.45,-.1],[-.6,-.79],[-.15,-.42],[0,-1.19],[.15,-.42],[.6,-.79],[.45,-.1],[.99,-.1],[.4,.23],[.69,.51]])c.lineTo(a,b);
        c.closePath();c.fill();c.beginPath();c.moveTo(.1,.94);c.lineTo(0,.38);c.lineTo(0,-.85);
        for(const sign of [-1,1]){c.moveTo(0,.38);c.lineTo(.45*sign,-.45)}
        stroke('#ffe496b3',.052);
      }else{
        c.moveTo(0,1);c.bezierCurveTo(-1.18,.24,-.69,-1.25,-.17,-.9);
        c.lineTo(.01,-.63);c.quadraticCurveTo(.26,-1.14,.55,-.68);
        c.quadraticCurveTo(.95,.14,0,1);c.fill();
        c.beginPath();c.moveTo(0,.9);c.quadraticCurveTo(-.21,.03,.04,-.41);stroke('#fff6f99c',.064);
      }
    }
    c.restore();
  }
  function butterfly(n){
    const phase=t*(1.02+.4*rnd(n))+n;
    const x=edge(n,47+27*cos(phase*.73)+18*sin(phase))+u*17;
    const y=680*frac(n*.382-t*.042)-40+15*sin(phase)+v*14;
    const r=10+8*rnd(n+8);
    c.save();c.translate(x,y);c.rotate(.5*cos(phase*.73));c.scale(r,r);
    glow(0,0,2.2,'#5d96ffa3');
    for(const sign of [-1,1]){
      c.save();c.scale(sign*(.18+.82*Math.abs(cos(phase*3.6))),1);
      const g=c.createLinearGradient(0,-1,.66,.75);
      g.addColorStop(0,'#faffff');g.addColorStop(.38,'#78e4ff');g.addColorStop(.64,'#5279eb');g.addColorStop(1,'#d8a4fe');
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(.44,-.89,1.54,-1.34,1.24,-.59);
      c.quadraticCurveTo(1.08,-.03,.77,.06);c.bezierCurveTo(1.13,.66,.21,1.24,0,.18);
      c.closePath();c.fillStyle=g;c.fill();stroke('#e9f8ff',.055);
      c.beginPath();c.moveTo(0,.02);c.lineTo(.77,.06);c.moveTo(0,0);c.lineTo(.95,-.67);
      c.moveTo(0,.12);c.lineTo(.52,.66);stroke('#21256c99',.063);
      dot(.88,-.3,.105,'#fff');dot(.59,.32,.079,'#fff');
      c.restore();
    }
    c.beginPath();c.moveTo(0,-.32);c.lineTo(0,.41);stroke('#333171',.12);
    c.restore();
  }
  function at(x,y,angle,size,paint){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);paint();c.restore();
  }
  function shape(path,fill,line,width=1){
    const p=new Path2D(path);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke(p)}
  }
  function wash(x0,y0,x1,y1,...colors){
    const g=c.createLinearGradient(x0,y0,x1,y1);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
    return g;
  }
  function ring(x,y,r,color,width=1){
    c.beginPath();c.arc(x,y,r,0,tau);stroke(color,width);
  }
  function sparkles(color,count,spread=90){
    for(let i=0;i<count;i++){
      const f=frac(i*.618-t*.033);
      const x=edge(i,12+rnd(7+i)*spread)+sin(t+i)*9+u*12;
      star(x,600*f,1.9+1.5*sin(i+t*2),color);
    }
  }
  function heart(){
    shape('M0 13 C-5 7 -20 -1 -12 -10 Q-6 -15 0 -8 Q6 -15 12 -10 C20 -1 5 7 0 13Z',
      wash(-6,-12,7,14,'#fff6fd','#ff74b3','#cc164f'),'#ffdfe9',.85);
    shape('M-10 -5 Q-9 -9 -5 -8',null,'#fff',2.4);
  }
  function carp(phase,warm){
    // The wave grows from head to tail. Fins attach at the moving spine.
    const spine=y=>.006*(y+18)**2*sin(phase-y*.068);
    const color=warm?'#ff8c3d':'#7ccfff';
    const x=spine(25),f=spine(39);
    glow(0,0,48,color+'58');
    at(x,25,(x-f)*.067,1,()=>{
      shape('M0 -2 Q-17 4 -16 24 Q-4 21 0 10 Q5 22 17 24 Q17 4 0 -2Z',
        wash(0,0,0,24,color,'#fff8dfad'),'#fff1cfcc',.8);
      for(const j of [-1,1])shape('M0 1 Q'+j*10+' 8 '+j*12+' 19',null,'#fff7e7ed',.7);
    });
    for(const j of [-1,1]){
      at(j*6,-6,-j*(.1+.25*cos(phase)),1,()=>{
        c.scale(j,1);shape('M0 0 Q17 0 15 16 Q5 16 0 8Z',color+'ab','#fff2d7');
      });
    }
    const side=(i,j)=>[spine(i)+j*(2+8.7*Math.sin(PI*(i+24)/50)**.69*(1-(i+24)/65)),i];
    c.beginPath();c.moveTo(0,-25);
    for(let i=-24;i<=25;i++)c.lineTo(...side(i,1));
    for(let i=25;i>=-24;i--)c.lineTo(...side(i,-1));
    c.closePath();c.fillStyle=wash(-9,0,10,0,color,'#fff9e7','#fff7de',color);c.fill();stroke('#ffe8b8',.85);
    c.save();c.clip();
    for(const [a,b,r] of [[-1,-18,5.5],[5,-7,6],[-2,2,6.4],[2,14,3.8]])dot(a+spine(b),b,r,warm?'#ed5025':'#4174d4');
    for(let i=-11;i<18;i+=5)for(const j of [-4,0,4]){
      c.beginPath();c.arc(spine(i)+j,i,2.3,0,PI);stroke('#fffce990',.65);
    }
    c.restore();
    for(const j of [-1,1])dot(j*5.7,-17,1.3,'#273047');
  }
  switch(kind){
    case 'teatime':
      for(const j of [-1,1])at(200+j*142+u*6,551+v*6,0,1,()=>{
        for(let i=0;i<3;i++){
          c.beginPath();
          for(let k=0;k<29;k++){
            const x=-18+i*16+9*sin(.29*k-t*1.8+i)+.05*u*k*k;
            c.lineTo(x,-16-k*4);
          }
          stroke(wash(0,-120,0,-14,'#fff5dc00','#ffd9daaa','#fff4d730'),2.7);
        }
        c.scale(-j,1);
        shape('M23 -17C60 -31 45 13 23 4',null,'#ffe2a8',4);
        shape('M-27 -20H27Q26 13 0 13Q-26 13 -27 -20Z M-35 13Q0 22 35 13Z',
          wash(-26,0,26,5,'#ffaeb6','#fffdda','#f7b06a'),'#ffefbb',1.4);
        c.beginPath();c.ellipse(0,-19,26,5,0,0,tau);c.fillStyle='#95422f';c.fill();stroke('#fff5df',1.7);
        at(0,-4,0,.45,heart);
        for(let i=0;i<4;i++){
          const f=frac(i*.25+t*.17);
          at(16*sin(8*f+j),-28-139*f,.36*cos(9*f),.65*sin(f*PI),heart);
        }
      });
      sparkles('#ffeab4',24);break;
    case 'potion':
      for(let i=0;i<7;i++){
        const x=edge(i,54+sin(i+t)*8)+u*12,y=90+Math.floor(i/2)*142+(i%2)*52+v*12;
        at(x,y,.16*sin(t+i),.8+.18*cos(i),()=>{
          const ink=i%2?'#7cfcdc':'#ee90ff';
          glow(0,5,55,ink+'65');
          shape('M-9 -26V-10 A23 23 0 1 0 9 -10V-26Z','#3e286094','#ffebff',1.6);
          shape('M-11 -32H11V-23H-11Z','#d89b6c','#fff6c5');
          const h=6*sin(t*2+i);
          shape('M-21 5Q-10 '+(5+h)+' 0 5T21 5A21.5 21.5 0 0 1 -21 5Z',wash(0,0,0,30,'#fffafb',ink,'#4841ea'));
          shape('M-17 3L-14 -2M-12 -21H12',null,'#ffffff',2);
          for(let j=0;j<5;j++){
            const f=frac(j*.2+t*.34+i*.17);
            const xx=sin(11*f+j)*13,yy=-37-f*61;
            ring(xx,yy,1+4*sin(f*PI),ink,1.3);dot(xx-1,yy-1,1,'#fff');
          }
        });
      }
      break;
    case 'swans':
      for(const side of [-1,1]){
        const x=200+side*(43+54*(.5+.5*cos(t*.75)))+u*28,y=537+sin(t*1.7+side)*3+v*6;
        for(let k=0;k<4;k++){
          const f=frac(k*.25+.38*t);
          c.beginPath();c.ellipse(x,y+6+f*8,40+f*44,4+f*6,0,0,tau);
          stroke('rgba(157,237,255,'+(1-f)+')',1.3);
        }
        at(x,y,0,1,()=>{
          c.scale(side,1);glow(0,0,62,'#8cbdff64');
          shape('M-27 -38L-43 -32L-30 -31Z','#ffac5d','#ffeebd');
          shape('M-34 -34C-30 -62 5 -43 -15 -20Q-25 -7 -10 -11L34 -14Q20 11 -16 2C-44 -10 -5 -33 -20 -40Q-27 -44 -28 -33Z','#f6f6ff','#bdeeff');
          dot(-28,-39,1.5,'#393362');
          for(let j=0;j<4;j++)at(-9,-6,.19*j+.08*sin(t*1.9),1-j*.11,()=>{
            shape('M0 0Q-6 -15 16 -19Q42 -23 47 -36Q46 2 0 0Z',wash(15,-27,9,0,'#fff','#a4dbff'),'#f5ffff');
          });
        });
      }
      sparkles('#b9faff',14);break;
    case 'planes':
      for(let i=0;i<5;i++){
        const pos=f=>[edge(i,48+31*sin(11*f+i))+u*24,690*(1-f)-45+v*22];
        const f=frac(t*.093+i/5),[x,y]=pos(f);
        c.beginPath();for(let k=0;k<19;k++)c.lineTo(...pos(f-k*.009));
        c.setLineDash([5,5]);stroke('#fff4c5ca',1.6);c.setLineDash([]);
        at(x,y,(i%2?-1:1)*.5*cos(11*f+i),.87+i*.053,()=>{
          shape('M0 -29L-21 16L-4 10L6 20L21 16Z','#fff0cd','#fff');
          shape('M0 -29L-4 10L6 20L3 9Z','#65adf5','#ccefff');
          shape('M0 -29L3 9L21 16Z','#f8a285','#fff6e2');
        });
      }
      break;
    case 'spores':
      for(let i=0;i<52;i++){
        const f=frac(rnd(i)+t*(.045+.03*rnd(i+3))),r=.8+1.9*sin(PI*f);
        const x=edge(i,12+68*rnd(40+i)+sin(i+8*f)*23)+u*21,y=571-f*564+v*8;
        glow(x,y,r*5,'#6efdca70');dot(x,y,r,'#ceffba');
      }
      for(let i=0;i<6;i++)at(edge(i,34+Math.floor(i/2)*31),567+12*sin(i*4),sin(t+i)*.11,.56+.52*rnd(i),()=>{
        glow(0,-36,67,'#56ffde8a');
        shape('M-10 9Q0 -16 -6 -34H7Q3 -14 10 9Z','#fff5b3','#fff');
        shape('M-33 -32Q0 -91 33 -32Q0 -16 -33 -32Z',wash(0,-64,0,-24,'#f4ffae',i%2?'#42efc5':'#ac6eff','#1d3871'),'#ccffda',1.4);
        for(const x of [-16,-5,7,19])dot(x,-40-5*sin(x),2.5,'#ecffff');
      });
      break;
    case 'bells':
      for(let i=0;i<4;i++)at(edge(i,55+i%2*10),-4,.18*sin(t*1.8+i)+u*.13,i>1?.72:1,()=>{
        const y=i>1?234:80;
        shape('M0 0V'+y,null,'#ff9186',2);
        at(0,y,0,1,()=>{
          for(const s of [-1,1])at(0,-22,0,1,()=>{
            c.scale(s,1);
            shape('M0 0C37 -40 43 8 0 0Q10 18 27 25L35 15Q17 8 0 0Z','#d62f54','#ffce93',1.4);
          });
          glow(0,0,47,'#ffb32791');
          dot(0,0,20,wash(-17,-17,16,16,'#fffddb','#ffd950','#ab4016'));ring(0,0,20,'#ffee95');
          shape('M-21 -1Q0 -7 21 -1',null,'#fff1b6',4);
          dot(0,7,4,'#6e261d');shape('M0 7V19',null,'#863223',2);
          star(-9,-11,7,'#fffccc');
          for(let k=0;k<3;k++){
            const f=frac(.6*t+k/3);
            c.beginPath();c.arc(0,0,25+20*f,.46,2.67);stroke('rgba(255,232,134,'+(1-f)+')',1.8);
          }
        });
      });
      sparkles('#fffab4',22);break;
    case 'seeds':
      for(let i=0;i<21;i++){
        const f=frac(.048*t*(1+rnd(i)*.72)+i*.618);
        const x=edge(i,49+32*sin(i+f*9))+u*26,y=639-680*f+v*17;
        at(x,y,.84*sin(t+i)+u*.6,.52+.48*rnd(i+31),()=>{
          glow(0,0,24,'#fffed989');
          shape('M0 0Q-3 10 4 25',null,'#fdffe3',1.3);
          shape('M3 21L6 27',null,'#e7b460',3.1);
          for(let k=-7;k<=7;k++)at(0,0,k*.21,1,()=>{
            shape('M0 0L0 -16',null,'#f5fffada',.87);dot(0,-16,1.2,'#fffbdc');
          });
        });
      }
      break;
    case 'confetti':
      for(let i=0;i<56;i++){
        const f=frac(rnd(i)+t*(.07+rnd(i+31)*.076)),angle=t*2+i;
        const x=edge(i,rnd(i+13)*104)+22*sin(angle)+u*25;
        at(x,700*f-50+v*16,angle*.52,.64+.46*rnd(i+11),()=>{
          const ink=['#ff568a','#fff07a','#a28bff','#5bffef','#ffa653'][i%5];
          c.scale(.55+.45*cos(t*4+i),1);
          if(i%4)shape('M-5 -8H5V8H-5Z',ink,'#ffffff60');
          else for(let k=-2;k<=2;k++)at(0,k*12,0,1,()=>{
            c.scale(k%2?-1:1,1);
            shape('M-6 -6Q9 -4 6 6',null,k%2?'#fff5bf':ink,4.8);
          });
        });
      }
      break;
    case 'balloons':
      for(let i=0;i<6;i++){
        const f=frac(t*.04+i/6);
        const x=edge(i,53+16*cos(t+i))+u*22,y=674-760*f+v*10;
        at(x,y,.12*sin(t+i),.69+.36*rnd(i+7),()=>{
          const ink=['#ff607e','#695ffa','#0ed7de'][i%3];
          glow(0,0,51,ink+'50');
          shape('M-18 21L-6 47H6L18 21M0 20V46',null,'#ffdbb3',1.25);
          for(let k=0;k<3;k++)at(0,0,0,1,()=>{
            c.scale(1-.35*k,1);
            shape('M0 -35C-40 -35 -35 11 -9 28H9C35 11 40 -35 0 -35Z',k===1?'#fff5ba':wash(-27,0,17,0,'#fff7e8',ink),'#ffdfd1');
          });
          shape('M-9 41H9L7 52H-7Z','#a95839','#ffc78f');
        });
      }
      break;
    case 'train':{
      const x=466-960*frac(t*.09+.06)+u*16,y=540+v*9;
      shape('M0 '+(y+14)+'h400 M0 '+(y+19)+'h400',null,'#fed593',1.8);
      for(let i=0;i<20;i++)at(i*22-22*frac(t*.6),y+17,0,1,()=>shape('M0 -3V4',null,'#e8ac6b',3));
      at(x,y,0,1,()=>{
        for(let i=0;i<13;i++){
          const f=frac(i/13+t*.56);
          glow(16+f*134,-36-35*f+5*cos(8*f),5+21*f,'#ffe0c964');
        }
        shape('M1 -10L-99 -50V12Z',wash(-100,0,0,0,'#ffc55200','#fff3aa99'));
        shape('M0 0V-21H9V-34H23V-21H43V-36H76V1Z','#283248','#fdd7a5',1.4);
        shape('M48 -32H69V-18H48Z M0 -4H76', '#ffbf53','#fff4c3',1.6);
        glow(0,-10,24,'#ffbf33bd');star(0,-10,7,'#fff89c');
        for(let i=0;i<4;i++)at(80+i*83,0,0,1,()=>{
          shape('M0 1V-27Q2 -32 8 -32H70L78 -26V1Z','#502d40','#ffcc85',1.5);
          for(let j=0;j<5;j++){c.fillStyle=j%3?'#ffe699':'#ff964f';c.fillRect(5+j*14,-24,10,13)}
          shape('M0 -5H78',null,'#ffb457',2);
        });
        for(let j=0;j<15;j++)at(12+j*27,5,-t*7,1,()=>{
          dot(0,0,8,'#393a4a');ring(0,0,8,'#eeaf6f',1.6);
          shape('M0 -6V6 M-6 0H6',null,'#ffd491');
        });
      });break;
    }
    case 'clouds':
      for(let i=0;i<8;i++){
        const x=edge(i,31+24*cos(t*.56+i)),y=64+65*i+sin(t+i)*9;
        at(x+u*17,y+v*14,0,.62+.4*rnd(i),()=>{
          c.scale(i%2?-1:1,1);
          shape('M-86 19Q-68 8 -52 10Q-47 -18 -23 -12C-11 -47 30 -45 30 -18Q65 -20 60 10Q90 6 109 18Z',
            wash(0,-40,0,20,'#fff2adac','#ff9e6433'),'#ffd88e',1.6);
          shape('M-66 25H64 M-14 14C-42 -18 18 -42 21 -13C24 7 -6 7 1 -8Q5 -13 10 -7 M28 7Q41 14 49 0 M-34 30H19',null,'#fff4c8',1.75);
          star(35,-23,6+3*sin(i+t*2),'#fff6bb');
        });
      }
      break;
    case 'shoal':
      for(let i=0;i<3;i++){
        const f=frac(t*.063+i/3);
        const x=edge(i,74+17*sin(t+i))+u*19,y=690-830*f+v*18;
        for(let j=0;j<10;j++){
          const a=t*5+j*2.3,k=Math.floor(Math.sqrt(j));
          at(x+(j-k*k-k)*13+9*cos(j+t),y+k*24+12*sin(j),.36*cos(t+i)+.22*sin(a),1.18-k*.15,()=>{
            const tail=4*sin(a);
            shape('M0 -17Q-12 -3 0 11Q12 -3 0 -17Z',wash(-5,0,5,0,'#346ce7','#efffff','#78eaff'),'#c7fcff',.8);
            shape('M0 8l'+(tail-7)+' 10l7 -3l7 3Z','#80f3ff','#d3fffa',.7);
            dot(1,-10,1.4,'#132664');
          });
        }
      }
      break;
    case 'pulse':
      for(let i=0;i<14;i++){
        const x=edge(i,17+10*(i%6)),y=(i%7)*96-68+v*16;
        at(x+u*12,y,0,1,()=>{
          c.scale(i%2?-1:1,1);
          const ink=i%3?'#5efaff':'#dd92ff';
          const track=new Path2D('M0 0V43L29 72V148L13 164V195');
          c.lineWidth=1.2;c.strokeStyle=ink+'99';c.stroke(track);
          for(const [a,b] of [[0,0],[13,195]])ring(a,b,3.2,ink);
          const f=frac(t*(.39+.06*(i%3))+i*.234);
          c.lineWidth=2.8;c.strokeStyle=ink;c.setLineDash([22,210]);
          c.lineDashOffset=-214*f;c.stroke(track);
          const d=f*214;
          const [a,b]=d<43?[0,d]:d<84?[(d-43)*.707,43+(d-43)*.707]:d<160?[29,72+d-84]:d<183?[29-(d-160)*.707,148+(d-160)*.707]:[13,164+d-183];
          glow(a,b,14,ink+'db');dot(a,b,2.2,'#fff');
        });
      }
      break;
    case 'dunes':
      for(let i=0;i<4;i++){
        const hill=x=>537+i*16+v*12+(25-i*3)*sin(x*.015+i*1.83+t*.5+u*.6);
        c.beginPath();for(let x=-10;x<=410;x+=5)c.lineTo(x,hill(x));
        c.lineTo(410,610);c.lineTo(-10,610);c.closePath();
        c.fillStyle=wash(0,520+i*16,0,615,'#faca7594','#c9742970','#4716318e');c.fill();stroke('#ffda8ebb',1.6);
        for(let j=0;j<46;j++){
          const x=410*frac(j*.618+t*(.05+i*.01)),y=hill(x)-28*rnd(i*50+j)*(.5+.5*sin(4*x+i+t));
          if(j%11===0)star(x,y,3.5+2*sin(t*3+j),'#fff9af');
          else dot(x,y,.6+rnd(j),'#ffdf92');
        }
      }
      break;
    case 'warp':
      for(let i=0;i<120;i++){
        const a=i*2.4,f=frac(t*.42+rnd(i)),r=35+420*f*f;
        const x=200+u*109,y=300+v*156;
        const ink=['#7aebff','#ff97df','#9776ff','#fffdec'][i%4];
        c.globalAlpha=Math.min(.94,f*1.25);
        const endX=x+cos(a)*r,endY=y+sin(a)*r*1.28;
        c.beginPath();c.moveTo(x+cos(a)*r*(1-f*.39),y+sin(a)*r*(1-f*.39)*1.28);
        c.lineTo(endX,endY);stroke(ink,3.2*f+.35);dot(endX,endY,1.8*f,'#fff');
      }
      break;
    case 'skyline':
      for(let layer=0;layer<2;layer++){
        const w=21+layer*9;
        for(let i=-2;i<23;i++){
          const id=i+layer*36,h=(23+58*rnd(id))*(1-.43*layer),x=i*w+(u*19+cos(t*.32)*13)*(1+layer);
          const ink=['#ff67b7','#a18fff','#68ffff'][Math.abs(id)%3];
          at(x,582-h,0,1,()=>{
            c.fillStyle=layer?'#121842eb':'#1f286899';c.fillRect(0,0,w-1,h+18);
            shape('M0 '+h+'V0H'+(w-1)+'V'+h,null,ink,1.4);
            if(i%3===0){
              shape('M9 0V-13',null,ink);glow(9,-13,8,ink+'d2');dot(9,-13,2,'#fff');
            }
            for(let row=0;row<h-9;row+=9)for(let j=5;j<w-4;j+=7){
              c.fillStyle=sin(j+row+id+t*2)>.1?ink:'#66669944';c.fillRect(j,row+5,3,5);
            }
            for(let k=0;k<5;k++){
              c.fillStyle=ink+'80';c.fillRect(4+5*sin(t*2+k),h+4*k,w*.68,2);
            }
          });
        }
      }
      for(let j=0;j<34;j++){
        const x=edge(j,15+73*rnd(j)),y=frac(j*.618+t*.55)*560;
        c.beginPath();c.moveTo(x,y);c.lineTo(x-4,y+12);stroke('#b3e1ff72');
      }
      break;
    case 'wand':{
      // The live viewer supplies the last pointer positions. Thumbnails use a sample arc.
      const points=trail||Array.from({length:20},(_,i)=>[aimX+(i-19)*5,aimY+19*sin(i*.33),t-(19-i)*.036]);
      for(let j=1;j<points.length;j++){
        const [a,b]=points[j-1],[x,y,when]=points[j],age=t-when;
        const f=Math.max(0,1-age/.78),ink=j%2?tint:'#ffbfff';
        c.globalAlpha=f;
        c.beginPath();c.moveTo(a,b);c.lineTo(x,y);stroke(ink+'77',10*f);stroke('#fff9fb',1.8*f);
        const seed=Math.floor(when*24);
        star(x+32*age*cos(seed),y+55*age*age+32*age*sin(seed),1+f*(4+3*sin(seed)),ink);
      }
      c.globalAlpha=1;
      at(aimX,aimY,t*.72,1,()=>{
        glow(0,0,42,tint+'aa');star(0,0,17,'#fff7a9');
        for(let i=0;i<5;i++){
          const a=i*tau/5,r=22+5*cos(i+t*2);
          star(cos(a)*r,sin(a)*r,4+sin(i+t*4),'#fff5da');
        }
      });
      break;
    }
    case 'peek':
      for(const side of [-1,1]){
        const x=200+side*143,y=537+12*(1+sin(t*1.22+side*1.6))+v*4;
        at(x,y,.09*sin(t+side),1,()=>{
          const fur=side===1?'#414363':'#ffcd88';
          shape('M-38 -9L-35 -46L-14 -30Q0 -34 14 -30L35 -46L38 -9C56 38 -56 38 -38 -9Z',fur,'#ffe9c2',1.6);
          for(const j of [-1,1])at(0,0,0,1,()=>{
            c.scale(j,1);
            shape('M19 -28L32 -39L33 -19Z','#ff9aa3');
            const blink=1-.95*Math.pow(Math.max(0,cos(1.65*t+side)),120);
            at(16,-6,0,1,()=>{
              c.scale(1,blink);dot(0,0,8,'#fff5da');
              const a=Math.atan2(aimY-y+6,j*(aimX-x)-16);
              dot(3*cos(a),3*sin(a),5.4,'#292344');dot(3*cos(a)-1,3*sin(a)-2,1.9,'#fff');
            });
            shape('M0 4Q4 12 9 5 M25 4L44 0 M25 8L43 11',null,side===1?'#fff6dc':'#683442',1.3);
            shape('M8 31Q8 15 20 15Q32 15 32 31Z',fur,'#fff0d4',1.5);
          });
          shape('M-4 0H4L0 5Z','#ea7188','#ffaf99');
        });
      }
      sparkles('#ffe298',12,48);break;
    case 'sigil':
      for(const [x,y,r,dir] of [[54,77,61,1],[345,523,65,-1],[342,58,29,-1],[51,537,33,1]]){
        at(x+u*9,y+v*9,t*.21*dir,r/60,()=>{
          const ink=dir>0?'#96eeff':'#ffe09f';
          glow(0,0,76,dir>0?'#425bf783':'#ba69ff70');
          for(const d of [20,25,40,50,55,59])ring(0,0,d,ink+'e0',d===50?1.5:.78);
          for(let j=0;j<30;j++){
            c.rotate(tau/30);
            shape(j%3?'M0 52 V55':'M-2 53 L0 50 2 53 0 56Z',j%3?null:ink,ink,.86);
          }
          c.rotate(-t*.59*dir);
          for(let j=0;j<6;j++){
            c.rotate(tau/6);shape('M0 -47 L40 23 H-40Z',null,ink+'bd',.79);
            star(0,-46,4+sin(t*2+j),ink);
          }
          for(let j=0;j<8;j++){
            c.rotate(PI/4);shape('M0 -19 Q7 -12 0 0 Q-7 -12 0 -19Z',null,ink,.94);
          }
          star(0,0,12+sin(t*1.6)*4,'#fffce1');
        });
      }
      sparkles('#f6ddff',19,46);
      break;
    case 'thunder':
      // Smooth travelling discharges with fixed, branching paths and no flash frames.
      for(let i=0;i<2;i++){
        const pts=[];
        for(let j=0;j<=42;j++){
          const wave=sin(t*1.65-j*.39+i*2);
          pts.push([edge(i,49+19*wave+33*(rnd(j+56*i)-.5))+u*11,j*14.5]);
        }
        for(let j=0;j<42;j++){
          const [x,y]=pts[j],pulse=.5+.5*cos(t*2.9-j*.31+i*PI);
          c.globalAlpha=.25+.72*pulse;
          c.beginPath();c.moveTo(x,y);c.lineTo(...pts[j+1]);
          if(j%5===2){
            c.moveTo(x,y);
            for(let k=1;k<=6;k++)c.lineTo(x+(i?-1:1)*(5*k+11*rnd(j*10+k)),y+k*6);
          }
          stroke('#7044fc25',16);stroke('#7b4af561',7);stroke('#bc8dff9a',3.4);stroke('#e9faff',1.1);
          if(j%9===3)glow(x,y,20,'#ba92ffb8');
        }
      }
      break;
    case 'clockwork':
      for(let i=0;i<2;i++){
        at(edge(i,49)+6*u,i?532:64,i?PI:0,1,()=>{
          for(const [x,y,r,d] of [[0,0,42,1],[54,-20,21,-1],[-14,60,26,-1],[21,54,13,1]]){
            at(x,y,t*d*6/r,r/36,()=>{
              const brass=wash(-19,-34,22,31,'#b8712b','#fff4b1','#ae733d','#ffdf84');
              for(let j=0;j<16;j++){
                c.rotate(tau/16);c.fillStyle=brass;c.fillRect(-3,31,6,6);
              }
              ring(0,0,30,brass,5);ring(0,0,25,'#f9dea5',1);
              for(let j=0;j<6;j++){
                c.rotate(PI/3);shape('M0 5 V24',null,brass,3.4);
              }
              ring(0,0,7,brass,4);dot(0,0,3,'#ffe8a7');
            });
          }
          dot(0,0,30,'#21142ada');ring(0,0,28,'#efcc8c',1.6);
          for(let j=0;j<12;j++){
            c.rotate(PI/6);shape('M0 -22 V-25',null,'#ffdb8c',j%3?1:2.5);
          }
          at(0,0,t*.12,1,()=>shape('M0 3 V-15',null,'#fff3c5',2.3));
          at(0,0,t*.66,1,()=>shape('M0 5 V-23',null,'#f2bf70',1.5));
          dot(0,0,3.5,'#fff9ce');
        });
      }
      sparkles('#ffdc91',24);
      break;
    case 'aurora':
      for(let i=0;i<3;i++){
        c.save();
        if(i===2){c.translate(400,600);c.rotate(PI)}
        const color=['#2becc9','#6e86ff','#64dfff'][i];
        for(let j=-18;j<421;j+=3){
          const x=j+u*12,flow=j*.018+i*2+t*.7;
          const y=82+32*sin(flow)+22*cos(j*.036-t*.81)+v*18;
          const h=70+37*sin(j*.1+t)+45*rnd(j);
          const g=wash(x,y-h,x-13,y+20,color+'00',color+'49',color+'75','#d5ffc70a');
          c.globalAlpha=.52+.28*sin(j*.28+t*.98+i);
          c.beginPath();c.moveTo(x+25,y-h);c.quadraticCurveTo(x+11,y-42,x,y+21);stroke(g,4.3);
        }
        c.restore();
      }
      for(let i=0;i<57;i++){
        star(400*rnd(i),edge(i,rnd(i+72)*123)+(i%2?200:0),1.8+1.5*sin(t*2+i),'#d8ffff');
      }
      break;
    case 'flames':
      for(let i=0;i<3;i++){
        const g=wash(0,466+i*28,0,612,'#ff583100','#ff571cbb',i?'#ffec62':'#ff3d15','#fff5b6');
        for(let j=0;j<15;j++){
          const x=j*29-4,a=t*2.65+i*1.4+j*1.9;
          const h=(1-i*.23)*(73+27*cos(a)+58*Math.abs(x-200)/200);
          const sway=19*sin(a*.74)+u*23;
          c.beginPath();c.moveTo(x-27,610);
          c.bezierCurveTo(x-27,590,x+sway+10,608-.62*h,x+sway,610-h);
          c.bezierCurveTo(x+20+sway,610-h*.58,x-3,590,x+32,610);
          c.fillStyle=g;c.fill();
        }
      }
      for(let i=0;i<41;i++){
        const f=frac(t*(.22+.09*rnd(i))+i*.39);
        const x=393*rnd(i+8)+19*sin(t*2+i)+u*26,y=600-f*(100+155*rnd(i+42));
        c.globalAlpha=1-f;glow(x,y,10,'#ff8025ba');dot(x,y,1.84,'#ffec84');
      }
      break;
    case 'surf':
      for(let i=0;i<4;i++){
        const height=x=>515+i*19+v*14+17*sin(x*.025+i*1.5-t*1.4)+6*cos(x*.049+t*1.7+i)+2*sin(x*.19+t*2);
        c.beginPath();c.moveTo(-9,603);
        for(let x=-9;x<=411;x+=3)c.lineTo(x,height(x));
        c.lineTo(411,603);c.fillStyle=wash(0,477+i*18,0,604,'#d0fffeca','#33ced18f','#1056abaa');c.fill();
        stroke('#ddffffb0',1.8);
        for(let j=0;j<54;j++){
          const x=424*frac(j*.619+t*.04)-10;
          const y=height(x)+rnd(j)*9;
          dot(x,y,1.4+rnd(j+1)*2,'#e6ffffba');
          if(j%3===0)ring(x,y-24*sin(t*2+j)**2,2.6*rnd(j+6)+1,'#defbffbe',.91);
        }
      }
      for(let i=0;i<21;i++)star(frac(i*.69-t*.03)*423-11+u*9,530+rnd(i)*53,3.5+2*cos(t*2+i),'#d8ffff');
      break;
    case 'hearts':
      for(let i=0;i<17;i++){
        const f=frac(i*.39-t*(.047+.008*rnd(i))),beat=frac(t*.69+i*.18);
        const pulse=Math.exp(-250*(beat-.27)**2)+.74*Math.exp(-300*(beat-.49)**2);
        at(edge(i,55+27*cos(t+i*2))+u*15,652*f-26,.26*sin(t+i),(.5+.62*rnd(i))*(1+.32*pulse),()=>{
          glow(0,0,24,'#ff418a9e');heart();
          if(pulse>.38)star(12,-6,5*pulse,'#fff3ce');
        });
      }
      break;
    case 'roses':
      for(const side of [0,1]){
        const stem=y=>edge(side,28+12*cos(.026*y+sin(t*.56)*.7))+u*7;
        c.beginPath();
        for(let y=0;y<=600;y+=3)c.lineTo(stem(y),y);
        stroke('#b5c277b8',1.6);
        for(let i=0;i<12;i++){
          const y=16+i*51+side*13;
          at(stem(y),y,(i%2?.5:-.8)+.1*sin(i+t),1,()=>{
            if(side)c.scale(-1,1);
            shape('M0 0 Q8 -16 29 -6 Q20 7 0 0Z',wash(0,-8,20,6,'#67c9aa','#387557'),'#cde19e',.66);
            shape('M2 0 L23 -5',null,'#e5e392aa');
          });
          if(i%3!==1)continue;
          const open=.5+.5*sin(t*1.04+side+i*1.3);
          at(stem(y)+(side?-11:11),y,-.25+.5*open,.71+.29*open,()=>{
            glow(0,0,33,'#ff76a29c');dot(0,0,15,'#8e1747');
            for(let j=13;j>=0;j--){
              const r=j*(.76+.18*open);
              at(0,0,j*2.4,1,()=>{
                c.translate(0,r);
                const g=wash(0,-5,0,10,'#7e1440','#da285c',j>7?'#ffbec3':'#ff698c');
                shape('M-12 0 Q-8 13 2 9 Q14 7 11 -2 Q0 -8 -12 0Z',g,'#ffbcb99c',.76);
              });
            }
            star(12,-12,3+3*open,'#ffeec2');
          });
        }
      }
      break;
    case 'lanterns':
      for(let i=0;i<12;i++){
        const a=t*.69+i*1.63,y=702*frac(i*.618-t*(.035+.008*rnd(i)))-50;
        at(edge(i,55+27*cos(a))+u*16,y,.19*sin(a),.41+.63*rnd(i),()=>{
          glow(0,0,52,'#ff863aa6');
          shape('M-15 -18 Q0 -25 15 -18 Q22 -7 10 18 Q0 22 -10 18 Q-22 -7 -15 -18Z',
            wash(0,-21,0,19,'#bd272c','#fa6033','#ffb841','#fff5aa'),'#ffd07e');
          shape('M-7 -19 Q-10 -5 -5 19 M7 -19 Q10 -5 5 19 M-11 16 Q0 13 11 16',null,'#a42b365c');
          glow(0,12,18+sin(t*5+i)*4,'#fff582');dot(0,15,2.6,'#fffce2');
          star(0,-2,5,'#fff4c5');
        });
      }
      sparkles('#ffd588',43,128);
      break;
    case 'music':
      for(let i=0;i<2;i++){
        const lyre=x=>(i?535:66)+21*sin(.018*x+t*.84+i*PI)+v*13;
        for(let j=-2;j<=2;j++){
          c.beginPath();for(let x=0;x<=402;x+=3)c.lineTo(x,lyre(x)+j*6);
          stroke('#ffdda875',.96);
        }
        for(let j=0;j<7;j++){
          const x=470*frac(j/7+t*.048+i*.12)-35;
          const color=j%2?'#ffdc8e':'#f9edff';
          at(x,lyre(x)+sin(j*19+t)*10,.13*cos(t+j),.85+.14*cos(t+j),()=>{
            glow(0,0,24,color+'64');
            shape('M2 9 V-13',null,color,2.1);
            c.beginPath();c.ellipse(-3,9,6.4,4,-.43,0,tau);c.fillStyle=color;c.fill();
            if(j%2){
              shape('M2 -13 L17 -17 V-11 L2 -7Z',color);
              shape('M17 -13 V5',null,color,2);
              c.beginPath();c.ellipse(12,5,6,4,-.43,0,tau);c.fill();
            }else shape('M1 -13 Q15 -5 8 3 Q10 -3 1 -6Z',color);
          });
        }
      }
      sparkles('#ffe9b3',24);
      break;
    case 'letters':
      for(let i=0;i<7;i++){
        const f=frac(t*.21+i*.39),open=Math.min(1,Math.max(0,sin(tau*f)*3));
        const x=edge(i,51+21*sin(t+i*17))+u*10,y=710*frac(i*.43-t*.028)-44;
        at(x,y,.23*sin(t+i*4),.8+.27*rnd(i),()=>{
          const ink='#b56575';
          glow(0,0,39,'#ffc99c9c');
          shape('M-20 -11 L0 '+(-10-open*17)+' L20 -11 V14 H-20Z','#efa3b3','#ffeacf');
          c.fillStyle='#fffced';c.fillRect(-16,-10-11*open,32,19);
          c.fillStyle='#d59591';
          for(let j=0;j<2;j++)c.fillRect(-11,-6-11*open+4*j,19-4*j,1);
          shape('M-20 -11 L0 3 L20 -11 V14 H-20Z','#ffebcc',ink,.7);
          shape('M-20 14 L-3 1 Q0 -1 3 1 L20 14Z','#ffe6df',ink,.72);
          if(open<1)shape('M-20 -11 L0 '+(3-open*14)+' L20 -11Z','#fff7ea',ink,.7);
          at(0,2-36*open,0,.45+.16*open,heart);
          star(16,-11,3+2*open,'#fffcd7');
        });
      }
      break;
    case 'chimes':
      for(let i=0;i<4;i++){
        const a=.19*sin(t*1.55+i*2)+u*.21;
        const color=i%2?'#ffafc8':'#93eaff';
        at([43,94,313,361][i],-6,a*.48,i%3?.78:1,()=>{
          const h=[72,65,86,103][i];
          shape('M0 0 V'+h,null,'#ffdeaa',1.15);
          c.translate(0,h);glow(0,0,34,color+'80');
          shape('M-21 9 C-24 -31 24 -31 21 9 Q0 16 -21 9Z',
            wash(-20,-6,21,2,color+'9c','#ffffffa9',color+'31',color+'c9'),'#e8ffff',1.25);
          shape('M-20 9 Q0 4 20 9 M-15 -4 Q-14 -9 -8 -12',null,'#fff8ea',1.7);
          for(let j=0;j<5;j++)dot(-14+7*j,1+2*cos(j),1.8,color);
          at(0,0,1.7*a+.12*cos(t*2+i),1,()=>{
            shape('M0 3 V37',null,'#ffeabd');dot(0,16,4,'#ffdc82');
            const sway=8*sin(t*2+i);
            shape('M-7 35 H7 Q9 49 '+(7+sway)+' 76 h-14 Q-9 55 -7 35Z',wash(0,35,0,76,'#fff7f6',color,color+'90'),'#fff3e8',.75);
            star(0,46,4.6,'#ffffff');
          });
        });
      }
      sparkles('#bdffff',32);
      break;
    case 'paws':
      for(let i=0;i<24;i++){
        const k=i%12,s=i<12?1:-1,age=frac(t/5.4-k/12+(s<0?.49:0));
        if(age>.44)continue;
        const x=200-s*(143+sin(k*.81)*17+(i%2?13:-13))+u*10;
        const y=s===1?560-k*47:43+k*47;
        at(x,y,(s===1?0:PI)+.32*cos(i*.81),.94+.12*cos(age*21),()=>{
          c.globalAlpha=Math.min(1,age*40)*(1-(age/.44)**2);
          const ink=wash(0,-12,0,14,'#fffce8','#ffc89c','#ff86af');
          glow(0,0,23,'#ffbd7c9d');
          shape('M0 -3 C-6 -3 -14 9 -10 12 C-7 16 -4 12 0 12 C4 12 7 16 10 12 C14 9 6 -3 0 -3',ink,'#fff2e0');
          for(const j of [-1,1])for(const k of [0,1]){
            c.beginPath();c.ellipse(j*(4.4+7*k),-10+k*5,3.5,5,j*(.23+.36*k),0,tau);c.fillStyle=ink;c.fill();
          }
          if(age<.22)star(13,-11,6*sin(PI*age/.22),'#fff6b0');
        });
      }
      break;
    case 'koi':
      for(let i=0;i<4;i++){
        const a=t*.26+i*PI/2;
        const x=200+157*cos(a)+12*sin(t+i)+u*12;
        const y=300+251*sin(a)+v*19;
        at(x,y,Math.atan2(251*cos(a),-157*sin(a))+PI/2,.91+.2*cos(i*4),()=>carp(t*4+i,i!==1));
        for(let j=1;j<8;j++){
          const trail=a-.028*j;
          ring(200+157*cos(trail)+u*12+7*sin(t*2+j),300+251*sin(trail)+v*19,1+j*.42,'#acefff9f',.79);
        }
      }
      break;
    case 'jelly':
      for(let i=0;i<7;i++){
        const a=t*2.1+i*1.91,x=edge(i,52+sin(t*.65+i*2.34)*23)+u*11;
        const y=740*frac(i*.429-t*.036)-93+5*sin(a);
        at(x,y,.21*cos(a*.42),.63+.44*rnd(i),()=>{
          const color=i%3?'#74eeff':'#e3a2ff';
          glow(0,0,43,color+'80');
          for(let j=-4;j<=4;j++){
            const h=44+19*sin(j*5+i);
            c.beginPath();
            for(let k=0;k<=h;k+=2)c.lineTo(j*4.1+k*.19*sin(a-k*.16+j*.58),k+2);
            stroke(wash(0,0,0,h,color,'#fdfbffc9',color+'0d'),j%2?1.6:.9);
          }
          c.scale(1+.14*cos(a),1-.15*cos(a));
          shape('M-23 4 C-24 -31 24 -31 23 4 Q18 12 12 6 Q6 14 0 7 Q-6 14 -12 6 Q-18 12 -23 4Z',
            wash(0,-21,0,9,'#fbffff',color+'9e','#7777f49a',color),'#eaffff');
          for(let j=-2;j<=2;j++)shape('M0 -19 Q'+j*9+' -17 '+j*7+' 5',null,'#efffffa3',.84);
          dot(-10,-11,2,'#fff');
        });
      }
      sparkles('#cbffff',21);
      break;
    case 'cranes':
      for(let i=0;i<8;i++){
        const a=t*2+i,flap=sin(a)*11;
        const x=edge(i,49+24*sin(a*.39))+u*14,y=686*frac(i*.382-t*.055)-46+v*16;
        at(x,y,-.58+sin(a*.35)*.21,.65+.38*rnd(i),()=>{
          if(i%2)c.scale(-1,1);
          const paper=i%3?'#fff5e2':'#ffbfab';
          shape('M-8 0 L-16 '+(-22-flap)+' L11 7Z','#a6c3eb','#fff7e7',.75);
          shape('M-33 -8 L-8 0 L6 10 L-10 7Z',paper);
          shape('M-10 7 L20 -16 L28 -9 L20 -11 L9 8Z',paper,'#fff2e6',.8);
          shape('M4 8 L20 -16 L9 8Z','#d78973');
          shape('M6 9 L-24 '+(-20+flap)+' L-7 7Z',wash(-18,-22,1,8,'#fffefa',paper,'#e69886'),'#fff2ed',.8);
          shape('M-7 7 L6 9 L-4 17Z','#f7c8a2');
        });
      }
      sparkles('#ffeaca',21);
      break;
    case 'feather':
      for(let i=0;i<11;i++){
        const a=t*.99+i*2.32;
        at(edge(i,53+33*sin(a))+u*15,680*frac(i*.619+t*.046)-42,1.3*sin(a+.7),.55+.45*rnd(i),()=>{
          c.scale(.5+.5*Math.abs(cos(a)),1);
          for(const j of [-1,1]){
            for(let y=-31;y<18;y+=1.15){
              const w=Math.sin(PI*(y+32)/51)*11;
              c.beginPath();c.moveTo(.006*y*y,y);c.quadraticCurveTo(j*w*.6,y-2,j*w+.005*y*y,y-w*(.65+rnd(y)*.5));
              stroke(j<0?'#efffffed':'#b1c9ffd1',1.46);
            }
          }
          shape('M6 -32 Q-6 5 6 31',null,'#fffff3',1.45);
        });
      }
      sparkles('#f3ecff',18);
      break;
    case 'rabbit':
      for(let i=0;i<4;i++){
        const f=frac(t*.46+.25*i),jump=sin(PI*f)**2;
        const x=edge(i,51+13*sin(t+i))+u*8,y=[121,186,441,540][i]+5*cos(i+t)+v*8;
        at(x,y,0,1,()=>{
          glow(0,0,47,'#ffbd5590');
          shape('M-29 -12 A32 32 0 1 0 29 -12 Q0 31 -29 -12Z','#ffdb89','#fff9ba');
          star(22,-26,5+2*sin(t*2+i),'#ffec9d');
          at(0,-4-27*jump,.09*sin(f*tau),.96,()=>{
            if(i%2)c.scale(-1,1);
            dot(10,3,5,'#fffde7');dot(0,0,10,'#fff8f5');dot(-4,-11,10,'#fffefa');
            for(const j of [-1,1]){
              c.beginPath();c.ellipse(-3+j*4,-24,3.1,10,j*.21+.25*jump,0,tau);c.fillStyle='#fffefa';c.fill();
              dot(-4+j*4,-12,1.15,'#69384e');
            }
            dot(-3,-9,1.9,'#ffaabc');dot(-8,-9,1,'#c07572');
          });
        });
      }
      sparkles('#fff5ae',25);
      break;
    case 'blossom':case 'maple':case 'snow':
      for(let i=0;i<(kind==='snow'?53:kind==='maple'?16:24);i++)falling(i);
      break;
    case 'wings':
      for(let i=0;i<7;i++)butterfly(i);
      for(let i=0;i<27;i++)star(edge(i,rnd(i)*98),600*frac(rnd(i+15)-t*.035),1.5+sin(i+t*2),'#c1efff');
      break;
    case 'firefly':
      for(let i=0;i<35;i++){
        const phase=1.31*i+t*(.64+.31*rnd(i));
        const x=edge(i,33+55*rnd(i)+25*cos(phase)+u*16);
        const y=630*frac(rnd(i+23)-t*.019)-15+19*sin(phase*1.1)+v*11;
        const bright=.5+.5*cos(phase*2.1);
        const gold=i%3?'#ffdc53':'#a7ff97';
        c.globalAlpha=.24+.76*bright;
        glow(x,y,14+bright*12,gold+'a6');glow(x,y,6+bright*3,gold);
        dot(x,y,1+bright*1.4,'#ffffd5');
      }
      break;
    case 'bubble':
      for(let i=0;i<17;i++){
        const r=6+19*rnd(i),x=edge(i,32+35*rnd(i+4)+18*cos(t+i))+u*.9*r;
        const y=680*frac(rnd(i+3)-t*(.036+r*.0008))-40+v*r;
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'#83c5ff00');g.addColorStop(.74,'#60a6ff0f');g.addColorStop(1,'#66ddff66');
        dot(x,y,r,g);
        const rim=c.createLinearGradient(x-r,y-r,x+r,y+r);
        ['#b3faff','#ffe0fa','#60ccff69','#cda7ff','#fff3af'].forEach((color,k)=>rim.addColorStop(k/4,color));
        stroke(rim,1.25);
        c.beginPath();c.arc(x,y,r*.8,3.52,4.38);stroke('#ffffffed',1.7);
        c.beginPath();c.arc(x,y,r*.86,.55,1.1);stroke('#ffbdf6d1',1.2);
        dot(x-.22*r,y-.8*r,.079*r,'#fff');
      }
      break;
    case 'nebula':
      for(let i=0;i<27;i++){
        const a=i*.33+t*.36;
        const x=edge(i,28+sin(a)*29+u*26),y=(i*137)%616+28*cos(a)+v*24;
        glow(x,y,73+22*sin(a*2),['#8c48ff67','#138aff54','#e451cc4c','#28d9f04d'][i%4]);
      }
      for(let i=0;i<182;i++){
        const x=edge(i,rnd(i)*112+11*sin(t*.4+i)+u*12);
        const y=600*frac(rnd(i+13)-t*.008)+v*9;
        c.globalAlpha=.56+.42*sin(t*1.8+i*23);
        if(i%12===0)star(x,y,3+3*rnd(i),'#edeeff');
        else dot(x,y,.48+.89*rnd(i+5),i%3?'#f3f6ff':'#ffbff7');
      }
      break;
    case 'orbit':
      for(let i=0;i<3;i++){
        const a=t*(.47+.09*i)+i*2.19;
        const color=['#ffd486','#96efff',tint][i];
        c.save();c.translate(200+u*13,300+v*22);c.rotate((i-1)*.29+u*.16);
        const rx=169+i*9,ry=293-i*17;
        c.beginPath();c.ellipse(0,0,rx,ry,0,0,tau);stroke(color+'67',.8);
        for(let j=1;j<=32;j++){
          c.beginPath();c.ellipse(0,0,rx,ry,0,a-j*.024,a-(j-1)*.024);
          c.globalAlpha=(1-j/33)*.9;stroke(color,3.2-j*.08);
        }
        c.globalAlpha=1;glow(rx*cos(a),ry*sin(a),19,color+'ba');
        star(rx*cos(a),ry*sin(a),10,color);c.restore();
      }
      break;
    case 'zodiac':
      for(let i=0;i<6;i++){
        const pt=[];
        for(let j=0;j<6;j++){
          const k=i*6+j;
          pt.push([edge(i,24+rnd(k)*68+sin(t*.48+k)*12+u*10),24+Math.floor(i/2)*209+j*29+10*cos(k+t*.65)+v*13]);
        }
        c.beginPath();
        for(const [a,b] of [[0,1],[1,2],[2,3],[3,4],[4,5],[1,3],[2,4]]){
          c.moveTo(...pt[a]);c.lineTo(...pt[b]);
        }
        stroke('#ace6ffad',.84);
        pt.forEach(([x,y],j)=>{
          if((i+j)%2)star(x,y,5.6+2*sin(j*2+i+t*2),'#ffeac3');
          else{glow(x,y,9,'#41bbffdc');dot(x,y,2,'#e3faff')}
        });
      }
      break;
    case 'prism':
      for(let i=0;i<18;i++){
        const a=t*.62+i*1.22;
        const x=edge(i,(i%4)*10),y=(i*253)%656-35;
        c.save();c.translate(x,y);c.scale(i%2?-1:1,1);
        const height=78+sin(a)*30,dx=79+u*27+cos(a)*26;
        const g=c.createLinearGradient(-12,0,dx,height*.35);
        const hue=(i*77+48*t+u*120)%360;
        for(const [at,h,alpha] of [[0,0,.07],[.32,35,.39],[.47,80,.61],[.52,150,.14],[1,210,.02]])
          g.addColorStop(at,'hsla('+(hue+h)+',100%,72%,'+alpha+')');
        c.beginPath();c.moveTo(-27,-height);c.lineTo(dx,height*.3+v*44);c.lineTo(-21,height);c.closePath();
        c.fillStyle=g;c.fill();stroke('#e4f5ff50',.65);c.restore();
      }
      break;
    case 'ripple':
      for(let i=0;i<5;i++){
        const x=i===0?aimX:edge(i,42+23*sin(t*.6+i));
        const y=i===0?aimY:[0,84,179,398,523][i]+v*16;
        for(let j=0;j<3;j++){
          const f=frac(t*.27+i*.21+j/3),r=5+f*126;
          c.globalAlpha=sin(PI*f)*(i===0?.32:.71);
          c.beginPath();c.ellipse(x,y,r,.48*r,-.18,0,tau);stroke('#49acfa91',4*(1-f)+1);
          c.beginPath();c.ellipse(x,y,r,.48*r-1,-.18,0,tau);stroke('#b9f7ff',1.1);
          c.beginPath();c.ellipse(x,y,r+4,.48*r+2,-.18,.38,1.88);stroke('#fffffa',1.4);
        }
      }
      break;
    case 'fireworks':
      for(let i=0;i<6;i++){
        const f=frac(t*.32+i*.382),x=edge(i,38+rnd(i)*42)+u*12;
        const y=[81,151,317,405,507,68][i]+v*15;
        const color=['#ffaf80','#7dfeff','#ff94d5','#bb9dff','#ffe88e',tint][i];
        c.globalAlpha=1-f;
        glow(x,y,50*(1-f),color+'72');
        for(let j=0;j<32;j++){
          const a=j*tau/32+i*.28,reach=42+36*rnd(32*i+j);
          const pos=p=>[x+cos(a)*reach*(1-(1-p)**3),y+sin(a)*reach*(1-(1-p)**3)+49*p*p];
          c.globalAlpha=(1-f*f)*(.7+.28*sin(j+t*10));
          const end=pos(f);
          c.beginPath();c.moveTo(...pos(Math.max(0,f-.086)));c.lineTo(...end);stroke(color,1.55);
          dot(...end,1.07,'#fffad4');
        }
      }
      break;
  }
  c.restore();
}

// One material description drives both the small swatch and the moving card.
// The fine pattern stays on the paper while the larger spectrum moves with the light.
function applyCardFinish(node,kind){
  const rainbow='repeating-linear-gradient(127deg,#372681,#eb75df 5%,#ffbd83 9%,#fff6ae 11%,#62f7d2 14%,#4984fc 18%,#372681 22%)';
  const pearl='linear-gradient(125deg,#453575,#876de5 19%,#f8afdf 32%,#fff6ed 45%,#99fae6 55%,#88b9ef 68%,#6a6ac9 80%,#2d3666)';
  const spun='repeating-radial-gradient(circle at var(--cx) var(--cy),#060a2466 0 1px,#fff2 1.3px,transparent 2px 3px)';
  const brushed='repeating-linear-gradient(89deg,#10163242 0 .8px,#fff3 1px,transparent 1.8px 3px)';
  let film,texture='none',sheet='190% 170%',tile='100% 100%',mix='normal',strength=.62;
  switch(kind){
    case 'opal':
      film='radial-gradient(ellipse at 32% 40%,#ffedc5,transparent 33%),radial-gradient(ellipse at 65% 26%,#6affec,transparent 37%),'+pearl;
      texture='repeating-radial-gradient(ellipse 95% 190% at 10% -39%,#f2ffff55 0 2%,transparent 6% 12%,#c987fa3d 16%,transparent 24%)';
      strength=.52;break;
    case 'vinyl':
      film='conic-gradient(from var(--spin) at var(--cx) var(--cy),#080822,#ff8379 9%,#fff7a0 12%,#61eacc 15%,#5160cd 19%,#131334 25%,#0a142f 40%,#a685ff 47%,#ffd4db 50%,#20edd4 55%,#15326b 62%,#101035 77%,#977ec9 85%,#080822)';
      texture=spun;sheet='100% 100%';strength=.77;break;
    case 'chrome':
      film='repeating-radial-gradient(ellipse 83% 47% at 16% -13%,#0a1327 0%,#8399b2 15%,#f9fbff 21%,#a6bbd4 23%,#1a2432 29%,#eef5ff 33%,#101621 44%)';
      sheet='160% 146%';strength=.58;break;
    case 'titanium':
      film='repeating-radial-gradient(ellipse at 0 83%,#152434 0%,#22609e 10%,#733992 15%,#c44145 20%,#ffae46 23%,#ffeb9f 25%,#566c78 31%,#18172c 34%)';
      texture=brushed;sheet='207% 156%';break;
    case 'moire':
      film='linear-gradient(40deg,#2939b6,#b6fbff,#7a81d9,#8af6cb,#23359d)';
      texture='repeating-radial-gradient(ellipse 129% 122% at var(--cx) -50%,#0b1139cc 1px 2px,transparent 3px 6px),repeating-radial-gradient(ellipse 120% 126% at 63% 151%,#101d52bc 1px 2px,transparent 3px 7px)';
      strength=.68;break;
    case 'sunray':
      film='repeating-conic-gradient(from var(--spin) at var(--cx) var(--cy),#663306 0deg,#de8c25 13deg,#fffac9 26deg,#ffd57e 31deg,#945212 46deg,#663306 60deg)';
      texture='repeating-conic-gradient(at var(--cx) var(--cy),#ffd97599 0deg .6deg,transparent 1deg 3deg)';
      sheet='100% 100%';break;
    case 'laser':
      film=rainbow;
      texture='repeating-linear-gradient(127deg,#07031fdb 0 2px,#ffffff4f 2px 3px,transparent 3px 5px)';
      sheet='150% 220%';strength=.74;break;
    case 'brocade':
      film='repeating-linear-gradient(52deg,#480c53,#df648d 8%,#ffeb90 12%,#dd68a4 18%,#480c53 23%)';
      texture='repeating-linear-gradient(-45deg,#070737 0 2px,#65f6ff93 3px 8px,#240626aa 9px 13px,#fff1afda 14px 15px),repeating-linear-gradient(45deg,transparent 0 7px,#19031a 8px 11px)';
      mix='overlay';strength=.7;break;
    case 'scales':
      film='linear-gradient(130deg,#101647,#5b56ee 22%,#2cc4be 38%,#a4ffcb 48%,#119da5 55%,#434dad 73%,#241537)';
      texture='radial-gradient(circle at 50% 0%,#15153799 37%,transparent 58%,#ceffd9 61%,#121235 67%,transparent 70%),radial-gradient(circle at 0 100%,#07022888 23%,transparent 56%,#8afdef 62%,#101d63 67%,transparent 69%),radial-gradient(circle at 100% 100%,#07022888 23%,transparent 56%,#8afdef 62%,#101d63 67%,transparent 69%)';
      tile='28px 19px';strength=.68;break;
    case 'facets':
      film='linear-gradient(120deg,#194477 15%,#84abde 32%,#e7ffff 46%,#6fa2eb 56%,#414a8c 71%,#c7caff 88%)';
      texture='conic-gradient(from 45deg at 37% 59%,#101b565e 0 17%,#ffffffe0 17% 25%,#08336a99 25% 39%,#bbf7ffad 39% 53%,#162857c9 53% 76%,#6e76d099 76% 85%,#faffff88 85%)';
      tile='34px 29px';break;
    case 'dotfoil':
      film='repeating-linear-gradient(112deg,#556082,#99a4c4 14%,white 21%,#8be7ff 28%,#8d70cb 33%,#556082 39%)';
      texture='radial-gradient(circle,transparent 0 20%,#0b0e2c 25% 100%)';tile='7px 7px';strength=.94;break;
    case 'mosaic':
      film=rainbow;texture='repeating-conic-gradient(#1a143ba6 0 25%,#ffffff25 25% 50%),linear-gradient(#0c132c99 1px,transparent 2px),linear-gradient(90deg,#0c132c99 1px,transparent 2px)';
      tile='22px 22px,11px 11px,11px 11px';sheet='203% 171%';break;
    case 'ribbon':
      film='repeating-radial-gradient(ellipse 65% 130% at 1% -40%,#360829 0%,#a72153 9%,#ff728b 16%,#ffe3d4 19%,#ff8e9b 21%,#970f37 26%,#360829 30%)';
      texture='repeating-linear-gradient(22deg,#ffaadd32 0 1px,transparent 1px 4px)';sheet='161% 127%';strength=.74;break;
    case 'caustic':
      film='radial-gradient(ellipse at 35% 60%,#a4fff6,#0fbebd 19%,#1558a4 50%,#062657 68%)';
      texture='repeating-radial-gradient(ellipse 89% 126% at 14% var(--cy),transparent 0 15%,#5eeac966 17%,#eaffffae 18%,transparent 21% 29%),repeating-radial-gradient(ellipse 106% 92% at var(--cx) 30%,#112f7d77 0 15%,#b3ffffb8 19%,transparent 22% 35%)';
      tile='89px 72px,114px 95px';break;
    case 'quartz':
      film='repeating-linear-gradient(92deg,#251447 0%,#9557da 7%,#de81ff 9%,#fadaff 11%,#7342c2 12%,#4734a8 18%,#a5eeff 23%,#251447 24%)';
      texture='repeating-linear-gradient(90deg,transparent 0 4px,#f5baff77 5px 6px,#12042a66 8px 12px,transparent 12px 19px)';break;
    case 'eclipse':
      film='radial-gradient(circle closest-side at var(--cx) var(--cy),#100926 0 77%,#882f56 91%,#ff9950 97%,#fff9c7 101%,#ffc666 106%,#eb5825 111%,#823149 132%,#171434 182%)';
      texture='repeating-conic-gradient(from var(--spin) at var(--cx) var(--cy),#61273b3b 0deg 2deg,transparent 5deg 9deg)';
      sheet='100% 100%';strength=.85;break;
    case 'kaleido':
      film='conic-gradient(from var(--spin),#ab43d9,#ff9bb7,#fbdb84,#a47df9,#62ecfc,#ab43d9)';
      texture='repeating-conic-gradient(from 22.5deg,#18205ddd 0deg 16deg,#eecaff52 17deg 45deg),radial-gradient(circle,#ffefa0 0 9%,transparent 11% 49%,#ffe8ff9e 51%,transparent 56%)';
      tile='39px 39px';sheet='150% 190%';break;
    case 'velvet':
      film='linear-gradient(120deg,#081f48 18%,#007561 31%,#44d382 48%,#ffdd61 53%,#137f8e 60%,#021249 78%)';
      texture='radial-gradient(ellipse at 50% 42%,#0d1241 7%,#3f63bf 15%,#20c2e8 20%,#f7bc68 28%,#074a4fba 33%,transparent 44%,#09253794 61%,transparent 62%)';
      tile='28px 41px';strength=.7;break;
    default:return false;
  }
  for(const [key,value] of Object.entries({film,texture,sheet,tile,mix,strength})){
    node.style.setProperty('--finish-'+key,value);
  }
  return true;
}

// Export together with applyCardFinish and paintCardMotion for offline use.
function mountFoilCard(host, front, reverse, initialFoil, effect='rainbow', intensity=100, tint='#defbff') {
const root=host.shadowRoot || host.attachShadow({mode:'open'});
const css=`
:host{display:block;container-type:inline-size}
*,*:before,*:after{box-sizing:border-box}
#scene{width:100%;aspect-ratio:2/3;position:relative;perspective:370cqw;touch-action:none;cursor:grab;user-select:none;outline:none;isolation:isolate;-webkit-tap-highlight-color:transparent}
#scene.dragging{cursor:grabbing}
#scene,#scene *{-webkit-user-select:none;-webkit-touch-callout:none}
#tilt,#card,.face,.shine,.foil,.foil:before,.foil:after,.stars{position:absolute;inset:0;border-radius:2.3% / 1.54%}
#tilt,#card{transform-style:preserve-3d}
#tilt{will-change:transform}
#card{transform:translateZ(0)}
.edge{position:absolute;pointer-events:none;backface-visibility:hidden;background:linear-gradient(125deg,#735fa4,#faf0c5 15%,#aea5de 32%,#c2f4fa 53%,#f7bbd1 83%,#8f82aa)}
.edge.l,.edge.r{width:2px;inset:1.4% auto 1.4% -1px;transform:rotateY(-90deg)}
.edge.r{left:auto;right:-1px;transform:rotateY(90deg)}
.edge.t,.edge.b{height:2px;inset:-1px 2.1% auto;transform:rotateX(90deg)}
.edge.b{top:auto;bottom:-1px;transform:rotateX(-90deg)}
.face{overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;background:#17172e;box-shadow:0 0 0 1px #f9dfb9bf,0 0 0 2px #927a94a1,0 3px 0 1px #524569,0 16px 48px #03020eb5,0 3px 7px #0007}
.front{transform:translateZ(1px)}
.back{transform:rotateY(180deg) translateZ(1px);background:radial-gradient(ellipse at 53% 32%,#303969,#141834 56%,#0c0b22);--px:calc(100% - var(--x))}
.shine,.foil,.stars{pointer-events:none}
.shine{mix-blend-mode:screen;background:radial-gradient(ellipse 53% 41% at var(--px,var(--x)) var(--y),#fff5d558,#dbd7ff23 38%,transparent 85%);opacity:var(--shine)}
.foil{mix-blend-mode:color-dodge;opacity:.86}
.foil:before,.foil:after{content:"";position:absolute}
.foil:before{background:repeating-linear-gradient(116deg,#5f48db 0%,#da36ac 5%,#ea8856 8%,#d4dc63 10%,#4dddbe 13%,#4f8ffd 17%,#5f48db 21%);background-size:240% 240%;background-position:var(--fx) var(--fy);filter:saturate(1.24)}
.foil:after{background:repeating-linear-gradient(49deg,#0908266b 0 1px,transparent 1px 3px),radial-gradient(ellipse farthest-corner at var(--px,var(--x)) var(--y),#0a082518,#060929a6 45%,#050519ed 88%);mix-blend-mode:multiply}
.stars i{width:var(--w);position:absolute;aspect-ratio:1;opacity:0;transform:translate(-50%,-50%);animation:flash var(--dur) var(--lag) ease-in-out infinite}
.stars i:before,.stars i:after{content:"";position:absolute;inset:0;background:linear-gradient(130deg,#9be9ff,#fff,#ffffda);clip-path:polygon(50% 0,54% 42%,64% 49%,96% 52%,64% 55%,54% 59%,50% 100%,46% 59%,38% 54%,2% 52%,38% 49%,46% 42%)}
.stars i:after{transform:rotate(45deg) scale(.5)}
.stars{filter:drop-shadow(0 0 3px #bfdcff);mix-blend-mode:screen}
@keyframes flash{0%,30%,100%{opacity:0;scale:.15;rotate:-6deg}13%{opacity:1;scale:1.03;rotate:0deg}23%{opacity:.28;scale:.54;rotate:6deg}}
@media(prefers-reduced-motion:reduce){#card{transition:none}.stars{display:none}}
.face>canvas,.face>img{display:block;width:100%;height:100%;pointer-events:none}
#scene:focus-visible{outline:1px dotted #a7a1e3;outline-offset:5px}
.foil{mask-image:radial-gradient(ellipse 57% 59% at center,#0001 48%,#0002 74%,#000 95%)}
.shine{opacity:calc(var(--shine) * var(--power))}
.foil{opacity:calc(.86 * var(--power))}
.stars{opacity:var(--power)}
#scene[data-light="silk"] .foil,#scene[data-light="rain"] .foil,#scene[data-light="halo"] .foil{mix-blend-mode:screen;mask-image:radial-gradient(ellipse,#0002 34%,#0008 74%,#000 100%)}
#scene[data-light="silk"] .foil:before{background-image:repeating-radial-gradient(ellipse 99% 53% at 80% -4%,transparent 9%,#6b36db61 13%,#359ea5af 19%,var(--tint) 21%,#586dc153 26%,transparent 35%);background-size:170% 190%}
#scene[data-light="diamond"] .foil:before{background:repeating-conic-gradient(from 40deg at 30% 60%,#93a7d150 0 50deg,var(--tint) 54deg 59deg,transparent 60deg 120deg),linear-gradient(140deg,transparent,#bfecf68c,transparent);background-size:20px 31px,150% 150%;background-position:var(--fx) var(--fy)}
#scene[data-light="diamond"] .stars i{width:calc(var(--w)*1.38)}
#scene[data-light="gilt"] .foil:before{background-image:repeating-linear-gradient(126deg,transparent 0 7%,#824d14 10%,#ffd896 12%,#7e3e135e 13%,#fff1ac 14%,transparent 18% 28%)}
#scene[data-light="gilt"] .shine{background:linear-gradient(123deg,transparent 28%,#ffe1a54f 45%,#ffe2acaa 49%,#ffe1a54f 53%,transparent 65%);background-size:210% 210%;background-position:var(--fx) var(--fy)}
#scene[data-light="gilt"] .stars{filter:sepia(1) drop-shadow(0 0 4px #ffd174)}
#scene[data-light="rain"] .foil:before{background-image:repeating-linear-gradient(45deg,transparent 0 9%,#bde3ff52 9.6%,transparent 10% 15%);background-size:95% 140%}
#scene[data-light="rain"] .stars i{animation-name:fall}
#scene[data-light="rain"] .stars i:after{clip-path:none;inset:auto auto 48% 50%;height:460%;width:5%;transform-origin:bottom;transform:rotate(35deg);background:linear-gradient(transparent,var(--tint))}
@keyframes fall{0%,55%,100%{opacity:0;translate:3cqw -5cqw}12%{opacity:1}40%{opacity:0;translate:-9cqw 12cqw}}
#scene[data-light="halo"] .foil:before{background:repeating-radial-gradient(circle at var(--px,var(--x)) var(--y),#ffb0da35 4%,transparent 9% 15%,#ba70f36b 18%,var(--tint) 20%,#f3b483a3 21%,transparent 25%)}
#scene:not([data-light="rainbow"]) .foil:after{opacity:.52}
.motion{position:absolute;inset:0;opacity:calc(.82 * var(--power));filter:brightness(max(1,var(--power)))}
#scene.dynamic .foil,#scene.dynamic .stars{display:none}
#scene.dynamic .shine{background:radial-gradient(circle at var(--px,var(--x)) var(--y),var(--tint),transparent 58%);opacity:calc(.36 * var(--shine) * var(--power))}
#scene.material .stars{display:none}
#scene.material .foil{
 mix-blend-mode:screen;opacity:calc(var(--finish-strength) * var(--power));
 mask-image:radial-gradient(ellipse 57% 63% at center,#0001 20%,#0002 46%,#000b 81%,#000 100%);
}
#scene.material .foil:before{
 background-image:var(--finish-film);background-position:var(--fx) var(--fy);background-size:var(--finish-sheet);filter:none;
}
#scene.material[data-light] .foil:after{
 background-image:var(--finish-texture);background-size:var(--finish-tile);background-position:50% 50%;
 mix-blend-mode:var(--finish-mix);opacity:1;
}
#scene.material .shine{background:radial-gradient(ellipse 44% 39% at var(--cx) var(--cy),#fffdfbac,#f2eaff32 35%,transparent 80%);opacity:calc(.7 * var(--shine) * var(--power))}
#scene.flat .shine,#scene.flat .stars,#scene.flat .foil,#scene.flat .motion{display:none}
`;
root.innerHTML='<style>'+css+'</style><div id="scene" role="group" tabindex="0" aria-label="拖动旋转，方向键微调，Home 回正"><div id="tilt"><div id="card"><i class="edge t"></i><i class="edge b"></i><i class="edge l"></i><i class="edge r"></i></div></div></div>';
const el=id=>root.getElementById(id);
const scene=el('scene'), tilt=el('tilt');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const events=new AbortController();
let destroyed=false;
[front,reverse].forEach((art,index)=>{
 const side=document.createElement('div');
 side.className=index?'face back':'face front';
 side.setAttribute('aria-hidden',String(!!index));
 side.innerHTML='<div class="foil"></div><div class="shine"></div><div class="stars"></div>';
 side.prepend(art);
 el('card').append(side);
 const points=[[5,7],[16,4],[49,3],[85,5],[95,11],[3,29],[96,46],[4,63],[95,80],[9,93],[31,95],[66,96],[89,92]];
 points.forEach(([u,v],n)=>{
   const star=document.createElement('i');
   star.style.cssText='left:'+u+'%;top:'+v+'%;--w:'+(3+n%4)+'%;--lag:-'+(n*.71)+'s;--dur:'+(4+n%5)+'s;transform-origin:0 0';
   side.lastElementChild.append(star);
 });
});
let lit=initialFoil,tracking=false,x=0,y=0,tx=0,ty=0,last=0,raf=0;
let q=[0,0,0,1],drag=null,back=false;
const clamp=v=>Math.max(-1,Math.min(1,v));
const faceA=root.querySelector('.front'),faceB=root.querySelector('.back');
// A single transparent layer follows the visible side. Artwork stays unchanged.
const motion=document.createElement('canvas');
motion.className='motion';
motion.setAttribute('aria-hidden','true');
let material=false,dynamic=false,visible=true,clock=3.6,level=0;
const trail=[];
function particles(u,v){
 const side=back?faceB:faceA;
 if(motion.parentNode!==side)side.append(motion);
 const w=Math.min(800,Math.max(2,Math.round(scene.clientWidth*devicePixelRatio/2)*2));
 if(motion.width!==w||motion.height!==w*1.5){motion.width=w;motion.height=w*1.5}
 const c=motion.getContext('2d');
 c.setTransform(w/400,0,0,w/400,0,0);
 c.clearRect(0,0,400,600);
 const kind=scene.dataset.light;
 if(back)u=-u;
 if(kind==='wand'){
   const now=trail[trail.length-1];
   if(reduce.matches)trail.length=0;
   if(!trail.length||clock-now[2]>=.025)trail.push([200+u*187,300+v*283,clock]);
   while(trail.length>32||clock-trail[0][2]>.78)trail.shift();
 }
 paintCardMotion(c,kind,clock,u,v,tint,trail);
}


// Incremental screen-space rotation. The stored quaternion is never rounded or snapped.
function rotate(dx,dy){
 const angle=Math.hypot(dx,dy);
 if(angle<1e-9)return;
 const k=Math.sin(angle/2)/angle,a=-dy*k,b=dx*k,c=Math.cos(angle/2);
 const [i,j,l,w]=q;
 const next=[c*i+a*w+b*l,c*j+b*w-a*l,c*l+a*j-b*i,c*w-a*i-b*j];
 const length=Math.hypot(...next);
 q=next.map(n=>n/length);
 pose();
}
function pose(){
 const [i,j,l,w]=q;
 const r=[1-2*(j*j+l*l),2*(i*j+l*w),2*(i*l-j*w),
          2*(i*j-l*w),1-2*(i*i+l*l),2*(j*l+i*w),
          2*(i*l+j*w),2*(j*l-i*w),1-2*(i*i+j*j)];
 // When an oblique corner projects beyond the stage, fit the view, not the rotation.
 const box=scene.getBoundingClientRect();
 if(!box.width)return;
 const hw=box.width*.5,hh=box.height*.5,d=box.width*3.7;
 const maxX=Math.max(hw, Math.min(host.parentElement.clientWidth/2-12, hw+Math.min(box.left,innerWidth-box.right)-12));
 const maxY=hh+6;
 let scale=1;
 for(const u of [-hw,hw])for(const v of [-hh,hh]){
  const z=(r[2]*u+r[5]*v)/d;
  const bound=Math.max(Math.abs(r[0]*u+r[3]*v)/maxX,Math.abs(r[1]*u+r[4]*v)/maxY)+z;
  scale=Math.min(scale,1/Math.max(1,bound));
 }
 const m=[r[0],r[1],r[2],0,r[3],r[4],r[5],0,r[6],r[7],r[8],0,0,0,0,1];
 tilt.style.transform='scale3d('+scale+','+scale+','+scale+') matrix3d('+m.join(',')+')';
 if(back!==(r[8]<0)){
  back=!back;trail.length=0;
  faceA.setAttribute('aria-hidden',String(back));
  faceB.setAttribute('aria-hidden',String(!back));
 }
 start();
}
function light(e){
 const b=scene.getBoundingClientRect();
 tx=clamp((e.clientX-b.left)*2/b.width-1);ty=clamp((e.clientY-b.top)*2/b.height-1);
 tracking=true;start();
}
function render(now){
 raf=0;
 if(document.hidden||!visible)return;
 const animate=lit&&level>0&&!reduce.matches;
 const idle=animate&&!tracking;
 const aimX=idle?.27*Math.sin(now*.0008):tx,aimY=idle?.19*Math.cos(now*.00064):ty;
 const dt=Math.min(100,now-last);
 if((idle||dynamic&&animate&&Math.abs(aimX-x)+Math.abs(aimY-y)<.001)&&dt<39){start();return}
 last=now;
 const a=reduce.matches?1:1-Math.exp(-dt/83);
 x+=(aimX-x)*a;y+=(aimY-y)*a;
 const s=tilt.style;
 const [i,j,l,w]=q;
 const u=clamp(x*.92+(i*l+j*w)*.38),v=clamp(y*.92+(j*l-i*w)*.38);
 s.setProperty('--x',(50+u*56)+'%');s.setProperty('--y',(50+v*56)+'%');
 s.setProperty('--fx',(50+(back?-1:1)*u*45-v*13)+'%');s.setProperty('--fy',(50+v*40+u*12)+'%');
 s.setProperty('--shine',tracking?'.56':'.24');
 if(material){
  const horizontal=back?-u:u;
  s.setProperty('--cx',(50+horizontal*37)+'%');
  s.setProperty('--cy',(50+v*34)+'%');
  s.setProperty('--spin',(horizontal*127+v*71)+'deg');
 }
 if(dynamic&&lit&&level>0){
  if(animate)clock+=dt/1000;
  particles(u,v);
 }
 if(idle||dynamic&&animate||Math.abs(aimX-x)+Math.abs(aimY-y)>.001) start();
}
function start(){if(!raf&&visible&&!destroyed&&host.isConnected&&!document.hidden)raf=requestAnimationFrame(render)}
function rest(){tracking=false;tx=ty=0;start()}
function stopDrag(){
 if(!drag)return;
 const id=drag.id;drag=null;
 scene.classList.remove('dragging');
 if(scene.hasPointerCapture(id))scene.releasePointerCapture(id);
 rest();
}
function reset(){
 stopDrag();q=[0,0,0,1];pose();rest();
}
function follow(e){
 const dx=(e.clientX-drag.x)*drag.speed,dy=(e.clientY-drag.y)*drag.speed;
 drag.x=e.clientX;drag.y=e.clientY;
 rotate(dx,dy);
}
scene.addEventListener('dragstart',e=>e.preventDefault());
scene.addEventListener('pointerdown',e=>{
 if(drag||!e.isPrimary||e.button!==0)return;
 const box=scene.getBoundingClientRect();
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,speed:Math.PI/(box.width*.72)};
 scene.setPointerCapture(e.pointerId);scene.classList.add('dragging');
 scene.focus({preventScroll:true});light(e);
});
scene.addEventListener('pointermove',e=>{
 if(!e.isPrimary)return;
 if(drag){
  if(drag.id!==e.pointerId)return;
  if(e.pointerType==='mouse'&&!(e.buttons&1)){stopDrag();return}
  follow(e);
 }
 light(e);
});
scene.addEventListener('pointerup',e=>{
 if(drag&&drag.id===e.pointerId){follow(e);stopDrag()}
});
for(const name of ['pointercancel','lostpointercapture'])scene.addEventListener(name,e=>{
 if(drag&&drag.id===e.pointerId)stopDrag();
});
scene.addEventListener('pointerleave',()=>{if(!drag)rest()});
scene.addEventListener('keydown',e=>{
 if(e.key==='Escape'||e.key==='Home'){e.preventDefault();reset();return}
 if(drag)return;
 const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
 if(Object.hasOwn(keys,e.key)){
  e.preventDefault();
  const [u,v]=keys[e.key],delta=(e.shiftKey?1:5)*Math.PI/180;
  rotate(u*delta,v*delta);
 }
});

function lighting(kind,power,color){
 if(scene.dataset.light!==kind){
  material=applyCardFinish(tilt,kind);
  scene.classList.toggle('material',material);
 }
 dynamic=!material&&!['rainbow','silk','diamond','gilt','rain','halo'].includes(kind);
 scene.classList.toggle('dynamic',dynamic);
 if(!dynamic)motion.remove();
 level=Math.min(1.5,Math.max(0,power/100));
 tint=color;
 if(scene.dataset.light!==kind)trail.length=0;
 scene.dataset.light=kind;
 scene.style.setProperty('--power',level);
 scene.style.setProperty('--tint',color);
 start();
}
function foil(value){
 lit=!!value;if(!lit)trail.length=0;
 scene.classList.toggle('flat',!lit);
 rest();
}
function listen(target,name,callback){
 target.addEventListener(name,callback,{signal:events.signal});
}
listen(window,'blur',()=>{stopDrag();rest()});
listen(document,'visibilitychange',()=>{
 if(document.hidden){stopDrag();cancelAnimationFrame(raf);raf=0}else start();
});
listen(reduce,'change',rest);
const resize=new ResizeObserver(pose);
resize.observe(host);
const visibility=new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting;
 if(visible)start();else{cancelAnimationFrame(raf);raf=0}
});
visibility.observe(host);
lighting(effect,intensity,tint);foil(lit);pose();
return {
 reset,foil,lighting,
 showBack(on){if(back!==on)this.flip()},
 flip(){stopDrag();q=back?[0,0,0,1]:[0,1,0,0];pose();rest()},
 destroy(){destroyed=true;stopDrag();resize.disconnect();visibility.disconnect();events.abort();cancelAnimationFrame(raf);root.replaceChildren()}
};
}
