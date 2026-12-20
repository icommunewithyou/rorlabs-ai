/* ROR Labs — what Korean law asks of advertising messages (정보통신망법 제50조, 시행령 제61조·제62조의3), in one place:
   - nothing is sent from 21:00 to 08:00 Korean time (제50조 ③; we do not ask for the separate night-time consent);
   - every message says it is advertising, who sends it and how to refuse it (제50조 ④);
   - consent is asked again within two years of the day it was given (제50조 ⑧, 시행령 제62조의3): without a new yes it ends. */
'use strict';
const HOUR_MS = 3600000, DAY_MS = 24 * HOUR_MS;
const KST_OFFSET_MS = 9 * HOUR_MS;
const NIGHT_FROM = 21, NIGHT_UNTIL = 8;
/* two years, counted short of a leap day so the question never comes late */
const CONSENT_MS = 730 * DAY_MS;
/* how long before the end the person is asked again */
const REMIND_MS = 30 * DAY_MS;
const SENDER = 'ROR Labs';

function isNight(ms) {
  const hour = new Date(ms + KST_OFFSET_MS).getUTCHours();
  return hour >= NIGHT_FROM || hour < NIGHT_UNTIL;
}
/* how long an alert may still be delivered: the seconds left until 21:00 Korean time, none at night */
function secondsUntilNight(ms) {
  if (isNight(ms)) return 0;
  const intoDay = (ms + KST_OFFSET_MS) % DAY_MS;
  return Math.floor((NIGHT_FROM * HOUR_MS - intoDay) / 1000);
}
/* the alert for an offer: marked as advertising, with the sender and the way to stop. A financial company's ad carries
   its review number as well. */
function offerAlert(offer) {
  const review = offer.review ? '\n' + offer.review : '';
  return { t: '(광고) ' + offer.company, b: offer.title + review + '\n보낸 곳: ' + SENDER + ' · 수신거부: 사이트의 「기업 제안 받기」 끄기', u: '/#offers', tag: 'offer' };
}
module.exports = { isNight, secondsUntilNight, offerAlert, CONSENT_MS, REMIND_MS, SENDER };
