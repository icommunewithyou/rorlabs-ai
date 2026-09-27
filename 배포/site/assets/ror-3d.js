/* ROR Labs — 위험 지형도 (3D).
   봉우리 = 위험, 골짜기 = 안전, 빛나는 점 + Orbit 링 = 나.
   스크롤을 따라 카메라가 섹션(#today #feed #share #future #privacy) 사이를 이동한다.
   캔버스는 클릭을 받지 않고, 글자·버튼은 전부 HTML. 움직임 줄이기·저사양·WebGL 없음 → 정지 포스터.
   밖으로 노출하는 건 window.ROR3D 하나. 점수는 document의 'ror:score' 이벤트로 받는다. */
(function(){
  'use strict';
  var root=document.documentElement;
  var KO=/^ko/i.test(root.lang||'');
  var T=KO?{mods:['건강','돈','지역','교통'],me:'나 · 안전점수',card:'안전점수 · 높을수록 안전'}
          :{mods:['Health','Money','Area','Transport'],me:'You · safety score',card:'Safety score · higher is safer'};
  var IDS=['today','feed','share','future','privacy'];
  var THREE_URL='https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

  /* ------------------------------------------------ chapter bar (works with or without 3D) */
  var links=[].slice.call(document.querySelectorAll('.chap a'));
  function markChapter(){
    if(!links.length)return;
    var line=innerHeight*.45,cur=-1;
    IDS.forEach(function(id,i){var s=document.querySelector('.chap-intro[data-for="'+id+'"]')||document.getElementById(id);if(s&&s.getBoundingClientRect().top<=line)cur=i;});
    if(innerHeight+scrollY>=document.documentElement.scrollHeight-4)cur=IDS.length-1;
    links.forEach(function(a,i){var on=i===cur;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});
  }
  addEventListener('scroll',markChapter,{passive:true});addEventListener('resize',markChapter);markChapter();

  /* ------------------------------------------------ quality tier */
  function pickTier(){
    var q=(location.search.match(/[?&]3d=(off|mid|high)/)||[])[1];if(q)return q;
    try{
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)return 'off';
      var c=navigator.connection;if(c&&c.saveData)return 'off';
      if(navigator.deviceMemory&&navigator.deviceMemory<=2)return 'off';
      var cv=document.createElement('canvas');if(!(cv.getContext('webgl2')||cv.getContext('webgl')))return 'off';
      return (matchMedia('(pointer: coarse)').matches||innerWidth<900)?'mid':'high';
    }catch(e){return 'off';}
  }
  var tier=pickTier();
  var layer=document.getElementById('ror3d'),labelsEl=document.getElementById('ror3d-labels');
  if(tier==='off'||!layer||!labelsEl){root.classList.add('no3d');return;}

  function idle(f){(window.requestIdleCallback||function(cb){return setTimeout(cb,300);})(f,{timeout:2000});}
  function boot(){import(THREE_URL).then(init).catch(function(){root.classList.add('no3d');});}
  if(document.readyState==='complete')idle(boot);else addEventListener('load',function(){idle(boot);});

  function init(THREE){
    var level=tier==='high'?0:1;                       // 0 high · 1 mid · 2 low
    var P=level===0?{dpr:2,seg:110,pts:4000,co:180,fps:60,aa:true}:{dpr:1.5,seg:64,pts:1500,co:100,fps:30,aa:false};
    var renderer;
    try{renderer=new THREE.WebGLRenderer({antialias:P.aa,alpha:true,powerPreference:'low-power'});}
    catch(e){root.classList.add('no3d');return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,P.dpr));
    renderer.setClearColor(0x000000,0);
    layer.appendChild(renderer.domElement);

    var scene=new THREE.Scene();
    scene.fog=new THREE.Fog(0xffffff,45,175);
    var cam=new THREE.PerspectiveCamera(40,1,.5,500);
    var hemi=new THREE.HemisphereLight(0xffffff,0xffffff,1.15);scene.add(hemi);
    var sun=new THREE.DirectionalLight(0xffffff,1.25);sun.position.set(-40,60,30);scene.add(sun);

    /* ---------------- terrain: noise + four named peaks + a shallow basin where "me" stands */
    function hash(i,j){var s=Math.sin(i*127.1+j*311.7)*43758.5453;return s-Math.floor(s);}
    function noise(x,z){var i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
      var a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
    function fbm(x,z){var s=0,a=1,f=1;for(var k=0;k<4;k++){s+=a*noise(x*f,z*f);a*=.5;f*=2.03;}return s/1.875;}
    var PEAKS=[{x:-11,z:-8,h:10,r:6.5},{x:10,z:-12,h:9.5,r:6.5},{x:-20,z:8,h:8,r:6.5},{x:18,z:2,h:9,r:6}];
    var ME={x:0,z:6};
    function H(x,z){
      var y=(fbm(x*.05+3.1,z*.05+7.7)-.5)*6;
      for(var i=0;i<PEAKS.length;i++){var p=PEAKS[i],dx=x-p.x,dz=z-p.z;y+=p.h*Math.exp(-(dx*dx+dz*dz)/(p.r*p.r));}
      var mx=x-ME.x,mz=z-ME.z;return y-2.5*Math.exp(-(mx*mx+mz*mz)/70);
    }
    var g=new THREE.PlaneGeometry(240,240,P.seg,P.seg);g.rotateX(-Math.PI/2);
    var gp=g.attributes.position;for(var i=0;i<gp.count;i++)gp.setY(i,H(gp.getX(i),gp.getZ(i)));
    var tg=g.toNonIndexed();tg.computeVertexNormals();          // non-indexed → flat faces (low-poly look)
    tg.setAttribute('color',new THREE.BufferAttribute(new Float32Array(tg.attributes.position.count*3),3));
    var terrain=new THREE.Mesh(tg,new THREE.MeshLambertMaterial({vertexColors:true}));scene.add(terrain);

    /* ---------------- people */
    var seed=42;function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    function gauss(){return Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(2*Math.PI*rnd());}
    function dotTex(){var c=document.createElement('canvas');c.width=c.height=64;var x=c.getContext('2d'),gr=x.createRadialGradient(32,32,0,32,32,32);
      gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.45,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gr;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}
    var DOT=dotTex();
    function cloud(n,fn){var a=new Float32Array(n*3);for(var i=0;i<n;i++){var q=fn();a[i*3]=q[0];a[i*3+1]=H(q[0],q[1])+.5;a[i*3+2]=q[1];}
      var b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.BufferAttribute(a,3));return b;}
    var crowdM=new THREE.PointsMaterial({size:.7,map:DOT,transparent:true,depthWrite:false,opacity:.75});
    scene.add(new THREE.Points(cloud(P.pts,function(){var x,z;do{x=(rnd()-.5)*200;z=(rnd()-.5)*200;}while((x-ME.x)*(x-ME.x)+(z-ME.z)*(z-ME.z)<30);return[x,z];}),crowdM));
    var cohortM=new THREE.PointsMaterial({size:.9,map:DOT,transparent:true,depthWrite:false,opacity:0});
    scene.add(new THREE.Points(cloud(P.co,function(){var r=3+Math.abs(gauss())*6,a=rnd()*Math.PI*2;return[ME.x+Math.cos(a)*r,ME.z+Math.sin(a)*r];}),cohortM));

    /* ---------------- me: core + Orbit ring (74% arc, like the logo) + satellite */
    var meY=H(ME.x,ME.z)+1.6,M=new THREE.Vector3(ME.x,meY,ME.z);
    var me=new THREE.Group();me.position.copy(M);scene.add(me);
    var coreM=new THREE.MeshBasicMaterial();me.add(new THREE.Mesh(new THREE.SphereGeometry(.85,32,20),coreM));
    var orbit=new THREE.Group();orbit.rotation.x=-Math.PI/2+.42;me.add(orbit);
    var spin=new THREE.Group();orbit.add(spin);
    var arcM=new THREE.MeshBasicMaterial({transparent:true});spin.add(new THREE.Mesh(new THREE.TorusGeometry(2.6,.2,10,120,Math.PI*2*.74),arcM));
    var fullM=new THREE.MeshBasicMaterial({transparent:true,opacity:0}),full=new THREE.Mesh(new THREE.TorusGeometry(2.6,.2,10,120),fullM);spin.add(full);
    var satM=new THREE.MeshBasicMaterial();var sat=new THREE.Mesh(new THREE.SphereGeometry(.42,20,14),satM);
    var sa=Math.PI*2*.87;sat.position.set(Math.cos(sa)*2.6,Math.sin(sa)*2.6,0);spin.add(sat);
    var shellM=new THREE.MeshBasicMaterial({wireframe:true,transparent:true,opacity:0}),shell=new THREE.Mesh(new THREE.IcosahedronGeometry(3.7,1),shellM);me.add(shell);
    var veilM=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),veil=new THREE.Mesh(new THREE.SphereGeometry(3.6,32,20),veilM);me.add(veil);

    /* ---------------- share card rising out of the ground */
    var score=parseInt(((document.querySelector('.t-score .big')||{}).textContent||'742').replace(/\D/g,''),10)||742;
    var skin=(document.querySelector('.skins button.on')||{dataset:{}}).dataset.skin||'aurora';
    var SKINS={aurora:['#5B48C7','#8A76F7','#3DDCA5','#ffffff'],ink:['#1B1734','#2A2356','#352C6B','#ffffff'],paper:['#F3F0FE','#E4DBFF','#D2C4FF','#241C4F']};
    var cardCv=document.createElement('canvas');cardCv.width=480;cardCv.height=600;
    var cardTex=new THREE.CanvasTexture(cardCv);cardTex.colorSpace=THREE.SRGBColorSpace;
    var cardM=new THREE.MeshBasicMaterial({map:cardTex,transparent:true,side:THREE.DoubleSide,fog:false,opacity:0});
    var card=new THREE.Mesh(new THREE.PlaneGeometry(4.8,6),cardM);card.visible=false;scene.add(card);
    var CARD_X=ME.x+6.5,CARD_Z=ME.z+1,CARD_Y=H(CARD_X,CARD_Z);
    function drawCard(){
      var x=cardCv.getContext('2d'),w=480,h=600,s=SKINS[skin]||SKINS.aurora;
      x.clearRect(0,0,w,h);x.beginPath();
      if(x.roundRect)x.roundRect(0,0,w,h,44);else x.rect(0,0,w,h);
      var gr=x.createLinearGradient(0,0,w*.7,h);gr.addColorStop(0,s[0]);gr.addColorStop(.55,s[1]);gr.addColorStop(1,s[2]);x.fillStyle=gr;x.fill();
      x.strokeStyle=s[3];x.globalAlpha=.16;x.lineWidth=34;x.beginPath();x.arc(w-20,20,120,0,Math.PI*2);x.stroke();x.globalAlpha=1;
      x.fillStyle=s[3];x.font='600 24px "Pretendard Variable",Inter,system-ui,sans-serif';x.textBaseline='top';x.fillText('ROR Labs',40,40);
      x.font='800 168px Sora,"Pretendard Variable",system-ui,sans-serif';x.textBaseline='alphabetic';x.fillText(String(score),32,360);
      x.font='500 24px "Pretendard Variable",Inter,system-ui,sans-serif';x.globalAlpha=.85;x.fillText(T.card,40,410);x.globalAlpha=1;
      cardTex.needsUpdate=true;
    }
    drawCard();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(drawCard);

    /* ---------------- future: two paths from me (as-is climbs a peak, with-a-change stays in the valley) */
    function groundCurve(ctrl){
      var flat=new THREE.CatmullRomCurve3(ctrl.map(function(q){return new THREE.Vector3(q[0],0,q[1]);}));
      return new THREE.CatmullRomCurve3(flat.getPoints(90).map(function(v){v.y=H(v.x,v.z)+.75;return v;}));
    }
    var TSEG=160,TRAD=8;
    function tube(curve,mat){var m=new THREE.Mesh(new THREE.TubeGeometry(curve,TSEG,.32,TRAD,false),mat);m.geometry.setDrawRange(0,0);scene.add(m);return m;}
    var baseCurve=groundCurve([[0,6],[-4,0],[-9,-6],[-11,-10],[-14,-26]]);
    var betterCurve=groundCurve([[0,6],[1.5,-2],[0,-12],[-1,-22],[0,-34]]);
    var baseM=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
    var betterM=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
    var baseTube=tube(baseCurve,baseM),betterTube=tube(betterCurve,betterM);
    var yrs=document.getElementById('yrs'),lev=document.getElementById('leverToggle'),futGoal=.6,futLever=0,fut=.6;
    function readFuture(){futGoal=.15+.85*((yrs?+yrs.value:10)/20);futLever=lev&&lev.checked?1:0;}
    if(yrs)yrs.addEventListener('input',readFuture);if(lev)lev.addEventListener('change',readFuture);readFuture();
    [].forEach.call(document.querySelectorAll('.skins button'),function(b){b.addEventListener('click',function(){skin=b.getAttribute('data-skin')||'aurora';drawCard();});});

    /* ---------------- HTML labels projected from 3D points (hero only — elsewhere cards cover the scene) */
    function mk(cls,html){var d=document.createElement('div');d.className='r3-lbl '+cls;d.innerHTML=html;labelsEl.appendChild(d);return d;}
    var meLbl=mk('me','<b>'+score+'</b><small>'+T.me+'</small>');
    var modLbl=PEAKS.map(function(p,i){return{el:mk('mod',T.mods[i]),v:new THREE.Vector3(p.x,H(p.x,p.z)+1.6,p.z)};});
    function setScore(n){n=Math.round(+n);if(!n)return;score=n;meLbl.firstChild.textContent=String(n);drawCard();}
    document.addEventListener('ror:score',function(e){if(e.detail)setScore(e.detail.total);});

    /* ---------------- theme colours come from the page tokens */
    var C={};
    function tok(n,f){var v=getComputedStyle(root).getPropertyValue(n).trim();return new THREE.Color(v||f);}
    function applyTheme(){
      C.ground=tok('--ground','#FBFAFF');C.navy=tok('--navy','#8A76F7');C.accent=tok('--accent','#D2C4FF');
      C.soft=tok('--navy-soft','#EDE8FF');C.muted=tok('--muted','#4A4463');C.good=tok('--good','#1C8E5A');
      var hsl={};C.ground.getHSL(hsl);var dark=hsl.l<.3;
      var low=C.ground.clone().lerp(C.soft,dark?.85:.7),high=C.navy.clone();if(!dark)high.lerp(new THREE.Color('#5B48C7'),.3);
      var p=tg.attributes.position,c=tg.attributes.color,tmp=new THREE.Color();
      for(var f=0;f<p.count;f+=3){var y=(p.getY(f)+p.getY(f+1)+p.getY(f+2))/3,t=Math.pow(Math.min(1,Math.max(0,(y+3)/16)),1.4);
        tmp.copy(low).lerp(high,t);for(var k=0;k<3;k++)c.setXYZ(f+k,tmp.r,tmp.g,tmp.b);}
      c.needsUpdate=true;
      scene.fog.color.copy(C.ground);
      hemi.color.set(dark?0xa99df0:0xffffff);hemi.groundColor.copy(C.soft);hemi.intensity=dark?.85:1.15;sun.intensity=dark?.8:1.25;
      crowdM.color.copy(C.navy);cohortM.color.copy(dark?C.accent:new THREE.Color('#5B48C7'));
      coreM.color.copy(C.navy);arcM.color.copy(C.navy);fullM.color.copy(C.navy);
      satM.color.copy(dark?C.accent:new THREE.Color('#B7A6FF'));shellM.color.copy(C.navy);veilM.color.copy(C.accent);
      baseM.color.copy(C.muted);betterM.color.copy(C.good);
    }
    applyTheme();
    new MutationObserver(function(){requestAnimationFrame(applyTheme);}).observe(root,{attributes:true,attributeFilter:['data-theme']});
    try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);}catch(e){}

    /* ---------------- camera keyframes (offsets from "me") — hero, then one per chapter intro.
       Each intro band (.chap-intro) has an empty .spot; "me" is framed at that spot's centre.
       While an intro/hero is on screen the scene is at full strength; over section content it dims. */
    var KF=[
      {p:[-15,22,42],t:[0,1,-6],mods:1,me:1},
      {p:[-4,26,40],t:[0,1,-7],mods:1,me:1},
      {p:[0,28,24],t:[0,0,0],co:1},
      {p:[14,7,19],t:[4,3,1],card:1},
      {p:[2,12,24],t:[0,2,-10],path:1},
      {p:[9,9,21],t:[0,.5,0],lock:1}
    ];
    var WK=['mods','me','co','card','path','lock'],DIM=.32;
    var stops=[document.querySelector('.hero-stage')].concat(IDS.map(function(id){return document.querySelector('.chap-intro[data-for="'+id+'"] .spot');}));
    var W=1,Hh=1,anchors=[0];
    function measure(){
      anchors=[0];var y=scrollY;
      for(var i=1;i<stops.length;i++){var s=stops[i],prev=anchors[i-1],b=s&&s.getBoundingClientRect();
        anchors.push(b?Math.max(prev+1,b.top+b.height/2+y-innerHeight*.5):prev+1);}
    }
    function resize(){
      W=layer.clientWidth||innerWidth;Hh=layer.clientHeight||innerHeight;
      renderer.setSize(W,Hh,false);cam.aspect=W/Hh;cam.fov=W/Hh<.8?60:40;measure();
    }
    var rq=0;function queueResize(){if(!rq)rq=requestAnimationFrame(function(){rq=0;resize();});}
    addEventListener('resize',queueResize);
    if(window.ResizeObserver)new ResizeObserver(function(){measure();}).observe(document.body);
    resize();

    function focus(i){var s=stops[i];if(s){var b=s.getBoundingClientRect();return[b.left+b.width/2,b.top+b.height*.5];}return[W/2,Hh/2];}
    function visibility(){      // 1 when a hero/intro stop sits mid-screen, 0 when section content fills the view
      var v=0;for(var i=0;i<stops.length;i++){var s=stops[i];if(!s)continue;var b=s.getBoundingClientRect(),c=b.top+b.height/2;
        v=Math.max(v,1-Math.abs(c-Hh/2)/(Hh*.55));}
      return Math.min(1,Math.max(0,v));
    }
    function goal(){
      var y=scrollY,n=anchors.length,i=0;while(i<n-1&&y>=anchors[i+1])i++;
      var j=Math.min(i+1,n-1),a=KF[i],b=KF[j],e=0;
      if(i<n-1){var u=(y-anchors[i])/(anchors[i+1]-anchors[i]),v=Math.min(1,Math.max(0,(u-.45)/.55));e=v*v*(3-2*v);}   // park, then glide
      var fa=focus(i),fb=focus(j),vis=visibility(),o={p:[],t:[],vis:vis,op:DIM+(1-DIM)*vis,fx:fa[0]+(fb[0]-fa[0])*e,fy:fa[1]+(fb[1]-fa[1])*e};
      for(var k=0;k<3;k++){o.p[k]=a.p[k]+(b.p[k]-a.p[k])*e;o.t[k]=a.t[k]+(b.t[k]-a.t[k])*e;}
      WK.forEach(function(w){var x=a[w]||0;o[w]=x+((b[w]||0)-x)*e;});
      return o;
    }

    /* ---------------- frame */
    var S=null,t0=performance.now(),v3=new THREE.Vector3(),look=new THREE.Vector3(),tmpV=new THREE.Vector3(),lastOp=-1;
    function place(el,world,w){
      v3.copy(world).project(cam);
      if(w<.02||v3.z>1||v3.z<-1){if(el._o!==0){el.style.opacity='0';el._o=0;}return;}
      el.style.transform='translate3d('+((v3.x*.5+.5)*W).toFixed(1)+'px,'+((-v3.y*.5+.5)*Hh).toFixed(1)+'px,0) translate(-50%,-100%)';
      var o=Math.min(1,w).toFixed(2);if(el._o!==o){el.style.opacity=o;el._o=o;}
    }
    function easeOutBack(x){var c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);}
    function frame(now,dt){
      var G=goal(),k=S?1-Math.exp(-dt*5):1;
      if(!S)S=JSON.parse(JSON.stringify(G));
      for(var i=0;i<3;i++){S.p[i]+=(G.p[i]-S.p[i])*k;S.t[i]+=(G.t[i]-S.t[i])*k;}
      ['op','vis','fx','fy'].concat(WK).forEach(function(w){S[w]+=(G[w]-S[w])*k;});
      fut+=(futGoal-fut)*(1-Math.exp(-dt*6));

      var tt=(now-t0)/1000,intro=Math.min(1,tt/1.4);
      cam.position.set(M.x+S.p[0],M.y+S.p[1],M.z+S.p[2]);
      look.set(M.x+S.t[0],M.y+S.t[1],M.z+S.t[2]);cam.lookAt(look);
      cam.setViewOffset(W,Hh,W/2-S.fx,Hh/2-S.fy,W,Hh);

      var op=(S.op*Math.min(1,tt/.8)).toFixed(3);if(op!==lastOp){layer.style.opacity=op;lastOp=op;}
      me.scale.setScalar(Math.max(.001,easeOutBack(intro)*S.vis));
      me.position.y=meY+Math.sin(tt*1.2)*.18;
      spin.rotation.z=-tt*.35-(1-intro)*Math.PI;

      cohortM.opacity=.95*S.co;cohortM.size=.9+.5*S.co;crowdM.opacity=.75-.35*S.co;
      card.visible=S.card>.01;
      if(card.visible){card.position.set(CARD_X,CARD_Y-6+S.card*10+Math.sin(tt*1.4)*.15,CARD_Z);card.lookAt(cam.position);cardM.opacity=Math.min(1,S.card*1.3);}
      var segs=Math.round(fut*TSEG)*TRAD*6,pathOn=S.path>.01;
      baseTube.visible=betterTube.visible=pathOn;
      if(pathOn){baseTube.geometry.setDrawRange(0,segs);betterTube.geometry.setDrawRange(0,segs);
        baseM.opacity=S.path*(futLever?.25:.65);betterM.opacity=S.path*(futLever?1:.4);}
      arcM.opacity=1-.9*S.lock;fullM.opacity=S.lock;shellM.opacity=.35*S.lock;veilM.opacity=.12*S.lock;
      full.visible=shell.visible=veil.visible=S.lock>.01;

      var lw=intro*Math.max(0,S.vis*1.4-.4);
      place(meLbl,tmpV.copy(me.position).add(v3.set(0,3.3,0)),S.me*lw);
      modLbl.forEach(function(m){place(m.el,m.v,S.mods*lw);});
    }

    /* ---------------- loop: pauses while hidden or while a modal is open; steps quality down when slow */
    var raf=0,last=0,frames=0,winStart=0,warm=true,bad=0,dead=false,modalOpen=false,started=false;
    function running(){return !dead&&!document.hidden&&!modalOpen;}
    function wake(){if(running()&&!raf){last=performance.now();winStart=last;frames=0;warm=true;raf=requestAnimationFrame(tick);}}
    function setDpr(d){renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,d));renderer.setSize(W,Hh,false);}
    function degrade(fps){
      var floor=level===0?40:level===1?24:20;
      if(fps>=floor){bad=0;return;}
      if(++bad<2)return;bad=0;
      if(level===0){level=1;P.fps=30;setDpr(1.5);}
      else if(level===1){level=2;setDpr(1);}
      else kill();
    }
    function tick(now){
      raf=0;if(!running())return;raf=requestAnimationFrame(tick);
      if(P.fps<60&&now-last<1000/P.fps-2)return;
      var dt=Math.min(.1,(now-last)/1000);last=now;
      frame(now,dt);renderer.render(scene,cam);
      if(!started){started=true;root.classList.add('r3d-on');}
      frames++;
      if(now-winStart>=2000){var fps=frames*1000/(now-winStart);frames=0;winStart=now;if(warm)warm=false;else degrade(fps);}
    }
    function kill(){
      dead=true;if(raf)cancelAnimationFrame(raf);raf=0;
      try{renderer.dispose();}catch(e){}
      layer.innerHTML='';labelsEl.innerHTML='';root.classList.remove('r3d-on');root.classList.add('no3d');
    }
    new MutationObserver(function(){var o=!!document.querySelector('.ob-ov');if(o!==modalOpen){modalOpen=o;wake();}}).observe(document.body,{childList:true});
    document.addEventListener('visibilitychange',wake);
    wake();

    window.ROR3D={setScore:setScore,tier:function(){return dead?'off':['high','mid','low'][level];},stop:kill};
  }
})();
