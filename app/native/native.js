/* ROR Labs — native bridge for the Android / iOS app shell (Capacitor 8).
   Loaded before every page script inside the app. In a normal browser it does nothing.
   Inside the app it:
     · points the web code at https://rorlabs.ai/api (window.ROR_API_BASE), and sends a page's plain '/api/…' fetch there too
     · mirrors every localStorage key that starts with "ror-" into native storage and restores it if the WebView store is ever wiped
     · replaces browser-only APIs the pages rely on: geolocation + permission query, Notification (local), navigator.share,
       window.open (in-app browser tab), <a download> (share sheet), Web Push (native push via window.RORNative.push)
     · Android back button → closes modals through the page's own history handling, exits at the root
     · status-bar style follows the page theme, splash hides once the page is ready */
(function () {
  'use strict';
  var C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return;
  var P = C.Plugins || {};
  var platform = C.getPlatform();
  var root = document.documentElement;
  root.classList.add('ror-native', 'ror-' + platform);
  window.ROR_API_BASE = 'https://rorlabs.ai';
  var API = window.ROR_API_BASE + '/api';
  /* a page script that asks for '/api/…' without the base would look inside the app, where there is no server */
  var _fetch = window.fetch;
  window.fetch = function (input, init) {
    return _fetch.call(window, typeof input === 'string' && input.indexOf('/api/') === 0 ? window.ROR_API_BASE + input : input, init);
  };
  var KO = /\/ko\//.test(location.pathname);
  function noop() {}
  function log() { try { console.log.apply(console, ['[ror-native]'].concat([].slice.call(arguments))); } catch (e) {} }

  /* ---------------------------------------------------------------- storage mirror (Preferences) */
  var MIRROR = /^ror-/;
  var _set = Storage.prototype.setItem, _rm = Storage.prototype.removeItem, _clear = Storage.prototype.clear;
  if (P.Preferences) {
    Storage.prototype.setItem = function (k, v) { _set.call(this, k, v); if (this === window.localStorage && MIRROR.test(k)) P.Preferences.set({ key: k, value: String(v) }).catch(noop); };
    Storage.prototype.removeItem = function (k) { _rm.call(this, k); if (this === window.localStorage && MIRROR.test(k)) P.Preferences.remove({ key: k }).catch(noop); };
    Storage.prototype.clear = function () { _clear.call(this); if (this === window.localStorage) P.Preferences.clear().catch(noop); };
    (function restore() {
      var hasAny = false;
      try { for (var i = 0; i < localStorage.length; i++) if (MIRROR.test(localStorage.key(i))) { hasAny = true; break; } } catch (e) { return; }
      var flag; try { flag = sessionStorage.getItem('ror-native-restored'); } catch (e) {}
      if (hasAny || flag) return;
      P.Preferences.keys().then(function (r) {
        var keys = (r.keys || []).filter(function (k) { return MIRROR.test(k); });
        if (!keys.length) return;
        return Promise.all(keys.map(function (k) { return P.Preferences.get({ key: k }).then(function (v) { if (v.value != null) _set.call(localStorage, k, v.value); }); })).then(function () {
          try { sessionStorage.setItem('ror-native-restored', '1'); } catch (e) {}
          log('restored ' + keys.length + ' keys from native storage');
          location.reload();
        });
      }).catch(noop);
    })();
  }

  /* ---------------------------------------------------------------- geolocation + permissions.query */
  function mapErr(e) { var m = String((e && e.message) || e || ''); return { code: /denied|permission/i.test(m) ? 1 : /timeout/i.test(m) ? 3 : 2, message: m, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }; }
  if (P.Geolocation) {
    var watches = {};
    var geo = {
      getCurrentPosition: function (ok, err, o) {
        o = o || {};
        P.Geolocation.getCurrentPosition({ enableHighAccuracy: !!o.enableHighAccuracy, timeout: o.timeout || 12000, maximumAge: o.maximumAge || 0 })
          .then(function (p) { ok(p); }, function (e) { if (err) err(mapErr(e)); });
      },
      watchPosition: function (ok, err, o) {
        o = o || {}; var id = Math.floor(Math.random() * 1e9);
        P.Geolocation.watchPosition({ enableHighAccuracy: !!o.enableHighAccuracy, timeout: o.timeout || 12000, maximumAge: o.maximumAge || 0 }, function (p, e) { if (e) { if (err) err(mapErr(e)); } else if (p) ok(p); })
          .then(function (nid) { watches[id] = nid; });
        return id;
      },
      clearWatch: function (id) { var nid = watches[id]; delete watches[id]; if (nid) P.Geolocation.clearWatch({ id: nid }).catch(noop); }
    };
    try { Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true }); } catch (e) { log('geolocation override failed', e); }
    var _pq = navigator.permissions && navigator.permissions.query ? navigator.permissions.query.bind(navigator.permissions) : null;
    var perms = {
      query: function (d) {
        if (d && d.name === 'geolocation') return P.Geolocation.checkPermissions().then(function (s) { var st = s.location || s.coarseLocation; return { state: st === 'granted' ? 'granted' : st === 'denied' ? 'denied' : 'prompt', onchange: null }; });
        return _pq ? _pq(d) : Promise.reject(new TypeError('unsupported'));
      }
    };
    try { Object.defineProperty(navigator, 'permissions', { value: perms, configurable: true }); } catch (e) {}
  }

  /* ---------------------------------------------------------------- Notification → local notifications */
  var notifPerm = 'default';
  function mapDisplay(d) { return d === 'granted' ? 'granted' : d === 'denied' ? 'denied' : 'default'; }
  function Notif(title, opts) {
    opts = opts || {};
    var id = (Date.now() % 2000000000) + Math.floor(Math.random() * 1000);
    P.LocalNotifications.schedule({ notifications: [{ id: id, title: title || 'ROR Labs', body: opts.body || '', extra: { url: (opts.data && opts.data.url) || null }, smallIcon: 'ic_stat_ror', channelId: 'ror' }] }).catch(function (e) { log('local notification failed', e); });
    this.close = function () { P.LocalNotifications.cancel({ notifications: [{ id: id }] }).catch(noop); };
    this.onclick = null;
  }
  if (P.LocalNotifications) {
    Notif.requestPermission = function (cb) { return P.LocalNotifications.requestPermissions().then(function (r) { notifPerm = mapDisplay(r.display); if (cb) cb(notifPerm); return notifPerm; }); };
    Object.defineProperty(Notif, 'permission', { get: function () { return notifPerm; } });
    Notif.maxActions = 0;
    window.Notification = Notif;
    P.LocalNotifications.checkPermissions().then(function (r) { notifPerm = mapDisplay(r.display); }).catch(noop);
    if (platform === 'android') P.LocalNotifications.createChannel({ id: 'ror', name: KO ? '위험 알림' : 'Risk alerts', description: KO ? '내 장소의 위험 변화' : 'Risk changes for my places', importance: 4, visibility: 1, vibration: true }).catch(noop);
    P.LocalNotifications.addListener('localNotificationActionPerformed', function (ev) { var u = ev && ev.notification && ev.notification.extra && ev.notification.extra.url; if (u) go(u); });
  }

  /* ---------------------------------------------------------------- in-app navigation helper */
  function go(u) {
    u = String(u || '/');
    if (/^https?:\/\//.test(u)) { if (P.Browser) P.Browser.open({ url: u }).catch(noop); return; }
    var path = u.split('#')[0].split('?')[0], hash = u.indexOf('#') >= 0 ? u.slice(u.indexOf('#')) : '';
    if (path === '/' || path === '') path = KO ? '/ko/index.html' : '/index.html';
    else if (path === '/ko/' || path === '/ko') path = '/ko/index.html';
    if (path === location.pathname) { if (hash) location.hash = hash; return; }
    location.href = path + hash;
  }

  /* ---------------------------------------------------------------- share / open / download */
  if (P.Share) {
    var share = function (d) { d = d || {}; return P.Share.share({ title: d.title, text: d.text, url: d.url, dialogTitle: d.title }).then(noop); };
    try { Object.defineProperty(navigator, 'share', { value: share, configurable: true }); Object.defineProperty(navigator, 'canShare', { value: function () { return true; }, configurable: true }); } catch (e) {}
  }
  if (P.Browser) {
    window.open = function (u) { if (u) P.Browser.open({ url: String(u) }).catch(noop); return null; };
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
      var href = a.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) { e.preventDefault(); P.Browser.open({ url: a.href }).catch(noop); }
    }, true);
  }
  function utf8b64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function saveDataUrl(name, dataUrl) {
    var m = dataUrl.match(/^data:([^;,]*)((?:;[^;,]*)*),([\s\S]*)$/);
    if (!m) return;
    var b64 = /;base64/.test(m[2]) ? m[3] : utf8b64(decodeURIComponent(m[3]));
    P.Filesystem.writeFile({ path: 'share/' + name, data: b64, directory: 'CACHE', recursive: true })
      .then(function (r) { return P.Share.share({ title: name, files: [r.uri] }); })
      .catch(function (e) { log('save failed', e); });
  }
  if (P.Filesystem && P.Share) {
    var _click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.hasAttribute('download') && /^data:/.test(this.getAttribute('href') || '')) { saveDataUrl(this.getAttribute('download') || 'file', this.getAttribute('href')); return; }
      return _click.apply(this, arguments);
    };
  }

  /* ---------------------------------------------------------------- push (native tokens; the server picks FCM / APNs by platform) */
  var pushToken = null, tokenWaiters = [];
  function apiPost(path, body, method) {
    return fetch(API + path, { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  function getToken() {
    if (pushToken) return Promise.resolve(pushToken);
    return new Promise(function (ok, err) {
      tokenWaiters.push({ ok: ok, err: err });
      P.PushNotifications.register().catch(err);
      setTimeout(function () { var i = tokenWaiters.findIndex(function (w) { return w.ok === ok; }); if (i >= 0) { tokenWaiters.splice(i, 1); err('timeout'); } }, 20000);
    });
  }
  var push = null;
  if (P.PushNotifications) {
    P.PushNotifications.addListener('registration', function (t) { pushToken = t.value; tokenWaiters.splice(0).forEach(function (w) { w.ok(pushToken); }); });
    P.PushNotifications.addListener('registrationError', function (e) { tokenWaiters.splice(0).forEach(function (w) { w.err(e); }); log('push registration error', e); });
    P.PushNotifications.addListener('pushNotificationReceived', function (n) {
      /* foreground on Android shows nothing by itself — mirror it as a local notification */
      if (platform === 'android' && P.LocalNotifications) new window.Notification(n.title || 'ROR Labs', { body: n.body || '', data: { url: n.data && n.data.u } });
    });
    P.PushNotifications.addListener('pushNotificationActionPerformed', function (a) { var d = a && a.notification && a.notification.data; if (d && d.u) go(d.u); });
    push = {
      /* ask permission, obtain a token. resolves when ready; rejects 'denied' */
      enable: function () {
        return P.PushNotifications.requestPermissions().then(function (r) { if (r.receive !== 'granted') throw 'denied'; return getToken(); });
      },
      /* register (or refresh) the token with the server. payload = {token, places, topics, lang}. resolves with the endpoint id string */
      sync: function (payload) {
        return getToken().then(function (tok) {
          var ep = 'native:' + platform + ':' + tok;
          return apiPost('/push/subscribe', { native: { platform: platform, token: tok }, token: payload.token || null, places: payload.places || [], topics: payload.topics, lang: payload.lang }).then(function () { return ep; });
        });
      },
      disable: function () { return P.PushNotifications.unregister ? P.PushNotifications.unregister().catch(noop) : Promise.resolve(); },
      platform: platform
    };
  }

  /* ---------------------------------------------------------------- back button, status bar, splash */
  if (P.App) {
    P.App.addListener('backButton', function (ev) { if (ev && ev.canGoBack) history.back(); else P.App.exitApp(); });
  }
  function isDark() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  function applyBars() {
    var dark = isDark();
    if (P.SystemBars) P.SystemBars.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(noop);
  }
  new MutationObserver(applyBars).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyBars);
  /* iOS drops a hide() that comes before the logo has finished appearing, and says nothing: on a slow start the logo would
     stay for good, with touches off (seen on GitHub's virtual iPhone, 2026-12-25). So there it is asked again, at growing
     gaps; once the logo is gone a further hide does nothing. Android takes it at any time. */
  var SPLASH_HIDE_MS = platform === 'ios' ? [150, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000] : [150];
  function hideSplash() { P.SplashScreen.hide().catch(noop); }
  function ready() {
    applyBars();
    if (P.SplashScreen) SPLASH_HIDE_MS.forEach(function (ms) { setTimeout(hideSplash, ms); });
  }
  if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready);

  /* ---------------------------------------------------------------- geofences (RorGeofencePlugin, native) — built, currently unused (see README) */
  var G = P.RorGeofence || (typeof C.registerPlugin === 'function' ? C.registerPlugin('RorGeofence') : null);
  var geofence = G ? {
    /* list = [{id, lat, lon, title, body}]; asks for "always" location + notifications; resolves {permission, count} */
    enable: function (list, radius) { return G.enable({ candidates: list, radius: radius || 60 }); },
    disable: function () { return G.disable(); },
    status: function () { return G.status(); }
  } : null;

  /* ---------------------------------------------------------------- the rorlabs/sns folder (RorFolderPlugin, Android, Storage Access Framework)
     Used by ror-mind-ui.js. Paths are relative to the rorlabs folder: 'sns/<source>/<file>'. Every call resolves
     {ok:true, …} or {ok:false, error}; a failed bridge call becomes {ok:false, error:'bridge'}. iOS, or an older APK
     without the plugin → null, and the page offers a plain file upload instead. */
  var hasFolder = platform === 'android' && (typeof C.isPluginAvailable === 'function' ? C.isPluginAvailable('RorFolder') : !!P.RorFolder);
  var FP = hasFolder ? (P.RorFolder || (typeof C.registerPlugin === 'function' ? C.registerPlugin('RorFolder') : null)) : null;
  var FOLDER_CHUNK = 8 << 20;
  function fcall(name, arg) {
    return Promise.resolve().then(function () { return FP[name](arg); })
      .then(function (r) { return r && typeof r === 'object' ? r : { ok: false, error: 'bridge' }; }, function () { return { ok: false, error: 'bridge' }; });
  }
  var folder = FP ? {
    status: function () { return fcall('status'); },                                   /* {ok, uri} when a folder is held */
    request: function () { return fcall('request'); },                                 /* system folder picker, starts at Documents/rorlabs */
    list: function (sub) { return fcall('list', { source: sub }); },                   /* {ok, files:[{name,size,mtime,path}]} of sns/<sub> */
    /* one piece: {ok, base64, size, eof}; len at most 8 MB; a file over 64 MB → {ok:false, error:'big'} */
    read: function (path, offset, len) { return fcall('read', { path: path, offset: offset || 0, len: len || FOLDER_CHUNK }); },
    write: function (path, base64) { return fcall('write', { path: path, base64: base64 }); },   /* {ok} */
    ready: function () { shareReady = true; return takeShared(); }   /* the page listens for 'ror-shared' now */
  } : null;

  /* ---------------------------------------------------------------- files shared to the app (Android share sheet → MainActivity)
     The app saves each shared export into rorlabs/sns/<source>/ and keeps a note until a page takes it:
     {source, path:'sns/<source>/<name>'} per saved file, or {error:'none'} when no folder is linked (nothing saved).
     The plugin pings 'shared' when a note is added. Once the page (ror-mind-ui.js) has called folder.ready(), every note
     becomes one window 'ror-shared' event with the note as detail. Before that (cold start, a page without the card)
     notes wait in the app, so none is lost. Files that are not exports, too big, or not saved are told by the app itself. */
  var shareReady = false;
  function takeShared() {
    return fcall('takeShared').then(function (r) {
      (r.ok && Array.isArray(r.items) ? r.items : []).forEach(function (d) {
        try { window.dispatchEvent(new CustomEvent('ror-shared', { detail: d })); } catch (e) { log('shared event failed'); }
      });
    });
  }
  if (FP && typeof FP.addListener === 'function') {
    try { Promise.resolve(FP.addListener('shared', function () { if (shareReady) takeShared(); })).catch(noop); } catch (e) { log('no share listener'); }
  }

  /* ---------------------------------------------------------------- SNS screen time and the blog feed (RorUsagePlugin, Android)
     Used by ror-mind-ui.js. The app collects the nine SNS apps' daily minutes and night minutes into
     rorlabs/sns/screentime/YYYY-MM.json, and fetches the person's own blog feed every 30 days into rorlabs/sns/blog/ (the
     page itself never fetches it). Every call resolves {ok:true, …} or {ok:false, error}; iOS or an older APK → null. */
  var hasUsage = platform === 'android' && (typeof C.isPluginAvailable === 'function' ? C.isPluginAvailable('RorUsage') : !!P.RorUsage);
  var UP = hasUsage ? (P.RorUsage || (typeof C.registerPlugin === 'function' ? C.registerPlugin('RorUsage') : null)) : null;
  function ucall(name, arg) {
    return Promise.resolve().then(function () { return UP[name](arg); })
      .then(function (r) { return r && typeof r === 'object' ? r : { ok: false, error: 'bridge' }; }, function () { return { ok: false, error: 'bridge' }; });
  }
  var usage = UP ? {
    status: function () { return ucall('status'); },          /* {ok, supported, granted, on, linked, last?, blog} */
    request: function () { return ucall('request'); },        /* opens Settings → Usage access when not granted; then status. Turns nothing on */
    start: function () { return ucall('start'); },            /* on (after 동의): collected daily once access is granted; status */
    stop: function () { return ucall('stop'); },              /* off: nothing more is collected */
    collectNow: function () { return ucall('collectNow'); },  /* {ok, days} */
    setBlog: function (url) { return ucall('setBlog', { url: String(url || '') }); }   /* after 동의: Naver or Tistory RSS only; '' forgets it */
  } : null;

  /* ---------------------------------------------------------------- reminders to export the SNS files again (ror-mind-ui.js → RORNative.remind)
     One local notification per source on, at 09:00 local, and one for the YouTube one-year schedule. Ids: 7000 + the source's place in
     RORMindRemind.LIST (kakao 7000 … screentime 7007), the YouTube renewal 7099. The ids this app picks elsewhere are
     Date.now() % 2e9, so 7000..7099 stays ours. The day count is RORMindRemind.due's: a source is due once last + (every + 1) days
     have passed, so the notice comes at the first 09:00 local at or after that moment. Never read, or already past: the next 09:00.
     remind never asks for the permission (that is remindAsk, called from the 동의 tap); without it nothing is scheduled.
     Text carries the source only: no counts, no names. The channel is 'ror-mind' (기록 알림). */
  var LN = P.LocalNotifications;
  var MIND_ID0 = 7000, MIND_RENEW_ID = 7099, MIND_LAST_ID = 7099, MIND_MAX = 20, DAY_MS = 86400000, MIND_URL = '/ko/#mind-folder';
  var MIND = [
    { id: 'kakao', body: '카카오톡 대화를 다시 내보낼 때예요' },
    { id: 'whatsapp', body: '왓츠앱 대화를 다시 내보낼 때예요' },
    { id: 'instagram', body: '인스타그램·쓰레드 기록을 다시 내보낼 때예요' },
    { id: 'facebook', body: '페이스북 기록을 다시 내보낼 때예요' },
    { id: 'youtube', body: '유튜브 기록을 다시 내보낼 때예요' },
    { id: 'tiktok', body: '틱톡 기록을 다시 내보낼 때예요' },
    { id: 'blog', body: '블로그 글을 다시 저장할 때예요' },
    { id: 'screentime', body: '휴대폰 이용시간을 다시 캡처할 때예요' }
  ];
  var MIND_RENEW_BODY = '유튜브 기록 예약을 다시 할 때예요';
  var mindChain = Promise.resolve(), mindChannel = false;
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function nineOf(y, m, d) { return new Date(y, m, d, 9, 0, 0, 0).getTime(); }
  function nineAtOrAfter(t) { var d = new Date(t), n = nineOf(d.getFullYear(), d.getMonth(), d.getDate()); return n >= t ? n : nineOf(d.getFullYear(), d.getMonth(), d.getDate() + 1); }
  function mindFireAt(t, now) { var at = t == null ? now : nineAtOrAfter(t); return at > now ? at : nineAtOrAfter(now + 1); }
  function mindPlan(list, now) {
    var out = [], seen = {};
    list.forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      var i = -1, k; for (k = 0; k < MIND.length; k++) if (MIND[k].id === e.src) i = k;
      if (i < 0) return;
      var id, body, t;
      if (e.renew === true) {
        if (e.src !== 'youtube' || !isNum(e.at)) return;
        id = MIND_RENEW_ID; body = MIND_RENEW_BODY; t = e.at;
      } else {
        if (e.renew !== undefined && e.renew !== false) return;
        if (!isNum(e.every) || e.every < 1 || e.every > 400 || Math.floor(e.every) !== e.every) return;
        if (e.last !== null && !isNum(e.last)) return;
        id = MIND_ID0 + i; body = MIND[i].body; t = e.last === null ? null : e.last + (e.every + 1) * DAY_MS;
      }
      if (seen[id]) return;
      seen[id] = true;
      out.push({ id: id, title: 'ROR Labs', body: body, schedule: { at: new Date(mindFireAt(t, now)), allowWhileIdle: true }, extra: { url: MIND_URL }, smallIcon: 'ic_stat_ror', channelId: 'ror-mind' });
    });
    return out;
  }
  function mindGranted() { return LN.checkPermissions().then(function (r) { return !!r && r.display === 'granted'; }, function () { return false; }); }
  function mindRun(list) {
    var plan = mindPlan(list, Date.now()), keep = {};
    plan.forEach(function (n) { keep[n.id] = true; });
    return LN.getPending().then(function (r) { return (r && r.notifications) || []; }, function () { return []; }).then(function (pend) {
      var stale = pend.filter(function (n) { return n && n.id >= MIND_ID0 && n.id <= MIND_LAST_ID && !keep[n.id]; }).map(function (n) { return { id: n.id }; });
      return stale.length ? LN.cancel({ notifications: stale }) : null;
    }).then(function () {
      if (!plan.length) return { ok: true, n: 0 };
      return mindGranted().then(function (ok) {
        if (!ok) return { ok: false, why: 'perm' };
        var ch = platform === 'android' && !mindChannel ? LN.createChannel({ id: 'ror-mind', name: '기록 알림', description: '내보내기 알림', importance: 3, visibility: 1 }).then(function () { mindChannel = true; }) : null;
        return Promise.resolve(ch).then(function () { return LN.schedule({ notifications: plan }); }).then(function () { return { ok: true, n: plan.length }; });
      });
    }).then(null, function (e) { log('remind failed', e); return { ok: false, why: 'bridge' }; });
  }
  var remind = LN ? function (list) {
    if (!Array.isArray(list) || list.length > MIND_MAX) return Promise.resolve({ ok: false, why: 'bad' });
    var run = mindChain.then(function () { return mindRun(list); });
    mindChain = run.then(noop, noop);
    return run;
  } : null;
  /* the one place that may ask: called from the 동의 tap, only when a source is on */
  var remindAsk = LN ? function () {
    return LN.checkPermissions().then(function (r) {
      var d = r && r.display;
      if (d === 'granted') return { ok: true };
      if (d !== 'prompt' && d !== 'prompt-with-rationale') return { ok: false, why: 'perm' };
      return LN.requestPermissions().then(function (q) { return { ok: !!q && q.display === 'granted' }; });
    }).then(null, function () { return { ok: false, why: 'bridge' }; });
  } : null;

  window.RORNative = { platform: platform, push: push, geofence: geofence, folder: folder, usage: usage, remind: remind, remindAsk: remindAsk, go: go, version: null };
  fetch('/native/version.json').then(function (r) { return r.json(); }).then(function (v) { window.RORNative.version = v; }).catch(noop);
  log('bridge ready on ' + platform);
})();
