#!/usr/bin/env node
// Takeoff explainer check. No dependencies beyond Node. Usage: node tests/terms.js
// Fails (exit 1) when:
//  - a data-term value used in index.html or game.js has no TERMS entry in game.js
//  - a panel (.panel, or a .panel-h heading block) has no explainer trigger (a data-term control) in its heading
//  - a status cell in #status (other than the Gated shortcut, which opens Programs) has no data-term
//  - a TERMS entry is missing its title or body, or has a "now" that is not a function
'use strict';
var fs = require('fs'), path = require('path');
var dir = path.join(__dirname, '..');
var html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
var js = fs.readFileSync(path.join(dir, 'game.js'), 'utf8');
var fails = [], warns = [];

// 1. TERMS keys, read from the object literal with a small string-aware brace matcher
function objectAt(src, marker) {
  var i = src.indexOf(marker); if (i < 0) return null;
  var start = src.indexOf('{', i), depth = 0, q = null;
  for (var j = start; j < src.length; j++) {
    var c = src[j];
    if (q) { if (c === '\\') { j++; continue; } if (c === q) q = null; continue; }
    if (c === '\'' || c === '"' || c === '`') { q = c; continue; }
    if (c === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(start, j + 1); }
  }
  return null;
}
var body = objectAt(js, 'var TERMS = {');
if (!body) { console.log('TERMS_FAIL no TERMS object in game.js'); process.exit(1); }
var TERMS = Function('"use strict"; var S = {}, s = null, fm = String, fmtN = String, tierSpan = String, gapState = function () { return {}; }; return (' + body + ');')();
var keys = Object.keys(TERMS);
keys.forEach(function (k) {
  var d = TERMS[k];
  if (!d.t || !d.b) fails.push('TERMS.' + k + ' needs t and b');
  if (d.now && typeof d.now !== 'function') fails.push('TERMS.' + k + '.now is not a function');
  if (!d.open && !(d.good && d.moves)) fails.push('TERMS.' + k + ' needs good and moves (or an open question)');
});

// 2. every data-term in use has an entry
var used = {};
function use(v, where) { (used[v] = used[v] || []).push(where); }
(html.match(/data-term="([^"]+)"/g) || []).forEach(function (m) { use(m.slice(11, -1), 'index.html'); });
(js.match(/data-term="([a-z0-9]+)"/gi) || []).forEach(function (m) { use(m.slice(11, -1), 'game.js'); });
// dynamic uses: the tile map, takeoff rows (last argument of row(...)), and era-track terms
var tileMap = objectAt(js, 'var TILE_TERM = {');
if (tileMap) (tileMap.match(/'([a-z0-9]+)'/g) || []).forEach(function (m) { use(m.slice(1, -1), 'game.js TILE_TERM'); });
(js.match(/h \+= row\([^\n]*?'([a-z]+)'\);/g) || []).forEach(function (m) { use(/'([a-z]+)'\);$/.exec(m)[1], 'game.js row()'); });
(js.match(/var term = e\.id === '(\w+)' \? '(\w+)' : e\.id === '(\w+)' \? '(\w+)'/g) || []).forEach(function (m) { var x = /'(\w+)' \? '(\w+)' : e\.id === '(\w+)' \? '(\w+)'/.exec(m); use(x[2], 'game.js era track'); use(x[4], 'game.js era track'); });
Object.keys(used).forEach(function (v) { if (!TERMS[v]) fails.push('data-term="' + v + '" (' + used[v][0] + ') has no TERMS entry'); });
keys.forEach(function (k) { if (!used[k]) warns.push('TERMS.' + k + ' is never used by a data-term'); });

// 3. every panel heading carries an explainer trigger
function tagBlock(src, at) { // the first <h2>…</h2> after index `at`
  var a = src.indexOf('<h2', at), b = src.indexOf('</h2>', a); return a < 0 || b < 0 ? '' : src.slice(a, b);
}
var re = /<div class="(panel[^"]*|panel-h[^"]*)" id="([^"]+)"/g, m, panels = 0;
while ((m = re.exec(html))) {
  panels++;
  var h2 = tagBlock(html, m.index), next = html.indexOf('<div class="panel', m.index + 10);
  var h2At = html.indexOf('<h2', m.index);
  if (!h2 || (next > 0 && h2At > next)) { fails.push('#' + m[2] + ' has no heading'); continue; }
  if (!/data-term="[^"]+"/.test(h2)) fails.push('#' + m[2] + ' heading has no explainer (data-term) control');
}
if (panels < 10) fails.push('only ' + panels + ' panels found; the markup changed shape');

// 4. every status cell explains itself
var st = /<div id="status"[\s\S]*?<\/div>\n/.exec(html);
if (!st) fails.push('#status not found');
else (st[0].match(/<button[^>]*class="st [^"]*"[^>]*>/g) || []).forEach(function (b) { if (/id="st-gated"/.test(b)) return; if (!/data-term="/.test(b)) fails.push('status cell without data-term: ' + b.slice(0, 80)); });

console.log('terms ' + keys.length + ' · data-term values in use ' + Object.keys(used).length + ' · panels ' + panels);
warns.forEach(function (w) { console.log('warn: ' + w); });
if (fails.length) { console.log('TERMS_FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('TERMS_OK every data-term has an entry, every panel heading and status cell has an explainer');
