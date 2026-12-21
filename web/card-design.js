'use strict';

// Hand-drawn vector ornaments, shared between the catalogue, live canvas and exported art.
const CardDesign=(()=>{
  function paintSet(name,base,mid,gem,shade,light) {
    return {name,base,mid,gem,colors:[shade,light,gem,light,shade,gem,light]};
  }
  const palettes={
    midnight:paintSet('曜金','#0d0d13','#383035','#ffd686','#aa7341','#fff1c4'),
    ice:paintSet('冰川','#071328','#254674','#a7e6ff','#6399d7','#eefbff'),
    plum:paintSet('烟紫','#21112f','#543764','#e3b3f8','#9368a2','#ffecff'),
    cherry:paintSet('樱粉','#341425','#873d61','#ffaecb','#e58393','#ffedd2'),
    jade:paintSet('翡翠','#03201d','#185744','#81edbe','#589b80','#fff0bc'),
    tide:paintSet('深海','#02122e','#064c6d','#68ebef','#4588b8','#c4fff9'),
    amber:paintSet('琥珀','#2b100b','#824321','#ffc277','#db7b44','#fff4b1'),
    wine:paintSet('绯红','#200717','#741939','#ff737c','#b94856','#ffdfa1'),
    violet:paintSet('霓紫','#140833','#352377','#f78aff','#888bfa','#a0f6ff'),
    honey:paintSet('蜜杏','#2d101d','#844533','#ffc58b','#d86475','#fff5c9'),
    mint:paintSet('薄荷','#082b31','#247c71','#a2ffd2','#60aca6','#feffcb'),
    dawn:paintSet('晚霞','#30142e','#9a4851','#ffac83','#da7379','#ffedaf'),
    neon:paintSet('电蓝','#070e2d','#252775','#44ebff','#9774ff','#ffd9ff')
  };
  const frames={};
  for(const [key,name,palette] of [
    ['petal','垂樱','cherry'],['deco','金扇','midnight'],['frost','霜晶','ice'],['tide','潮汐','tide'],
    ['bamboo','竹影','jade'],['thorn','荆棘','wine'],['orbit','星轨','plum'],['prism','棱镜','violet'],
    ['bow','绸带','cherry'],
    ['plume','天羽','ice'],
    ['ivy','常春藤','jade'],
    ['catbell','猫耳铃','honey'],
    ['glass','琉璃窗','mint'],
    ['curtain','剧院','wine'],
    ['postage','航空邮票','dawn'],
    ['circuit','光路','neon'],
    ['gear','黄铜机芯','midnight'],
    ['lattice','回纹','amber'],
    ['shell','海螺','tide'],
    ['arch','穹顶','plum'],
    ['hairline','一线金','midnight'],['porcelain','白瓷','ice'],
    ['obsidian','黑曜石','midnight'],['filmstrip','电影胶片','midnight'],
    ['focus','取景器','jade'],['ticket','复古票根','amber'],
    ['edgeglow','霓光切角','neon'],['bevel','水晶斜面','ice'],
    ['royal','宝石王冠','midnight'],['gothic','蔷薇尖拱','wine'],
    ['pearls','珍珠链','plum'],['plumage','孔雀翎','tide'],
    ['ruyi','如意祥云','amber'],['love','甜心结','cherry'],
    ['pendant','星月流苏','violet'],['laurel','月桂花环','jade']
  ])frames[key]={...palettes[palette],name};
  const frameGroups={
    '经典':['lace','gold','night','plain','petal','deco','frost','tide','bamboo','thorn','orbit','prism'],
    '绮梦':['bow','plume','ivy','catbell','glass','curtain'],
    '远游':['postage','circuit','gear','lattice','shell','arch'],
    '极简':['hairline','porcelain','obsidian','filmstrip','focus','ticket','edgeglow','bevel'],
    '华饰':['royal','gothic','pearls','plumage','ruyi','love','pendant','laurel']
  };
  const patterns={
    butterfly:'月光蝶',astro:'星月罗盘',whale:'鲸落星海',sakura:'樱山春晓',rose:'玫瑰花窗',crane:'云中鹤',lotus:'莲池锦鲤',aurora:'极光雪境',
    cat:'月下猫影',fox:'花祭灵狐',rabbit:'桂月玉兔',paw:'猫爪星铃',
    jelly:'浮光水母',pearl:'贝壳珍珠',sail:'逐星帆船',beacon:'远岬灯塔',castle:'云端城堡',
    umbrella:'听雨花伞',book:'繁星之书',hourglass:'时光沙漏',lantern:'萤火提灯',music:'月光竖琴',key:'蔷薇之钥',planet:'行星环游',
    teapot:'午后茶壶',elixir:'星愿药瓶',swan:'天鹅映月',postcard:'海风来信',stag:'鹿与山林',luckycat:'招财猫',greenhouse:'玻璃花房',mask:'假面舞会',
    bot:'星际伙伴',balloon:'云端气球',locomotive:'蒸汽列车',pagoda:'云海金塔',seahorse:'珊瑚海马',oasis:'沙漠绿洲',rocket:'星际火箭',city:'不夜之城'
  };
  const patternGroups={
    '花鸟灵兽':['cat','fox','rabbit','paw','crane','butterfly','rose','lotus'],
    '山海风光':['jelly','pearl','sail','beacon','castle','whale','sakura','aurora'],
    '星光珍藏':['umbrella','book','hourglass','lantern','music','key','planet','astro'],
    '绮梦':['teapot','elixir','swan','postcard','stag','luckycat','greenhouse','mask'],
    '远游':['bot','balloon','locomotive','pagoda','seahorse','oasis','rocket','city']
  };
  const effects={
    rainbow:'幻彩流光',silk:'极光绸缎',diamond:'碎钻闪烁',gilt:'鎏金掠影',rain:'流星雨',halo:'月晕虹环',
    opal:'贝母珠光',vinyl:'唱片虹纹',chrome:'流银镜面',titanium:'焰彩钛金',moire:'水波幻纹',sunray:'日轮金箔',
    laser:'镭射光栅',brocade:'幻彩织锦',scales:'龙鳞流彩',facets:'冰晶切面',dotfoil:'星点烫银',mosaic:'全息方格',
    ribbon:'绯色缎带',caustic:'碧水折光',quartz:'紫晶光柱',eclipse:'日蚀辉光',kaleido:'万花琉璃',velvet:'孔雀绒光',
    blossom:'落樱纷飞',snow:'初雪晶花',firefly:'流萤微光',bubble:'海月泡泡',maple:'枫叶回旋',wings:'蝶舞幽蓝',
    nebula:'星云漫游',orbit:'彗星环绕',zodiac:'星座连线',prism:'镭射棱镜',ripple:'水镜涟漪',fireworks:'花火盛放',
    paws:'猫爪漫步',koi:'锦鲤游弋',jelly:'浮光水母',cranes:'纸鹤乘风',feather:'白羽轻落',rabbit:'玉兔跃月',
    hearts:'怦然心动',roses:'蔷薇绽放',lanterns:'天灯祈愿',music:'月光小调',letters:'星笺来信',chimes:'琉璃风铃',
    sigil:'星芒法阵',thunder:'紫电裂空',clockwork:'时光齿轮',aurora:'北境极光',flames:'赤焰流金',surf:'潮汐白沫',
    teatime:'茶香缭绕',potion:'魔药沸腾',swans:'天鹅双影',planes:'纸飞机',spores:'蘑菇萤林',bells:'招福铃铛',
    seeds:'蒲公英',confetti:'彩带飘舞',balloons:'热气球',train:'夜行列车',clouds:'如意祥云',shoal:'银鱼群游',
    pulse:'电路脉冲',dunes:'金沙流动',warp:'星际跃迁',skyline:'霓虹夜景',wand:'指尖星轨',peek:'猫猫探头'
  };
  const effectGroups={
    '经典':['rainbow','silk','diamond','gilt','rain','halo',
          'opal','vinyl','chrome','titanium','moire','sunray',
          'laser','brocade','scales','facets','dotfoil','mosaic',
          'ribbon','caustic','quartz','eclipse','kaleido','velvet'],
    '自然':['blossom','snow','firefly','bubble','maple','wings'],
    '星夜':['nebula','orbit','zodiac','prism','ripple','fireworks'],
    '灵动':['paws','koi','jelly','cranes','feather','rabbit'],
    '浪漫':['hearts','roses','lanterns','music','letters','chimes'],
    '幻境':['sigil','thunder','clockwork','aurora','flames','surf'],
    '童话':['teatime','potion','swans','planes','spores','bells'],
    '旅途':['seeds','confetti','balloons','train','clouds','shoal'],
    '奇观':['pulse','dunes','warp','skyline','wand','peek']
  };
  const sets=[
    ['海上星河','tide','whale','tide','silk',100],
    ['樱雪','petal','sakura','cherry','diamond',85],
    ['夜航','orbit','astro','midnight','gilt',115],
    ['红丝绒','thorn','rose','wine','halo',100],
    ['雪原','frost','aurora','ice','rain',100],
    ['碧波','bamboo','lotus','jade','silk',85],
    ['云锦','deco','crane','amber','gilt',95],
    ['幻梦','prism','butterfly','violet','rainbow',120],
    ['蜜糖茶会','bow','teapot','honey','teatime',105],
    ['许愿星瓶','arch','elixir','plum','potion',100],
    ['天鹅湖','plume','swan','ice','swans',100],
    ['夏日邮局','postage','postcard','tide','planes',110],
    ['鹿鸣深林','ivy','stag','jade','spores',105],
    ['招财小店','catbell','luckycat','amber','peek',110],
    ['晨露花房','glass','greenhouse','mint','seeds',95],
    ['午夜剧院','curtain','mask','wine','confetti',95],
    ['电波伙伴','circuit','bot','neon','pulse',110],
    ['云端之旅','postage','balloon','dawn','balloons',105],
    ['黄铜夜车','gear','locomotive','midnight','train',115],
    ['云中金阙','lattice','pagoda','wine','clouds',105],
    ['珊瑚海','shell','seahorse','tide','shoal',105],
    ['沙海驼铃','arch','oasis','amber','dunes',95],
    ['超光速','circuit','rocket','violet','warp',100],
    ['霓虹雨夜','glass','city','neon','skyline',110]
  ].map(([name,frame,pattern,palette,effect,intensity])=>({name,frame,pattern,palette,effect,intensity,foil:true}));

  const setGroups={
    '经典':sets.slice(0,8).map(s=>s.name),
    '绮梦':sets.slice(8,16).map(s=>s.name),
    '远游':sets.slice(16).map(s=>s.name)
  };

  function tools({c,p,metal,path:drawPath,oval:drawOval,at,jewel,flower}){
    const {sin,cos,PI:pi}=Math,tau=pi*2;
    const path=(d,w,fill,ink=metal)=>drawPath(d,w,fill,ink);
    const oval=(x,y,a,b,w,fill,ink=metal)=>drawOval(x,y,a,b,w,fill,ink);
    function repeat(n,fn){for(let i=0;i<n;i++)at(0,0,tau*i/n,1,()=>fn(i))}
    function mirror(fn){c.save();fn();c.scale(-1,1);fn();c.restore()}
    function fade(alpha,fn){c.save();c.globalAlpha*=alpha;fn();c.restore()}
    function star(x,y,r,ink=metal){
      at(x,y,0,r/20,()=>path('M0 -24 Q2 -3 17 0 Q2 2 0 24 Q-2 2 -17 0 Q-2 -3 0 -24Z',0,ink));
    }
    function petal(){
      repeat(5,()=>{path('M0 4 Q-47 -37 -12 -60 L0 -51 L12 -60 Q47 -37 0 4',2.5,p.mid);path('M0 -3L-9 -32M0 -3L9 -32',1.4)});
      jewel(0,0,10);
    }
    function flake(){
      repeat(6,()=>path('M0 -82V0M-16 -72L0 -54L16 -72M-20 -54L0 -34L20 -54M0 -34L-14 -22L0 -8L14 -22Z',3));
      jewel(0,0,10);
    }
    function leaves(){
      path('M0 0Q40 -62 130 -47Q56 -26 0 0 M40 -18Q79 -30 112 10Q75 -4 40 -18M22 -12Q15 -61 70 -89Q33 -45 22 -12',1.5,metal);
    }
    function gear(r){
      at(0,0,0,r/60,()=>{
        repeat(12,()=>path('M-11 -46L-8 -60H8L11 -46Z',2,p.mid));
        oval(0,0,49,49,3,p.base);oval(0,0,41,41,2);
        repeat(6,()=>path('M-5 -40L-3 -12H3L5 -40',2,metal));
        jewel(0,0,14);
      });
    }
    function bow(){
      mirror(()=>{
        path('M0 3 Q-16 55 -75 69 L-53 41 L-87 41 Q-42 34 -14 -8Z',3,p.mid);
        path('M-4 -10 C-89 -99 -117 5 -73 24 Q-42 39 0 7Z',3,p.mid);
        path('M-5 1 Q-73 -25 -79 12 Q-64 38 -5 1Z',2,p.base);
        path('M-12 -6 Q-67 -57 -76 -37 M-22 19L-48 39',2.5);
      });jewel(0,0,15);
    }
    function bell(){
      path('M-12 -40V-50Q0 -66 12 -50V-40',4,p.base);
      oval(0,0,42,42,3,p.mid);
      path('M-42 -10 Q0 -19 42 -10L44 -2Q0 -11 -44 -2Z',2,metal);
      oval(0,16,8,8,0,metal);path('M0 21V41',5);
      path('M-29 -21Q-23 -32 -10 -33',4);
    }
    function fanShell(){
      for(let j=-3;j<=3;j++)at(0,0,j*.35,1-.022*j*j,()=>path('M0 0Q-11 -30 -14 -62Q0 -85 14 -62Q11 -30 0 0 M0 -4V-55',2,p.mid));
      jewel(0,0,11);
    }
    function ivyLeaf(){
      path('M0 0Q-23 -37 7 -66L12 -56L28 -75L31 -43L41 -49Q42 -9 0 0Z',2,p.mid);
      path('M0 0Q18 -21 22 -52M10 -20L3 -39M10 -20L29 -32',2);
    }
    function wing(){
      for(let j=0;j<7;j++)at(0,0,.18*j,1-.089*j,()=>{
        path('M0 0Q-12 -35 17 -96Q53 -187 35 -225Q83 -136 0 0Z',2.4,p.mid);
        path('M9 -26Q45 -110 44 -155',2);
      });
    }
    function corner(kind){
      switch(kind){
        case 'bow':
          path('M29 320Q74 211 46 131L94 74L131 46Q211 74 320 29L223 57Q190 76 130 61L61 130Q76 190 57 223Z',2,p.mid);
          at(93,91,-pi/4,.98,bow);jewel(45,198,7);jewel(198,45,7);break;
        case 'plume':
          at(39,39,pi*.47,1,wing);
          c.save();c.transform(0,1,1,0,0,0);at(39,39,pi*.47,1,wing);c.restore();
          star(58,58,40);star(128,123,13);break;
        case 'ivy':
          path('M38 326C113 152 -29 19 129 43S227 106 326 32',5);
          for(const [x,y,a,s] of [[48,252,.65,.78],[56,201,1.22,.93],[43,130,.43,1.1],[121,49,2.3,.9],[184,68,2,.71],[252,64,1.9,.6]])at(x,y,a,s,ivyLeaf);
          at(65,65,.2,.95,flower);jewel(121,102,8);jewel(115,121,6);break;
        case 'catbell':
          path('M32 282Q108 161 33 32Q161 108 282 32L181 76Q102 190 76 181Z',3,p.base);
          path('M52 51L126 86L88 128Z',3,p.mid);
          at(122,123,-pi/4,.94,bell);star(60,227,14);star(227,60,14);break;
        case 'glass':
          path('M18 311V19H311L210 51L101 103L51 210Z',3,p.base);
          for(let j=0;j<9;j++)at(23,23,(j+.5)*pi/18,1,()=>{
            const r=115+46*cos(j*pi/2);
            path('M8 0L'+r+' -12L'+(r+32)+' 0L'+r+' 12Z',2,j%3?p.mid:metal);
          });
          oval(23,23,25,25,3,p.base);jewel(25,25,13);break;
        case 'curtain':
          path('M27 380Q104 176 61 117Q194 123 408 24H24Z',3,p.mid);
          for(let i=0;i<5;i++)path('M'+(139+51*i)+' 28 Q112 '+(61+17*i)+' 45 37 Q'+(50+16*i)+' 153 25 '+(148+44*i),2);
          path('M27 174L80 146L81 163L27 190Z',2,metal);
          at(76,160,-.3,.6,()=>{path('M-15 110L0 0L19 110Z',3,p.mid);jewel(0,0,17)});break;
        case 'postage':
          path('M25 237V25H237L206 53H53V206Z',3,p.mid);
          at(106,97,-.22,1,()=>{
            c.setLineDash([4,8]);path('M-58 -66H58V66H-58Z',9);c.setLineDash([]);
            path('M-52 -61H52V60H-52Z',2,p.base);
            path('M-40 4L39 -33L19 33L-4 14L-16 23L-17 9Z',2,p.mid);
            path('M-17 9L30 -25L-4 14M-32 44H32',3);
          });for(let i=0;i<3;i++)at(112,95+i*10,0,1,()=>path('M0 0 Q42 -16 67 -2T144 1',2.5));break;
        case 'circuit':
          path('M14 322V133L122 15H329L260 51H141L52 140V252Z',2,p.base);
          path('M24 114V23H115ZM70 181V141L142 70H181L207 44 M34 220L83 171V145L144 85H171L220 34',3);
          path('M34 77V33H77Z M26 292V179L39 165V267ZM175 26H292L267 39H161Z',0,metal);
          for(const [x,y] of [[70,181],[83,145],[181,70],[144,85]])jewel(x,y,6);break;
        case 'gear':
          path('M24 350V26H350L202 43L99 100L43 202Z',3,p.base);
          for(const [x,y,r] of [[84,85,75],[183,50,37],[50,186,38],[43,248,28],[248,43,27]])at(x,y,.16,1,()=>gear(r));break;
        case 'lattice':
          path('M21 269V21H269L232 51H50V232Z M37 116H117V37H143V143H37Z',3,p.mid);
          path('M26 244V155H88V208H44V173H67V189 M244 26H155V88H208V44H173V67H189 M106 39V101H43V39H85V81H63V61',5);jewel(132,132,8);break;
        case 'shell':
          path('M35 302Q115 221 51 133Q26 95 80 80Q95 26 133 51 Q221 115 302 35',3);
          at(47,47,.75*pi,1.43,fanShell);
          for(let j=0;j<7;j++){const a=j*21,b=59+sin(j*.68)*19;jewel(148+a,b,9-j);jewel(b,148+a,9-j)}break;
        case 'arch':
          path('M25 386V25H386Q237 28 183 83Q152 109 113 106Q112 156 83 183Q28 235 25 386Z',3,p.base);
          path('M37 226Q66 183 69 119Q116 119 119 69Q183 66 226 37H37Z',3,p.mid);
          at(71,71,pi/8,1,()=>{repeat(8,()=>path('M0 0L-11 -21L0 -43L11 -21Z',2,p.base));jewel(0,0,11)});
          star(131,130,19);star(191,55,12);star(55,191,12);break;
        case 'petal':
          path('M28 316 Q38 82 146 60 Q254 24 343 34 M52 184 Q82 157 102 110 M161 56Q241 78 298 51',5);
          for(const [x,y,r] of [[86,85,1.14],[176,54,.63],[54,186,.74],[266,37,.39],[41,273,.32]])at(x,y,x*.03,r,petal);
          path('M154 122Q177 141 152 169Q131 145 154 122',2,p.gem);break;
        case 'deco':
          path('M20 292 V30 H292 L254 49H49V254ZM72 181V71H181L160 91H91V160Z',2,p.base);
          at(36,36,0,1,()=>{
            for(let i=0;i<11;i++)at(0,0,i*pi/20,1,()=>path('M0 0L120 -8L159 0L120 8Z',2,i%2?p.mid:p.base));
            path('M0 0L60 21L72 72L21 60Z',4,metal);jewel(30,30,13);
          });break;
        case 'frost':
          path('M30 305 L65 114 L114 65 L305 30 L180 56 L116 117 L56 180 Z M36 222L53 174L36 138M222 36L174 53L138 36',2,p.mid);
          at(83,83,pi/12,1,flake);at(206,48,0,.44,flake);at(45,233,.2,.36,flake);break;
        case 'tide':
          for(let i=0;i<4;i++)at(37+i*34,37,0,1,()=>{
            path('M0 88C10 -39 105 -4 89 50C68 9 22 59 0 88Z',2,p.mid);
            path('M7 67Q34 7 72 30M11 49Q37 1 69 20',1.8);
          });
          path('M38 311C132 183 188 157 115 101C66 64 27 117 61 148C70 117 106 125 95 154C84 187 34 215 38 311Z',3,p.mid);
          path('M43 282Q101 200 119 152M41 260Q111 168 108 144',2);jewel(76,171,8);jewel(151,117,5);break;
        case 'bamboo':
          path('M28 354L48 181L60 86L181 44L346 27M39 186L61 190M54 72L69 87M177 33L185 54',6);
          at(51,185,-.38,1,leaves);at(184,44,1.65,.89,leaves);at(58,82,.35,.78,leaves);break;
        case 'thorn':
          path('M38 354 Q22 194 97 95 Q198 16 354 38M41 269Q139 225 71 157Q36 127 61 92M269 41Q225 139 157 71Q127 36 92 61',4);
          for(const k of [0,1]){c.save();if(k)c.transform(0,1,1,0,0,0);
            path('M47 241L95 190L60 207 M41 276L60 307L44 292 M88 180L128 202L95 196',2,metal);
            jewel(76,218,6);c.restore()}
          at(81,81,.3,1.14,flower);break;
        case 'orbit':
          path('M30 342 A322 322 0 0 1 342 30M31 225 Q82 68 225 31M23 121Q111 92 121 23',2);
          at(100,100,-pi/4,1,()=>{oval(0,0,60,60);oval(0,0,102,21,3);oval(0,0,33,33,2,p.mid);jewel(0,0,21);jewel(75,-14,9)});
          star(194,60,20);star(52,235,13);break;
        case 'prism':
          path('M16 322V139L139 16H322L224 54H162L54 162V224Z',3,p.base);
          path('M21 114L21 20H114Z M80 105L127 59L173 72L72 173Z M45 294L45 230L70 205Z M294 45H230L205 70Z',2,p.mid);
          path('M20 129L129 20M79 114L152 73L76 157Z M28 32L74 32L28 76Z',3,metal);break;
      }
    }
    // Rails use the existing 37px inset. The artwork, crop and title coordinates stay fixed.
    function rim(inset,width,ink=metal,radius=24){
      c.beginPath();c.roundRect(inset,inset,1024-inset*2,1536-inset*2,radius);
      c.strokeStyle=ink;c.lineWidth=width;c.stroke();
    }
    function sides(draw){
      for(const [x,y,angle,len] of [[0,0,0,1024],[1024,0,pi/2,1536],[1024,1536,pi,1024],[0,1536,-pi/2,1536]]){
        at(x,y,angle,1,()=>draw(len));
      }
    }
    function corners(draw){
      for(const [x,y,sx,sy] of [[0,0,1,1],[1024,0,-1,1],[0,1536,1,-1],[1024,1536,-1,-1]]){
        c.save();c.translate(x,y);c.scale(sx,sy);draw();c.restore();
      }
    }
    function minimalist(kind){
      const light=p.colors[1],accent=p.gem;
      const dark='#0b0c12',white='#fdf8ed';
      switch(kind){
        case 'hairline':
          rim(18,36,p.base,14);rim(12,1.5);rim(26,3);rim(37,2,metal,36);
          corners(()=>{
            path('M26 130V81Q27 26 81 26H130 M36 72L72 36 M43 41L41 43',2.4);
            star(38,38,16);oval(78,27,4,4,0,light);oval(27,78,4,4,0,light);
          });
          sides(n=>at(n/2,24,0,1,()=>{path('M-46 2L0 -8L46 2L0 12Z',2,p.base);star(0,2,8)}));break;
        case 'porcelain':
          rim(19,39,white,20);rim(7,2,'#e4ccac');rim(31,3,'#b6986a');rim(37,2,'#fffdf5',36);
          corners(()=>{
            path('M14 139V14H139 M17 101Q47 46 102 17',2,null,'#cbaf89');
            path('M30 80L30 30L80 30Q44 41 30 80Z',0,'#c6a576');
            oval(20,20,5,5,0,'#af8e61');
          });
          break;
        case 'obsidian':
          rim(19,39,dark,12);rim(5,2,'#aeabb6',14);rim(24,4,'#3e4049',14);rim(37,2,metal,36);
          sides(n=>{
            const sheen=c.createLinearGradient(0,0,n,0);
            ['#0c0e17','#53545d','#171720','#090a0e','#393b40','#15151a'].forEach((col,i)=>sheen.addColorStop(i/5,col));
            path('M8 8H'+(n-8)+'L'+(n-22)+' 22H22Z',1,sheen,'#84818b');
          });
          corners(()=>path('M26 150V26H150L118 38H64L38 64V118Z M36 74L74 36L59 60Z',2,dark));
          break;
        case 'filmstrip':
          rim(19,39,'#17161b',12);rim(37,2,'#d79653',36);
          sides(n=>{
            if(n===1536){
              for(let x=32;x<n-16;x+=46){
                c.beginPath();c.roundRect(x-11,9,22,18,3);c.fillStyle='#fff0c7';c.fill();
              }
            }else{
              for(let j=0;j<4;j++)at(60+j*255,20,0,1,()=>{
                path('M0 -6L9 0L0 6Z M19 -6V6 M26 -6V6 M33 -6V6 M49 -5H125',2,'#ffa650','#ffa650');
              });
            }
          });break;
        case 'focus':
          rim(18,37,'#0b181a');rim(37,1.6,accent,36);
          corners(()=>{
            path('M19 166V19H166 M55 114V55H114',5,null,light);
            path('M20 183V214 M183 20H214',5,null,accent);
            oval(43,43,5,5,0,accent);
          });
          sides(n=>at(n/2,20,0,1,()=>{
            for(let j=-12;j<=12;j++)at(j*16,0,0,1,()=>path(j%4?'M0 0V7':'M0 -7V9',j%4?1:2,null,accent));
            path('M-9 19H9L0 31Z',0,light);
          }));break;
        case 'ticket':
          rim(18,37,'#ebd7ae');rim(25,2,'#89562f');rim(36,2,'#5b3524',36);
          sides(n=>{
            for(let x=20;x<n;x+=22)oval(x,1,7,7,0,p.base);
            c.setLineDash([8,5]);path('M41 17H'+(n-41),2,null,'#805433');c.setLineDash([]);
            at(n/2,0,0,1,()=>{oval(0,0,32,28,3,p.base,'#9d6b43');oval(0,0,39,35,2,null,'#9d6b43')});
          });
          corners(()=>{
            path('M25 106Q25 42 106 25H25Z',2,'#e5bf8b','#8f5a3b');
            path('M31 73Q37 38 73 31',2,null,'#8a522c');oval(39,39,4,4,0,'#895c38');
          });break;
        case 'edgeglow':
          rim(18,37,p.base,11);rim(6,3,accent,15);rim(37,2,light,36);
          sides(n=>{
            const beam=c.createLinearGradient(0,0,n,0);
            [p.mid,accent,light,p.mid,p.base,accent].forEach((col,i)=>beam.addColorStop(i/5,col));
            path('M84 12H'+(n-118)+'L'+(n-141)+' 24H62Z',0,beam);
          });
          corners(()=>{
            path('M10 190V98L98 10H190L160 32H108L32 108V160Z',2,p.base,light);
            path('M16 76V16H76Z M38 129L129 38L105 45L45 105Z',0,accent);
            path('M49 17L17 49',6,null,p.base);
          });break;
        case 'bevel':
          rim(18,37,p.mid);rim(37,3,light,36);
          sides(n=>{
            const glass=c.createLinearGradient(0,0,n,30);
            [light,accent+'99','#ffffff90','#ffffff10',light,accent+'7a',p.mid,light].forEach((col,i)=>glass.addColorStop(i/7,col));
            path('M2 2H'+(n-2)+'L'+(n-36)+' 36H36Z',1.5,glass,light);
            path('M13 13H'+(n-13)+'L'+(n-25)+' 25H25Z',1,'#f0fbff66','#ffffffcc');
          });
          corners(()=>{
            path('M31 104V31H104L70 70Z',2,p.mid,light);
            path('M31 31L70 70L31 104Z',1,'#ccfaff9c',light);
            path('M1 1L70 70M84 35L35 84',2,null,white);star(36,36,20,white);
          });break;
      }
    }
    function jeweledFrame(kind){
      const light=p.colors[1],gem=p.gem;
      const solid=p.base;
      function crown(){
        path('M-71 15L-93 -42L-53 -19L-44 -56L-22 -23L0 -73L22 -23L44 -56L53 -19L93 -42L71 15Z',4,p.mid);
        path('M-75 22V7Q0 -9 75 7V22Z M0 0L-16 -22L0 -56L16 -22Z',3,solid);
        jewel(0,-21,11);
        for(const x of [-92,-45,0,45,92])jewel(x,x===0?-76:Math.abs(x)===45?-59:-44,6);
        for(let j=-3;j<=3;j++)jewel(20*j,11,4);
      }
      function hanging(x,y,d){
        at(x,y,0,1,()=>{
          path('M0 0V'+d,2.6);
          for(let j=12;j<d-4;j+=16)oval(0,j,3,3,1,light);
          at(0,d,0,1,()=>{jewel(0,0,6);star(0,20,19,light);jewel(0,48,4)});
        });
      }
      function heartGem(){
        path('M0 66C-20 38 -90 6 -62 -40Q-36 -73 0 -35Q36 -73 62 -40C90 6 20 38 0 66Z',4,p.mid);
        path('M0 45Q-60 -8 -41 -25Q-29 -40 0 -13Q29 -40 41 -25Q60 -8 0 45Z',3,solid);
        jewel(0,4,16);star(-34,-23,11,light);
      }
      function plume(){
        path('M0 36Q-77 -8 0 -102Q77 -8 0 36Z',3,p.mid);
        path('M0 36V108 M0 25Q-54 -17 0 -74Q54 -17 0 25Z',3,solid);
        oval(0,-24,18,28,2,gem);oval(0,-20,11,16,1,solid);star(0,-27,9,light);
        mirror(()=>{
          for(let j=0;j<6;j++)at(0,32+j*10,0,1,()=>path('M0 0Q-35 -21 -42 -56',1.8));
        });
      }
      function cloudKnot(){
        path('M-37 19Q-71 -2 -43 -25Q-8 -66 28 -28Q77 -28 73 12Q71 43 37 47H-44Q-94 49 -99 85Q-134 15 -37 19Z',4,p.mid);
        path('M-90 48Q-69 29 -25 33H33Q65 31 49 3Q39 -12 21 0Q20 -29 -11 -22Q-33 -20 -26 1Q-21 14 -6 8',3);
        jewel(23,21,7);
      }
      function leaf(){
        path('M0 0Q-10 -26 34 -61Q39 -10 0 0Z',2,p.mid);
        path('M0 0L22 -34',2);
      }
      rim(18,37,solid,16);rim(8,4);rim(29,2);rim(37,3,metal,36);
      // The rail pattern is centered so both ends finish on a full repeat.
      sides(n=>{
        const span=kind==='pearls'?21:kind==='laurel'?56:kind==='plumage'?50:72;
        const count=Math.floor((n/2-58)/span);
        for(let j=-count;j<=count;j++)at(n/2+j*span,19,0,1,()=>{
          switch(kind){
            case 'royal':path('M-36 0L0 -10L36 0L0 10Z',2,p.mid);jewel(0,0,7);break;
            case 'gothic':path('M-36 1Q-9 -21 0 19Q9 -21 36 1 M-28 0L0 -11L28 0L0 9Z',2,p.mid);break;
            case 'pearls':jewel(0,0,j%3?6.8:10);break;
            case 'plumage':path('M-25 0Q0 -23 25 0Q0 23 -25 0Z',2,p.mid);jewel(0,0,6);break;
            case 'ruyi':path('M-36 0Q-19 -17 0 0T36 0 M-36 5Q-19 -12 0 5T36 5',2.5);break;
            case 'love':at(0,0,0,.21,heartGem);path('M-36 0H-16M16 0H36',2);break;
            case 'pendant':star(0,0,j%2?8:14);oval(32,0,3,3,0,gem);break;
            case 'laurel':path('M-28 0H28 M-28 0Q0 -22 17 0 Q-5 22 -28 0Z',2,p.mid);break;
          }
        });
      });
      corners(()=>{
        switch(kind){
          case 'royal':
            path('M37 282V111L111 37H282L200 56Q72 68 56 200Z',3,p.mid);
            at(101,101,-pi/4,.95,crown);
            jewel(45,206,10);jewel(206,45,10);star(148,148,13);break;
          case 'gothic':
            path('M24 360V24H355Q166 49 118 118Q40 202 24 360Z',4,solid);
            path('M43 216Q57 59 239 42Q156 61 129 104Q94 157 43 216Z M49 150Q50 54 150 49Q93 80 49 150Z',3,p.mid);
            at(74,74,pi/8,1,()=>{
              oval(0,0,53,53,4,solid);repeat(8,()=>path('M0 0Q-25 -33 0 -47Q25 -33 0 0',2,p.mid));jewel(0,0,12);
            });
            star(61,184,18);star(184,61,18);break;
          case 'pearls':
            for(let j=0;j<3;j++){
              const r=110+58*j;
              for(let k=0;k<=10+4*j;k++){
                const a=k*pi/(20+8*j);
                const x=25+(r-25)*(1-sin(a)),y=25+(r-25)*(1-cos(a));
                jewel(x,y,k%3?5.4:7);
              }
            }
            at(83,83,-pi/4,.86,bow);jewel(135,135,14);star(148,150,13);break;
          case 'plumage':
            for(let j=-2;j<=2;j++){
              const a=-pi/4+j*.35;
              at(41-95*sin(a),41+95*cos(a),a+pi,1-.11*Math.abs(j),plume);
            }
            jewel(42,42,18);break;
          case 'ruyi':
            path('M34 305Q39 93 113 84Q148 36 309 31 M31 275Q71 76 114 94Q163 48 269 31',3);
            at(110,79,-.2,.93,cloudKnot);
            at(83,145,-1.3,.77,cloudKnot);
            at(218,53,0,.48,cloudKnot);
            star(42,44,20);break;
          case 'love':
            path('M38 316C146 180 8 146 54 54C155 8 180 146 316 38 M40 268Q152 183 54 120M268 40Q183 152 120 54',4,p.mid);
            at(87,87,-pi/4,.93,heartGem);
            at(195,64,.32,.4,heartGem);at(66,196,-.29,.4,heartGem);break;
          case 'pendant':
            path('M30 285Q65 56 269 34 M33 74Q129 156 302 37 M49 132Q134 172 218 89',3);
            crescent(80,74,44,.43);star(100,55,21,light);
            hanging(69,141,89);hanging(126,141,32);hanging(198,90,24);break;
          case 'laurel':
            for(let j=0;j<10;j++){
              const a=.09+j*.156;
              at(302-255*cos(a),302-255*sin(a),a-.32,.82,leaf);
              at(302-255*cos(a),302-255*sin(a),a-1,.66,leaf);
            }
            path('M47 302A255 255 0 0 1 302 47',4);
            at(67,67,.35,.93,flower);jewel(101,101,12);break;
        }
      });
      for(const [x,y,a,k] of [[512,36,0,.82],[988,768,pi/2,.7],[512,1500,pi,.77],[36,768,-pi/2,.7]]){
        at(x,y,a,k,()=>{
          if(kind==='royal'){at(0,28,a===0?0:pi,.8,crown);return}
          if(kind==='gothic'){
            path('M-285 0Q-45 -16 0 90Q45 -16 285 0Q83 -7 0 59Q-83 -7 -285 0Z',3,p.mid);
            at(0,26,.35,.66,flower);return;
          }
          if(kind==='pendant'){
            mirror(()=>path('M0 22Q-97 82 -214 0 M-98 42Q-144 75 -267 0',2));
            star(0,26,33);jewel(90,49,7);jewel(-90,49,7);return;
          }
          if(kind==='ruyi'){mirror(()=>at(48,0,0,.58,cloudKnot));jewel(0,7,16);return}
          if(kind==='love'){at(0,12,0,.64,heartGem);return}
          if(kind==='plumage'){at(0,2,pi,.36,plume);return}
          if(kind==='pearls'){at(0,1,0,.65,bow);return}
          mirror(()=>at(12,5,-.1,1.13,leaves));at(0,3,0,.58,flower);
        });
      }
    }
    function border(kind){
      if(frameGroups['华饰'].includes(kind)){
        const original=metal;
        metal=c.createLinearGradient(0,0,176,171);
        [p.colors[1],p.gem,p.colors[1],p.colors[0],p.gem].forEach((col,i)=>metal.addColorStop(i/4,col));
        jeweledFrame(kind);metal=original;return;
      }
      if(frameGroups['极简'].includes(kind)){minimalist(kind);return}
      c.strokeStyle=metal;
      for(const [inset,w] of [[9,5],[20,1.8],[37,3.6]]){c.beginPath();c.roundRect(inset,inset,1024-inset*2,1536-inset*2,23);c.lineWidth=w;c.stroke()}
      for(const [x,y,sx,sy] of [[0,0,1,1],[1024,0,-1,1],[0,1536,1,-1],[1024,1536,-1,-1]]){
        c.save();c.translate(x,y);c.scale(sx,sy);corner(kind);c.restore();
      }
      for(const [x,y,a] of [[512,36,0],[988,768,pi/2],[512,1500,pi],[36,768,-pi/2]]){
        at(x,y,a,1,()=>{
          if(kind==='postage'){
            for(let i=-5;i<=5;i++)at(i*37,-10,0,1,()=>path('M-17 9L-7 -9H10L0 9Z',1,i%2?p.mid:metal));
            return;
          }
          if(['circuit','lattice','glass'].includes(kind)){
            path('M-179 0L-113 -14H113L179 0L83 6L66 24H-66L-83 6Z M-128 0H-60L-50 14H50L60 0H128',2,p.base);
            path('M-38 -5H38L0 24Z',2,p.mid);jewel(0,3,9);return;
          }
          if(kind==='deco'||kind==='prism')path('M-163 0L-80 -11H80L163 0L77 7L0 38L-77 7Z M-66 0H66L0 28Z',2,p.base);
          else path('M-147 0Q-39 -24 0 24Q39 -24 147 0M-83 0Q-45 30 0 0Q45 30 83 0',2,p.mid);
          if(kind==='bow')at(0,3,0,.53,bow);
          else if(kind==='gear')gear(31);
          else if(kind==='shell')at(0,19,0,.55,fanShell);
          else if(kind==='catbell')at(0,7,0,.53,bell);
          else if(kind==='petal')at(0,0,.35,.5,petal);
          else if(kind==='frost')at(0,0,0,.41,flake);
          else if(kind==='orbit')star(0,2,28);
          else jewel(0,2,13);
        });
      }
    }
    function field(n,spread=710){
      for(let i=1;i<=n;i++){
        const a=i*2.39996,r=Math.sqrt(i/n)*spread;
        const x=r*Math.cos(a),y=r*Math.sin(a);
        if(Math.abs(x)>421 || y< -386 || y>359)continue;
        if(i%7===0)star(x,y,7+i%11);
        else fade(.32+(i%5)*.13,()=>oval(x,y,i%3+1,i%3+1,0,p.gem));
      }
    }
    function moon(x,y,r){
      at(x,y,0,r/100,()=>{oval(0,0,117,117,1.5);oval(0,0,108,108,3);oval(0,0,100,100,2,metal)});
    }
    function astro(){
      repeat(48,i=>{path(i%6?'M0 -276V-258':'M0 -281V-229',i%6?2.5:6);if(!(i%6))jewel(0,-244,6)});
      for(const r of [223,154,148,79])oval(0,0,r,r,2);
      repeat(8,i=>{at(0,0,0,i%2?.78:1,()=>{
        path('M0 -222L-36 -92L0 -59L36 -92Z',3,p.mid);
        path('M0 -222V-59L36 -92Z',1,metal);
      })});
      oval(0,0,84,84,3,p.base);
      path('M26 -60 A66 66 0 1 0 64 16 A54 54 0 0 1 26 -60',1,metal);
      star(36,-29,26,p.gem);
    }
    function whale(){
      moon(75,-143,62);
      for(let j=0;j<7;j++)at(0,152+j*13,0,1,()=>{
        path('M-303 0Q-221 -71 -99 -18T100 -14T310 -41',2.5);
      });
      at(-18,0,-.24,.92,()=>{
        path('M-268 -25 C-248 -155 -58 -147 64 -47 C133 10 211 36 231 7 Q249 -26 224 -79 Q239 -125 286 -129 Q265 -91 264 -66 Q307 -81 335 -63 Q290 -41 248 -22 C248 97 83 110 -64 90 Q-274 84 -268 -25Z',4,p.mid);
        path('M-268 -26 C-205 50 -76 -16 55 42 Q145 82 226 42 Q119 130 -82 86 C-186 85 -278 50 -268 -26',2,metal);
        for(let i=0;i<6;i++)at(-230+i*24,3+i*2,0,1,()=>path('M0 0Q21 53 84 68',2,null,p.base));
        path('M-64 0 Q-53 95 90 134 Q19 93 13 25',4,p.base);
        for(let i=0;i<15;i++)oval(-193+i*16,-65+Math.sin(i*.52)*25+i*2,3,2,0,p.gem);
        jewel(-171,-19,6);star(-87,-74,17);
      });
      for(let i=0;i<10;i++)oval(-160+Math.sin(i*.7)*33,-140-i*9,i%5+2,i%5+2,1.7);
    }
    function hills(){
      path('M-340 152L-226 17L-159 33L-76 -64L-54 -53L-2 -128L107 -2L150 -29L337 153V336H-336Z',2,p.mid);
      path('M-113 -21L-76 -64L-54 -53L-2 -128L107 -2L32 -46L51 -8L-2 -51L-28 -32L-25 -58L-85 4L-72 -41Z',1,metal);
      path('M-355 53L-177 -29L-18 90L144 3L318 63V349H-353Z',2,p.base);
      for(let i=0;i<10;i++)at(0,121+i*11,0,1,()=>path('M-264 31Q-133 -46 13 0T297 -28',1.8));
    }
    function sakura(){
      moon(30,-110,105);hills();
      at(127,0,0,.85,()=>{
        path('M0 -203V-123M-4 -186H4',4);
        for(let i=0;i<4;i++)at(0,-116+i*58,0,1+i*.14,()=>{
          path('M-38 0H38V56H-38Z',2,p.base);
          path('M-78 4Q-40 10 0 -31Q40 10 78 4L58 18H-58Z',2.8,metal);
          path('M-20 25V41M0 25V41M20 25V41',6,null,p.gem);
        });
      });
      path('M-329 96 Q-200 -112 -153 -130 Q-57 -168 19 -269 M-226 -58 L-180 -207M-116 -142L-36 -151',9);
      for(const [x,y,k] of [[-244,-67,1.1],[-160,-148,.74],[-177,-210,.5],[-94,-181,.87],[-28,-244,.6],[-203,-86,.47],[-29,-160,.4]])at(x,y,x*.03,k,petal);
      for(let i=0;i<14;i++)at(185*Math.cos(i*1.9),33+i*11,i*1.2,.6,()=>path('M0 0Q-27 -5 -22 -24Q-2 -28 0 0',1,metal));
    }
    function rose(){
      repeat(12,i=>{
        path('M0 -278 Q-99 -207 0 -151 Q99 -207 0 -278Z',3,i%2?p.mid:p.base);
        path('M0 -256 Q-45 -211 0 -182 Q45 -211 0 -256Z',2,metal);
        at(0,0,pi/12,1,()=>{path('M0 -161V-231L-19 -251L0 -279L19 -251L0 -231',2);jewel(0,-253,8)});
      });
      oval(0,0,158,158,3,p.base);
      for(let i=0;i<5;i++)at(0,0,i*.49,1-i*.16,()=>{
        repeat(5,()=>path('M-99 -71Q-64 -164 -16 -134Q72 -163 92 -58Q48 1 -99 -71Z',3,p.mid));
      });
      jewel(0,0,25);
    }
    function crane(){
      moon(43,-16,175);
      for(let i=0;i<5;i++)at(-210+i*109,129+Math.sin(i)*67,0,.75,()=>{
        path('M-90 0H109Q132 -21 90 -21H34Q39 -55 -18 -55Q-51 -55 -59 -17H36M-47 12H155',3,null,p.gem);
      });
      at(0,-28,-.17,1,()=>{
        path('M-37 41Q-174 0 -243 -140Q-128 -108 -11 -49L64 4Z',3,p.base);
        path('M-253 125Q-124 -18 9 6C90 39 147 1 133 -94C127 -149 165 -170 188 -154L264 -126L182 -132C144 -126 177 -48 161 4Q132 98 -82 86Z',3,p.base);
        path('M-94 44C-128 -5 -94 -192 -191 -220Q-4 -213 75 -52L81 41Q26 92 -94 44Z',3,metal);
        for(let i=0;i<8;i++)at(-110+i*20,30-i*4,0,1,()=>path('M20 22Q51 -10 -47 -189Q-1 -106 20 22',2,null,p.mid));
        path('M-105 84L-248 146M-64 79L-210 159',3);
        jewel(174,-145,6);
      });
    }
    function lotus(){
      for(const a of [0,-.36,.36,-.78,.78,-1.19,1.19,-1.54,1.54])at(0,85,a,.93-Math.abs(a)*.17,()=>{
        path('M0 0C-125 -48 -92 -180 0 -261C92 -180 125 -48 0 0Z',4,p.mid);
        path('M0 0Q-55 -109 0 -235Q55 -109 0 0 M0 -31V-188',2,metal);
      });
      at(0,88,0,.83,()=>{path("M0 0C-88 -58 -62 -128 0 -188C62 -128 88 -58 0 0Z",3,p.mid);path("M0 -16Q-29 -78 0 -164Q29 -78 0 -16",2,metal)});
      for(const y of [117,132,152])oval(0,y,245-y*.34,y*.12,2);
      for(const a of [0,pi])at(0,0,a+.23,1,()=>{
        path('M-103 -218 C-20 -278 89 -252 140 -168 Q80 -213 55 -205 Q-32 -164 -103 -218 M140 -168Q182 -180 193 -151 Q144 -178 165 -115 Q127 -130 140 -168',2,metal);
        oval(-70,-219,6,6,0,p.base);path('M-31 -241 Q-4 -225 -28 -202',3,null,p.mid);
      });
    }
    function aurora(){
      moon(125,-168,40);
      const light=c.createLinearGradient(-100,-260,0,-6);
      light.addColorStop(0,p.gem+'00');light.addColorStop(.65,p.gem+'ad');light.addColorStop(1,p.gem+'12');
      path('M-345 -294H252L311 -111Q245 -139 184 -113T-18 -106T-194 -61T-338 -96Z',0,light);
      for(let i=0;i<9;i++)at(0,-i*7,0,1,()=>fade(.8-i*.08,()=>{
        path('M-316 -101Q-235 -46 -194 -61T-18 -106T184 -113T311 -111',2,null,p.gem);
      }));
      hills();
      for(const x of [-260,-221,-174,-143,207,245,171])at(x,157,0,1.2+.41*Math.sin(x),()=>{
        path('M0 -158L-23 -85L-12 -88L-32 -49L-20 -54L-43 -1H43L20 -54L32 -49L12 -88L23 -85Z',2,p.base);
      });
      at(-81,-165,.22,.45,flake);
    }
    // Motifs are drawn within the same 295 px medallion as the original designs.
    function crescent(x,y,r,tilt=0){
      at(x,y,tilt,r/100,()=>{
        path('M35 -94A100 100 0 1 0 98 20A85 85 0 0 1 35 -94Z',2,metal);
        path('M-44 -77Q-116 1 -34 72',1.8,null,p.mid);
      });
    }
    function clouds(y){
      for(const [x,dy,k] of [[-180,0,1.1],[158,26,1],[5,85,1.14]])at(x,y+dy,0,k,()=>{
        path('M-153 30Q-145 3 -91 5Q-62 -64 1 -25Q71 -62 90 12Q163 0 167 30V150H-153Z',3,p.base);
        path('M-114 30H112M-59 -6Q-18 -58 28 -4Q43 23 5 14Q-5 5 6 -3M-24 43H150',2);
      });
    }
    function cat(){
      crescent(-40,-36,234,-.23);
      star(120,-181,35);star(201,-72,13);star(164,-123,10);
      path('M-46 142C-185 233 76 307 175 217C239 160 160 114 136 157C121 191 169 185 159 169',29,null,metal);
      path('M-46 142C-185 233 76 307 175 217C239 160 160 114 136 157C121 191 169 185 159 169',22,null,p.mid);
      path('M-92 161Q-122 89 -77 19L-58 -5Q-104 -17 -111 -60L-120 -143L-58 -110Q-29 -120 12 -106L68 -147L70 -67Q79 -21 34 -3Q47 15 60 63L62 139Q106 169 45 169H-62Z',5,p.base);
      path('M-102 -113L-72 -98L-97 -82ZM49 -113L24 -98L51 -82Z',1,metal);
      path('M-83 -62Q-65 -44 -49 -62 M-2 -62Q15 -44 36 -62 M-35 -43L-27 -36L-19 -43Z M-44 -29Q-33 -21 -27 -36Q-12 -20 -8 -31',4);
      path('M-86 -41L-148 -50M-87 -33L-145 -24M36 -39L105 -52M38 -30L97 -21M-9 66L-11 147Q-35 150 -33 169M28 74L29 163',2.5);
      path('M-63 0Q-21 23 36 -1L38 10Q-16 38 -70 10Z',2,metal);jewel(-12,28,16);
      at(-111,151,.26,.57,petal);at(-152,118,-.46,.3,petal);
    }
    function fox(){
      oval(0,-35,222,222,2);oval(0,-35,210,210,2);
      mirror(()=>{
        path('M-95 -117Q-172 -213 -216 -217Q-247 -105 -173 -18L-157 74L-54 111Z',5,p.mid);
        path('M-109 -105Q-159 -156 -197 -184Q-205 -92 -157 -37Z',2,metal);
        path('M-163 -12Q-256 36 -215 142L-207 172M-151 -5Q-225 49 -192 133',4);
        jewel(-207,112,14);path('M-207 126L-227 168Q-208 186 -183 161Z',2,metal);
      });
      path('M0 -147C-86 -149 -163 -101 -176 -18C-197 104 -68 109 -39 164Q0 202 39 164C68 109 197 104 176 -18C163 -101 86 -149 0 -147Z',4,metal);
      mirror(()=>{
        path('M-152 -43Q-65 -68 -31 48Q-136 57 -152 -43Z',1,p.base,p.base);
        path('M-130 -26Q-80 -35 -49 31Q-117 30 -130 -26Z',1,p.gem,p.gem);
        path('M-92 -14Q-76 -3 -77 21Q-95 5 -92 -14Z',2,p.base,p.base);
        path('M-135 -72Q-73 -119 -37 -16Q-78 -62 -135 -72ZM-145 45Q-97 61 -60 88Q-135 80 -145 45Z',1,p.mid,p.mid);
        path('M-32 142Q-6 157 0 132',4,null,p.base);
      });
      path('M0 -139L-21 -89L0 -33L21 -89ZM-23 117Q0 104 23 117L0 136Z',2,p.base,p.base);
      jewel(0,-91,10);at(165,-109,.18,.81,petal);star(0,230,22);
    }
    function rabbit(){
      moon(10,-44,187);
      path('M-100 121C-123 58 -90 17 -59 4Q-138 -55 -94 -94C-184 -164 -167 -253 -123 -224Q-78 -200 -41 -119C-70 -261 -16 -276 6 -232Q23 -186 3 -115Q96 -108 97 -35Q97 -6 51 3C169 -35 227 97 137 144Q26 181 -100 121Z',5,p.base);
      path('M-81 -111Q-154 -189 -131 -207Q-101 -197 -64 -123M-24 -132Q-39 -217 -14 -227Q3 -221 -12 -142',3,metal);
      oval(172,49,42,39,3,p.mid);jewel(-59,-44,10);jewel(44,-44,10);
      path('M-27 -23Q-8 -6 -6 -27Q-1 -6 15 -23M-34 119Q-19 83 -35 52M22 127Q2 74 15 46M117 124Q160 67 91 60Q58 61 66 127',3);
      clouds(148);
      at(-239,59,-.98,1.15,leaves);at(-176,41,.35,.62,petal);at(-216,90,-.23,.4,petal);
      at(198,-106,-.13,.44,petal);at(233,-61,.4,.26,petal);
    }
    function paw(){
      repeat(12,()=>{star(0,-265,14);path('M-39 -234Q0 -281 39 -234',2)});
      path('M-132 13C-145 74 -73 89 -40 72Q0 51 40 72C73 89 145 74 132 13C118 -29 77 -26 67 -65C53 -128 -53 -128 -68 -65C-80 -23 -117 -32 -132 13Z',4,metal);
      mirror(()=>{
        at(-54,-162,-.2,1,()=>oval(0,0,37,51,3,metal));
        at(-143,-95,-.54,1,()=>oval(0,0,34,47,3,metal));
        path('M0 136Q-107 75 -143 115Q-137 196 0 144Q-90 199 -91 215L-46 197L-16 214Z',3,p.mid);
      });
      path('M0 29C-74 -15 -21 -44 0 -13C21 -44 74 -15 0 29Z',1,p.mid,p.mid);
      jewel(0,140,19);oval(0,187,35,33,3,metal);
      path('M-34 180H34M0 205V222',4,null,p.mid);oval(0,201,7,7,1,p.mid,p.mid);
    }
    function jelly(){
      for(let i=0;i<9;i++){
        const x=(i-4)*38;
        at(x,-30,0,1,()=>{
          const ribbon=new Path2D();
          for(let y=0;y<=288-3*(i-4)**2;y+=3){
            const u=(12+y*.05)*Math.sin(y*.042+i*.94)-.00055*y*y;
            if(y===0)ribbon.moveTo(u,y);else ribbon.lineTo(u,y);
          }
          c.lineWidth=i%2?7:3;c.strokeStyle=i%2?metal:p.gem;c.stroke(ribbon);
        });
      }
      path('M-199 -33C-210 -279 187 -293 198 -42Q182 -1 145 -29Q102 10 61 -23Q18 21 -23 -21Q-78 10 -108 -24Q-150 9 -199 -33Z',4,p.mid);
      for(const k of [-1,-.65,-.3,.3,.65,1]){
        c.beginPath();c.moveTo(0,-220);c.bezierCurveTo(k*94,-203,k*133,-139,k*177,-56);
        c.lineWidth=2.5;c.strokeStyle=metal;c.stroke();
      }
      path('M-198 -46Q-172 -82 -141 -64Q-110 -100 -65 -75Q-24 -106 8 -83Q60 -110 90 -74Q133 -92 157 -66Q180 -71 197 -44',5);
      for(let i=-4;i<=4;i++)jewel(i*42,-51+i*i,7);
      for(const [x,y,r] of [[-211,91,14],[-234,44,7],[207,149,10],[223,85,17],[-164,-182,9]])oval(x,y,r,r,2);
      star(8,-141,30);star(155,98,18);
    }
    function pearl(){
      for(let i=-4;i<=4;i++){
        at(0,118,i*.295,1-Math.abs(i)*.067,()=>{
          path('M0 0Q-45 -105 -55 -259C-58 -332 60 -332 55 -259Q35 -78 0 0Z',4,p.mid);
          path('M0 -13L-11 -237Q-7 -286 0 -295Q7 -286 11 -237Z',1,metal);
          jewel(0,-265,7);
        });
      }
      path('M-205 114 Q-165 206 0 226Q165 206 205 114Q111 51 0 97Q-111 51 -205 114Z',5,p.mid);
      oval(0,115,192,45,3,p.base);
      const g=c.createRadialGradient(-28,0,4,0,34,104);
      g.addColorStop(0,'#fff');g.addColorStop(.38,p.gem);g.addColorStop(.82,p.mid);g.addColorStop(1,'#ffecd0');
      oval(0,34,94,94,4,g);star(-32,-4,24,'#fff');
      for(let i=-8;i<=8;i++)jewel(i*21,174-i*i*.55,7-Math.abs(i)*.32);
      mirror(()=>{star(103,-74,22);star(194,-169,14)});
    }
    function waves(y,rows=7){
      for(let i=0;i<rows;i++)at(0,y+i*21,0,1,()=>{
        path('M-334 5Q-267 -12 -192 3T-46 0T111 2T305 -6',i%3?2:4);
        path('M-72 9Q-18 3 40 10T146 10',1.5,null,p.gem);
      });
    }
    function sail(){
      moon(-78,-102,106);
      path('M-222 74L-73 98H98L242 50Q184 147 136 151H-144Z',4,p.mid);
      path('M-190 99Q63 164 214 78L170 116Q-20 162 -175 118Z',1,metal);
      path('M-12 -230V103M-251 50L-12 104L250 25M-133 -74L-128 91',5);
      path('M-9 -217L93 -205L52 -184L-9 -174Z',2,metal);
      path('M-26 -184Q-101 -69 -206 49Q-80 37 -27 76Z',4,p.base);
      path('M3 -184Q145 -67 191 38Q101 14 3 68Z',3,metal);
      path('M23 -140Q105 -62 155 16Q103 2 31 31ZM-41 -120Q-104 -23 -164 27Q-109 15 -48 49Z',2,p.mid);
      path('M208 30Q166 -68 61 -140Q201 -62 242 17Z',2,p.mid);
      for(let x=-115;x<136;x+=31)oval(x,121-x*x*.00036,4,4,1,p.gem);
      waves(158);star(180,-133,26);
    }
    function beacon(){
      crescent(-131,-132,63,.35);waves(104,10);
      fade(.88,()=>path('M28 -116L-302 -63L-294 1L26 -98ZM90 -124L292 -163L304 -111L88 -103Z',0,metal));
      path('M-357 240L-104 159L-15 86L46 98L128 75L281 176L340 345H-320Z',4,p.base);
      at(57,0,0,1,()=>{
        path('M-32 -73L-57 104H57L32 -73Z',4,p.mid);
        path('M-53 72L47 25L42 -15L-48 29ZM-41 -14L33 -48V-73H19L-36 -49Z',2,metal);
        path('M-61 -85H61L47 -68H-47ZM-34 -143H34V-88H-34ZM-54 -147L0 -196L54 -147Z',3,metal);
        path('M-26 -137H26V-96H-26ZM-12 103V75A12 12 0 0 1 12 75V103Z',1,p.base);
        star(0,-115,16);jewel(0,-193,7);
      });
      for(let i=0;i<3;i++)at(-121-i*46,18+Math.sin(i*4)*26,0,1-i*.17,()=>path('M-26 -6Q-13 -9 0 6Q8 -6 27 -13',4));
      path('M-90 201L-14 142L-30 197L47 165M170 175L132 119L196 163',3);
    }
    function castle(){
      moon(20,-73,145);
      function tower(x,y,k){
        at(x,y,0,k,()=>{
          path('M-38 0H38V217H-38ZM-49 -6L0 -112L49 -6Z',3,p.base);
          path('M-49 -6H49L38 6H-38ZM-41 -13L0 -107L-7 -17Z',2,metal);
          path('M0 -108V-138L52 -126L0 -117',3,metal);
          path('M-10 65V41A10 10 0 0 1 10 41V65ZM-9 125V101A9 9 0 0 1 9 101V125Z',2,metal);
        });
      }
      tower(0,-104,1.04);for(const d of [-1,1]){tower(79*d,-45,.82);tower(d*167,38,.82)}
      path('M-144 164V45H-98V69H-43V45H43V69H98V45H144V171Z',4,p.mid);
      path('M-26 157V117Q0 72 26 117V157Z',3,metal);
      clouds(158);star(-175,-113,23);star(170,-144,14);
    }
    function umbrella(){
      crescent(-149,-151,67);
      for(let j=0;j<26;j++)at(-275+(j*53)%550,-254+(j*79)%460,.34,1,()=>path('M0 0V38',2,null,p.gem));
      at(-10,-13,.21,1,()=>{
        path('M0 -194V163C0 247 103 230 96 168',12,null,metal);
        path('M-246 26C-205 -208 196 -231 246 26Q210 -13 166 28Q108 -11 61 26Q0 -20 -61 26Q-108 -11 -166 28Q-210 -13 -246 26Z',4,p.mid);
        mirror(()=>{
          path('M0 -154Q-57 -117 -61 26Q-109 -10 -166 28Q-134 -123 0 -154Z',3,metal);
          path('M-231 -4Q-190 -38 -161 -5M-53 -2Q-24 -33 0 -28',2);
          jewel(-166,28,7);jewel(-63,26,6);
        });
        jewel(0,-166,11);path('M-243 21V91M245 21V85',2);
        at(-243,91,0,.35,petal);at(245,85,0,.35,petal);
      });
      at(-111,166,.12,.72,petal);at(-181,139,-.2,.38,petal);
      at(105,-166,.56,.44,petal);at(145,-193,-.46,.28,petal);
    }
    function book(){
      mirror(()=>{
        path('M0 203Q-112 134 -242 155L-230 -26Q-132 -51 0 26Z',4,p.base);
        path('M0 182Q-129 104 -220 133L-197 -61Q-61 -85 0 18Z',4,metal);
        path('M0 161Q-89 97 -191 106L-178 -45Q-77 -56 0 18Z',3,p.mid);
        for(let i=0;i<6;i++)at(-11,42+i*17,0,1,()=>path('M-10 0Q-55 -53 -146 -53',2));
        path('M-163 -116Q-59 -89 -87 -204Q-127 -257 -141 -193Q-139 -136 -32 -160',2);
        jewel(-151,-115,9);star(-170,-73,16);
      });
      path('M0 -242Q-8 -129 -83 -108Q-14 -97 0 2Q14 -97 83 -108Q8 -129 0 -242Z',4,metal);
      path('M0 -154L-18 -108L0 -60L18 -108Z',0,p.base);
      path('M77 139L90 224L114 197L140 203L128 122Z',2,p.base);
      jewel(106,148,9);star(165,-153,21);star(64,-211,12);
    }
    function hourglass(){
      at(0,0,.19,1,()=>{
        for(const a of [0,pi])at(0,0,a,1,()=>{
          path('M-158 -185H158V-213H-158ZM-123 -218Q-92 -259 0 -240Q92 -259 123 -218Z',3,metal);
          path('M-103 -181C-116 -54 -19 -37 -9 0H9C19 -37 116 -54 103 -181Z',4,p.mid);
          path('M-81 -166Q-82 -94 -44 -68',4,null,p.gem);
          path('M-142 -181L-130 0H-119L-124 -181M142 -181L130 0H119L124 -181',3,metal);
          jewel(0,-216,13);
        });
        path('M-88 -127Q-45 -137 6 -111Q58 -94 87 -129Q70 -75 29 -46L0 0Q-6 -34 -64 -82Z',2,metal);
        path('M-91 169Q-69 136 0 92Q49 121 91 169Z',2,metal);
        for(let j=0;j<10;j++)oval(Math.sin(j*34)*4,j*9,2+j%3,2+j%3,0,p.gem);
        for(const q of [-125,125])jewel(q,0,12);
      });
      star(-188,-65,28);star(190,111,18);
    }
    function lantern(){
      mirror(()=>{
        path('M0 -248C-119 -249 -83 -148 -55 -155M-128 -99Q-185 18 -145 129M-120 109L-92 -85',5);
        path('M0 -186C-40 -119 -87 -135 -147 -96L-120 -81H0Z',3,metal);
        path('M0 -154L-96 -101H0Z',1,p.mid);
      });
      path('M-107 -80L-141 116L-87 151H87L141 116L107 -80Z',4,p.mid);
      const g=c.createRadialGradient(0,16,5,0,16,119);g.addColorStop(0,'#fff');g.addColorStop(.55,p.gem);g.addColorStop(1,p.mid);
      path('M-66 -76L-83 142H83L66 -76Z',4,g);
      path('M0 -33Q7 13 37 18Q5 25 0 72Q-5 25 -37 18Q-7 13 0 -33Z',0,p.mid);
      path('M-143 112L-86 139H86L143 112L123 155L87 171H-87L-123 155Z',3,metal);
      path('M0 171V245M-11 195L-20 237M11 195L20 237',5);
      jewel(0,185,16);jewel(0,-180,14);
      for(const [x,y,k] of [[-211,-115,22],[174,-79,14],[212,56,27],[-199,99,18],[-88,193,12]]){oval(x,y,k*1.3,k*1.3,1);star(x,y,k)}
    }
    function music(){
      crescent(63,-136,96,.65);
      for(let i=0;i<5;i++)at(0,i*12,0,1,()=>path('M-310 32C-145 -100 58 163 319 -31',1.7));
      at(0,0,-.14,1,()=>{
        for(let i=0;i<11;i++)at(-114+i*23,0,0,1,()=>path('M0 '+(-157+65*Math.sin(pi*i/10))+'V'+(-33+i*23),3));
        path('M-159 -169Q-98 -158 -149 -33C-147 97 -8 219 109 230L157 209Q134 155 148 -146L120 -155Q86 94 110 183Q-31 146 -112 -39Q-81 -135 -100 -149Z',4,metal);
        path('M-164 -125C-241 -250 -102 -260 -26 -167Q66 -92 143 -186Q207 -178 135 -107Q72 -42 -54 -128Q-169 -234 -164 -125Z',5,p.mid);
        path('M-197 -175C-176 -261 -41 -117 1 -118Q82 -79 137 -138M-150 -63Q-98 125 56 185',3,null,p.base);
        jewel(-159,-193,17);jewel(141,-148,16);jewel(117,198,15);
      });
      for(const [x,y] of [[-185,153],[193,-54],[-215,11]])at(x,y,.24,.85,()=>{
        oval(0,0,17,12,2,metal);path('M16 0V-67Q20 -48 42 -36',6);
      });
    }
    function key(){
      at(0,0,.72,1,()=>{
        path('M-15 -54V222Q0 259 15 222V205H78V180H57V155H88V121H15V-54Z',4,metal);
        path('M0 -56V222M12 183H40V143H70',3,null,p.mid);
        for(let j=0;j<3;j++)at(0,-143,j*tau/3,1,()=>{
          path('M0 0C-167 -126 167 -126 0 0Z',4,p.mid);
          path('M0 -19C-119 -123 119 -123 0 -19Z',3,metal);
          jewel(0,-70,9);
        });
        at(0,-137,.15,.7,petal);
        path('M-40 -42H40L21 -22H-21Z',4,p.mid);jewel(0,-38,11);
      });
      for(const a of [0,pi])at(0,0,a+.58,1,()=>{
        path('M-234 -80Q-266 78 -115 185Q-78 204 -37 203',4);
        at(-227,24,-1.27,.63,leaves);at(-141,161,-.14,.83,leaves);
        at(-186,110,.41,.81,petal);at(-232,-31,-.13,.42,petal);
      });
      star(0,0,14);
    }
    function planet(){
      at(0,0,-.38,1,()=>{
        for(const s of [1,.89,.78])oval(0,0,276*s,76*s,3);
        oval(0,0,155,155,5,p.mid);
        c.save();c.beginPath();c.arc(0,0,154,0,tau);c.clip();
        for(let j=0;j<7;j++)at(0,-140+j*39,0,1,()=>{
          path('M-165 -31Q-94 -5 -2 -19T177 -21',4);
          path('M-165 -23Q-72 7 -2 -10T183 -6V1Q99 -14 -5 -1T-166 -16Z',2,metal);
        });
        path('M-112 -151C66 -70 125 102 29 172L200 161V-178Z',0,p.base+'9a');c.restore();
        path('M-278 0A278 80 0 0 0 278 0L224 0A224 56 0 0 1 -224 0Z',3,metal);
        path('M-253 0A253 67 0 0 0 253 0',3,null,p.mid);
        moon(-109,-202,26);moon(130,178,38);star(206,-112,26);star(-164,169,17);
      });
    }
    function teapot(){
      for(let j=0;j<3;j++)at(-84+j*53,-147-j%2*23,0,.92,()=>path('M0 0C-70 -55 64 -65 0 -134 M8 -20C-4 -50 48 -62 19 -98',3));
      oval(0,155,194,25,4,p.mid);oval(0,151,145,13,2);
      path('M80 -43C256 -167 280 113 86 85L91 65C225 72 242 -103 98 -21Z',4,p.mid);
      path('M-99 -67C-193 -15 -157 97 -88 120L-98 139H96L87 120C156 104 193 -21 95 -67Z',4,p.mid);
      path('M-117 68C-218 43 -198 -55 -265 -77L-201 -84C-167 -46 -160 1 -129 -19',5,p.mid);
      path('M-115 -69Q0 -155 115 -69Q0 -46 -115 -69Z M-110 105Q0 143 110 105 M-144 -23Q0 2 144 -23',3,p.base);
      jewel(0,-121,17);at(0,45,0,.86,flower);
      mirror(()=>at(46,65,-.2,.51,leaves));
      for(let j=-3;j<=3;j++)jewel(j*41,194-1.2*j*j,5);
    }
    function elixir(){
      path('M-52 -209L-42 -259H42L52 -209Z',3,metal);
      path('M-56 -205V-103C-56 -67 -201 -46 -183 106Q-164 234 0 243Q164 234 183 106C201 -46 56 -67 56 -103V-205Z',5,p.base);
      path('M-166 59Q-83 115 8 60T166 51C204 282 -197 290 -166 59Z',3,p.mid);
      path('M-160 71Q-117 129 13 76T159 74 M-149 43Q-142 -14 -83 -42 M-129 42Q-127 13 -104 -7',3);
      for(const y of [-208,-188,-127])at(0,y,0,1,()=>path('M-66 -7H66Q81 0 66 7H-66Q-81 0 -66 -7Z',2,p.mid));
      crescent(-20,98,79,-.4);star(12,47,39);star(82,111,23);star(-18,-37,20);
      path('M63 -130Q166 -165 178 -80',3);at(157,-135,.63,.42,bow);
      for(const [x,y,r] of [[-117,115,10],[54,-18,14],[118,71,9],[-23,-81,6],[-129,-108,16],[-98,-180,9],[184,-37,13]])jewel(x,y,r);
    }
    function swan(){
      moon(38,-120,102);waves(122);
      path('M-143 -64L-204 -33L-158 -41C-139 -112 -40 -68 -89 -12Q-250 141 -35 146Q136 153 229 44Q117 86 1 39Q-72 9 -87 73C-137 70 -23 0 -42 -69C-53 -137 -138 -126 -143 -64Z',4,p.base);
      path('M-152 -71L-204 -33L-154 -47Z',2,metal);jewel(-122,-81,5);
      for(let j=0;j<5;j++)at(-38,93,.126*j,1-j*.08,()=>{
        path('M0 2Q-63 -97 73 -121Q178 -134 237 -237Q236 -118 152 -39Q72 29 0 2Z',3,p.mid);
        path('M21 -14Q119 -33 180 -126',2);
      });
      for(let j=0;j<5;j++)oval(-15,151+j*10,140-j*18,7,2);
    }
    function postcard(){
      moon(-100,-111,78);
      for(let j=0;j<3;j++)at(41+j*52,-154+j%2*34,.13*j,.8-j*.09,()=>path('M-42 -5Q-9 -10 0 9Q12 -12 45 -4',4));
      waves(80,10);
      at(0,47,-.19,1,()=>{
        path('M-203 -98H203V132H-203Z',5,p.mid);
        c.setLineDash([14,11]);path('M-190 -84H190V117H-190Z',4);c.setLineDash([]);
        path('M-203 132L0 -14L203 132 M-203 -98L0 53L203 -98Z',4,p.base);
        at(0,43,0,.89,()=>{oval(0,0,44,44,4,p.mid);oval(0,0,35,35,2);star(0,0,27)});
      });
    }
    function stag(){
      moon(0,-58,122);
      mirror(()=>{
        for(const [x,y,s] of [[239,35,.83],[185,66,.69],[124,90,.47]])at(x,y,0,s,()=>{
          path('M0 -133L-48 -26H-25L-68 43H-38L-83 111H83L38 43H68L25 -26H48Z',2,p.mid);
          path('M0 -77V163M-26 38L0 63L37 23',2);
        });
        path('M27 -14C51 -109 185 -100 139 -237 M121 -117Q215 -136 215 -208 M92 -100Q62 -168 90 -247 M151 -165L182 -229 M141 -172L115 -205 M77 -166L45 -208 M184 -147L177 -178',9);
        path('M62 7Q95 -67 169 -49Q127 39 61 30Z',3,p.base);
        path('M65 21L138 -35',3);
      });
      path('M0 -38Q97 -40 81 55L42 154L0 192L-42 154L-81 55Q-97 -40 0 -38Z',4,p.mid);
      mirror(()=>{path('M31 97L25 45L66 23L47 65Z',3,p.base);jewel(43,52,6)});
      star(0,12,32);path('M-26 141Q0 128 26 141L0 162Z',3,metal);
      mirror(()=>at(10,224,-.13,1.2,leaves));
    }
    function luckycat(){
      oval(0,178,207,44,4,p.mid);oval(0,164,186,30,2);
      oval(7,74,128,116,4,p.base);
      at(24,96,-.36,1,()=>{oval(0,0,65,88,3,p.mid);oval(0,0,54,78,2);path('M0 -53V41M-31 -33H31M-17 -9H17V17H-17ZM-28 44H28',6)});
      path('M-126 -97L-135 -221L-47 -170Q7 -185 58 -165L150 -212L129 -92C208 74 -200 75 -126 -97Z',5,p.mid);
      mirror(()=>{
        path('M77 -151L121 -182L116 -126Z M42 -105Q71 -121 77 -88 M0 -54Q20 -24 42 -54 M81 -60L128 -69 M79 -48L124 -39',4,p.base);
        oval(87,155,44,30,3,p.mid);
      });
      path('M-15 -78H15L0 -61Z',3,metal);
      path('M-88 10Q0 40 88 10L77 36Q0 57 -77 36Z',3,p.base);
      at(0,51,0,.57,bell);
      path('M-94 105Q-215 163 -216 -44L-155 -53Q-153 19 -107 30Z',4,p.mid);
      oval(-190,-70,41,47,3,p.mid);
      for(let i=0;i<3;i++)oval(-213+i*22,-79,9,16,2,p.base);
      star(198,-83,35);star(-206,-169,20);
    }
    function greenhouse(){
      crescent(70,-168,64,.35);
      path('M-223 156V-48L0 -202L223 -48V156Z',4,p.base);
      mirror(()=>{
        path('M0 -202L76 -48V154H124V-48L0 -202 M216 -48H0 M221 -36H0M216 12H76 M216 63H76 M174 -45V158',2);
        for(let i=0;i<3;i++)at(95+i*50,181,0,.72+i*.09,()=>{
          path('M0 0V-122',3);at(0,-31,-1,.7,ivyLeaf);at(0,-27,.45,.65,ivyLeaf);
          at(0,-123,.17*i,.65,flower);
        });
      });
      path('M-59 153V8Q0 -73 59 8V153Z M0 -30V153 M-192 177H192 M-159 196H159 M-121 215H121',4,p.mid);
      jewel(0,-208,12);jewel(-13,88,6);jewel(13,88,6);
      at(0,-92,.45,.89,flower);
    }
    function mask(){
      mirror(()=>{
        at(51,-34,-.02,1.1,wing);
        path('M0 10Q57 -91 135 -56Q184 -27 261 -99Q228 -33 208 46Q162 153 55 103L0 145',5,p.mid);
        path('M37 42Q82 -17 172 12Q140 99 37 42Z',4,p.base);
        path('M23 51Q95 145 174 53 M35 26Q94 -43 173 -6L228 -52',2);
        for(let i=0;i<5;i++)jewel(57+i*23,112-i*i*1.7,5);
        at(124,142,0,.65,()=>{path('M0 0Q38 40 0 70Q-38 40 0 0Z',3,p.mid);jewel(0,41,8)});
      });
      jewel(0,9,20);star(0,-43,26);star(0,188,20);
    }
    function bot(){
      path('M0 -208V-169',7);jewel(0,-222,18);
      mirror(()=>{
        oval(157,-69,23,42,4,p.mid);
        at(125,97,-.57,1,()=>{path('M-31 -44Q0 -79 31 -44V31Q0 72 -31 31Z',4,p.mid);path('M-30 6H30',3)});
      });
      path('M-95 45H95L82 130Q0 184 -82 130Z',4,p.mid);
      path('M-153 -114Q-153 -172 -78 -172H78Q153 -172 153 -114V-11Q153 45 97 45H-97Q-153 45 -153 -11Z',5,p.mid);
      path('M-120 -68Q-120 -123 -73 -123H73Q120 -123 120 -68V-44Q120 4 73 4H-73Q-120 4 -120 -44Z',4,p.base);
      mirror(()=>{oval(60,-65,14,24,0,metal);oval(60,-77,5,5,0,'#fff')});
      path('M-19 -43Q0 -22 19 -43 M-65 75H65 M-58 111H-30 M30 111H58',4);
      jewel(0,112,13);
      for(let i=0;i<4;i++)oval(0,184+i*14,48+i*11,5+i,2);
      star(199,-122,20);star(-201,46,30);
    }
    function balloon(){
      clouds(142);
      at(0,-58,0,1,()=>{
        path('M-86 83L-41 210H41L86 83M-43 109L-18 195M43 109L18 195',3);
        for(let i=0;i<4;i++){
          const w=166-i*43;
          at(0,0,0,1,()=>{c.scale(w/166,1);
            path('M0 -172C-185 -170 -225 1 -83 107L-43 137H43L83 107C225 1 185 -170 0 -172Z',4,i%2?p.mid:p.base);
          });
        }
        path('M-152 6Q-118 81 -74 31Q0 95 74 31Q118 81 152 6 M-47 138H47 M-49 192H49L38 242H-38Z',4,p.mid);
        for(const x of [-74,74])jewel(x,32,10);
        for(let i=-2;i<3;i++)path('M'+i*15+' 203v23',3);
        star(0,-47,35);
      });
    }
    function locomotive(){
      moon(99,-115,92);
      for(let i=6;i>=0;i--)oval(-121+i*31,-119-13*i,23+i*5,20+i*3,3,p.mid);
      path('M-234 123H229 M-201 144H221 M-151 172H150 M-114 202H105',4);
      path('M-176 32V-50H35V-115H171V43H221V76H-156L-221 109L-194 64Z',5,p.mid);
      path('M-158 -50V-81L-178 -107H-85L-104 -81V-50Z M16 -115H192L181 -138H26Z M55 -92H93V-36H55Z M110 -92H150V-36H110Z',3,p.base);
      path('M-192 26H171 M-96 -47V23 M-84 -47V23 M1 -48V24 M-185 -13L-246 -40 M-185 0L-256 0 M-185 13L-246 42',4);
      jewel(-182,-1,14);
      for(const [x,r] of [[-114,35],[-31,45],[69,48],[156,32]])at(x,121-r,0,1,()=>{oval(0,0,r,r,4,p.base);repeat(10,()=>path('M0 0V-'+(r-5),2));jewel(0,0,10)});
      path('M-115 89L70 77L155 86',5);
    }
    function pagoda(){
      moon(111,-103,106);
      path('M0 -265V-135',4);for(let i=0;i<4;i++)jewel(0,-235+15*i,5+i);
      for(let i=4;i>=0;i--)at(0,-137+i*70,0,.62+i*.125,()=>{
        path('M-104 -7H104V69H-104Z',3,p.mid);
        for(let j=-3;j<=3;j++)path('M'+j*28+' 7v42',5);
        path('M-177 -40Q-128 -4 0 -75Q128 -4 177 -40Q123 11 0 3Q-123 11 -177 -40Z',3,p.base);
        path('M-141 -18Q0 13 141 -18',3);jewel(-145,1,6);jewel(145,1,6);
      });
      clouds(191);
    }
    function seahorse(){
      for(const [x,y,r] of [[-164,-172,14],[-196,-132,8],[133,56,14],[167,9,8],[176,-43,21],[-145,49,12]])oval(x,y,r,r,3);
      mirror(()=>at(200,229,.13,1,()=>path('M0 0Q-103 -101 -13 -202Q-63 -121 -5 -63Q33 -88 13 -153Q80 -87 -8 -21 M-54 -58Q-114 -71 -86 -145Q-75 -77 -54 -58',3,p.mid)));
      path('M56 -115L144 -83L106 -57L160 -17L113 0L139 44L76 62L58 95L37 86Z',3,p.base);
      path('M-179 -90L-93 -118Q-77 -193 0 -184L13 -224L41 -186L80 -202L72 -158Q164 -89 72 31Q21 87 -13 117C-116 208 98 235 58 154C47 128 22 150 31 168C-9 151 39 88 84 132C153 216 2 289 -83 192Q-114 151 -65 84Q-121 16 -33 -37Q-9 -59 -32 -91L-160 -51Z',4,p.mid);
      jewel(-50,-137,13);
      path('M-60 94Q95 0 28 -113 Q8 -151 -15 -161 M-33 40Q-62 25 -34 4L12 6Q4 34 -33 40Z',3);
      for(let i=0;i<9;i++)jewel(51+32*cos(i*.38),-119+i*22,6);
      for(let i=0;i<4;i++)at(-23-i*9,78+i*15,.2,1,()=>path('M-24 -11L7 6',2));
    }
    function oasis(){
      moon(60,-70,116);
      for(let j=0;j<4;j++)at(0,10+j*46,0,1,()=>{
        path(j%2?'M-341 0Q-172 -118 23 1T345 -18V300H-341Z':'M-341 0Q-172 117 23 1T345 18V300H-341Z',3,j%2?p.base:p.mid);
        path('M-233 32Q-104 78 -8 27',2);
      });
      for(const [x,y,k] of [[144,117,.72],[-155,158,1.04]])at(x,y,0,k,()=>{
        path('M-12 0Q-40 -116 16 -235Q-16 -110 13 0Z',3,metal);
        for(let i=-3;i<=3;i++)at(15,-229,i*.63,1,()=>path('M0 0Q-45 -74 32 -134Q14 -89 17 -77L5 -84L16 -61Q32 -32 0 0Z',2,p.mid));
      });
      for(let i=0;i<5;i++)oval(0,141+i*14,109-i*15,4,1.8);
      for(let j=0;j<3;j++)at(36+j*45,-126-16*(j%2),0,.7,()=>path('M-31 0Q-5 -13 0 9Q9 -6 31 -7',4));
    }
    function rocket(){
      at(-176,-109,-.35,.65,()=>{oval(0,0,75,75,4,p.mid);oval(0,0,116,15,5)});
      at(0,-4,.58,1,()=>{
        mirror(()=>{
          path('M61 -2Q164 28 147 149L64 85Z',4,p.mid);
          path('M120 178V73M93 217V127M75 185V142',2);
        });
        path('M-38 108Q-61 168 0 268Q61 168 38 108Z',4,p.mid);
        path('M-16 114Q-29 163 0 205Q29 163 16 114Z',0,metal);
        path('M0 -251Q-129 -138 -65 85H65Q129 -138 0 -251Z',4,p.base);
        path('M0 -251Q-39 -217 -60 -156Q0 -175 60 -156Q39 -217 0 -251 M-66 84H66L52 113H-52Z',4,p.mid);
        oval(0,-71,52,52,4,p.mid);oval(0,-71,39,39,3);star(0,-71,21);
        path('M-73 50H73 M-77 33H77 M0 -2V68',4);
      });
      star(172,68,33);star(117,162,22);
    }
    function city(){
      at(0,-68,0,1,()=>{
        c.save();c.beginPath();c.arc(0,0,145,0,tau);c.clip();
        for(let j=0;j<13;j++)path('M-146 '+(-145+j*23)+'h300',22-j*1.45,null,metal);
        c.restore();
      });
      for(let i=-5;i<=5;i++){
        const h=[108,204,157,94,143,106,131,235,137,185,92][i+5];
        at(i*49,87-h,0,1,()=>{
          path('M-26 0H26V'+h+'H-26Z',3,p.base);
          if(h>150)path('M-16 0V-22H13V0M0 -22V-57 M-17 13V'+(h-16),4);
          for(let j=0;j<(h-27)/19;j++)for(let k=0;k<2;k++)if((i+j*7+k)%3)path('M'+(k*16-7)+' '+(j*19+14)+'h6',6);
        });
      }
      path('M-310 89H310',4);
      for(let i=0;i<16;i++)at(0,99+i*10,0,1,()=>path('M'+(-106+i*5+Math.sin(i*9.3)*23)+' 0h'+(206-i*11),3));
    }
    function reverseArt(kind){
      // Use local coordinates inside the medallion, with bright highlights on the smaller details.
      const dream=patternGroups['绮梦'].includes(kind),journey=patternGroups['远游'].includes(kind);
      const original=metal;
      if(dream||journey){
        metal=c.createLinearGradient(-185,-227,196,251);
        [p.gem,p.colors[1],p.gem,p.colors[0],p.colors[1],p.gem].forEach((col,i)=>metal.addColorStop(i/5,col));
      }
      at(512,487,0,1,()=>{
        fade(.38,()=>field(190));
        if(dream)repeat(24,()=>path('M-44 -319Q-30 -351 0 -346Q30 -351 44 -319L0 -302Z',2,p.mid));
        if(journey)repeat(8,()=>path('M-134 -297L-105 -325H-21L0 -355L21 -325H105L134 -297',4,p.mid));
        oval(0,0,328,328,3,p.base);
        oval(0,0,307,307,2);oval(0,0,299,299,2);
        repeat(72,i=>{
          if(i%9===0)star(0,-318,22);
          else if(i%3===0)jewel(0,-317,5);
          else path('M0 -312V-322',2);
        });
        c.save();c.beginPath();c.arc(0,0,295,0,tau);c.clip();
        const glow=c.createRadialGradient(25,-76,20,0,0,322);
        glow.addColorStop(0,p.mid);glow.addColorStop(1,p.base);
        c.fillStyle=glow;c.fillRect(-310,-310,620,620);field(136,300);
        ({astro,whale,sakura,rose,crane,lotus,aurora,
          cat,fox,rabbit,paw,jelly,pearl,sail,beacon,castle,umbrella,book,hourglass,lantern,music,key,planet,
          teapot,elixir,swan,postcard,stag,luckycat,greenhouse,mask,
          bot,balloon,locomotive,pagoda,seahorse,oasis,rocket,city})[kind]();
        c.restore();
        mirror(()=>{
          path('M-345 -44Q-368 0 -345 44Q-335 2 -345 -44 M-377 -75V75',2);
          star(-377,0,23);
        });
      });
      metal=original;
    }
    function tail(kind,empty){
      at(512,1414,0,1,()=>{
        mirror(()=>path('M-225 -39 Q-156 -38 -101 -10 T-16 0 M-169 -23 Q-98 17 -52 7',1.8));
        star(0,0,24);jewel(-84,0,5);jewel(84,0,5);
      });
      if(!empty)return;
      at(512,1194,0,1,()=>{
        mirror(()=>{
          path('M-326 5 Q-299 -18 -266 0 T-89 0 M-307 12 Q-205 36 -118 7',2);
          star(-277,-4,15);jewel(-173,6,5);
          for(let j=0;j<4;j++)star(-104-j*42,Math.sin(j*3+1)*47,5+j);
        });
        if(kind==='sakura')at(0,0,.17,1.3,petal);
        else if(kind==='aurora')flake();
        else if(kind==='butterfly'){mirror(()=>path('M0 0Q-89 -110 -68 -21Q-54 19 0 0Q-69 39 -30 46Q-5 48 0 0Z',3,p.mid));jewel(0,0,7)}
        else if(kind==='rose'||kind==='lotus')at(0,0,0,1.43,flower);
        else if(kind==='whale')path('M-81 -60Q-33 -66 0 -15Q39 -69 81 -60Q66 -13 19 -9L0 57L-19 -9Q-66 -13 -81 -60Z',3,p.mid);
        else if(kind==='crane')at(-70,10,.2,1.05,leaves);
        else if(['cat','fox','rabbit','paw'].includes(kind))at(0,0,0,.29,paw);
        else if(['jelly','pearl','sail','beacon'].includes(kind))at(0,0,0,.29,pearl);
        else if(['castle','umbrella','key'].includes(kind))at(0,0,.25,1.23,petal);
        else if(['planet','music','book','hourglass','lantern'].includes(kind)){crescent(-9,2,59,.05);star(26,-18,24)}
        else if(kind==='luckycat')at(0,0,0,1.2,bell);
        else if(kind==='locomotive')gear(68);
        else if(kind==='seahorse')at(0,47,0,1.35,fanShell);
        else if(kind==='stag'||kind==='greenhouse')mirror(()=>at(0,32,.5,1.3,ivyLeaf));
        else if(['teapot','mask','postcard'].includes(kind))bow();
        else if(['swan','elixir','oasis','pagoda'].includes(kind)){crescent(-7,4,56);star(17,-9,25)}
        else if(['bot','rocket','city','balloon'].includes(kind)){
          at(0,0,-.32,1,()=>{oval(0,0,50,50,3,p.mid);oval(0,0,85,10,3);jewel(68,6,7)});
        }else at(0,0,0,.31,astro);
      });
    }
    return {border,reverseArt,tail};
  }
  return {setGroups,frameGroups,frames,palettes,patterns,patternGroups,effects,effectGroups,sets,tools};
})();
