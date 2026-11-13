/* ROR Labs — 첫 화면 위험 카드 터널 (CSS 3D). 사이트 기본 화면.
   카드 9장 = 계산 엔진의 위험 영역 M1~M9. 카메라는 수직 원통의 안쪽 벽 가까이에 서 있어서
   먼 벽(가운데)은 작게, 옆 벽은 크게 다가온다(Melius식 복도). 복도 끝에 내 점수 구슬.
   - 글자는 전부 HTML이라 늘 선명하다. Three.js 없음.
   - 점수·비중은 시작할 때 RORLabs._.cur()로, 이후에는 document의 'ror:score' 이벤트로 받는다.
   - 움직임 줄이기면 자동 회전하지 않는다. 화면 밖이거나 탭이 숨겨지면 멈춘다.
   순수 계산 함수(heroFit·cardAngle·cardOpacity)는 node에서도 쓰도록 module.exports로 내보낸다. */
(function(root){
  'use strict';

  var STEP=20;   /* degrees between neighbouring cards; 9 cards span 180° */

  /* sizes for a viewport: radius R, camera offset D, perspective pp, card width/height, vanishing-point height */
  function heroFit(width,height){
    var w=Math.min(width,1920),mob=w<720,R=Math.round(w*(mob?1.3:1.05));
    var cw=Math.round(R*STEP*Math.PI/180*0.97);
    return {mob:mob,R:R,D:Math.round(R*0.06),pp:Math.round(R*0.22),cw:cw,ch:cw*2,vy:mob?'43%':'50%'};
  }
  /* card i of n, spun by `spin` degrees, folded into [-n*step/2, n*step/2) */
  function cardAngle(i,n,step,spin){
    var span=n*step,th=((i-(n-1)/2)*step+spin)%span;
    if(th>=span/2)th-=span;
    if(th<-span/2)th+=span;
    return th;
  }
  /* fully visible up to 78°, fades out by 84° (cards beside the camera) */
  function cardOpacity(theta){return Math.max(0,Math.min(1,(84-Math.abs(theta))/6));}

  var api={heroFit:heroFit,cardAngle:cardAngle,cardOpacity:cardOpacity};
  if(typeof module==='object'&&module.exports){module.exports=api;}
  if(typeof document==='undefined')return;
  root.RORHero=api;
  var html=document.documentElement;

  /* ------------------------------------------------ nav: notch on the hero, frosted bar after it */
  function navState(){
    var hero=document.querySelector('.hero');
    if(!hero||!('IntersectionObserver' in root)){html.classList.add('nav-solid');return;}
    new IntersectionObserver(function(es){html.classList.toggle('nav-solid',!es[0].isIntersecting);},{rootMargin:'-64px 0px 0px 0px'}).observe(hero);
  }
  navState();
})(typeof self!=='undefined'?self:this);
