#!/usr/bin/env python3
# 배포 사본(SRC: site/, api/, api_data/, .env)으로 KVM4용 두 사이트 구성(R=/root/ror_sites)을 만든다.
# 사용: SRC=/root/kvm2_src R=/root/ror_sites python3 setup.py
import os, re, shutil, sys
SRC = os.environ.get('SRC', '/root/kvm2_src')
R = os.environ.get('R', '/root/ror_sites')

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(s)
def sub(p, old, new, regex=False):
    s = rd(p)
    if regex:
        s2, n = re.subn(old, new, s, count=1, flags=re.S)
        assert n == 1, 'NO MATCH %s: %s' % (p, old[:40])
    else:
        assert old in s, 'NO MATCH %s: %s' % (p, old[:40])
        s2 = s.replace(old, new, 1)
    wr(p, s2)

# 1) 폴더 준비
for d in ('site_en', 'site_ko', 'api', 'data_ko', 'data_en'):
    shutil.rmtree(os.path.join(R, d), ignore_errors=True)
os.makedirs(R, exist_ok=True)
shutil.copytree(SRC + '/api', R + '/api')
shutil.copytree(SRC + '/site', R + '/site_en')
shutil.copytree(SRC + '/site', R + '/site_ko')
shutil.copytree(SRC + '/api_data', R + '/data_ko')
os.makedirs(R + '/data_en')
for f in os.listdir(R + '/data_ko'):
    os.chmod(R + '/data_ko/' + f, os.stat(SRC + '/api_data/' + f).st_mode & 0o777)

# 2) 영어 사이트 (staywith.tech)
E = R + '/site_en'
shutil.rmtree(E + '/ko')
for f in ('/downturn.html', '/assets/ror-downturn.js', '/assets/ror-brokers.js', '/assets/brokers-data.js'): os.remove(E + f)   # 하락장 점검은 rorlabs.ai 전용
for f in ('/insurance.html', '/assets/ror-insurance.js', '/assets/ror-insurers.js', '/assets/insurers-data.js'): os.remove(E + f)   # 보험금 점검은 rorlabs.ai 전용
for f in ('/play.html', '/assets/play-data.js', '/assets/ror-play-core.js', '/assets/ror-play-view.js', '/assets/ror-play-history.js', '/assets/ror-play-guide.js', '/assets/ror-play-ui.js', '/assets/ror-play.css'): os.remove(E + f)   # 오늘의 촉은 rorlabs.ai 전용
sub(E + '/index.html', r"try\{\s*var saved=localStorage\.getItem\('ror-lang'\);.*?localStorage\.setItem\('ror-lang','en'\);\s*\}catch\(e\)\{\}",
    "try{localStorage.setItem('ror-lang','en');}catch(e){}", regex=True)
sub(E + '/index.html', '<link rel="canonical" href="https://rorlabs.ai/">\n<link rel="alternate" hreflang="ko" href="https://rorlabs.ai/ko/">',
    '<link rel="canonical" href="https://staywith.tech/">\n<link rel="alternate" hreflang="en" href="https://staywith.tech/">\n<link rel="alternate" hreflang="x-default" href="https://staywith.tech/">\n<link rel="alternate" hreflang="ko" href="https://rorlabs.ai/">')
sub(E + '/index.html', '<a class="lang" href="/ko/" onclick="try{localStorage.setItem(\'ror-lang\',\'ko\')}catch(e){}">한국어</a>',
    '<a class="lang" href="https://rorlabs.ai/" hreflang="ko">한국어</a>')
sub(E + '/manifest.json', '"name": "ROR Labs · 내 위험이 1년에 얼마인지",\n  "lang": "ko",', '"name": "ROR Labs · Personal Risk & Return",\n  "lang": "en",')   # rorlabs.ai's app name is Korean
sub(E + '/sw.js', r"const CACHE = '[^']*';\nconst SHELL = \[[^\]]*\];", "const CACHE = 'staywith-v1';\nconst SHELL = ['/', '/manifest.json'];", regex=True)
wr(E + '/sitemap.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>https://staywith.tech/</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://staywith.tech/"/>
    <xhtml:link rel="alternate" hreflang="ko" href="https://rorlabs.ai/"/>
  </url>
</urlset>
''')
wr(E + '/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: https://staywith.tech/sitemap.xml\n')

# 3) 한국어 사이트 (rorlabs.ai) — 루트(/)와 /ko/ 모두 한국어
K = R + '/site_ko'
ko = rd(SRC + '/site/ko/index.html')
a = ko.index('<script>\n(function(){'); b = ko.index('</script>', a) + len('</script>')
ko = ko[:a] + "<script>try{localStorage.setItem('ror-lang','ko')}catch(e){}</script>" + ko[b:]
old = '<link rel="canonical" href="https://rorlabs.ai/ko/">\n<link rel="alternate" hreflang="en" href="https://rorlabs.ai/">'
assert old in ko
ko = ko.replace(old, '<link rel="canonical" href="https://rorlabs.ai/">\n<link rel="alternate" hreflang="ko" href="https://rorlabs.ai/">\n<link rel="alternate" hreflang="en" href="https://staywith.tech/">')
old = '<a class="lang" href="/" onclick="try{localStorage.setItem(\'ror-lang\',\'en\')}catch(e){}">EN</a>'
assert old in ko
ko = ko.replace(old, '<a class="lang" href="https://staywith.tech/" hreflang="en">EN</a>')
wr(K + '/index.html', ko)
wr(K + '/ko/index.html', ko)
sub(K + '/sw.js', r"const CACHE = '[^']*';", "const CACHE = 'rorlabs-ko-v1';", regex=True)
wr(K + '/sitemap.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>https://rorlabs.ai/</loc>
    <xhtml:link rel="alternate" hreflang="ko" href="https://rorlabs.ai/"/>
    <xhtml:link rel="alternate" hreflang="en" href="https://staywith.tech/"/>
  </url>
</urlset>
''')
wr(K + '/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: https://rorlabs.ai/sitemap.xml\n')

# 4) API 코드: staywith.tech 도 허용 (한국어 사이트와 같은 코드를 공유). 저장소에 이미 반영돼 있으면 건너뜀
A = R + '/api'
if 'staywith' not in rd(A + '/model.js'):
    sub(A + '/model.js', r"const SITES = [/^https:\/\/(www\.)?rorlabs\.ai(\/|$)/,",
        r"const SITES = [/^https:\/\/(www\.)?staywith\.tech(\/|$)/, /^https:\/\/(www\.)?rorlabs\.ai(\/|$)/,")

# 5) 도커 구성 — 이 폴더의 최종본을 그대로 복사 (전환 전 테스트용 HTTP 블록 없이 두 도메인 모두 HTTPS)
HERE = os.path.dirname(os.path.abspath(__file__))
for f in ('docker-compose.yml', 'Caddyfile', 'nginx.conf'):
    shutil.copy(os.path.join(HERE, f), os.path.join(R, f))
wr(R + '/.gitignore', '.env\ndata_en/\ndata_ko/\n')
shutil.copy(SRC + '/.env', R + '/.env')
os.chmod(R + '/.env', 0o600)
print('SETUP_OK')
