/* ROR Labs: the calm card in each area's window: a painting to look at, one small thing to try, and the study behind it.
   Each area has four paintings: a new one every Monday, and a button to see the others.
   The idea comes from three books (named on the card). Nothing is copied from them: the words are our own and every painting
   is a public-domain work from The Met's open access collection (CC0), served from this site.
   What each study says is recorded in docs/care-sources.md. A card never changes the index, and each one says so. */
(function (root) {
  'use strict';
  var CARE = [
    { id: 'care-museum', area: 'M1', doi: '10.1136/bmj.l6377', journal: 'BMJ, 2019',
      ko: { todo: '이번 달에 전시나 공연 하나 보러 가기', why: '영국의 50세 이상 6,710명을 14년 동안 지켜본 연구예요. 전시나 공연을 몇 달에 한 번 이상 본 사람은 전혀 보지 않은 사람보다 사망 위험이 31% 낮았어요.', limit: '함께 나타난 관계일 뿐, 전시가 수명을 늘렸다는 뜻은 아니에요.', safe: '' },
      en: { todo: 'See one exhibition or show this month', why: 'A study followed 6,710 people aged 50 and over in England for 14 years. Those who went to museums, galleries or shows every few months or more had a 31% lower risk of dying than those who never went.', limit: 'The two went together. It doesn’t show that going made people live longer.', safe: '' },
      art: [
      { img: '/assets/care/museum.jpg', w: 485, h: 583, met: 13124,
        ko: { title: '14번가 시절의 메트로폴리탄 미술관', artist: '프랭크 월러', year: '1881년', look: '그림 속 사람은 한 작품 앞에 몸을 기울이고 있어요. 나라면 어느 그림 앞에 설까요?', alt: '붉은 벽에 그림이 가득 걸린 전시실에서 한 사람이 오른쪽 벽의 작품 쪽으로 몸을 기울이고 있다.' },
        en: { title: 'Interior View of the Metropolitan Museum of Art when in Fourteenth Street', artist: 'Frank Waller', year: '1881', look: 'Someone is leaning in to see one picture better. Which one would you stop at?', alt: 'A gallery with red walls full of paintings. One visitor leans in towards a picture on the right.' } },
      { img: '/assets/care/sideshow.jpg', w: 586, h: 387, met: 437654,
        ko: { title: '서커스 사이드쇼', artist: '조르주 쇠라', year: '1887~88년', look: '무대에서 어떤 소리가 들리는 것 같나요?', alt: '밤의 서커스 무대. 가운데에서 한 사람이 긴 악기를 불고, 앞쪽에 관객의 뒷모습이 보인다.' },
        en: { title: 'Circus Sideshow', artist: 'Georges Seurat', year: '1887–88', look: 'What do you think the music sounds like?', alt: 'A circus stage at night. One person plays a long horn in the middle, with the backs of the crowd in front.' } },
      { img: '/assets/care/jatte.jpg', w: 585, h: 393, met: 437658,
        ko: { title: '〈그랑드자트섬의 일요일 오후〉 습작', artist: '조르주 쇠라', year: '1884년', look: '햇볕과 그늘 가운데 어디에 앉고 싶나요?', alt: '강가 풀밭에 사람들이 앉거나 서서 쉬고 있다. 오른쪽에 양산을 쓴 사람이 크게 보인다.' },
        en: { title: 'Study for “A Sunday on La Grande Jatte”', artist: 'Georges Seurat', year: '1884', look: 'Sun or shade? Where would you sit?', alt: 'People sit and stand on the grass by a river. On the right, a large figure holds a parasol.' } },
      { img: '/assets/care/piano.jpg', w: 452, h: 583, met: 459112,
        ko: { title: '피아노 치는 두 소녀', artist: '오귀스트 르누아르', year: '1892년', look: '두 사람은 어떤 곡을 치고 있을까요?', alt: '한 소녀가 피아노 앞에 앉아 악보를 넘기고, 다른 소녀가 옆에서 함께 본다.' },
        en: { title: 'Two Young Girls at the Piano', artist: 'Auguste Renoir', year: '1892', look: 'Which song do you think they’re playing?', alt: 'One girl sits at a piano with a hand on the sheet music. Another leans in to read it with her.' } }
      ] },
    { id: 'care-dance', area: 'M2', doi: '10.1001/jamanetworkopen.2020.17688', journal: 'JAMA Network Open, 2020',
      ko: { todo: '좋아하는 음악 한 곡에 맞춰 천천히 춤추기', why: '건강한 65세 이상을 대상으로 한 실험들을 모아 봤어요. 음악이나 리듬에 맞춰 균형을 잡는 활동을 한 사람은 넘어질 위험이 37% 낮았어요.', limit: '정해진 동작을 배워 여럿이 함께한 활동이에요. 집에서 한 곡 추는 효과를 잰 것은 아니에요.', safe: '균형 잡기가 힘들면 벽이나 의자를 잡고 하세요.' },
      en: { todo: 'Dance slowly to one song you like', why: 'This one pools trials with healthy people aged 65 and over. Those who did balance activities set to music or a rhythm had a 37% lower risk of falling.', limit: 'Those were taught routines, done with other people. Nobody measured one song at home.', safe: 'If you feel unsteady, hold on to a wall or a chair.' },
      art: [
      { img: '/assets/care/dance.jpg', w: 551, h: 598, met: 438817,
        ko: { title: '무용 수업', artist: '에드가르 드가', year: '1874년', look: '춤추는 사람, 쉬는 사람, 기다리는 사람을 하나씩 찾아보세요.', alt: '초록 벽 연습실에 흰 치마를 입은 무용수가 많다. 한 명은 춤추고, 몇 명은 뒤쪽에 앉아 있고, 지팡이를 든 선생님이 지켜본다.' },
        en: { title: 'The Dance Class', artist: 'Edgar Degas', year: '1874', look: 'Find someone dancing, someone resting and someone waiting.', alt: 'A green rehearsal room full of dancers in white skirts. One is dancing, some wait at the back, and a teacher with a tall stick looks on.' } },
      { img: '/assets/care/barre.jpg', w: 586, h: 542, met: 436139,
        ko: { title: '바에서 연습하는 무용수들', artist: '에드가르 드가', year: '1877년', look: '두 사람은 어디에 기대어 균형을 잡고 있나요?', alt: '두 무용수가 벽에 붙은 봉을 잡고 한쪽 다리를 들어 올린다. 왼쪽 바닥에 물뿌리개가 있다.' },
        en: { title: 'Dancers Practicing at the Barre', artist: 'Edgar Degas', year: '1877', look: 'What are the two dancers holding on to for balance?', alt: 'Two dancers hold a rail on the wall and stretch one leg. A watering can stands on the floor to the left.' } },
      { img: '/assets/care/whip.jpg', w: 573, h: 346, met: 11140,
        ko: { title: '손잡고 달리기 놀이', artist: '윈즐로 호머', year: '1872년', look: '맨발로 풀밭을 달리면 어떤 느낌일까요?', alt: '빨간 학교 건물 앞 풀밭에서 아이들이 손을 잡고 줄지어 달린다.' },
        en: { title: 'Snap the Whip', artist: 'Winslow Homer', year: '1872', look: 'How would the grass feel under bare feet?', alt: 'Boys hold hands in a line and run across a field in front of a red schoolhouse.' } },
      { img: '/assets/care/steps.jpg', w: 587, h: 462, met: 436526,
        ko: { title: '첫걸음, 밀레를 따라', artist: '빈센트 반 고흐', year: '1890년', look: '아이는 누구에게 걸어가고 있나요? 두 팔의 모양을 보세요.', alt: '뜰에서 한 사람이 무릎을 굽히고 두 팔을 벌린다. 맞은편에서 다른 사람이 아이를 잡고 걸음을 돕는다.' },
        en: { title: 'First Steps, after Millet', artist: 'Vincent van Gogh', year: '1890', look: 'Who is the child walking to? Look at the open arms.', alt: 'In a garden, one person kneels with arms wide open. Across from them, another helps a small child take a step.' } }
      ] },
    { id: 'care-boulevard', area: 'M3', doi: '10.3390/ijerph16152766', journal: 'IJERPH, 2019',
      ko: { todo: '출발하기 전에 잔잔한 음악 골라 두기', why: '20명이 모의 운전을 한 실험이에요. 록 음악을 들을 때는 잔잔한 음악을 듣거나 음악이 없을 때보다 속도가 들쭉날쭉했고 차선도 더 자주 넘었어요.', limit: '작은 실험이에요. 음악 없이 운전할 때보다 안전해진다는 뜻은 아니에요.', safe: '운전 중에는 그림을 보거나 음악을 고르지 마세요.' },
      en: { todo: 'Pick calm music before you set off', why: 'Twenty people drove in a simulator. With rock music, their speed was less steady and they crossed the lane line more often than with light music or none.', limit: 'It was a small test. It doesn’t show that music is safer than silence.', safe: 'Don’t look at pictures or pick songs while you drive.' },
      art: [
      { img: '/assets/care/boulevard.jpg', w: 568, h: 453, met: 437310,
        ko: { title: '겨울 아침의 몽마르트르 대로', artist: '카미유 피사로', year: '1897년', look: '붐비는 길이지만 멀리서 보면 어떤 느낌이 드나요?', alt: '높은 곳에서 내려다본 넓은 겨울 거리. 잎이 진 나무 사이로 마차와 사람이 오간다.' },
        en: { title: 'The Boulevard Montmartre on a Winter Morning', artist: 'Camille Pissarro', year: '1897', look: 'It’s a busy street. How does it feel from up here?', alt: 'A wide winter street seen from above. Carriages and people pass between bare trees.' } },
      { img: '/assets/care/carriage.jpg', w: 579, h: 415, met: 436095,
        ko: { title: '삼등 열차', artist: '오노레 도미에', year: '1864년', look: '여러 사람이 함께 타고 있어요. 저마다 어디로 가는 길일까요?', alt: '붐비는 열차 안. 앞자리에 아기를 안은 사람과 바구니를 든 사람이 앉아 있고, 한 아이가 잠들어 있다.' },
        en: { title: 'The Third-Class Carriage', artist: 'Honoré Daumier', year: '1864', look: 'They’re all travelling together. Where might each of them be going?', alt: 'A crowded train. In front sit a person with a baby and another with a basket, next to a sleeping child.' } },
      { img: '/assets/care/jalais.jpg', w: 589, h: 446, met: 437299,
        ko: { title: '퐁투아즈의 잘레 언덕', artist: '카미유 피사로', year: '1867년', look: '길을 따라 눈으로 천천히 걸어 보세요. 어디에서 쉬어 갈까요?', alt: '언덕 사이로 흙길이 내려가고, 길 위에 두 사람이 있다. 아래에는 지붕이 보이는 작은 마을이 있다.' },
        en: { title: 'Jalais Hill, Pontoise', artist: 'Camille Pissarro', year: '1867', look: 'Walk down the path with your eyes. Where would you stop for a rest?', alt: 'A dirt path runs down between green hills, with two people on it. A small village sits below.' } },
      { img: '/assets/care/bridge.jpg', w: 557, h: 424, met: 437680,
        ko: { title: '빌뇌브라가렌의 다리', artist: '알프레드 시슬레', year: '1872년', look: '물결에 비친 색을 몇 가지나 찾을 수 있나요?', alt: '맑은 날의 강. 왼쪽에서 다리가 강을 건너고, 건너편에 집들이 늘어서 있다.' },
        en: { title: 'The Bridge at Villeneuve-la-Garenne', artist: 'Alfred Sisley', year: '1872', look: 'How many colors can you find in the water?', alt: 'A river on a clear day. A bridge crosses from the left, with a row of houses on the far bank.' } }
      ] },
    { id: 'care-harvesters', area: 'M4', doi: '10.1037/pag0000228', journal: 'Psychology and Aging, 2018',
      ko: { todo: '들뜨거나 화가 났을 때는 큰돈 결정을 하루 미루기', why: '실험에서 들뜨거나 화가 난 사람은 거짓 광고 속 물건을 사겠다는 마음이 더 컸어요. 연구자들은 마음이 차분해질 때까지 돈 결정을 미루면 도움이 될 수 있다고 해요.', limit: '광고를 보여 준 실험이에요. 하루라는 기준은 저희가 정했어요.', safe: '' },
      en: { todo: 'Excited or angry? Leave big money decisions until tomorrow', why: 'In an experiment, people who were excited or angry were keener to buy things from misleading ads. The researchers say waiting until you’re calm may help protect you.', limit: 'People were looking at ads in a lab. Waiting a day is our own rule of thumb.', safe: '' },
      art: [
      { img: '/assets/care/harvesters.jpg', w: 587, h: 430, met: 435809,
        ko: { title: '추수하는 사람들', artist: '피터르 브뤼헐', year: '1565년', look: '일하는 사람과 나무 아래에서 쉬는 사람 가운데 누구에게 먼저 눈이 가나요?', alt: '황금빛 밀밭. 왼쪽에서는 사람들이 밀을 베고, 오른쪽 나무 아래에서는 여럿이 앉아 먹고 한 사람은 누워 쉰다.' },
        en: { title: 'The Harvesters', artist: 'Pieter Bruegel the Elder', year: '1565', look: 'Some people are working and some are resting under the tree. Who do you notice first?', alt: 'A golden wheat field. People cut wheat on the left. On the right a group sits eating under a tree and one man lies resting.' } },
      { img: '/assets/care/bubbles.jpg', w: 590, h: 570, met: 435888,
        ko: { title: '비눗방울', artist: '장 시메옹 샤르댕', year: '1733~34년경', look: '비눗방울이 터질 때까지 얼마나 남았을까요? 숨을 천천히 쉬며 보세요.', alt: '한 젊은이가 창턱에 기대어 대롱으로 비눗방울을 불고, 뒤에서 아이가 바라본다.' },
        en: { title: 'Soap Bubbles', artist: 'Jean Siméon Chardin', year: 'about 1733–34', look: 'How long until the bubble pops? Breathe slowly while you look.', alt: 'A young man leans on a ledge and blows a soap bubble through a straw while a child looks on.' } },
      { img: '/assets/care/cypress.jpg', w: 564, h: 442, met: 436535,
        ko: { title: '사이프러스가 있는 밀밭', artist: '빈센트 반 고흐', year: '1889년', look: '바람은 어느 쪽으로 불고 있을까요?', alt: '노란 밀밭 위로 구름이 소용돌이치고, 오른쪽에 키 큰 사이프러스 나무가 서 있다.' },
        en: { title: 'Wheat Field with Cypresses', artist: 'Vincent van Gogh', year: '1889', look: 'Which way is the wind blowing?', alt: 'Clouds swirl over a yellow wheat field. Tall cypress trees stand on the right.' } },
      { img: '/assets/care/hostess.jpg', w: 586, h: 499, met: 436677,
        ko: { title: '여관 주인에게 셈을 치르는 사람', artist: '피터르 더 호흐', year: '1670년경', look: '두 사람이 나란히 서서 셈을 하고 있어요. 어떤 말이 오갈까요?', alt: '어두운 헛간에서 붉은 옷을 입은 사람과 여관 주인이 나란히 서서 셈을 한다. 뒤쪽 밝은 방에 사람들이 있다.' },
        en: { title: 'Paying the Hostess', artist: 'Pieter de Hooch', year: 'about 1670', look: 'They’re settling the bill. What do you think they’re saying?', alt: 'In a dark barn, a man in red and the innkeeper stand together over the bill. People sit in a brighter room behind.' } }
      ] },
    { id: 'care-pitcher', area: 'M5', doi: '10.1080/17470218.2015.1094494', journal: 'Quarterly Journal of Experimental Psychology, 2016',
      ko: { todo: '우리 집을 그리고 나가는 길과 소화기 자리 표시하기', why: '낱말을 외우는 실험을 일곱 번 했더니, 글로 쓴 것보다 그림으로 그린 것을 더 잘 기억했어요.', limit: '낱말로 한 실험이라 대피로에도 똑같이 들어맞는지는 몰라요.', safe: '' },
      en: { todo: 'Draw your home and mark the ways out', why: 'In seven experiments, people remembered words better when they drew them than when they wrote them down.', limit: 'Those were words, so we don’t know if it works the same way for an escape route.', safe: '' },
      art: [
      { img: '/assets/care/pitcher.jpg', w: 545, h: 614, met: 437881,
        ko: { title: '물 주전자를 든 여인', artist: '요하네스 페르메이르', year: '1662년경', look: '빛은 어디에서 들어오나요? 우리 집에서 가장 밝은 곳도 떠올려 보세요.', alt: '흰 두건을 쓴 여인이 왼쪽 창문을 잡고, 다른 손으로 물 주전자를 들고 있다. 창에서 빛이 들어온다.' },
        en: { title: 'Young Woman with a Water Pitcher', artist: 'Johannes Vermeer', year: 'about 1662', look: 'Where is the light coming from? Think of the brightest spot in your home.', alt: 'A woman in a white hood holds a window on the left and a water pitcher in her other hand. Light comes in through the window.' } },
      { img: '/assets/care/couple.jpg', w: 581, h: 513, met: 436675,
        ko: { title: '젊은 부부가 있는 실내', artist: '피터르 더 호흐', year: '1662~65년경', look: '이 방에서 밖으로 나가는 길은 어디일까요?', alt: '창으로 빛이 드는 방에 두 사람이 있고, 바닥에 작은 개가 있다. 왼쪽 문 너머로 다른 방이 보인다.' },
        en: { title: 'Interior with a Young Couple', artist: 'Pieter de Hooch', year: 'about 1662–65', look: 'Which way would you leave this room?', alt: 'Two people in a room lit by tall windows, with a small dog on the floor. A doorway on the left leads to another room.' } },
      { img: '/assets/care/vase.jpg', w: 553, h: 441, met: 436121,
        ko: { title: '꽃병 옆에 앉은 여인', artist: '에드가르 드가', year: '1865년', look: '꽃과 사람 가운데 어디에 먼저 눈이 갔나요?', alt: '커다란 꽃병에 여러 색 꽃이 가득하고, 오른쪽 끝에 한 사람이 턱에 손을 대고 앉아 다른 곳을 본다.' },
        en: { title: 'A Woman Seated beside a Vase of Flowers', artist: 'Edgar Degas', year: '1865', look: 'What did you see first, the flowers or the person?', alt: 'A huge vase of many-colored flowers. At the far right, a person sits with a hand to their mouth, looking away.' } },
      { img: '/assets/care/waterbed.jpg', w: 515, h: 611, met: 436676,
        ko: { title: '물 주전자를 든 여인과 침대 옆의 남자', artist: '피터르 더 호흐', year: '1667~70년경', look: '벽에 비친 창문 모양의 빛을 찾아보세요. 우리 집에는 언제 볕이 드나요?', alt: '한 사람이 물 주전자를 들고 방을 지나간다. 벽에는 창문 모양의 햇빛이 비치고, 오른쪽에 앉은 사람과 개가 있다.' },
        en: { title: 'Woman with a Water Pitcher, and a Man by a Bed', artist: 'Pieter de Hooch', year: 'about 1667–70', look: 'Find the shape of the window on the wall. When does the sun reach your home?', alt: 'A woman carries a water pitcher across a room. Sunlight in the shape of a window falls on the wall, and a man and a dog are on the right.' } }
      ] },
    { id: 'care-maid', area: 'M6', doi: '10.1037/pag0000228', journal: 'Psychology and Aging, 2018',
      ko: { todo: '재촉하는 연락은 끊고, 숨을 고른 뒤 직접 확인하기', why: '실험에서 들뜨거나 화가 난 사람은 거짓 광고에 더 쉽게 마음이 움직였어요. 마음을 급하게 만드는 것은 사기에 흔히 쓰이는 방법이에요.', limit: '광고를 보여 준 실험이에요. 전화나 문자 사기를 직접 시험한 것은 아니에요.', safe: '' },
      en: { todo: 'Hang up on anyone rushing you, take a breath, then check for yourself', why: 'In an experiment, people who were excited or angry were easier to win over with misleading ads. Stirring up feelings is a common trick in scams.', limit: 'People were looking at ads in a lab, not answering scam calls.', safe: '' },
      art: [
      { img: '/assets/care/maid.jpg', w: 534, h: 614, met: 437878,
        ko: { title: '잠든 하녀', artist: '요하네스 페르메이르', year: '1656~57년경', look: '뒤쪽 문은 열려 있나요, 닫혀 있나요? 천천히 보면 처음에 놓친 것이 보여요.', alt: '탁자에 한쪽 팔을 괴고 잠든 여인. 오른쪽 뒤로 열린 문이 있고 그 너머로 방이 보인다.' },
        en: { title: 'A Maid Asleep', artist: 'Johannes Vermeer', year: 'about 1656–57', look: 'Is the door at the back open or closed? Look slowly and you’ll spot things you missed.', alt: 'A woman asleep at a table, her head on one hand. Behind her on the right, an open door leads to another room.' } },
      { img: '/assets/care/goldsmith.jpg', w: 502, h: 586, met: 459052,
        ko: { title: '공방의 금세공사', artist: '페트루스 크리스투스', year: '1449년', look: '오른쪽 아래의 둥근 거울을 보세요. 가게 밖에 누가 있나요?', alt: '붉은 옷의 금세공사가 작은 저울을 들고 앉아 있고, 뒤에 두 손님이 서 있다. 탁자의 둥근 거울에 바깥 거리가 비친다.' },
        en: { title: 'A Goldsmith in his Shop', artist: 'Petrus Christus', year: '1449', look: 'Look at the round mirror on the right. Who is outside the shop?', alt: 'A goldsmith in red sits with a small scale while two customers stand behind him. A round mirror on the table reflects the street.' } },
      { img: '/assets/care/girl.jpg', w: 544, h: 611, met: 437879,
        ko: { title: '젊은 여인 습작', artist: '요하네스 페르메이르', year: '1665~67년경', look: '이 사람은 어떤 기분일까요? 1분 뒤에도 같은 답인가요?', alt: '어두운 배경 앞에서 푸른 천을 두른 젊은 여인이 고개를 돌려 이쪽을 보며 옅게 웃는다.' },
        en: { title: 'Study of a Young Woman', artist: 'Johannes Vermeer', year: 'about 1665–67', look: 'What is she feeling? Would you say the same a minute from now?', alt: 'A young woman in a pale blue wrap turns to look at us with a faint smile against a dark background.' } },
      { img: '/assets/care/lute.jpg', w: 534, h: 614, met: 437880,
        ko: { title: '류트를 든 젊은 여인', artist: '요하네스 페르메이르', year: '1662~63년경', look: '창밖에 무엇이 있을까요? 그림에서 본 것과 짐작한 것을 나눠 보세요.', alt: '창가 탁자에 앉은 여인이 류트를 만지며 창밖을 본다. 뒤쪽 벽에 큰 지도가 걸려 있다.' },
        en: { title: 'Young Woman with a Lute', artist: 'Johannes Vermeer', year: 'about 1662–63', look: 'What is outside the window? Sort what you can see from what you’re guessing.', alt: 'A woman at a table tunes a lute and looks towards the window. A large map hangs on the wall behind her.' } }
      ] },
    { id: 'care-oxbow', area: 'M7', doi: '10.1080/0361073X.2018.1521432', journal: 'Experimental Aging Research, 2018',
      ko: { todo: '가족이 다시 만날 곳을 지도로 함께 그리기', why: '젊은 사람과 나이 든 사람 모두 낱말을 글로 쓸 때보다 그림으로 그릴 때 더 잘 기억했고, 그 차이는 나이 든 사람에게서 더 컸어요.', limit: '낱말로 한 실험이라 재난 때에도 똑같이 들어맞는지는 몰라요.', safe: '' },
      en: { todo: 'Draw a map together of where your family will meet', why: 'Younger and older adults both remembered words better when they drew them than when they wrote them. The gap was bigger for older adults.', limit: 'Those were words, so we don’t know if it works the same way in a disaster.', safe: '' },
      art: [
      { img: '/assets/care/oxbow.jpg', w: 584, h: 394, met: 10497,
        ko: { title: '폭풍이 지나간 뒤, 홀리오크산에서 본 풍경', artist: '토머스 콜', year: '1836년', look: '왼쪽의 먹구름에서 오른쪽의 맑은 들판으로 천천히 눈을 옮겨 보세요.', alt: '왼쪽 언덕 위에는 먹구름과 부러진 나무가 있고, 오른쪽에는 굽이도는 강과 맑은 들판이 펼쳐진다.' },
        en: { title: 'View from Mount Holyoke after a Thunderstorm (The Oxbow)', artist: 'Thomas Cole', year: '1836', look: 'Move your eyes slowly from the dark clouds on the left to the clear fields on the right.', alt: 'Dark clouds and a broken tree on a hill to the left. To the right, a river bends through clear, sunny fields.' } },
      { img: '/assets/care/andes.jpg', w: 585, h: 316, met: 10481,
        ko: { title: '안데스의 심장', artist: '프레더릭 에드윈 처치', year: '1859년', look: '폭포에서 눈 덮인 산까지 천천히 올라가 보세요.', alt: '앞쪽에 작은 폭포와 숲이 있고, 멀리 갈색 산과 눈 덮인 봉우리가 보인다.' },
        en: { title: 'Heart of the Andes', artist: 'Frederic Edwin Church', year: '1859', look: 'Let your eyes climb slowly from the waterfall to the snowy peak.', alt: 'A small waterfall and forest in front, with brown mountains and a snow-covered peak far away.' } },
      { img: '/assets/care/rockies.jpg', w: 589, h: 349, met: 10154,
        ko: { title: '로키산맥, 랜더스 피크', artist: '앨버트 비어슈타트', year: '1863년', look: '햇빛이 가장 밝게 닿은 곳은 어디인가요?', alt: '눈 덮인 산 아래에 폭포와 호수가 있고, 앞쪽 풀밭에 사람과 말, 천막이 모여 있다.' },
        en: { title: 'The Rocky Mountains, Lander’s Peak', artist: 'Albert Bierstadt', year: '1863', look: 'Where does the sunlight fall brightest?', alt: 'Snowy mountains above a waterfall and a lake. People, horses and tents gather on the grass in front.' } },
      { img: '/assets/care/lake.jpg', w: 586, h: 391, met: 11311,
        ko: { title: '조지 호수', artist: '존 프레더릭 켄셋', year: '1869년', look: '잔잔한 물을 보면서 숨을 세 번 천천히 쉬어 보세요.', alt: '물결 없는 넓은 호수. 작은 섬들과 부드러운 산이 옅은 안개 속에 보인다.' },
        en: { title: 'Lake George', artist: 'John Frederick Kensett', year: '1869', look: 'Look at the still water and take three slow breaths.', alt: 'A wide, still lake with small islands and soft mountains in a light haze.' } }
      ] },
    { id: 'care-drawing', area: 'M8', doi: '10.1080/07421656.2016.1166832', journal: 'Art Therapy, 2016',
      ko: { todo: '45분 동안 그리거나 만들기. 잘할 필요는 없어요', why: '어른 39명이 45분 동안 자유롭게 그리고 만들었어요. 약 75%에서 스트레스 호르몬(코르티솔)이 줄었고, 미술을 해 본 경험과는 상관이 없었어요.', limit: '견줄 집단이 없던 작은 연구예요.', safe: '치료를 대신하지 않아요. 많이 힘들면 109에 먼저 전화하세요. 24시간 받아요.' },
      en: { todo: 'Draw or make something for 45 minutes. It doesn’t have to be good', why: 'Thirty-nine adults spent 45 minutes making whatever they liked. Cortisol, a stress hormone, went down in about 75% of them, whether or not they had made art before.', limit: 'It was a small study with no comparison group.', safe: 'This doesn’t replace treatment. If you’re struggling, call 109 first. It’s open 24 hours a day.' },
      art: [
      { img: '/assets/care/drawing.jpg', w: 490, h: 615, met: 437903,
        ko: { title: '마리 조제핀 샤를로트 뒤 발 도녜', artist: '마리 드니즈 빌레르', year: '1801년', look: '그림을 그리던 사람이 고개를 들어 나를 봐요. 무엇을 그리고 있었을까요?', alt: '창가에 앉은 흰 옷의 여인이 무릎에 화판을 세우고 이쪽을 바라본다.' },
        en: { title: 'Marie Joséphine Charlotte du Val d’Ognes', artist: 'Marie Denise Villers', year: '1801', look: 'She looks up from her drawing, straight at you. What was she drawing?', alt: 'A woman in white sits by a window with a drawing board on her lap, looking straight at us.' } },
      { img: '/assets/care/irises.jpg', w: 585, h: 461, met: 436528,
        ko: { title: '붓꽃', artist: '빈센트 반 고흐', year: '1890년', look: '꽃마다 파란색이 조금씩 달라요. 가장 마음에 드는 파랑은 어느 것인가요?', alt: '흰 꽃병에 푸른 붓꽃이 넘치도록 꽂혀 있다. 배경은 옅은 색이고 탁자는 초록색이다.' },
        en: { title: 'Irises', artist: 'Vincent van Gogh', year: '1890', look: 'Every blue is a little different. Which one do you like best?', alt: 'A white jug overflowing with blue irises, on a green table against a pale background.' } },
      { img: '/assets/care/seashore.jpg', w: 464, h: 589, met: 437430,
        ko: { title: '바닷가에서', artist: '오귀스트 르누아르', year: '1883년', look: '파도 소리를 떠올려 보세요. 가까이 들리나요, 멀리 들리나요?', alt: '바닷가 고리버들 의자에 푸른 옷을 입은 사람이 앉아 뜨개질거리를 들고 이쪽을 본다.' },
        en: { title: 'By the Seashore', artist: 'Auguste Renoir', year: '1883', look: 'Imagine the sound of the waves. Are they near or far away?', alt: 'A person in blue sits in a wicker chair by the sea with some needlework, looking at us.' } },
      { img: '/assets/care/reading.jpg', w: 378, h: 551, met: 435991,
        ko: { title: '책 읽는 여인', artist: '카미유 코로', year: '1869~70년', look: '이 사람은 책에 푹 빠져 있어요. 나는 무엇을 할 때 이렇게 되나요?', alt: '들판에 앉은 여인이 턱을 괴고 무릎 위의 책을 읽는다.' },
        en: { title: 'A Woman Reading', artist: 'Camille Corot', year: '1869–70', look: 'She is lost in her book. What do you get lost in?', alt: 'A woman sits in a field with her chin on her hand, reading a book on her lap.' } }
      ] },
    { id: 'care-letter', area: 'M9', doi: '10.1037/0033-2909.132.6.823', journal: 'Psychological Bulletin, 2006',
      ko: { todo: '억울한 일은 답장하기 전에 나만 볼 종이에 먼저 써 보기', why: '마음속 이야기를 털어놓게 한 연구 146개를 모아 보니 몸과 마음에 도움이 되는 쪽이었어요.', limit: '평균 효과는 작았어요.', safe: '답변 기한이 있는 서류는 미루지 마세요. 무료 법률상담은 132예요.' },
      en: { todo: 'Before you reply to something unfair, write it out for your eyes only', why: 'A review of 146 studies found that putting personal thoughts and feelings into words helped people’s health and mood.', limit: 'On average, the effect was small.', safe: 'If a letter has a deadline, don’t wait. For free legal advice, call 132.' },
      art: [
      { img: '/assets/care/letter.jpg', w: 492, h: 611, met: 435714,
        ko: { title: '호기심', artist: '헤라르트 테르보르흐', year: '1660~62년경', look: '편지를 쓰는 사람과 어깨너머로 보는 사람, 두 사람의 마음은 어떨까요?', alt: '탁자에서 한 여인이 편지를 쓰고, 다른 여인이 어깨너머로 들여다본다. 왼쪽에 한 사람이 서 있고 의자 위에는 작은 개가 있다.' },
        en: { title: 'Curiosity', artist: 'Gerard ter Borch', year: 'about 1660–62', look: 'One person writes a letter and another looks over her shoulder. What is each of them feeling?', alt: 'A woman writes a letter at a table while another looks over her shoulder. A third stands on the left, and a small dog sits on a stool.' } },
      { img: '/assets/care/loveletter.jpg', w: 491, h: 611, met: 436322,
        ko: { title: '연애편지', artist: '장 오노레 프라고나르', year: '1770년대 초', look: '이 편지는 받은 것일까요, 보낼 것일까요?', alt: '책상 앞의 여인이 꽃다발과 편지를 들고 이쪽을 돌아본다. 곁에 작은 흰 개가 있다.' },
        en: { title: 'The Love Letter', artist: 'Jean Honoré Fragonard', year: 'early 1770s', look: 'Has she just received this letter, or is she about to send it?', alt: 'A woman at a desk holds flowers and a note and turns to look at us. A small white dog sits beside her.' } },
      { img: '/assets/care/ochter.jpg', w: 550, h: 614, met: 437227,
        ko: { title: '연애편지', artist: '야코프 오흐터르벌트', year: '1670년대 초', look: '편지를 읽는 손의 모양을 보세요. 어떤 소식일까요?', alt: '흰 비단 옷을 입은 여인이 편지를 읽는 동안 한 사람이 머리를 빗겨 준다. 바닥에 작은 개가 엎드려 있다.' },
        en: { title: 'The Love Letter', artist: 'Jacob Ochtervelt', year: 'early 1670s', look: 'Look at her hands as she reads. What kind of news is it?', alt: 'A woman in white satin reads a letter while someone does her hair. A small dog lies on the floor.' } },
      { img: '/assets/care/aristotle.jpg', w: 578, h: 610, met: 437394,
        ko: { title: '호메로스의 흉상을 보는 아리스토텔레스', artist: '렘브란트', year: '1653년', look: '오래 생각하는 사람의 얼굴이에요. 무엇을 떠올리고 있을까요?', alt: '검은 모자를 쓴 사람이 금 사슬을 두르고, 한 손을 흉상의 머리에 얹은 채 생각에 잠겨 있다.' },
        en: { title: 'Aristotle with a Bust of Homer', artist: 'Rembrandt', year: '1653', look: 'This is the face of someone taking their time to think. What is on his mind?', alt: 'A man in a black hat and a gold chain rests one hand on a stone bust, deep in thought.' } }
      ] }
  ];
  var MAX_HEIGHT = 340;   /* px; tall paintings stay on one screen */
  var MINUTE = 60000, DAY = 86400000;
  var MET_MORE = 'https://www.metmuseum.org/art/collection/search?showOnly=openAccess&material=Paintings';
  var VIEW_DOI = '10.1136/bmjopen-2020-043549';   /* the review on looking at art and stress, the same for every card */
  var WORDS = {
    ko: { head: '마음 돌보기',
      lead: '잠깐 숨을 고르는 시간이에요. 그림을 1분만 바라보고, 할 수 있는 일을 하나 해 보세요.',
      week: '이번 주 그림',
      other: '다른 그림',
      next: '다른 그림 보기',
      more: '메트로폴리탄 미술관에서 더 보기',
      fail: '그림을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.',
      rotate: '그림은 매주 월요일에 바뀌어요.',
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
      week: 'This week’s painting',
      other: 'Another painting',
      next: 'Show another',
      more: 'See more at The Met',
      fail: 'The painting didn’t load. Check your connection and try again.',
      rotate: 'The painting changes every Monday.',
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
  /* weeks since 1970, starting on Monday in the reader's own time zone */
  function weekNo(t) { var d = new Date(t); return Math.floor((Math.floor((t - d.getTimezoneOffset() * MINUTE) / DAY) + 3) / 7); }
  function artAt(c, t, step) { return c.art[(weekNo(t) + (step || 0)) % c.art.length]; }
  function doiUrl(doi) { return 'https://doi.org/' + doi; }
  function metUrl(id) { return 'https://www.metmuseum.org/art/collection/search/' + id; }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { CARE: CARE, WORDS: WORDS, VIEW_DOI: VIEW_DOI, MET_MORE: MET_MORE, careFor: careFor, weekNo: weekNo, artAt: artAt, doiUrl: doiUrl, metUrl: metUrl }; return; }

  /* ================= page part ================= */
  var doc = root.document, R = root.RORLabs;
  if (!doc || !R || !R._) return;
  var el = R._.el, esc = R._.esc || function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var L = /^ko/i.test((doc.documentElement && doc.documentElement.lang) || '') ? 'ko' : 'en', W = WORDS[L];

  function link(url, words) { var a = el('a', '', esc(words)); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; }
  function sourceLine(label, url, words) { var p = el('p', 'rc-src', esc(label)); p.appendChild(link(url, words)); return p; }
  function picture(a, onFail) {
    var t = a[L], fig = el('figure', 'rc-fig'), img = el('img'), fit = Math.min(1, MAX_HEIGHT / a.h);   /* the size is known before it loads */
    img.alt = t.title + ', ' + t.artist + '. ' + t.alt; img.width = Math.round(a.w * fit); img.height = Math.round(a.h * fit); img.loading = 'lazy'; img.decoding = 'async';
    img.onerror = onFail;
    img.src = a.img; fig.appendChild(img);
    fig.appendChild(el('figcaption', '', esc(t.title + ' · ' + t.artist + ', ' + t.year)));
    return fig;
  }
  /* the painting and its question; when the picture can't load (offline) a short note takes their place, the action below stays */
  function lookAt(a) {
    var see = el('div', 'rc-see');
    see.appendChild(picture(a, function () { see.textContent = ''; see.appendChild(el('p', 'rc-look', esc(W.fail))); }));
    see.appendChild(el('div', 'rc-k', esc(W.look))); see.appendChild(el('p', 'rc-look', esc(a[L].look)));
    return see;
  }
  /* the button sits above the painting, so it stays in place when a painting of another height comes in */
  function gallery(c, now, onChange) {
    var box = el('div', 'rc-gal'), bar = el('div', 'rc-bar'), label = el('span', 'rc-k'), next = el('button', 'ob-b gh sm', esc(W.next)), view = el('div', ''), step = 0;
    function show() {
      var a = artAt(c, now, step);
      label.innerHTML = esc((step ? W.other : W.week) + ' ' + (step + 1) + '/' + c.art.length) + '<span class="rc-sr">. ' + esc(a[L].title) + '</span>';   /* a screen reader hears which painting came in */
      view.textContent = ''; view.appendChild(lookAt(a)); onChange(a);
    }
    label.setAttribute('aria-live', 'polite'); next.type = 'button'; next.setAttribute('data-act', 'care-next');
    next.onclick = function () { step = (step + 1) % c.art.length; show(); };
    bar.appendChild(label); bar.appendChild(next); box.appendChild(bar); box.appendChild(view); show();
    return box;
  }
  function evidence(c, t, art) {
    var d = el('details', 'rc-why'); d.appendChild(el('summary', '', esc(W.why)));
    d.appendChild(el('p', '', esc(t.why + ' ' + t.limit))); d.appendChild(sourceLine(W.study, doiUrl(c.doi), c.journal));
    d.appendChild(el('p', '', esc(W.view))); d.appendChild(sourceLine(W.study, doiUrl(VIEW_DOI), W.viewSrc));
    d.appendChild(art);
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
    var art = sourceLine(W.art, '', W.met), artLink = art.children[0];
    card.appendChild(gallery(c, Date.now(), function (a) { artLink.href = metUrl(a.met); }));
    var more = el('p', 'rc-src rc-more', esc(W.rotate + ' ')); more.appendChild(link(MET_MORE, W.more)); card.appendChild(more);
    card.appendChild(el('div', 'rc-k', esc(W.do))); card.appendChild(el('b', 'rc-do', esc(t.todo)));
    if (t.safe) card.appendChild(el('p', 'rc-safe', esc(t.safe)));
    if (root.RORActions && root.RORActions.addItem) card.appendChild(addButton(c, t));
    card.appendChild(el('div', 'ob-note', esc(W.noChange))); card.appendChild(evidence(c, t, art));
    box.appendChild(card); return box;
  }

  var css = el('style', '');
  css.textContent = '.rc-block{text-align:left}.rc-card{background:var(--surface-2,#F6F6F6);border-radius:14px;padding:12px;margin-top:8px;display:grid;gap:6px;justify-items:start}' +
    '.rc-gal{width:100%;display:grid;gap:6px}.rc-bar{display:flex;align-items:center;justify-content:space-between;gap:8px}.rc-more{font-size:13px;color:var(--muted,#5C5C66)}' +
    '.rc-fig{margin:0 0 6px;width:100%}.rc-fig img{display:block;max-width:100%;height:auto;margin:0 auto;border-radius:8px}.rc-see{display:grid;gap:6px;width:100%}.rc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
    '.rc-fig figcaption{font-size:12px;color:var(--muted,#5C5C66);margin-top:6px;text-align:center}' +
    '.rc-k{font-size:12px;font-weight:700;color:var(--muted,#5C5C66);margin-top:4px}.rc-card p{margin:0}.rc-look{font-size:14px;line-height:1.55}.rc-do{font-size:15px}' +
    '.rc-safe{font-size:13px;line-height:1.5}.rc-card .ob-note{margin-top:4px;width:100%;box-sizing:border-box;background:var(--surface,#fff)}' +
    '.rc-why{width:100%;font-size:13px;line-height:1.6;color:var(--muted,#5C5C66)}.rc-why summary{cursor:pointer;font-weight:700;padding:10px 0}.rc-why p{margin:0 0 6px}.rc-src a{color:inherit;text-decoration:underline}';
  if (doc.head && doc.head.appendChild) doc.head.appendChild(css);

  root.RORCare = { block: block };
})(typeof window !== 'undefined' ? window : globalThis);
