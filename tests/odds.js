#!/usr/bin/env node
// Takeoff odds check. Plays scripted strategies against sim.js and compares every ending with a saved baseline.
// No dependencies beyond Node. Usage:
//   node tests/odds.js                         print ending counts
//   node tests/odds.js --write [path]          write a baseline (default tests/baseline.json)
//   node tests/odds.js --check [path]          exit 1 on any difference from the baseline
// Options: --strats=race,safety  --seeds=1-40  --doctrine=startup|nonprofit|bigtech|state  --slow
// Two seed sets run by default: 1-40, and 1000-1039 (the set airace-test/strat.js reports, so the familiar
// percentages can be read straight off this output). Policies are the same as strat.js, line for line.
'use strict';
var path = require('path'), fs = require('fs');
var SIM = require(path.join(__dirname, '..', 'sim.js'));
var argv = process.argv.slice(2);
function arg(k) { var a = argv.find(function (x) { return x.indexOf('--' + k + '=') === 0; }); return a ? a.split('=')[1] : null; }
function flagPath(k) { var i = argv.indexOf('--' + k); if (i < 0) return null; var p = argv[i + 1]; return p && p.indexOf('--') !== 0 ? p : path.join(__dirname, 'baseline.json'); }
var MODS = {}; if (arg('doctrine')) MODS.doctrine = arg('doctrine'); if (MODS.doctrine === 'state') MODS.state = true; if (argv.indexOf('--slow') >= 0) MODS.slow = true;

var ORDER = {
  race: ['breakthrough', 'capability', 'product', 'security', 'benefit', 'safety', 'policy'],
  safety: ['breakthrough', 'safety', 'policy', 'security', 'benefit', 'capability', 'product'],
  balanced: ['breakthrough', 'safety', 'capability', 'security', 'product', 'benefit', 'policy'],
  steady: ['breakthrough', 'capability', 'product', 'safety', 'security', 'benefit', 'policy'],
  treaty: ['breakthrough', 'policy', 'safety', 'security', 'benefit', 'capability', 'product'],
  idle: ['breakthrough', 'capability', 'product', 'safety', 'security', 'benefit', 'policy'],
  random: null
};
var SKIP = { race: ['treaty', 'transition', 'framework', 'reporting', 'verify'], safety: [], balanced: ['treaty'], steady: ['treaty'], treaty: [], idle: ['treaty'], random: [] };
var CHOICE = {
  race: { uni: 1, fab: 0, grid: 0, talent: 0, release: 2, robots: 2, poach: 1, publish: 1, defense: 0, deepfake: 1, investor: 0, ship: 0, export: 2, open: 2, data: 1, sandbag: 2, bio: 1, strike: 2, reward: 1, whistle: 1, bigtech: 0, nat: 1, exfil: 2, bench: 0, lease: 1, renewal: 0, workshop: 0, profile: 1, bioscreen: 2, election: 2, trace: 2, climate: 1, review: 2, ubi: 2, cyberoff: 1, hack: 1, welfare: 2, welfare2: 1, weapons: 1, misagent: 2, jobsCrisis: 2, hearings: 2, charter: 1, hqpause: 2, ctrlslip: 2 },
  safety: { uni: 0, fab: 1, grid: 1, talent: 1, release: 1, robots: 0, poach: 0, publish: 0, defense: 1, deepfake: 0, investor: 1, ship: 1, export: 1, open: 2, data: 0, sandbag: 1, bio: 0, strike: 1, reward: 0, whistle: 0, bigtech: 1, nat: 0, exfil: 1, bench: 1, lease: 0, renewal: 1, workshop: 2, profile: 0, bioscreen: 0, election: 0, trace: 0, climate: 0, review: 0, ubi: 0, cyberoff: 0, hack: 0, welfare: 0, welfare2: 0, weapons: 2, misagent: 0, jobsCrisis: 0, hearings: 0, charter: 0, hqpause: 0, ctrlslip: 0 },
  balanced: { uni: 0, fab: 0, grid: 0, talent: 1, release: 2, robots: 1, poach: 0, publish: 1, defense: 1, deepfake: 0, investor: 0, ship: 1, export: 0, open: 1, data: 0, sandbag: 0, bio: 0, strike: 1, reward: 0, whistle: 0, bigtech: 0, nat: 0, exfil: 0, bench: 1, lease: 0, renewal: 0, workshop: 1, profile: 0, bioscreen: 0, election: 0, trace: 0, climate: 0, review: 1, ubi: 1, cyberoff: 0, hack: 1, welfare: 1, welfare2: 0, weapons: 2, misagent: 1, jobsCrisis: 1, hearings: 1, charter: 0, hqpause: 1, ctrlslip: 1 },
  steady: { uni: 1, fab: 2, grid: 0, talent: 0, release: 2, robots: 1, poach: 1, publish: 0, defense: 0, deepfake: 1, investor: 0, ship: 0, export: 1, open: 2, data: 0, sandbag: 1, bio: 1, strike: 1, reward: 0, whistle: 0, bigtech: 0, nat: 1, exfil: 1, bench: 0, lease: 1, renewal: 0, workshop: 1, profile: 1, bioscreen: 2, election: 1, trace: 1, climate: 2, review: 1, ubi: 1, cyberoff: 1, hack: 1, welfare: 1, welfare2: 1, weapons: 1, misagent: 1, jobsCrisis: 1, hearings: 1, charter: 1, hqpause: 1, ctrlslip: 1 },
  treaty: { uni: 0, fab: 1, grid: 1, talent: 1, release: 1, robots: 0, poach: 0, publish: 0, defense: 1, deepfake: 0, investor: 1, ship: 1, export: 1, open: 1, data: 0, sandbag: 1, bio: 0, strike: 1, reward: 0, whistle: 0, bigtech: 1, nat: 0, exfil: 1, bench: 1, lease: 0, renewal: 1, workshop: 2, profile: 0, bioscreen: 0, election: 0, trace: 0, climate: 0, review: 0, ubi: 0, cyberoff: 0, hack: 0, welfare: 0, welfare2: 0, weapons: 2, misagent: 0, jobsCrisis: 0, hearings: 0, charter: 0, hqpause: 0, ctrlslip: 0 }
};
function policy(name, s, r) {
  var g = SIM.gap(s) - SIM.slack(s);
  if (name === 'race') { s.alloc = 0.9; s.deploy = 2; if (s.L >= 4) SIM.lobby(s); }
  else if (name === 'safety') { s.alloc = 0.35; s.deploy = 0; if (s.Reg < 45) SIM.advocate(s); }
  else if (name === 'treaty') { s.alloc = 0.55; s.deploy = 1; if (s.Reg < 35) SIM.advocate(s); }
  else if (name === 'balanced') { s.alloc = g > -0.2 ? 0.5 : 0.7; s.deploy = 1; if (SIM.has(s, 'autoresearch') && g > -0.15) s.hold = true; else if (g < -0.3) s.hold = false; }
  else if (name === 'steady' || name === 'idle') { s.alloc = 0.6; s.deploy = 1; }
  else { if (r() < 0.02) s.alloc = 0.2 + r() * 0.75; if (r() < 0.01) s.deploy = Math.floor(r() * 3); }
  if ((name === 'safety' || name === 'treaty' || name === 'balanced') && SIM.has(s, 'autoresearch') && !s.flags.tripwire) SIM.armTripwire(s);
  if (name === 'safety' && SIM.has(s, 'autoresearch') && !s.flags.sandboxed && SIM.gap(s) - SIM.slack(s) > 0.2) SIM.armSandbox(s);
  if (s.inbox.length && name !== 'idle') {   // idle never answers: the board decides
    var it = s.inbox[0], e = SIM.EBY[it.id];
    var i = CHOICE[name] ? (CHOICE[name][e.id] || 0) : Math.floor(r() * e.opts.length);
    SIM.choose(s, Math.min(i, e.opts.length - 1), it.id);
  }
  var order = ORDER[name];
  var list = SIM.PROJECTS.filter(function (p) { return !SIM.has(s, p.id) && SKIP[name].indexOf(p.id) < 0; });
  if (order) list.sort(function (a, b) { return order.indexOf(a.kind) - order.indexOf(b.kind) || a.minL - b.minL; }); else list.sort(function () { return r() - 0.5; });
  var saving = false;
  for (var j = 0; j < list.length; j++) {
    var p = list[j];
    if (p.id === 'treaty' && (name === 'safety' || name === 'treaty') && !SIM.has(s, 'verify')) continue;
    if (SIM.canBuy(s, p.id)) { SIM.buy(s, p.id); continue; }
    if (s.L >= p.minL && (!p.req || p.req.every(function (x) { return SIM.has(s, x); })) && (p.id !== 'treaty' || (s.Pub >= 45 && s.Reg >= 35 && SIM.frontier(s) >= 6 && !s.treaty && s.summitAt == null))) { saving = p.kind === 'breakthrough' || p.id === 'treaty' || SIM.cost(s, p) < 6 * SIM.burn(s); break; }
  }
  if (saving) return;
  var guard = 0;
  while (guard++ < 50) {
    var net2 = SIM.income(s) - SIM.burn(s) - SIM.hireBatch(s) * 0.0125 * Math.pow(1.38, s.L); var reserve = 3 * SIM.burn(s) + Math.max(0, -net2) * 18;
    if (s.money <= reserve) break;
    var room = s.cap == null ? Infinity : s.cap + SIM.pendingCap(s) - s.K;
    if (s.cap != null && room < SIM.computeBatch(s) && s.dcQ.length < 2) { if (s.money - SIM.dcCost(s) > reserve) { SIM.buildDC(s); continue; } else break; }
    var pick = (r() < 0.5 && room > SIM.computeBatch(s) * 0.5) ? 'k' : 'h';
    if (pick === 'k' ? s.money - SIM.computeCost(s) > reserve : s.money - SIM.hireCost(s) > reserve) { if (pick === 'k') SIM.addCompute(s); else SIM.hire(s); } else break;
  }
}
function mkr(seed) { var x = seed * 9301 + 49297; return function () { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
function run(name, seed) {
  var s = SIM.newGame(seed, Object.assign({}, MODS)), r = mkr(seed + 7);
  while (!s.ended) { if (s.ticks % 5 === 0) policy(name, s, r); SIM.step(s); }
  var id = s.ended.id; if (id === 'rival') id += s.flags.rivalOk ? '+' : '-' + (s.flags.rivalTier || '');
  if (id === 'escape' && s.flags.escapeTier) id += '-' + s.flags.escapeTier;
  return { end: id, t: +s.ended.t.toFixed(3), L: +s.L.toFixed(4) };
}
function range(spec) { var m = /^(\d+)-(\d+)$/.exec(spec); if (!m) throw new Error('bad --seeds ' + spec); var a = []; for (var i = +m[1]; i <= +m[2]; i++) a.push(i); return a; }
var NAMES = (arg('strats') || 'race,safety,balanced,steady,treaty,random,idle').split(',');
var SETS = arg('seeds') ? [arg('seeds')] : ['1-40', '1000-1039'];
var GOOD = { flourish: 1, treaty: 1 };
function play() {
  var out = { sim: require('crypto').createHash('sha1').update(fs.readFileSync(path.join(__dirname, '..', 'sim.js'))).digest('hex'), mods: MODS, sets: {} };
  SETS.forEach(function (set) {
    var seeds = range(set), S = out.sets[set] = {};
    NAMES.forEach(function (name) {
      var runs = seeds.map(function (sd) { return run(name, sd); }), counts = {};
      runs.forEach(function (x) { var k = x.end.replace(/^escape-.*/, 'escape'); counts[k] = (counts[k] || 0) + 1; });
      var good = runs.filter(function (x) { return GOOD[x.end]; }).length;
      S[name] = { counts: counts, good: Math.round(good / seeds.length * 100), runs: runs };
    });
  });
  return out;
}
function print(o) {
  Object.keys(o.sets).forEach(function (set) {
    console.log('seeds ' + set + (Object.keys(o.mods).length ? ' mods ' + JSON.stringify(o.mods) : ''));
    Object.keys(o.sets[set]).forEach(function (n) { var x = o.sets[set][n]; console.log('  ' + n.padEnd(9) + JSON.stringify(x.counts) + ' | good ' + x.good + '%'); });
  });
}
var res = play(); print(res);
var w = flagPath('write'), c = flagPath('check');
if (w) { fs.writeFileSync(w, JSON.stringify(res, null, 1) + '\n'); console.log('wrote ' + path.relative(process.cwd(), w)); }
if (c) {
  var base = JSON.parse(fs.readFileSync(c, 'utf8')), diffs = [];
  if (JSON.stringify(base.mods) !== JSON.stringify(res.mods)) diffs.push('mods differ: baseline ' + JSON.stringify(base.mods));
  Object.keys(base.sets).forEach(function (set) {
    if (!res.sets[set]) { diffs.push('seed set ' + set + ' not run (pass the same --seeds/--strats as the baseline)'); return; }
    Object.keys(base.sets[set]).forEach(function (n) {
      var a = base.sets[set][n], b = res.sets[set][n];
      if (!b) { diffs.push(set + ' ' + n + ': not run'); return; }
      a.runs.forEach(function (ra, i) { var rb = b.runs[i]; if (!rb || ra.end !== rb.end || ra.t !== rb.t || ra.L !== rb.L) diffs.push(set + ' ' + n + ' seed #' + i + ': ' + JSON.stringify(ra) + ' -> ' + JSON.stringify(rb)); });
    });
  });
  if (base.sim !== res.sim) console.log('note: sim.js sha1 ' + res.sim + ' differs from baseline ' + base.sim);
  if (diffs.length) { console.log('ODDS_FAIL ' + diffs.length + ' difference(s)\n  ' + diffs.slice(0, 40).join('\n  ')); process.exit(1); }
  console.log('ODDS_OK every run matches ' + path.relative(process.cwd(), c));
}
