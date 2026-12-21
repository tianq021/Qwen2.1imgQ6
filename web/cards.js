'use strict';

// When an older service is still running, use only a directory selected by the user.
const localCardFiles=(()=>{
  let directory=null,rootLabel='';
  const albumName='幻彩卡片';
  async function choose(reset=false){
    if(!reset&&directory&&await directory.queryPermission({mode:'readwrite'})==='granted')return directory;
    if(!window.showDirectoryPicker)throw new Error('请用电脑上的 Edge 或 Chrome 选目录，或重启工作台服务后再保存');
    const picked=await window.showDirectoryPicker({id:'qwen-card-folder',mode:'readwrite'});
    const exact=picked.name===albumName;
    directory=exact?picked:await picked.getDirectoryHandle(albumName,{create:true});
    rootLabel=exact?albumName:picked.name+' / '+albumName;
    return directory;
  }
  async function write(folder,name,blob){
    const handle=await folder.getFileHandle(name,{create:true});
    const out=await handle.createWritable();
    try{await out.write(blob);await out.close()}
    catch(error){await out.abort().catch(()=>{});throw error}
  }
  async function save(root,form,layout,source){
    if(source.id!==layout.image_id||source.sha256!==layout.image_sha256||source.tag==='blocked'||source.deleted)
      throw new Error('原图已更新或不可用，请重新选图');
    const d=new Date(),pad=n=>String(n).padStart(2,'0');
    const stamp=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'_'+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds());
    const title=layout.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/^[ .]+|[ .]+$/g,'')||'未题名';
    const folder=stamp+'_'+title+'_'+crypto.randomUUID().slice(0,8);
    try{
      await root.getDirectoryHandle(folder);
      throw new Error('卡片文件夹重名，请重新保存');
    }catch(error){if(error.name!=='NotFoundError')throw error}
    const dest=await root.getDirectoryHandle(folder,{create:true});
    const files=[];
    for(const [key,name] of [['front','卡面.png'],['back','卡背.png']]){
      if(!form.has(key))continue;
      await write(dest,name,form.get(key));files.push(name);
    }
    const snapshot={format:'qwen-atelier-card-v1',layout,files,generation:source.config||{},
      source:{name:source.name,width:source.width,height:source.height}};
    await write(dest,'参数.json',JSON.stringify(snapshot,null,2));
    return {folder,files,path:rootLabel+' / '+folder};
  }
  function validate(layout){
    const {image_id,image_sha256,title,show_front_title=true,caption,frame,pattern,palette,effect,foil,intensity,fit,zoom,x,y}=layout;
    const level=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
    const allowed=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
    if(typeof image_id!=='string'||typeof image_sha256!=='string'||!/^[0-9a-f]{32}$/.test(image_id)||
       !/^[0-9a-f]{64}$/.test(image_sha256)||typeof title!=='string'||title.length>16||
       typeof show_front_title!=='boolean'||typeof caption!=='string'||caption.length>80||caption.split(/\r\n?|\n/).length>6||
       !allowed(CardArt.frames,frame)||!allowed(CardDesign.patterns,pattern)||
       (palette!=='auto'&&!allowed(CardDesign.palettes,palette))||!allowed(CardDesign.effects,effect)||
       typeof foil!=='boolean'||!level(intensity,150)||!['cover','contain'].includes(fit)||
       !Number.isFinite(zoom)||zoom<1||zoom>3||!level(x,100)||!level(y,100))
      throw new Error('卡片参数无效，请选择原始的「参数.json」');
    return {image_id,image_sha256,title,show_front_title,caption,frame,pattern,palette,effect,foil,intensity,fit,zoom,x,y};
  }
  return {choose,save,validate};
})();

const atelierCards=(()=>{
  const el=name=>document.getElementById('hc-'+name);
  const styleKeys=['frame','pattern','palette','effect','foil','intensity'];
  const groups={frame:'frames',pattern:'patterns',palette:'palettes',effect:'effects'};
  const {sets,setGroups,frameGroups,patterns,patternGroups,palettes,effects,effectGroups}=CardDesign;
  const filtersByField={set:setGroups,frame:frameGroups,pattern:patternGroups,effect:effectGroups};
  const selected={};
  const defaults={title:'',caption:'',frame:'lace',pattern:'butterfly',palette:'auto',effect:'rainbow',intensity:100,foil:true,fit:'contain',zoom:1,x:50,y:50};
  let active=null,viewer=null,front=null,reverse=null,picture=null,baseline='';
  let epoch=0,albumEpoch=0,count=0,drawing=0,busy=false,opened=false;
  const text=(name,value)=>{el(name).textContent=value};
  const show=(name,on)=>{el(name).hidden=!on};
  function notice(message=''){text('result',message);show('result',!!message)}
  function updatePanels(){
    show('welcome',!count&&!active&&!el('result').textContent);
    show('album',count>0);
    show('editor',!!viewer);
    if(inStudio())syncCanvas();
  }
  function lock(value){
    busy=value;
    for(const control of el('editor').querySelectorAll('button,input,select,textarea')) control.disabled=value;
    for(const id of ['choose','restore','current','compose'])el(id).disabled=value;
    el('save').disabled=value || (!!active?.id&&!dirty());
  }
  function dirty(){return !!viewer&&JSON.stringify(read())!==baseline}
  function canClose(){return !busy&&(!dirty()||confirm('这次排版尚未保存到卡册，确定离开吗？已导出的文件会保留。'))}
  function clear(){
    epoch++;
    cancelAnimationFrame(drawing);drawing=0;
    viewer?.destroy();viewer=null;
    active=picture=front=reverse=null;
    baseline='';paintedFront=paintedBack=null;
    show('saved',false);el('saved').firstElementChild.textContent='';
    text('source','');el('source').removeAttribute('title');
    el('caption').value=el('title').value='';
    page('sets');
    notice();markCurrent();updatePanels();
  }
  function markCurrent(){
    for(const btn of el('shelf').querySelectorAll('[data-key]'))btn.setAttribute('aria-current',String(+btn.dataset.key===active?.id));
  }
  function leave(){
    if(!canClose())return false;
    opened=false;albumEpoch++;count=0;
    if(el('picker').open)el('picker').close();
    if(el('download-dialog').open)el('download-dialog').close();
    el('shelf').replaceChildren();clear();return true;
  }
  function color(node,p){
    node.style.setProperty('--stone',p.base);
    node.style.setProperty('--edge',p.gem);
    node.style.setProperty('--mid',p.mid);
  }
  function page(name){
    for(const b of el('tabs').children)b.setAttribute('aria-pressed',String(b.dataset.page===name));
    for(const box of el('editor').querySelectorAll('[data-design]'))box.hidden=box.dataset.design!==name;
    if(name==='patterns')viewer?.showBack(true);
    for(const field in filtersByField)if(name===field+'s')showGroup(field,'all',true);
    if(name==='fit')viewer?.showBack(false);
  }
  for(const b of el('tabs').children)b.onclick=()=>page(b.dataset.page);
  function button(id,key,name,onClick){
    const b=document.createElement('button');
    b.type='button';b.dataset.value=key;b.setAttribute('aria-pressed','false');
    b.setAttribute('aria-label',name);b.title=name;b.onclick=onClick;b.textContent=name;
    el(id).append(b);return b;
  }
  function setChoice(field,key){
    selected[field]=key;
    for(const btn of el(groups[field]).children)btn.setAttribute('aria-pressed',String(btn.dataset.value===key));
    if(field==='pattern')text('pattern-info','已选 · '+patterns[key]);
    if(field==='effect'){
      text('effect-info',effects[key]);
      const tips={wand:'在卡面上移动鼠标或用手指划过，星光会跟着轨迹消散。',peek:'在卡面上移动鼠标或拖动，小猫的目光会跟着你。'};
      el('effect-tip').textContent=(tips[key]||'移动鼠标或拖动卡片试试。')+'互动 HTML 可切换光效，PNG 保存静态画面。';
    }
  }
  function showGroup(field,key,reveal=false){
    const filters=filtersByField[field];
    const keys=key==='all'?null:filters[key];
    for(const b of el(field+'-groups').children)b.setAttribute('aria-pressed',String(b.dataset.value===key));
    const grid=el(field+'s');
    for(const b of grid.children){
      const value=field==='set'?sets[Number(b.dataset.value)].name:b.dataset.value;
      b.hidden=!!keys&&!keys.includes(value);
    }
    grid.scrollTop=0;
    if(reveal){
      const chosen=grid.querySelector('[aria-pressed="true"]');
      if(chosen&&!chosen.hidden){
        const offset=chosen.getBoundingClientRect().bottom-grid.getBoundingClientRect().bottom;
        if(offset>0)grid.scrollTop=offset+3;
      }
    }
  }
  function applyStyle(layout){
    for(const field in groups)setChoice(field,layout[field]);
    el('foil').checked=layout.foil;el('intensity').value=layout.intensity;
  }
  function choose(field,key){
    setChoice(field,key);
    if(field==='pattern')viewer?.showBack(true);
    if(field==='effect'){
      el('foil').checked=true;
      if(+el('intensity').value===0)el('intensity').value=100;
    }
    queueDraw();
  }
  let built=false,swatchKey='';
  function effectSample(kind){
    // A crop of the same procedural artwork, frozen so the picker stays quiet.
    const canvas=document.createElement('canvas');
    canvas.width=212;canvas.height=92;
    const c=canvas.getContext('2d');
    const bg=c.createLinearGradient(0,0,212,92);
    bg.addColorStop(0,'#10162b');bg.addColorStop(.55,'#263457');bg.addColorStop(1,'#19152b');
    c.fillStyle=bg;c.fillRect(0,0,212,92);
    const [x,y,scale,angle=0]=({
      blossom:[53,246,2.25,.44],snow:[335,114,1.78,.36],firefly:[87,172,1.02,1.14],
      bubble:[50,243,1.2,1.06],maple:[50,250,2.45,-.25],wings:[75,386,2.16,-.22],
      nebula:[54,151,.92,1.4],orbit:[109,53,1.38,.8],zodiac:[54,80,1.13,1.26],
      prism:[61,159,.87,1.37],ripple:[356,84,.98],fireworks:[46,83,1.42],
      paws:[71,255,1.48,-.98],koi:[95,106,1.32,-.82],jelly:[67,448,1.04],
      cranes:[34,339,1.85,.32],feather:[83,216,1.56,1.32],rabbit:[47,106,.92],
      hearts:[55,432,2.18],roses:[54,223,1.71],lanterns:[339,72,1.85,-.18],
      music:[163,63,1.12],letters:[329,179,1.44],chimes:[65,92,.89],
      sigil:[54,77,.87],thunder:[50,219,.95,1.3],clockwork:[61,70,.94],
      aurora:[183,73,.83],flames:[184,550,1.03],surf:[224,551,1.12],
      teatime:[57,527,1.2],potion:[66,94,1.18],swans:[200,523,1.03],planes:[72,148,1.08],
      spores:[59,536,1.35],bells:[54,76,1.25],seeds:[56,445,1.55],confetti:[48,123,.69,1.18],
      balloons:[58,65,.97],train:[165,525,1.02],clouds:[60,77,1.05],shoal:[310,270,.88,.86],
      pulse:[48,267,1.03,1.01],dunes:[200,543,.85],warp:[200,300,.41],skyline:[224,548,.94],
      wand:[200,300,1.28],peek:[56,544,1.07]
    })[kind]||[60,210,.9,Math.PI/2];
    c.translate(106,46);c.rotate(angle);c.scale(scale,scale);c.translate(-x,-y);
    paintCardMotion(c,kind,3.6,0,0,'#a4e8ff');
    return canvas;
  }
  function buildOptions(){
    if(built)return;
    built=true;
    for(const [key,{name}] of Object.entries(CardArt.frames)){
      const b=button('frames',key,name,()=>choose('frame',key));
      b.dataset.frame=key;b.prepend(document.createElement('canvas'));
    }
    for(const [field,items] of Object.entries({set:sets,frame:CardArt.frames,pattern:patterns,effect:effects})){
      const filters=filtersByField[field];
      button(field+'-groups','all','全部 '+Object.keys(items).length,()=>showGroup(field,'all',true));
      for(const name of Object.keys(filters))button(field+'-groups',name,name,()=>showGroup(field,name));
    }
    for(const [key,name] of Object.entries(patterns)){
      const b=button('patterns',key,name,()=>choose('pattern',key));
      b.prepend(document.createElement('canvas'));
    }
    for(const [key,name] of Object.entries(effects)){
      const b=button('effects',key,name,()=>choose('effect',key));
      if(effectGroups['经典'].includes(key)){
        const swatch=document.createElement('i');
        if(applyCardFinish(swatch,key))swatch.className='hc-finish';
        b.prepend(swatch);
      }
      else b.prepend(effectSample(key));
    }
    for(const [key,p] of Object.entries({auto:{name:'跟随卡框'},...palettes})){
      const b=button('palettes',key,p.name,()=>choose('palette',key));
      b.textContent='';if(key!=='auto')color(b,p);
    }
    sets.forEach((preset,i)=>{
      const b=button('sets',String(i),preset.name,()=>{
        applyStyle(preset);viewer?.showBack(true);queueDraw();
      });
      const canvas=CardArt.canvas();canvas.width=176;canvas.height=264;
      CardArt.paint(canvas,{...defaults,...preset,title:preset.name},null,true,[0,0,1024,1536]);
      b.title=[preset.name,CardArt.frames[preset.frame].name,patterns[preset.pattern],effects[preset.effect]].join(' · ');
      b.prepend(canvas);
    });
  }
  function reflectStyle(layout){
    const p=CardArt.scheme(layout);
    text('tone',layout.palette==='auto'?'跟随卡框 · '+CardArt.frames[layout.frame].name:p.name);
    for(const [i,b] of Array.from(el('sets').children).entries()){
      b.setAttribute('aria-pressed',String(styleKeys.every(key=>layout[key]===sets[i][key])));
    }
    const key=layout.frame+'/'+layout.palette;
    if(swatchKey!==key){
      swatchKey=key;
      for(const b of el('frames').children)CardArt.sample(b.firstChild,{...layout,frame:b.dataset.value},false);
      for(const b of el('patterns').children)CardArt.sample(b.firstChild,{...layout,pattern:b.dataset.value},true);
      color(el('editor'),p);
    }
    el('effects').classList.toggle('muted-effects',!layout.foil);
    el('intensity').nextElementSibling.value=layout.intensity+'%';
    viewer?.lighting(layout.effect,layout.intensity,p.gem);
    viewer?.foil(layout.foil&&layout.intensity>0);
  }
  function read(){
    return {
      image_id:active.image_id,image_sha256:active.image_sha256,
      title:el('title').value.trim(),show_front_title:el('front-title').checked,caption:el('caption').value.trim(),
      ...selected,intensity:el('intensity').valueAsNumber,
      foil:el('foil').checked,fit:el('fit').value,zoom:el('zoom').valueAsNumber/100,
      x:el('x').valueAsNumber,y:el('y').valueAsNumber
    };
  }
  function fill(layout){
    el('front-title').checked=layout.show_front_title;
    for(const f of ['title','caption','fit','x','y'])el(f).value=layout[f];
    el('zoom').value=Math.round(layout.zoom*100);
    buildOptions();applyStyle(layout);
    for(const field in filtersByField)showGroup(field,'all',true);
  }
  let paintedFront,paintedBack;
  function draw(){
    if(!active||!picture)return;
    const layout=read();
    for(const f of ['zoom','x','y'])el(f).nextElementSibling.value=el(f).value+'%';
    const common=[layout.frame,layout.palette];
    const a=JSON.stringify([...common,layout.show_front_title?layout.title:'',layout.fit,layout.zoom,layout.x,layout.y]);
    const b=JSON.stringify([...common,layout.title,layout.pattern,layout.caption]);
    if(a!==paintedFront){CardArt.paint(front,layout,picture);paintedFront=a}
    if(b!==paintedBack){CardArt.paint(reverse,layout,null,true);paintedBack=b}
    reflectStyle(layout);
    el('save').disabled=busy|| (!!active.id&&!dirty());
  }
  function queueDraw(){
    if(!drawing)drawing=requestAnimationFrame(()=>{drawing=0;draw()});
  }
  function markSaved(){
    text('edit-state',active.id?'卡片 #'+String(active.id).padStart(3,'0'):'制卡预览');
    text('save',active.id?'保存更改':'保存到卡册');
    show('remove',!!active.id);markCurrent();
    el('save').disabled=busy||!!active.id;
  }
  async function album(){
    const stamp=++albumEpoch;
    const cards=await api('/cards');
    if(stamp!==albumEpoch||!opened)return;
    const shelf=el('shelf');
    shelf.replaceChildren();
    for(const card of cards){
      const btn=document.createElement('button'),img=new Image();
      btn.dataset.key=card.id;btn.type='button';color(btn,CardArt.scheme(card));
      img.loading='lazy';img.alt='';img.src='/api/images/'+card.image_id+'/file?thumb=true';
      const name=document.createElement('strong'),meta=document.createElement('small');
      name.textContent=card.title||'未题名';meta.textContent='#'+String(card.id).padStart(3,'0')+' · '+CardArt.frames[card.frame].name+' · '+patterns[displayPattern(card)];
      btn.append(img,name,meta);
      btn.onclick=()=>{if(canClose())select(card.image_id,card)};
      const entry=document.createElement('div'),download=document.createElement('button');
      entry.className='hc-entry';
      download.type='button';download.className='hc-shelf-download';download.textContent='↓ 下载';
      download.setAttribute('aria-label','下载卡片 '+name.textContent+' #'+card.id);
      download.setAttribute('aria-haspopup','dialog');
      download.onclick=()=>showDownloads(card);
      entry.append(btn,download);shelf.append(entry);
    }
    count=cards.length;text('count',count+' 张');markCurrent();updatePanels();
  }
  function checkSource(layout){
    return api('/cards/source/'+layout.image_id+'?digest='+layout.image_sha256);
  }
  // An already-running legacy service rejects extra fields. Keep its per-card
  // override in this client until the card is saved on an updated service.
  const titleKey=card=>'qwen-card-hide-title:'+card.id+':'+card.image_id;
  const patternKey=card=>'qwen-card-pattern:'+card.id+':'+card.image_id;
  const effectKey=card=>'qwen-card-effect:'+card.id+':'+card.image_id;
  const displayPattern=card=>storedChoice(card,'pattern',patternKey,patterns);
  function storedChoice(card,field,key,choices){
    const original=card?.[field]||defaults[field];
    if(card?.id)try{
      const local=JSON.parse(localStorage.getItem(key(card)));
      if(local?.base===original&&Object.hasOwn(choices,local.value))return local.value;
    }catch{}
    return original;
  }
  function frontTitle(saved){
    if(!saved)return false;
    if(typeof saved.show_front_title==='boolean')return saved.show_front_title;
    if(saved.id){
      try{return localStorage.getItem(titleKey(saved))!=='1'}catch{}
    }
    return true;
  }
  async function loadCard(imageId,saved,stamp){
    const source=await api('/images/'+encodeURIComponent(imageId));
    if(stamp!==epoch)return;
    if(source.tag==='blocked'||source.deleted||source.id!==imageId)throw new Error('请在可见图库中重新选图');
    const layout={...defaults,image_id:imageId,image_sha256:source.sha256,...saved,show_front_title:frontTitle(saved)};
    layout.pattern=displayPattern(saved);
    layout.effect=storedChoice(saved,'effect',effectKey,effects);
    layout.storedEffect=saved?.id?saved.effect||defaults.effect:defaults.effect;
    layout.storedPattern=saved?.id?saved.pattern||defaults.pattern:defaults.pattern;
    if(!saved && inStudio()){
      layout.fit='cover';
      if(source.width*3===source.height*2)layout.frame='plain';
    }
    await checkSource(layout);
    if(stamp!==epoch)return;
    const img=new Image();
    img.src='/api/images/'+imageId+(source.bit_depth===16?'/preview':'/file');
    await img.decode();
    if(stamp===epoch)return {source,layout,img};
  }
  async function select(imageId,saved=null){
    clear();const stamp=epoch;
    notice('正在读取你选中的原图…');updatePanels();
    try{
      const loaded=await loadCard(imageId,saved,stamp);
      if(!loaded||stamp!==epoch)return;
      const {source,layout,img}=loaded;
      active=layout;picture=img;
      front=CardArt.canvas();reverse=CardArt.canvas();
      fill(layout);baseline=JSON.stringify(read());
      show('reuse',hasGeneration(source.config));
      text('source',source.name+' · '+source.width+' × '+source.height);el('source').title=source.name;
      draw();notice();
      show('editor',true);
      viewer=mountFoilCard(el('card'),front,reverse,layout.foil&&layout.intensity>0,layout.effect,layout.intensity,CardArt.scheme(layout).gem);
      markSaved();updatePanels();
      window.scrollTo({top:0,behavior:'instant'});
    }catch(error){
      if(stamp!==epoch)return;
      clear();notice('无法打开卡片。'+error.message);updatePanels();
    }
  }
  let serverFiles=null,serverTitles=false,supportCheck;
  const originalPatterns=['butterfly','astro','whale','sakura','rose','crane','lotus','aurora'];
  const originalEffects=['rainbow','silk','diamond','gilt','rain','halo'];
  let serverPatterns=originalPatterns,serverEffects=originalEffects;
  async function checkFileSupport(){
    try{
      const response=await fetch('/openapi.json',{cache:'no-store'});
      const schema=await response.json();
      serverTitles=!!schema.components?.schemas?.CardLayout?.properties?.show_front_title;
      serverPatterns=schema.components?.schemas?.CardLayout?.properties?.pattern?.enum||originalPatterns;
      serverEffects=schema.components?.schemas?.CardLayout?.properties?.effect?.enum||originalEffects;
      const serverFrames=schema.components?.schemas?.CardLayout?.properties?.frame?.enum||[];
      serverFiles=serverTitles&&Object.keys(patterns).every(k=>serverPatterns.includes(k))&&
        Object.keys(effects).every(k=>serverEffects.includes(k))&&
        Object.keys(CardArt.frames).every(k=>serverFrames.includes(k))&&!!schema.paths?.['/api/cards/export']?.post;
    }catch{serverFiles=serverTitles=false;serverPatterns=originalPatterns;serverEffects=originalEffects}
    text('folder',serverFiles?'打开保存目录 ↗':'选择保存目录');
    text('open-saved',serverFiles?'打开目录 ↗':'更换目录');
    show('folder-note',!serverFiles);
  }
  async function enter(imageId){
    opened=true;notice();supportCheck=checkFileSupport();
    if(imageId)select(imageId);
    else{notice('正在读取卡册…');updatePanels()}
    const stamp=epoch;
    try{
      await album();
      if(!imageId&&stamp===epoch&&opened){notice();updatePanels()}
    }catch(error){if(opened)notice('读取卡册失败。'+error.message)}
  }
  async function save(){
    if(!viewer||busy||el('save').disabled)return;
    const body=read(),updating=!!active.id;
    if(body.caption.split('\n').length>6){toast('寄语最多 6 行');return}
    lock(true);
    try{
      await supportCheck;
      const payload={...body};
      if(!serverTitles)delete payload.show_front_title;
      const localPattern=!serverPatterns.includes(body.pattern);
      const localEffect=!serverEffects.includes(body.effect);
      if(localPattern)payload.pattern=serverPatterns.includes(active.storedPattern)?active.storedPattern:defaults.pattern;
      if(localEffect)payload.effect=serverEffects.includes(active.storedEffect)?active.storedEffect:defaults.effect;
      const result=await api(updating?'/cards/'+active.id:'/cards',{method:updating?'PUT':'POST',body:payload});
      active={...body,id:result.id,storedPattern:payload.pattern,storedEffect:payload.effect};
      let note='';
      try{
        if(localPattern)localStorage.setItem(patternKey(active),JSON.stringify({base:payload.pattern,value:body.pattern}));
        else localStorage.removeItem(patternKey(active));
        if(localEffect)localStorage.setItem(effectKey(active),JSON.stringify({base:payload.effect,value:body.effect}));
        else localStorage.removeItem(effectKey(active));
        if(!serverTitles&&!body.show_front_title){
          localStorage.setItem(titleKey(active),'1');
        }else localStorage.removeItem(titleKey(active));
        if(localPattern||localEffect||(!serverTitles&&!body.show_front_title))note='。旧服务暂不支持的新选项仅保存在当前浏览器，导出参数会完整保留。';
      }catch{if(localPattern||localEffect||!serverTitles)note='。本地选项无法保存，请另存双面和参数。'}
      baseline=JSON.stringify(body);markSaved();
      toast((updating?'已保存更改':'已加入我的卡册')+note);
      await album();
    }finally{lock(false)}
  }
  async function remove(){
    if(!active?.id||busy||!confirm('从卡册移除这张卡片？原图将保留在图库中。'))return;
    lock(true);
    try{
      await api('/cards/'+active.id,{method:'DELETE'});
      try{localStorage.removeItem(titleKey(active));localStorage.removeItem(patternKey(active));localStorage.removeItem(effectKey(active))}catch{}
      clear();await album();toast('已移出卡册，原图未改动');
    }finally{lock(false)}
  }
  async function png(canvas){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('PNG 编码失败，请重试');
    return blob;
  }
  function downloadStem(saved){
    const layout=saved||read(),id=saved?.id??active?.id;
    const clean=value=>value.replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g,'_').replace(/^[ ._]+|[ ._]+$/g,'');
    const source=saved?saved.name:el('source').title;
    const base=clean((source||'').split(/[\\/]/).pop().replace(/\.[^.]+$/,''));
    const chars=Array.from(base);
    const name=clean(layout.title)||(chars.length>24?chars.slice(0,12).join('')+'…'+chars.slice(-10).join(''):base);
    const pattern=patterns[saved?displayPattern(saved):layout.pattern];
    let label=id?'卡'+String(id).padStart(3,'0'):'预览';
    if(!saved&&(!id||dirty())){
      // Give each draft a short, repeatable label shared by all four download formats.
      let value=0;
      for(const ch of JSON.stringify(layout))value=(Math.imul(31,value)+ch.codePointAt(0))>>>0;
      label+=(id?'草稿':'')+value.toString(36).padStart(6,'0').slice(-6).toUpperCase();
    }
    return [label,name,pattern].filter(Boolean).join('-');
  }
  function showDownloads(saved=null){
    if(busy||(!saved&&!viewer))return;
    const dialog=el('download-dialog');
    text('download-source',(saved?'卡册已保存版本':'当前预览')+' · '+downloadStem(saved));
    for(const button of dialog.querySelectorAll('[data-format]')){
      button.onclick=safe(async()=>{
        dialog.close();
        await downloadCard(button.dataset.format,saved);
      });
    }
    dialog.showModal();
  }
  async function downloadCard(kind,saved=null){
    if(busy||(!saved&&!viewer))return;
    if(!saved&&read().caption.split('\n').length>6){toast('寄语最多 6 行');return}
    lock(true);
    try{
      let layout,face,back;
      if(saved){
        // Render the saved version separately, even if this card has an unsaved draft.
        const loaded=await loadCard(saved.image_id,saved,epoch);
        if(!loaded)return;
        layout=loaded.layout;
        face=CardArt.canvas();back=CardArt.canvas();
        CardArt.paint(face,layout,loaded.img);
        CardArt.paint(back,layout,null,true);
      }else{
        layout=read();
        await checkSource(layout);draw();
        face=front;back=reverse;
      }
      const name=downloadStem(saved);
      const link=document.createElement('a');
      if(kind==='html'){
        link.download=name+'-互动.html';
        link.href=URL.createObjectURL(CardArt.offline(layout,face,back));
      }else{
        let canvas=kind==='back'?back:face;
        if(kind==='both'){
          canvas=document.createElement('canvas');
          canvas.width=face.width+back.width;canvas.height=face.height;
          const ctx=canvas.getContext('2d');
          ctx.drawImage(face,0,0);ctx.drawImage(back,face.width,0);
        }
        const suffix={front:'卡面',back:'卡背',both:'双面'}[kind];
        link.download=name+'-'+suffix+'.png';
        link.href=URL.createObjectURL(await png(canvas));
      }
      document.body.append(link);
      try{link.click();toast('已发起下载：'+link.download)}
      finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
    }finally{lock(false)}
  }
  async function saveFiles(kind){
    if(!viewer||busy)return;
    if(read().caption.split('\n').length>6){toast('寄语最多 6 行');return}
    lock(true);
    try{
      const layout=read();
      if(serverFiles===null)await supportCheck;
      const local=(!serverFiles||!serverEffects.includes(layout.effect))?await localCardFiles.choose():null;
      await checkSource(layout);draw();
      const form=new FormData();
      form.append('layout',JSON.stringify(layout));
      for(const [name,canvas] of [['front',front],['back',reverse]]){
        if((kind==='png'&&name==='back')||(kind==='back'&&name==='front'))continue;
        form.append(name,await png(canvas),name+'.png');
      }
      const result=local
        ?await localCardFiles.save(local,form,layout,await api('/images/'+layout.image_id))
        :await api('/cards/export',{method:'POST',body:form});
      const label=el('saved').firstElementChild;
      label.textContent='已存至 幻彩卡片 / '+result.folder;
      label.title=result.path;
      show('saved',true);
      toast('已保存 '+result.files.join('、')+' 和参数.json');
    }finally{lock(false)}
  }

  // Both entry points use the same editor, event handlers and album.
  const inStudio=()=>!el('slot').hidden;
  function syncCanvas(){
    const available=!!state.preview&&!previewHidden&&!state.preview.deleted&&state.preview.tag!=='blocked';
    show('create',available);
    show('current',available&&inStudio()&&state.preview.id!==active?.image_id);
  }
  function switchMode(on){
    el('compose').setAttribute('aria-pressed',String(!on));
    el('studio').setAttribute('aria-pressed',String(on));
    document.getElementById('view-studio').classList.toggle('hc-editing',on);
    show('slot',on);
    (on?el('slot'):document.getElementById('view-cards')).append(el('workspace'));
    syncCanvas();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function studio(imageId){
    if(!state.token){toast('工作台正在连接，请稍后再试');return}
    if(inStudio()){
      if(imageId&&canClose())select(imageId);
      return;
    }
    switchMode(true);enter(imageId);
  }
  function exitStudio(){
    if(!inStudio())return true;
    if(!leave())return false;
    switchMode(false);return true;
  }
  function useCanvas(){
    if(state.preview&&!previewHidden)studio(state.preview.id);
  }

  let pickPage=0;
  function renderPicker(){
    const query=el('query').value.trim().toLowerCase(),category=el('category').value;
    const list=state.images.filter(im=>!im.deleted&&im.tag!=='blocked'&&
      (!category||(im.category||'A')===category)&&im.name.toLowerCase().includes(query));
    const size=12,pages=Math.max(1,Math.ceil(list.length/size));
    pickPage=Math.min(pages-1,Math.max(0,pickPage));
    el('prev').disabled=!pickPage;el('next').disabled=pickPage===pages-1;
    text('pages',(pickPage+1)+' / '+pages+' · '+list.length+' 张');
    const grid=el('images');grid.replaceChildren();
    if(!list.length)grid.textContent='暂无匹配图片，试试切换分类或换个文件名。';
    for(const im of list.slice(pickPage*size,(pickPage+1)*size)){
      const btn=document.createElement('button'),img=new Image(),label=document.createElement('span');
      btn.type='button';btn.title=im.name;btn.setAttribute('aria-label','选择 '+im.name);
      img.alt='';img.src='/api/images/'+im.id+'/file?thumb=true';
      label.textContent=im.width+' × '+im.height;
      btn.append(img,label);
      btn.onclick=()=>{
        if(!canClose())return;
        el('picker').close();select(im.id);
      };
      grid.append(btn);
    }
  }
  async function pick(){
    if(busy)return;
    if(!inStudio()){
      if(['trash','blocked'].includes(state.filter)){
        state.filter='all';
        document.querySelectorAll('#gallery-filters [data-filter]').forEach(b=>b.classList.toggle('selected',b.dataset.filter==='all'));
      }
      navigate('gallery',{category:state.category||'A'});
      if(state.view==='gallery')toast('点喜欢的图片下方的「制卡」，即可进入预览');
      return;
    }
    const stamp=epoch;
    await refreshImages();
    if(!inStudio()||stamp!==epoch||busy)return;
    pickPage=0;el('query').value='';el('category').value='A';
    renderPicker();el('picker').showModal();el('query').focus();
  }
  async function restoreSnapshot(event){
    const file=event.target.files[0],stamp=epoch;
    event.target.value='';
    if(!file||busy)return;
    try{
      if(file.size>8*1024*1024)throw new Error('参数文件过大');
      const snapshot=JSON.parse(await file.text());
      if(snapshot?.format!=='qwen-atelier-card-v1'||!snapshot.layout)throw new Error('请选择卡片目录中的「参数.json」');
      await supportCheck;
      const local=!serverFiles||!serverEffects.includes(snapshot.layout.effect||defaults.effect);
      const layout=local?localCardFiles.validate(snapshot.layout)
        :await api('/cards/restore',{method:'POST',body:snapshot.layout});
      if(local)await checkSource(layout);
      if(opened&&stamp===epoch&&canClose())await select(layout.image_id,layout);
    }catch(error){toast(error instanceof SyntaxError?'请选择有效的卡片参数文件':error.message)}
  }
  function hasGeneration(config){
    return config&&['prompt','steps','seed','sampler','sampler_name'].some(key=>config[key]!=null);
  }
  async function reuseGeneration(){
    if(!viewer||busy)return;
    const stamp=epoch,layout=read();
    await checkSource(layout);
    const source=await api('/images/'+layout.image_id);
    if(stamp!==epoch||busy)return;
    if(source.sha256!==layout.image_sha256||source.deleted||source.tag==='blocked')throw new Error('原图已不可用');
    if(!hasGeneration(source.config))throw new Error('原图没有记录生图参数');
    if(!confirm('用原图的生图参数替换当前生图草稿并清除参考图？不会开始生成。'))return;
    // Leave the card first so cancelling the unsaved-layout prompt preserves the draft.
    if(navigate('studio')!==false)restoreConfig(source.config);
  }
  listen('reuse',reuseGeneration);
  async function openFolder(){
    if(serverFiles!==false)return api('/cards/folder',{method:'POST'});
    await localCardFiles.choose(true);
    toast('已选择保存目录，PNG 和参数将保存在「幻彩卡片」内');
  }
  listen('folder',openFolder);listen('open-saved',openFolder);
  listen('restore',()=>el('file').click());
  el('file').addEventListener('change',restoreSnapshot);
  listen('pair',()=>saveFiles('pair'));
  listen('compose',exitStudio);listen('studio',()=>studio());
  listen('create',useCanvas);listen('current',useCanvas);
  listen('prev',()=>{pickPage--;renderPicker()});listen('next',()=>{pickPage++;renderPicker()});
  for(const id of ['query','category'])el(id).oninput=()=>{pickPage=0;renderPicker()};
  el('picker').onclose=()=>el('images').replaceChildren();
  function listen(id,fn){
    el(id).addEventListener('click',async()=>{try{await fn()}catch(error){if(error.name!=='AbortError')toast(error.message)}});
  }
  if(matchMedia('(pointer:coarse)').matches)text('hint','拖动卡片自由旋转');
  listen('choose',pick);
  listen('close',()=>{if(canClose())clear()});
  listen('save',save);listen('remove',remove);
  listen('reset',()=>viewer?.reset());listen('reverse',()=>viewer?.flip());
  listen('revert',()=>{applyStyle(active);showGroup('set','all');queueDraw()});
  listen('back-png',()=>saveFiles('back'));listen('png',()=>saveFiles('png'));
  listen('download',()=>showDownloads());listen('html',()=>downloadCard('html'));
  listen('center',()=>{el('zoom').value=100;el('x').value=el('y').value=50;el('fit').value=inStudio()?'cover':'contain';queueDraw()});
  el('editor').addEventListener('input',event=>{
    if(event.target===el('front-title'))viewer?.showBack(false);
    if(event.target===el('caption'))viewer?.showBack(true);
    if(event.target===el('intensity'))el('foil').checked=+event.target.value>0;
    if(event.target===el('foil')&&event.target.checked&&!+el('intensity').value)el('intensity').value=100;
    queueDraw();
  });
  return {enter,leave,studio,exitStudio,inStudio,syncCanvas};
})();
