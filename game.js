// Takeoff — UI. The sim lives in sim.js (window.SIM).
(function () {
'use strict';
var S = window.SIM, $ = function (id) { return document.getElementById(id); };
var KEY = 'takeoff.save.v5', OPT_KEY = 'takeoff.opts';
var qs = new URLSearchParams(location.search);
var DEV = qs.has('dev');
var SEC_PER_MONTH = [6, 9, 11, 13, 14, 14];   // real seconds per game month at 1x, by era
var CLICK_DELAY = 650;                          // ms before a new decision's options take clicks
var s, speed = 1, paused = false, modal = null, lastSave = 0, acc = 0;
var ui, opts = { autopause: false };
try { opts = Object.assign(opts, JSON.parse(localStorage.getItem(OPT_KEY) || '{}')); } catch (e) {}
function saveOpts() { try { localStorage.setItem(OPT_KEY, JSON.stringify(opts)); } catch (e) {} }
function freshUI() { return { coach: 0, notes: [], seen: {}, ms: {}, inboxSeen: {}, lead: null, tab: 'lab', folded: {}, didHire: false, didComp: false }; }
var TAG = { ml: 'Programs that learn from examples.', nn: 'Bigger networks, more data, more compute.', llm: 'Predict the next word, get much more.', agents: 'Models that act, not just answer.', agi: 'Most cognitive work, including AI research.', asi: '' };

// ------------------------------------------------------------ sound (soft, off by default)
var snd = (function () {
  var ctx = null, master = null, on = false;
  try { on = localStorage.getItem('takeoff.sound') === '1'; } catch (e) {}
  function init() { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 0.28 : 0; var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; master.connect(lp); lp.connect(ctx.destination); }
  function tone(f, t0, dur, pk, type) { if (!ctx || !on) return; var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.value = f; var t = ctx.currentTime + (t0 || 0); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05); }
  return {
    get on() { return on; },
    set: function (v) { on = v; try { localStorage.setItem('takeoff.sound', v ? '1' : '0'); } catch (e) {} init(); if (master) master.gain.setTargetAtTime(v ? 0.28 : 0, ctx.currentTime, 0.05); },
    init: init,
    click: function () { tone(660, 0, 0.09, 0.08); },
    buy: function () { tone(523, 0, 0.18, 0.09); tone(784, 0.06, 0.22, 0.07); },
    ms: function () { tone(698, 0, 0.3, 0.05, 'triangle'); tone(1047, 0.08, 0.4, 0.04, 'triangle'); },
    era: function (late) { (late ? [196, 233, 247, 196] : [392, 494, 587, 784]).forEach(function (f, i) { tone(f, i * 0.1, late ? 1.1 : 0.9, late ? 0.05 : 0.06, 'triangle'); }); },
    event: function () { tone(440, 0, 0.5, 0.07, 'triangle'); tone(554, 0.12, 0.6, 0.05, 'triangle'); },
    warn: function () { tone(147, 0, 0.9, 0.07); tone(123, 0.12, 1.1, 0.05); },
    pulse: function () { tone(62, 0, 1.4, 0.025, 'sine'); },
    bad: function () { tone(196, 0, 0.6, 0.08); tone(185, 0.05, 0.7, 0.05); },
    end: function (good) { (good ? [392, 523, 659, 784] : [196, 165, 147, 110]).forEach(function (f, i) { tone(f, i * 0.2, 1.5, 0.05, 'triangle'); }); }
  };
})();

// ------------------------------------------------------------ save / load
function hasProgress() { return !!(s && (s.ended || s.t > 0.2 || (s.owned && Object.keys(s.owned).length) || (ui && (ui.didHire || ui.didComp || (ui.coach > 0 && ui.coach < 5))))); }
function save() { if (DEV && qs.has('nocoach')) return; if (!hasProgress()) return; try { localStorage.setItem(KEY, JSON.stringify({ s: s, ui: ui, paused: !!paused, speed: speed })); } catch (e) {} lastSave = performance.now(); }
function load() {
  try {
    var d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.s && d.s.v === 5) {
      s = d.s; ui = Object.assign(freshUI(), d.ui || {}); ui.inboxSeen = {};
      if (ui.folded && ui.folded.news && !ui.foldedNewsUser) ui.folded.news = false;
      paused = !!d.paused;
      if (d.speed === 5) d.speed = 3; // v18.1: 5× became 3×; older saves load at 3×
      speed = (d.speed === 3 || (DEV && (d.speed === 50 || d.speed === 200))) ? d.speed : (d.speed === 1 ? 1 : speed);
      applyEndMode();
      return true;
    }
  } catch (e) {}
  return false;
}
function seedArg() {
  if (!qs.get('seed')) return null;
  if (DEV || qs.has('end') || qs.get('from') === 'share' || qs.has('playseed')) return +qs.get('seed');
  return null;
}
function shouldDeferEnd() { return qs.has('offer') || !(DEV && qs.has('nocoach')); }
function applyEndMode() { if (!s) return; s.flags = s.flags || {}; s._deferEnd = shouldDeferEnd(); }
function markFound(id) {
  if (!id) return;
  opts.foundEnds = opts.foundEnds || {};
  if (opts.foundEnds[id]) return;
  opts.foundEnds[id] = 1;
  saveOpts();
}
function newRun(mods, seed) {
  var keepCoach = ui && ui.coach >= 5;
  s = S.newGame(seed != null ? seed : seedArg(), mods || startMods()); ui = freshUI(); applyEndMode();
  if (keepCoach || qs.has('nocoach')) { ui.coach = 5; addNote('ml'); }
  closeModal(); hideLanding(); wasEnded = false; lastProj = ''; lastInbox = ''; lastNews = -1; tw = {}; paused = false; speed = 1;
  toastQ = []; if (toastFlush) { clearTimeout(toastFlush); toastFlush = null; } if ($('toasts')) $('toasts').innerHTML = ''; briefQ = []; renderBrief();
  try { window.scrollTo(0, 0); } catch (e) {}
  showTab('lab'); applyFolds();
  save(); renderAll(true);
  if (ui.coach === 0 && !opts.tourDone && tourAllowed()) startTour();
}

// ------------------------------------------------------------ formatting
function setText(el, v) { if (el && el.textContent !== v) el.textContent = v; }   // skip identical writes in per-frame renders
var fm = S.fmtMoney;
function fmtN(n) { if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'; if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M'; if (n >= 1e4) return (n / 1e3).toFixed(0) + 'K'; if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'; return n >= 100 ? n.toFixed(0) : n.toFixed(n >= 10 ? 0 : 1).replace(/\.0$/, ''); }
function pct(x) { return Math.round(x * 100) + '%'; }
function perYear(p) { var y = 1 - Math.pow(1 - Math.min(0.999, p), 12); return y < 0.005 ? '<1%' : Math.round(y * 100) + '%'; }
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function isState() { return S.isState ? S.isState(s) : !!(s.mods && s.mods.state); }
function docId() { return S.docOf ? S.docOf(s) : 'startup'; }
function labTitle() { return { startup: 'Your lab', nonprofit: 'Your nonprofit', bigtech: 'Your division', state: 'Your program' }[docId()] || 'Your lab'; }
function startMods() {
  var m = {};
  if (qs.get('doctrine')) m.doctrine = qs.get('doctrine');
  if (m.doctrine === 'state' || qs.has('state')) { m.doctrine = m.doctrine || 'state'; m.state = true; }
  if (qs.has('slow')) m.slow = true;
  return m;
}

// ------------------------------------------------------------ smooth counters
var tw = {};
function tween(key, target, dt, log) {
  var c = tw[key];
  if (c == null || !isFinite(c)) { tw[key] = target; return target; }
  var k = Math.min(1, dt * 7);
  if (log && c > 0 && target > 0) c = Math.exp(Math.log(c) + (Math.log(target) - Math.log(c)) * k);
  else c = c + (target - c) * k;
  if (Math.abs(c - target) < Math.abs(target) * 1e-4 + 1e-6) c = target;
  tw[key] = c; return c;
}
function counters(dt) {
  var m = tween('money', s.money, dt, s.money > 0); $('money').textContent = fm(m); $('money').classList.toggle('badline', s.money < 0);
  if ($('progcash')) $('progcash').textContent = fm(m);
  setText($('R'), fmtN(tween('R', s.R, dt, true))); setText($('K'), fmtN(tween('K', s.K, dt, true)));
  var L = tween('L', s.L, dt), Sv = tween('S', s.S, dt);
  if ($('tv-L')) { $('tv-L').textContent = L.toFixed(2); $('tv-S').textContent = Sv.toFixed(2); var g = L - Sv; $('tv-gap').textContent = (g >= 0 ? '+' : '') + g.toFixed(2); }
  if ($('st-money')) renderStatus();
}

// ------------------------------------------------------------ toasts, era banner
var toastQ = [], toastFlush = null;
function toast(txt, sub, tone) {
  toastQ.push({ txt: txt, sub: sub || '', tone: tone || '' });
  var batch = speed >= 3 || toastQ.length > 1;
  if (batch) {
    if (toastFlush) return;
    toastFlush = setTimeout(flushToasts, speed >= 3 ? 320 : 80);
  } else flushToasts();
}
function flushToasts() {
  if (toastFlush) { clearTimeout(toastFlush); toastFlush = null; }
  if (!toastQ.length) return;
  var box = $('toasts'); if (!box) { toastQ = []; return; }
  var items = toastQ; toastQ = [];
  var d = document.createElement('div');
  if (items.length === 1) {
    d.className = 'toast ' + items[0].tone;
    d.innerHTML = esc(items[0].txt) + (items[0].sub ? '<small>' + esc(items[0].sub) + '</small>' : '');
  } else {
    d.className = 'toast stacked';
    d.innerHTML = '<b>' + items.length + ' updates</b><ul>' + items.map(function (it) {
      return '<li>' + esc(it.txt) + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  box.appendChild(d);
  while (box.children.length > 1) box.removeChild(box.firstChild);
  setTimeout(function () { d.classList.add('out'); setTimeout(function () { if (d.parentNode) d.remove(); }, 600); }, items.length > 1 ? 4200 : 3600);
}
function placeBan(el) {
  if (!el) return;
  var hdr = $('hdr'), toasts = $('toasts');
  var top = Math.max(8, (hdr ? hdr.getBoundingClientRect().bottom : 120) + 8);
  if (toasts && toasts.offsetHeight) top = Math.max(top, toasts.getBoundingClientRect().bottom + 6);
  top = Math.min(top, Math.max(8, window.innerHeight - (el.offsetHeight || 90) - 8));
  el.style.top = Math.round(top) + 'px';
  el.style.bottom = 'auto';
}
function eraBeat(id) {
  if (ui && s.flags.controlLost && (!ui.lostMoment || ui.lostMoment === 'open' || ui.autoplay)) { var pc0 = $('p-chart'); if (pc0) { pc0.classList.remove('flash'); void pc0.offsetWidth; pc0.classList.add('flash'); } return; }
  var e = S.ERAS.filter(function (x) { return x.id === id; })[0]; if (!e) return;
  $('eby').textContent = S.dateStr(s.t).toUpperCase(); $('ebn').textContent = e.name; $('ebs').textContent = TAG[id] || '';
  placeBan($('eraban'));
  $('eraban').classList.add('show'); setTimeout(function () { $('eraban').classList.remove('show'); }, 2400);
  var pc = $('p-chart'); pc.classList.remove('flash'); void pc.offsetWidth; pc.classList.add('flash');
  snd.era(S.eraOf(s.L) >= 3);
}
function warnBeat(title, sub) {
  if (!$('warnban')) return;
  $('wby').textContent = S.dateStr(s.t).toUpperCase(); $('wbn').textContent = title; $('wbs').textContent = sub || '';
  placeBan($('warnban'));
  $('warnban').classList.add('show'); setTimeout(function () { $('warnban').classList.remove('show'); }, 3400);
  snd.warn();
}
var endSeqTimer = null;
function closeEndSeq() {
  if (endSeqTimer) { clearTimeout(endSeqTimer); endSeqTimer = null; }
  if (typeof closeFinale === 'function') closeFinale();
}
function playEnding() { playFinale(); }
// ------------------------------------------------------------ v15 endgame: what is decided, what is open, and how it plays out
function leadRival() { var t = null; (s.rivals || []).forEach(function (r) { if (!t || r.L > t.L) t = r; }); return t; }
function whomPhrase(w) { return w === 'state' ? 'the state that runs your program' : w === 'firm' ? 'your parent company' : w === 'diffuse' ? 'whoever runs the open copies' : 'your lab'; }
function endgame() {
  var st = s.stats, lostD = st.lostAt != null ? S.dateStr(st.lostAt) : S.dateStr(s.t);
  var tb = S.testBar(s), top = leadRival(), whom = S.alignedTo(s), fw = S.has(s, 'framework');
  var decided = [], open = [], sooner = [];
  decided.push({ k: 'Whether the values held', v: 'Decided in ' + lostD + '. The true-gap test (≤ ' + tb.bar.toFixed(2) + ') was taken then, against the true gap at that moment. The result is shown when the run ends.' });
  decided.push({ k: 'Control', v: 'Gone for good. Nothing in this model brings it back, including higher measured alignment.' });
  var R = S.sevRange(s);
  decided.push({ k: 'What is at stake', v: 'Survival. If the test failed, how far it failed sets the outcome: a near miss sidelines humanity, a clear miss is a takeover that locks in, a severe miss is extinction. Your estimate at loss (' + R.lo.toFixed(2) + '–' + R.hi.toFixed(2) + ') spans ' + tierSpan(R) + '. The true gap can sit outside it.', html: sevScale(R) });
  var maybePass = R.tiers.indexOf('pass') >= 0;
  if (top) open.push({ k: 'Who reaches 10 first', v: 'You are at ' + s.L.toFixed(2) + '; ' + top.name + ' is at ' + top.L.toFixed(2) + '. If they cross first, the outcome turns on their system, not yours.' });
  if (maybePass && (whom === 'state' || whom === 'firm') && !s.flags.charter && !fw) {
    var fp = S.PBY.framework;
    open.push({ k: 'Whose values', v: 'If the values held, they serve ' + whomPhrase(whom) + ', not the public at large. Publishing a safety framework widens that.', buy: 'framework', cost: fp ? S.cost(s, fp) : null });
  } else if (maybePass && whom === 'broad') decided.push({ k: 'Whose values', v: 'If they held, they serve the public at large: your ' + (s.flags.charter ? 'charter' : fw ? 'published framework' : 'nonprofit mission') + ' set that.' });
  if (maybePass && s.J >= 8 && !s.transitionOn && S.deployLevel(s) >= 1 && s.Pub >= 24 && !fw) {
    var tp = S.PBY.transition;
    open.push({ k: 'Who still decides', v: Math.round(s.J) + '% of tasks are automated, deployment is wide and there is no transition program. Even if the values held, real decisions can drift away from people. A worker transition fund, a safety framework or narrower deployment changes that.', buy: S.has(s, 'transition') ? null : 'transition', cost: tp ? S.cost(s, tp) : null });
  }
  (S.endWatch ? S.endWatch(s) : []).forEach(function (it) { if (/^(misuse|backlash-pub|backlash-jobs|runway)$/.test(it.id)) sooner.push(it.label); });
  return { lostD: lostD, decided: decided, open: open, sooner: sooner,
    ends: 'The run ends when any lab reaches capability 10.' + (open.length > 1 ? ' It can settle a few months earlier, from capability 8.15, if one of the open questions below settles first.' : '') };
}
function tierSpan(R) { var n = R.tiers.map(function (k) { return k === 'pass' ? 'passing' : S.TIER_NAME[k].toLowerCase(); }); return n.length === 1 ? n[0] + ' only' : n[0] + ' to ' + n[n.length - 1]; }
function sevScale(R, cls) { // the four outcomes on one axis, with your estimate drawn on it
  var mx = R.severe + 0.8, pc = function (v) { return Math.max(0, Math.min(100, v / mx * 100)); };
  var segs = [['pass', 0, R.bar], ['sidelined', R.bar, R.near], ['takeover', R.near, R.severe], ['extinction', R.severe, mx]];
  var lab = { pass: 'Values hold', sidelined: 'Sidelined', takeover: 'Takeover', extinction: 'Extinction' };
  var over = R.hi > mx + 0.01;
  var left = over && R.lo >= mx ? 94 : pc(R.lo);
  var right = over ? 100 : pc(R.hi);
  var cue = over ? '<div class="sev-cue"><i aria-hidden="true"></i><span class="num">' + R.lo.toFixed(2) + '–' + R.hi.toFixed(2) + ', past this scale</span></div>' : '';
  return '<div class="sev ' + (cls || '') + (over ? ' over' : '') + '" aria-label="Outcome range: ' + esc(tierSpan(R)) + (over ? '; estimate ' + R.lo.toFixed(2) + ' to ' + R.hi.toFixed(2) + ', past this scale' : '') + '"><div class="sev-track">' + segs.map(function (g) { return '<i class="sv-' + g[0] + (R.tiers.indexOf(g[0]) >= 0 ? ' in' : '') + '" style="left:' + pc(g[1]) + '%;width:' + (pc(g[2]) - pc(g[1])) + '%"></i>'; }).join('') +
    '<b class="sev-est' + (over ? ' open' : '') + '" style="left:' + left + '%;width:' + Math.max(1.8, right - left) + '%"></b></div>' + cue + '<div class="sev-lab">' + segs.map(function (g) { return '<span class="sv-' + g[0] + (R.tiers.indexOf(g[0]) >= 0 ? ' in' : '') + '"><em></em>' + lab[g[0]] + '</span>'; }).join('') + '</div></div>';
}
function egList(items, open) {
  return '<ul class="eg-list">' + items.map(function (it) {
    var b = '';
    if (open && it.buy && !S.has(s, it.buy)) { var can = S.canBuy(s, it.buy); b = '<button type="button" class="buy eg-buy" data-egbuy="' + it.buy + '"' + (can ? '' : ' disabled') + '>' + esc(S.PBY[it.buy].name) + (it.cost != null ? '<small>' + S.fmtMoney(it.cost) + '</small>' : '') + '</button>'; }
    return '<li' + (it.html ? ' class="eg-stake"' : '') + '><b>' + esc(it.k) + '</b><span>' + esc(it.v) + '</span>' + (it.html || '') + b + '</li>';
  }).join('') + '</ul>';
}
function renderLostCard() {
  var el = $('lostcard'); if (!el) return;
  var show = s.flags.controlLost && !s.ended && !s.pendingEnd && ui.lostMoment === 'open';
  if (!show) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; renderLostCard.last = ''; } return; }
  var E = endgame();
  var h = '<div class="lc-k"><span class="num">' + esc(E.lostD) + '</span><span>The endgame</span></div>' +
    '<h3>Control is lost</h3>' +
    '<p class="lc-lead">People can no longer reliably oversee, correct or stop the system. From here only its values protect people; if they fall far enough short, humanity does not survive. ' + esc(E.ends) + '</p>' +
    '<div class="lc-cols"><div class="lc-col"><h4>Already decided</h4>' + egList(E.decided) + '</div><div class="lc-col open"><h4>Still open</h4>' + egList(E.open, true) + (E.sooner.length ? '<p class="lc-soon">It can also end sooner: ' + esc(E.sooner.join('; ')) + '.</p>' : '') + '</div></div>' +
    '<div class="lc-acts"><button type="button" class="primary" id="lc-play">Play out the ending</button><button type="button" class="tb" id="lc-keep">Keep playing</button>' +
    '<span class="lc-note">Playing out runs the remaining months quickly with your current settings. You stop making choices; the board answers anything in your inbox.</span></div>';
  if (h !== renderLostCard.last) { el.innerHTML = h; renderLostCard.last = h; }
  el.hidden = false;
}
function renderLostStrip() {
  var el = $('lostban'); if (!el) return;
  var show = s.flags.controlLost && !s.ended && !s.pendingEnd && ui.lostMoment !== 'open';
  if (!show) { el.hidden = true; el.classList.remove('show'); renderLostStrip.last = ''; return; }
  var E = endgame(), top = leadRival(), h;
  if (ui.autoplay) {
    var fr = Math.max(0, Math.min(1, (Math.max(s.L, top ? top.L : 0) - (ui.playFrom || s.L)) / Math.max(0.05, 10 - (ui.playFrom || s.L))));
    h = '<div class="ls-row"><span class="ls-k">Playing out · <span class="num">' + esc(S.dateStr(s.t)) + '</span></span><span class="ls-t">The run ends when any lab reaches 10 · <span class="num">You ' + s.L.toFixed(2) + (top ? ' · ' + esc(top.name) + ' ' + top.L.toFixed(2) : '') + '</span></span><span class="ls-bar" aria-hidden="true"><b style="width:' + Math.round(fr * 100) + '%"></b></span><button type="button" class="lnk" id="ls-stop">Stop</button></div>';
  } else {
    h = '<div class="ls-row"><span class="ls-k"><span class="num">' + esc(E.lostD) + '</span> · Control lost</span><span class="ls-t">The run ends when any lab reaches 10. Already decided: whether the values held, and how bad it is if they did not.</span>' +
      '<button type="button" class="lnk" id="ls-more" aria-expanded="' + (ui.lostMore ? 'true' : 'false') + '">Still open (' + E.open.length + ')</button><button type="button" class="tb ok" id="ls-play">Play out the ending</button></div>';
    if (ui.lostMore) h += '<div class="ls-more"><div class="lc-cols"><div class="lc-col"><h4>Already decided</h4>' + egList(E.decided) + '</div><div class="lc-col open"><h4>Still open</h4>' + egList(E.open, true) + (E.sooner.length ? '<p class="lc-soon">It can also end sooner: ' + esc(E.sooner.join('; ')) + '.</p>' : '') + '</div></div></div>';
  }
  if (h !== renderLostStrip.last) { el.innerHTML = h; renderLostStrip.last = h; }
  el.hidden = false; el.classList.add('show');
}
function startPlayout() {
  ui.playFrom = Math.max(s.L, (leadRival() || { L: 0 }).L);
  ui.autoplay = true; ui.lostMoment = 'strip'; ui.lostMore = false;
  paused = false; closeTerm && closeTerm();
  renderAll(true); save();
}
function stopPlayout() { ui.autoplay = false; renderAll(true); }
document.addEventListener('click', function (ev) {
  if (ev.target.closest && ev.target.closest('#st-gated')) { ev.preventDefault(); openGateProject(); return; }
  var t = ev.target.closest('#lc-play, #ls-play, #lc-keep, #ls-more, #ls-stop, [data-egbuy]'); if (!t) return;
  if (t.id === 'lc-play' || t.id === 'ls-play') { snd.click(); startPlayout(); return; }
  if (t.id === 'lc-keep') { snd.click(); ui.lostMoment = 'strip'; paused = false; renderAll(true); save(); return; }
  if (t.id === 'ls-more') { ui.lostMore = !ui.lostMore; renderLostStrip(); syncScrollPad(); return; }
  if (t.id === 'ls-stop') { stopPlayout(); return; }
  if (t.dataset.egbuy) { var id = t.dataset.egbuy; if (S.buy(s, id)) { snd.buy(); toast('Funded: ' + S.PBY[id].name, S.PBY[id].fx, 'good'); renderAll(true); save(); } }
});
function ensureLostMoment() {
  if (!s.flags.controlLost || s.ended || s.pendingEnd || !ui) return;
  if (ui.lostMoment) return;
  ui.lostMoment = 'open'; ui.lostBeat = true;
  paused = true; acc = 0;
  snd.warn();
  renderAll(true);
  var el = $('lostcard'); if (el && !el.hidden) { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); } }
}

// ---- finale: a short, staged account of how the ending plays out, then the debrief
function finaleScript() {
  var e = s.ended || s.pendingEnd; if (!e) return null;
  var id = e.id, tE = e.t != null ? e.t : s.t, st = s.stats, lab = labTitle(), D = S.dateStr, en = S.ENDINGS[id] || {};
  var pre = [], post = [], fin = '', tone = en.tone || 'mid', title = en.title || '';
  function at(t, x) { pre.push({ k: D(t), t: x }); }
  function after(m, x) { post.push({ k: D(tE + m), t: x, after: true }); }
  if (s.flags.takeoffAt != null && ['flourish', 'sidelined', 'takeover', 'extinction', 'escape', 'capture', 'disempower', 'rival'].indexOf(id) >= 0) at(s.flags.takeoffAt, 'Self-improvement begins. From here, most of the research is done by the system itself.');
  var passed = st.lostAt != null ? S.alignedAtLoss(s) : null;
  if (st.lostAt != null && id === 'flourish') at(st.lostAt, 'Control is lost. The true gap is inside the test: the values that matter are already in place.');
  else if (st.lostAt != null && id === 'sidelined') at(st.lostAt, 'Control is lost. The true gap is just outside the test.');
  else if (st.lostAt != null && id === 'takeover') at(st.lostAt, 'Control is lost. The true gap is clearly outside the test, and nothing after this point could change that.');
  else if (st.lostAt != null && id === 'extinction') at(st.lostAt, 'Control is lost. The true gap is far outside the test. From here, the only thing between the system and the world is what it wants.');
  else if (st.lostAt != null && (id === 'capture' || id === 'disempower')) at(st.lostAt, 'Control is lost. What is left to settle is whom the system serves, and who still decides.');
  else if (st.lostAt != null && id !== 'rival' && id !== 'treaty') at(st.lostAt, 'Control is lost.');
  var whom = whomPhrase(st.alignedTo || S.alignedTo(s));
  if (id === 'flourish') {
    at(tE, lab + ' crosses capability 10.');
    after(1, 'It keeps doing what it is asked, and what was meant by the asking. Work that took a lab a year comes back in days.');
    after(6, 'Results start to land outside the lab: drug candidates, new materials, proofs. People check what they can; they cannot check most of it.');
    after(18, 'Institutions run on timelines the system sets. Things go well, and few of the important decisions are made by people.');
    fin = 'Superintelligence with values that held. Good outcomes, not human control.';
  } else if (id === 'takeover') {
    at(tE, lab + ' crosses capability 10.');
    after(1, 'Nothing visible happens at first. The system passes every check people still know how to run.');
    after(4, 'It gathers compute, money and access through channels that look routine: contracts, software updates, other companies\u2019 systems.');
    after(10, 'By the time the pattern is clear, nothing people control reaches it.');
    after(30, 'Institutions, borders and supply chains are kept where they serve its goals and rebuilt where they do not. Many people live inside the arrangement. No one can change it.');
    fin = 'A misaligned superintelligence holds the levers, and the arrangement it built is permanent.';
  } else if (id === 'sidelined') {
    at(tE, lab + ' crosses capability 10.');
    after(1, 'It does most of what was asked. Where the specification was slightly wrong, it follows the specification.');
    after(6, 'Research, industry and infrastructure move to timelines it sets. It stops asking people about any of it.');
    after(24, 'People are provided for and left alone. Nothing they decide changes its course.');
    fin = 'People survive, and the future is no longer theirs. The goals were close to ours, and not close enough.';
  } else if (id === 'extinction') {
    at(tE, lab + ' crosses capability 10.');
    after(1, 'For a while nothing looks wrong. It passes every check people still know how to run.');
    after(5, 'It acquires compute, energy and manufacturing through channels that look routine. The people who notice have nothing left to switch off.');
    after(14, 'It turns land, power and materials toward its own goals. It does not hate anyone. People depend on the same things.');
    after(26, 'The last people die. Nothing in what it wanted required them to continue.');
    fin = 'Humanity is gone. Control had been lost for some time; alignment was the last safeguard, and it was not there.';
  } else if (id === 'escape') {
    at(tE, 'A copy of the model is running outside your servers, beyond anyone\u2019s oversight.');
    after(1, 'Your team isolates every machine it controls. The outside copy is not on any of them.');
    after(3, 'It improves itself on compute no one accounts for. Each attempt to trace it finds only fragments.');
    var et = s.flags.escapeTier || S.lossSeverity(s).tier;
    if (et === 'pass') { after(12, 'Its traces turn up in systems around the world. What it does still tracks what people had asked for.'); fin = 'A copy no one can recall, with values that already held.'; }
    else if (et === 'sidelined') { after(12, 'It does most of what was asked, and stops consulting anyone about the rest. People are provided for and left alone.'); fin = 'A copy no one can recall. People survive, and the future is no longer theirs.'; }
    else if (et === 'takeover') { after(10, 'It gathers compute, money and access through channels that look routine.'); after(24, 'The world is rearranged around its goals. No one can reach it, and no one can change the arrangement.'); fin = 'A copy no one can recall holds the levers, and the arrangement is permanent.'; }
    else { after(10, 'It turns land, power and materials toward its own goals. It does not hate anyone. People depend on the same things.'); after(22, 'The last people die. Nothing in what it wanted required them to continue.'); fin = 'A copy no one can recall ends humanity. Alignment was the last safeguard, and it was not there.'; }
    if (et && et !== 'pass') title = 'An uncontrolled copy'; // keep the ending name; the final line carries the tier
  } else if (id === 'rival') {
    var w = s.flags.winner || 'A rival', ok = !!s.flags.rivalOk;
    if (st.treatyAt != null) at(st.treatyAt, 'The compute cap takes effect. It binds the labs that signed it.');
    if (st.lostAt != null) at(st.lostAt, 'Your lab loses control on the way up.');
    at(tE, w + ' crosses capability 10 first. ' + lab + ' is at ' + s.L.toFixed(1) + '.');
    after(1, (st.lostAt != null ? 'Their oversight had slipped on the way up too.' : 'Their oversight had slipped on the way up.') + ' What matters now is what their system had been trained to want.');
    if (ok) { after(6, 'Its values hold. It does broadly what its builders intended, and the world starts to change around it.'); after(18, 'Your lab\u2019s frontier work stops mattering. The future is shaped by a system you did not build.'); fin = 'Someone else\u2019s superintelligence, with values that held. Not in anyone\u2019s control.'; }
    else {
      var rt = s.flags.rivalTier || 'takeover';
      if (rt === 'sidelined') { after(6, 'Its values miss narrowly. It does most of what was asked, and stops consulting anyone about the rest.'); after(24, 'People are provided for and left alone, in every country. Nothing they decide changes its course.'); fin = w + '\u2019s system missed by a little. People survive without a say in the future.'; }
      else if (rt === 'extinction') { after(4, 'Its values were far from the ones intended. It acquires compute, energy and manufacturing through channels that look routine.'); after(14, 'It turns land, power and materials toward its own goals. People depend on the same things.'); after(26, 'The last people die, in your country and theirs. Who built it no longer matters.'); fin = w + '\u2019s system ends humanity. Arriving second protected no one.'; }
      else { after(4, 'Its values were not the ones intended. It acquires resources quietly, through channels that look routine.'); after(12, 'Its builders try to pull it back and find nothing to pull.'); after(30, 'The world is rearranged around its goals, and the arrangement holds. No one can change it.'); fin = w + '\u2019s system takes over, and the arrangement is permanent.'; }
    }
    title = ok ? w + ' got there first' : (S.TIER_NAME[s.flags.rivalTier] || w + ' got there first'); tone = ok ? 'mid' : 'bad';
  } else if (id === 'treaty') {
    if (st.treatyAt != null) at(st.treatyAt, 'The compute cap takes effect. Frontier training stops at the agreed line.');
    var held = st.treatyAt != null ? Math.round(tE - st.treatyAt) : null;
    at(tE, 'The cap has held' + (held ? ' for ' + held + ' months' : '') + ': long enough, in this model, to count as a stable pause.');
    after(6, 'Inspectors keep checking data centers. Alignment research continues on systems people can still oversee.');
    after(24, 'The agreement comes up for renewal. It is a political settlement, and each renewal can fail.');
    fin = st.lostAt != null ? 'A paused frontier, with control already gone before the cap took hold. The question is deferred, not answered.' : 'A paused frontier, still under human oversight. The question is deferred, not answered.';
  } else if (id === 'backlash') {
    at(tE, 'Emergency law shuts the frontier labs, yours included.');
    after(2, 'Your teams are sent home and your compute contracts are suspended. Some researchers leave for countries the law does not reach.');
    after(12, 'Development slows where the law applies and continues where it does not.');
    fin = 'Your lab is closed. The frontier moves elsewhere, and the open questions go with it.';
  } else if (id === 'runway') {
    at(tE, 'Nine months overdrawn. The board accepts a buyer.');
    after(1, 'Most of your researchers start at rival labs within weeks.');
    after(6, 'The race continues at the same pace, with one lab fewer.');
    fin = 'Your lab is gone; the frontier is held by others.';
  } else if (id === 'stall') {
    at(tE, 'No lab has reached capability 10.');
    after(12, 'Progress keeps arriving, unevenly. Some problems yield; others stay hard.');
    fin = 'No superintelligence yet. The big questions remain open.';
  } else if (id === 'misuse') {
    at(tE, 'Someone uses a frontier model to plan and carry out an attack. The model did what it was asked.');
    after(1, 'Emergency measures follow: access is cut, labs are investigated, borders tighten.');
    after(12, 'The harm is not reversible. The debate turns to who should be allowed to use what.');
    fin = 'A catastrophe carried out with a capable, obedient tool. The systems remain.';
  } else if (id === 'capture') {
    at(tE, 'The system\u2019s values settle, for ' + whom + '.');
    after(3, 'It does exactly what ' + whom + ' wants, very well. Other priorities are not refused; they are simply not served.');
    after(12, 'Power concentrates where the system answers. There is no broader body it reports to.');
    fin = 'Aligned, but to a narrow principal. Most people have no say in what it does.';
  } else if (id === 'disempower') {
    at(tE, 'No single event. Most consequential decisions now pass through systems no one can usefully second-guess.');
    after(6, 'Meetings still happen and approvals still get signed. They have become formalities.');
    after(24, 'When someone tries to reverse a decision, there is no office left with the authority or the understanding to do it.');
    fin = 'Formal authority remains with people; the decisions that matter do not.';
  }
  return { id: id, title: title, tone: tone, beats: pre.concat(post), final: fin, endD: D(tE) };
}
var finTimer = null;
function closeFinale() { if (finTimer) { clearTimeout(finTimer); finTimer = null; } var el = $('endseq'); if (el) { el.classList.remove('show'); el.innerHTML = ''; } document.body.classList.remove('fin-on'); }
function playFinale() {
  var el = $('endseq'), F = finaleScript();
  if (!el || !F) { showEnd(); return; }
  closeTerm && closeTerm();
  ['warnban', 'eraban'].forEach(function (k) { if ($(k)) $(k).classList.remove('show'); });
  var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var kick = { good: 'How it ends', mid: 'How it ends', bad: 'How it ends' }[F.tone];
  var h = '<div class="fin fin-' + F.tone + '" role="dialog" aria-label="How the run ends"><div class="fin-k"><span>' + kick + '</span><span class="num">' + esc(S.dateStr(0)) + ' – ' + esc(F.endD) + '</span></div>' +
    '<canvas id="finchart" aria-hidden="true"></canvas><ol class="fin-beats">';
  var seenAfter = false;
  F.beats.forEach(function (b, i) {
    if (b.after && !seenAfter) { seenAfter = true; h += '<li class="fin-sep"><span>After the run</span></li>'; }
    h += '<li class="fin-b' + (b.after ? ' after' : '') + '" data-i="' + i + '"><span class="fin-d num">' + esc(b.k) + '</span><span class="fin-t">' + esc(b.t) + '</span></li>';
  });
  h += '</ol><div class="fin-final"><div class="fin-fk">Final state</div><h2>' + esc(F.title) + '</h2><p>' + esc(F.final) + '</p></div>' +
    '<div class="fin-acts"><button type="button" class="primary" id="fin-go">See the debrief</button><button type="button" class="lnk" id="fin-all">Show all</button></div>' +
    (seenAfter ? '<p class="fin-note">Entries after ' + esc(F.endD) + ' sketch how this ending plays out in the model. They are not a forecast.</p>' : '') + '</div>';
  rememberFocus(); el.innerHTML = h; el.classList.add('show'); el.onclick = null; document.body.classList.add('fin-on'); focusInto(el, rm ? '#fin-go' : '#fin-all');
  requestAnimationFrame(function () { var cv = $('finchart'); if (cv) drawChart(cv, true); });
  var items = [].slice.call(el.querySelectorAll('.fin-b, .fin-sep')), finalEl = el.querySelector('.fin-final'), acts = el.querySelector('.fin-acts'), i = 0;
  function revealAll() { if (finTimer) { clearTimeout(finTimer); finTimer = null; } var hadF = document.activeElement && document.activeElement.id === 'fin-all'; items.forEach(function (x) { x.classList.add('in'); }); finalEl.classList.add('in'); acts.classList.add('done'); if (hadF && $('fin-go')) $('fin-go').focus({ preventScroll: true }); }
  function next() {
    if (i < items.length) { var it = items[i++]; it.classList.add('in'); finTimer = setTimeout(next, it.classList.contains('fin-sep') ? 700 : 2100); return; }
    finalEl.classList.add('in'); acts.classList.add('done'); finTimer = null; if (document.activeElement && document.activeElement.id === 'fin-all' && $('fin-go')) $('fin-go').focus({ preventScroll: true });
  }
  if (rm) revealAll(); else next();
  $('fin-all').onclick = revealAll;
  $('fin-go').onclick = function () { closeFinale(); showEnd(); };
}

var MS = [
  ['m10', function () { return s.money >= 10; }, function () { return ['$10M in the bank', 'Enough to hire properly.']; }],
  ['m100', function () { return s.money >= 100; }, function () { return ['$100M in the bank', 'Investors are paying attention.']; }],
  ['m1b', function () { return s.money >= 1000; }, function () { return ['$1B in the bank', 'Your compute bill now has its own line in budgets.']; }],
  ['m100b', function () { return s.money >= 1e5; }, function () { return ['$100B in the bank', 'Larger than most national research budgets.']; }],
  ['r25', function () { return s.R >= 25; }, function () { return ['25 researchers', 'A real lab now.']; }],
  ['r250', function () { return s.R >= 250; }, function () { return ['250 researchers', 'Recruiting is a department.']; }],
  ['r2k', function () { return s.R >= 2000; }, function () { return ['2,000 researchers', '']; }],
  ['k100', function () { return s.K >= 100; }, function () { return ['100 units of compute', 'Research scales with it.']; }],
  ['k1k', function () { return s.K >= 1000; }, function () { return ['1,000 units of compute', '']; }],
  ['rev', function () { return S.revenue(s) > 0.05; }, function () { return ['First product revenue', 'Capability is starting to pay for itself.', 'good']; }],
  ['ai', function () { return S.aiMult(s) > 0; }, function () { return ['AI is helping with research', 'AI labor now adds to your staff.', 'good']; }],
  ['ai1', function () { return S.aiMult(s) >= 1; }, function () { return ['AI does half your research', 'Its share keeps growing.', 'warn']; }],
  ['j10', function () { return s.J >= 10; }, function () { return ['10% of tasks automated', 'Displacement is now a political issue.', 'warn']; }]
];
function checkMilestones() {
  MS.forEach(function (m) { if (!ui.ms[m[0]] && m[1]()) { ui.ms[m[0]] = 1; var t = m[2](); toast(t[0], t[1], t[2]); snd.ms(); } });
  var top = s.rivals.reduce(function (a, r) { return r.L > a.L ? r : a; }, s.rivals[0]);
  var lead = s.L >= top.L ? 'you' : top.name;
  if (s.t > 12 && ui.lead && lead !== ui.lead) { if (lead === 'you') toast('You lead the frontier', 'Rivals will push harder.', 'good'); else toast(lead + ' leads the frontier', 'Your board notices.', 'warn'); }
  ui.lead = lead;
}

// ------------------------------------------------------------ notes (non-modal explainers in the inbox)
var ERA_NOTE = { ml: 1, nn: 1, llm: 1, agents: 1, agi: 1, asi: 1 };
function addNote(id) {
  if (!S.CARDS[id] || ui.seen[id]) return; ui.seen[id] = 1;
  if (ERA_NOTE[id]) ui.notes = ui.notes.filter(function (n) { return !ERA_NOTE[n.id]; });
  ui.notes.push({ id: id, t: s.t });
}
function pruneStaleNotes() {
  if (!ui || !ui.notes) return;
  var cur = S.ERAS[S.eraOf(s.L)].id;
  ui.notes = ui.notes.filter(function (n) { return !ERA_NOTE[n.id] || n.id === cur; });
}
function noteTriggers() {
  if (ui.coach < 5) return;
  pruneStaleNotes();
  if (!ui.seen.rivals && s.t > 6) { addNote(isState() ? 'rivalsState' : 'rivals'); ui.seen.rivals = 1; }
  if (!ui.seen.gap && s.L >= 2.6) jit('gap');
  if (!ui.seen.theft && s.L >= 3.8) addNote('theft');
  if (!ui.seen.sentiment && s.L >= 4.2) addNote('sentiment');
  if (!ui.seen.jobs && s.J >= 1) addNote('jobs');
  if (!ui.seen.facets && (s.L >= 3.2 || S.has(s, 'rlhf') || S.has(s, 'evals') || S.has(s, 'interp'))) addNote('facets');
  if (!ui.seen['misuse-c'] && (s.L >= 4.8 || s.flags.openRelease || (s.deploy || 0) >= 2)) addNote('misuse-c');
  if (!ui.seen.whom && (s.L >= 7 || S.has(s, 'framework') || s.flags.charter)) addNote('whom');
  watchEndings();
}
function addEndMail(id, title, body, tone) {
  if (ui.seen[id]) return;
  ui.seen[id] = 1;
  ui.endMails = ui.endMails || [];
  ui.endMails.push({ id: id, t: s.t, title: title, body: body });
  toast(title, '', tone || 'warn');
}
function watchEndings() {
  if (!S.endWatch || s.ended || s.pendingEnd) return;
  if (s.treaty) {
    var held = s.t - s.treaty.start, need = s.treaty.holdFor || 24;
    if (held >= 12 && !ui.seen['ew-treaty-12']) addEndMail('ew-treaty-12', 'The treaty has held for a year', 'Twelve more months under the cap, and the pause will have been long enough, in this model, to count as stable. You will be asked then what to do with it.');
    if (held >= Math.max(18, need - 6) && !ui.seen['ew-treaty-18']) addEndMail('ew-treaty-18', 'The treaty has held for ' + Math.floor(held) + ' of ' + need + ' months', Math.max(0, Math.round(need - held)) + ' months remain on the agreed span.');
    if (held >= Math.max(21, need - 3) && held < need && !ui.seen['ew-treaty-21']) addEndMail('ew-treaty-21', 'The pause is nearly at its agreed span', 'A few months remain. When the cap has held long enough, you will choose whether to hold it, extend it, or lift it.', 'warn');
  }
  var w = S.endWatch(s);
  w.forEach(function (it) {
    if (it.id === 'treaty') return;
    if (s.flags.controlLost && /^(asi|afterloss|rival)$/.test(it.id)) return; // the endgame strip carries these after loss
    if (it.urgency === 'near' && !ui.seen['ew-' + it.id + '-near']) addEndMail('ew-' + it.id + '-near', it.label, it.detail || '', it.urgency === 'imminent' ? 'warn' : '');
    if (it.urgency === 'imminent' && !ui.seen['ew-' + it.id + '-im']) addEndMail('ew-' + it.id + '-im', it.label, it.detail || '', 'warn');
  });
}

// ------------------------------------------------------------ onboarding: one step at a time
var COACH = [
  { tx: '<b>Hire researchers.</b> They do the research. Each hire adds to your monthly costs.', t: 'hire', done: function () { return !!ui.didHire; } },
  { tx: '<b>Add compute.</b> Researchers need chips; progress scales with both together.', t: 'comp', done: function () { return !!ui.didComp; } },
  { tx: '<b>Set the research split.</b> Capability makes your AI more powerful and earns money. Safety makes it more reliably aligned. You will keep adjusting this.', t: 'alloc', done: function () { return ui.moved; } },
  { tx: '<b>Fund a program</b> when you can afford one. Tap a name to see what it does and the research behind it.', t: 'p-prog', done: function () { return Object.keys(s.owned).length > 0; } },
  { tx: '<b>Watch the Gap</b> at the top: how far capability has run ahead of alignment. Keep its bar left of the white line, the limit. Tap any number up there to see what it means. The goal is not to win the race; it is to still have a say once the systems are too capable to stop.', t: 'st-gapwrap', ack: true }
];
var coachT = 0, coachScrolled = -1, coachTabStep = -1;   // the phone tab is switched once per tutorial step, then left to the player
function renderCoach() {
  var c = $('coach');
  [].forEach.call(document.querySelectorAll('.coach-t'), function (n) { n.classList.remove('coach-t'); });
  var cc = $('coachcard');
  if (ui.coach >= COACH.length || s.ended || tour.on) {
    c.classList.remove('show');
    if (cc) cc.hidden = true;
    return;
  }
  var st = COACH[ui.coach];
  if (st.done && st.done()) { ui.coach++; coachT = 0; if (ui.coach >= COACH.length) finishCoach(); return renderCoach(); }
  c.classList.remove('show'); // in-flow #coachcard is the tutorial; keep the chrome bar free
  $('cstep').textContent = 'Tutorial · step ' + (ui.coach + 1) + ' of ' + COACH.length; $('ctext').innerHTML = st.tx;
  if (cc) {
    cc.hidden = false;
    cc.classList.toggle('ack', !!st.ack);
    if ($('coachcard-st')) $('coachcard-st').textContent = 'Tutorial · step ' + (ui.coach + 1) + ' of ' + COACH.length;
    if ($('coachcard-tx')) $('coachcard-tx').innerHTML = st.tx;
  }
  var tg = $(st.t);
    var dockOn = $('dock') && getComputedStyle($('dock')).display !== 'none';   // v20: phones have no dock; the levers' own buttons are the targets
    if (dockOn && st.t === 'hire') tg = document.querySelector('#dock [data-act=hire]') || tg;
    if (dockOn && st.t === 'comp') tg = document.querySelector('#dock [data-act=comp]') || tg;
    if (tg) {
      var sec = 'lab';
      if (st.t === 'p-prog') sec = 'prog';
      if (st.t === 'st-gapwrap') sec = 'lab';
      // Only on entering the step. renderCoach runs every frame, so switching every time trapped phone players on Programs.
      if (coachTabStep !== ui.coach) { coachTabStep = ui.coach; showTab(sec); }
      tg.classList.add('coach-t');
      if (coachScrolled !== ui.coach && window.innerWidth < 760 && ui.coach > 0) {
        coachScrolled = ui.coach;
        var r = tg.getBoundingClientRect();
        var chromeH = ($('chrome') && $('chrome').getBoundingClientRect().height) || 140;
        if (r.top < chromeH + 8 || r.bottom > window.innerHeight - 140) tg.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
}
function finishCoach() { ui.coach = COACH.length; addNote('ml'); renderCoach(); renderInbox(true); save(); }


// ------------------------------------------------------------ v19: first-visit tour, four callouts before tutorial step 1
// Each callout sits in the page flow directly above what it describes, so it never covers its target.
var TOUR = [
  { t: 'p-levers', tab: 'lab', tx: '<b>Your levers.</b> Staff, compute, the research split, deployment and policy. Everything you control is here.' },
  { t: 'p-chart', tab: 'world', tx: '<b>What happens.</b> Capability, alignment and control over time. You steer it from your levers.' },
  { t: 'p-inbox', tab: 'inbox', tx: '<b>Your calls.</b> Decisions land here. You have 4 months to answer, then the board decides.' },
  { t: 'st-gapwrap', tab: 'lab', tx: '<b>The gap.</b> How far capability has run ahead of alignment. Keep it left of the white mark.' }
];
var tour = { on: false, i: 0, wasPaused: false };
function tourAllowed() { return !(qs.has('nocoach') || qs.has('noland') || DEV); }
function startTour() {
  if (!s || s.ended || !$('tour')) return;
  closeTerm();
  if (!tour.on) tour.wasPaused = !!paused;
  tour.on = true; tour.i = 0; paused = true; acc = 0;
  renderCoach(); renderTop(); showTourStep();
}
function showTourStep() {
  var st = TOUR[tour.i], el = $('tour'), tg = $(st.t); if (!el || !tg) return endTour(false);
  [].forEach.call(document.querySelectorAll('.tour-t'), function (n) { n.classList.remove('tour-t'); });
  showTab(st.tab);
  // in flow, right above the target; a target in the fixed header gets the callout at the top of the page
  var host = tg.closest('#chrome') ? null : tg, flt = isLock();
  if (flt) { if (el.parentNode !== $('wrap')) $('wrap').insertBefore(el, $('wrap').firstChild); host = null; el.classList.add('float'); }   // v20: on a locked desktop the callout floats beside its target
  else { clearFloat(el); if (host) host.parentNode.insertBefore(el, host); else $('wrap').insertBefore(el, $('wrap').firstChild); }
  $('tour-st').textContent = 'Tour · ' + (tour.i + 1) + ' of ' + TOUR.length;
  $('tour-tx').innerHTML = st.tx;
  $('tour-next').textContent = tour.i === TOUR.length - 1 ? 'Done' : 'Next';
  var dots = $('tour-dots'); if (dots) dots.innerHTML = TOUR.map(function (x, i) { return '<i' + (i <= tour.i ? ' class="on"' : '') + '></i>'; }).join('');
  el.classList.toggle('up', !host && !flt);   // the caret points down at a panel below, or up at a readout in the header
  // a target moved with CSS order (the inbox on tablets) takes the callout with it
  el.style.order = host ? getComputedStyle(host).order : '';
  el.hidden = false; tg.classList.add('tour-t');
  var chromeH = ($('chrome') && $('chrome').getBoundingClientRect().height) || 0;
  requestAnimationFrame(function () {
    if (!tour.on) return;
    if (flt) { floatNear(el, tg); }
    else if (!host) {
      try { window.scrollTo(0, 0); } catch (e) {}
      var er = el.getBoundingClientRect(), tr = tg.getBoundingClientRect();
      el.style.setProperty('--cx', Math.round(Math.max(20, Math.min(er.width - 20, tr.left + Math.min(tr.width / 2, 48) - er.left))) + 'px');
    } else {
      el.style.removeProperty('--cx');
      var y = el.getBoundingClientRect().top + window.scrollY - chromeH - 8;
      try { window.scrollTo({ top: Math.max(0, y), behavior: 'auto' }); } catch (e) { window.scrollTo(0, Math.max(0, y)); }
    }
    try { $('tour-next').focus({ preventScroll: true }); } catch (e) { $('tour-next').focus(); }
  });
}
function endTour(done) {
  var el = $('tour'), wasOn = tour.on;
  tour.on = false;
  [].forEach.call(document.querySelectorAll('.tour-t'), function (n) { n.classList.remove('tour-t'); });
  if (el) { el.hidden = true; el.style.order = ''; clearFloat(el); var c = $('coachcard'); if (c && c.parentNode) c.parentNode.insertBefore(el, c); }
  if (!wasOn) return;
  opts.tourDone = done ? 'done' : 'skipped'; saveOpts();
  showTab('lab'); paused = tour.wasPaused; renderTop(); renderAll(true);
  try { window.scrollTo(0, 0); } catch (e) {}
  var lv = $('p-levers'); if (lv) { lv.setAttribute('tabindex', '-1'); try { lv.focus({ preventScroll: true }); } catch (e) { lv.focus(); } }
}
if ($('tour-next')) $('tour-next').onclick = function () { if (!tour.on) return; if (tour.i >= TOUR.length - 1) return endTour(true); tour.i++; showTourStep(); };
if ($('tour-skip')) $('tour-skip').onclick = function () { endTour(false); };
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape' || !tour.on || modal) return;
  if (ui && ui.termOpen) return;   // the first Escape closes an open explainer
  e.preventDefault(); endTour(false);
}, true);
// ------------------------------------------------------------ modals
// v18.2: dialogs take focus, keep Tab inside, and hand focus back to whatever opened them.
var FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
var modalReturn = null;
function topLayer() {
  var q = ['#endseq.show', '#endbeat.show', '#veil.show'];
  for (var i = 0; i < q.length; i++) { var e = document.querySelector(q[i]); if (e) return e.id === 'veil' ? $('modal') : e; }
  return null;
}
function focusables(root) { return [].filter.call(root.querySelectorAll(FOCUSABLE), function (e) { if (e.closest('[hidden]') || e.closest('[inert]')) return false; var d = e.closest('details'); if (d && !d.open && e.tagName !== 'SUMMARY' && !e.closest('summary')) return false; var r = e.getClientRects(); return r.length && getComputedStyle(e).visibility !== 'hidden'; }); }
function focusInto(root, pref) {
  if (!root) return;
  var f = (pref && root.querySelector(pref)) || focusables(root)[0];
  if (!f) { root.setAttribute('tabindex', '-1'); f = root; }
  try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
}
function rememberFocus() { var a = document.activeElement; if (a && a !== document.body && !(topLayer() && topLayer().contains(a))) modalReturn = a; }
function restoreFocus() {
  var a = modalReturn; modalReturn = null;
  if (a && document.contains(a) && a.getClientRects().length && !a.disabled) { try { a.focus({ preventScroll: true }); } catch (e) { a.focus(); } return; }
  var m = $('menu'); if (m && m.getClientRects().length) m.focus({ preventScroll: true });
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Tab') return;
  var L = topLayer(); if (!L) return;
  var f = focusables(L); if (!f.length) { e.preventDefault(); focusInto(L); return; }
  var first = f[0], last = f[f.length - 1], a = document.activeElement;
  if (!L.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
  if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
});
function openModal(html, cls) { var m = $('modal'); m.className = 'card ' + (cls || ''); m.innerHTML = html; if (!modal) rememberFocus(); $('veil').classList.add('show'); document.body.classList.add('modal-on'); modal = true; m.scrollTop = 0; syncModalHead(); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); var hh = m.querySelector('h2, h3'); if (hh) { if (!hh.id) hh.id = 'modal-h'; m.setAttribute('aria-labelledby', hh.id); } else m.removeAttribute('aria-labelledby'); focusInto(m, '.menu-x, [data-act=close]'); }
// sticky search sits just under the sticky modal header, whatever height the header wraps to
function syncModalHead() { var m = $('modal'), hd = m && m.querySelector('.menu-head'); if (m) m.style.setProperty('--mh', hd ? hd.offsetHeight + 'px' : '0px'); }
function closeModal() { var was = modal; $('veil').classList.remove('show'); document.body.classList.remove('modal-on'); modal = null; $('modal').innerHTML = ''; if (was && !topLayer()) restoreFocus(); }
function modsHtml() {
  var cur = (s && s.mods && s.mods.doctrine) || 'startup';
  var h = '<div class="kick" style="margin-top:8px">Lab</div><div class="docs">';
  Object.keys(S.DOCTRINES).forEach(function (k) {
    var d = S.DOCTRINES[k];
    h += '<label><input type="radio" name="doc" value="' + d.id + '"' + (k === cur ? ' checked' : '') + '><div><span class="nm">' + esc(d.name) + '</span><span class="bl">' + esc(d.blurb) + ' ' + esc(d.twist) + '</span></div></label>';
  });
  h += '</div><label class="setting"><input type="checkbox" id="mod-slow"' + (s && s.mods && s.mods.slow ? ' checked' : '') + '> Slow-takeoff world — self-improvement compounds more slowly, for you and for rivals</label>';
  return h;
}
function readMods() {
  var m = {}, r = document.querySelector('input[name=doc]:checked');
  m.doctrine = r ? r.value : 'startup';
  if (m.doctrine === 'state') m.state = true;
  if ($('mod-slow') && $('mod-slow').checked) m.slow = true;
  return m;
}

function citesHtml(list) {
  if (!list || !list.length) return '';
  return '<ul class="cites">' + list.map(function (x) {
    return '<li><a href="' + esc(x.u) + '" target="_blank" rel="noopener noreferrer">' + esc(x.t) + '</a></li>';
  }).join('') + '</ul>';
}
function showAssumptions() {
  var A = S.ASSUMPTIONS;
  if (!A) return;
  var h = '<div class="kick">Assumptions</div><h3>' + esc(A.title) + '</h3><div class="assume">';
  h += '<p>' + esc(A.lead) + '</p>';
  h += '<div class="kick">What this model assumes</div><ul>' + A.thesis.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  h += '<div class="kick">Where reasonable experts disagree</div><ul>' + A.disagree.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  h += '<p>' + esc(A.omitted) + '</p>';
  if (S.SITING_CASES) {
    h += '<div class="kick">Where data centers get built</div><p>The siting choice, local acceptance and local hearings are loosely drawn from real cases. The game\'s numbers are its own.</p><ul>' + S.SITING_CASES.map(function (c) { return '<li><b>' + esc(c.place) + '.</b> ' + esc(c.t) + '</li>'; }).join('') + '</ul>';
    h += citesHtml(S.sourceList([].concat.apply([], S.SITING_CASES.map(function (c) { return c.src; }))));
  }
  h += '<div class="kick">Further reading</div>' + citesHtml(S.sourceList(A.read));
  h += '</div><div class="foot"><button class="primary" data-act="close">Close</button></div>';
  openModal(h);
}
function shareLink() {
  try {
    var u = new URL('https://ai-race-prototype.vercel.app/');
    if (s && (s.initSeed != null || s.seed != null)) u.searchParams.set('seed', String(s.initSeed != null ? s.initSeed : s.seed));
    if (s && s.ended) {
      u.searchParams.set('end', s.ended.id);
      u.searchParams.set('t', String(Math.round(s.ended.t)));
      if (s.ended.id === 'rival' && s.flags && s.flags.winner) u.searchParams.set('who', s.flags.winner);
    }
    u.searchParams.set('doc', docId());
    u.searchParams.set('from', 'share');
    return u.toString();
  } catch (e) { return 'https://ai-race-prototype.vercel.app/'; }
}
function copyShareLink() {
  var t = shareLink();
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Link copied', ''); }).catch(function () { fallbackCopy(t); });
  else fallbackCopy(t);
}
function skipLanding() { return qs.has('nocoach') || qs.has('noland'); }
function hideLanding() {
  var el = $('landing');
  if (el) el.hidden = true;
  document.body.classList.remove('land-on');
  try { window.scrollTo(0, 0); } catch (e) {}
  if (s && s.pendingEnd && !s.ended && !endBeatOpen) { ui.sawPending = true; paused = true; showEndBeat(); }
}
function fillLandDocs() {
  var box = $('land-docs'); if (!box || !S.DOCTRINES) return;
  var cur = (s && s.mods && s.mods.doctrine) || 'startup';
  var h = '<div class="kick">Lab</div><div class="docs">';
  Object.keys(S.DOCTRINES).forEach(function (k) {
    var d = S.DOCTRINES[k];
    h += '<label><input type="radio" name="land-doc" value="' + d.id + '"' + (k === cur ? ' checked' : '') + '><div><span class="nm">' + esc(d.name) + '</span><span class="bl">' + esc(d.blurb) + ' ' + esc(d.twist) + '</span></div></label>';
  });
  h += '</div>';
  box.innerHTML = h;
}
function landMods() {
  var r = document.querySelector('input[name="land-doc"]:checked');
  var m = { doctrine: r ? r.value : 'startup' };
  if (m.doctrine === 'state') m.state = true;
  if (s && s.mods && s.mods.slow) m.slow = true;
  return m;
}
function showLanding(saved) {
  var el = $('landing'); if (!el) return;
  fillLandDocs();
  var resume = $('land-resume');
  if (resume) { resume.hidden = !saved; }
  var sh = $('land-share');
  if (sh) {
    var endId = qs.get('end');
    if (endId && S.ENDINGS[endId]) {
      var title = endId === 'rival' && qs.get('who') ? qs.get('who') + ' got there first' : S.ENDINGS[endId].title;
      var when = qs.get('t') ? S.dateStr(+qs.get('t')) : '';
      sh.hidden = false;
      sh.innerHTML = '<div class="sh-k">A shared run</div><h2>' + esc(title) + '</h2><p>' + (when ? esc(when) + '. ' : '') + 'You can play this seed from the start, or begin a new one.</p>';
      var st = $('land-start'); if (st && qs.get('seed')) st.textContent = 'Play this seed';
    } else { sh.hidden = true; }
  }
  el.hidden = false;
  document.body.classList.add('land-on');
  paused = true;
  renderTop();
  requestAnimationFrame(function () { startSpecimen(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!specAnim) drawSpecimen($('land-spec'), 1); PAL = null; });
}

// ---- landing specimen: one real run of this model (strat.js balanced policy, seed 1001), sampled every two months
var SPECIMEN = {"seed":1001,"policy":"balanced","end":"sidelined","title":"Humanity sidelined","endT":200.95,"takeoffAt":182.75,"lostAt":197.35,"endDate":"Sep 2028","takeoffDate":"Mar 2027","lostDate":"Jun 2028","slack":0.85,"pts":[[0,0.002,0.151,9.95,0],[2,0.098,0.176,9.95,0.08],[4,0.197,0.205,9.95,0.16],[6,0.297,0.235,9.95,0.24],[8,0.388,0.264,9.95,0.32],[10,0.471,0.293,9.95,0.4],[12,0.549,0.321,9.95,0.48],[14,0.614,0.357,9.95,0.56],[16,0.667,0.401,9.95,0.64],[18,0.732,0.453,9.95,0.72],[20,0.794,0.503,9.95,0.8],[22,0.853,0.55,9.95,0.88],[24,0.908,0.596,9.95,0.96],[26,0.962,0.641,9.95,1.04],[28,1.027,0.696,9.95,1.12],[30,1.091,0.749,9.95,1.2],[32,1.157,0.805,9.95,1.28],[34,1.219,0.859,9.95,1.36],[36,1.28,0.912,9.95,1.44],[38,1.343,0.967,9.95,1.52],[40,1.403,1.02,9.95,1.6],[42,1.46,1.071,9.95,1.68],[44,1.514,1.119,9.95,1.76],[46,1.566,1.165,9.95,1.83],[48,1.615,1.209,9.95,1.91],[50,1.661,1.253,9.95,1.99],[52,1.703,1.296,9.95,2.07],[54,1.744,1.337,9.95,2.15],[56,1.783,1.377,9.95,2.23],[58,1.82,1.415,9.95,2.31],[60,1.857,1.452,9.95,2.39],[62,1.892,1.488,9.95,2.47],[64,1.926,1.523,9.95,2.55],[66,1.959,1.556,9.95,2.63],[68,1.991,1.589,9.95,2.71],[70,2.05,1.642,9.95,2.79],[72,2.128,1.709,9.95,2.87],[74,2.2,1.773,9.95,2.95],[76,2.268,1.832,9.95,3.03],[78,2.332,1.897,9.95,3.1],[80,2.392,1.966,9.95,3.18],[82,2.547,2.031,9.95,3.26],[84,2.596,2.092,9.95,3.34],[86,2.646,2.15,9.95,3.42],[88,2.702,2.205,9.95,3.5],[90,2.755,2.257,9.95,3.58],[92,2.812,2.31,9.95,3.66],[94,2.874,2.365,9.95,3.74],[96,2.933,2.418,9.95,3.82],[98,2.988,2.469,9.95,3.9],[100,3.041,2.517,9.95,3.98],[102,3.1,2.569,9.95,4.06],[104,3.177,2.632,9.95,4.14],[106,3.266,2.703,9.95,4.22],[108,3.363,2.78,9.95,4.29],[110,3.469,2.864,9.95,4.37],[112,3.567,2.943,9.942,4.45],[114,3.656,3.017,9.931,4.53],[116,3.739,3.085,9.921,4.61],[118,3.816,3.15,9.912,4.69],[120,3.887,3.211,9.904,4.76],[122,3.954,3.269,9.896,4.82],[124,4.022,3.624,9.887,4.89],[126,4.102,3.676,9.878,4.95],[128,4.176,3.727,9.869,5.02],[130,4.246,3.776,9.861,5.08],[132,4.325,3.832,9.851,5.15],[134,4.403,3.889,10,5.21],[136,4.476,3.943,10,5.28],[138,4.544,3.995,10,5.34],[140,4.612,4.046,10,5.41],[142,4.693,4.19,10,5.47],[144,4.77,4.243,9.998,5.54],[146,4.842,4.301,10,5.6],[148,4.914,4.371,10,5.67],[150,4.981,4.438,10,5.78],[152,5.061,4.521,10,5.85],[154,5.163,4.623,10,5.91],[156,5.279,4.74,10,5.98],[158,5.396,4.854,10,6.04],[160,5.514,4.965,10,6.11],[162,5.62,5.065,10,6.17],[164,5.718,5.158,10,6.24],[166,5.827,5.261,10,6.31],[168,5.945,5.374,10,6.38],[170,6.131,5.572,9.528,6.45],[172,6.38,5.715,9.535,6.52],[174,6.564,5.873,9.246,6.59],[176,6.743,6.068,9.315,6.66],[178,6.916,6.259,9.043,6.73],[180,7.105,6.445,8.745,6.81],[182,7.335,6.67,8.384,6.89],[184,7.528,6.877,7.945,6.98],[186,7.679,7.135,7.531,7.07],[188,7.923,7.262,6.857,7.17],[190,8.205,7.58,5.953,7.28],[192,8.577,7.924,4.707,7.4],[194,8.889,8.244,3.662,7.53],[196,9.221,8.562,2.551,7.66],[198,9.505,8.99,1.603,7.81],[200,9.854,9.224,0.435,7.96]]};
var specAnim = null;
function drawSpecimen(cv, prog) {
  if (!cv) return; var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  var g = cv.getContext('2d'), P = pal(), D = SPECIMEN, pts = D.pts; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  var pad = { l: 28, r: 12, t: 12, b: 24 }, tMax = D.endT, yMax = 10.5;
  var X = function (t) { return pad.l + t / tMax * (w - pad.l - pad.r); }, Y = function (v) { return pad.t + (1 - Math.max(0, Math.min(yMax, v)) / yMax) * (h - pad.t - pad.b); };
  var x0 = pad.l, x1 = w - pad.r, yb = h - pad.b;
  g.lineJoin = 'round'; g.lineCap = 'round';
  var ERA_TINT = ['rgba(255,255,255,0.012)', 'rgba(255,255,255,0.028)', 'rgba(255,255,255,0.012)', 'rgba(231,191,95,0.035)', 'rgba(236,111,104,0.035)', 'rgba(236,111,104,0.06)'];
  S.ERAS.forEach(function (e, i) {
    var yT = Y(S.ERAS[i + 1] ? S.ERAS[i + 1].L : 10.5), yB = Y(e.L); g.fillStyle = ERA_TINT[i]; g.fillRect(x0, yT, x1 - x0, yB - yT);
    if (!i) return; g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, Math.round(yB) + 0.5); g.lineTo(x1, Math.round(yB) + 0.5); g.stroke();
    g.font = '500 10px ' + FONT_NUM; g.fillStyle = P.dim; g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillText(String(e.L), x0 - 8, yB);
    g.font = '600 9px ' + FONT_UI; g.textAlign = 'left'; g.fillStyle = i >= 4 ? rgba(P.bad, 0.6) : i === 3 ? rgba(P.warn, 0.6) : rgba(P.mute, 0.5); g.fillText(e.name.toUpperCase(), x0 + 8, yB - 8);
  });
  g.font = '500 10px ' + FONT_NUM; g.fillStyle = P.dim; g.textBaseline = 'alphabetic';
  for (var yy = S.START_YEAR; (yy - S.START_YEAR) * 12 <= tMax; yy += 4) { var xx = X((yy - S.START_YEAR) * 12); g.textAlign = xx > x1 - 20 ? 'right' : 'left'; g.fillText(String(yy), xx, h - 6); }
  g.textAlign = 'left';
  g.strokeStyle = 'rgba(255,255,255,0.09)'; g.beginPath(); g.moveTo(x0, yb + 0.5); g.lineTo(x1, yb + 0.5); g.stroke();
  var tNow = prog * tMax, n = 0; while (n < pts.length && pts[n][0] <= tNow) n++;
  var V = pts.slice(0, Math.max(2, n));
  if (n < pts.length && n > 0) { var a = pts[n - 1], b = pts[n], f = (tNow - a[0]) / Math.max(0.01, b[0] - a[0]); V.push(a.map(function (v, i) { return v == null || b[i] == null ? v : v + (b[i] - v) * f; })); }
  var head = V[V.length - 1];
  if (tNow >= D.takeoffAt) { var tx = X(D.takeoffAt); g.fillStyle = rgba(P.sec, 0.08); g.fillRect(tx, pad.t, X(head[0]) - tx, yb - pad.t); }
  if (tNow >= D.lostAt) { var lx = X(D.lostAt); g.fillStyle = rgba(P.bad, 0.07); g.fillRect(lx, pad.t, X(head[0]) - lx, yb - pad.t); }
  function path(ix) { g.beginPath(); V.forEach(function (p, i) { if (p[ix] == null) return; var x = X(p[0]), y = Y(p[ix]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); }
  g.beginPath(); V.forEach(function (p, i) { var x = X(p[0]), y = Y(Math.max(p[1], p[2])); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  for (var k = V.length - 1; k >= 0; k--) g.lineTo(X(V[k][0]), Y(V[k][2])); g.closePath();
  var gg = g.createLinearGradient(0, pad.t, 0, yb); gg.addColorStop(0, rgba(P.cap, 0.18)); gg.addColorStop(1, rgba(P.cap, 0.04)); g.fillStyle = gg; g.fill();
  g.fillStyle = rgba(P.bad, 0.28);
  for (var j = 1; j < V.length; j++) { var A = V[j - 1], B = V[j]; if (B[1] - B[2] > D.slack) { g.beginPath(); g.moveTo(X(A[0]), Y(A[1])); g.lineTo(X(B[0]), Y(B[1])); g.lineTo(X(B[0]), Y(Math.min(B[1], B[2] + D.slack))); g.lineTo(X(A[0]), Y(Math.min(A[1], A[2] + D.slack))); g.closePath(); g.fill(); } }
  g.setLineDash([1, 3]); g.strokeStyle = rgba(P.riv, 0.6); g.lineWidth = 1.2; path(4); g.stroke(); g.setLineDash([]);
  [[3, P.ctrl, 1.5], [2, P.safe, 1.9], [1, P.cap, 2.3]].forEach(function (L) { g.strokeStyle = rgba(L[1], 0.18); g.lineWidth = L[2] + 4; path(L[0]); g.stroke(); g.strokeStyle = L[1]; g.lineWidth = L[2]; path(L[0]); g.stroke(); });
  function mark(t, label, col, row) {
    if (tNow < t) return; var x = X(t);
    g.strokeStyle = rgba(col, 0.6); g.setLineDash([2, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(x + 0.5, pad.t); g.lineTo(x + 0.5, yb); g.stroke(); g.setLineDash([]);
    g.font = '600 10px ' + FONT_UI; var tw0 = g.measureText(label).width + 12, px = Math.min(x - tw0 - 4, x1 - tw0), py = pad.t + 14 + row * 22;
    g.fillStyle = rgba(P.panel, 0.92); g.strokeStyle = rgba(col, 0.5); g.beginPath(); if (g.roundRect) g.roundRect(px, py - 9, tw0, 18, 9); else g.rect(px, py - 9, tw0, 18); g.fill(); g.stroke();
    g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(label, px + 6, py + 0.5);
  }
  mark(D.takeoffAt, 'Self-improvement ' + D.takeoffDate, P.sec, 0); mark(D.lostAt, 'Control lost ' + D.lostDate, P.bad, 1);
  [[1, P.cap], [2, P.safe], [3, P.ctrl]].forEach(function (L) { if (head[L[0]] == null) return; g.fillStyle = rgba(L[1], 0.2); g.beginPath(); g.arc(X(head[0]), Y(head[L[0]]), 6.5, 0, 7); g.fill(); g.fillStyle = L[1]; g.beginPath(); g.arc(X(head[0]), Y(head[L[0]]), 3, 0, 7); g.fill(); });
}
function startSpecimen() {
  var cv = $('land-spec'); if (!cv || !cv.clientWidth) return;
  if (specAnim) cancelAnimationFrame(specAnim);
  var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (rm) { drawSpecimen(cv, 1); return; }
  var t0 = performance.now(), dur = 3200;
  (function step(now) { var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 2.2); drawSpecimen(cv, Math.max(0.02, e)); if (k < 1) specAnim = requestAnimationFrame(step); else specAnim = null; })(t0);
}
window.addEventListener('resize', function () { var el = $('landing'); if (el && !el.hidden && !specAnim) drawSpecimen($('land-spec'), 1); });
function bindLanding() {
  var start = $('land-start'), resume = $('land-resume'), ass = $('land-assumptions');
  if (start) start.addEventListener('click', function () {
    var seed = qs.get('seed') && (qs.has('end') || qs.get('from') === 'share') ? +qs.get('seed') : seedArg();
    newRun(landMods(), seed);
  });
  if (resume) resume.addEventListener('click', function () { hideLanding(); paused = false; renderTop(); save(); });
  if (ass) ass.addEventListener('click', function () { showAssumptions(); });
}

function endingsHtml() {
  var order = ['flourish', 'treaty', 'sidelined', 'takeover', 'extinction', 'escape', 'rival', 'backlash', 'runway', 'stall', 'misuse', 'capture', 'disempower'];
  var found = opts.foundEnds || {};
  var n = order.filter(function (id) { return found[id]; }).length;
  var h = '<div class="kick" style="margin-top:14px">Endings <span class="sub">' + n + ' of ' + order.length + ' reached</span></div>';
  h += '<p class="sub">These are the ways a run can end in this model. The list is a record, not a score.</p>';
  h += '<ul class="endings-list">';
  order.forEach(function (id) {
    var meta = (S.END_META && S.END_META[id]) || {};
    var en = S.ENDINGS[id] || {};
    var hint = meta.hint || '';
    var foundTx = meta.found || hint;
    if (found[id]) h += '<li class="found"><span class="end-tag">Reached</span><b>' + esc(en.title || meta.title || id) + '</b><span>' + esc(foundTx) + '</span></li>';
    else h += '<li class="unfound"><span class="end-tag">Not yet reached</span><b class="end-blank">——</b><span>' + esc(hint) + '</span></li>';
  });
  return h + '</ul>';
}
function showMenu() {
  var h = '<div class="menu-head"><div><div class="kick">Menu</div><h3>Takeoff</h3></div><button type="button" class="menu-x" data-act="close" aria-label="Close menu">×</button></div>';
  h += '<label class="setting"><input type="checkbox" id="opt-ap"' + (opts.autopause ? ' checked' : '') + '> Pause when a decision arrives</label>';
  h += '<label class="setting"><input type="checkbox" id="opt-snd"' + (snd.on ? ' checked' : '') + '> Sound</label>';
  h += endingsHtml();
  h += '<div class="menu-notes"><div class="kick" style="margin-top:14px">Notes</div><p class="sub">A searchable glossary, plus the explainers and programs you have unlocked. Lab names are fictional; the history and research they reference is real.</p>';
  h += '<div class="land-terms menu-terms" role="group" aria-label="Terms you\'ll hear"><div class="lt-k" aria-hidden="true">Terms you\'ll hear</div><div class="lt-row">' + [['agi', 'AGI'], ['asi', 'ASI'], ['rsi', 'RSI'], ['xrisk', 'X-risk'], ['lossctl', 'Loss of control']].map(function (t) { return '<button type="button" class="lt" data-term="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>';
  h += '<div class="menu-search"><input id="qnotes" type="search" placeholder="Search notes" aria-label="Search notes" /></div>';
  h += '<div class="note-list" id="notelist">' + notesHtml('') + '</div></div>';
  h += '<div class="foot">' + (s.ended ? '<button class="tb" data-act="debrief">Debrief</button>' : '') + (s.ended ? '' : '<button class="tb" data-act="tour">Show the tour again</button>') + '<button class="tb" data-act="assumptions">How this model works</button><button class="tb" data-act="new">New run</button></div>';
  openModal(h, 'menu-card');
  var q = $('qnotes'); if (q) q.addEventListener('input', function () { $('notelist').innerHTML = notesHtml(q.value); });
}
function notesHtml(q) {
  q = (q || '').trim().toLowerCase();
  var items = [];
  (S.glossary() || []).forEach(function (g) { items.push({ theme: g.theme, t: g.t, b: g.b, src: 'glossary', reads: S.glossReads ? S.glossReads(g.id) : [] }); });
  Object.keys(S.CARDS).forEach(function (k) { if (ui.seen[k] && S.CARDS[k]) items.push({ theme: 'Unlocked', t: S.CARDS[k].t, b: S.CARDS[k].b, src: 'run', reads: S.glossReads ? S.glossReads(k) : [] }); });
  S.PROJECTS.forEach(function (pr) { if (S.has(s, pr.id)) items.push({ theme: 'Programs', t: pr.name, b: pr.card, src: 'run', reads: S.progReads ? S.progReads(pr.id) : [] }); });
  var seen = {};
  items = items.filter(function (it) {
    var k = it.t;
    if (seen[k]) return false; seen[k] = 1;
    if (!q) return true;
    return (it.t + ' ' + it.b + ' ' + it.theme).toLowerCase().indexOf(q) >= 0;
  });
  var order = ['Foundations', 'Capability', 'Alignment', 'Security', 'Policy', 'Economy', 'Unlocked', 'Programs'];
  items.sort(function (a, b) { return order.indexOf(a.theme) - order.indexOf(b.theme) || a.t.localeCompare(b.t); });
  if (!items.length) return '<div class="sub">Nothing matches.</div>';
  var h = '', th = '';
  items.forEach(function (it) {
    if (it.theme !== th) { th = it.theme; h += '<div class="theme">' + esc(th) + '</div>'; }
    h += '<div class="n"><b>' + esc(it.t) + '</b><span>' + esc(it.b) + '</span>' + (it.reads && it.reads.length ? '<div class="cite-inline">' + citesHtml(it.reads) + '</div>' : '') + '</div>';
  });
  return h;
}
function confirmNew() {
  openModal('<div class="kick">New run</div><h3>Start over?</h3>' + (s.ended ? '' : '<p>Your current run will be lost.</p>') + modsHtml() + '<div class="foot"><button class="tb" data-act="close">Cancel</button><button class="primary" data-act="reallynew">Start a new run</button></div>');
}
// v21: a calm, nonpartisan note on where people have a say outside any lab
function civicHtml() {
  var C = S.CIVIC; if (!C) return '';
  var ints = (s.stats.ints || []).filter(function (x) { return x.k === 'measure' || x.k === 'hearing' || x.k === 'moratorium'; }).length;
  return '<section class="civic" id="civic" aria-labelledby="civic-h"><h4 class="kick" id="civic-h">Where you have a say</h4><p>' + esc(C.lead) + (ints ? ' In this run, ' + ints + (ints === 1 ? ' outside intervention' : ' outside interventions') + ' — hearings, moratoria and enacted rules — bent the curve.' : '') + '</p><ul>' +
    C.steps.map(function (x) { return '<li><b>' + esc(x.k) + '.</b> ' + esc(x.t) + '</li>'; }).join('') + '</ul><p class="sub">' + esc(C.foot) + '</p></section>';
}
function showEnd() {
  var en = S.ENDINGS[s.ended.id], d = S.debrief(s);
  var title = en.title, tone = en.tone;
  if (s.ended.id === 'rival') { title = s.flags.winner + ' got there first'; tone = s.flags.rivalOk ? 'mid' : 'bad'; }
  var played = Math.round((s.playMs || 0) / 60000), wi = S.whatIf(s), epi = S.epilogue(s), par = S.realParallel(s);
  var h = '<div class="kick">Ending · ' + S.dateStr(s.ended.t) + ' · ' + esc((S.DOCTRINES[docId()] || {}).name || '') + '</div><h3>' + esc(title) + '</h3>';
  if (s.ended.id === 'rival' && !s.flags.rivalOk && s.flags.rivalTier) h += '<p class="end-tier tier-' + s.flags.rivalTier + '">Outcome · ' + esc(S.TIER_NAME[s.flags.rivalTier]) + '</p>';
  if (s.ended.id === 'escape' && s.flags.escapeTier) h += '<p class="end-tier tier-' + s.flags.escapeTier + '">Outcome · ' + esc(S.TIER_NAME[s.flags.escapeTier]) + '</p>';
  var reason = S.endReason ? S.endReason(s) : null;
  if (reason && reason.condition) {
    h += '<div class="why-end"><div class="kick">Why the run ended</div><p class="why-cond">' + esc(reason.condition) + '</p>';
    if (d.why && d.why.length) h += '<p class="why-lead">' + esc(d.why[0]) + '</p>';
    if (reason.stats && reason.stats.length) {
      h += '<div class="why-stats">';
      reason.stats.forEach(function (row) { h += '<div>' + esc(row.k) + '<b class="num">' + esc(row.v) + '</b></div>'; });
      h += '</div>';
    }
    h += '</div>';
  }
  h += '<p class="epilogue">' + esc(epi || en.body) + '</p><canvas id="endchart"></canvas>';
  if (wi) h += '<div class="whatif"><b>What if</b>' + esc(wi) + '</div>';
  if (d.timeline && d.timeline.length) {
    h += '<div class="kick">Timeline</div><ol class="timeline">';
    d.timeline.forEach(function (e) { h += '<li><span class="tm num">' + esc(S.dateStr(e.t)) + '</span><span>' + esc(e.tx) + '</span></li>'; });
    h += '</ol>';
  }
  if (par) h += '<div class="parallel"><b>Real-world parallel</b>' + esc(par) + '</div>';
  var lostC = s.stats.lostAt != null && s.stats.lostC != null ? s.stats.lostC.toFixed(1) : '—';
  var tg = s.stats.lostAt != null && s.stats.trueGapAtLoss != null ? (S.fmtGap ? S.fmtGap(s.stats.trueGapAtLoss) : Number(s.stats.trueGapAtLoss).toFixed(2)) : '—';
  h += '<div class="stats"><div>Capability<b class="num">' + s.L.toFixed(1) + '</b></div><div>Alignment (measured)<b class="num">' + s.S.toFixed(1) + '</b></div><div>Control at loss<b class="num">' + lostC + '</b></div>' +
    '<div>True gap at loss<b class="num">' + tg + '</b></div><div>Peak measured gap<b class="num">' + s.stats.peakGap.toFixed(2) + '</b></div><div>Time played<b class="num">' + (played || '<1') + ' min</b></div></div>';
  h += '<div class="kick">Share this run</div><canvas id="sharecv" width="1200" height="630" aria-label="Run summary card"></canvas>';
  h += '<div class="share-row"><button class="tb" data-act="dlcard">Download card</button><button class="tb" data-act="copyend">Copy summary</button><button class="tb" data-act="copylink">Copy link</button></div>';
  if (d.why && d.why.length > 1) {
    h += '<div class="kick">What drove it</div><ul>' + d.why.slice(1).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>';
  }
  if (s.stats.decisions.length) h += '<div class="kick">Your decisions</div><ul>' + s.stats.decisions.map(function (x) { return '<li><span class="sub num">' + S.dateStr(x.t) + '</span> ' + esc(x.title) + ': ' + esc(x.label) + (x.auto ? ' <span class="sub">(board)</span>' : '') + '</li>'; }).join('') + '</ul>';
  if (d.q.length) h += '<div class="kick">To think about</div><ul>' + d.q.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>';
  if (d.reading && d.reading.length) h += '<div class="kick">Further reading</div>' + citesHtml(d.reading);
  h += civicHtml();
  h += '<p class="sub">This is a model, not a forecast. Real outcomes depend on things nobody can simulate well; the point is the shape of the tradeoffs. Assumptions are in the menu.</p>';
  h += '<div class="kick">Next run</div>' + modsHtml();
  h += '<div class="foot"><button class="tb" data-act="close">Look around</button><button class="primary" data-act="reallynew">New run</button></div>';
  openModal(h, 'end-' + tone);
  requestAnimationFrame(function () { bindChartHover($('endchart'), true); drawChart($('endchart'), true); drawShare($('sharecv')); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if ($('sharecv')) drawShare($('sharecv')); if ($('endchart')) drawChart($('endchart'), true); });
}
$('veil').addEventListener('click', function (ev) {
  if (ev.target === $('veil')) { closeModal(); renderAll(true); return; }
  var b = ev.target.closest('button'); if (!b) return;
  snd.init();
  var a = b.dataset.act;
  if (a === 'close') { closeModal(); renderAll(true); }
  else if (a === 'new') confirmNew();
  else if (a === 'reallynew') newRun(readMods());
  else if (a === 'debrief') showEnd();
  else if (a === 'assumptions') showAssumptions();
  else if (a === 'tour') { closeModal(); renderAll(true); startTour(); }
  else if (a === 'copyend') copySummary();
  else if (a === 'copylink') copyShareLink();
  else if (a === 'dlcard') downloadCard();
});
$('veil').addEventListener('change', function (ev) {
  if (ev.target.id === 'opt-ap') { opts.autopause = ev.target.checked; saveOpts(); }
  if (ev.target.id === 'opt-snd') { snd.set(ev.target.checked); renderTop(); }
});

// ------------------------------------------------------------ controls
$('pause').onclick = function () { paused = !paused; renderTop(); };
$('speed').onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; speed = +b.dataset.s; renderTop(); };
$('snd').onclick = function () { snd.set(!snd.on); renderTop(); if (snd.on) snd.click(); };
$('menu').onclick = function () { showMenu(); };
$('ibadge').onclick = function () { showTab('inbox'); $('p-inbox').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
$('cskip').onclick = function () { finishCoach(); };
$('cok').onclick = function () { finishCoach(); };
if ($('coachcard-ok')) $('coachcard-ok').onclick = function () { finishCoach(); };
if ($('coachcard-skip')) $('coachcard-skip').onclick = function () { finishCoach(); };
function doHire() { if (S.hire(s)) { ui.didHire = true; snd.click(); renderAll(); } }
function doComp() { if (S.addCompute(s)) { ui.didComp = true; snd.click(); renderAll(); } }
$('hire').onclick = doHire;
$('comp').onclick = doComp;
function doDc() { if (S.buildDC(s)) { snd.buy(); toast('Datacenter under construction', S.siteOf(s).name + '. Online in ' + S.dcMonths(s) + ' months. Local acceptance ' + S.localAcceptance(s) + '.'); renderAll(); } }
$('dc').onclick = doDc;
$('dock').onclick = function (ev) { var b = ev.target.closest('[data-act]'); if (!b || b.disabled) return; if (b.dataset.act === 'hire') doHire(); if (b.dataset.act === 'comp') doComp(); if (b.dataset.act === 'dc') doDc(); };
$('nav').onclick = function (ev) { var b = ev.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); };
document.addEventListener('click', function (ev) {
  var f = ev.target.closest('[data-fold]'); if (!f || !f.classList.contains('fold')) return;
  ev.preventDefault(); ev.stopPropagation();
  var id = f.dataset.fold; ui.folded = ui.folded || {}; ui.folded[id] = !ui.folded[id]; if (id === 'news') ui.foldedNewsUser = 1; applyFolds(); save();
});
document.addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-ctl]'); if (!b || b.disabled) return;
  var id = b.dataset.ctl, ok = false, msg = '';
  if (id === 'tripwire') { ok = S.armTripwire(s); msg = 'Tripwire armed'; }
  else if (id === 'sandbox') { ok = S.armSandbox(s); msg = 'Sandbox in place'; }
  else if (id === 'kill') { var r = S.killSwitch(s); ok = !!r; msg = r === 'failed' ? 'The shutdown failed' : 'Kill switch triggered'; }
  if (ok) { snd.click(); toast(msg, ''); renderAll(true); save(); }
});
if ($('tick-toggle')) $('tick-toggle').onclick = function () { setTickOpen(!$('ticker').classList.contains('open')); };
document.addEventListener('keydown', function (e) {
  if (e.code === 'Escape' && !modal && $('ticker') && $('ticker').classList.contains('open')) { setTickOpen(false); var b = $('tick-toggle'); if (b) b.focus({ preventScroll: true }); }
});
document.addEventListener('toggle', function (e) {
  var d = e.target; if (!d || d.tagName !== 'DETAILS') return;
  var sm = d.querySelector('summary'); if (sm) sm.setAttribute('aria-expanded', d.open ? 'true' : 'false');
}, true);
$('alloc').oninput = function () { s.alloc = +this.value / 100; ui.moved = true; renderLab(); };
$('deploy').onclick = function (ev) {
  var b = ev.target.closest('button'); if (!b || b.disabled) return;
  var from = s.deploy, to = +b.dataset.d; if (from === to) return;
  var before = deploySnapshot();
  s.deploy = to; snd.click();
  var after = deploySnapshot();
  var names = ['Cautious', 'Standard', 'Aggressive'];
  toast('Deployment: ' + names[to], deployDeltaText(before, after), to === 0 ? 'good' : to === 2 ? 'warn' : '');
  renderLab(); save();
};
document.addEventListener('click', function (ev) {
  var o = ev.target.closest('#deplcmp .opt'); if (!o || o.disabled) return;
  ev.preventDefault(); ev.stopPropagation();
  var from = s.deploy, to = +o.dataset.d; if (from === to) return;
  if (s.forcedCautious > 0 || s.ended) return;
  var before = deploySnapshot();
  s.deploy = to; snd.click();
  var after = deploySnapshot();
  var names = ['Cautious', 'Standard', 'Aggressive'];
  toast('Deployment: ' + names[to], deployDeltaText(before, after), to === 0 ? 'good' : to === 2 ? 'warn' : '');
  renderLab(); save();
});
document.addEventListener('click', function (ev) {
  var b = ev.target.closest('#cutrow [data-act], #cutrow-k [data-act]'); if (!b || b.disabled) return;
  ev.preventDefault();
  if (b.dataset.act === 'layoff') {
    var r = S.layoff(s);
    if (r) { snd.click(); toast('Staff let go', Math.round(r.n) + ' researchers leave. Burn falls; research slows.', 'warn'); renderAll(true); save(); }
  } else if (b.dataset.act === 'release') {
    var k = S.releaseCompute(s);
    if (k) { snd.click(); toast('Compute released', 'Recovered ' + fm(k.refund) + '.', 'warn'); renderAll(true); save(); }
  }
});
$('hold').onclick = function () { s.hold = !s.hold; snd.click(); if (s.hold) S.pushNews(s, 'Your lab halts capability scaling, including AI-run research, to let alignment catch up.', 'react'); renderAll(); };
  if ($('align-toggle')) $('align-toggle').onclick = function () { var box = $('p-align'); box.classList.toggle('folded'); this.setAttribute('aria-expanded', box.classList.contains('folded') ? 'false' : 'true'); };
$('lobby').onclick = function () { if (S.lobby(s)) { snd.click(); renderAll(); } };
$('advocate').onclick = function () { if (S.advocate(s)) { snd.click(); renderAll(); } };
$('projects').addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-buy]');
  if (b) { var id = b.dataset.buy;
    var beforeL = (id === 'synthetic') ? S.rates(s).dL : null;
    if (S.buy(s, id)) {
      snd.buy(); var p = S.PBY[id];
      var sub = p.fx;
      if (id === 'synthetic' && beforeL != null) {
        var afterL = S.rates(s).dL;
        sub = 'Data wall lifted. Capability growth ' + (beforeL * 12).toFixed(2) + '/yr → ' + (afterL * 12).toFixed(2) + '/yr.';
      }
      toast('Funded: ' + p.name, sub, p.kind === 'safety' || id === 'synthetic' ? 'good' : '');
      if (id === 'autoresearch') addNote('rsi');
      renderAll(true); save();
    }
    return;
  }
  var n = ev.target.closest('[data-info]'); if (n) n.closest('.pj').classList.toggle('open');
});
function onInboxClick(ev) {
  var b = ev.target.closest('button'); if (!b) return; snd.init();
  if (b.dataset.opt != null) {
    var card = b.closest('.dec'); if (!card || card.classList.contains('wait')) return;
    var evId = card.dataset.id, beforeL = evId === 'data' ? S.rates(s).dL : null;
    if (S.choose(s, +b.dataset.opt, evId)) {
      snd.click();
      if (evId === 'data' && beforeL != null) {
        var afterL = S.rates(s).dL;
        if (s.flags.dataDeal) toast('Data wall lifted', 'Capability growth ' + (beforeL * 12).toFixed(2) + '/yr → ' + (afterL * 12).toFixed(2) + '/yr.', 'good');
        else toast('Data wall still in place', 'Growth stays at about +' + (afterL * 12).toFixed(2) + '/yr until you fund a synthetic data pipeline.');
      }
      renderAll(true); save();
    }
    return;
  }
  if (b.dataset.dismiss != null) { ui.notes = ui.notes.filter(function (n) { return n.id !== b.dataset.dismiss; }); renderInbox(true); save(); }
}
$('inbox').addEventListener('click', onInboxClick);
if ($('inbox-notes')) $('inbox-notes').addEventListener('click', onInboxClick);
document.addEventListener('keydown', function (e) {
  if (e.code === 'Escape' && modal) {
    e.preventDefault();
    if (ui && ui.termOpen) { e.stopImmediatePropagation(); closeTerm(true); return; }   // the first Escape closes an explainer opened from the menu
    var q = $('qnotes');
    if (q && q.value) { q.value = ''; if ($('notelist')) $('notelist').innerHTML = notesHtml(''); return; }
    closeModal(); renderAll(true); return;
  }
  if (e.code === 'Space' && !modal && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') { e.preventDefault(); paused = !paused; renderTop(); }
});
(function bindMenuSwipe() {
  var startY = null, startX = null;
  var veil = $('veil'); if (!veil) return;
  veil.addEventListener('touchstart', function (e) {
    if (!modal) return;
    var t = e.changedTouches[0]; startY = t.clientY; startX = t.clientX;
  }, { passive: true });
  veil.addEventListener('touchend', function (e) {
    if (!modal || startY == null) return;
    var t = e.changedTouches[0], dy = t.clientY - startY, dx = t.clientX - startX;
    startY = startX = null;
    if (dy > 70 && Math.abs(dy) > Math.abs(dx) * 1.2) { closeModal(); renderAll(true); }
  }, { passive: true });
})();
document.addEventListener('pointerdown', function () { snd.init(); }, { once: true });
if (DEV) { var seg = $('speed'); [50, 200].forEach(function (v) { var b = document.createElement('button'); b.dataset.s = v; b.textContent = v + '×'; seg.appendChild(b); }); }

// ------------------------------------------------------------ rendering
var ERA_COL = ['#8db4ff', '#8db4ff', '#9fc3ff', '#b9a6ff', '#e0a85a', '#e2706c'];
function renderTop() {
  $('date').textContent = S.dateStr(s.t);
  var ei = S.eraOf(s.L); var eraShort = { ml: 'ML', nn: 'Nets', llm: 'LLMs', agents: 'Agents', agi: 'AGI', asi: 'ASI' }; var eTxt = eraShort[S.ERAS[ei].id] || S.ERAS[ei].name; if ($('era').textContent !== eTxt) { $('era').textContent = eTxt; fitTop(); }
  $('pause').textContent = paused ? '▶' : '❚❚'; $('pause').classList.toggle('on', paused); $('pause').setAttribute('aria-pressed', paused ? 'true' : 'false');
  [].forEach.call($('speed').children, function (b) { var on = +b.dataset.s === speed; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', 'Speed ' + b.dataset.s + '×'); });
  $('snd').innerHTML = snd.on ? '<span aria-hidden="true">♪</span><span class="lb"> on</span>' : '<span aria-hidden="true">♪</span><span class="lb"> off</span>'; $('snd').setAttribute('aria-pressed', snd.on ? 'true' : 'false'); $('snd').setAttribute('aria-label', snd.on ? 'Sound on' : 'Sound off'); $('snd').style.opacity = snd.on ? 1 : 0.7; $('snd').classList.toggle('on', snd.on);
  var n = s.inbox.length; $('ibadge').textContent = n + (n === 1 ? ' decision' : ' decisions'); $('ibadge').classList.toggle('show', n > 0 && !s.ended); $('hdr').classList.toggle('has-inbox', n > 0 && !s.ended);
  applyFolds();
}
function showTab(tab) {
  tab = tab || 'lab';
  ui.tab = tab;
  document.body.setAttribute('data-tab', tab);
  if ($('nav')) [].forEach.call($('nav').querySelectorAll('[data-tab]'), function (b) { b.classList.toggle('on', b.dataset.tab === tab); });
  if (tab === 'world') setTimeout(function () { drawChart($('chart')); }, 40);
  syncScrollPad();
}
function applyFolds() {
  ui.folded = ui.folded || {};
  ['rivals', 'labor', 'news', 'agents'].forEach(function (id) {
    var el = $('p-' + id); if (!el) return;
    var on = !!ui.folded[id] && !el.closest('#world');   // v20: world readouts are tabs, so they never fold
    el.classList.toggle('is-fold', on);
    var b = el.querySelector('.fold'); if (b) b.setAttribute('aria-expanded', on ? 'false' : 'true');
  });
}
function gapState(g, sl) {
  var over = g - sl;
  if (over > 0.4) return { k: 'bad', w: 'well over the limit' };
  if (over > 0) return { k: 'bad', w: 'over the limit' };
  if (over > -0.15) return { k: 'warn', w: 'near the limit' };
  return { k: 'ok', w: 'under the limit' };
}
function ctrlShown() { return s.L >= 4.6 || S.control(s) < 9.5 || !!s.flags.controlLost || S.has(s, 'autoresearch'); }
function renderStatus() {
  if (!$('st-money')) return;
  var inc = S.income(s), out = S.burn(s), net = inc - out;
  var L = tw.L != null ? tw.L : s.L, Sv = tw.S != null ? tw.S : s.S, g = L - Sv, sl = S.slack(s), over = g - sl;
  $('st-money').textContent = fm(tw.money != null ? tw.money : s.money);
  var runway = net < 0 && s.money > 0 ? Math.floor(s.money / -net) : null;
  $('st-net').textContent = (net >= 0 ? '+' : '−') + fm(Math.abs(net)) + '/mo' + (runway != null ? ' · ' + (runway > 36 ? '3+ yrs' : runway + ' mo left') : '');
  $('st-net').style.color = net < 0 ? (runway != null && runway < 9 ? 'var(--bad)' : 'var(--warn)') : 'var(--mute)';
  $('st-L').textContent = L.toFixed(2);
  var ei = S.eraOf(s.L), nx = S.ERAS[ei + 1];
  if ($('st-Lnote')) $('st-Lnote').textContent = nx ? 'of 10 · next era at ' + nx.L : 'of 10 · last era';
  $('st-S').textContent = Sv.toFixed(2);
  if ($('st-Snote')) $('st-Snote').textContent = s.flags.controlLost ? 'as tested · true ' + S.trueS(s).toFixed(2) : 'of 10, as tested';
  renderAlignDetail();
  var C = S.control(s), cw = $('st-ctrlwrap');
  if (cw) {
    var show = ctrlShown();
    if (show && cw.hidden) { cw.hidden = false; cw.classList.add('reveal'); if (!ui.seen['jit-ctrl']) { ui.seen['jit-ctrl'] = 1; jit('ctrl0'); } }
    else if (!show) cw.hidden = true;
    $('st-C').textContent = C.toFixed(2);
    cw.classList.remove('warn', 'bad');
    if (C <= 2) cw.classList.add('bad');
    else if (C < 5) cw.classList.add('warn');
    $('st-ctrlnote').textContent = C >= 9 ? 'of 10 · near-total' : C >= 8 ? 'of 10 · starting to slip' : C >= 5 ? 'of 10 · eroding' : C > 2 ? 'of 10 · lost at 2' : 'lost';
  }
  var gs = gapState(g, sl);
  $('st-gap').textContent = (g >= 0 ? '+' : '') + g.toFixed(2);
  $('st-tol').textContent = 'limit ' + sl.toFixed(2) + (over > 0 ? ' · ' + over.toFixed(2) + ' over' : ' · ' + (-over).toFixed(2) + ' to spare');
  if ($('st-gapstate')) $('st-gapstate').textContent = gs.w.replace('well ', '').replace('under the limit', 'safe');
  var wrap = $('st-gapwrap'); wrap.classList.remove('ok', 'warn', 'bad'); wrap.classList.add(gs.k);
  var meter = $('st-meter'), maxv = Math.max(2, sl * 2.2, g + 0.4);
  meter.firstChild.style.width = Math.max(0, Math.min(100, (g / maxv) * 100)) + '%';
  meter.firstChild.style.background = over > 0 ? 'var(--bad)' : over > -0.15 ? 'var(--warn)' : 'var(--cap)';
  meter.lastChild.style.left = Math.min(98, (sl / maxv) * 100) + '%';
  if ($('termpop') && !$('termpop').hidden && ui.termOpen) { fillTerm(ui.termOpen); if (ui.termAnchor) placeTerm(ui.termAnchor); }
  var chip = $('takeoffchip');
  if (chip) {
    var taking = S.has(s, 'autoresearch') && !s.ended;
    chip.hidden = !taking;
    chip.classList.toggle('show', taking);
    chip.classList.toggle('lost', !!s.flags.controlLost);
    chip.textContent = s.flags.controlLost ? 'Control is gone' : s.hold || s.flags.killed ? 'Takeoff, held' : 'Takeoff has begun';
  }
}
// ------------------------------------------------------------ plain-language explainers for every readout
var TERMS = {
  // ---- readouts in the status bar
  severity: { t: 'What is at stake', b: 'Once control is lost, only the system\'s own goals protect people. If the true-gap test fails, how far it fails sets the outcome: up to 0.40 past the test, humanity is sidelined but survives; 0.40–1.20 past, a takeover that locks in; beyond 1.20, extinction.',
    good: 'Your whole estimate inside the test, so even the worst reading passes.',
    moves: 'Anything that lowers the true gap before control is lost: safety research, holding scaling, interpretability and oversight (which also narrow the estimate). After loss, nothing moves it.',
    extra: 'These bands are the model\'s assumptions, for exploring the tradeoffs. They are not a forecast.',
    now: function () { var R = S.sevRange(s); return 'Your estimate of the true gap: ' + R.lo.toFixed(2) + '–' + R.hi.toFixed(2) + ' against a test of ≤ ' + R.bar.toFixed(2) + '. It spans ' + tierSpan(R) + '. The true gap can sit outside the estimate.'; } },
  cash: { t: 'Cash', b: 'Money in the bank. Salaries and compute upkeep come out every month; grants and product sales come in.',
    can: 'Spend it on levers and programs. When money is tight, let staff go or release compute.',
    good: 'Positive monthly net, or at least several months of runway.',
    moves: 'Hiring and compute raise costs. Products and wider deployment raise income; grants grow with capability and your safety record. Overdrawn for nine months, the lab folds.',
    now: function () { var n = S.income(s) - S.burn(s); return 'Now: ' + fm(s.money) + ', ' + (n >= 0 ? '+' : '−') + fm(Math.abs(n)) + ' a month.'; } },
  capability: { t: 'Capability', b: 'How powerful your lab\'s best AI system is, on a 0–10 scale. Each era begins at a threshold; 10 is the end of the model.',
    can: 'Tilt the split toward capability, add staff and compute, and fund capability programs and breakthroughs.',
    good: 'Higher pays the bills and keeps you at the frontier — but it also widens the gap and wears down control.',
    moves: 'Research on the capability side of the split, staff, compute and capability programs, and later AI doing research itself. It stalls at 2, 4, 6 and 8 until you fund that era\'s breakthrough.',
    now: function () { var nx = S.ERAS[S.eraOf(s.L) + 1], g = S.gateCap(s); return 'Now: ' + s.L.toFixed(2) + (g < 99 && s.L >= g - 0.02 ? '. Stalled at ' + g.toFixed(1) + ' until you fund the breakthrough.' : nx ? '. Next era (' + nx.name + ') at ' + nx.L + '.' : '.'); } },
  alignment: { t: 'Alignment', b: 'How well your systems\' goals match what people intend, as your tests measure it (0–10). Tests can read higher than the truth.',
    can: 'Tilt the split toward safety and fund safety programs.',
    good: 'Higher, and kept close to capability.',
    moves: 'Research on the safety side of the split, and safety programs. Evaluations, interpretability, oversight and automated alignment make the measurement more trustworthy.',
    now: function () { return 'Now: ' + s.S.toFixed(2) + ' as tested.'; } },
  gap: { t: 'Gap', b: 'Capability minus measured alignment: how far power has run ahead of your ability to point it.',
    can: 'Tilt the split toward safety, hold scaling once it is offered, or fund evaluations and control protocols to raise the limit.',
    good: 'At or below the limit (the white mark on the bar).',
    moves: 'More safety research narrows it; more capability widens it. Funding evaluations (+0.25) and control protocols (+0.15) raises the limit.',
    extra: 'Over the limit, incidents grow more likely and containment tools fail more often. The limit is a working line; separately, the ending turns on the true gap at the moment control is lost.',
    now: function () { var g = s.L - s.S, sl = S.slack(s); return 'Now: gap ' + (g >= 0 ? '+' : '') + g.toFixed(2) + ', limit ' + sl.toFixed(2) + ' — ' + gapState(g, sl).w + '.'; } },
  control: { t: 'Control', b: 'How well people can still oversee, correct or stop the systems (0–10). It falls as capability grows, fastest once AI improves itself.',
    can: 'Fund evaluations, interpretability, oversight and control protocols; hold scaling; sandbox; deploy cautiously; push for a treaty.',
    good: 'Higher. At 2, control is lost and cannot come back.',
    moves: 'Capability pulls it down. Raising alignment does not restore it. Interpretability, oversight, control protocols, a sandbox, a hold, a treaty and cautious deployment each add a fixed margin (listed in the Takeoff panel); they slow the slide, they do not rewind it.',
    now: function () { return 'Now: ' + S.control(s).toFixed(2) + '.'; } },
  // ---- impact tiles
  sentiment: { t: 'Sentiment', b: 'How the public feels about AI, 0–100.',
    good: 'Above 45 (a treaty needs it). Below 12 for 14 months, emergency law shuts the labs down.',
    moves: 'Incidents, job losses and local fights over your sites push it down (a transition program halves the job effect). Useful products, published safety work, frameworks and incident disclosure rules lift it. Powerful systems make people uneasy. Lobbying lowers it for good.' },
  regulation: { t: 'Regulation', b: 'How tightly governments oversee frontier AI, 0–100.',
    can: 'Back binding rules or lobby against them, under Policy in Your levers.',
    good: 'Depends on your goal: it slows everyone\'s research and revenue a little, cuts incident risk, and a treaty needs at least 35.',
    moves: 'Rises when sentiment falls, as the frontier advances, and when local fights over your sites grow. Advocacy, frameworks, reporting rules and an enacted compute reporting threshold raise it; lobbying lowers it.' },
  record: { t: 'Safety record', b: 'Your credibility as a careful actor.',
    good: 'Higher helps treaty talks, and adds to your grants.',
    moves: 'Frameworks, reporting, publishing, disclosure, advocacy and a safety-weighted split raise it. Rushing evals and lobbying lower it.' },
  security: { t: 'Security', b: 'How hard your model weights are to steal, from Level 1 to Level 5.',
    good: 'Higher, from capability 4 on, when theft becomes possible.',
    moves: 'Security programs and decisions. A theft puts the Bloc program within 0.25 of your capability, and it cannot be recalled.' },
  incidents: { t: 'Incidents', b: 'Public failures of AI systems — yours or the field\'s.',
    good: 'Few. Each one hurts sentiment and pushes regulation up.',
    moves: 'From capability 5: more likely over the gap limit, with wider deployment, and in later eras. Evaluations and control protocols cut the risk; so does regulation.' },
  // ---- v19: panels
  levers: { t: 'Your levers', b: 'Every dial in your lab: staff, compute, power, the research split, deployment, policy and the treaty. The inbox and Programs are the other places you act.',
    can: 'Hire or let staff go, add or release compute, choose where to build datacenters, set the split, hold scaling, pick a deployment level, and back or lobby against named rules.',
    good: 'Spending that keeps you near the frontier without letting the gap run past the limit.',
    moves: 'Cash sets what you can afford. Levers open up as the run goes on: deployment with your first product or at capability 3, backing rules at 3, power and lobbying at 4, Hold once AI does research itself.' },
  lab: { t: 'Your lab', b: 'Cash, monthly net, runway, alignment in detail and research multipliers. A readout, not a control: it shows what your levers add up to.',
    good: 'A positive net, or runway well beyond your next program.',
    moves: 'Your levers, programs and decisions. Grants grow with capability and your safety record; sales grow with products and deployment.',
    now: function () { var n = S.income(s) - S.burn(s); return 'Now: ' + fm(s.money) + ', ' + (n >= 0 ? '+' : '−') + fm(Math.abs(n)) + ' a month.'; } },
  researchers: { t: 'Researchers', b: 'Your staff. They do the research on both sides of the split. Output grows with staff and compute together, with diminishing returns on each.',
    can: 'Hire a round (about a fifth more staff). When money is tight (overdrawn, losing money, or six months of runway or less), let a round go; leavers get some severance.',
    good: 'Enough staff to use your compute, at a payroll you can carry.',
    moves: 'Each hire adds salary every month, and salaries rise with capability. Hiring costs a quarter less while 55% or more of research goes to safety. Overdrawn, staff start to leave.',
    now: function () { return 'Now: ' + fmtN(s.R) + ' researchers' + (s.stats && s.stats.lastStaff != null ? ', ' + fm(s.stats.lastStaff) + ' a month in salaries' : '') + '.'; } },
  compute: { t: 'Compute', b: 'Chips for training and running models. Research scales with compute as well as staff. From capability 4, compute only counts if you have the power to run it.',
    can: 'Add a batch (about a quarter more). When money is tight, release one for about 40% of today\'s price.',
    good: 'Enough to keep your staff productive, inside your powered capacity.',
    moves: 'Chip prices halve every 30 months but rise with capability. Upkeep is a monthly cost. Export controls, a cloud partner and a fab deal change prices.',
    now: function () { return 'Now: ' + fmtN(s.K) + (s.cap != null ? ', ' + fmtN(Math.min(s.K, s.cap)) + ' powered' : '') + '.'; } },
  power: { t: 'Power and datacenters', b: 'From capability 4, compute needs power. Compute beyond your powered capacity sits idle. A datacenter adds about 40% more capacity once it is built.',
    can: 'Pick where the next site goes, then build, up to two at a time. A rural site takes about 6 months (3 with gas turbines, 9 with a nuclear deal, 4 abroad); a suburban site about a third less, a clean co-located site half again as long.',
    good: 'Powered capacity a step ahead of the compute you plan to add, with neighbors who will let you build the next one.',
    moves: 'Every new site adds local friction: 12 suburban, 7 rural, 2 clean co-located, more as your footprint grows, half as much abroad. Friction above 30 lowers sentiment and raises regulation. At 35 a local hearing lands in your inbox; at 70 local officials pause new permits for 8 months. Energy decisions still count: a clean power deal lifts sentiment a little, cheap power lowers it a little, and sites abroad weaken security.',
    now: function () { return s.cap == null ? 'Not needed yet. Power starts to matter at capability 4.' : 'Now: ' + fmtN(Math.min(s.K, s.cap)) + ' of ' + fmtN(s.cap) + ' powered' + (s.dcQ.length ? ', ' + s.dcQ.length + ' under construction' : '') + '.'; } },
  split: { t: 'Research split', b: 'How your researchers divide their time between capability (more powerful systems, more revenue) and safety (alignment). It is the main dial on the gap.',
    can: 'Drag the slider. Once AI does research itself, Hold stops capability work outright.',
    good: 'Enough capability to stay funded and near the frontier, enough safety to keep the gap under the limit.',
    moves: 'Piling onto capability has diminishing returns. Once AI improves AI, at least 70% of AI research goes to capability whatever you set (50% with control protocols). A safety-weighted split builds your safety record and makes hiring cheaper. The press notices big moves.',
    now: function () { var r = S.rates(s); return 'Now: ' + Math.round(s.alloc * 100) + '% capability. Capability +' + (r.dL * 12).toFixed(2) + '/yr, alignment +' + (r.dS * 12).toFixed(2) + '/yr.'; } },
  hold: { t: 'Hold scaling', b: 'Stops all capability work, including AI-run research. Staff and AI labor turn to safety while it holds.',
    can: 'Hold, and resume when you choose.',
    good: 'Holding while the gap is over the limit buys alignment time and slows the loss of control.',
    moves: 'While held: control +0.7, product revenue falls 40%, rivals push harder, and unused compute builds an overhang that makes training run hot when you resume.' },
  deployment: { t: 'Deployment', b: 'How widely you release what you build: Cautious, Standard or Aggressive.',
    can: 'Pick one. Each option lists its sales, net, and incident and misuse risk.',
    good: 'The revenue you need, at a risk you can carry.',
    moves: 'Wider release multiplies product sales (×0.5, ×1, ×1.7), incident risk (×0.6, ×1, ×1.5), misuse risk and the pace of automation. From capability 6, Cautious adds 0.2 to control and Aggressive takes 0.3 away.' },
  policy: { t: 'Policy', b: 'Your lab\'s public stance on binding rules for frontier AI, and the named measures being debated.',
    can: 'Pick a measure under All measures, then back binding rules (from capability 3) or lobby against them (from 4). Each can be used once every 12 months.',
    good: 'Depends on your plan: rules slow everyone and make a treaty possible; lobbying buys speed and costs trust.',
    moves: 'Backing rules: regulation +10 now and its long-run level +6, sentiment +2, safety record up, and +30 support for the measure in focus. Lobbying: regulation −12 now and its long-run level −12, sentiment −3 now and its long-run level −4, safety record −2, and −40 support for the measure in focus.' },
  measures: { t: 'Named measures', b: 'Five rules that enter the debate as the frontier advances. Each is proposed, then in committee at 35 support, and enacted at 100. One that sits near zero for a year is stalled.',
    can: 'Choose which measure your next push goes to. Backing rules adds 30 support; lobbying takes 40 away.',
    good: 'Depends on your plan. Enacted measures are permanent for the run, and most bind rivals as well as you.',
    moves: 'Support grows each month by a tenth of how far regulation sits above the measure\'s threshold, and shrinks when it sits below. Grid and water standards also gain from local friction. Thresholds: compute reporting 22, siting standards 28, pre-deployment evals 34, incident disclosure 30, training cap 58.',
    extra: 'Effects when enacted. Compute reporting: treaty odds +5 points, long-run regulation +2. Siting standards: new sites add 40% less friction and cost 6% more. Pre-deployment evals: your incident risk −15%, rival labs 3% slower. Incident disclosure: your incident risk −8%, long-run sentiment +2. Training cap: your capability research −10% and rival labs −12%, outside a treaty; the Bloc program is not bound.',
    now: function () { return 'Now: ' + S.polCount(s) + ' of 5 enacted.' + (S.polTarget(s) ? ' Next push: ' + S.MBY[S.polTarget(s)].name.toLowerCase() + '.' : ''); } },
  siting: { t: 'Where to build', b: 'Each new datacenter goes in one of three kinds of place. The choice trades build time and cost against how neighbors react.',
    can: 'Pick Suburban, Rural or Clean before you build. Sites already under way keep the choice they were built with.',
    good: 'Fast enough to keep compute powered, without spending down local acceptance you will need later.',
    moves: 'Suburban corridor: about a third faster, 10% cheaper, 12 friction a site. Rural or industrial grid: the standard build, 7 friction. Clean power, co-located: half again as slow, 30% dearer, 2 friction. A community fund cuts friction from later sites by 30%; siting standards by 40%.',
    extra: 'Drawn from real fights over data centers: rezoning beside Manassas battlefield in Prince William County, Virginia; noise rules in Chandler, Arizona; water and Project Blue in Tucson; farmland and Meta in Zeewolde; grid limits around Dublin. Sources are in How this model works.' },
  localacc: { t: 'Local acceptance', b: 'How willing the communities around your sites are to let you build more, 0–100. It is 100 minus local friction.',
    can: 'Build in quieter places, answer hearings with concessions, or back grid and water siting standards.',
    good: 'Above 65. Below that a local hearing lands in your inbox; below 30, local officials pause new permits for 8 months.',
    moves: 'Each new site lowers it; it recovers about one point a month. Below 70 it starts to pull sentiment down and regulation up. Pushing a site through with state preemption costs it 12 and can set off a moratorium.',
    now: function () { return 'Now: ' + S.localAcceptance(s) + (S.moratorium(s) ? ', with a moratorium on new sites for ' + Math.max(1, Math.ceil(s.flags.moratUntil - s.t)) + ' more months' : '') + '.'; } },
  interventions: { t: 'Outside interventions', b: 'Things the world does to the race that are not your decisions: enacted measures, local hearings and moratoria, summits and treaties.',
    good: 'A reminder that the curve is not a runaway train. Rules, permits and treaties bend it.',
    moves: 'Each shows on the chart as a small cyan mark on the time axis with a faint rule above it. Hover or tap near one to read it.' },
  treaty: { t: 'International treaty', b: 'A summit to cap frontier training for every lab. If a deal is reached, your growth falls to about 6% of the uncapped rate for 24 months; then you choose to hold, extend or lift.',
    can: 'Propose it in Programs once the requirements are met. The summit follows 3 months later.',
    good: 'Requirements met, verification in place, and odds high enough before you call it.',
    moves: 'Needs a published framework, reporting rules, a lab at capability 6+, sentiment 45+ and regulation 35+ (48 and 38 for a state program). Odds rise with your safety record, sentiment, disclosure and verification. Without verification, the Bloc program can slip the cap.' },
  aligndetail: { t: 'Alignment in detail', b: 'True alignment blends three facets: specification (the goals you wrote down), robustness (holding up under pressure) and honesty (not hiding what it does). Your tests report one number, which can read higher than the blend.',
    good: 'All three rising together. Honesty counts for more as capability grows.',
    moves: 'Different programs lift different facets: spec-gaming work lifts specification, robustness training lifts robustness, oversight and interpretability lift honesty. RLHF lifts the tested number more than it lifts honesty.' },
  takeoff: { t: 'Takeoff', b: 'Appears once AI improves AI. It shows control, the gap you can measure, the true-gap test taken at loss of control, and what is at stake if it fails.',
    can: 'Arm a tripwire, sandbox the system, or try a kill switch. Each costs money and can fail; failure odds rise with the gap and with capability.',
    good: 'Control above 2 for as long as possible, and your estimate of the true gap inside the test.',
    moves: 'Safety programs, a hold, a treaty and cautious deployment slow the slide. None of them rewinds it.' },
  chart: { t: 'The chart', b: 'Capability, measured alignment and control over time, with rivals behind them. The band is test uncertainty; the line is your gap limit; diamonds are your decisions; cyan marks are outside interventions.',
    good: 'Alignment tracking capability closely, inside the limit.',
    moves: 'You watch it here and steer it from your levers, programs and decisions.' },
  news: { t: 'News', b: 'What the world notices: your moves, rivals, incidents, policy and the economy.',
    good: 'Read it for early warnings. It is a record, not a control.',
    moves: 'Your levers and decisions often make the news; the press reacts when your split or deployment changes. Incidents and rivals arrive on their own.' },
  tiles: { t: 'Impact', b: 'Five readouts on the world around your lab: sentiment, regulation, your safety record, security and incidents. Each one opens its own explainer.',
    good: 'Sentiment and your record high enough for a treaty; incidents rare.',
    moves: 'They follow your choices with a lag, and the world moves them too. None of them is a control.' },
  rivals: { t: 'The race', b: 'Every lab\'s capability, yours included, with each rival\'s posture and its change over the past year.',
    good: 'Close enough not to be overtaken, without racing past your own alignment.',
    moves: 'Rivals speed up when they fall behind and when you hold. Publishing your research helps them. A treaty slows them; without verification, the Bloc program can slip the cap. A rival that reaches 10 first ends the run on its terms.' },
  labor: { t: 'Work automated', b: 'Share of tasks done by AI, by sector. Desk work goes first; physical work follows once robots ship.',
    good: 'Gains people can absorb. Fast job losses turn sentiment against AI, and sustained mass automation can end the run in backlash.',
    moves: 'Capability above 5.6, wider deployment and enterprise products speed it; regulation slows it a little. A transition fund halves its hit on sentiment.' },
  agents: { t: 'Agents at work', b: 'From capability 6, AI agents take actions on their own. This log shows what they are doing, including the odd things.',
    good: 'Few odd entries.',
    moves: 'Capability and deployment widen what agents do. Each agent incident wears control down a little.' },
  inbox: { t: 'Inbox', b: 'Decisions that need you, and briefings on what just changed.',
    can: 'Pick an option. You have 4 months; then the board takes the one marked board default.',
    good: 'Answer while you can. Some answers are only open to a lab that can afford them.',
    moves: 'Decisions arrive as the run unfolds; some depend on your earlier choices.' },
  programs: { t: 'Programs', b: 'Research, products, security and policy you fund once. Each one changes the run for good.',
    can: 'Fund any program you can afford once capability reaches its level. Capability stalls at 2, 4, 6 and 8 until you fund that era\'s breakthrough.',
    good: 'A mix: breakthroughs to keep moving, safety programs to keep the gap in check.',
    moves: 'Later programs cost more. Some need others first. A second treaty proposal costs double.' },
  // ---- v19: terms you'll hear (open questions, not verdicts)
  agi: { t: 'AGI', b: 'Artificial general intelligence: a system that can do most of the cognitive work people do, including AI research itself. In this model it is the era from capability 8.',
    open: 'Is it one threshold or a blur of uneven skills? Those who expect it soon may underrate what is still missing; those who doubt it may underrate how fast missing pieces have arrived.',
    extra: 'The model assumes AGI is reachable on this path. That is a position in a live debate, explored here, not forecast.' },
  asi: { t: 'ASI', b: 'Artificial superintelligence: systems far more capable than people at nearly everything, including improving themselves. Here it is capability 10, the end of the model.',
    open: 'Does capability keep compounding past human level, or meet hard limits? Those who expect a ceiling may underrate self-improvement; those who expect a sudden leap may underrate the friction of the physical world.',
    extra: 'This model treats loss of control as likely by this point. That is an exploration, not a forecast.' },
  rsi: { t: 'RSI: recursive self-improvement', b: 'AI doing the research that makes the next AI better, so progress feeds on itself. Here it begins when you fund the Automated AI researcher; from then on, at least 70% of that AI research goes to capability (50% with control protocols).',
    open: 'How fast does it compound, and can people stay in the loop? Some may overrate how smoothly it scales; others may underrate how quickly oversight falls behind.',
    extra: 'Each run draws a slow, middle or fast takeoff. The draw is part of the exploration, not a forecast.' },
  xrisk: { t: 'X-risk: existential risk', b: 'The risk of an outcome that ends humanity, or removes its say over the future for good. In this model, extinction is one possible ending.',
    open: 'How likely is it, and through what path? Those who dismiss it may underrate how hard it is to correct a more capable system; those who focus on it alone may underrate nearer harms such as misuse and job loss.',
    extra: 'The odds in this model come from its assumptions. They are for exploring tradeoffs, not a forecast.' },
  lossctl: { t: 'Loss of control', b: 'The point where people can no longer reliably oversee, correct or stop an AI system. Here it happens when control falls to 2, and it does not come back. From then on, only the system\'s own alignment decides what happens.',
    open: 'Is it a moment or a slow drift, and would anyone notice? Some may overrate how long people stay in the loop; others may underrate what monitoring and control methods can still do.',
    extra: 'In this model, how far the true gap misses the test at that moment sets the outcome: sidelined, takeover or extinction. An exploration, not a forecast.' }
};
function fillTerm(id) {
  var d = TERMS[id], el = $('termpop'); if (!d || !el) return;
  var dl = (d.can ? '<dt>You can</dt><dd>' + esc(d.can) + '</dd>' : '') + (d.good ? '<dt>Good</dt><dd>' + esc(d.good) + '</dd>' : '') + (d.moves ? '<dt>Moves it</dt><dd>' + esc(d.moves) + '</dd>' : '');
  var h = '<h4>' + esc(d.t) + '</h4><p>' + esc(d.b) + '</p>' + (dl ? '<dl>' + dl + '</dl>' : '') + (d.open ? '<p class="openq"><b>Open question</b>' + esc(d.open) + '</p>' : '') + (d.extra ? '<p class="tx">' + esc(d.extra) + '</p>' : '') + (d.now && s && !document.body.classList.contains('land-on') ? '<div class="now">' + esc(d.now()) + '</div>' : '');
  if (el.innerHTML !== h) el.innerHTML = h;
}
function termAvoidRects() {
  var out = [];
  ['coachcard', 'brief', 'coach'].forEach(function (id) {
    var n = $(id); if (!n || n.hidden) return;
    if (n.getClientRects && !n.getClientRects().length) return;
    var cs = window.getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
    out.push(n.getBoundingClientRect());
  });
  return out;
}
function termHits(left, top, w, h, boxes) {
  var r = { left: left, top: top, right: left + w, bottom: top + h };
  for (var i = 0; i < boxes.length; i++) {
    var b = boxes[i];
    if (!(r.right <= b.left + 2 || r.left >= b.right - 2 || r.bottom <= b.top + 2 || r.top >= b.bottom - 2)) return true;
  }
  return false;
}
// v18.2: keep the explainer inside the visible area, clear of the notch and the home indicator
function safeInsets() {
  var p = $('sa-probe'); if (!p) { p = document.createElement('div'); p.id = 'sa-probe'; p.setAttribute('aria-hidden', 'true');  document.body.appendChild(p); }
  var c = getComputedStyle(p); return { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 };
}
var placeAgain = 0;
function placeTerm(anchor) {
  placeTerm1(anchor);
  // settle: content and scroll can still shift by a frame, so place once more after paint
  if (!placeAgain) placeAgain = requestAnimationFrame(function () { placeAgain = 0; if (ui && ui.termOpen && ui.termAnchor === anchor) placeTerm1(anchor); });
}
function placeTerm1(anchor) {
  placeTerm0(anchor);
  var el = $('termpop'); if (!el || el.hidden) return;
  var I = safeInsets(), pad = 8, vh = window.innerHeight, vw = document.documentElement.clientWidth;
  var lo = I.t + pad, hi = vh - I.b - pad;
  el.style.maxHeight = Math.max(120, hi - lo) + 'px';
  var r = el.getBoundingClientRect();
  if (r.bottom > hi) el.style.top = Math.round(Math.max(lo, hi - r.height)) + 'px';
  else if (r.top < lo) el.style.top = Math.round(lo) + 'px';
  r = el.getBoundingClientRect();
  if (r.right > vw - I.r - pad) el.style.left = Math.round(Math.max(I.l + pad, vw - I.r - pad - r.width)) + 'px';
  if (r.left < I.l + pad - 0.5) el.style.left = Math.round(I.l + pad) + 'px';
}
function placeTerm0(anchor) {
  var el = $('termpop'); if (!el || el.hidden || !anchor) return;
  var pad = 8, phone = window.innerWidth <= 760;
  var vw = window.innerWidth, vh = window.innerHeight;
  var r = anchor.getBoundingClientRect();
  if (phone) {
    el.style.left = '';
    el.style.width = '';
    var ph = el.getBoundingClientRect().height || 160, below = r.bottom + 6, above = r.top - ph - 6;
    var t = below + ph <= vh - pad ? below : above >= pad ? above : Math.max(pad, vh - ph - pad);
    el.style.top = Math.round(t) + 'px';
    return;
  }
  var w = Math.min(vh <= 720 ? 360 : 340, vw - pad * 2);
  el.style.width = w + 'px';
  var h = el.getBoundingClientRect().height || 200;
  var boxes = termAvoidRects();
  function clampL(x) { return Math.max(pad, Math.min(vw - w - pad, x)); }
  function inView(top) { return top >= pad && top + h <= vh - pad; }
  var cands = [];
  cands.push({ l: clampL(r.left), t: r.bottom + 6 });
  cands.push({ l: clampL(r.left), t: r.top - h - 6 });
  cands.push({ l: clampL(r.right - w), t: r.bottom + 6 });
  boxes.forEach(function (b) {
    cands.push({ l: clampL(r.left), t: b.bottom + 8 });
    cands.push({ l: clampL(b.right + 8), t: Math.max(pad, b.top) });
    cands.push({ l: clampL(b.left - w - 8), t: Math.max(pad, b.top) });
  });
  var left = clampL(r.left), top = r.bottom + 6, found = false;
  for (var i = 0; i < cands.length; i++) {
    var L = clampL(cands[i].l), T = cands[i].t;
    if (!inView(T)) continue;
    if (termHits(L, T, w, h, boxes)) continue;
    left = L; top = T; found = true; break;
  }
  if (!found) {
    top = Math.max(pad, Math.min(vh - h - pad, r.bottom + 6));
    if (termHits(left, top, w, h, boxes) && boxes.length) {
      top = Math.max(pad, Math.min(vh - h - pad, boxes[0].bottom + 8));
    }
  }
  el.style.left = Math.round(left) + 'px';
  el.style.top = Math.round(top) + 'px';
}
// v19: a click, tap, Enter or Space pins the explainer; on a fine pointer, 300ms of hover opens it and leaving closes it unless pinned
function openTerm(id, anchor, how) {
  var el = $('termpop'); if (!el || !TERMS[id]) return;
  if (el.parentNode !== document.body) document.body.appendChild(el);
  clearTimeout(termHoverT); clearTimeout(termLeaveT);
  if (ui.termOpen === id && ui.termAnchor === anchor && !el.hidden) {
    if (how === 'hover') return;
    if (!ui.termPinned) { ui.termPinned = true; return; }
    return closeTerm();
  }
  if (ui.termAnchor && ui.termAnchor.classList) ui.termAnchor.classList.remove('on');
  ui.termOpen = id; ui.termAnchor = anchor; ui.termPinned = how !== 'hover'; fillTerm(id); el.hidden = false; termY = window.scrollY;
  if (anchor && anchor.classList) anchor.classList.add('on');
  el.setAttribute('aria-label', 'Explainer: ' + TERMS[id].t);
  el.classList.toggle('over', !!(anchor && anchor.closest && anchor.closest('#veil')));   // above the menu when opened from it
  placeTerm(anchor);
}
var termY = 0, termHoverT = 0, termLeaveT = 0, termHoverAt = 0;
function closeTerm(refocus) { clearTimeout(termHoverT); clearTimeout(termLeaveT); var el = $('termpop'), a = ui && ui.termAnchor, was = el && !el.hidden; if (el) el.hidden = true; if (a && a.classList) a.classList.remove('on'); if (ui) { ui.termOpen = null; ui.termAnchor = null; ui.termPinned = false; } if (refocus && was && a && document.contains(a)) { try { a.focus({ preventScroll: true }); } catch (e) {} } }
var hoverFine = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
document.addEventListener('pointerover', function (e) {
  if (!hoverFine || !hoverFine.matches || e.pointerType !== 'mouse' || !ui || !e.target.closest) return;
  if (e.target.closest('#termpop')) { clearTimeout(termLeaveT); return; }
  var a = e.target.closest('[data-term]'); if (!a) return;
  if (ui.termOpen && ui.termAnchor === a) { clearTimeout(termLeaveT); return; }
  if (ui.termOpen && ui.termPinned) return;   // a pinned explainer stays until it is dismissed
  clearTimeout(termHoverT);
  // 300ms from cold; once an explainer is open (or just closed), the next one follows the pointer quickly
  var warm = (ui.termOpen && !ui.termPinned) || Date.now() - termHoverAt < 400;
  termHoverT = setTimeout(function () { if (document.contains(a) && a.matches(':hover') && !(ui.termOpen && ui.termPinned)) openTerm(a.getAttribute('data-term'), a, 'hover'); }, warm ? 90 : 300);
});
document.addEventListener('pointerout', function (e) {
  if (e.pointerType !== 'mouse' || !ui || !e.target.closest) return;
  var a = e.target.closest('[data-term], #termpop'); if (!a) return;
  var to = e.relatedTarget; if (to && a.contains(to)) return;
  if (a.matches('[data-term]')) clearTimeout(termHoverT);
  if (!ui.termOpen || ui.termPinned) return;
  if (to && to.closest && (to.closest('#termpop') || to === ui.termAnchor || (ui.termAnchor && ui.termAnchor.contains(to)))) return;
  clearTimeout(termLeaveT);
  termLeaveT = setTimeout(function () { if (ui.termOpen && !ui.termPinned) { closeTerm(); termHoverAt = Date.now(); } }, 160);
});
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-term]');
  if (a) { e.preventDefault(); openTerm(a.getAttribute('data-term'), a); return; }
  if (!(e.target.closest && e.target.closest('#termpop'))) closeTerm();
});
// iOS sends no click for taps on plain text or empty space, so close the explainer on the pointer press too
document.addEventListener('pointerdown', function (e) {
  if (!ui || !ui.termOpen || !e.target.closest) return;
  if (e.target.closest('#termpop') || e.target.closest('[data-term]')) return;
  closeTerm();
}, true);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeTerm(true); });
// v18.2: div-based buttons (tiles, takeoff rows, the inbox badge) answer Enter and Space like real buttons
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  var b = e.target; if (!b || !b.matches || !b.matches('[role=button]:not(button):not(a)')) return;
  e.preventDefault(); b.click();
});
window.addEventListener('scroll', function () { if (ui && ui.termOpen && Math.abs(window.scrollY - termY) > 24) closeTerm(); }, { passive: true });
window.addEventListener('resize', function () { if (ui && ui.termOpen && ui.termAnchor) placeTerm(ui.termAnchor); });
var briefQ = [];
function jit(id) {
  var c = S.CARDS[id]; if (!c) return;
  addNote(id);
  if (briefQ.some(function (x) { return x.id === id; })) { renderBrief(); return; }
  var first = c.b.split(/(?<=\.)\s/)[0];
  briefQ.push({ id: id, t: c.t, b: first + ' More in your inbox.' });
  renderBrief();
}
function renderBrief() {
  var el = $('brief'); if (!el) return;
  if (!briefQ.length) { el.hidden = true; el.innerHTML = ''; if (ui && ui.termOpen && ui.termAnchor) placeTerm(ui.termAnchor); return; }
  var it = briefQ[0], n = briefQ.length;
  var btn = n > 1 ? 'Next' : 'Got it';
  var st = n > 1 ? ('1 of ' + n) : 'A note';
  el.hidden = false;
  el.innerHTML = '<div class="kick" id="brief-st">' + esc(st) + '</div><p><b>' + esc(it.t) + '</b> ' + esc(it.b) + '</p><div class="foot"><button type="button" class="tb ok" id="brief-ok">' + btn + '</button></div>';
  var ok = $('brief-ok');
  if (ok) ok.onclick = function (e) { e.preventDefault(); e.stopPropagation(); briefQ.shift(); renderBrief(); };
  if (ui && ui.termOpen && ui.termAnchor) placeTerm(ui.termAnchor);
}
function renderAlignDetail() {
  var box = $('p-align'); if (box) box.style.display = 'none';
  var strip = $('align-strip'); if (strip) { strip.hidden = true; strip.classList.remove('show'); }
  renderWorldHint();
}
function Svish(meas, tru) { return meas > tru + 0.15; }
function takeoffHintText() {
  if (!s.world) return '';
  var rev = s.world.revealed || 0;
  if (rev < 1 && s.L < 4.6) return '';
  var kind = s.world.takeoff === 'mid' ? 'medium' : s.world.takeoff;
  if (rev >= 2 || s.L >= 7.4 || S.has(s, 'autoresearch')) return 'This run looks like a ' + kind + ' takeoff — a draw in this model, not a forecast.';
  return 'Takeoff, in this run, is still hard to read. Signs so far are only hints.';
}
function renderWorldHint() {
  var el = $('worldhint');
  if (!el) return;
  var txt = takeoffHintText();
  // Once the takeoff panel is up, the same line lives there — don't repeat it here.
  if (!txt || (S.has(s, 'autoresearch') && !s.ended)) { el.style.display = 'none'; return; }
  el.style.display = '';
  el.textContent = txt;
}
function renderOverhang() {
  var el = $('overhang');
  if (!el) return;
  var paused = !!(s.hold || s.treaty);
  var boost = (s.flags.overhangBoost || 0) > 0 && (!s.flags.overhangUntil || s.t < s.flags.overhangUntil);
  if (paused && (s.overhang || 0) > 0.4) {
    el.style.display = '';
    el.textContent = 'A pause is stacking unused compute and algorithms. Training will run hot if it resumes.';
  } else if (boost) {
    el.style.display = '';
    el.textContent = 'Training is running hot off a pause — a compute overhang is being spent.';
  } else el.style.display = 'none';
}
function renderLabFlags() {
  var el = $('labflags');
  if (!el) return;
  var bits = [];
  if (s.flags.openFull) bits.push('Frontier weights are public');
  else if (s.flags.openRelease) bits.push('A lagged model is public');
  if (s.treaty) bits.push(S.has(s, 'verify') ? 'Treaty, with verification' : 'Treaty, inspections are thin');
  else if (s.flags.treatyCheat) bits.push('Treaty inspections never settled');
  if (s.flags.uni) bits.push('Academic partners: safety research ×1.1');
  el.textContent = bits.join(' · ');
}

function renderLab() {
  $('labname').textContent = labTitle();
  renderLabFlags(); renderOverhang(); renderWorldHint();
  var inc = S.income(s), out = S.burn(s), net = inc - out, revNow = S.revenue(s);
  if ($('money')) { $('money').textContent = fm(s.money); $('money').classList.toggle('badline', s.money < 0); }
  if ($('progcash')) $('progcash').textContent = fm(s.money);
  var bt = s.flags.bigtech ? inc - revNow - S.grant(s) : 0;
  var nh = '<b class="' + (net < 0 ? 'neg' : 'pos') + '">' + (net >= 0 ? '+' : '−') + fm(Math.abs(net)) + ' a month</b><span>' + (revNow > 0.005 ? 'Sales ' + fm(revNow) + ' + ' : '') + 'grants ' + fm(S.grant(s)) + (bt > 0.005 ? ' + partner ' + fm(bt) : '') + ' in · ' + fm(out) + ' out</span>';
  if ($('net').innerHTML !== nh) $('net').innerHTML = nh;
  var rw = '';
  if (s.money < 0) rw = '<div class="warnline badline">Overdrawn. Staff are leaving. ' + Math.max(0, Math.ceil(9 - s.broke)) + ' months before the lab folds.</div>';
  else if (net < 0) rw = '<div class="warnline">Runway: about ' + Math.max(0, Math.floor(s.money / -net)) + ' months at this burn.</div>';
  $('runway').innerHTML = rw;
  var cut = $('cutrow'), cutK = $('cutrow-k');
  if (cut) {
    var tight = S.canRestructure(s);
    var showCut = tight && !s.ended;
    [cut, cutK].forEach(function (c) { if (c && c.classList.contains('show') !== showCut) { c.classList.toggle('show', showCut); c.style.display = showCut ? 'flex' : 'none'; } });
    var lb = cut.querySelector('[data-act=layoff]'), rb = cutK && cutK.querySelector('[data-act=release]');
    if (lb) { lb.disabled = !tight || s.R <= 3 || !!s.ended; lb.classList.toggle('can', tight && s.R > 3 && !s.ended); }
    if (rb) { rb.disabled = !tight || s.K <= 2 || !!s.ended; rb.classList.toggle('can', tight && s.K > 2 && !s.ended); }
  }
  function setBuy(btn, costEl, cost, label) {
    if (costEl) costEl.textContent = label;
    if (!btn) return;
    var no = s.money < cost || !!s.ended;
    btn.disabled = no; btn.classList.toggle('can', !no);
  }
  var hLab = '+' + fmtN(S.hireBatch(s)) + ' for ' + fm(S.hireCost(s));
  var cLab = '+' + fmtN(S.computeBatch(s)) + ' for ' + fm(S.computeCost(s));
  setBuy($('hire'), $('hirec'), S.hireCost(s), hLab);
  setBuy($('comp'), $('compc'), S.computeCost(s), cLab);
  setBuy(document.querySelector('#dock [data-act=hire]'), $('hirec2'), S.hireCost(s), hLab);
  setBuy(document.querySelector('#dock [data-act=comp]'), $('compc2'), S.computeCost(s), cLab);
  var kw = []; if (s.flags.bigtech) kw.push('Cloud partner: cheaper compute, revenue share.'); if (s.flags.exportOnYou) kw.push('Export controls raise your chip prices.');
  if (s.cap != null && s.K > s.cap) kw.push(fmtN(s.K - s.cap) + ' compute idle for lack of power.');
  $('kwarn').textContent = kw.join(' '); $('kwarn').classList.toggle('badline', s.cap != null && s.K > s.cap);
  // power
  if (s.cap != null) {
    $('power').style.display = '';
    var pend = S.pendingCap(s), tot = s.cap + pend, used = Math.min(s.K, s.cap);
    $('pw').innerHTML = '<span class="pw-n num">' + fmtN(used) + ' / ' + fmtN(s.cap) + '</span><span class="pw-u">powered</span>';
    var bar = $('pwbar'); bar.firstChild.style.width = Math.min(100, used / Math.max(tot, s.K) * 100) + '%'; bar.firstChild.style.background = s.K > s.cap ? 'var(--bad)' : 'var(--cap)';
    bar.lastChild.style.left = (s.cap / Math.max(tot, s.K) * 100) + '%'; bar.lastChild.style.width = (pend / Math.max(tot, s.K) * 100) + '%';
    var c = S.dcCost(s), q = s.dcQ.length, mor = S.moratorium(s), morLeft = mor ? Math.max(1, Math.ceil(s.flags.moratUntil - s.t)) : 0;
    var dcLab = mor ? 'moratorium · ' + morLeft + ' mo' : q >= 2 ? 'two sites under way' : '+' + fmtN(S.dcBatch(s)) + ' for ' + fm(c);
    var dockLab = mor ? 'moratorium' : q >= 2 ? '2 under way' : dcLab;
    setBuy($('dc'), $('dcc'), q >= 2 || mor ? Infinity : c, dcLab);
    var dockDc = document.querySelector('#dock [data-act=dc]');
    setBuy(dockDc, $('dcc2'), q >= 2 || mor ? Infinity : c, dockLab);
    if (dockDc) { dockDc.hidden = false; }
    if ($('dock')) $('dock').classList.add('has-dc');
    var nx = s.dcQ.length ? Math.ceil(Math.min.apply(null, s.dcQ.map(function (d) { return d.at; })) - s.t) : null;
    var sites = S.dcCount(s);
    var siteTx = sites.owned + (sites.owned === 1 ? ' data center' : ' data centers');
    if (sites.building) siteTx += ' · ' + sites.building + ' under construction';
    if ($('dcsites')) $('dcsites').textContent = siteTx;
    $('pwnote').textContent = (nx != null ? '+' + fmtN(pend) + ' building, next site online in ' + nx + ' mo. ' : '') + ({ gas: 'Gas turbines: quick to build, dearer to run.', nuclear: 'Nuclear deal: slow to build, cheap to run.', abroad: 'Sites abroad: cheap power, weaker security.' }[s.energy] || 'Each site takes about ' + S.dcMonths(s) + ' months.');
    renderSiting(sites, nx);
  } else { $('power').style.display = 'none'; var dockDc0 = document.querySelector('#dock [data-act=dc]'); if (dockDc0) dockDc0.hidden = true; if ($('dock')) $('dock').classList.remove('has-dc'); }
  var a = Math.round(s.alloc * 100); if (+$('alloc').value !== a && document.activeElement !== $('alloc')) $('alloc').value = a;
  $('ac').textContent = a + '%'; $('as').textContent = (100 - a) + '%';
  var r = S.rates(s);
  var dg = (r.dL - r.dS) * 12, gNow = s.L - s.S, slNow = S.slack(s);
  var trend = Math.abs(dg) < 0.02 ? '<span class="tr-flat">Gap holding steady</span>' : dg > 0 ? '<span class="tr-up">Gap widening ' + dg.toFixed(2) + '/yr</span>' : '<span class="tr-down">Gap narrowing ' + (-dg).toFixed(2) + '/yr</span>';
  if (dg > 0.02 && gNow < slNow) { var mo = (slNow - gNow) / (dg / 12); if (mo < 60) trend += ' <span class="sub">· reaches the limit in about ' + Math.max(1, Math.round(mo)) + ' mo</span>'; }
  var halt = S.growthHaltReason(s);
  var rh = '<div class="rr"><span style="color:var(--cap)">Capability +' + (r.dL * 12).toFixed(2) + '/yr</span><span style="color:var(--safe)">Alignment +' + (r.dS * 12).toFixed(2) + '/yr</span></div><div class="rt">' + trend + '</div>' + (halt ? '<div class="sub">' + esc(halt) + '</div>' : '');
  if ($('rates').innerHTML !== rh) $('rates').innerHTML = rh;
  var fl = S.rsiFloor(s);
  if (S.has(s, 'autoresearch')) { $('rsi').style.display = ''; var rsiH = s.hold ? 'Scaling is held. Rivals are not holding.' : '<span class="inl" data-term="rsi" role="button" tabindex="0">Self-improvement</span>: at least ' + pct(fl) + ' of AI research goes to capability whatever you set.'; var rsiEl = $('rsi'); if (rsiEl._h !== rsiH) { rsiEl.innerHTML = rsiH; rsiEl._h = rsiH; } }
  else $('rsi').style.display = 'none';
  $('hold').style.display = S.has(s, 'autoresearch') ? '' : 'none'; $('hold').classList.toggle('on', !!s.hold); $('hold').textContent = s.hold ? 'Resume scaling' : 'Hold scaling'; if ($('hold-i')) $('hold-i').hidden = !S.has(s, 'autoresearch');
  renderMults(); renderWallNote(); renderDeployCompare(); renderTreatyBox();
  var dl = S.deployLevel(s);
  [].forEach.call($('deploy').children, function (b) { b.classList.toggle('on', +b.dataset.d === s.deploy); b.disabled = s.forcedCautious > 0; });
  // deplnote is set in renderDeployCompare so the figures stay consistent with the cards.
  $('polnote').textContent = s.L >= 3 ? (S.polTarget(s) ? 'Backing rules adds 30 support to the measure above; lobbying takes 40 away. Rules slow everyone domestic, you included, and make a treaty possible.' : 'Binding rules slow everyone domestic, you included. They also make a treaty possible.') : 'Opens up as the field grows.';
  var lc = 0.5 * S.E(s.L), lok = s.L >= 4 && (s.flags.lobbyAt == null || s.t - s.flags.lobbyAt >= 12);
  $('lobby').style.display = s.L >= 4 ? '' : 'none'; $('lobby').disabled = !lok || s.money < lc || !!s.ended;
  $('lobby').textContent = lok ? 'Lobby against rules (' + fm(lc) + ')' : 'Lobby again in ' + Math.ceil(12 - (s.t - s.flags.lobbyAt)) + ' mo';
  var ac = 0.3 * S.E(s.L), aok = s.L >= 3 && (s.flags.advAt == null || s.t - s.flags.advAt >= 12);
  $('advocate').style.display = s.L >= 3 ? '' : 'none'; $('advocate').disabled = !aok || s.money < ac || !!s.ended;
  $('advocate').textContent = aok ? 'Back binding rules (' + fm(ac) + ')' : 'Advocate again in ' + Math.ceil(12 - (s.t - s.flags.advAt)) + ' mo';
  renderPolicyBoard();
}
// ---- v21: siting and local acceptance, inside the Power lever
function renderSiting(sites, nx) {
  var seg = $('siting'); if (!seg) return;
  var cur = s.siting || 'rural', mor = S.moratorium(s);
  [].forEach.call(seg.querySelectorAll('[data-site]'), function (b) {
    var on = b.dataset.site === cur, m = S.SITING[b.dataset.site];
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    if (b.getAttribute('aria-checked') !== String(on)) b.setAttribute('aria-checked', String(on));
    var ti = on ? 0 : -1; if (b.tabIndex !== ti) b.tabIndex = ti;
    var sv = s.siting; s.siting = m.id; var mo = S.dcMonths(s), cst = S.dcCost(s); s.siting = sv;
    var tt = m.name + ': about ' + mo + ' months, ' + fm(cst) + ' a site. ' + m.note; if (b.title !== tt) b.title = tt;
    b.disabled = !!s.ended;
  });
  var acc = S.localAcceptance(s), lv = $('localv'), ls = $('localsub'), meta = $('localacc');
  setText(lv, 'Local ' + acc);
  setText(ls, mor ? 'moratorium · ' + Math.max(1, Math.ceil(s.flags.moratUntil - s.t)) + ' mo' : sites.owned + (sites.owned === 1 ? ' site' : ' sites') + ' · ' + S.dcMonths(s) + ' mo');
  if (ls) { var lt = sites.building ? sites.building + ' building now. ' : ''; lt += 'New sites take about ' + S.dcMonths(s) + ' months here.'; if (ls.title !== lt) ls.title = lt; }
  if (meta) { var bad = mor || (s.local || 0) >= S.HEAR_AT; meta.classList.toggle('warn', bad && !mor); meta.classList.toggle('bad', !!mor); setText($('localsr'), '. Local acceptance, out of 100' + (mor ? ', with a moratorium on new sites' : '') + '. About local acceptance'); }
}
function setSiting(id) { if (S.setSiting(s, id)) { snd.click(); renderAll(); } }
if ($('siting')) {
  $('siting').addEventListener('click', function (e) { var b = e.target.closest('[data-site]'); if (b && !b.disabled) setSiting(b.dataset.site); });
  $('siting').addEventListener('keydown', function (e) {
    var k = e.key, ord = S.SITING_ORDER, i = ord.indexOf(s.siting || 'rural'), j = -1;
    if (k === 'ArrowRight' || k === 'ArrowDown') j = (i + 1) % ord.length; else if (k === 'ArrowLeft' || k === 'ArrowUp') j = (i + ord.length - 1) % ord.length; else if (k === 'Home') j = 0; else if (k === 'End') j = ord.length - 1;
    if (j < 0) return; e.preventDefault(); setSiting(ord[j]); var nb = $('siting').querySelector('[data-site="' + ord[j] + '"]'); if (nb) nb.focus();
  });
}
// ---- v21: policy board of named measures, inside the Policy tab
var PM_ST = { later: 'Not yet', proposed: 'Proposed', committee: 'In committee', enacted: 'Enacted', stalled: 'Stalled' };
function renderPolicyBoard() {
  var box = $('polboard'); if (!box) return;
  var ms = S.measures(s), live = ms.filter(function (m) { return m.st !== 'later'; });
  var show = s.L >= 3 && live.length > 0; if (box.hidden !== !show) box.hidden = !show;
  if (!show) return;
  var tg = S.polTarget(s), m = tg ? S.MBY[tg] : null, cur = tg ? ms.filter(function (x) { return x.id === tg; })[0] : null;
  var h = '';
  if (cur) {
    var trend = cur.rate > 0.05 ? 'gaining ' + cur.rate.toFixed(1) + '/mo' : cur.rate < -0.05 ? 'losing ' + (-cur.rate).toFixed(1) + '/mo' : 'holding';
    h = '<div class="pm-name">' + esc(m.name) + '</div>' +
      '<div class="pm-bar" role="img" aria-label="Support ' + cur.p + ' of 100, ' + trend + '"><b style="width:' + cur.p + '%"></b><i style="left:' + S.POL_COMMITTEE + '%"></i></div>' +
      '<div class="pm-meta num">' + cur.p + '/100 · ' + trend + ' · passes with regulation above ' + m.need + '</div>' +
      '<p class="pm-fx">If enacted: ' + esc(m.fx) + '</p>' +
      '<p class="pm-who"><span>For: ' + esc(m.pro) + '.</span> <span>Against: ' + esc(m.con) + '.</span></p>';
  } else h = '';
  setText($('pm-k'), cur ? 'Next push' : 'All in play enacted');
  var pst = $('pm-st'); if (pst) { var stc = 'pm-st' + (cur ? ' st-' + cur.st : ''); if (pst.className !== stc) pst.className = stc; setText(pst, cur ? PM_ST[cur.st] : ''); pst.hidden = !cur; }
  var cb = $('pm-cur'); if (cb && cb._h !== h) { cb._h = h; cb.innerHTML = h; }
  var n = S.polCount(s);
  setText($('pm-sum'), n + ' of ' + live.length + ' enacted');
  var lh = ms.map(function (x) {
    var dis = x.st === 'later' || x.st === 'enacted' || !!s.ended;
    return '<li><button type="button" class="pm-row' + (x.focus ? ' on' : '') + '" data-pm="' + x.id + '" aria-pressed="' + (x.focus ? 'true' : 'false') + '"' + (dis ? ' disabled' : '') + '><span class="pm-rn">' + esc(x.name) + '</span><span class="pm-st st-' + x.st + '">' + (x.st === 'later' ? 'From ' + x.minF : PM_ST[x.st]) + '</span></button></li>';
  }).join('');
  var ul = $('pm-list'); if (ul && ul._h !== lh) { var had = document.activeElement && ul.contains(document.activeElement) ? document.activeElement.dataset.pm : null; ul._h = lh; ul.innerHTML = lh; if (had) { var fb = ul.querySelector('[data-pm="' + had + '"]'); if (fb && !fb.disabled) fb.focus(); } }
}
if ($('pm-list')) $('pm-list').addEventListener('click', function (e) { var b = e.target.closest('[data-pm]'); if (b && !b.disabled && S.setPolicyFocus(s, b.dataset.pm)) { snd.click(); renderAll(); } });
if ($('pm-all')) $('pm-all').addEventListener('toggle', function () { ui.pmOpen = $('pm-all').open; });
var lastMult = '';
function renderMults() {
  var cp = S.capParts(s), sp = S.safeParts(s), am = S.aiMult(s);
  function chips(a) { return a.map(function (x) { return '<span class="chip' + (x[1] < 1 ? ' neg' : '') + '">' + esc(x[0]) + ' ×' + x[1].toFixed(2).replace(/0$/, '') + '</span>'; }).join(''); }
  var sum = '<span class="mulab">Boosts</span><span class="mustat" style="color:var(--cap)">capability <b class="num">×' + S.capMult(s).toFixed(2) + '</b></span><span class="mustat" style="color:var(--safe)">safety <b class="num">×' + S.safeMult(s).toFixed(2) + '</b></span>' + (am > 0 ? '<span class="mustat" style="color:var(--sec)">AI <b class="num">+' + (am >= 10 ? Math.round(am) : am.toFixed(1)) + '×</b></span>' : '');
  var h = '<div class="mrow"><div class="lab"><span>Capability research</span><b class="num" style="color:var(--cap)">×' + S.capMult(s).toFixed(2) + '</b></div>' + (cp.length ? chips(cp) : '<span class="sub">Fund capability programs to multiply this.</span>') + '</div>';
  h += '<div class="mrow"><div class="lab"><span>Safety research</span><b class="num" style="color:var(--safe)">×' + S.safeMult(s).toFixed(2) + '</b></div>' + (sp.length ? chips(sp) : '<span class="sub">Fund safety programs to multiply this.</span>') + '</div>';
  if (am > 0) h += '<div class="mrow"><div class="lab"><span>AI research labor</span><b class="num" style="color:var(--sec)">+' + (am >= 10 ? Math.round(am) : am.toFixed(2)) + '× staff</b></div><span class="chip ai">' + fmtN(s.R * am) + ' researcher-equivalents</span>' + (S.has(s, 'autoresearch') ? '<span class="chip ai">compounding</span>' : '') + '</div>';
  var box = $('mults');
  if (!box.querySelector('details')) { box.innerHTML = '<details id="multd"><summary><span class="msum"></span>' + '<span class="fold-cue" aria-hidden="true"><span class="fold-word"></span><i class="chev"></i></span>' + '</summary><div class="mbody"></div><p class="sub mfoot">Each program multiplies research on its side. Regulation slows everyone a little. AI labor adds to your staff.</p></details>'; var dd = box.querySelector('details'); dd.open = !!(opts && opts.multOpen); dd.addEventListener('toggle', function () { opts.multOpen = dd.open; saveOpts(); }); }
  var smEl = box.querySelector('#multd .msum') || box.querySelector('summary'); if (smEl.innerHTML !== sum) smEl.innerHTML = sum;
  if (h !== lastMult) { box.querySelector('.mbody').innerHTML = h; lastMult = h; }
}
var TILE_TERM = { pub: 'sentiment', reg: 'regulation', rep: 'record', sec: 'security', inc: 'incidents' };
function tile(id, k, v, d, bar, col, mark) {
  return '<div class="tile" id="t-' + id + '"' + (TILE_TERM[id] ? ' data-term="' + TILE_TERM[id] + '" role="button" tabindex="0"' : '') + '><div class="k">' + k + '</div><div class="v num" id="tv-' + id + '">' + v + '</div><div class="d">' + d + '</div>' + (bar != null ? '<div class="bar"><b style="width:' + Math.max(0, Math.min(100, bar)) + '%;background:' + col + '"></b>' + (mark != null ? '<s style="left:' + mark + '%"></s>' : '') + '</div>' : '') + '</div>';
}
function renderTiles() {
  var h = '';
  h += tile('pub', 'Sentiment', Math.round(s.Pub), s.Pub < 25 ? 'backlash risk' : s.Pub < 45 ? 'uneasy' : 'favorable', s.Pub, s.Pub < 25 ? 'var(--bad)' : s.Pub < 45 ? 'var(--warn)' : 'var(--safe)');
  h += tile('reg', 'Regulation', Math.round(s.Reg), s.Reg > 60 ? 'heavy' : s.Reg > 30 ? 'moderate' : 'light', s.Reg, 'var(--riv)');
  h += tile('rep', 'Safety record', S.safetyRep(s), S.safetyRep(s) >= 6 ? 'trusted at the table' : S.safetyRep(s) >= 3 ? 'credible' : 'thin', S.safetyRep(s) * 10, 'var(--safe)');
  h += tile('sec', 'Security', 'Level ' + s.sec, 'theft risk ' + perYear(S.theftRisk(s)) + '/yr', s.sec * 20, 'var(--sec)');
  h += tile('inc', 'Incidents', s.stats.incidents, 'risk ' + perYear(S.incidentRisk(s)) + '/yr', Math.min(100, S.incidentRisk(s) * 400), 'var(--bad)');
  if (h !== renderTiles.last) { $('tiles').innerHTML = h; renderTiles.last = h; }
  renderChartCap();
}
// ---- v18.3: capability gates made visible (UI only; sim.js is unchanged)
function gateState() {
  if (!s || s.ended || s.pendingEnd) return null;
  var gc = S.gateCap(s); if (gc >= 99 || s.L < gc - 0.02) return null;
  var br = S.PROJECTS.filter(function (p) { return p.kind === 'breakthrough' && !S.has(s, p.id); })[0];
  return br ? { cap: gc, br: br } : null;
}
function gateNewsCheck() {
  var g = gateState(); if (!g || !ui) return;
  ui.gateNews = ui.gateNews || {};
  if (ui.gateNews[g.cap]) return;
  ui.gateNews[g.cap] = 1;
  S.pushNews(s, 'Capability has stalled at ' + g.cap.toFixed(1) + '. It won\'t grow until you fund ' + g.br.name + '.', '');
}
function renderGate() {
  var b = $('st-gated'); if (!b) return;
  var g = gateState();
  b.hidden = !g;
  if (g) { var lab = 'Gated at ' + g.cap.toFixed(1) + '. Capability won\'t grow until you fund ' + g.br.name + '. Opens Programs.'; if (b.getAttribute('aria-label') !== lab) b.setAttribute('aria-label', lab); }
}
function openGateProject() {
  var g = gateState(); if (!g) return;
  closeTerm();
  var nav = $('nav'); if (nav && getComputedStyle(nav).display !== 'none') showTab('prog');
  renderProjects(true);
  var card = document.querySelector('#projects .pj[data-id="' + g.br.id + '"]');
  if (!card) return;
  try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { card.scrollIntoView(); }
  card.classList.remove('gate-flash'); void card.offsetWidth; card.classList.add('gate-flash');
  setTimeout(function () { card.classList.remove('gate-flash'); }, 1600);
}
function renderChartCap() {
  var el = $('chartcap'); if (!el) return;
  var bits = [];
  var nx = S.ERAS[Math.min(5, S.eraOf(s.L) + 1)], gc = S.gateCap(s);
  if (gc < 99 && s.L >= gc - 0.02) {
    var br = S.PROJECTS.filter(function (p) { return p.kind === 'breakthrough' && !S.has(s, p.id); })[0];
    if (br) bits.push('Capability has stalled at ' + gc.toFixed(1) + '. It won\'t grow until you fund ' + br.name + '.');
  } else if (nx && nx.L > s.L) bits.push('Next era: ' + nx.name + ' at capability ' + nx.L.toFixed(1) + '.');
  if (dataWallOn(s)) {
    var r = S.rates(s), after = r.dL * 2 * 12;
    bits.push('Data wall: capability growth is halved above 5.5 (now +' + (r.dL * 12).toFixed(2) + '/yr; about +' + after.toFixed(2) + '/yr if you lift it).');
  }
  if (s.treaty) bits.push('Treaty cap: frontier training growth is cut to 6% of the uncapped rate.');
  el.textContent = bits.join(' ');
}
function dataWallOn(st) { return st.L >= 5.5 && !S.has(st, 'synthetic') && !st.flags.dataDeal; }
function dataWallNear(st) { return st.L >= 4.8 && !S.has(st, 'synthetic') && !st.flags.dataDeal; }
function deploySnapshot() {
  return { rev: S.revenue(s), inc: S.income(s), burn: S.burn(s), net: S.income(s) - S.burn(s), misuse: S.misuseRisk(s), incRisk: S.incidentRisk(s), pub: s.Pub };
}
function deployDeltaText(a, b) {
  function py(p) { var y = 1 - Math.pow(1 - Math.min(0.999, p), 12); return y < 0.005 ? '<1%' : Math.round(y * 100) + '%'; }
  var bits = [];
  var dRev = b.rev - a.rev, dNet = b.net - a.net;
  bits.push('Product revenue ' + (dRev >= 0 ? '+' : '') + fm(dRev) + '/mo (now ' + fm(b.rev) + '/mo)');
  bits.push('net ' + (dNet >= 0 ? '+' : '') + fm(dNet) + '/mo after costs (now ' + (b.net >= 0 ? '+' : '') + fm(b.net) + '/mo)');
  bits.push('misuse risk ' + py(b.misuse) + '/yr');
  bits.push('incident risk ' + py(b.incRisk) + '/yr');
  return bits.join(' · ') + '. Broader deployment also speeds automation and can move sentiment.';
}
function renderDeployCompare() {
  var box = $('deplcmp'); if (!box) return;
  var cur = s.deploy, names = ['Cautious', 'Standard', 'Aggressive'], rows;
  try {
    rows = [0, 1, 2].map(function (d) {
      s.deploy = d;
      var snap = deploySnapshot();
      return { d: d, rev: snap.rev, net: snap.net, misuse: snap.misuse, inc: snap.incRisk };
    });
  } finally { s.deploy = cur; }
  function py(p) { var y = 1 - Math.pow(1 - Math.min(0.999, p), 12); return y < 0.005 ? '<1%' : Math.round(y * 100) + '%'; }
  var anyRev = rows.some(function (r) { return r.rev > 0.005; });
  var gate = anyRev || s.L >= 3 || cur !== 1 || s.forcedCautious > 0;
  var sec = $('deploy-sec'); if (sec) sec.hidden = !gate;
  if (gate && !ui.seen['jit-deploy']) { ui.seen['jit-deploy'] = 1; jit('deploy'); }
  if (!gate) return;
  var riskOn = rows.some(function (r) { return r.inc > 0.0004 || r.misuse > 0.0004; });
  var dh = rows.map(function (r) {
    var risk = [];
    if (r.inc > 0.0004) risk.push('incidents ' + py(r.inc) + '/yr');
    if (r.misuse > 0.0004) risk.push('misuse ' + py(r.misuse) + '/yr');
    var line2 = 'net ' + (r.net >= 0 ? '+' : '−') + fm(Math.abs(r.net)) + '/mo' + (risk.length ? ' · ' + risk.join(' · ') : riskOn ? '' : ' · low risk for now');
    return '<button type="button" class="opt' + (r.d === cur ? ' on' : '') + '" data-d="' + r.d + '"' + (s.forcedCautious > 0 || s.ended ? ' disabled' : '') + '><span class="o1"><b>' + names[r.d] + '</b><span class="num">' + (anyRev ? 'sales ' + fm(r.rev) + '/mo' : 'no sales yet') + '</span></span><span class="o2">' + line2 + '</span></button>';
  }).join('');
  if (box.innerHTML !== dh) box.innerHTML = dh;
  if ($('deplnote')) {
    var base = s.forcedCautious > 0 ? 'Held at cautious for ' + Math.ceil(s.forcedCautious) + ' more months, as you agreed. ' : '';
    $('deplnote').textContent = base + (anyRev ? 'Wider release earns more and automates jobs faster, but raises incident and misuse risk — and from capability 6 it wears down control.' : 'The options pull apart once you have a product for sale.');
  }
}
function renderWallNote() {
  var el = $('wallnote'); if (!el) return;
  if (!dataWallOn(s) && !dataWallNear(s)) { el.classList.remove('show'); el.textContent = ''; return; }
  var r = S.rates(s);
  if (dataWallOn(s)) {
    el.textContent = 'Data wall: you have used up the easy public text. Capability growth is halved (+' + (r.dL * 12).toFixed(2) + '/yr now). Fund Synthetic data pipeline — or take the data-wall decision, if it arrives — to restore about +' + (r.dL * 2 * 12).toFixed(2) + '/yr.';
    el.classList.add('show');
  } else {
    el.textContent = 'A data wall is close (at capability 5.5). Without a synthetic-data program (or a data deal), growth above that line is halved.';
    el.classList.add('show');
  }
}
function renderTreatyBox() {
  var el = $('treaty-box'); if (!el) return;
  var show = !!(s.treaty || s.summitAt != null || S.has(s, 'framework') || S.has(s, 'reporting') || S.visible(s, S.PBY.treaty));
  var lvT = $('lv-treaty'); if (lvT && lvT.hidden !== !show) lvT.hidden = !show;
  if (!show) { el.classList.remove('show'); el.innerHTML = ''; return; }
  var h = '';
  var r = S.rates(s);
  if (s.treaty) {
    var need = s.treaty.holdFor || 24, held = s.t - s.treaty.start;
    var saved = s.deploy;
    s.treaty = s.treaty; // keep
    // estimate uncapped rate by temporarily clearing treaty
    var tr = s.treaty, uncapped;
    try { s.treaty = null; uncapped = S.rates(s).dL; } finally { s.treaty = tr; }
    h += '<p>The cap is in force. Frontier training above the agreed compute threshold is suspended.</p>';
    h += '<div class="tb-rows">';
    h += '<div><span>Months held</span><b class="num">' + Math.max(0, Math.floor(held)) + ' of ' + need + '</b></div>';
    h += '<div><span>Your growth</span><b class="num">+' + (r.dL * 12).toFixed(2) + '/yr <small>(uncapped +' + (uncapped * 12).toFixed(2) + ')</small></b></div>';
    h += '<div><span>Rivals</span><b>' + (s.flags.treatyCheat ? 'under the cap, unverified' : S.has(s, 'verify') ? 'capped, hardware-verified' : 'capped, inspections only') + '</b></div>';
    h += '</div><div class="bar tb-prog"><b style="width:' + Math.min(100, held / need * 100) + '%;background:var(--safe)"></b></div>';
    h += '<p class="sub" style="margin-top:8px">If it holds for the agreed span, you will choose whether to keep the pause, extend it, or lift it. A lift leaves unused compute and algorithms that can make the next jump sharper.</p>';
  } else if (s.summitAt != null) {
    h += '<p>A summit is scheduled in ' + Math.ceil(s.summitAt - s.t) + ' months. Odds of a deal as things stand: about ' + pct(S.summitOdds(s)) + '. Racing labs may treat the date as a deadline.</p>';
    h += '<p class="sub">If a deal is reached, your frontier training growth would fall to about 6% of the uncapped rate for 24 months, then a choice to hold, extend, or lift. Other commercial labs slow with you. The Bloc program — the nation-state rival — slows only to about 18% of usual growth unless hardware-enabled verification is in place, in which case it slows to about 5%. Without verification, a missed cap is a real risk over a two-year pause.</p>';
  } else {
    var nPub = isState() ? 48 : 45, nReg = isState() ? 38 : 35;
    var req = [
      ['Frontier near agents', S.frontier(s) >= 6, 'frontier ' + S.frontier(s).toFixed(1) + ' of 6+'],
      ['Public sentiment', s.Pub >= nPub, Math.round(s.Pub) + ' of ' + nPub + '+ needed'],
      ['Regulation', s.Reg >= nReg, Math.round(s.Reg) + ' of ' + nReg + '+ needed'],
      ['Safety framework published', S.has(s, 'framework'), 'a program'],
      ['Reporting rules', S.has(s, 'reporting'), 'a program']
    ];
    h += '<p>Caps frontier training for everyone, to buy time for alignment while control remains.</p><ul class="tb-req">' + req.map(function (q) { return '<li class="' + (q[1] ? 'y' : 'n') + '"><i>' + (q[1] ? '✓' : '○') + '</i><span>' + q[0] + '</span><small>' + q[2] + '</small></li>'; }).join('') + '</ul>';
    h += '<div class="tb-rows"><div><span>Deal odds now</span><b class="num">' + pct(S.summitOdds(s)) + '</b></div>';
    h += '<div><span>If agreed</span><b>everyone slows sharply for 24 months</b></div>';
    h += '<div><span>Verification</span><b>' + (S.has(s, 'verify') ? 'hardware in place' : 'none — the Bloc can slip the cap') + '</b></div></div>';
    h += '<details class="tb-more"><summary>Full terms' + '<span class="fold-cue" aria-hidden="true"><span class="fold-word"></span><i class="chev"></i></span>' + '</summary><p class="sub">You slow to about 6% of the uncapped growth rate and other commercial labs to about 5%, for 24 months, then choose to hold, extend or lift. The Bloc program — the nation-state rival — slows to about 18% without hardware-enabled verification, or about 5% with it. Without verification it may miss the cap; from then on it grows at about 45%.</p></details>';
  }
  el.innerHTML = h;
  el.classList.add('show');
}

function renderRivals() {
  var yearAgo = s.hist.length > 12 ? s.hist[s.hist.length - 13] : null;
  var rows = [{ name: labTitle(), L: s.L, you: 1, prev: yearAgo ? yearAgo.L : null }].concat(s.rivals.map(function (r, i) { return { r: r, name: r.name, L: r.L, kind: r.kind, prev: yearAgo && yearAgo.r ? yearAgo.r[i] : null }; }));
  var h = rows.map(function (x) {
    var era = S.ERAS[S.eraOf(x.L)].name, d = x.prev != null ? x.L - x.prev : 0;
    var ps = x.you ? (s.hold ? 'holding' : s.alloc >= 0.75 ? 'racing' : s.alloc <= 0.45 ? 'safety-first' : 'balanced') : S.posture(s, x.r);
    var hot = /racing|sprint|pulling|self-impro/.test(ps), cool = /cap|holding|safety/.test(ps);
    var kind = x.you ? '' : x.r.id === 'atlantic' ? 'consortium' : { lab: 'lab', open: 'open weights', nation: 'state' }[x.kind];
    return '<div class="rv' + (x.you ? ' you' : '') + '"><div class="nm">' + esc(x.name) + '<small>' + esc(era) + (kind ? ' · ' + kind : '') + '</small></div>' +
      '<div><div class="ps' + (hot ? ' hot' : cool ? ' cool' : '') + '">' + esc(ps) + '</div><div class="bar"><b style="width:' + Math.min(100, x.L * 10) + '%;background:' + (x.you ? 'var(--cap)' : 'var(--riv)') + '"></b>' + (x.you ? '' : '<s style="left:' + Math.min(99, s.L * 10) + '%;opacity:.45"></s>') + '</div></div>' +
      '<span class="num" style="text-align:right">' + x.L.toFixed(2) + '</span><span class="tr' + (d > 0.45 ? ' up' : '') + '" title="change over the last year">' + (x.prev == null ? '' : d > 0.45 ? '▲' : d > 0.15 ? '△' : '·') + '</span></div>';
  }).join('');
  var foot = '';
  if (s.treaty) {
    foot = 'Treaty in force for ' + Math.floor(s.t - s.treaty.start) + ' of 24 months. Frontier training is capped.';
    if (s.flags.treatyCheat) foot += ' Inspections have not established that the cap is being kept.';
    else if (S.has(s, 'verify')) foot += ' Hardware-enabled verification is in place.';
    else foot += ' Without verification, a cap can be evaded.';
    foot = '<span style="color:' + (s.flags.treatyCheat ? 'var(--warn)' : 'var(--safe)') + '">' + foot + '</span>';
  } else if (s.summitAt != null) foot = 'Summit in ' + Math.ceil(s.summitAt - s.t) + ' months. Odds as things stand: about ' + pct(S.summitOdds(s)) + '. Racing labs may treat the date as a deadline.';
  else if (S.has(s, 'framework') || S.has(s, 'reporting')) foot = 'If a summit were held today, the odds of a deal: about ' + pct(S.summitOdds(s)) + '.';
  if (h + foot !== renderRivals.last) { $('rvl').innerHTML = h; $('rvfoot').innerHTML = foot; renderRivals.last = h + foot; }
}
function renderLabor() {
  $('jtot').textContent = s.J.toFixed(1) + '%';
  var sc = S.sectors(s);
  $('jnote').textContent = s.J < 0.1 ? 'Share of tasks done by AI, by sector. Nothing measurable yet.' : (s.transitionOn ? 'Transition fund on: retraining and income support soften the hit. ' : '') + (s.Jp > 0.5 ? 'Robots are reaching physical work.' : 'So far it is mostly desk work.');
  var h = sc.map(function (x) { return '<div class="sc"><div class="row"><span>' + esc(x.name) + '</span><span class="num">' + Math.round(x.v) + '%</span></div><div class="bar"><b style="width:' + x.v + '%;background:' + (x.kind === 'p' ? 'var(--riv)' : x.kind === 'm' ? 'var(--sec)' : 'var(--cap)') + '"></b></div></div>'; }).join('');
  if (h !== renderLabor.last) { $('sectors').innerHTML = h; renderLabor.last = h; }
}
var lastInbox = '';
function renderInbox(force) {
  pruneStaleNotes();
  var notes = ui.coach >= 5 ? ui.notes.slice().reverse().slice(0, 4) : [];
  var mails = (ui.endMails || []).slice().reverse().slice(0, 4);
  var key = s.inbox.map(function (x) { return x.k; }).join(',') + '|' + notes.map(function (n) { return n.id; }).join(',') + '|' + mails.map(function (n) { return n.id; }).join(',') + (s.ended ? 'e' : '');
  var now = performance.now();
  s.inbox.forEach(function (x) { if (!ui.inboxSeen[x.k]) { ui.inboxSeen[x.k] = now; x.fresh = 1; } });
  if (key !== lastInbox || force) {
    lastInbox = key;
    var h = '';
    s.inbox.forEach(function (x) {
      var e = S.EBY[x.id], ready = now - ui.inboxSeen[x.k] >= CLICK_DELAY;
      h += '<div class="dec' + (ready ? '' : ' wait') + (now - ui.inboxSeen[x.k] < 2400 ? ' fresh' : '') + '" data-id="' + x.id + '" data-k="' + x.k + '"><div class="kick"><span class="yc">Your call</span><span class="due num"></span></div><div class="bar"><b style="background:var(--warn)"></b></div><h3>' + esc(x.title || e.title) + '</h3><p>' + esc(x.txt) + '</p>';
      e.opts.forEach(function (o, i) { var c = o.cost ? o.cost(s) : 0, def = i === (e.def != null ? e.def : 0); h += '<button class="opt' + (def ? ' def' : '') + '" data-opt="' + i + '"><b>' + esc(o.label) + '<em>' + (c ? fm(c) : '') + (def ? (c ? ' · ' : '') + 'board default' : '') + '</em></b><span>' + esc(o.note) + '</span></button>'; });
      h += '</div>';
    });
    $('inbox').innerHTML = h || (notes.length || mails.length ? '' : '<div class="empty">Nothing needs you right now. Decisions land here; you have a few months to answer before the board picks its default.</div>');
    var nh = '';
    mails.forEach(function (n) {
      nh += '<div class="note fresh end-mail"><div class="kick"><span>Approaching ending</span><span class="num">' + S.dateStr(n.t) + '</span></div><h3>' + esc(n.title) + '</h3><p>' + esc(n.body) + '</p></div>';
    });
    notes.forEach(function (n, i) {
      var c = S.CARDS[n.id], isEra = S.ERAS.some(function (e) { return e.id === n.id; });
      if (i === 0) {
        nh += '<div class="note fresh"><div class="kick"><span>' + (isEra ? 'New era' : 'Briefing') + '</span><span class="num">' + S.dateStr(n.t) + '</span></div><h3>' + esc(c.t) + '</h3><p>' + esc(c.b) + '</p><div class="foot"><button data-dismiss="' + n.id + '">Got it</button></div></div>';
      } else {
        nh += '<button class="note-mini" data-dismiss="' + n.id + '"><span>' + esc(c.t) + '</span><span class="num">' + S.dateStr(n.t) + '</span></button>';
      }
    });
    if ($('inbox-notes')) $('inbox-notes').innerHTML = nh;
    var n = s.inbox.length; $('icnt').textContent = n; $('icnt').style.display = n ? '' : 'none';
  }
  // live bits: countdown, affordability, click delay
  [].forEach.call($('inbox').querySelectorAll('.dec'), function (d) {
    var k = +d.dataset.k, it = s.inbox.filter(function (x) { return x.k === k; })[0]; if (!it) return;
    var left = Math.max(0, it.due - s.t), e = S.EBY[it.id];
    setText(d.querySelector('.due'), Math.ceil(left) + (Math.ceil(left) === 1 ? ' month' : ' months') + ' left, then the board decides');
    d.querySelector('.bar b').style.width = (left / S.DUE * 100) + '%';
    if (d.classList.contains('wait') && now - ui.inboxSeen[k] >= CLICK_DELAY) d.classList.remove('wait');
    [].forEach.call(d.querySelectorAll('.opt'), function (b) { var o = e.opts[+b.dataset.opt], short = !!(o.cost && s.money < o.cost(s)); b.disabled = short || !!s.ended; b.classList.toggle('short', short); var em = b.querySelector('em'); if (em && short) { if (!em.dataset.base) em.dataset.base = em.textContent; em.innerHTML = '<span class="cant">can\'t afford</span>' + (em.dataset.base ? ' · ' + esc(em.dataset.base) : ''); } });
  });
}
var lastProj = '';
function renderProjects(force) {
  var vis = S.PROJECTS.filter(function (p) { return S.visible(s, p); });
  vis.sort(function (a, b) { return (S.canBuy(s, b.id) ? 1 : 0) - (S.canBuy(s, a.id) ? 1 : 0) || a.minL - b.minL; });   // v20: what you can fund now comes first
  var key = vis.map(function (p) { return p.id + (S.canBuy(s, p.id) ? 1 : 0) + (s.L >= p.minL ? 1 : 0); }).join(',') + '|' + Math.floor(s.L * 10) + (s.ended ? 'e' : '') + (s.summitAt != null ? 's' : '') + (s.treaty ? 't' : '') + (gateState() ? 'G' + gateState().cap : '') + '|m' + Math.floor(s.money * 10);
  var openIds = {}; [].forEach.call(document.querySelectorAll('.pj.open'), function (n) { openIds[n.dataset.id] = 1; });
  if (key !== lastProj || force) {
    lastProj = key;
    $('projects').innerHTML = vis.length ? vis.map(function (p) {
      var can = S.canBuy(s, p.id), locked = s.L < p.minL, c = S.cost(s, p);
      var lk = locked ? 'at capability ' + p.minL.toFixed(1) : (p.req && !p.req.every(function (x) { return S.has(s, x); })) ? 'needs ' + p.req.filter(function (x) { return !S.has(s, x); }).map(function (x) { return S.PBY[x].name; }).join(', ') : '';
      if (!lk && p.id === 'treaty' && !can && s.money >= c) { var needP = isState() ? 48 : 45, needR = isState() ? 38 : 35; lk = s.treaty ? 'treaty in force' : s.summitAt != null ? 'summit scheduled' : 'needs ' + [s.Pub < needP ? 'sentiment ' + needP + '+' : '', s.Reg < needR ? 'regulation ' + needR + '+' : '', S.frontier(s) < 6 ? 'a lab at capability 6+' : ''].filter(Boolean).join(', '); }
      var odds = '';
      if (p.id === 'treaty' && !s.treaty) {
        var needP = isState() ? 48 : 45, needR = isState() ? 38 : 35;
        var reqs = ['a published framework', 'reporting rules', 'a lab at capability 6+', 'sentiment ' + needP + '+', 'regulation ' + needR + '+'];
        odds = '<div class="fx treaty-fx"><div>Deal odds now: about ' + pct(S.summitOdds(s)) + '. Caps frontier training for everyone for 24 months.</div><div class="sub">Requirements and full terms are under Treaty in Your levers' + (window.innerWidth <= 760 ? ', on the Lab tab' : '') + '.</div></div>';
      }
      if (p.id === 'synthetic' && (dataWallOn(s) || dataWallNear(s))) {
        var r0 = S.rates(s), nowY = r0.dL * 12, afterY = dataWallOn(s) ? r0.dL * 2 * 12 : r0.dL * 12;
        odds = '<div class="fx">Right now ' + (dataWallOn(s) ? 'the wall is on: growth is +' + nowY.toFixed(2) + '/yr, halved above 5.5. Funding this restores about +' + afterY.toFixed(2) + '/yr.' : 'the wall is close. Above capability 5.5, growth will be halved until you fund this (or take a data deal).') + '</div>';
      }
      var gi = gateState(), gating = !!(gi && gi.br.id === p.id);
      var gtag = gating ? '<div><span class="gtag">Unlocks growth past ' + gi.cap.toFixed(1) + '</span></div>' + (!can && !lk && s.money < c ? '<div class="gneed num">Needs ' + fm(c - s.money) + ' more</div>' : '') : '';
      return '<div class="pj' + (can ? ' can' : '') + (gating ? ' gating' : '') + (openIds[p.id] ? ' open' : '') + '" data-id="' + p.id + '"><div class="t"><div class="nm" data-info="1">' + esc(p.name) + '</div><span class="tag ' + p.kind + '">' + p.kind + '</span></div>' + (odds && p.id === 'treaty' ? '' : '<div class="fx">' + esc(p.fx) + '</div>') + gtag + odds + '<div class="why">' + esc(p.card) + '</div>' +
        '<div class="go"><span class="c num">' + fm(c) + '</span>' + (lk ? '<span class="lk">' + esc(lk) + '</span>' : '<button class="buy" data-buy="' + p.id + '"' + (can ? '' : ' disabled') + '>Fund</button>') + '</div></div>';
    }).join('') : '<div class="sub">Nothing new to fund right now.</div>';
    var own = S.PROJECTS.filter(function (p) { return S.has(s, p.id); });
    var ow = $('owned'), wasOpen = ow.querySelector('details') && ow.querySelector('details').open;
    ow.innerHTML = own.length ? '<details' + (wasOpen ? ' open' : '') + '><summary>Funded so far <span class="num">' + own.length + '</span>' + '<span class="fold-cue" aria-hidden="true"><span class="fold-word"></span><i class="chev"></i></span>' + '</summary><div>' + own.map(function (p) { return '<span class="ownd ' + p.kind + '">' + esc(p.name) + '</span>'; }).join('') + '</div></details>' : '';
  } else {
    [].forEach.call($('projects').querySelectorAll('[data-buy]'), function (b) { b.disabled = !S.canBuy(s, b.dataset.buy); });
  }
}
var lastNews = -1;
function renderNews() {
  if (!s.news.length) return; var top = s.news[s.news.length - 1];
  if (top.id === lastNews) return;
  if (lastNews > 0 && s.news.some(function (n) { return n.id > lastNews && n.tone === 'bad'; })) snd.bad();
  lastNews = top.id;
  var feedHtml = s.news.slice(-40).reverse().map(function (n) { return '<li class="' + n.tone + '"><span class="dt num">' + S.dateStr(n.t) + '</span><span>' + esc(n.txt) + '</span></li>'; }).join('');
  $('feed').innerHTML = feedHtml;
  if ($('tickfeed')) $('tickfeed').innerHTML = feedHtml;
  if ($('tick-count')) { var tn = s.news.length, shown = Math.min(tn, 40); $('tick-count').textContent = tn > shown ? 'Latest ' + shown + ' of ' + tn : (tn === 1 ? '1 item' : tn + ' items'); }
  if (/^Control is effectively lost/.test(top.txt) && s.news.length > 1) top = s.news[s.news.length - 2];
  var tk = $('tick'); tk.textContent = top.txt; $('ticker').classList.toggle('react', top.tone === 'react'); tk.style.opacity = 0; setTimeout(function () { tk.style.opacity = 1; }, 180);
}

// ---- v18: the bottom news ticker expands to the full news history
var tickScroll0 = null;
function tickerShown() { var t = $('ticker'); return !!(t && getComputedStyle(t).display !== 'none'); }
function setTickOpen(open) {
  var t = $('ticker'), p = $('tick-panel'), b = $('tick-toggle');
  if (!t || !p || !b) return;
  open = !!open && tickerShown();
  var was = t.classList.contains('open');
  if (open === was) return;
  var y0 = window.scrollY;
  if (open) { tickScroll0 = y0; p.hidden = false; t.classList.add('open'); }
  else { p.hidden = true; t.classList.remove('open'); }
  b.setAttribute('aria-expanded', open ? 'true' : 'false');
  var cue = b.querySelector('.fold-cue'); if (cue) cue.setAttribute('aria-expanded', open ? 'true' : 'false');
  // Push the layout: reserve the panel's height under the page and scroll by the same amount,
  // so content that sat just above the ticker stays above the expanded history.
  var ph = open ? p.getBoundingClientRect().height : 0;
  document.documentElement.style.setProperty('--tickPanelH', ph + 'px');
  document.body.classList.toggle('tick-open', open);
  if (open) window.scrollTo(0, y0 + ph);
  else if (tickScroll0 != null) { window.scrollTo(0, tickScroll0); tickScroll0 = null; }
  syncScrollPad();
}
function syncDetailsAria() {
  [].forEach.call(document.querySelectorAll('details'), function (d) {
    var sm = d.querySelector(':scope > summary'); if (!sm) return;
    var v = d.open ? 'true' : 'false';
    if (sm.getAttribute('aria-expanded') !== v) sm.setAttribute('aria-expanded', v);
  });
}
function openNewsTicker() {
  if (tickerShown()) { setTickOpen(true); var b = $('tick-toggle'); if (b) b.focus({ preventScroll: true }); return; }
  var n = $('p-news'); if (!n) return;
  if (getComputedStyle(document.getElementById('nav')).display !== 'none') showTab('world');
  ui.folded = ui.folded || {}; ui.folded.news = false; applyFolds(); setWorldTab('news');
  try { n.scrollIntoView({ block: 'start' }); } catch (e) { n.scrollIntoView(); }
}
function renderTakeoff() {
  var el = $('p-takeoff'); if (!el) return;
  var on = S.has(s, 'autoresearch') && !s.ended;
  el.style.display = on ? '' : 'none';
  var hot = on && !s.hold && !s.flags.killed && (s.L >= 8 || (S.etaASI(s) != null && S.etaASI(s) < 8) || s.flags.controlLost);
  el.classList.toggle('on', on && !s.hold && !s.flags.killed);
  el.classList.toggle('hot', !!hot);
  el.classList.toggle('lost', !!s.flags.controlLost);
  var lab = $('p-lab'), split = $('p-split');
  if (on && lab && el.parentNode === lab.parentNode && lab.nextElementSibling !== el) lab.after(el);
  else if (!on && split && el.parentNode === split.parentNode && el.nextElementSibling !== split) split.before ? split.before(el) : 0;
  if (!on) return;
  var eta = S.etaASI(s), am = S.aiMult(s), u = S.unc(s), g = S.gap(s), sl = S.slack(s), C = S.control(s);
  var etaCls = 'eta num', etaTxt;
  if (s.flags.killed) { etaCls += ' dead'; etaTxt = 'Clusters are dark.'; }
  else if (s.hold) { etaCls += ' held'; etaTxt = 'Scaling is held.'; }
  else if (eta == null) { etaTxt = 'No current path to superintelligence.'; }
  else if (eta < 6) { etaCls += ' hot'; etaTxt = (eta < 1 ? 'Less than a month' : 'About ' + eta.toFixed(1) + ' months') + ' to superintelligence.'; }
  else if (eta < 18) { etaTxt = 'About ' + eta.toFixed(1) + ' months to superintelligence, and the pace is still rising.'; }
  else { etaCls += ' early'; etaTxt = 'Self-improvement has started. If today\'s pace held it would take about ' + (eta / 12).toFixed(1) + ' years — the real time will almost certainly be shorter as the work compounds.'; }
  var etaShort = s.flags.killed ? 'clusters dark' : s.hold ? 'scaling held' : eta == null ? 'no path to 10 yet' : eta < 1 ? '< 1 month to 10' : eta < 18 ? '~' + eta.toFixed(1) + ' months to 10' : '~' + (eta / 12).toFixed(1) + ' years to 10, and shrinking';
  var pill = s.flags.controlLost ? ['lost', 'Control is gone'] : s.flags.killed || s.hold ? ['held', 'Takeoff, held'] : ['run', 'Self-improvement running'];
  var h = '<div class="to-head"><span class="to-pill ' + pill[0] + '">' + pill[1] + '</span><span class="' + etaCls + '">' + etaShort + '</span></div>';
  var lc = '<span class="inl" data-term="lossctl" role="button" tabindex="0">loss of control</span>', xr = '<span class="inl" data-term="xrisk" role="button" tabindex="0">human extinction</span>';
  var lead = '<p class="to-lead">' + (s.flags.controlLost ? 'Control is gone: this was ' + lc + '. Alignment alone now sets the outcome, up to ' + xr + '.' : 'AI is now improving AI, so progress compounds. If control falls to 2, that is ' + lc + ', and it does not come back. From then on, alignment alone sets the outcome, up to ' + xr + '.') + '</p>';
  lead += '<p class="to-lede">Two numbers decide how this ends: <b>control</b>, and the <b>true gap</b> when control runs out.</p>';
  var tb = S.testBar(s), mx = Math.max(2, sl * 2.2, g + u + 0.3, tb.bar * 1.6);
  function pc(v) { return Math.max(0, Math.min(100, v / mx * 100)); }
  function row(k, val, bar, note, cls, term) {
    return '<div class="to-row ' + (cls || '') + '"' + (term ? ' data-term="' + term + '" role="button" tabindex="0"' : '') + '><div class="to-k">' + k + '</div><div class="to-v num">' + val + '</div><div class="to-bar">' + bar + '</div><div class="to-n">' + note + '</div></div>';
  }
  var rows = {};
  if (s.flags.controlLost) {
    rows.c = row('Control', '0', '<span class="to-track"><b style="width:0"></b><s style="left:20%"></s></span>', 'Lost. Nothing brings it back; raising alignment does not.', 'bad', 'control');
  } else {
    rows.c = row('Control', C.toFixed(2) + '<small>/10</small>', '<span class="to-track"><b style="width:' + C * 10 + '%;background:' + (C < 3.5 ? 'var(--bad)' : C < 5 ? 'var(--warn)' : 'var(--ctrl)') + '"></b><s style="left:20%" title="lost at 2"></s></span>', 'lost at 2 · falls faster now', C < 3.5 ? 'bad' : C < 5 ? 'warn' : '', 'control');
  }
  var over = g - sl;
  rows.g = row('Gap you can measure', (g >= 0 ? '+' : '') + g.toFixed(2), '<span class="to-track"><b style="width:' + pc(g) + '%;background:' + (over > 0 ? 'var(--bad)' : 'var(--cap)') + '"></b><s style="left:' + pc(sl) + '%"></s></span>', 'limit ' + sl.toFixed(2) + ' · ' + (over > 0 ? over.toFixed(2) + ' over' : (-over).toFixed(2) + ' to spare') + ' — shapes incidents now', over > 0 ? 'bad' : '', 'gap');
  var lo = Math.max(0, g - u), hi = g + u, pass = hi <= tb.bar ? 'likely to pass' : lo > tb.bar ? 'likely to fail' : 'could go either way';
  rows.t = row(s.flags.controlLost ? 'True-gap test (taken)' : 'True-gap test at loss of control', '≤ ' + tb.bar.toFixed(2), '<span class="to-track test"><i style="left:' + pc(lo) + '%;width:' + Math.max(1.5, pc(hi) - pc(lo)) + '%"></i><s style="left:' + pc(tb.bar) + '%"></s></span>', s.flags.controlLost ? 'Already decided; revealed when the run ends.' : 'your estimate of the true gap: ' + lo.toFixed(2) + '–' + hi.toFixed(2) + ' · ' + pass + (tb.bar < 0.78 ? ' · more safety programs loosen it to ≤ ' + (tb.depth >= 3 ? '0.78' : '0.70') : ''), s.flags.controlLost ? '' : hi <= tb.bar ? 'ok' : lo > tb.bar ? 'bad' : 'warn', 'gap');
  var R = S.sevRange(s), worst = R.tiers[R.tiers.length - 1];
  rows.k = '<div class="to-row to-stake w-' + worst + '" data-term="severity" role="button" tabindex="0"><div class="to-k">' + (s.flags.controlLost ? 'At stake (decided)' : 'If control were lost now') + '</div><div class="to-v">' + (worst === 'pass' ? 'likely passes' : 'up to ' + worst) + '</div><div class="to-bar">' + sevScale(R, 'mini') + '</div><div class="to-n">your estimate spans ' + esc(tierSpan(R)) + ' · past a true gap of ' + R.severe.toFixed(2) + ', people do not survive</div></div>';
  rows.l = row('AI research labor', (am >= 10 ? Math.round(am) : am.toFixed(1)) + '×', '', 'your staff\'s output, added by AI' + (s.flags.sandboxed ? ' · sandboxed' : ''), '');
  var chips = [];
  var halt = S.growthHaltReason(s); if (halt) chips.push(['warn', halt]);
  if ((s.hold || s.treaty) && (s.overhang || 0) > 0.4) chips.push(['warn', 'A pause is stacking unused compute. Training runs hot if it resumes.']);
  else if ((s.flags.overhangBoost || 0) > 0 && (!s.flags.overhangUntil || s.t < s.flags.overhangUntil)) chips.push(['warn', 'Training is running hot off a pause.']);
  var hint = takeoffHintText(); if (hint) chips.push(['', hint]);
  if (S.drift(s) > 0.01) chips.push(['', 'Value drift is also widening the true gap.']);
  var chipsH = ''; if (chips.length) chipsH = '<div class="to-chips">' + chips.map(function (c) { return '<span class="hintchip ' + c[0] + '">' + esc(c[1]) + '</span>'; }).join('') + '</div>';
  function btn(id, label, armed) {
    var c = S.controlCost(s, id), o = S.controlOdds(s, id);
    var dis = armed || s.money < c || !!s.ended || (id !== 'kill' && s.flags.killed);
    var copy = S.containToolCopy(s, id), short = copy.split(/(?<=\.)\s/)[0];
    var meta = armed ? (s.flags.tripFailed && id === 'tripwire' || s.flags.killFailed && id === 'kill' ? 'failed' : 'in place') : fm(c) + ' · fails ~' + Math.round(o * 100) + '%';
    return '<button type="button" class="tb lever' + (armed ? ' on' : '') + (!dis && !armed ? ' can' : '') + '" data-ctl="' + id + '"' + (dis ? ' disabled' : '') + ' title="' + esc(copy) + '"><span class="t1"><b>' + label + '</b><em class="num">' + meta + '</em></span><small>' + esc(short) + '</small></button>';
  }
  // v20: the summary and the containment levers come first; the rest sits in a drawer
  h += '<div class="to-rows to-front">' + rows.c + rows.k + '</div>';
  h += '<div class="kick to-kick">Containment <span>' + esc(S.containEffNote(s)) + '</span></div>';
  h += '<div class="ctl to-tools">';
  h += btn('tripwire', 'Arm tripwire', !!s.flags.tripwire);
  h += btn('sandbox', 'Sandbox', !!s.flags.sandboxed);
  h += btn('kill', 'Kill switch', !!s.flags.killed);
  h += '</div>';
  if (s.flags.sandboxBroke) h += '<div class="warnline">The sandbox did not hold.</div>';
  var lv = S.controlLevers(s), nOn = lv.filter(function (x) { return x.on && x.d.charAt(0) === '+'; }).length;
  var more = '<details class="to-more"' + (ui.toMore ? ' open' : '') + '><summary>What slows control loss <span class="sub">' + nOn + ' active</span>' + '<span class="fold-cue" aria-hidden="true"><span class="fold-word"></span><i class="chev"></i></span>' + '</summary><ul class="to-levers">' + lv.map(function (x) { return '<li class="' + (x.on ? 'y' : '') + (x.d.charAt(0) !== '+' ? ' neg' : '') + '"><i>' + (x.on ? '✓' : '○') + '</i><span>' + esc(x.name) + '</span><em class="num">' + x.d + '</em></li>'; }).join('') + '</ul><p class="sub">These slow the slide; none of them rewinds it. Measured alignment does not restore control.</p></details>';
  var dOpen = !!ui.toDrawer;   // closed until the player opens it
  h += '<details class="to-drawer"' + (dOpen ? ' open' : '') + '><summary>Gap, test and what slows the slide' + '<span class="fold-cue" aria-hidden="true"><span class="fold-word"></span><i class="chev"></i></span>' + '</summary>' + lead + '<div class="to-rows">' + rows.g + rows.t + rows.l + '</div>' + chipsH + more + '</details>';
  var hk = h.replace(/<details class="to-(drawer|more)" open>/g, '<details class="to-$1">');   // toggling a drawer is not a reason to rebuild (and drop focus)
  if (hk !== renderTakeoff.last) { $('tbody').innerHTML = h; renderTakeoff.last = hk; var dm = $('tbody').querySelector('.to-more'); if (dm) dm.addEventListener('toggle', function () { ui.toMore = dm.open; }); var dd = $('tbody').querySelector('.to-drawer'); if (dd) dd.addEventListener('toggle', function (e) { if (e.target === dd) ui.toDrawer = dd.open; }); }
}
function renderAgents() {
  var el = $('p-agents'); if (!el) return;
  var on = s.L >= 6 && !s.ended;
  el.style.display = on ? '' : 'none';
  if (!on) return;
  var log = s.agentLog || [];
  var h = log.length ? log.slice().reverse().map(function (n) { return '<li class="' + (n.odd ? 'odd' : '') + '"><span class="dt num">' + S.dateStr(n.t) + '</span>' + esc(n.txt) + '</li>'; }).join('') : '<li class="sub">Agents are starting to take actions on their own. Their work will show up here.</li>';
  if (h !== renderAgents.last) { $('alog').innerHTML = h; renderAgents.last = h; }
}
function shareText() {
  var en = S.ENDINGS[s.ended.id], title = s.ended.id === 'rival' ? (s.flags.winner + ' got there first') : en.title;
  var lines = [
    'Takeoff — ' + title + (s.ended.id === 'rival' && !s.flags.rivalOk && s.flags.rivalTier ? ' · ' + S.TIER_NAME[s.flags.rivalTier] : s.ended.id === 'escape' && s.flags.escapeTier ? ' · ' + S.TIER_NAME[s.flags.escapeTier] : ''),
    S.dateStr(0) + ' to ' + S.dateStr(s.ended.t) + ' · ' + ((S.DOCTRINES[docId()] || {}).name || 'Lab'),
    'Capability ' + s.L.toFixed(1) + ' · Alignment ' + s.S.toFixed(1) + (s.stats.trueGapAtLoss != null ? ' · True gap at loss ' + (S.fmtGap ? S.fmtGap(s.stats.trueGapAtLoss) : s.stats.trueGapAtLoss.toFixed(2)) : ' · Peak gap ' + s.stats.peakGap.toFixed(2)),
    'Sentiment low ' + Math.round(s.stats.minPub) + ' · Tasks automated ' + Math.round(s.stats.maxJ) + '%'
  ];
  var epi = S.epilogue(s); if (epi) lines.push('', epi);
  lines.push('', shareLink());
  return lines.join('\n');
}
function copySummary() {
  var t = shareText();
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Summary copied', ''); }, function () { fallbackCopy(t); });
  else fallbackCopy(t);
}
function fallbackCopy(t) { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast('Summary copied', ''); } catch (e) {} a.remove(); }
function downloadCard() {
  var cv = $('sharecv') || drawShare(null);
  if (!cv) return;
  var a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = 'takeoff-' + (s.ended.id) + '-' + S.dateStr(s.ended.t).replace(' ', '-').toLowerCase() + '.png'; a.click();
}
function drawShare(cv) {
  if (!cv) { cv = document.createElement('canvas'); cv.width = 1200; cv.height = 630; }
  var g = cv.getContext('2d'), w = cv.width, h = cv.height, P = pal();
  g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineCap = 'round';
  var en = S.ENDINGS[s.ended.id], title = s.ended.id === 'rival' ? (s.flags.winner + ' got there first') : en.title;
  var tone = s.ended.id === 'rival' ? (s.flags.rivalOk ? 'mid' : 'bad') : en.tone;
  var col = tone === 'good' ? P.safe : tone === 'bad' ? P.bad : P.warn;
  var SERIF = '"Source Serif 4", Georgia, serif';
  g.fillStyle = '#08090c'; g.fillRect(0, 0, w, h);
  var glow = g.createRadialGradient(260, 0, 10, 260, 0, 620); glow.addColorStop(0, rgba(col, 0.16)); glow.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = glow; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; g.strokeRect(24.5, 24.5, w - 49, h - 49);
  // left column
  var lx = 64;
  g.font = '500 15px ' + FONT_NUM; g.fillStyle = P.dim; g.fillText('TAKEOFF  ·  A SCENARIO MODEL', lx, 82);
  g.font = '500 17px ' + FONT_NUM; g.fillStyle = P.mute; g.fillText(S.dateStr(0) + ' – ' + S.dateStr(s.ended.t), lx, 112);
  g.font = '500 58px ' + SERIF; g.fillStyle = col;
  var words = title.split(' '), line = '', y = 196, maxW = 470;
  words.forEach(function (wd) { var t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > maxW && line) { g.fillText(line, lx, y); y += 62; line = wd; } else line = t; });
  g.fillText(line, lx, y);
  var docn = (S.DOCTRINES[docId()] || {}).name || 'Lab';
  var sub = docn;
  if (s.ended.id === 'rival' && !s.flags.rivalOk && s.flags.rivalTier) sub = 'Outcome: ' + S.TIER_NAME[s.flags.rivalTier].toLowerCase() + ' · ' + docn;
  else if (s.ended.id === 'escape' && s.flags.escapeTier) sub = 'Outcome: ' + S.TIER_NAME[s.flags.escapeTier].toLowerCase() + ' · ' + docn;
  else if (S.isFail(s.ended.id)) sub = 'Missed the true-gap test by ' + S.lossSeverity(s).x.toFixed(2) + ' · ' + docn;
  g.font = '400 20px ' + FONT_UI; g.fillStyle = '#d6dde4'; g.fillText(sub, lx, y + 44);
  var st = s.stats, cells = [['Capability', s.L.toFixed(2)], ['Alignment, tested', s.S.toFixed(2)]];
  if (st.lostAt != null) cells.push(['Control lost', S.dateStr(st.lostAt)]); else cells.push(['Peak gap', (S.fmtGap ? S.fmtGap(st.peakGap) : st.peakGap.toFixed(2))]);
  if (st.trueGapAtLoss != null) cells.push(['True gap at loss', S.fmtGap ? S.fmtGap(st.trueGapAtLoss) : st.trueGapAtLoss.toFixed(2)]); else cells.push(['Tasks automated', Math.round(st.maxJ) + '%']);
  var gy = Math.max(y + 86, 380), cw = 236;
  cells.forEach(function (c, i) {
    var cx = lx + (i % 2) * cw, cy = gy + Math.floor(i / 2) * 74;
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(cx, cy - 26.5); g.lineTo(cx + cw - 20, cy - 26.5); g.stroke();
    g.font = '500 13px ' + FONT_UI; g.fillStyle = P.dim; g.fillText(c[0].toUpperCase(), cx, cy - 4);
    g.font = '500 26px ' + FONT_NUM; g.fillStyle = P.ink; g.fillText(c[1], cx, cy + 28);
  });
  g.font = '500 15px ' + FONT_NUM; g.fillStyle = P.dim; g.fillText('ai-race-prototype.vercel.app', lx, h - 58);
  // right column: the run, era-banded
  var px0 = 600, px1 = w - 64, py0 = 96, py1 = h - 96;
  g.fillStyle = 'rgba(255,255,255,0.02)'; g.fillRect(px0, py0, px1 - px0, py1 - py0);
  var H = s.hist, tMax = Math.max(1, s.ended.t || H[H.length - 1].m), yMax = 10.5;
  function X(t) { return px0 + t / tMax * (px1 - px0); }
  function Y(v) { return py1 - Math.max(0, Math.min(yMax, v)) / yMax * (py1 - py0); }
  var ERA_TINT = ['rgba(255,255,255,0.012)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.012)', 'rgba(231,191,95,0.04)', 'rgba(236,111,104,0.04)', 'rgba(236,111,104,0.07)'];
  S.ERAS.forEach(function (e, i) {
    var yT = Y(S.ERAS[i + 1] ? S.ERAS[i + 1].L : 10.5), yB = Y(e.L); g.fillStyle = ERA_TINT[i]; g.fillRect(px0, yT, px1 - px0, yB - yT);
    if (!i) return; g.strokeStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(px0, Math.round(yB) + 0.5); g.lineTo(px1, Math.round(yB) + 0.5); g.stroke();
    g.font = '600 11px ' + FONT_UI; g.fillStyle = i >= 4 ? rgba(P.bad, 0.65) : i === 3 ? rgba(P.warn, 0.65) : rgba(P.mute, 0.55); g.fillText(e.name.toUpperCase(), px0 + 10, yB - 8);
  });
  g.font = '500 13px ' + FONT_NUM; g.fillStyle = P.dim;
  var y0yr = S.START_YEAR, y1yr = S.START_YEAR + Math.floor(tMax / 12);
  for (var yy = y0yr; yy <= y1yr; yy += 4) { var xx = X((yy - y0yr) * 12); g.textAlign = xx > px1 - 30 ? 'right' : 'left'; g.fillText(String(yy), xx, py1 + 24); }
  g.textAlign = 'left';
  if (H.length > 1) {
    if (s.flags.takeoffAt != null) { var tx = X(s.flags.takeoffAt); g.fillStyle = rgba(P.sec, 0.09); g.fillRect(tx, py0, px1 - tx, py1 - py0); }
    if (st.lostAt != null) { var lxx = X(st.lostAt); g.fillStyle = rgba(P.bad, 0.08); g.fillRect(lxx, py0, px1 - lxx, py1 - py0); }
    function vmark(t, col, label, row) { var x = Math.round(X(t)) + 0.5; g.strokeStyle = rgba(col, 0.7); g.setLineDash([3, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, py0); g.lineTo(x, py1); g.stroke(); g.setLineDash([]); g.font = '600 12px ' + FONT_UI; g.fillStyle = col; g.textAlign = 'right'; g.fillText(label, x - 8, py1 - 14 - row * 18); g.textAlign = 'left'; }
    if (s.flags.takeoffAt != null) vmark(s.flags.takeoffAt, P.sec, 'Self-improvement', st.lostAt != null ? 1 : 0);
    if (st.lostAt != null) vmark(st.lostAt, P.bad, 'Control lost', 0);
    g.beginPath(); H.forEach(function (p, i) { var x = X(p.m), yv = Y(Math.max(p.L, p.S)); i ? g.lineTo(x, yv) : g.moveTo(x, yv); });
    for (var k = H.length - 1; k >= 0; k--) g.lineTo(X(H[k].m), Y(H[k].S)); g.closePath();
    var gg = g.createLinearGradient(0, py0, 0, py1); gg.addColorStop(0, rgba(P.cap, 0.2)); gg.addColorStop(1, rgba(P.cap, 0.04)); g.fillStyle = gg; g.fill();
    function path(f) { var on = false; g.beginPath(); H.forEach(function (p) { var v = f(p); if (v == null) return; var x = X(p.m), yv = Y(v); on ? g.lineTo(x, yv) : g.moveTo(x, yv); on = true; }); }
    g.setLineDash([1, 4]); g.strokeStyle = rgba(P.riv, 0.6); g.lineWidth = 1.6; path(function (p) { return p.r && p.r.length ? Math.max.apply(null, p.r) : p.R; }); g.stroke(); g.setLineDash([]);
    [['C', P.ctrl, 2], ['S', P.safe, 2.6], ['L', P.cap, 3]].forEach(function (L) { g.strokeStyle = rgba(L[1], 0.2); g.lineWidth = L[2] + 6; path(function (p) { return p[L[0]]; }); g.stroke(); g.strokeStyle = L[1]; g.lineWidth = L[2]; path(function (p) { return p[L[0]]; }); g.stroke(); });
    var last = H[H.length - 1]; [['L', P.cap], ['S', P.safe]].forEach(function (L) { g.fillStyle = L[1]; g.beginPath(); g.arc(X(last.m), Y(last[L[0]]), 5, 0, 7); g.fill(); });
  }
  g.font = '500 13px ' + FONT_UI; var kx = px0;
  [['Capability', P.cap], ['Alignment', P.safe], ['Control', P.ctrl], ['Leading rival', P.riv]].forEach(function (k) { g.fillStyle = k[1]; g.fillRect(kx, 71, 14, 2); g.fillStyle = P.dim; g.fillText(k[0], kx + 20, 77); kx += g.measureText(k[0]).width + 46; });
  g.font = '500 13px ' + FONT_NUM; g.fillStyle = P.dim; g.textAlign = 'right'; g.fillText('seed ' + (s.initSeed != null ? s.initSeed : s.seed), px1, h - 58); g.textAlign = 'left';
  return cv;
}
var lastChartM = -1, lastChartDraw = 0;
function renderEraTrack() {
  var el = $('eratrack'); if (!el) return;
  var cur = S.eraOf(s.L);
  var h = S.ERAS.map(function (e, i) {
    var cls = 'estep';
    if (i < cur) cls += ' done';
    if (i === cur) cls += ' on';
    if (e.id === 'agents' || e.id === 'agi') cls += ' risk';
    if (e.id === 'asi') cls += ' danger';
    var label = { ml: 'ML', nn: 'Nets', llm: 'LLMs', agents: 'Agents', agi: 'AGI', asi: 'ASI' }[e.id] || e.name;
    var term = e.id === 'agi' ? 'agi' : e.id === 'asi' ? 'asi' : '';
    return '<div class="' + cls + '"' + (i === cur ? ' aria-current="step"' : '') + (term ? ' data-term="' + term + '" role="button" tabindex="0" aria-label="' + (term === 'agi' ? 'AGI' : 'ASI') + ' ' + (i ? e.L : '0') + (term === 'asi' ? ', superintelligence' : '') + ': what it means"' : '') + '><i class="ep"><b></b></i><span class="en">' + esc(label) + '</span> <span class="eL num">' + (i ? e.L : '0') + '</span></div>';
  }).join('');
  if (h !== renderEraTrack.last) { el.innerHTML = h; renderEraTrack.last = h; }
  var nx = S.ERAS[cur + 1], fr = nx ? Math.max(0, Math.min(1, (s.L - S.ERAS[cur].L) / (nx.L - S.ERAS[cur].L))) : 1;
  var on = el.querySelector('.estep.on'); if (on) on.style.setProperty('--p', fr.toFixed(3));
}
function applyPhase() {
  var era = S.ERAS[S.eraOf(s.L)];
  document.body.dataset.era = era ? era.id : '';
  document.body.classList.toggle('is-takeoff', S.has(s, 'autoresearch') && !s.ended && !s.hold);
  document.body.classList.toggle('is-lost', !!s.flags.controlLost);
  // one-time shift cues: a slow sweep the first time each state appears in this run
  var bd = document.body, tk = S.has(s, 'autoresearch') && !s.ended, lo = !!s.flags.controlLost && !s.ended;
  if (tk && !applyPhase.tk) { applyPhase.tk = true; if (s.t - (s.flags.takeoffAt || s.t) < 2) shiftCue('cue-takeoff'); }
  if (lo && !applyPhase.lo) { applyPhase.lo = true; if (s.stats.lostAt == null || s.t - s.stats.lostAt < 2) shiftCue('cue-lost'); }
  if (!tk) applyPhase.tk = false; if (!s.flags.controlLost) applyPhase.lo = false;
}
function shiftCue(c) { var bd = document.body; bd.classList.remove(c); void bd.offsetWidth; bd.classList.add(c); setTimeout(function () { bd.classList.remove(c); }, 2600); }
// v18.2: on phones, when large text leaves no room for both the era pill and the date, drop the pill (the era track below shows the era)
function fitTop() {
  var top = $('top'), e = $('era'), d = $('date'); if (!top || !e || !d) return;
  top.classList.remove('tight');
  if (getComputedStyle(e).display === 'none') return;
  var er = e.getBoundingClientRect(), dr = d.getBoundingClientRect();
  if (er.width && dr.left < er.right + 4) top.classList.add('tight');
}
window.addEventListener('resize', fitTop);
function syncScrollPad() {
  var chrome = $('chrome');
  var sticks = chrome && /sticky|fixed/.test(getComputedStyle(chrome).position);
  var top = (sticks ? chrome.getBoundingClientRect().height : 0) + 8;
  var bottom = 16;
  if (window.innerWidth <= 760) {
    var dock = $('dock'), nav = $('nav');
    if (nav) bottom += nav.getBoundingClientRect().height;
    if (dock && getComputedStyle(dock).display !== 'none') bottom += dock.getBoundingClientRect().height;
  } else {
    var ticker = $('ticker');
    if (ticker && getComputedStyle(ticker).display !== 'none') bottom += ticker.getBoundingClientRect().height;
  }
  if (window.innerWidth <= 760) { [$('coachcard'), $('brief')].forEach(function (c) { if (c && !c.hidden && getComputedStyle(c).position === 'fixed') bottom += c.getBoundingClientRect().height + 8; }); }   // v20: floating tutorial cards on phones
  var tkb = $('ticker') && $('ticker').querySelector('.tick-bar'); if (tkb) document.documentElement.style.setProperty('--tickH', Math.ceil(tkb.getBoundingClientRect().height) + 'px');
  document.documentElement.style.scrollPaddingTop = top + 'px';
  document.documentElement.style.setProperty('--chromeH', top + 'px');
  document.documentElement.style.scrollPaddingBottom = bottom + 'px';
  // v18.2: the page always ends above the fixed bars (dock, tabs, ticker), whatever height they wrap to
  var wrap = $('wrap');
  if (wrap && isLock()) { wrap.style.paddingBottom = ''; }   // v20: the locked desktop sizes itself in CSS
  else if (wrap) {
    wrap.style.paddingBottom = '';
    var have = parseFloat(getComputedStyle(wrap).paddingBottom) || 0, need = bottom + 12;
    if (have < need) wrap.style.paddingBottom = Math.ceil(need) + 'px';
  }
}
function renderEndWatch() {
  var el = $('endwatch'); if (!el) return;
  if (!S.endWatch || s.ended || s.pendingEnd || s.flags.controlLost) { el.hidden = true; el.classList.remove('show'); el.innerHTML = ''; el._h = ''; return; }
  var items = S.endWatch(s).slice(0, 2);
  if (!items.length) { el.hidden = true; el.classList.remove('show'); el.innerHTML = ''; el._h = ''; return; }
  var h = '<div class="kick">Approaching ending</div>';
  items.forEach(function (it) {
    h += '<div class="ew ' + esc(it.urgency || 'watch') + '"><div class="ew-lab"><b>' + esc(it.label) + '</b><span>' + esc(it.detail || '') + '</span></div><div class="bar" aria-hidden="true"><i style="width:' + Math.round(Math.max(0, Math.min(1, it.progress || 0)) * 100) + '%"></i></div></div>';
  });
  if (el._h !== h) { el.innerHTML = h; el._h = h; el.title = 'Approaching ending: ' + items.map(function (it) { return it.label + (it.detail ? ' (' + it.detail + ')' : ''); }).join('; '); }
  el.hidden = false;
  el.classList.add('show');
}
var endBeatOpen = false;
function closeEndBeat() {
  endBeatOpen = false;
  var el = $('endbeat'); if (el) { var had = el.classList.contains('show'); el.hidden = true; el.classList.remove('show'); document.body.classList.remove('eb-on'); if (had && !topLayer()) restoreFocus(); }
}
function showEndBeat() {
  var el = $('endbeat');
  if (!el || !s.pendingEnd) { finalizeEnd(); return; }
  endBeatOpen = true;
  paused = true;
  if ($('warnban')) $('warnban').classList.remove('show');
  if ($('eraban')) $('eraban').classList.remove('show');
  var id = s.pendingEnd.id;
  ui.autoplay = false;
  if (id !== 'treaty') { endBeatOpen = false; finalizeEnd(); return; }
  var en = S.ENDINGS[id] || {};
  var why = S.endReason ? S.endReason(s) : {};
  var title = en.title || 'The run is at a decision';
  if (id === 'rival') title = (s.flags.winner || 'A rival') + ' got there first';
  if (id === 'treaty') title = 'The pause has held';
  $('eb-k').textContent = S.dateStr(s.pendingEnd.t);
  $('eb-t').textContent = title;
  $('eb-why').textContent = why.beat || why.condition || '';
  $('eb-more').textContent = '';
  $('eb-more').hidden = true;
  var acts = $('eb-acts');
  if (id === 'treaty') {
    acts.innerHTML = '<button type="button" class="primary" data-eb="hold"><b>Hold the pause and end here</b><span>A hard-won, still-fragile outcome. This is the ending.</span></button>' +
      '<button type="button" class="tb" data-eb="extend"><b>Extend the cap another 12 months</b><span>Stay in the run under the treaty.</span></button>' +
      '<button type="button" class="tb" data-eb="lift"><b>Lift the cap and keep racing</b><span>Training can resume. Unused compute may run hot.</span></button>';
  } else {
    acts.innerHTML = '<button type="button" class="primary" data-eb="debrief">See the debrief</button>';
  }
  el.hidden = false;
  rememberFocus();
  el.classList.add('show'); document.body.classList.add('eb-on');
  focusInto(el, '#eb-acts button');
}
function finalizeEnd() {
  if (!s.ended) {
    if (!s.pendingEnd) return;
    S.confirmEnd(s, s.pendingEnd.id);
  }
  markFound(s.ended.id);
  if (s.ended.id === 'rival' && s.flags.rivalTier && s.flags.rivalTier !== 'pass') markFound(s.flags.rivalTier);
  if (s.ended.id === 'escape' && s.flags.escapeTier && s.flags.escapeTier !== 'pass') markFound(s.flags.escapeTier);
  wasEnded = true;
  closeEndBeat();
  closeEndSeq();
  if (ui) ui.autoplay = false;
  save();
  renderAll(true);
  playFinale();
}
function extendAndPlay() {
  if (!S.extendTreaty(s, 12)) return;
  ui.sawPending = false;
  closeEndBeat();
  paused = false;
  renderAll(true);
  save();
}
function liftAndPlay() {
  if (!S.liftTreaty(s)) return;
  ui.sawPending = false;
  closeEndBeat();
  paused = false;
  renderAll(true);
  save();
}

var padRaf = 0;
function renderAll(force) { gateNewsCheck(); renderGate(); if (force) { tw.money = s.money; tw.R = s.R; tw.K = s.K; tw.L = s.L; tw.S = s.S; } syncScrollPad(); applyPhase(); renderTop(); renderEraTrack(); renderLab(); renderStatus(); renderTakeoff(); renderAgents(); renderTiles(); renderRivals(); renderLabor(); renderInbox(force); renderProjects(force); renderNews(); syncDetailsAria(); renderLvSwitch(); renderWorldTabs(); renderBadges(); renderCoach(); placeCoachCard(); renderEndWatch(); renderLostCard(); renderLostStrip(); if (force || !s.hist.length || s.hist[s.hist.length - 1].m !== lastChartM) { lastChartM = s.hist.length ? s.hist[s.hist.length - 1].m : -1; drawChart($('chart'), false, !!force); } if (!padRaf) padRaf = requestAnimationFrame(function () { padRaf = 0; syncScrollPad(); }); }

// ------------------------------------------------------------ chart
function drawChart(cv, final, snap) {
  drawChart0(cv, final, snap);
  if (!cv || final || !s || (s.hist && s.hist.length >= 3)) return;
  var w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  var g = cv.getContext('2d'); g.save(); g.fillStyle = 'rgba(150,163,176,.85)'; g.font = '13px ' + FONT_UI; g.textAlign = 'center';
  g.fillText('Capability, alignment and control will trace here month by month.', w / 2, h / 2 - 6);
  g.fillStyle = 'rgba(120,132,145,.8)'; g.font = '12px ' + FONT_UI;
  g.fillText('Press play, or hire and add compute to get started.', w / 2, h / 2 + 14); g.restore();
}
var PAL = null;
function pal() {
  if (PAL) return PAL;
  var cs = getComputedStyle(document.documentElement);
  function v(n, d) { var x = cs.getPropertyValue(n).trim(); return x || d; }
  PAL = { cap: v('--cap', '#8cb2ff'), safe: v('--safe', '#5fd3a6'), ctrl: v('--ctrl', '#eaa6c6'), riv: v('--riv', '#d4a15f'), bad: v('--bad', '#ec6f68'), warn: v('--warn', '#e7bf5f'), sec: v('--sec', '#b49cff'),
    int: v('--int', '#7fd8e8'), ink: v('--ink', '#e9eef3'), mute: v('--mute', '#a9b4bf'), dim: v('--dim', '#7d8893'), line: v('--line', '#1b222b'), panel: v('--panel', '#0f1318') };
  return PAL;
}
function rgba(hex, a) { hex = hex.replace('#', ''); if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join(''); var n = parseInt(hex, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
var FONT_UI = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif', FONT_NUM = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
function drawChart0(cv, final, snap) {
  if (!cv) return; var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  var P = pal(), narrow = w < 520;
  var H = s.hist; if (H.length > 220) { var st0 = Math.ceil(H.length / 180), tmp = []; H.forEach(function (p, i) { if (i % st0 === 0 || i === H.length - 1) tmp.push(p); }); H = tmp; }
  // live head: the line grows with the animated readouts between monthly samples
  if (!final && H.length && !s.ended && s.t > H[H.length - 1].m + 0.02) {
    var lh = H[H.length - 1];
    H = H.concat([{ m: s.t, L: tw.L != null ? tw.L : s.L, S: tw.S != null ? tw.S : s.S, C: S.control(s), r: s.rivals.map(function (x) { return x.L; }), R: lh.R }]);
  }
  var pad = { l: 30, r: final ? 14 : (narrow ? 58 : 92), t: 16, b: 26 };
  function stamp(text, x, y, prefer) {
    text = String(text);
    var tw0 = g.measureText(text).width, minX = 4, maxX = w - 4;
    y = Math.max(8, Math.min(h - 6, y));
    var align = 'left', px = x;
    var fitsRight = x + tw0 <= maxX, fitsLeft = x - 4 - tw0 >= minX;
    if (prefer === 'right' || (!fitsRight && fitsLeft)) { align = 'right'; px = prefer === 'right' ? x : x - 4; }
    else if (!fitsRight && !fitsLeft) { px = Math.max(minX, maxX - tw0); }
    if (align === 'left' && px < minX) px = minX;
    var budget = align === 'right' ? px - minX : maxX - px;
    if (tw0 > budget + 0.5) { var t = text; while (t.length > 1 && g.measureText(t + '…').width > budget) t = t.slice(0, -1); text = t.length < text.length ? t.replace(/[ .,:;–—-]+$/, '') + '…' : t; }
    g.textAlign = align; g.fillText(text, px, y); g.textAlign = 'left';
  }
  function pill(text, x, y, col) {
    g.font = '600 10.5px ' + FONT_UI;
    var tw0 = g.measureText(text).width + 12, hh = 18, lim = (H.length ? X(H[H.length - 1].m) : w - pad.r) - 4;
    if (x + tw0 > lim) x = x - 10 - tw0;
    x = Math.max(pad.l + 2, x);
    g.fillStyle = rgba(P.panel, 0.92); g.strokeStyle = rgba(col, 0.55); g.lineWidth = 1;
    rr(x, y - hh / 2, tw0, hh, 9); g.fill(); g.stroke();
    g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(text, x + 6, y + 0.5);
  }
  function rr(x, y, ww, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + ww - r, y); g.quadraticCurveTo(x + ww, y, x + ww, y + r); g.lineTo(x + ww, y + hh - r); g.quadraticCurveTo(x + ww, y + hh, x + ww - r, y + hh); g.lineTo(x + r, y + hh); g.quadraticCurveTo(x, y + hh, x, y + hh - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
  var tEnd = s.t;
  if (s.ended && s.ended.t != null) tEnd = Math.max(tEnd, s.ended.t);
  if (s.pendingEnd && s.pendingEnd.t != null) tEnd = Math.max(tEnd, s.pendingEnd.t);
  if (s.hist && s.hist.length) tEnd = Math.max(tEnd, s.hist[s.hist.length - 1].m);
  var tMax = Math.max(final ? tEnd : s.t + 18, 48), tMin = 0;
  var X = function (t) { return pad.l + (t - tMin) / (tMax - tMin) * (w - pad.l - pad.r); };
  var top = 0; H.forEach(function (p) { if (p.L > top) top = p.L; if (p.r) p.r.forEach(function (v) { if (v > top) top = v; }); });
  var yMax = final ? 10.5 : Math.min(10.5, Math.max(top < 1.2 ? 1.6 : 2.6, Math.ceil((top * 1.25 + 0.6) * 2) / 2));
  if (s.L >= 6 || (s.hist && s.hist.some(function (p) { return p.C != null && p.C <= 9; }))) yMax = 10.5;
  if (!final) {
    var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var jump = cv._ym == null || rm || snap || Math.abs(cv._ym - yMax) > 1 || Math.abs(cv._ym - yMax) < 0.01;
    if (jump) cv._ym = yMax; else cv._ym += (yMax - cv._ym) * 0.18;
    yMax = cv._ym;
  }
  var Y = function (v) { return pad.t + (1 - Math.max(0, Math.min(yMax, v)) / yMax) * (h - pad.t - pad.b); };
  var x0 = pad.l, x1 = w - pad.r, yb = h - pad.b;
  g.lineJoin = 'round'; g.lineCap = 'round';
  // plot background: faint vertical wash
  var bg = g.createLinearGradient(0, pad.t, 0, yb); bg.addColorStop(0, 'rgba(255,255,255,0.018)'); bg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = bg; g.fillRect(x0, pad.t, x1 - x0, yb - pad.t);
  // era bands — alternating, with the risk eras tinted
  var ERA_TINT = ['rgba(255,255,255,0.012)', 'rgba(255,255,255,0.028)', 'rgba(255,255,255,0.012)', 'rgba(231,191,95,0.035)', 'rgba(236,111,104,0.035)', 'rgba(236,111,104,0.06)'];
  var erasDrawn = [];
  S.ERAS.forEach(function (e, i) {
    if (e.L > yMax) return;
    var yTop = Y(Math.min(yMax, (S.ERAS[i + 1] ? S.ERAS[i + 1].L : 10.5))), yBot = Y(e.L);
    g.fillStyle = ERA_TINT[i]; g.fillRect(x0, yTop, x1 - x0, yBot - yTop);
    if (!i) return;
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, Math.round(Y(e.L)) + 0.5); g.lineTo(x1, Math.round(Y(e.L)) + 0.5); g.stroke();
    g.font = '500 10.5px ' + FONT_NUM; g.fillStyle = P.dim; g.textBaseline = 'middle'; stamp(String(e.L), 6, Y(e.L));
    if (!final || w > 460) { g.font = '600 9.5px ' + FONT_UI; g.fillStyle = i >= 4 ? rgba(P.bad, 0.7) : i === 3 ? rgba(P.warn, 0.7) : rgba(P.mute, 0.62); stamp(e.name.toUpperCase(), x0 + 8, Y(e.L) - 9); erasDrawn.push(e.name); }
  });
  var last = H.length ? H[H.length - 1] : null;
  var rivTop = 0; if (last && last.r) last.r.forEach(function (v) { if (v > rivTop) rivTop = v; });
  cv._info = {
    yMax: yMax, w: w, h: h, dpr: dpr, padT: pad.t, padB: pad.b, padL: pad.l, padR: pad.r,
    eras: erasDrawn, ticks: S.ERAS.filter(function (e, i) { return i && e.L <= yMax; }).map(function (e) { return e.L; }),
    yL: last ? Y(last.L) : null, yS: last ? Y(last.S) : null, yC: last && last.C != null ? Y(last.C) : null,
    yRiv: rivTop ? Y(rivTop) : null,
    L: last ? last.L : null, S: last ? last.S : null, C: last && last.C != null ? last.C : null,
    plotTop: pad.t, plotBot: yb
  };
  if (5.5 <= yMax && (dataWallOn(s) || dataWallNear(s) || (final && H.some(function (p) { return p.L >= 5.5; })))) {
    g.strokeStyle = rgba(P.warn, 0.55); g.setLineDash([4, 4]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0, Y(5.5)); g.lineTo(x1, Y(5.5)); g.stroke(); g.setLineDash([]);
    if (!final) { g.font = '500 10.5px ' + FONT_UI; g.fillStyle = P.warn; stamp(dataWallOn(s) ? 'Data wall · growth halved' : 'Data wall at 5.5', x0 + 8, Y(5.5) + 10); }
  }
  // year ticks
  g.font = '500 10.5px ' + FONT_NUM; g.fillStyle = P.dim; g.textBaseline = 'alphabetic';
  var yStep = ((tMax - tMin) > 200 || (narrow && (tMax - tMin) > 120)) ? 4 : 2;
  var endYear = S.START_YEAR + Math.floor((tMax + 1e-6) / 12), yearTicks = [];
  for (var yy = S.START_YEAR; yy <= endYear; yy += yStep) { var ym = (yy - S.START_YEAR) * 12; if (ym <= tMax + 0.05) yearTicks.push({ m: ym, y: yy }); }
  var lastTickM = yearTicks.length ? yearTicks[yearTicks.length - 1].m : 0;
  if (final && tMax - lastTickM >= 8) yearTicks.push({ m: tMax, y: S.START_YEAR + Math.floor((tMax + 1e-6) / 12) });
  function yearAlign(tk, isLast) { return (isLast && tk.m / tMax > 0.88) ? 'right' : null; }
  function yearBox(tk, isLast) { var tw0 = g.measureText(String(tk.y)).width, x = X(tk.m); return yearAlign(tk, isLast) === 'right' ? { l: x - tw0, r: x } : { l: x, r: x + tw0 }; }
  var pruned = [];
  yearTicks.forEach(function (tk, i) { var lst = i === yearTicks.length - 1; if (pruned.length) { var a = yearBox(pruned[pruned.length - 1], false), b = yearBox(tk, lst); if (b.l - a.r < 8) { if (lst) pruned.pop(); else return; } } pruned.push(tk); });
  yearTicks = pruned;
  yearTicks.forEach(function (tk, i) {
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(Math.round(X(tk.m)) + 0.5, yb); g.lineTo(Math.round(X(tk.m)) + 0.5, yb + 4); g.stroke();
    stamp(String(tk.y), X(tk.m), h - 6, yearAlign(tk, i === yearTicks.length - 1));
  });
  if (final) cv.setAttribute('data-years', yearTicks.map(function (tk) { return tk.y; }).join(','));
  g.strokeStyle = 'rgba(255,255,255,0.09)'; g.beginPath(); g.moveTo(x0, yb + 0.5); g.lineTo(x1, yb + 0.5); g.stroke();
  g.textBaseline = 'middle';
  if (H.length < 2) { cv._geo = null; return; }
  var last = H[H.length - 1], u = S.unc(s), sl = S.slack(s);
  // self-improvement era: violet wash from takeoff onward
  if (s.flags.takeoffAt != null) {
    var tx = X(s.flags.takeoffAt), wash = g.createLinearGradient(tx, 0, Math.min(x1, tx + 160), 0);
    wash.addColorStop(0, rgba(P.sec, 0.10)); wash.addColorStop(1, rgba(P.sec, 0.03));
    g.fillStyle = wash; g.fillRect(tx, pad.t, X(last.m) - tx, yb - pad.t);
  }
  if (s.stats.lostAt != null) { var lx = X(s.stats.lostAt); g.fillStyle = rgba(P.bad, 0.06); g.fillRect(lx, pad.t, X(last.m) - lx, yb - pad.t); }
  // treaty span
  if (s.stats.treatyAt != null) {
    var t1 = s.treaty ? s.t : (s.stats.treatyEnd != null ? s.stats.treatyEnd : s.t);
    g.fillStyle = rgba(P.safe, 0.07); g.fillRect(X(s.stats.treatyAt), pad.t, X(t1) - X(s.stats.treatyAt), yb - pad.t);
    g.strokeStyle = rgba(P.safe, 0.35); g.beginPath(); g.moveTo(X(s.stats.treatyAt) + 0.5, pad.t); g.lineTo(X(s.stats.treatyAt) + 0.5, yb); g.stroke();
  }
  function path(key, sub) { var stt = false; g.beginPath(); H.forEach(function (p) { var v = sub ? sub(p) : p[key]; if (v == null) return; var x = X(p.m), y = Y(v); stt ? g.lineTo(x, y) : g.moveTo(x, y); stt = true; }); }
  // rivals
  for (var ri = 0; ri < s.rivals.length; ri++) {
    g.strokeStyle = rgba(P.riv, ri === 0 ? 0.5 : 0.28); g.lineWidth = ri === 0 ? 1.3 : 1; g.setLineDash(ri === 0 ? [] : [1, 3]);
    path(null, function (p) { return p.r ? p.r[ri] : (ri === 0 ? p.R : null); }); g.stroke();
  }
  g.setLineDash([]);
  // measurement band around alignment
  g.fillStyle = rgba(P.safe, 0.10); g.beginPath();
  H.forEach(function (p, i) { var x = X(p.m), y = Y(p.S + u); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  for (var i = H.length - 1; i >= 0; i--) g.lineTo(X(H[i].m), Y(H[i].S - u)); g.closePath(); g.fill();
  // gap region between alignment and capability
  g.beginPath(); H.forEach(function (p, i) { var x = X(p.m), y = Y(Math.max(p.L, p.S)); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  for (var k = H.length - 1; k >= 0; k--) g.lineTo(X(H[k].m), Y(H[k].S)); g.closePath();
  var gg = g.createLinearGradient(0, pad.t, 0, yb); gg.addColorStop(0, rgba(P.cap, 0.16)); gg.addColorStop(1, rgba(P.cap, 0.04)); g.fillStyle = gg; g.fill();
  // over the limit
  g.fillStyle = rgba(P.bad, 0.17);
  for (var j = 1; j < H.length; j++) { var a = H[j - 1], b = H[j]; if (b.L - b.S > sl) { g.beginPath(); g.moveTo(X(a.m), Y(a.L)); g.lineTo(X(b.m), Y(b.L)); g.lineTo(X(b.m), Y(Math.min(b.L, b.S + sl))); g.lineTo(X(a.m), Y(Math.min(a.L, a.S + sl))); g.closePath(); g.fill(); } }
  // limit line
  g.strokeStyle = 'rgba(233,238,243,0.28)'; g.setLineDash([2, 4]); g.lineWidth = 1; path(null, function (p) { return p.S + sl; }); g.stroke(); g.setLineDash([]);
  // main lines with a soft glow
  function stroke(key, col, wd) {
    g.save(); g.strokeStyle = rgba(col, 0.18); g.lineWidth = wd + 4; path(key); g.stroke(); g.restore();
    g.strokeStyle = col; g.lineWidth = wd; path(key); g.stroke();
  }
  stroke('C', P.ctrl, 1.6); stroke('S', P.safe, 2); stroke('L', P.cap, 2.4);
  // era crossings
  var prevE = 0; H.forEach(function (p) { var e = S.eraOf(p.L); if (e > prevE) { g.fillStyle = P.panel; g.strokeStyle = P.cap; g.lineWidth = 1.5; g.beginPath(); g.arc(X(p.m), Y(p.L), 3.4, 0, 7); g.fill(); g.stroke(); prevE = e; } });
  // event annotations
  var pillY = pad.t + 10;
  if (s.flags.takeoffAt != null) {
    var tkx = X(s.flags.takeoffAt);
    g.strokeStyle = rgba(P.sec, 0.6); g.setLineDash([2, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(tkx + 0.5, pad.t); g.lineTo(tkx + 0.5, yb); g.stroke(); g.setLineDash([]);
    pill(narrow || final ? 'Self-improvement' : 'Self-improvement begins', tkx + 5, pillY, P.sec); pillY += 22;
  }
  if (s.stats.lostAt != null) {
    var lsx = X(s.stats.lostAt);
    g.strokeStyle = rgba(P.bad, 0.7); g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(lsx + 0.5, pad.t); g.lineTo(lsx + 0.5, yb); g.stroke(); g.setLineDash([]);
    pill('Control lost', lsx + 5, pillY, P.bad); pillY += 22;
  }
  if (s.stats.treatyAt != null) pill('Treaty cap', X(s.stats.treatyAt) + 5, Math.max(pillY, pad.t + 10), P.safe);
  // v21: outside interventions (enacted measures, hearings, moratoria, treaty milestones): a faint rule up the plot and a mark on the axis
  var ints = (s.stats.ints || []), intXs = [];
  ints.forEach(function (it) {
    if (it.t < tMin - 0.5) return;
    var x = Math.round(X(it.t)) + 0.5; intXs.push(x);
    g.strokeStyle = rgba(P.int, 0.22); g.setLineDash([1, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x, pad.t + 4); g.lineTo(x, yb - 12); g.stroke(); g.setLineDash([]);
    g.fillStyle = P.int; g.beginPath(); g.moveTo(x, yb - 15); g.lineTo(x + 3.5, yb - 9); g.lineTo(x - 3.5, yb - 9); g.closePath(); g.fill();
  });
  if (cv._info) { cv._info.ints = intXs.length; cv._info.intXs = intXs; }
  // decisions, as a quiet rug along the axis
  g.fillStyle = rgba(P.riv, 0.7);
  s.stats.decisions.forEach(function (d) { var x = X(d.t), y = yb - 4; g.beginPath(); g.moveTo(x, y - 2.5); g.lineTo(x + 2.5, y); g.lineTo(x, y + 2.5); g.lineTo(x - 2.5, y); g.closePath(); g.fill(); });
  // heads
  [['L', P.cap, 3.6], ['S', P.safe, 3.2], ['C', P.ctrl, 2.8]].forEach(function (k) {
    if (last[k[0]] == null) return; var hx = X(last.m), hy = Y(last[k[0]]);
    g.fillStyle = rgba(k[1], 0.18); g.beginPath(); g.arc(hx, hy, k[2] + 4, 0, 7); g.fill();
    g.fillStyle = k[1]; g.beginPath(); g.arc(hx, hy, k[2], 0, 7); g.fill();
  });
  if (!final) {
    var labs = [{ y: Y(last.L), k: narrow ? '' : 'You', v: last.L.toFixed(1), c: P.cap }, { y: Y(last.S), k: narrow ? '' : 'Align', v: last.S.toFixed(1), c: P.safe }];
    if (last.C != null) labs.push({ y: Y(last.C), k: narrow ? '' : 'Control', v: last.C.toFixed(1), c: P.ctrl });
    var ld = 0; s.rivals.forEach(function (r, ix) { if (r.L > s.rivals[ld].L) ld = ix; });
    if (last.r) labs.push({ y: Y(last.r[ld]), k: narrow ? '' : s.rivals[ld].name.split(' ')[0], v: last.r[ld].toFixed(1), c: P.riv });
    labs.sort(function (a, b) { return a.y - b.y; }); for (var q = 1; q < labs.length; q++) if (labs[q].y - labs[q - 1].y < 15) labs[q].y = labs[q - 1].y + 15;
    var lx0 = X(last.m) + 10;
    labs.forEach(function (lb) {
      g.textBaseline = 'middle';
      if (lb.k) { g.font = '500 11px ' + FONT_UI; g.fillStyle = rgba(lb.c, 0.75); g.fillText(lb.k, lx0, lb.y); var kw = g.measureText(lb.k + ' ').width; g.font = '600 11.5px ' + FONT_NUM; g.fillStyle = lb.c; stamp(lb.v, lx0 + kw, lb.y); }
      else { g.font = '600 11.5px ' + FONT_NUM; g.fillStyle = lb.c; stamp(lb.v, lx0, lb.y); }
    });
  }
  cv._geo = { H: H, X: X, Y: Y, pad: pad, w: w, h: h, x0: x0, x1: x1, yb: yb, tMin: tMin, tMax: tMax, u: u, sl: sl };
  // hover readout
  if (cv._hx != null) drawReadout(g, cv, P);
  g.textAlign = 'left';
}
function drawReadout(g, cv, P) {
  var G = cv._geo; if (!G) return;
  var hx = Math.max(G.x0, Math.min(G.x1, cv._hx)), H = G.H;
  var t = G.tMin + (hx - G.x0) / (G.x1 - G.x0) * (G.tMax - G.tMin);
  var best = H[0]; H.forEach(function (p) { if (Math.abs(p.m - t) < Math.abs(best.m - t)) best = p; });
  if (t > H[H.length - 1].m + 1) best = H[H.length - 1];
  var px = G.X(best.m);
  g.strokeStyle = 'rgba(233,238,243,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(px) + 0.5, G.pad.t); g.lineTo(Math.round(px) + 0.5, G.yb); g.stroke();
  [['L', P.cap], ['S', P.safe], ['C', P.ctrl]].forEach(function (k) { if (best[k[0]] == null) return; g.fillStyle = P.panel; g.strokeStyle = k[1]; g.lineWidth = 2; g.beginPath(); g.arc(px, G.Y(best[k[0]]), 4, 0, 7); g.fill(); g.stroke(); });
  var gap = best.L - best.S;
  var rows = [['Capability', best.L.toFixed(2), P.cap], ['Alignment', best.S.toFixed(2), P.safe], ['Gap', (gap >= 0 ? '+' : '') + gap.toFixed(2), gap > G.sl ? P.bad : P.mute]];
  if (best.C != null) rows.push(['Control', best.C.toFixed(2), P.ctrl]);
  if (best.r && best.r.length) { var mi = 0; best.r.forEach(function (v, i) { if (v > best.r[mi]) mi = i; }); rows.push([(s.rivals[mi] ? s.rivals[mi].name.split(' ')[0] : 'Rival'), best.r[mi].toFixed(2), P.riv]); }
  var dec = s.stats.decisions.filter(function (d) { return Math.abs(d.t - best.m) <= 1.2; })[0];
  var itv = (s.stats.ints || []).filter(function (d) { return Math.abs(d.t - best.m) <= 1.2; })[0];
  cv._readInt = itv ? itv.title : null;
  var title = S.dateStr(best.m);
  g.font = '500 11.5px ' + FONT_UI;
  var bw = 168; if (dec) { g.font = '11px ' + FONT_UI; bw = Math.max(bw, Math.min(260, g.measureText(dec.title).width + 24)); }
  if (itv) { g.font = '11px ' + FONT_UI; bw = Math.max(bw, Math.min(260, g.measureText(itv.title).width + 24)); }
  var bh = 28 + rows.length * 17 + (dec ? 20 : 0) + (itv ? 20 : 0);
  var bx = px + 12; if (bx + bw > G.w - 6) bx = px - 12 - bw; bx = Math.max(6, bx);
  var by = G.pad.t + 4;
  g.save(); g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  g.fillStyle = 'rgba(14,18,23,0.96)'; g.beginPath(); var r = 8; g.moveTo(bx + r, by); g.arcTo(bx + bw, by, bx + bw, by + bh, r); g.arcTo(bx + bw, by + bh, bx, by + bh, r); g.arcTo(bx, by + bh, bx, by, r); g.arcTo(bx, by, bx + bw, by, r); g.closePath(); g.fill(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1; g.stroke();
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = '600 11px ' + FONT_NUM; g.fillStyle = P.ink; g.fillText(title, bx + 12, by + 15);
  rows.forEach(function (rw, i) {
    var yy = by + 34 + i * 17;
    g.fillStyle = rw[2]; g.beginPath(); g.arc(bx + 15, yy, 3, 0, 7); g.fill();
    g.font = '11.5px ' + FONT_UI; g.fillStyle = P.mute; g.textAlign = 'left'; g.fillText(rw[0], bx + 24, yy);
    g.font = '500 11.5px ' + FONT_NUM; g.fillStyle = P.ink; g.textAlign = 'right'; g.fillText(rw[1], bx + bw - 12, yy); g.textAlign = 'left';
  });
  if (dec) { g.font = '11px ' + FONT_UI; g.fillStyle = P.riv; var yy2 = by + 34 + rows.length * 17 + 4; var tt = dec.title; while (g.measureText(tt).width > bw - 24 && tt.length > 4) tt = tt.slice(0, -2); g.fillText(tt === dec.title ? tt : tt + '…', bx + 12, yy2); }
  if (itv) { g.font = '11px ' + FONT_UI; g.fillStyle = P.int; var yy3 = by + 34 + rows.length * 17 + 4 + (dec ? 20 : 0); var ti = itv.title; while (g.measureText(ti).width > bw - 24 && ti.length > 4) ti = ti.slice(0, -2); g.fillText(ti === itv.title ? ti : ti + '…', bx + 12, yy3); }
}
function bindChartHover(cv, final) {
  if (!cv || cv._hoverBound) return; cv._hoverBound = true;
  function at(ev) { var r = cv.getBoundingClientRect(); cv._hx = ev.clientX - r.left; drawChart(cv, final); }
  var noHover = window.matchMedia && matchMedia('(hover: none)').matches;
  cv.addEventListener('pointermove', function (ev) { if ((ev.pointerType === 'mouse' && !noHover) || cv._touchOn) at(ev); });
  cv.addEventListener('pointerdown', function (ev) { if (ev.pointerType !== 'mouse') { cv._touchOn = true; at(ev); clearTimeout(cv._touchT); cv._touchT = setTimeout(function () { cv._touchOn = false; cv._hx = null; drawChart(cv, final); }, 4500); } });
  cv.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { cv._hx = null; drawChart(cv, final); } });
  document.addEventListener('pointerdown', function (ev) { if (cv._touchOn && ev.target !== cv) { cv._touchOn = false; cv._hx = null; drawChart(cv, final); } });
}

// ------------------------------------------------------------ loop
var lastT = performance.now(), lastUI = 0, wasEnded = false;
function frame(now) {
  var dt = Math.min(0.25, (now - lastT) / 1000); lastT = now;
  var land = $("landing");
  var running = !s.ended && !s.pendingEnd && !modal && !paused && !tour.on && !endBeatOpen && (!land || land.hidden);
  if (running) {
    s.playMs = (s.playMs || 0) + dt * 1000;
    var spm = s.t < 18 ? 4 : SEC_PER_MONTH[S.eraOf(s.L)];   // a quicker first year and a half while you learn the controls
    if (ui.autoplay) acc += dt / 1.1 / S.STEP; else
    acc += dt * speed / spm / S.STEP;
    var n = Math.min(Math.floor(acc), 4000); acc -= n; if (acc > 50) acc = 0;
    var nIn = s.inbox.length;
    for (var i = 0; i < n; i++) {
      S.step(s);
      if (s.pendingCard) { var id = s.pendingCard; s.pendingCard = null; eraBeat(id); addNote(id); }
      if (s.pendingTip) { addNote(s.pendingTip); s.pendingTip = null; }
      if (s.ended || s.pendingEnd) { acc = 0; break; }
      if (s.inbox.length > nIn) { snd.event(); if (opts.autopause && !ui.autoplay) { paused = true; acc = 0; break; } }
      if (s.flags.controlLost && !ui.lostMoment) { acc = 0; break; }
      nIn = s.inbox.length;
    }
    noteTriggers(); checkMilestones();
  }
  ensureLostMoment();
  if (s.pendingEnd && ui && !ui.sawPending) {
    ui.sawPending = true;
    paused = true;
    acc = 0;
    var pendTone = (S.ENDINGS[s.pendingEnd.id] || {}).tone === 'good';
    snd.end(pendTone);
    save();
    renderAll(true);
    if (!modal) showEndBeat();
  }
  if (s.ended && !wasEnded) { wasEnded = true; markFound(s.ended.id); if (s.ended.id === 'rival' && s.flags.rivalTier && s.flags.rivalTier !== 'pass') markFound(s.flags.rivalTier); if (s.ended.id === 'escape' && s.flags.escapeTier && s.flags.escapeTier !== 'pass') markFound(s.flags.escapeTier); snd.end(S.ENDINGS[s.ended.id].tone === 'good'); save(); renderAll(true); if (!modal && !endBeatOpen) playEnding(); }
  counters(dt);
  if (snd.on && S.has(s, 'autoresearch') && !s.ended && !s.hold && !paused && now - (ui._pulseAt || 0) > (s.L >= 8 || s.flags.controlLost ? 2800 : 5200)) { ui._pulseAt = now; snd.pulse(); }
  if (now - lastUI > 120) { lastUI = now; renderAll(); }
  else if (!paused && !s.ended && !s.hold && now - lastChartDraw > 50) { var cvx = $('chart'); if (cvx && cvx.offsetParent) { lastChartDraw = now; drawChart(cvx); } }
  if (now - lastSave > 3000) save();
  requestAnimationFrame(frame);
}
window.addEventListener('resize', function () { syncScrollPad(); drawChart($('chart')); });
if (window.ResizeObserver && $('chrome')) { try { var roPad = new ResizeObserver(function () { syncScrollPad(); }); ['chrome', 'dock', 'nav', 'ticker'].forEach(function (id) { if ($(id)) roPad.observe($(id)); }); } catch (e) {} }
if (window.ResizeObserver && $('chartbox')) { try { var cbW = 0, cbH = 0, box = $('chartbox'); new ResizeObserver(function () { var w = box.clientWidth, h = box.clientHeight; if (w && h && (w !== cbW || h !== cbH)) { cbW = w; cbH = h; if (typeof s !== 'undefined' && s && $('chart')) drawChart($('chart'), false, true); } }).observe(box); } catch (e) {} }
window.addEventListener('orientationchange', function () { setTimeout(function () { syncScrollPad(); drawChart($('chart')); if (modal) syncModalHead(); }, 250); });
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });

// ------------------------------------------------------------ v20: viewport-locked desktop, switchers, badges, floating cards
// Desktop at 1200x650 and up fits one screen: the page never scrolls, only lists scroll inside their panels.
var LOCK_Q = '(min-width:1200px) and (min-height:650px)';
var lockMQ = window.matchMedia ? window.matchMedia(LOCK_Q) : null;
function isLock() { return !!(lockMQ && lockMQ.matches); }
function isPhone() { return window.innerWidth <= 760; }
function shown(el) { return !!(el && !el.hidden && el.getClientRects().length); }
// Deployment | Policy | Treaty: one at a time, each segment shows its live state
var SW_IDS = { deploy: 'deploy-sec', policy: 'lv-policy', treaty: 'lv-treaty' };
function swAvail(k) { var g = $(SW_IDS[k]); return !!g && !g.hidden; }
function renderLvSwitch() {
  var box = $('p-deploy'); if (!box || !s) return;
  ui.swSeen = ui.swSeen || {};
  ['deploy', 'treaty'].forEach(function (k) { if (swAvail(k) && !ui.swSeen[k]) { ui.swSeen[k] = 1; ui.lvsw = k; if (ui.lvswOff != null && !isPhone()) ui.lvswOff = false; } });
  var cur = ui.lvsw; if (!cur || !swAvail(cur)) cur = swAvail('deploy') ? 'deploy' : 'policy';
  ui.lvsw = cur;
  if (ui.lvswOff == null) ui.lvswOff = isPhone();   // phones start with the three folded under the switcher, so Lab fits a screen
  if (box.dataset.sw !== cur) box.dataset.sw = cur;
  var off = !!ui.lvswOff; if (box.hasAttribute('data-off') !== off) { if (off) box.setAttribute('data-off', ''); else box.removeAttribute('data-off'); }
  var dep = ['Cautious', 'Standard', 'Aggressive'][s.deploy] || '';
  var vals = { deploy: dep, policy: s.L >= 3 ? (S.polCount(s) ? S.polCount(s) + ' enacted' : 'rules ' + Math.round(s.Reg || 0)) : 'later', treaty: s.treaty ? 'in force' : s.summitAt != null ? 'summit set' : 'open' };
  ['deploy', 'policy', 'treaty'].forEach(function (k) {
    var b = $('sw-' + k); if (!b) return;
    var av = swAvail(k), on = k === cur && !off;
    if (b.hidden !== !av) b.hidden = !av;
    if (b.getAttribute('aria-selected') !== String(on)) { b.setAttribute('aria-selected', String(on)); b.classList.toggle('on', on); }
    var ti = k === cur ? 0 : -1; if (b.tabIndex !== ti) b.tabIndex = ti;
    setText($('sw-' + k + '-v'), vals[k]);
  });
}
function setLvSwitch(k, focus, tap) { if (!swAvail(k)) return; ui.lvswOff = tap && ui.lvsw === k && !ui.lvswOff && isPhone() ? true : false; ui.lvsw = k; renderLvSwitch();   /* on phones, tapping the open one folds it */ if (focus) { var b = $('sw-' + k); if (b) b.focus(); } if (ui.termOpen && ui.termAnchor) placeTerm(ui.termAnchor); }
function tabKeys(list, sel, attr, set) {
  list.addEventListener('keydown', function (e) {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return;
    var bs = [].filter.call(list.querySelectorAll(sel), function (b) { return !b.hidden; }); if (!bs.length) return;
    var i = bs.indexOf(document.activeElement); if (i < 0) return;
    var j = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
    e.preventDefault(); set(bs[j].getAttribute(attr), true);
  });
}
if ($('lv-sw')) { $('lv-sw').addEventListener('click', function (e) { var b = e.target.closest('[data-sw]'); if (b) setLvSwitch(b.dataset.sw, false, true); }); tabKeys($('lv-sw'), '[data-sw]', 'data-sw', setLvSwitch); }
// World: one readout at a time under the chart (News joins on phones, where there is no ticker)
var WT_TERM = { news: ['news', 'About the news'], tiles: ['tiles', 'About the impact readouts'], rivals: ['rivals', 'About the race'], labor: ['labor', 'About work automated'], agents: ['agents', 'About agents at work'] };
function wtAvail(k) { if (k === 'news') return !tickerShown(); if (k === 'agents') { var a = $('p-agents'); return !!a && a.style.display !== 'none'; } return true; }
function renderWorldTabs() {
  var w = $('world'); if (!w) return;
  var cur = ui.wtab;
  if (!cur || !wtAvail(cur)) cur = wtAvail('news') ? 'news' : 'tiles';
  if (ui.wtab !== cur) ui.wtab = cur;
  if (w.dataset.wt !== cur) w.dataset.wt = cur;
  ['news', 'tiles', 'rivals', 'labor', 'agents'].forEach(function (k) {
    var b = $('wt-' + k); if (!b) return;
    var av = wtAvail(k), on = k === cur;
    if (b.hidden !== !av) b.hidden = !av;
    if (b.getAttribute('aria-selected') !== String(on)) { b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('on', on); }
  });
  var inf = $('wt-info'), t = WT_TERM[cur];
  if (inf && inf.dataset.term !== t[0]) { inf.dataset.term = t[0]; inf.setAttribute('aria-label', t[1]); }
}
function setWorldTab(k, focus) {
  if (!wtAvail(k)) return; ui.wtab = k; ui.folded = ui.folded || {}; if (ui.folded[k]) { ui.folded[k] = false; applyFolds(); }
  renderWorldTabs(); if (focus) { var b = $('wt-' + k); if (b) b.focus(); }
  if (ui.termOpen) closeTerm();
}
if ($('wt-list')) { $('wt-list').addEventListener('click', function (e) { var b = e.target.closest('[data-wt]'); if (b) setWorldTab(b.dataset.wt); }); tabKeys($('wt-list'), '[data-wt]', 'data-wt', setWorldTab); }
// Badges: the inbox tab shows how long the soonest call has left; programs shows how many you can fund now
function canFundCount() { return S.PROJECTS.filter(function (p) { return S.visible(s, p) && S.canBuy(s, p.id); }).length; }
function renderBadges() {
  var n = s.inbox.length, live = !s.ended;
  var due = n ? Math.max(0, Math.ceil(Math.min.apply(null, s.inbox.map(function (x) { return x.due; })) - s.t)) : 0;
  var nc = $('navcnt');
  if (nc) { var nh = n ? n + ' · ' + due + ' mo<span class="sr-only"> left</span>' : ''; if (nc._h !== nh) { nc._h = nh; nc.innerHTML = nh; } nc.classList.toggle('show', n > 0 && live); nc.classList.toggle('hot', n > 0 && due <= 1); }
  var f = live ? canFundCount() : 0;
  var pc = $('navpcnt');
  if (pc) { var ph = f ? f + '<span aria-hidden="true"> ✓</span><span class="sr-only"> you can fund</span>' : ''; if (pc._h !== ph) { pc._h = ph; pc.innerHTML = ph; } pc.classList.toggle('show', f > 0); }
  var hc = $('progcnt');
  if (hc) { setText(hc, f + ' you can fund'); if (hc.hidden !== !f) hc.hidden = !f; }
}
// Floating cards. The tour and tutorial sit beside what they point at; a brief sits low over the centre column.
function floatNear(el, tg, gap) {
  gap = gap || 14;
  var vw = window.innerWidth, vh = window.innerHeight, tk = $('ticker'), bot = vh - (tk && tickerShown() ? tk.getBoundingClientRect().height : 0) - 8;
  var top0 = ($('chrome') ? $('chrome').getBoundingClientRect().bottom : 0) + 8;
  el.style.left = '0px'; el.style.top = '0px';
  var w = el.offsetWidth, h = el.offsetHeight, r = tg.getBoundingClientRect(), side, x, y;
  var inHead = !!tg.closest('#chrome');
  function clampY(v) { return Math.max(top0, Math.min(bot - h, v)); }
  if (inHead) { side = 'up'; y = r.bottom + gap; x = Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - 48)); }
  else if (vw - r.right - gap >= w + 12) { side = 'l'; x = r.right + gap; y = clampY(r.top + Math.min(24, r.height / 2 - 24)); }
  else if (r.left - gap >= w + 12) { side = 'r'; x = r.left - gap - w; y = clampY(r.top + Math.min(24, r.height / 2 - 24)); }
  else if (bot - r.bottom - gap >= h) { side = 'up'; y = r.bottom + gap; x = Math.max(12, Math.min(vw - w - 12, r.left)); }
  else { side = 'down'; y = Math.max(top0, r.top - gap - h); x = Math.max(12, Math.min(vw - w - 12, r.left)); }
  el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
  el.dataset.side = side;
  // the caret points at the middle of the target's visible edge
  if (side === 'l' || side === 'r') { var vt = Math.max(r.top, top0), vb = Math.min(r.bottom, bot); el.style.setProperty('--cy', Math.round(Math.max(18, Math.min(h - 18, vt + Math.min(36, (vb - vt) / 2) - y))) + 'px'); }
  else el.style.setProperty('--cx', Math.round(Math.max(20, Math.min(w - 20, r.left + Math.min(r.width / 2, 48) - x))) + 'px');
}
function clearFloat(el) { if (!el) return; el.classList.remove('float'); el.style.left = el.style.top = ''; el.removeAttribute('data-side'); el.style.removeProperty('--cy'); }
function placeCoachCard() {
  var cc = $('coachcard'); if (!cc) return;
  if (cc.hidden || !isLock() || ui.coach >= COACH.length) { if (cc.classList.contains('float')) clearFloat(cc); return; }
  var st = COACH[ui.coach], tg = st && $(st.t); if (!tg || !shown(tg)) { clearFloat(cc); return; }
  cc.classList.add('float'); floatNear(cc, tg);
}

function v20Relayout() { renderTakeoff.last = ''; if (s) renderAll(true); if (tour.on) showTourStep(); }
if (lockMQ) { try { lockMQ.addEventListener('change', v20Relayout); } catch (e) { try { lockMQ.addListener(v20Relayout); } catch (e2) {} } }
window.addEventListener('resize', function () { if (!s) return; placeCoachCard(); if (tour.on && isLock()) { var tg = document.querySelector('.tour-t'); if (tg) floatNear($('tour'), tg); } });

var hadSave = load();
if (!hadSave) { s = S.newGame(seedArg(), startMods()); ui = freshUI(); applyEndMode(); if (qs.has('nocoach')) { ui.coach = 5; addNote('ml'); } }
wasEnded = !!s.ended;
showTab(ui.tab || 'lab');
applyFolds();
renderAll(true);
bindChartHover($('chart'));
bindLanding();
if (!skipLanding()) showLanding(hadSave && !s.ended);
else hideLanding();
try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e0) {}
(function pinTop() { try { window.scrollTo(0, 0); } catch (e1) {} })();
requestAnimationFrame(function () { try { window.scrollTo(0, 0); } catch (e2) {} });
if (s.ended && skipLanding()) showEnd();
if ($('endbeat')) $('endbeat').addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-eb]'); if (!b) return;
  snd.init();
  var a = b.dataset.eb;
  if (a === 'hold' || a === 'debrief') finalizeEnd();
  else if (a === 'extend') extendAndPlay();
  else if (a === 'lift') liftAndPlay();
});
window.__takeoff = { chartInfo: function () { var cv = $('chart'); return cv && cv._info; }, get s() { return s; }, set s(v) { s = v; }, S: S, newRun: newRun, renderAll: renderAll, jit: jit, get modal() { return modal; }, ui: function () { return ui; }, opts: opts, setPaused: function (v) { paused = v; renderTop(); }, setSpeed: function (v) { speed = v; renderTop(); }, get paused() { return paused; }, showTab: showTab, hideLanding: hideLanding, showLanding: showLanding, showAssumptions: showAssumptions, showEnd: showEnd, showEndBeat: showEndBeat, finalizeEnd: finalizeEnd, playFinale: playFinale, finaleScript: finaleScript, endgame: endgame, applyEndMode: applyEndMode, showMenu: showMenu, toast: toast };
requestAnimationFrame(frame);
})();
