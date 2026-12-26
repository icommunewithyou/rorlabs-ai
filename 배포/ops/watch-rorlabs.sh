#!/bin/sh
# ROR Labs, rorlabs.ai server (KVM2): every 5 minutes, checks that the site answers and that its daily backup ran,
# and mails the operator when something breaks (two checks in a row, so a blip is not a mail) and again when it is
# fixed. One mail per run at most, and at most MAX_MAILS_A_DAY a day.
#
# Checks: the first page, /api/health, the two containers' healthcheck, the last rorlabs.ai backup (finished within
# 26 hours and not failed; lines of the other services in the same log are skipped), the disk, the HTTPS certificate.
# Run on this server it cannot tell when the whole server is down (2026-12-26: it filled up, and no mail came). So the
# same file also runs on the other server (KVM4) with WATCH_VIEW=outside, where it checks only what can be seen from
# outside (the first page, /api/health, the certificate) and its mails say so.
#
# Installed at /root/bin/watch-rorlabs.sh on both servers, run by cron:
#   KVM2  */5 * * * * flock -n /root/watch/lock /root/bin/watch-rorlabs.sh
#   KVM4  */5 * * * * WATCH_VIEW=outside WATCH_ENV=/root/ror_sites/.env WATCH_TO=<the operator address of KVM2> flock -n /root/watch/lock /root/bin/watch-rorlabs.sh
# WATCH_TO: KVM4's .env has its own OPERATOR_EMAIL (the English site writes to it), so the address is given here.
# The Resend key, MAIL_FROM and OPERATOR_EMAIL are read from the site's .env only when a mail is sent: no copy is
# kept, and the key goes to curl on stdin, never on its command line. State and its own log are in /root/watch.
# The WATCH_* variables exist for the tests (tools/test/watch.test.js).
set -u

SITE=${WATCH_SITE:-https://rorlabs.ai}
HOST=${WATCH_HOST:-rorlabs.ai}
ENV_FILE=${WATCH_ENV:-/root/rorlabs_site/.env}
BACKUP_LOG=${WATCH_BACKUP_LOG:-/root/backup/backup.log}
STATE=${WATCH_STATE:-/root/watch}
NOW=${WATCH_NOW:-$(date -u +%s)}
MAIL_URL=${WATCH_MAIL_URL:-https://api.resend.com/emails}
MAX_MAILS_A_DAY=${WATCH_MAX_MAILS:-12}
FAILS_TO_ALERT=2
DISK_MAX_PCT=90
CERT_MIN_DAYS=14
BACKUP_MAX_HOURS=26
CERT_WAIT=${WATCH_CERT_WAIT:-20}   # seconds: a server that takes the connection and never answers must not hold this run
CONTAINERS="rorlabs_ai_web rorlabs_ai_api"
VIEW=${WATCH_VIEW:-inside}
case "$VIEW" in
  inside) CHECKS="site api containers backup disk cert"; TAG="" ;;
  outside) CHECKS="site api cert"; TAG="바깥에서 볼 때 " ;;
  *) echo "WATCH_VIEW must be inside or outside, not: $VIEW" >&2; exit 2 ;;
esac

umask 077
mkdir -p "$STATE"
LOG="$STATE/watch.log"
say() { echo "$(date -u -d "@$NOW" +%Y-%m-%dT%H:%M:%SZ) $*" >> "$LOG"; }
# one safe line for a mail or the log: no quotes, backslashes or line breaks
clean() { printf '%s' "$1" | tr '\r\n\t"\\' '     ' | cut -c1-200; }

# ---- the checks: each prints nothing when fine, or one line per problem ----
check_site() {
  code=$(curl -sS -o /dev/null -m 15 -w '%{http_code}' "$SITE/" 2>/dev/null)
  [ "$code" = 000 ] && code=""   # curl's code for no answer at all
  [ "$code" = 200 ] || echo "첫 화면이 응답하지 않아요 (HTTP ${code:-응답 없음})"
}
check_api() {
  body=$(curl -sS -m 15 "$SITE/api/health" 2>/dev/null)
  case "$body" in *'"ok":true'*) ;; *) echo "API(/api/health)가 응답하지 않아요" ;; esac
}
check_containers() {
  for c in $CONTAINERS; do
    s=$(docker inspect -f '{{.State.Health.Status}}' "$c" 2>/dev/null)
    [ "$s" = healthy ] || echo "컨테이너 $c 상태: ${s:-없음}"
  done
}
check_backup() {
  # this site's lines have ok / off-server / FAILED: right after the time; other services put their name there
  last=$(awk '$2=="ok" || $2=="off-server" || $2=="FAILED:"' "$BACKUP_LOG" 2>/dev/null | tail -n 1)
  [ -n "$last" ] || { echo "백업 기록이 없어요 ($BACKUP_LOG)"; return; }
  when=${last%% *}
  case "$last" in *" FAILED:"*) echo "마지막 백업이 실패했어요 ($when): ${last#* FAILED: }"; return ;; esac
  t=$(date -u -d "$when" +%s 2>/dev/null || echo 0)
  [ $((NOW - t)) -le $((BACKUP_MAX_HOURS * 3600)) ] || echo "마지막 백업이 ${BACKUP_MAX_HOURS}시간보다 오래됐어요 (마지막: $when)"
}
check_disk() {
  pct=$(df -P / | awk 'NR==2 { sub("%", "", $5); print $5 }')
  [ "${pct:-0}" -lt "$DISK_MAX_PCT" ] || echo "디스크가 ${pct}% 찼어요 (/)"
}
check_cert() {
  end=$(echo | timeout "$CERT_WAIT" openssl s_client -connect "$HOST:443" -servername "$HOST" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
  # an empty date would read as today: say it could not be read instead
  [ -n "$end" ] && t=$(date -u -d "$end" +%s 2>/dev/null) || { echo "HTTPS 인증서를 읽지 못했어요"; return; }
  days=$(( (t - NOW) / 86400 ))
  [ "$days" -ge "$CERT_MIN_DAYS" ] || echo "HTTPS 인증서가 ${days}일 뒤 끝나요 ($end)"
}

label() {
  case "$1" in
    site) echo "첫 화면" ;; api) echo "API(/api/health)" ;; containers) echo "컨테이너 상태" ;;
    backup) echo "매일 백업" ;; disk) echo "디스크" ;; cert) echo "HTTPS 인증서" ;; *) echo "$1" ;;
  esac
}

# ---- the mail ----
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | head -n 1 | tr -d '\r' | sed 's/^"\(.*\)"$/\1/'; }
send_mail() {   # $1 subject, $2 text with \n between lines (already clean)
  day="$STATE/mails-$(date -u -d "@$NOW" +%Y%m%d)"
  sent=$(cat "$day" 2>/dev/null || echo 0)
  [ "$sent" -lt "$MAX_MAILS_A_DAY" ] || { say "오늘 보낼 수 있는 메일 상한($MAX_MAILS_A_DAY)에 닿아 보내지 않았어요: $1"; return 1; }
  key=$(env_value RESEND_API_KEY); from=$(env_value MAIL_FROM); to=${WATCH_TO:-$(env_value OPERATOR_EMAIL)}
  if [ -z "$key" ] || [ -z "$from" ] || [ -z "$to" ]; then say "메일 설정(RESEND_API_KEY, MAIL_FROM, OPERATOR_EMAIL)이 없어서 보내지 못했어요: $1"; return 1; fi
  body=$(mktemp "$STATE/mail.XXXXXX")
  printf '{"from":"%s","to":["%s"],"subject":"%s","text":"%s"}' "$(clean "$from")" "$(clean "$to")" "$1" "$2" > "$body"
  code=$(printf 'header = "Authorization: Bearer %s"\n' "$key" | curl -sS -m 20 -o /dev/null -w '%{http_code}' -K - -H 'Content-Type: application/json' --data-binary @"$body" "$MAIL_URL" 2>/dev/null)
  rm -f "$body"
  case "$code" in
    2??) echo $((sent + 1)) > "$day"; say "메일 보냄: $1"; return 0 ;;
    *) say "메일을 보내지 못했어요 (HTTP ${code:-응답 없음}): $1"; return 1 ;;
  esac
}

# ---- a test mail: sh watch-rorlabs.sh --test (checks nothing, keeps no state but the day's mail count) ----
if [ "${1:-}" = --test ]; then
  note=""; [ "$VIEW" = outside ] && note="\\n다른 서버(영어 사이트 서버)에서 rorlabs.ai를 지켜보는 알림이에요."
  send_mail "[rorlabs.ai] 알림 시험" "서버 멈춤 알림이 메일을 보낼 수 있는지 확인하는 시험 메일이에요.\\n문제가 생기면 이 주소로 알려요.$note" && exit 0
  exit 1
fi

# ---- one run ----
# old daily mail counts and a long log are trimmed
find "$STATE" -name 'mails-*' -mtime +7 -exec rm -f {} + 2>/dev/null
if [ -f "$LOG" ] && [ "$(wc -l < "$LOG")" -gt 2000 ]; then tail -n 1000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"; fi
broke=""; fixed=""; broke_text=""; fixed_text=""
for name in $CHECKS; do
  problem=$(check_$name | while IFS= read -r line; do printf '%s / ' "$(clean "$line")"; done)
  problem=${problem% / }
  f="$STATE/$name"; n=0; alerted=0
  [ -f "$f" ] && read -r n alerted < "$f"
  if [ -n "$problem" ]; then
    n=$((n + 1))
    [ "$n" -eq 1 ] && say "$name: $problem"
    if [ "$n" -ge "$FAILS_TO_ALERT" ] && [ "$alerted" = 0 ]; then broke="$broke $name"; broke_text="$broke_text- $problem\\n"; fi
  else
    [ "$n" -gt 0 ] && say "$name: 정상"
    n=0
    if [ "$alerted" = 1 ]; then fixed="$fixed $name"; fixed_text="$fixed_text- $(label "$name")\\n"; fi
  fi
  echo "$n $alerted" > "$f"
done

mark() {   # $1 names, $2 alerted value to keep
  for name in $1; do read -r n _ < "$STATE/$name"; echo "$n $2" > "$STATE/$name"; done
}
if [ -n "$broke" ]; then
  intro="rorlabs.ai에서 5분 간격으로 두 번 연속 확인된 문제예요."
  hint="확인할 곳: ssh로 KVM2에 들어가 docker ps, /root/backup/backup.log, /root/watch/watch.log"
  if [ "$VIEW" = outside ]; then
    intro="다른 서버(영어 사이트 서버)에서 rorlabs.ai를 5분 간격으로 두 번 연속 확인했을 때의 문제예요."
    hint="먼저 내 브라우저로 rorlabs.ai를 열어 보세요. 거기서도 안 열리고 첫 화면과 API가 함께 안 되면 서버(KVM2) 전체가 멈췄을 수 있어요. Hostinger에서 서버 상태를 보고, ssh로도 안 들어가지면 거기서 다시 시작해요."
  fi
  text="$intro\\n\\n$broke_text\\n$hint\\n고쳐지면 다시 정상이라는 메일이 가요."
  [ -n "$fixed" ] && text="$text\\n\\n그사이 풀린 것:\\n$fixed_text"
  send_mail "[rorlabs.ai] ${TAG}문제가 생겼어요" "$text" && { mark "$broke" 1; mark "$fixed" 0; }
elif [ -n "$fixed" ]; then
  send_mail "[rorlabs.ai] ${TAG}다시 정상이에요" "알렸던 문제가 풀렸어요.\\n\\n$fixed_text" && mark "$fixed" 0
fi
exit 0
