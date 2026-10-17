/* ROR Labs — 내 위험 태양계 (3D), 사이트 기본 화면. 태양계 포스터 구도.
   왼쪽 큰 해 = 나(안전점수). 오른쪽으로 늘어선 행성 9개 = 계산 엔진의 위험 영역 M1~M9.
   행성 크기 = 1년 예상 손해에서 그 영역이 차지하는 비중(면적이 %에 비례). 비중이 큰 위험일수록 해 가까운 궤도.
   히어로에서는 행성마다 바로 아래에 이름·%가 붙는다(누르면 영역 상세).
   밝은 테마는 페이지의 연보라 바탕 그대로, 어두운 테마는 깊은 우주 바탕.
   먼 별 = 다른 사람들, 해 곁의 별 = 나와 비슷한 사람들. 가끔 별똥별이 지나간다.
   - 캔버스는 클릭을 받지 않는다. 글자·버튼은 전부 HTML.
   - 3D를 끄는 건 WebGL이 없을 때뿐. 움직임 줄이기 설정이면 흔들림·자전·별똥별을 멈춘다.
   - 중고폰: 카메라가 움직일 때만 제 속도로 그리고, 멈춰 있으면 낮은 속도, 느리면 한 단계씩 가볍게.
   밖으로 노출하는 건 window.ROR3D 하나. 점수·비중은 document의 'ror:score' 이벤트로 받는다. */
(function(){
  'use strict';
  var root=document.documentElement;
  var KO=/^ko/i.test(root.lang||'');
  var KEYS=['M1','M2','M3','M4','M5','M6','M7','M8','M9'];
  var NAMES=KO?{M1:'건강',M2:'사고',M3:'교통',M4:'돈',M5:'집',M6:'범죄·보안',M7:'재해·환경',M8:'마음·관계',M9:'법·제도'}
              :{M1:'Health',M2:'Accidents',M3:'Transport',M4:'Money',M5:'Home',M6:'Crime',M7:'Disaster',M8:'Mind',M9:'Legal'};
  var SHORT=KO?{M6:'범죄',M7:'재해',M8:'마음',M9:'법'}:{};
  var TAG=KO?{M1:'건강',M2:'사고',M3:'교통',M4:'돈',M5:'집',M6:'범죄',M7:'재해',M8:'마음',M9:'법'}   /* short names under the hero planets */
           :{M1:'Health',M2:'Accident',M3:'Transit',M4:'Money',M5:'Home',M6:'Crime',M7:'Hazard',M8:'Mind',M9:'Legal'};
  var T=KO?{me:'나 · 안전점수',card:'안전점수 · 높을수록 안전'}:{me:'You · safety score',card:'Safety score · higher is safer'};
  var SAMPLE={M1:.2,M2:.08,M3:.18,M4:.16,M5:.07,M6:.06,M7:.08,M8:.11,M9:.06};   /* sample profile until the user has a score */
  /* planet look per area: colour, gas-giant bands or rocky surface; Money wears a ring */
  var LOOK={M1:['#86AEF7','gas'],M2:['#F4A391','rock'],M3:['#F5C885','gas'],M4:['#EDD098','gas'],M5:['#97DEC3','rock'],
            M6:['#BBA2F2','rock'],M7:['#8FD69D','rock'],M8:['#F5B2D1','gas'],M9:['#BEC6DC','rock']};
  var RING='M4';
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

  /* ------------------------------------------------ tier: 3D is the default; only "no WebGL" turns it off */
  var still=false;try{still=matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){}
  function pickTier(){
    var q=(location.search.match(/[?&]3d=(off|lite|mid|high)/)||[])[1];if(q)return q;
    try{
      var cv=document.createElement('canvas');if(!(cv.getContext('webgl2')||cv.getContext('webgl')))return 'off';
      var mem=navigator.deviceMemory||4,cores=navigator.hardwareConcurrency||4,c=navigator.connection;
      if(mem<=3||cores<=4||(c&&c.saveData))return 'lite';
      return (matchMedia('(pointer: coarse)').matches||innerWidth<900)?'mid':'high';
    }catch(e){return 'off';}
  }
  var tier=pickTier();
  var layer=document.getElementById('ror3d'),labelsEl=document.getElementById('ror3d-labels');
  if(tier==='off'||!layer||!labelsEl){root.classList.add('no3d');return;}
  root.classList.add('r3d');if(tier!=='high')root.classList.add('r3d-lowfx');
  /* deep-space backdrop for dark mode (with shooting stars); hidden in light mode */
  var space=document.createElement('div');space.id='ror3d-space';space.setAttribute('aria-hidden','true');
  space.innerHTML='<i class="comet c1"></i><i class="comet c2"></i>';
  layer.parentNode.insertBefore(space,layer);

  function idle(f){(window.requestIdleCallback||function(cb){return setTimeout(cb,200);})(f,{timeout:1200});}
  function fail(){root.classList.remove('r3d','r3d-lowfx');root.classList.add('no3d');if(space.parentNode)space.parentNode.removeChild(space);}
  function boot(){import(THREE_URL).then(init).catch(fail);}
  if(document.readyState==='complete')idle(boot);else addEventListener('load',function(){idle(boot);});

  /* ------------------------------------------------ procedural textures (2D canvas, made once) */
  var seed=42;function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  function gauss(){return Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(2*Math.PI*rnd());}
  function hexRgb(h){h=h.replace('#','');return[parseInt(h.substr(0,2),16),parseInt(h.substr(2,2),16),parseInt(h.substr(4,2),16)];}
  function shade(c,f){return c.map(function(v){return Math.max(0,Math.min(255,Math.round(f>=0?v+(255-v)*f:v*(1+f))));});}
  function rgb(c,a){return 'rgba('+c[0]+','+c[1]+','+c[2]+','+(a==null?1:a)+')';}
  function surface(k,w,h){      /* equirectangular map: bands for gas giants, blotches for rocky planets */
    var cv=document.createElement('canvas');cv.width=w;cv.height=h;var x=cv.getContext('2d'),base=hexRgb(LOOK[k][0]),gas=LOOK[k][1]==='gas';
    x.fillStyle=rgb(base);x.fillRect(0,0,w,h);
    if(gas){
      var y=0;while(y<h){var bh=2+rnd()*h*.09,f=(rnd()-.5)*.32;x.fillStyle=rgb(shade(base,f),.8);x.fillRect(0,y,w,bh);y+=bh;}
      for(var i=0;i<w*1.2;i++){var yy=rnd()*h;x.fillStyle=rgb(shade(base,(rnd()-.5)*.4),.16);x.fillRect(rnd()*w,yy,8+rnd()*40,1+rnd()*2);}
      if(k===KEYS[0]||rnd()<.5){x.fillStyle=rgb(shade(base,-.2),.45);x.beginPath();x.ellipse(w*.62,h*.62,w*.045,h*.05,0,0,Math.PI*2);x.fill();}
    }else{
      for(var j=0;j<140;j++){var r=2+rnd()*h*.12;x.fillStyle=rgb(shade(base,(rnd()-.5)*.35),.3+rnd()*.3);x.beginPath();x.arc(rnd()*w,rnd()*h,r,0,Math.PI*2);x.fill();}
      for(var q=0;q<26;q++){var cr=1.5+rnd()*h*.05,cx=rnd()*w,cy=h*.15+rnd()*h*.7;x.strokeStyle=rgb(shade(base,-.18),.3);x.lineWidth=1;x.beginPath();x.arc(cx,cy,cr,0,Math.PI*2);x.stroke();}
    }
    return cv;
  }
  function sunSurface(w,h){
    var cv=document.createElement('canvas');cv.width=w;cv.height=h;var x=cv.getContext('2d');
    x.fillStyle='#FFB52E';x.fillRect(0,0,w,h);
    var n=Math.round(1800*w/512),u=w/512;for(var i=0;i<n;i++){var t=rnd();x.fillStyle=t<.5?'rgba(255,226,120,.35)':t<.85?'rgba(255,140,30,.30)':'rgba(255,250,210,.4)';x.beginPath();x.arc(rnd()*w,rnd()*h,(1+rnd()*5)*u,0,Math.PI*2);x.fill();}
    return cv;
  }

  function init(THREE){
    /* level: 0 high · 1 mid · 2 lite · 3 lite at 0.75 resolution. Moving fps / idle fps. */
    var LV=[{dpr:2.5,fps:60,idle:30},{dpr:2,fps:60,idle:24},{dpr:1.5,fps:30,idle:15},{dpr:1,fps:30,idle:10}];   /* sharp on high-density screens; the scene is light */
    var level={high:0,mid:1,lite:2}[tier];
    var raf=0,last=0,dead=false,modalOpen=false,started=false,moving=true,slow=0,fast=0;   /* render-loop state (see loop below) */
    var G0={high:{seg:64,stars:2600,co:160,aa:true,tex:1024},mid:{seg:48,stars:1300,co:100,aa:true,tex:512},lite:{seg:32,stars:600,co:60,aa:false,tex:512}}[tier];
    var renderer;
    try{renderer=new THREE.WebGLRenderer({antialias:G0.aa,alpha:true,powerPreference:'low-power'});}
    catch(e){fail();return;}
    function setDpr(){renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,LV[level].dpr));}
    setDpr();renderer.setClearColor(0x000000,0);
    layer.appendChild(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost',function(e){e.preventDefault();kill();});
    var ANISO=Math.min(8,renderer.capabilities.getMaxAnisotropy?renderer.capabilities.getMaxAnisotropy():4);
    function tex(cv){var t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANISO;return t;}

    var scene=new THREE.Scene();
    var cam=new THREE.PerspectiveCamera(40,1,.5,600);
    var hemi=new THREE.HemisphereLight(0xffffff,0xffffff,.35);scene.add(hemi);
    var sunLight=new THREE.PointLight(0xfff1d6,2.6,0,0);scene.add(sunLight);   /* the sun lights the side of every planet that faces it */
    var M=new THREE.Vector3(0,0,0);                                            /* the sun sits at the origin; camera keyframes are offsets from it */

    /* ---------------- planets in a row along +x: rank by loss share (biggest closest), size by share */
    var SUN_R=3.4;
    function sizeOf(s){return 4.2*Math.sqrt(Math.min(.65,Math.max(0,s||0)));}   /* area ∝ share: a 40% planet has 40× the area of a 1% one */
    /* orbits packed by size so neighbours never overlap, and at least STEP apart so the names under them fit */
    var STEP=3.3;
    function orbits(sz){var c=null,pr=0,o={};KEYS.slice().sort(function(a,b){return rank[a]-rank[b];}).forEach(function(k){
      c=c==null?SUN_R*1.35+3+sz[k]:Math.max(c+pr+1+sz[k],c+STEP);o[k]=c;pr=sz[k];});return o;}
    var R0=null;try{R0=window.RORLabs&&RORLabs._&&RORLabs._.cur&&RORLabs._.cur();}catch(e){}
    var S0=(R0&&R0.shares)||SAMPLE;
    var shares={},rank={},orbR={},fromR={},toR={},size={},fromS={},toS={},grow=1,dirty=true;
    function ranks(){KEYS.slice().sort(function(a,b){return shares[b]-shares[a];}).forEach(function(k,i){rank[k]=i;});}
    KEYS.forEach(function(k){shares[k]=+S0[k]||0;});ranks();
    KEYS.forEach(function(k){size[k]=toS[k]=sizeOf(shares[k]);});
    (function(o){KEYS.forEach(function(k){orbR[k]=toR[k]=o[k];});})(orbits(size));

    var tiltG=new THREE.Group();tiltG.rotation.set(.1,0,.12);scene.add(tiltG);   /* the orbital plane leans so the row of planets rises to the right */
    var sys=new THREE.Group();tiltG.add(sys);
    var circle=(function(){var p=[];for(var i=0;i<=192;i++){var a=i/192*Math.PI*2;p.push(new THREE.Vector3(Math.cos(a),0,Math.sin(a)));}return new THREE.BufferGeometry().setFromPoints(p);})();
    var ringM=new THREE.LineBasicMaterial({transparent:true,opacity:.2,depthWrite:false});
    var ball=new THREE.SphereGeometry(1,G0.seg,Math.round(G0.seg*.7));
    var P={};
    KEYS.forEach(function(k,i){
      var orbitLine=new THREE.Line(circle,ringM);sys.add(orbitLine);
      var holder=new THREE.Group();sys.add(holder);                        /* axial tilt + spin live here */
      var map=tex(surface(k,G0.tex,G0.tex/2)),mat=new THREE.MeshLambertMaterial({map:map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.38}),mesh=new THREE.Mesh(ball,mat);   /* self-glow keeps the far side light */
      holder.add(mesh);holder.rotation.z=(i%2?1:-1)*(.1+.05*i);
      if(k===RING){
        var rg=new THREE.RingGeometry(1.45,2.35,64),pos=rg.attributes.position,uv=rg.attributes.uv,v=new THREE.Vector3();
        for(var j=0;j<pos.count;j++){v.fromBufferAttribute(pos,j);uv.setXY(j,(v.length()-1.45)/.9,1);}
        var rc=document.createElement('canvas');rc.width=128;rc.height=4;var rx=rc.getContext('2d');
        for(var s=0;s<128;s++){var a=.15+.6*Math.abs(Math.sin(s*.35))*(s<12||s>116?.3:1);rx.fillStyle='rgba(236,214,170,'+a.toFixed(2)+')';rx.fillRect(s,0,1,4);}
        var ring=new THREE.Mesh(rg,new THREE.MeshBasicMaterial({map:tex(rc),transparent:true,side:THREE.DoubleSide,depthWrite:false}));
        ring.rotation.x=-Math.PI/2+.35;holder.add(ring);
      }
      P[k]={line:orbitLine,holder:holder,mesh:mesh,i:i};
    });
    var t0=performance.now();
    function placePlanets(tt){
      KEYS.forEach(function(k){
        var p=P[k],r=orbR[k],i=p.i,a=-.04+(still?0:Math.sin(tt*.25+i*1.7)*.018);   /* a row that sways a little along its orbit */
        p.line.scale.setScalar(r);p.holder.scale.setScalar(size[k]);p.holder.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
        if(!still)p.mesh.rotation.y=tt*(.12+.03*i);
      });
      tiltG.updateMatrixWorld(true);
    }
    /* ---------------- people as stars: everyone far away, people like me close to the sun */
    function dotTex(){var c=document.createElement('canvas');c.width=c.height=32;var x=c.getContext('2d'),gr=x.createRadialGradient(16,16,0,16,16,16);
      gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.4,'rgba(255,255,255,.8)');gr.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gr;x.fillRect(0,0,32,32);return new THREE.CanvasTexture(c);}
    function glowTex(){var c=document.createElement('canvas');c.width=c.height=256;var x=c.getContext('2d'),gr=x.createRadialGradient(128,128,0,128,128,128);
      gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.18,'rgba(255,255,255,.75)');gr.addColorStop(.42,'rgba(255,255,255,.22)');gr.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gr;x.fillRect(0,0,256,256);return new THREE.CanvasTexture(c);}
    var DOT=dotTex();
    function cloud(n,fn){var a=new Float32Array(n*3);for(var i=0;i<n;i++){var q=fn();a[i*3]=q[0];a[i*3+1]=q[1];a[i*3+2]=q[2];}
      var b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.BufferAttribute(a,3));return b;}
    var crowdM=new THREE.PointsMaterial({size:1.6,map:DOT,transparent:true,depthWrite:false,opacity:.8});
    scene.add(new THREE.Points(cloud(G0.stars,function(){var u=rnd()*2-1,a=rnd()*Math.PI*2,r=110+rnd()*120,s=Math.sqrt(1-u*u);return[Math.cos(a)*s*r,u*r*.7,Math.sin(a)*s*r];}),crowdM));
    var cohortM=new THREE.PointsMaterial({size:.7,map:DOT,transparent:true,depthWrite:false,opacity:0});
    scene.add(new THREE.Points(cloud(G0.co,function(){var r=5+Math.abs(gauss())*4.5,a=rnd()*Math.PI*2;return[Math.cos(a)*r,gauss()*1.6,Math.sin(a)*r];}),cohortM));

    /* ---------------- me = the sun: granulated surface + glow + Orbit ring (74% arc, like the logo); lock shell for "my data" */
    var me=new THREE.Group();me.position.copy(M);scene.add(me);
    var core=new THREE.Mesh(new THREE.SphereGeometry(SUN_R,48,32),new THREE.MeshBasicMaterial({map:tex(sunSurface(G0.tex,G0.tex/2))}));me.add(core);
    var glowM=new THREE.SpriteMaterial({map:glowTex(),color:0xffa63d,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),glow=new THREE.Sprite(glowM);me.add(glow);
    var halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex(),color:0xffd27a,transparent:true,depthWrite:false,opacity:.55}));halo.scale.setScalar(SUN_R*3);me.add(halo);
    var orbit=new THREE.Group();orbit.rotation.x=-Math.PI/2+.42;me.add(orbit);
    var spin=new THREE.Group();orbit.add(spin);
    var arcM=new THREE.MeshBasicMaterial({transparent:true});spin.add(new THREE.Mesh(new THREE.TorusGeometry(SUN_R+1.3,.18,8,128,Math.PI*2*.74),arcM));
    var fullM=new THREE.MeshBasicMaterial({transparent:true,opacity:0}),full=new THREE.Mesh(new THREE.TorusGeometry(SUN_R+1.3,.18,8,128),fullM);spin.add(full);
    var shellM=new THREE.MeshBasicMaterial({wireframe:true,transparent:true,opacity:0}),shell=new THREE.Mesh(new THREE.IcosahedronGeometry(SUN_R+2.4,1),shellM);me.add(shell);
    var veilM=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),veil=new THREE.Mesh(new THREE.SphereGeometry(SUN_R+2.3,24,16),veilM);me.add(veil);

    /* ---------------- share card rising in front of the sun */
    var score=(R0&&R0.total)||parseInt(((document.querySelector('.t-score .big')||{}).textContent||'742').replace(/\D/g,''),10)||742;
    var skin=(document.querySelector('.skins button.on')||{dataset:{}}).dataset.skin||'aurora';
    var SKINS={aurora:['#5B48C7','#8A76F7','#3DDCA5','#ffffff'],ink:['#1B1734','#2A2356','#352C6B','#ffffff'],paper:['#F3F0FE','#E4DBFF','#D2C4FF','#241C4F']};
    var cardCv=document.createElement('canvas');cardCv.width=480;cardCv.height=600;
    var cardTex=new THREE.CanvasTexture(cardCv);cardTex.colorSpace=THREE.SRGBColorSpace;
    var cardM=new THREE.MeshBasicMaterial({map:cardTex,transparent:true,side:THREE.DoubleSide,opacity:0});
    var card=new THREE.Mesh(new THREE.PlaneGeometry(4.8,6),cardM);card.visible=false;scene.add(card);
    var CARD_X=7.5,CARD_Z=9;
    function drawCard(){
      var x=cardCv.getContext('2d'),w=480,h=600,s=SKINS[skin]||SKINS.aurora;
      x.clearRect(0,0,w,h);x.beginPath();
      if(x.roundRect)x.roundRect(0,0,w,h,44);else x.rect(0,0,w,h);
      var gr=x.createLinearGradient(0,0,w*.7,h);gr.addColorStop(0,s[0]);gr.addColorStop(.55,s[1]);gr.addColorStop(1,s[2]);x.fillStyle=gr;x.fill();
      x.strokeStyle=s[3];x.globalAlpha=.16;x.lineWidth=34;x.beginPath();x.arc(w-20,20,120,0,Math.PI*2);x.stroke();x.globalAlpha=1;
      x.fillStyle=s[3];x.font='600 24px "Pretendard Variable",Inter,system-ui,sans-serif';x.textBaseline='top';x.fillText('ROR Labs',40,40);
      x.font='800 168px Sora,"Pretendard Variable",system-ui,sans-serif';x.textBaseline='alphabetic';x.fillText(String(score),32,360);
      x.font='500 24px "Pretendard Variable",Inter,system-ui,sans-serif';x.globalAlpha=.85;x.fillText(T.card,40,410);x.globalAlpha=1;
      cardTex.needsUpdate=true;dirty=true;
    }

    /* ---------------- future: as-is runs flat through every orbit; with-a-change lifts clear of the orbits */
    var TSEG=120,TRAD=6;
    var BASE_C=[[0,0,0],[-3,0,6],[-7,0,12],[-12,0,17],[-18,0,21],[-25,0,24]],BETTER_C=[[0,0,0],[-2,3,5.5],[-5,6.5,10.5],[-9.5,8.5,15],[-15,9.5,19],[-21,10,22]];
    var baseM=new THREE.MeshBasicMaterial({color:0x9C95B8,transparent:true,opacity:0,depthWrite:false}),betterM=new THREE.MeshBasicMaterial({color:0x4FD69B,transparent:true,opacity:0,depthWrite:false});
    function tube(ctrl,m){return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ctrl.map(function(q){return new THREE.Vector3(q[0],q[1],q[2]);})),TSEG,.28,TRAD,false),m);}
    var baseTube=tube(BASE_C,baseM),betterTube=tube(BETTER_C,betterM);tiltG.add(baseTube);tiltG.add(betterTube);   /* paths run in the orbital plane */
    var yrs=document.getElementById('yrs'),lev=document.getElementById('leverToggle'),futGoal=.6,futLever=0,fut=.6;
    function readFuture(){futGoal=.15+.85*((yrs?+yrs.value:10)/20);futLever=lev&&lev.checked?1:0;dirty=true;wake();}
    if(yrs)yrs.addEventListener('input',readFuture);if(lev)lev.addEventListener('change',readFuture);
    [].forEach.call(document.querySelectorAll('.skins button'),function(b){b.addEventListener('click',function(){skin=b.getAttribute('data-skin')||'aurora';drawCard();wake();});});

    /* ---------------- HTML: labels projected from 3D points (pills in chapter 01, name tags under the hero planets) */
    function mk(tag,cls,html,parent){var d=document.createElement(tag);d.className=cls;d.innerHTML=html;(parent||labelsEl).appendChild(d);return d;}
    var meLbl=mk('div','r3-lbl me','<b>'+score+'</b><small>'+T.me+'</small>');meLbl.setAttribute('aria-hidden','true');
    var lblW={};
    function nameHtml(k){return '<span class="full">'+NAMES[k]+'</span><span class="short">'+(SHORT[k]||NAMES[k])+'</span>';}
    function open(k){if(window.RORLabs&&RORLabs.openRisk)RORLabs.openRisk(k);}
    var modLbl=KEYS.map(function(k){var el=mk('button','r3-lbl mod',nameHtml(k)+' <em></em>');
      el.type='button';el.tabIndex=-1;el.addEventListener('click',function(){open(k);});
      return{k:k,el:el,pct:el.querySelector('em'),v:new THREE.Vector3()};});
    var tagLbl=KEYS.map(function(k){var el=mk('button','r3-lbl tag','<b>'+TAG[k]+'</b><em></em>');
      el.type='button';el.tabIndex=-1;el.addEventListener('click',function(){open(k);});
      return{k:k,el:el,pct:el.querySelector('em'),v:new THREE.Vector3(),c:new THREE.Vector3()};});
    var stage=document.querySelector('.hero-stage');
    function refreshLabels(){
      var ch=false;
      modLbl.forEach(function(m){var t=Math.round(shares[m.k]*100)+'%';if(m.pct.textContent!==t){m.pct.textContent=t;ch=true;}m.el.setAttribute('aria-label',NAMES[m.k]+' '+t+(KO?' · 자세히 보기':' · details'));});
      tagLbl.forEach(function(m){var t=Math.round(shares[m.k]*100)+'%';m.pct.textContent=t;m.el.setAttribute('aria-label',NAMES[m.k]+' '+t+(KO?' · 자세히 보기':' · details'));});
      if(ch)measureLabels();
    }

    function setScore(n){n=Math.round(+n);if(!n)return;score=n;meLbl.firstChild.textContent=String(n);drawCard();wake();}
    function setShares(s){
      if(!s)return;var sum=0;KEYS.forEach(function(k){sum+=+s[k]||0;});if(!(sum>0))return;
      KEYS.forEach(function(k){shares[k]=(+s[k]||0)/sum;});ranks();
      KEYS.forEach(function(k){fromR[k]=orbR[k];fromS[k]=size[k];toS[k]=sizeOf(shares[k]);});
      var o=orbits(toS);KEYS.forEach(function(k){toR[k]=o[k];});
      grow=0;refreshLabels();wake();
    }
    document.addEventListener('ror:score',function(e){if(!e.detail)return;setScore(e.detail.total);setShares(e.detail.shares);});

    /* ---------------- theme: light mode keeps the page tone, dark mode turns on the deep-space backdrop */
    var dark=false,starLight=new THREE.Color(),starDark=new THREE.Color('#F2EEFF'),ringLight=new THREE.Color(),ringDark=new THREE.Color('#B9AEE8'),lastSp=-1;
    function tok(n,f){var v=getComputedStyle(root).getPropertyValue(n).trim();return new THREE.Color(v||f);}
    function applyTheme(){
      var ground=tok('--ground','#FBFAFF'),navy=tok('--navy','#8A76F7'),hsl={};ground.getHSL(hsl);dark=hsl.l<.3;
      starLight.copy(navy);ringLight.copy(navy);
      KEYS.forEach(function(k){P[k].mesh.material.emissiveIntensity=dark?.12:.38;});
      glowM.blending=dark?THREE.AdditiveBlending:THREE.NormalBlending;glowM.opacity=dark?1:.6;glowM.needsUpdate=true;
      cohortM.color.set(dark?'#FFE7A8':'#5B48C7');arcM.color.set('#B3A2FF');fullM.color.set('#B3A2FF');shellM.color.set('#B3A2FF');veilM.color.set('#C9B8FF');
      lastSp=-1;dirty=true;wake();
    }
    function setSpace(sp){   /* 0 = light page, 1 = deep space */
      sp=Math.round(sp*50)/50;if(sp===lastSp)return;lastSp=sp;
      space.style.opacity=String(sp);root.classList.toggle('r3d-space',sp>.5);
      crowdM.color.copy(starLight).lerp(starDark,sp);crowdM.size=1.6+.6*sp;
      ringM.color.copy(ringLight).lerp(ringDark,sp);
      hemi.intensity=1.3-1.05*sp;
      labelsEl.classList.toggle('space',sp>.5);
    }
    /* ---------------- camera keyframes (offsets from the sun): hero, then one per chapter intro.
       ax/ay = where in that stop's empty box the camera target sits (hero: the sun near its left edge);
       pp = position on portrait screens; sun = sun size. */
    var KF=[
      {p:[0,13,92],pp:[0,20,114],t:[0,0,0],ay:.42,sun:1.35,me:1,tags:1,fit:1},   /* hero: fitted to the stage width, a name tag under each planet */
      {p:[18,26,76],t:[22,0,0],mods:1,me:1},
      {p:[0,18,30],t:[0,0,0],co:1},
      {p:[15,6,27],t:[7.5,3,9],card:1},
      {p:[6,28,36],t:[-8,2,8],path:1},
      {p:[10,7,22],t:[0,.3,0],lock:1}
    ];
    var WK=['mods','me','co','card','path','lock','sun','tags'];
    var stops=[stage].concat(IDS.map(function(id){return document.querySelector('.chap-intro[data-for="'+id+'"] .spot');}));
    var W=1,Hh=1,anchors=[0],far=1,farY=1,portrait=false,narrow=null;
    function measure(){
      anchors=[0];var y=scrollY;
      for(var i=1;i<stops.length;i++){var s=stops[i],prev=anchors[i-1],b=s&&s.getBoundingClientRect();
        anchors.push(b?Math.max(prev+1,b.top+b.height/2+y-innerHeight*.5):prev+1);}
      dirty=true;
    }
    function resize(){
      W=layer.clientWidth||innerWidth;Hh=layer.clientHeight||innerHeight;
      renderer.setSize(W,Hh,false);cam.aspect=W/Hh;
      portrait=W/Hh<.8;cam.fov=portrait?52:40;far=portrait?.9:1;farY=portrait?1.35:1;   /* portrait: steeper, more top-down */
      var n=W<600;if(n!==narrow){narrow=n;labelsEl.classList.toggle('narrow',n);measureLabels();}
      measure();wake();
    }
    var rq=0;function queueResize(){if(!rq)rq=requestAnimationFrame(function(){rq=0;resize();});}

    function focus(i){var s=stops[i],k=KF[i];if(s){var b=s.getBoundingClientRect();return[b.left+b.width*(k.ax==null?.5:k.ax),b.top+b.height*(k.ay==null?.5:k.ay)];}return[W/2,Hh/2];}
    function visibility(){      /* 1 when a hero/intro stop sits mid-screen, 0 when section content fills the view */
      var v=0;for(var i=0;i<stops.length;i++){var s=stops[i];if(!s)continue;var b=s.getBoundingClientRect(),c=b.top+b.height/2;
        v=Math.max(v,1-Math.abs(c-Hh/2)/(Hh*.55));}
      return Math.min(1,Math.max(0,v));
    }
    function kp(k){return (portrait&&k.pp)?k.pp:[k.p[0]*far,k.p[1]*farY,k.p[2]*far];}
    /* fit: spread the row over the whole stage width — the sun's left edge at the left padding, the last planet (and its
       name) at the right. Camera distance follows from the pixels per world unit that this needs. */
    function fitStop(i){
      var k=KF[i],s=stops[i],b=s?s.getBoundingClientRect():{left:0,top:0,width:W,height:Hh};
      var pad=Math.max(14,b.width*.03),avail=Math.max(160,b.width-2*pad),last=0;
      KEYS.forEach(function(q){last=Math.max(last,toR[q]+Math.max(toS[q],1.4));});
      var sunR=SUN_R*(k.sun||1),ppu=avail/(last+sunR),d=(Hh/2)/(Math.tan(cam.fov*Math.PI/360)*ppu);
      var dir=(portrait&&k.pp)?k.pp:k.p,len=Math.hypot(dir[0],dir[1],dir[2]);
      return{p:[dir[0]/len*d,dir[1]/len*d,dir[2]/len*d],f:[b.left+pad+sunR*ppu,b.top+b.height*(k.ay==null?.5:k.ay)]};
    }
    function goal(){
      var y=scrollY,n=anchors.length,i=0;while(i<n-1&&y>=anchors[i+1])i++;
      var j=Math.min(i+1,n-1),a=KF[i],b=KF[j],e=0;
      if(i<n-1){var u=(y-anchors[i])/(anchors[i+1]-anchors[i]),v=Math.min(1,Math.max(0,(u-.45)/.55));e=v*v*(3-2*v);}   /* park, then glide */
      var ia=a.fit?fitStop(i):null,ib=b.fit?fitStop(j):null;
      var fa=ia?ia.f:focus(i),fb=ib?ib.f:focus(j),vis=visibility(),o={p:[],t:[],vis:vis,op:.72+.28*vis,fx:fa[0]+(fb[0]-fa[0])*e,fy:fa[1]+(fb[1]-fa[1])*e};
      var pa=ia?ia.p:kp(a),pb=ib?ib.p:kp(b);
      for(var k=0;k<3;k++){o.p[k]=pa[k]+(pb[k]-pa[k])*e;o.t[k]=a.t[k]+(b.t[k]-a.t[k])*e;}
      WK.forEach(function(w){var d=w==='sun'?1:0,x=a[w]==null?d:a[w],z=b[w]==null?d:b[w];o[w]=x+(z-x)*e;});
      return o;
    }

    /* ---------------- frame */
    var S=null,v3=new THREE.Vector3(),look=new THREE.Vector3(),tmpV=new THREE.Vector3(),lastOp=-1;
    var SK=['op','vis','fx','fy'].concat(WK);
    function place(el,world,w){
      if(w<.02){if(el._o!==0){el.style.opacity='0';el._o=0;}return;}
      v3.copy(world).project(cam);
      if(v3.z>1||v3.z<-1){if(el._o!==0){el.style.opacity='0';el._o=0;}return;}
      el.style.transform='translate3d('+((v3.x*.5+.5)*W).toFixed(1)+'px,'+((-v3.y*.5+.5)*Hh).toFixed(1)+'px,0) translate(-50%,-100%)';
      var o=Math.min(1,w).toFixed(2);if(el._o!==o){el.style.opacity=o;el._o=o;}
    }
    /* planet labels: project, keep inside the screen, then push overlapping ones upward */
    function measureLabels(){modLbl.forEach(function(m){lblW[m.k]=[m.el.offsetWidth||60,m.el.offsetHeight||20];});}
    var nav=document.querySelector('.nav'),chapBar=document.querySelector('.chap'),heroEl=document.querySelector('.hero');
    var avoidEls=[].slice.call(document.querySelectorAll('.hero .wrap>div:not(.hero-stage),.chap-intro .txt,.hero-stage .stage-cap'));
    function layoutMods(w){
      var list=[],top=(nav?nav.getBoundingClientRect().bottom:0)+4,bottom=chapBar?chapBar.getBoundingClientRect().top-4:Hh,avoid=[];
      if(w>=.02)avoidEls.forEach(function(e){var b=e.getBoundingClientRect();if(b.bottom>0&&b.top<Hh)avoid.push(b);});
      modLbl.forEach(function(m){
        if(w<.02){m.x=null;return;}
        v3.copy(m.v).project(cam);
        if(v3.z>1||v3.z<-1){m.x=null;return;}
        var sz=lblW[m.k]||[60,20];m.w=sz[0];m.h=sz[1]+4;
        m.x=(v3.x*.5+.5)*W;m.y=(-v3.y*.5+.5)*Hh;
        if(m.x<-10||m.x>W+10){m.x=null;return;}                    /* planet off screen → no label */
        avoid.forEach(function(b){                                /* label box: x±w/2, y-h..y */
          if(m.x+m.w/2<b.left-4||m.x-m.w/2>b.right+4||m.y<b.top-2||m.y-m.h>b.bottom+2)return;
          if(b.right<W*.6&&b.width<W*.7)m.x=b.right+m.w/2+8;       /* text column on the left → move right of it */
          else m.y=b.top-4;                                        /* full-width card below → sit above it */
        });
        m.x=Math.min(W-m.w/2-6,Math.max(m.w/2+6,m.x));
        list.push(m);
      });
      list.sort(function(a,b){return b.y-a.y;});                  /* nearest-to-bottom first; later ones move up */
      for(var i=1;i<list.length;i++)for(var j=0;j<i;j++){
        var a=list[j],b=list[i];
        if(Math.abs(a.x-b.x)<(a.w+b.w)/2+4&&Math.abs(a.y-b.y)<a.h)b.y=a.y-a.h;
      }
      list.forEach(function(m){if(m.y-m.h<top)m.y=top+m.h;});
      list.sort(function(a,b){return a.y-b.y;});
      for(var p=1;p<list.length;p++)for(var q=0;q<p;q++){
        var c=list[q],d=list[p];
        if(Math.abs(c.x-d.x)<(c.w+d.w)/2+4&&d.y-c.y<d.h)d.y=c.y+d.h;
      }
      modLbl.forEach(function(m){
        var off=m.x==null||m.y>bottom;
        if(off){if(m.el._o!==0){m.el.style.opacity='0';m.el.style.pointerEvents='none';m.el._o=0;}return;}
        m.el.style.transform='translate3d('+m.x.toFixed(1)+'px,'+m.y.toFixed(1)+'px,0) translate(-50%,-100%)';
        var o=Math.min(1,w).toFixed(2);if(m.el._o!==o){m.el.style.opacity=o;m.el.style.pointerEvents=o>.5?'auto':'none';m.el.tabIndex=o>.5?0:-1;m.el._o=o;}
      });
    }
    /* name tags hang under the planets on one line that follows the row: centre + the biggest planet's radius */
    function layoutTags(w){
      var drop=0;
      tagLbl.forEach(function(m){var h=P[m.k].holder,r=size[m.k]*sys.scale.x*(m.k===RING?1.1:1);h.getWorldPosition(m.c);
        v3.copy(m.c).project(cam);m.x=(v3.x*.5+.5)*W;m.y=(-v3.y*.5+.5)*Hh;m.on=v3.z<=1&&v3.z>=-1;
        tmpV.copy(m.c);tmpV.y-=r;tmpV.project(cam);if(m.on)drop=Math.max(drop,(-tmpV.y*.5+.5)*Hh-m.y);});
      tagLbl.forEach(function(m){var el=m.el;
        if(w<.02||!m.on||m.x<-20||m.x>W+20){if(el._o!==0){el.style.opacity='0';el.style.pointerEvents='none';el.tabIndex=-1;el._o=0;}return;}
        el.style.transform='translate3d('+m.x.toFixed(1)+'px,'+(m.y+drop+6).toFixed(1)+'px,0) translate(-50%,0)';
        var o=Math.min(1,w).toFixed(2);if(el._o!==o){el.style.opacity=o;el.style.pointerEvents=o>.5?'auto':'none';el.tabIndex=o>.5?0:-1;el._o=o;}});
    }
    function easeOutBack(x){var c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);}
    /* returns true while something besides the ambient motion is still moving (camera settling, growth, intro) */
    function frame(now,dt){
      var G=goal(),k=(S&&!still)?1-Math.exp(-dt*5):1,move=0;
      if(!S)S=JSON.parse(JSON.stringify(G));
      for(var i=0;i<3;i++){move+=Math.abs(G.p[i]-S.p[i])+Math.abs(G.t[i]-S.t[i]);S.p[i]+=(G.p[i]-S.p[i])*k;S.t[i]+=(G.t[i]-S.t[i])*k;}
      move+=(Math.abs(G.fx-S.fx)+Math.abs(G.fy-S.fy))/40;
      SK.forEach(function(w){move+=Math.abs(G[w]-S[w]);S[w]+=(G[w]-S[w])*k;});
      move+=Math.abs(futGoal-fut);fut+=(futGoal-fut)*(still?1:1-Math.exp(-dt*6));

      var tt=(now-t0)/1000,intro=still?1:Math.min(1,tt/1.4);
      if(grow<1){grow=still?1:Math.min(1,grow+dt/1.2);var e=1-Math.pow(1-grow,3);
        KEYS.forEach(function(q){orbR[q]=fromR[q]+(toR[q]-fromR[q])*e;size[q]=fromS[q]+(toS[q]-fromS[q])*e;});move+=1;}
      sys.scale.setScalar(.6+.4*(1-Math.pow(1-intro,3)));
      placePlanets(tt);
      setSpace(dark?1:0);

      cam.position.set(M.x+S.p[0],M.y+S.p[1],M.z+S.p[2]);
      look.set(M.x+S.t[0],M.y+S.t[1],M.z+S.t[2]);cam.lookAt(look);
      cam.setViewOffset(W,Hh,W/2-S.fx,Hh/2-S.fy,W,Hh);

      var hb=heroEl?heroEl.getBoundingClientRect().bottom:0,heroF=Math.min(1,Math.max(0,(hb-Hh*.3)/(Hh*.4)));
      var op=(Math.max(S.op,heroF)*Math.min(1,still?1:tt/.8)).toFixed(3);if(op!==lastOp){layer.style.opacity=op;lastOp=op;}
      me.scale.setScalar(Math.max(.001,easeOutBack(intro)*(.6+.4*S.vis)*S.sun));
      if(!still)core.rotation.y=tt*.04;
      glow.scale.setScalar(SUN_R*(5.2+(still?0:Math.sin(tt*1.3)*.15)));
      spin.rotation.z=still?-.6:-tt*.3-(1-intro)*Math.PI;

      cohortM.opacity=.95*S.co;cohortM.size=.7+.4*S.co;crowdM.opacity=.85-.35*S.co;
      card.visible=S.card>.01;
      if(card.visible){card.position.set(CARD_X,-6+S.card*9+(still?0:Math.sin(tt*1.4)*.15),CARD_Z);card.lookAt(cam.position);cardM.opacity=Math.min(1,S.card*1.3);}
      var pathOn=S.path>.01;baseTube.visible=betterTube.visible=pathOn;
      if(pathOn){var segs=Math.round(fut*TSEG)*TRAD*6;baseTube.geometry.setDrawRange(0,segs);betterTube.geometry.setDrawRange(0,segs);
        baseM.opacity=S.path*(futLever?.25:.65);betterM.opacity=S.path*(futLever?1:.4);}
      arcM.opacity=1-.9*S.lock;fullM.opacity=S.lock;shellM.opacity=.35*S.lock;veilM.opacity=.12*S.lock;
      full.visible=shell.visible=veil.visible=S.lock>.01;
      ringM.opacity=.12+.16*S.mods;

      var lw=intro*Math.max(0,S.vis*1.4-.4);
      place(meLbl,tmpV.copy(me.position).add(v3.set(0,SUN_R*me.scale.x+2,0)),S.me*lw);
      modLbl.forEach(function(m){P[m.k].holder.getWorldPosition(m.v);m.v.y+=size[m.k]*sys.scale.x*(m.k===RING?1.15:1)+.6;});
      layoutMods(S.mods*lw);
      layoutTags(S.tags*lw);
      return move>.01||tt<1.5||grow<1;
    }

    /* ---------------- loop: full rate while the camera moves, a slower ambient rate when settled, asleep when
       settled with reduced motion, hidden, or behind a modal. Steps quality down when frames run slow. */
    function running(){return !dead&&!document.hidden&&!modalOpen;}
    function wake(){if(running()&&!raf){last=performance.now();raf=requestAnimationFrame(tick);}}
    function tick(now){
      raf=0;if(!running())return;
      var L=LV[level],fps=(moving||dirty)?L.fps:L.idle;
      if(now-last<1000/fps-2){raf=requestAnimationFrame(tick);return;}
      var dt=Math.min(.1,(now-last)/1000);last=now;
      var was=moving;moving=frame(now,dt)||dirty;dirty=false;
      renderer.render(scene,cam);
      if(!started){started=true;root.classList.add('r3d-on');}
      if(was&&moving){                                    /* judge speed only on frames that should run at full rate */
        if(dt>1.6/L.fps){slow++;fast=0;}else{fast++;if(fast>30)slow=0;}
        if(slow>=12&&level<LV.length-1){level++;slow=0;setDpr();renderer.setSize(W,Hh,false);}
      }
      if(moving||!still)raf=requestAnimationFrame(tick);   /* reduced motion + settled → sleep until scroll/resize/etc */
    }
    function kill(){
      dead=true;if(raf)cancelAnimationFrame(raf);raf=0;
      try{renderer.dispose();}catch(e){}
      layer.innerHTML='';labelsEl.innerHTML='';root.classList.remove('r3d-on','r3d-space');fail();
    }

    placePlanets(0);refreshLabels();applyTheme();drawCard();
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){drawCard();measureLabels();wake();});
    new MutationObserver(function(){requestAnimationFrame(applyTheme);}).observe(root,{attributes:true,attributeFilter:['data-theme']});
    try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);}catch(e){}
    addEventListener('resize',queueResize);
    if(window.ResizeObserver)new ResizeObserver(function(){measure();wake();}).observe(document.body);
    addEventListener('scroll',function(){dirty=true;wake();},{passive:true});
    new MutationObserver(function(){var o=!!document.querySelector('.ob-ov');if(o!==modalOpen){modalOpen=o;dirty=true;wake();}}).observe(document.body,{childList:true});
    document.addEventListener('visibilitychange',function(){dirty=true;wake();});
    resize();wake();

    /* ms per frame (scene update + render + GPU finish), for checking weak devices: ROR3D.bench(60) */
    function bench(n){n=n||60;var gl=renderer.getContext(),t=performance.now();
      for(var i=0;i<n;i++){frame(t+i*16,1/60);renderer.render(scene,cam);}gl.finish();return +((performance.now()-t)/n).toFixed(2);}
    window.ROR3D={setScore:setScore,setShares:setShares,bench:bench,tier:function(){return dead?'off':['high','mid','lite','lite-75'][level];},stop:kill};
  }
})();