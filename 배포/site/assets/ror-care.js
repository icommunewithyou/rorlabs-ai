/* ROR Labs: the calm card in each area's window: one painting to look at, one small thing to try, and the study behind it.
   The idea comes from three books (named on the card). Nothing is copied from them: the words are our own and every painting
   is a public-domain work from The Met's open access collection (CC0), served from this site.
   What each study says is recorded in docs/care-sources.md. A card never changes the index, and each one says so. */
(function (root) {
  'use strict';
  var CARE = [
    { id: 'care-museum', area: 'M1', img: '/assets/care/museum.jpg', w: 485, h: 583, met: 13124, doi: '10.1136/bmj.l6377', journal: 'BMJ, 2019',
      ko: { artist: '프랭크 월러', title: '14번가 시절의 메트로폴리탄 미술관', year: '1881년', look: '그림 속 사람은 한 작품 앞에 몸을 기울이고 있어요. 나라면 어느 그림 앞에 설까요?', todo: '이번 달에 전시나 공연 하나 보러 가기', why: '영국의 50세 이상 6,710명을 14년 동안 지켜본 연구예요. 전시나 공연을 몇 달에 한 번 이상 본 사람은 전혀 보지 않은 사람보다 사망 위험이 31% 낮았어요.', limit: '함께 나타난 관계일 뿐, 전시가 수명을 늘렸다는 뜻은 아니에요.', safe: '', alt: '붉은 벽에 그림이 가득 걸린 전시실에서 한 사람이 오른쪽 벽의 작품 쪽으로 몸을 기울이고 있다.' },
      en: { artist: 'Frank Waller', title: 'Interior View of the Metropolitan Museum of Art when in Fourteenth Street', year: '1881', look: 'Someone is leaning in to see one picture better. Which one would you stop at?', todo: 'See one exhibition or show this month', why: 'A study followed 6,710 people aged 50 and over in England for 14 years. Those who went to museums, galleries or shows every few months or more had a 31% lower risk of dying than those who never went.', limit: 'The two went together. It doesn’t show that going made people live longer.', safe: '', alt: 'A gallery with red walls full of paintings. One visitor leans in towards a picture on the right.' } },
    { id: 'care-dance', area: 'M2', img: '/assets/care/dance.jpg', w: 551, h: 598, met: 438817, doi: '10.1001/jamanetworkopen.2020.17688', journal: 'JAMA Network Open, 2020',
      ko: { artist: '에드가르 드가', title: '무용 수업', year: '1874년', look: '춤추는 사람, 쉬는 사람, 기다리는 사람을 하나씩 찾아보세요.', todo: '좋아하는 음악 한 곡에 맞춰 천천히 춤추기', why: '건강한 65세 이상을 대상으로 한 실험들을 모아 봤어요. 음악이나 리듬에 맞춰 균형을 잡는 활동을 한 사람은 넘어질 위험이 37% 낮았어요.', limit: '정해진 동작을 배워 여럿이 함께한 활동이에요. 집에서 한 곡 추는 효과를 잰 것은 아니에요.', safe: '균형 잡기가 힘들면 벽이나 의자를 잡고 하세요.', alt: '초록 벽 연습실에 흰 치마를 입은 무용수가 많다. 한 명은 춤추고, 몇 명은 뒤쪽에 앉아 있고, 지팡이를 든 선생님이 지켜본다.' },
      en: { artist: 'Edgar Degas', title: 'The Dance Class', year: '1874', look: 'Find someone dancing, someone resting and someone waiting.', todo: 'Dance slowly to one song you like', why: 'This one pools trials with healthy people aged 65 and over. Those who did balance activities set to music or a rhythm had a 37% lower risk of falling.', limit: 'Those were taught routines, done with other people. Nobody measured one song at home.', safe: 'If you feel unsteady, hold on to a wall or a chair.', alt: 'A green rehearsal room full of dancers in white skirts. One is dancing, some wait at the back, and a teacher with a tall stick looks on.' } },
    { id: 'care-boulevard', area: 'M3', img: '/assets/care/boulevard.jpg', w: 568, h: 453, met: 437310, doi: '10.3390/ijerph16152766', journal: 'IJERPH, 2019',
      ko: { artist: '카미유 피사로', title: '겨울 아침의 몽마르트르 대로', year: '1897년', look: '붐비는 길이지만 멀리서 보면 어떤 느낌이 드나요?', todo: '출발하기 전에 잔잔한 음악 골라 두기', why: '20명이 모의 운전을 한 실험이에요. 록 음악을 들을 때는 잔잔한 음악을 듣거나 음악이 없을 때보다 속도가 들쭉날쭉했고 차선도 더 자주 넘었어요.', limit: '작은 실험이에요. 음악 없이 운전할 때보다 안전해진다는 뜻은 아니에요.', safe: '운전 중에는 그림을 보거나 음악을 고르지 마세요.', alt: '높은 곳에서 내려다본 넓은 겨울 거리. 잎이 진 나무 사이로 마차와 사람이 오간다.' },
      en: { artist: 'Camille Pissarro', title: 'The Boulevard Montmartre on a Winter Morning', year: '1897', look: 'It’s a busy street. How does it feel from up here?', todo: 'Pick calm music before you set off', why: 'Twenty people drove in a simulator. With rock music, their speed was less steady and they crossed the lane line more often than with light music or none.', limit: 'It was a small test. It doesn’t show that music is safer than silence.', safe: 'Don’t look at pictures or pick songs while you drive.', alt: 'A wide winter street seen from above. Carriages and people pass between bare trees.' } },
    { id: 'care-harvesters', area: 'M4', img: '/assets/care/harvesters.jpg', w: 587, h: 430, met: 435809, doi: '10.1037/pag0000228', journal: 'Psychology and Aging, 2018',
      ko: { artist: '피터르 브뤼헐', title: '추수하는 사람들', year: '1565년', look: '일하는 사람과 나무 아래에서 쉬는 사람 가운데 누구에게 먼저 눈이 가나요?', todo: '들뜨거나 화가 났을 때는 큰돈 결정을 하루 미루기', why: '실험에서 들뜨거나 화가 난 사람은 거짓 광고 속 물건을 사겠다는 마음이 더 컸어요. 연구자들은 마음이 차분해질 때까지 돈 결정을 미루면 도움이 될 수 있다고 해요.', limit: '광고를 보여 준 실험이에요. 하루라는 기준은 저희가 정했어요.', safe: '', alt: '황금빛 밀밭. 왼쪽에서는 사람들이 밀을 베고, 오른쪽 나무 아래에서는 여럿이 앉아 먹고 한 사람은 누워 쉰다.' },
      en: { artist: 'Pieter Bruegel the Elder', title: 'The Harvesters', year: '1565', look: 'Some people are working and some are resting under the tree. Who do you notice first?', todo: 'Excited or angry? Leave big money decisions until tomorrow', why: 'In an experiment, people who were excited or angry were keener to buy things from misleading ads. The researchers say waiting until you’re calm may help protect you.', limit: 'People were looking at ads in a lab. Waiting a day is our own rule of thumb.', safe: '', alt: 'A golden wheat field. People cut wheat on the left. On the right a group sits eating under a tree and one man lies resting.' } },
    { id: 'care-pitcher', area: 'M5', img: '/assets/care/pitcher.jpg', w: 545, h: 614, met: 437881, doi: '10.1080/17470218.2015.1094494', journal: 'Quarterly Journal of Experimental Psychology, 2016',
      ko: { artist: '요하네스 페르메이르', title: '물 주전자를 든 여인', year: '1662년경', look: '빛은 어디에서 들어오나요? 우리 집에서 가장 밝은 곳도 떠올려 보세요.', todo: '우리 집을 그리고 나가는 길과 소화기 자리 표시하기', why: '낱말을 외우는 실험을 일곱 번 했더니, 글로 쓴 것보다 그림으로 그린 것을 더 잘 기억했어요.', limit: '낱말로 한 실험이라 대피로에도 똑같이 들어맞는지는 몰라요.', safe: '', alt: '흰 두건을 쓴 여인이 왼쪽 창문을 잡고, 다른 손으로 물 주전자를 들고 있다. 창에서 빛이 들어온다.' },
      en: { artist: 'Johannes Vermeer', title: 'Young Woman with a Water Pitcher', year: 'about 1662', look: 'Where is the light coming from? Think of the brightest spot in your home.', todo: 'Draw your home and mark the ways out', why: 'In seven experiments, people remembered words better when they drew them than when they wrote them down.', limit: 'Those were words, so we don’t know if it works the same way for an escape route.', safe: '', alt: 'A woman in a white hood holds a window on the left and a water pitcher in her other hand. Light comes in through the window.' } },
    { id: 'care-maid', area: 'M6', img: '/assets/care/maid.jpg', w: 534, h: 614, met: 437878, doi: '10.1037/pag0000228', journal: 'Psychology and Aging, 2018',
      ko: { artist: '요하네스 페르메이르', title: '잠든 하녀', year: '1656~57년경', look: '뒤쪽 문은 열려 있나요, 닫혀 있나요? 천천히 보면 처음에 놓친 것이 보여요.', todo: '재촉하는 연락은 끊고, 숨을 고른 뒤 직접 확인하기', why: '실험에서 들뜨거나 화가 난 사람은 거짓 광고에 더 쉽게 마음이 움직였어요. 마음을 급하게 만드는 것은 사기에 흔히 쓰이는 방법이에요.', limit: '광고를 보여 준 실험이에요. 전화나 문자 사기를 직접 시험한 것은 아니에요.', safe: '', alt: '탁자에 한쪽 팔을 괴고 잠든 여인. 오른쪽 뒤로 열린 문이 있고 그 너머로 방이 보인다.' },
      en: { artist: 'Johannes Vermeer', title: 'A Maid Asleep', year: 'about 1656–57', look: 'Is the door at the back open or closed? Look slowly and you’ll spot things you missed.', todo: 'Hang up on anyone rushing you, take a breath, then check for yourself', why: 'In an experiment, people who were excited or angry were easier to win over with misleading ads. Stirring up feelings is a common trick in scams.', limit: 'People were looking at ads in a lab, not answering scam calls.', safe: '', alt: 'A woman asleep at a table, her head on one hand. Behind her on the right, an open door leads to another room.' } },
    { id: 'care-oxbow', area: 'M7', img: '/assets/care/oxbow.jpg', w: 584, h: 394, met: 10497, doi: '10.1080/0361073X.2018.1521432', journal: 'Experimental Aging Research, 2018',
      ko: { artist: '토머스 콜', title: '폭풍이 지나간 뒤, 홀리오크산에서 본 풍경', year: '1836년', look: '왼쪽의 먹구름에서 오른쪽의 맑은 들판으로 천천히 눈을 옮겨 보세요.', todo: '가족이 다시 만날 곳을 지도로 함께 그리기', why: '젊은 사람과 나이 든 사람 모두 낱말을 글로 쓸 때보다 그림으로 그릴 때 더 잘 기억했고, 그 차이는 나이 든 사람에게서 더 컸어요.', limit: '낱말로 한 실험이라 재난 때에도 똑같이 들어맞는지는 몰라요.', safe: '', alt: '왼쪽 언덕 위에는 먹구름과 부러진 나무가 있고, 오른쪽에는 굽이도는 강과 맑은 들판이 펼쳐진다.' },
      en: { artist: 'Thomas Cole', title: 'View from Mount Holyoke after a Thunderstorm (The Oxbow)', year: '1836', look: 'Move your eyes slowly from the dark clouds on the left to the clear fields on the right.', todo: 'Draw a map together of where your family will meet', why: 'Younger and older adults both remembered words better when they drew them than when they wrote them. The gap was bigger for older adults.', limit: 'Those were words, so we don’t know if it works the same way in a disaster.', safe: '', alt: 'Dark clouds and a broken tree on a hill to the left. To the right, a river bends through clear, sunny fields.' } },
    { id: 'care-drawing', area: 'M8', img: '/assets/care/drawing.jpg', w: 490, h: 615, met: 437903, doi: '10.1080/07421656.2016.1166832', journal: 'Art Therapy, 2016',
      ko: { artist: '마리 드니즈 빌레르', title: '마리 조제핀 샤를로트 뒤 발 도녜', year: '1801년', look: '그림을 그리던 사람이 고개를 들어 나를 봐요. 무엇을 그리고 있었을까요?', todo: '45분 동안 그리거나 만들기. 잘할 필요는 없어요', why: '어른 39명이 45분 동안 자유롭게 그리고 만들었어요. 약 75%에서 스트레스 호르몬(코르티솔)이 줄었고, 미술을 해 본 경험과는 상관이 없었어요.', limit: '견줄 집단이 없던 작은 연구예요.', safe: '치료를 대신하지 않아요. 많이 힘들면 109에 먼저 전화하세요. 24시간 받아요.', alt: '창가에 앉은 흰 옷의 여인이 무릎에 화판을 세우고 이쪽을 바라본다.' },
      en: { artist: 'Marie Denise Villers', title: 'Marie Joséphine Charlotte du Val d’Ognes', year: '1801', look: 'She looks up from her drawing, straight at you. What was she drawing?', todo: 'Draw or make something for 45 minutes. It doesn’t have to be good', why: 'Thirty-nine adults spent 45 minutes making whatever they liked. Cortisol, a stress hormone, went down in about 75% of them, whether or not they had made art before.', limit: 'It was a small study with no comparison group.', safe: 'This doesn’t replace treatment. If you’re struggling, call 109 first. It’s open 24 hours a day.', alt: 'A woman in white sits by a window with a drawing board on her lap, looking straight at us.' } },
    { id: 'care-letter', area: 'M9', img: '/assets/care/letter.jpg', w: 492, h: 611, met: 435714, doi: '10.1037/0033-2909.132.6.823', journal: 'Psychological Bulletin, 2006',
      ko: { artist: '헤라르트 테르보르흐', title: '호기심', year: '1660~62년경', look: '편지를 쓰는 사람과 어깨너머로 보는 사람, 두 사람의 마음은 어떨까요?', todo: '억울한 일은 답장하기 전에 나만 볼 종이에 먼저 써 보기', why: '마음속 이야기를 털어놓게 한 연구 146개를 모아 보니 몸과 마음에 도움이 되는 쪽이었어요.', limit: '평균 효과는 작았어요.', safe: '답변 기한이 있는 서류는 미루지 마세요. 무료 법률상담은 132예요.', alt: '탁자에서 한 여인이 편지를 쓰고, 다른 여인이 어깨너머로 들여다본다. 왼쪽에 한 사람이 서 있고 의자 위에는 작은 개가 있다.' },
      en: { artist: 'Gerard ter Borch', title: 'Curiosity', year: 'about 1660–62', look: 'One person writes a letter and another looks over her shoulder. What is each of them feeling?', todo: 'Before you reply to something unfair, write it out for your eyes only', why: 'A review of 146 studies found that putting personal thoughts and feelings into words helped people’s health and mood.', limit: 'On average, the effect was small.', safe: 'If a letter has a deadline, don’t wait. For free legal advice, call 132.', alt: 'A woman writes a letter at a table while another looks over her shoulder. A third stands on the left, and a small dog sits on a stool.' } }
  ];
  var MAX_HEIGHT = 340;   /* px; tall paintings stay on one screen */
  var VIEW_DOI = '10.1136/bmjopen-2020-043549';   /* the review on looking at art and stress, the same for every card */
  var WORDS = {
    ko: { head: '마음 돌보기',
      lead: '잠깐 숨을 고르는 시간이에요. 그림을 1분만 바라보고, 할 수 있는 일을 하나 해 보세요.',
      look: '1분 바라보기',
      do: '해 볼 일',
      why: '근거와 그림 정보',
      study: '연구: ',
      art: '그림: ',
      met: '메트로폴리탄 미술관 공개 작품(CC0)',
      noChange: '이건 지수를 바꾸지 않아요. 모델에 이 입력이 없기 때문이에요.',
      add: '할 일에 담기',
      view: '그림을 보는 것과 스트레스를 다룬 연구 14개 가운데 13개에서 그림을 본 뒤 스트레스가 줄었다고 했어요. 다만 무작위로 나눠 견준 연구는 4개뿐이에요.',
      viewSrc: 'BMJ Open, 2021',
      books: '『뇌가 힘들 땐 미술관에 가는 게 좋다』(수전 매그새먼·아이비 로스, 윌북)와 『그림의 힘』 1·2(김선현, 세계사)의 주제에서 생각을 얻었어요. 글은 새로 썼고 그림도 따로 골랐어요. 책 속 문장이나 사진은 쓰지 않았어요.' },
    en: { head: 'Take a calm minute',
      lead: 'Time for a short breather. Look at a painting for one minute, then try one small thing.',
      look: 'Look for one minute',
      do: 'Try this',
      why: 'The evidence and the painting',
      study: 'Study: ',
      art: 'Painting: ',
      met: 'The Met, open access (CC0)',
      noChange: 'This doesn’t change your index. The model has no input for it.',
      add: 'Add to my list',
      view: 'In 13 of 14 studies on looking at art and stress, people said they felt less stressed afterwards. Only four of the studies were randomized trials.',
      viewSrc: 'BMJ Open, 2021',
      books: 'The idea comes from the themes of Your Brain on Art by Susan Magsamen and Ivy Ross, and a two-volume Korean book by Kim Sun-hyun on how paintings help us. We wrote the words and chose the paintings ourselves. Nothing is copied from the books.' }
  };
  function careFor(area) { for (var i = 0; i < CARE.length; i++) if (CARE[i].area === area) return CARE[i]; return null; }
  function doiUrl(doi) { return 'https://doi.org/' + doi; }
  function metUrl(id) { return 'https://www.metmuseum.org/art/collection/search/' + id; }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { CARE: CARE, WORDS: WORDS, VIEW_DOI: VIEW_DOI, careFor: careFor, doiUrl: doiUrl, metUrl: metUrl }; return; }

  /* ================= page part ================= */
  var doc = root.document, R = root.RORLabs;
  if (!doc || !R || !R._) return;
  var el = R._.el, esc = R._.esc || function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var L = /^ko/i.test((doc.documentElement && doc.documentElement.lang) || '') ? 'ko' : 'en', W = WORDS[L];

  function link(url, words) { var a = el('a', '', esc(words)); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; }
  function sourceLine(label, url, words) { var p = el('p', 'rc-src', esc(label)); p.appendChild(link(url, words)); return p; }
  function picture(c, t, onFail) {
    var fig = el('figure', 'rc-fig'), img = el('img'), fit = Math.min(1, MAX_HEIGHT / c.h);   /* the size is known before it loads, so nothing jumps */
    img.alt = t.title + ', ' + t.artist + '. ' + t.alt; img.width = Math.round(c.w * fit); img.height = Math.round(c.h * fit); img.loading = 'lazy'; img.decoding = 'async';
    img.onerror = onFail;
    img.src = c.img; fig.appendChild(img);
    fig.appendChild(el('figcaption', '', esc(t.title + ' · ' + t.artist + ', ' + t.year)));
    return fig;
  }
  function evidence(c, t) {
    var d = el('details', 'rc-why'); d.appendChild(el('summary', '', esc(W.why)));
    d.appendChild(el('p', '', esc(t.why + ' ' + t.limit))); d.appendChild(sourceLine(W.study, doiUrl(c.doi), c.journal));
    d.appendChild(el('p', '', esc(W.view))); d.appendChild(sourceLine(W.study, doiUrl(VIEW_DOI), W.viewSrc));
    d.appendChild(sourceLine(W.art, metUrl(c.met), W.met));
    d.appendChild(el('p', '', esc(W.books)));
    return d;
  }
  function addButton(c, t) {
    var b = el('button', 'ob-b gh sm', esc(W.add)); b.type = 'button'; b.setAttribute('data-act', 'care:' + c.id);
    b.onclick = function () { root.RORActions.addItem({ id: c.id, kind: 'check', title: t.todo, area: c.area }); };
    return b;
  }
  function block(area) {
    var c = careFor(area); if (!c) return null;
    var t = c[L], box = el('div', 'rc-block'), card = el('div', 'rc-card');
    box.appendChild(el('div', 'rk-h', esc(W.head))); box.appendChild(el('p', 'rk-p', esc(W.lead)));
    var look = el('div', 'rc-see');
    look.appendChild(picture(c, t, function () { look.hidden = true; }));   /* offline: no picture, so no question about it; the action stays */
    look.appendChild(el('div', 'rc-k', esc(W.look))); look.appendChild(el('p', 'rc-look', esc(t.look)));
    card.appendChild(look);
    card.appendChild(el('div', 'rc-k', esc(W.do))); card.appendChild(el('b', 'rc-do', esc(t.todo)));
    if (t.safe) card.appendChild(el('p', 'rc-safe', esc(t.safe)));
    if (root.RORActions && root.RORActions.addItem) card.appendChild(addButton(c, t));
    card.appendChild(el('div', 'ob-note', esc(W.noChange))); card.appendChild(evidence(c, t));
    box.appendChild(card); return box;
  }

  var css = el('style', '');
  css.textContent = '.rc-block{text-align:left}.rc-card{background:var(--surface-2,#F6F6F6);border-radius:14px;padding:12px;margin-top:8px;display:grid;gap:6px;justify-items:start}' +
    '.rc-fig{margin:0 0 6px;width:100%}.rc-fig img{display:block;max-width:100%;height:auto;margin:0 auto;border-radius:8px}.rc-see{display:grid;gap:6px;width:100%}.rc-see[hidden]{display:none}' +
    '.rc-fig figcaption{font-size:12px;color:var(--muted,#5C5C66);margin-top:6px;text-align:center}' +
    '.rc-k{font-size:12px;font-weight:700;color:var(--muted,#5C5C66);margin-top:4px}.rc-card p{margin:0}.rc-look{font-size:14px;line-height:1.55}.rc-do{font-size:15px}' +
    '.rc-safe{font-size:13px;line-height:1.5}.rc-card .ob-note{margin-top:4px;width:100%;box-sizing:border-box;background:var(--surface,#fff)}' +
    '.rc-why{width:100%;font-size:13px;line-height:1.6;color:var(--muted,#5C5C66)}.rc-why summary{cursor:pointer;font-weight:700;padding:10px 0}.rc-why p{margin:0 0 6px}.rc-src a{color:inherit;text-decoration:underline}';
  if (doc.head && doc.head.appendChild) doc.head.appendChild(css);

  root.RORCare = { block: block };
})(typeof window !== 'undefined' ? window : globalThis);
