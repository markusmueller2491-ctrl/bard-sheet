// Turns your own rulebook PDFs into private/rulebook.json, which the app loads on the iPad.
//   node tools/make-rulebook.mjs [folder with the PDFs, private/books if left out] [folder for the page cache]
// Windows or Mac: read-pages.ps1 and mac.js use the text recognition and spell checker built into each. Nothing leaves this computer.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { CLASSES } from '../classes.js';
import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.dirname(here);
const pdfs = process.argv[2] || path.join(root, 'private', 'books'), cache = process.argv[3] || path.join(root, 'private', 'pages');
const MAC = process.platform === 'darwin';
if (!MAC && process.platform !== 'win32') { console.error('This script needs Windows or a Mac, for their built-in text recognition.'); process.exit(1); }
const powershell = (script, ...a) => ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, script), ...a]];
const osascript = (...a) => ['osascript', ['-l', 'JavaScript', path.join(here, 'mac.js'), ...a]];
const readCommand = ([pdf, first, last, out]) => MAC ? osascript('pages', pdf, first, last, out) : powershell('read-pages.ps1', '-Pdf', pdf, '-First', first, '-Last', last, '-Out', out);
const wordsCommand = (from, to) => MAC ? osascript('words', from, to) : powershell('check-words.ps1', '-In', from, '-Out', to);
// The Mac holds on to every page picture until a batch is done, so its batches are smaller and fewer.
const BATCH = MAC ? 5 : 15, WORKERS = Math.max(1, Math.min(MAC ? 3 : 6, os.cpus().length - 2));
// Page numbers count from the start of the PDF, not the printed ones. Subclasses are searched for by their headings, in the pages with the classes.
const BOOKS = [
  { id: 'phb', source: 'PHB', find: /Core Rulebooks.*\.pdf$/i, spells: [191, 268], feats: [152, 161], look: [[28, 125]] },
  { id: 'xge', source: 'XGE', find: /Xanathar.*\.pdf$/i, spells: [150, 174], feats: [72, 77], look: [[5, 66]] },
  { id: 'tce', source: 'TCE', find: /Tasha.*cauldron.*\.pdf$/i, spells: [108, 120], feats: [82, 87], look: [[6, 82]] },
];
const MORE = JSON.parse(fs.readFileSync(path.join(root, 'more.json'), 'utf8')), LISTED = Object.keys(MORE.spellClasses);
const FEATS = {
  phb: ['Actor', 'Alert', 'Athlete', 'Charger', 'Crossbow Expert', 'Defensive Duelist', 'Dual Wielder', 'Dungeon Delver', 'Durable', 'Elemental Adept', 'Grappler', 'Great Weapon Master', 'Healer', 'Heavily Armored', 'Heavy Armor Master', 'Inspiring Leader', 'Keen Mind', 'Lightly Armored', 'Linguist', 'Lucky', 'Mage Slayer', 'Magic Initiate', 'Martial Adept', 'Medium Armor Master', 'Mobile', 'Moderately Armored', 'Mounted Combatant', 'Observant', 'Polearm Master', 'Resilient', 'Ritual Caster', 'Savage Attacker', 'Sentinel', 'Sharpshooter', 'Shield Master', 'Skilled', 'Skulker', 'Spell Sniper', 'Tavern Brawler', 'Tough', 'War Caster', 'Weapon Master'],
  xge: ['Bountiful Luck', 'Dragon Fear', 'Dragon Hide', 'Drow High Magic', 'Dwarven Fortitude', 'Elven Accuracy', 'Fade Away', 'Fey Teleportation', 'Flames of Phlegethos', 'Infernal Constitution', 'Orcish Fury', 'Prodigy', 'Second Chance', 'Squat Nimbleness', 'Wood Elf Magic'],
  tce: ['Artificer Initiate', 'Chef', 'Crusher', 'Eldritch Adept', 'Fey Touched', 'Fighting Initiate', 'Gunner', 'Metamagic Adept', 'Piercer', 'Poisoner', 'Shadow Touched', 'Skill Expert', 'Slasher', 'Telekinetic', 'Telepathic'],
};
// The open rules dropped the wizards' names.
const ALIAS = { "melf's acid arrow": 'Acid Arrow', "bigby's hand": 'Arcane Hand', "mordenkainen's sword": 'Arcane Sword', "nystul's magic aura": "Arcanist's Magic Aura", "evard's black tentacles": 'Black Tentacles', "tenser's floating disk": 'Floating Disk', "otiluke's freezing sphere": 'Freezing Sphere', "tasha's hideous laughter": 'Hideous Laughter', "drawmij's instant summons": 'Instant Summons', "otto's irresistible dance": 'Irresistible Dance', "mordenkainen's magnificent mansion": 'Magnificent Mansion', "mordenkainen's faithful hound": 'Faithful Hound', "mordenkainen's private sanctum": 'Private Sanctum', "otiluke's resilient sphere": 'Resilient Sphere', "leomund's secret chest": 'Secret Chest', "rary's telepathic bond": 'Telepathic Bond', "leomund's tiny hut": 'Tiny Hut' };

/* 1. Read the pages, several at a time, skipping those in the cache */
const pageFile = (b, n) => path.join(cache, b.id, String(n).padStart(4, '0') + '.json'), pagesOf = ([a, z]) => Array.from({ length: z - a + 1 }, (_, i) => a + i);
async function readPages(wanted) { // pairs of a book and its page ranges
  const jobs = []; if (!process.argv[2]) fs.mkdirSync(pdfs, { recursive: true });
  for (const [b, ranges] of wanted) {
    const pdf = fs.readdirSync(pdfs).find(f => b.find.test(f));
    const out = path.join(cache, b.id); fs.mkdirSync(out, { recursive: true });
    const missing = [...new Set(ranges.flatMap(pagesOf))].filter(n => !fs.existsSync(pageFile(b, n)));
    if (missing.length && !pdf) throw new Error(`No PDF found for ${b.source} in ${pdfs}`);
    for (let i = 0; i < missing.length; i++) { const first = missing[i]; let last = first; while (missing[i + 1] === last + 1 && last - first < BATCH - 1) last = missing[++i]; jobs.push([path.join(pdfs, pdf), first, last, out]); }
  }
  if (jobs.length) console.log(`Reading ${jobs.reduce((n, j) => n + j[2] - j[1] + 1, 0)} pages. This takes a few minutes.`);
  const worker = async () => { for (let j; (j = jobs.shift());) await new Promise((ok, no) => {
    const p = spawn(...readCommand(j.map(String)), { stdio: ['ignore', 'inherit', 'pipe'] }); p.stderr.on('data', d => { const t = String(d).split('\n').filter(l => l && !/XType: auto-activating/.test(l)).join('\n'); if (t) console.error(t); });
    p.on('exit', c => c ? no(new Error(`Pages ${j[1]} to ${j[2]} could not be read`)) : ok());
  }); };
  await Promise.all(Array.from({ length: WORKERS }, worker));
}

/* 2. Words to lines: straighten the page, then go column by column */
const median = a => a.sort((x, y) => x - y)[a.length >> 1] || 0;
function pageLines(file) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')), W = d.width, L = d.lines.map(l => Array.isArray(l[0]) ? l : [l]);
  const tilt = median(L.filter(l => l.length > 5).map(l => { const s = l.filter(w => w[3] < 90), p = s[0], q = s.at(-1); return s.length > 1 ? (q[1] + q[3] - p[1] - p[3]) / (q[0] - p[0]) : 0; }));
  const starts = {}; L.forEach(l => { if (l[0][0] > W * .42 && l[0][0] < W * .62) { const k = Math.round(l[0][0] / 40); starts[k] = (starts[k] || 0) + 1; } });
  const top = Object.entries(starts).sort((a, b) => b[1] - a[1])[0], split = top ? top[0] * 40 - 90 : W / 2;
  // A recognised line stays whole, unless it runs across both columns.
  const pieces = L.flatMap(l => { const k = l.findIndex((w, i) => i && w[0] >= split && l[i - 1][0] + l[i - 1][2] < w[0] - 60 && l[0][0] < split); return k > 0 ? [l.slice(0, k), l.slice(k)] : [l]; })
    .map(l => ({ x: l[0][0], end: l.at(-1)[0] + l.at(-1)[2], mid: median(l.map(w => w[1] + w[3] / 2)) - tilt * l[0][0], text: l.map(w => w[4]).join(' ') }));
  return [pieces.filter(p => p.x < split), pieces.filter(p => p.x >= split)].flatMap(col => {
    const lines = [], left = median(col.map(p => p.x));
    for (const p of col.sort((a, b) => a.mid - b.mid)) { const l = lines.at(-1); if (l && p.mid - l[0].mid < 34 && l.every(o => p.x > o.end - 12 || o.x > p.end - 12)) l.push(p); else lines.push([p]); }
    return lines.map(l => { l.sort((a, b) => a.x - b.x); return { text: l.map(p => p.text).join(' '), indent: l[0].x - left, y: l[0].mid / d.height, page: +path.basename(file, '.json') }; });
  });
}
const running = l => /^\W*\d{1,3}\W*$/.test(l.text) || (l.y < .06 || l.y > .93) && /(PART|CHAPTER|APPENDIX)|\| *\w+$/i.test(l.text);

/* 3. Repair slips. Trusted words: the open rules and the computer's English spell checker */
const SRD = JSON.parse(fs.readFileSync(path.join(root, 'spells.json'), 'utf8'));
const WORD = /[A-Za-zÀ-ÿ}]+(?:['’][A-Za-z]+)?/g, low = w => w.toLowerCase().replace('’', "'");
const srdCount = new Map(), bookCount = new Map(), bump = (m, t) => { for (const w of t.match(WORD) || []) m.set(low(w), (m.get(low(w)) || 0) + 1); };
SRD.forEach(s => bump(srdCount, s.name + ' ' + s.text + ' ' + s.comps));
let valid = new Set();
// Words of the open rules outside the spells, such as bard. They count as right, but do not weigh in when a word is repaired.
const openWords = new Set((fs.readFileSync(path.join(root, 'browse.json'), 'utf8') + fs.readFileSync(path.join(root, 'more.json'), 'utf8')).match(WORD).map(low));
const known = w => srdCount.has(w) || valid.has(w) || openWords.has(w) || /'s$/.test(w) && known(w.slice(0, -2));
const SWAP = [['c', 'e'], ['i', 'l'], ['l', 'i'], ['i', 't'], ['t', 'i'], ['h', 'b'], ['b', 'h'], ['rn', 'm'], ['m', 'rn'], ['}', 'y'], ['j', 'y'], ['ii', 'n'], ['li', 'h'], ['f', 't'], ['l', 't'], ['t', 'l'], ['a', 'o'], ['o', 'a'], ['n', 'u'], ['u', 'n'], ['v', 'y'], ['é', 'e'], ['ä', 'a'], ['ö', 'o'], ['vv', 'w'], ['cl', 'd'], ['q', 'g'], ['g', 'q'], ['e', 'c'], ['yv', 'w'], ['cor', 'conj']];
const step = w => SWAP.flatMap(([a, b]) => { const out = []; for (let i = w.indexOf(a); i >= 0; i = w.indexOf(a, i + 1)) out.push(w.slice(0, i) + b + w.slice(i + a.length)); return out; });
// Several c for e in one word is the usual slip in these scans, so all combinations of that one are tried.
const cToE = w => [...w].reduce((all, ch) => all.length > 64 ? all.map(p => p + ch) : all.flatMap(p => ch === 'c' ? [p + 'c', p + 'e'] : [p + ch]), ['']);
const splits = w => Array.from({ length: Math.max(0, w.length - 1) }, (_, i) => [w.slice(0, i + 1), w.slice(i + 1)]).filter(([a, b]) => (srdCount.get(a) || 0) > 60 && (srdCount.get(b) || 0) > 3 && (a.length > 1 || a === 'a'));
const guesses = w => [...new Set([...cToE(w), ...step(w), ...cToE(w).slice(1).flatMap(step)])].filter(x => x !== w);
function spellcheck(words) {
  const a = path.join(cache, 'words.txt'), b = path.join(cache, 'unknown.txt'); fs.writeFileSync(a, words.join('\r\n'), 'utf8');
  const r = spawnSync(...wordsCommand(a, b), { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('The spell checker did not run: ' + (r.stderr || r.error?.message));
  const bad = new Set(fs.readFileSync(b, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)); return words.filter(w => !bad.has(w));
}
const digits = t => t.replace(/\b(?:M\/|VV|\\N|\\A\/|W\/)(?=h?en\b|hile\b|hat\b|ith\b)/g, 'W').replace(/([a-z)])\. (?=[a-z]{2,})/g, (m, a, i, all) => /\b(ft|vs|lb|e\.g|i\.e)$/.test(all.slice(0, i + 1)) ? m : a + ', ').replace(/n['’•·]? ?['’]? ?t\b/g, m => /['’•·]/.test(m) ? "n't" : m).replace(/\b[lI|]d(?=[\dIlOo ])/g, '1d').replace(/\bd[lI1]oo\b/gi, 'd100').replace(/\b(\d*d) ?([lI1])[oO0]\b/g, '$110').replace(/\b(\d+d)([\dIlOo]+)\b/g, (_, a, b) => a + b.replace(/[Il]/g, '1').replace(/[Oo]/g, '0')).replace(/\b(\d*)[lI](\d+)\b/g, '$11$2').replace(/\b[lI](st|0)\b/g, '1$1').replace(/\bIO\b/g, '10').replace(/\b(\d+)O\b/g, '$10').replace(/\bl-(foot|minute|hour|inch|mile)/g, '1-$1').replace(/\b1 ?[lI1]th\b/g, '11th').replace(/\b([2-9])[1lI] ?h\b/g, '$1th').replace(/\b(\d) (st|nd|rd|th)\b/g, '$1$2').replace(/\b[lI] (?=(action|bonus|reaction|minute|hour|round|day|mile|foot)\b)/g, '1 ');
// Misreadings that happen to be real words, so the spell checker lets them pass.
const REAL = { arc: 'are', arca: 'area', spelt: 'spell', cither: 'either', sec: 'see', discase: 'disease', bc: 'be', lo: 'to' };
const fixWord = w => {
  const l = low(w); if (l.length < 2 || srdCount.has(l) && !REAL[l]) return w;
  const back = r => /^[A-Z]{2,}$/.test(w) ? r.toUpperCase() : /^[A-Z]/.test(w) ? r[0].toUpperCase() + r.slice(1) : r;
  if (REAL[l]) return back(REAL[l]);
  if (known(l)) return w;
  const best = guesses(l).filter(known).sort((a, b) => (srdCount.get(b) || 0) - (srdCount.get(a) || 0) || (bookCount.get(b) || 0) - (bookCount.get(a) || 0))[0];
  if (best) return back(best);
  const sp = splits(l).sort((a, b) => Math.min(srdCount.get(b[0]), srdCount.get(b[1])) - Math.min(srdCount.get(a[0]), srdCount.get(a[1])))[0]; if (sp) return back(sp.join(' '));
  return w;
};
function repair(text, doubts) {
  // "abjura tion": two pieces that are no words apart but are one together
  let t = digits(text).replace(/\b([A-Za-z]{2,}) ([a-z]{2,})\b/g, (m, a, b) => !(known(low(a)) && known(b)) && known(low(a + b)) ? a + b : m);
  t = t.replace(/\b(an|the|electric\w*|wide|\d+-foot) arc\b/gi, '$1 a\u0001rc').replace(WORD, fixWord).replace(/\u0001/g, '');
  for (const w of t.match(WORD) || []) if (!known(low(w)) && low(w).length > 1 && !/^[A-Z]/.test(w)) doubts.add(w);
  return t;
}
function join(lines, doubts) {
  let out = '';
  for (const l of lines) {
    const t = l.text.trim(), bullet = /^[•·*-] /.test(t);
    if (!out) out = t;
    else if (/[a-z][-—]$/.test(out) && /^[a-z]/.test(t)) { const a = low(out.match(/([A-Za-zé]+)[-—]$/)[1]), b = t.match(/^[a-zé]+/)[0], both = [a + b, ...cToE(a + b)].some(known); out = both || !known(a) || !known(b) ? out.slice(0, -1) + t : out.slice(0, -1) + '-' + t; }
    else if (/\d-$/.test(out)) out += t;
    else out += (bullet || (l.indent > 35 && l.indent < 90 && /[.!?:)]$/.test(out)) ? '\n' : ' ') + t;
  }
  return repair(out, doubts).replace(/^[·*-] /gm, '• ').replace(/ +([,.;:])/g, '$1').replace(/'/g, '’');
}

/* Corrections found by reading the result against the pages. The first list holds for every text, the second for one entry. */
const ALWAYS = [[/\b(\d+) feel\b/g, '$1 feet'], [/onehanded/g, 'one-handed'], [/\broil\b/g, 'roll'], [/\bby l\b/g, 'by 1'], [/non magical/g, 'nonmagical'], [/sorcorer/g, 'sorcerer'], [/fimsh/g, 'finish'], [/diffcult/g, 'difficult'], [/thöow/g, 'throw'], [/spelPs/g, 'spell’s'], [/kno€vrs/g, 'knows'], [/\bnev\.\/ /g, 'new '], [/\bbne end/g, 'one end'], [/fooeradius/g, 'foot-radius'], [/\bi action/g, '1 action'], [/Tori}/g, 'Toril'], [/following benefits\./g, 'following benefits:'],
  [/\.\n(?=[a-z])/g, ', '], [/\)\n(?=[a-z])/g, ') '], [/([a-z]), The\b/g, '$1. The'], [/ (?=(ACTIONS|BONUS ACTIONS|REACTIONS)\b)/g, '\n'], [/BONUS\nACTIONS/g, 'BONUS ACTIONS'], [/ (?=[A-Z]{3,} SPIRIT\b)/g, '\n'], [/- ([a-z]{3,}) (?=[a-z])/g, (m, w, i, all) => known(low((all.slice(0, i).match(/[A-Za-z]+$/) || [''])[0] + w)) ? w + ' ' : m]];
const ONLY = {
  Pyrotechnics: [[/dis- 1 play/, 'display'], [/target l’ SHADOW BLADE must/, 'target must']], 'Dream of the Blue Veil': [[/^TRAVELING[\s\S]*?(?=You and up to eight)/, '']], 'Elemental Weapon': [[/301/, '3d4']], 'Circle of Power': [[/^22 f /, '']], 'Swift Quiver': [[/^27 ?’t /, '']], 'Illusory Dragon': [[/illu- Sion/, 'illusion']],
  "Tasha's Otherworldly Guise": [[/\s*PERSONALIZING SPELLS[\s\S]*/, '']], 'Telepathic': [[/ CHAPTER 2$/, '']], 'Dragon Fear': [[/ i’$/, '']], 'Eldritch Adept': [[/^ELDRITCH ADEPT /, '']], 'Drow High Magic': [[/Elf\(drow\)/, 'Elf (drow)']], 'Defensive Duelist': [[/bonus To your/, 'bonus to your']], 'Great Weapon Master': [[/take a \W?5 penalty/, 'take a −5 penalty']], 'Sharpshooter': [[/take a \W?5 penalty/, 'take a −5 penalty']], 'Magic Initiate': [[/druid: or/, 'druid; or']], Lucky: [[/points, Whenever/, 'points. Whenever'], [/a roll ’he points/, 'a roll, the points']],
};
const FINE = new Set('pegasus barlgura dretches modron spellbook eladrin sp gp cp ster mand crea illu yaqa kno vrs bne'.split(' '));
const polish = (name, t) => [...ALWAYS, ...(ONLY[name] || [])].reduce((s, [a, b]) => s.replace(a, b), t);
const prerequisite = t => t.replace(/^(Prerequisite: .*?(?:higher|armor|spell|feature|weapon|race|\)|Dragonborn|Dwarf|Halfling|Gnome|Tiefling|Half-orc|human|half-elf)) (?=[A-Z])/, '$1\n');
const bullets = t => { const [head, ...rest] = t.split(/(?<=benefits:|function:|you:|inventiveness:)\n/); if (!rest.length || !rest.join('\n').includes('• ')) return t; return head + '\n' + rest.join('\n').split('\n').map(l => /^(• |Choose the|On a failed)/.test(l) ? l : '• ' + l).join('\n'); };

/* Comparing two texts word by word */
const tok = t => t.toLowerCase().replace(/\bgm\b/g, 'dm').replace(/’/g, "'").replace(/[—–-]/g, ' ').match(/[a-z']+|\d+d\d+|\d+/g) || [];
function wrong(a, b) { // words of a that are not in b, in order (longest common subsequence)
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; for (let i = 0, j = 0; i < n;) { if (j < m && a[i] === b[j]) { i++; j++; } else if (j < m && L[i][j + 1] >= L[i + 1][j]) j++; else out.push(a[i++]); } return out;
}

/* 4. Lines to entries. A spell is found by its "Casting Time" line; name and level stand above it. */
const plain = s => s.toLowerCase().replace(/[^a-z]/g, '');
const shape = s => s.toLowerCase().replace(/[^a-z0-9(]/g, '').replace(/c/g, 'e').replace(/[l1|t]/g, 'i').replace(/0/g, 'o');
const far = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
const SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];
function levelOf(text) {
  const s = shape(text).split('(')[0], m = s.match(/^([0-9isb])[a-z0-9]{0,3}?[il]?eve[il]?(.*)$/), c = s.match(/^(.*?)ean[a-z]{1,2}r[a-z]p$/); if (!m && !c) return null;
  const school = SCHOOLS.map(n => [far(shape(n), (m ? m[2] : c[1])), n]).sort((a, b) => a[0] - b[0])[0]; if (school[0] > 5) return null;
  return { level: m ? +m[1].replace('i', 1).replace('s', 5).replace('b', 8) : 0, school: school[1], ritual: /riiuai/.test(shape(text)) };
}
const CAST = /^[ceo]as[tl][il1]n?g? ?[tl][il1]m[ec]/i;
const NAMES = [...SRD.map(s => s.name), ...Object.keys(ALIAS), ...LISTED];
const title = s => s.toLowerCase().replace(/’/g, "'").replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Of|The|And|Or|With|From|To|In|Into|Without)\b/g, m => m.toLowerCase());
function nameOf(text) { const k = shape(text), near = NAMES.map(n => [far(shape(n), k), n]).sort((a, b) => a[0] - b[0])[0]; return title(near[0] <= Math.max(1, k.length / 6) ? near[1] : repair(text.trim().replace(/^[^A-Za-z]+/, ''), new Set())); }
function spellsOf(lines, b) {
  const heads = lines.flatMap((l, i) => { if (!CAST.test(l.text)) return []; for (let j = i - 1; j >= Math.max(1, i - 3); j--) { const lv = levelOf(lines.slice(j, i).map(x => x.text).join(' ')) || levelOf(lines[j].text); if (lv) return [{ i, at: j, lv }]; } return [{ i, at: i - 1, lv: null }]; });
  return heads.filter(h => h.lv).map(h => {
    const next = heads[heads.indexOf(h) + 1], doubts = new Set(), body = lines.slice(h.i, next ? next.at - 1 : Math.min(lines.length, h.i + 60));
    const stop = body.findIndex((l, j) => j > 4 && /^APPENDIX/i.test(l.text)); if (stop > 0) body.length = stop;
    // A heading from the other column that landed inside this text.
    for (let j = body.length - 1; j > 0; j--) if (/^[^a-z]{4,}$/.test(body[j].text) && !/ACTION|SPIRIT|HIGHER/.test(body[j].text) && (heads.some(x => x.lv && far(shape(lines[x.at - 1].text), shape(body[j].text)) < 3) || /^(FORTRESS|SOUL|CAGE)$/.test(body[j].text.trim()))) body.splice(j, 1);
    const s = { name: nameOf(lines[h.at - 1].text), ...h.lv };
    let i = 0; const field = (re, next) => { const from = i; while (i < body.length && !re.test(body[i].text)) i++; if (i === body.length) { i = from; return ''; } const p = []; while (i < body.length && (!p.length || !next.test(body[i].text)) && p.length < 5) p.push(body[i++]); return join(p, doubts).replace(/^[^:;.]*[:;.]\s*/, '').trim(); };
    s.time = field(CAST, /^ran/i); s.range = field(/^ran/i, /^[co]omp/i); s.comps = field(/^[co]omp/i, /^du/i).replace(/\b[85]\b(?=,|$)/g, 'S').replace(/\bV\. /g, 'V, ').replace(/\bv\b/g, 'V');
    s.dur = field(/^du/i, /./); s.conc = /^conc/i.test(s.dur); s.dur = s.dur.replace(/^conc\w*[,. ]*/i, '');
    s.text = join(body.slice(i), doubts); for (const k of ['time', 'range', 'comps', 'dur', 'text']) s[k] = polish(s.name, s[k]); s.dur = s.dur.replace(/^./, c => c.toUpperCase()); [...doubts].forEach(w => { if (FINE.has(low(w)) || !new RegExp('\\b' + w + '\\b').test(s.text)) doubts.delete(w); }); s.source = `${b.source}, PDF page ${lines[h.at - 1].page}`; if (doubts.size) s.check = [...doubts]; return s;
  });
}
// A heading in capitals, also when some of them were read as small letters: CHARgER.
const inCapitals = t => /^[^A-Za-z]*[A-Z]/.test(t) && t.replace(/[^A-Z]/g, '').length >= t.replace(/[^A-Za-z]/g, '').length / 2;
function featsOf(lines, names, b) {
  const clear = n => lines.findIndex(l => far(shape(l.text), shape(n)) <= (n.length > 6 ? 1 : 0) && (inCapitals(l.text) || /^[A-Z][a-z]/.test(l.text)));
  // Second try, for a heading that was read badly or that runs into its text. It has to be in capitals, and closer to this feat than to any other.
  const caps = lines.map(l => (l.text.match(/^[^a-z]{4,}(?=$|\s+["“]?[A-Z]?[a-z])/) || [''])[0].trim().replace(/\s+[A-Z]$/, ''));
  const rough = n => { const all = caps.map((c, i) => [c ? far(shape(c), shape(n)) : 99, i]).filter(([d, i]) => d <= Math.max(1, n.length / 4) && !names.some(x => x !== n && far(shape(caps[i]), shape(x)) <= d)); return all.sort((a, b) => a[0] - b[0])[0]?.[1] ?? -1; };
  const at = names.map(n => { const i = clear(n); return i >= 0 ? [n, i] : [n, rough(n), true]; }).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]);
  for (const [, i, again] of [...at].reverse()) if (again) { const rest = lines[i].text.slice(caps[i].length).trim(); if (rest) lines.splice(i, 1, { ...lines[i], text: caps[i] }, { ...lines[i], text: rest }), at.forEach(x => { if (x[1] > i) x[1]++; }); }
  return at.map(([name, i], k) => { const doubts = new Set(), body = lines.slice(i + 1, Math.min(at[k + 1]?.[1] ?? i + 40, i + 60)); const stop = body.findIndex((l, j) => j > 1 && /^[A-Z][A-Z' ]{6,}$/.test(l.text)); const f = { name, source: `${b.source}, PDF page ${lines[i].page}`, text: bullets(prerequisite(polish(name, join(stop > 0 ? body.slice(0, stop) : body, doubts)))) };
    const need = f.text.match(/^Prerequisite: (.*) (\d+) or higher/), up = f.text.match(/Increase (?:your ([A-Z][^.]*?)(?: score)?|the chosen ability score|one ability score of your choice) by 1/), abil = t => ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'].filter(a => !t || t.includes(a)).map(a => a.slice(0, 3).toLowerCase());
    if (need) f.needs = { any: abil(need[1]), min: +need[2] }; if (up) f.raises = abil(up[1]); return f; });
}

/* Subclasses: a heading with the subclass's name, followed by the headings of its features in order. The names come from more.json. */
// A class that is not in the open rules is searched for like a subclass, under its own name.
const SUBCLASSES = [...Object.entries(CLASSES).filter(([, c]) => c.source).map(([k, c]) => ({ class: k, name: c.name, source: c.source, features: c.features, about: 1500, stops: [c.sub.title, 'Ability Score Improvement', `${c.name} Spell List`, `${c.sub.title}s`] })), ...MORE.subclasses], READ_ABOUT = 300; // lines: more than any subclass takes; a class says how many itself. stops: headings in between that are not features
const HEADS = [...new Set(SUBCLASSES.flatMap(s => [s.name, ...s.features.map(f => f.head || f.name)]))].map(shape);
// A line that is closer to another known heading is that one: Battle Magic is not Battle Master.
const isHead = (l, name) => { if (!/^[^a-z]*$|^[A-Z]/.test(l.text.trim())) return false; const k = shape(l.text), d = far(k, shape(name)); return d <= (name.length > 12 ? 2 : name.length > 6 ? 1 : 0) && (!d || !HEADS.some(h => Math.abs(h.length - k.length) < d && far(k, h) < d)); };
// A heading can run over two lines. Returns how many it takes, 0 when it is not there.
const headAt = (lines, i, name) => isHead(lines[i], name) ? 1 : name.length > 16 && lines[i + 1] && lines[i].text.trim().length < name.length - 2 && isHead({ text: `${lines[i].text.trim()} ${lines[i + 1].text.trim()}` }, name) ? 2 : 0;
const headOf = f => f.head || f.name;
function locate(lines, subs) {
  const heads = subs.flatMap(s => lines.flatMap((l, i) => headAt(lines, i, s.name) ? [{ s, i }] : [])).sort((a, b) => a.i - b.i);
  const tries = heads.map((h, k) => {
    const end = Math.min(lines.length, h.i + (h.s.about || READ_ABOUT), heads.slice(k + 1).find(x => x.s !== h.s)?.i ?? Infinity); let from = h.i + 1; const at = [];
    for (const f of h.s.features) {
      const all = []; for (let i = h.i + 1; i < end; i++) { const n = headAt(lines, i, headOf(f)); if (n && !at.some(a => a[1] === i)) all.push([i, n]); }
      // A table can list the same names: the real heading has its text below it, in some books after a line such as '6th-level artificer feature'. Most features stand in the order of their levels, so look onward first.
      const real = ([i, n]) => (lines[i + n]?.text.length || 0) > 25 || LEVEL_LINE.test(lines[i + n]?.text || ''), levelled = ([i, n]) => LEVEL_LINE.test(lines[i + n]?.text || '') || LEVEL_LINE.test(lines[i + n + 1]?.text || '') && !real([i, n]), hit = all.find(x => x[0] >= from && levelled(x)) || all.find(levelled) || all.find(x => x[0] >= from && real(x)) || all.find(real) || all.find(x => x[0] >= from) || all[0];
      if (!hit) continue; at.push([f, ...hit]); from = hit[0] + 1;
    }
    at.sort((a, b) => a[1] - b[1]);
    return { ...h, at, end };
  });
  return subs.map(s => tries.filter(t => t.s === s).sort((a, b) => b.at.length - a.at.length || levels(lines, b) - levels(lines, a))[0] || { s, at: [] });
}
const levels = (lines, t) => t.at.filter(([, i, n]) => LEVEL_LINE.test(lines[i + n]?.text || '')).length;
const LEVEL_LINE = /^\W*\w{1,5}[- ]?level .*(feature|ability)\W*$/i;
async function findSubclasses(b) {
  const subs = SUBCLASSES.filter(s => s.source === b.source); let found = [], lines = [];
  for (const range of b.look) {
    await readPages([[b, [range]]]);
    lines = pagesOf(range).flatMap(n => pageLines(pageFile(b, n))).filter(l => !running(l)); found = locate(lines, subs);
    if (found.every(f => f.at.length === f.s.features.length)) break;
  }
  const used = found.filter(f => f.at.length); if (!used.length) return [];
  return lines.slice(Math.min(...used.map(f => f.i)), Math.max(...used.map(f => f.end)));
}
function subclassesOf(lines, b) {
  return locate(lines, SUBCLASSES.filter(s => s.source === b.source)).filter(f => f.at.length).map(({ s, at, end }) => {
    const other = l => (s.stops || []).some(x => isHead(l, x));
    let block = [];
    const features = at.map(([f, i, n], k) => {
      const doubts = new Set(), last = k === at.length - 1; let body = lines.slice(i + n, last ? Math.min(end, i + 45) : at[k + 1][1]);
      // Creatures a feature brings have their own block, which can stand anywhere on the page.
      const own = body.findIndex(l => /^DANC[IL]NG ITEM$/.test(l.text.trim())); if (own >= 0) { block = body.slice(own); body = body.slice(0, own); }
      if (last) { const stop = body.findIndex((l, j) => j > 1 && /^[A-Z][A-Z' ]{4,}$/.test(l.text.trim())); if (stop > 0) body = body.slice(0, stop); }
      if (LEVEL_LINE.test(body[0]?.text || '')) body = body.slice(1);
      const stop = s.stops ? body.findIndex((l, j) => j && other(l)) : -1; if (stop > 0) body = body.slice(0, stop);
      const text = polish(f.name, join(body, doubts)), check = [...doubts].filter(w => !FINE.has(low(w)) && new RegExp('\\b' + w + '\\b').test(text));
      return { name: f.name, text, page: lines[i].page, ...(check.length && !f.text ? { check } : {}) };
    });
    const host = block.length && features.find(f => f.name === 'Animating Performance'); if (host) { host.text += '\n' + polish('', join(block, new Set())); host.check = [...(host.check || []), 'stat block']; }
    return { class: s.class, name: s.name, source: `${b.source}, PDF page ${features[0].page}`, features: features.map(({ page, ...f }) => f) };
  });
}

await readPages(BOOKS.map(b => [b, [b.spells, b.feats]]));
const raw = [];
for (const b of BOOKS) {
  const read = r => pagesOf(r).flatMap(n => pageLines(pageFile(b, n)));
  const lines = { spells: read(b.spells), feats: read(b.feats), subclasses: await findSubclasses(b) };
  for (const k in lines) { lines[k] = lines[k].filter(l => !running(l)); lines[k].forEach(l => { l.text = digits(l.text); bump(bookCount, l.text); }); }
  raw.push({ ...b, lines });
}
const unknown = [...bookCount.keys()].filter(w => w.length > 1), tries = new Set(unknown);
unknown.filter(w => !srdCount.has(w)).forEach(w => guesses(w).forEach(g => { if (srdCount.has(g) || bookCount.has(g)) tries.add(g); }));
raw.forEach(b => Object.values(b.lines).forEach(L => L.forEach((l, i) => { const a = l.text.match(/([A-Za-z]+)[-—]?$/), c = L[i + 1]?.text.match(/^[a-z]+/); if (a && c) [a[1] + c[0], ...cToE(low(a[1] + c[0]))].forEach(w => tries.add(low(w))); (l.text.match(/[A-Za-z]{2,} [a-z]{2,}/g) || []).forEach(p => tries.add(low(p.replace(' ', '')))); })));
valid = new Set(spellcheck([...tries]));
const all = raw.flatMap(b => spellsOf(b.lines.spells, b)), feats = raw.flatMap(b => featsOf(b.lines.feats, FEATS[b.id], b)), subclasses = raw.flatMap(b => subclassesOf(b.lines.subclasses, b));
const srd = new Map(SRD.map(s => [plain(s.name), s])), official = s => srd.get(plain(s.name)) || srd.get(plain(ALIAS[s.name.toLowerCase()] || ''));
const listed = new Map(Object.entries(MORE.spellClasses).map(([n, c]) => [plain(n), c]));
// Where the PDF and the open rules say the same, the clean wording of the open rules is used; otherwise the PDF decides.
const letters = c => ['V', 'S', 'M'].filter(l => new RegExp('\\b' + l + '\\b').test(c.split('(')[0])).join(''), same = (a, b) => a.toLowerCase().replace(/one/g, '1').replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
const agree = (a, b) => { a = tok(a); b = tok(b); return 1 - (wrong(a, b).length + wrong(b, a).length) / (a.length + b.length); };
// A spell whose heading was not read carries a line of the text before it as its name. Its own text says which one it is.
for (const s of all) if (!official(s) && !listed.has(plain(s.name))) {
  const [best] = SRD.filter(o => o.level === s.level && !all.some(x => official(x) === o)).map(o => [agree(s.text, o.text), o]).sort((a, b) => b[0] - a[0]); if (best?.[0] > .7) s.name = best[1].name;
}
let fromPdf = [];
const spells = all.map(s => {
  const o = official(s), out = { ...s, classes: listed.get(plain(s.name)) || [] }; if (!o) { if (/Armor Class|SPIRIT\b/.test(s.text)) out.check = [...(s.check || []), 'stat block']; return out; }
  out.classes = [...new Set([...o.classes, ...(listed.get(plain(o.name)) || [])])]; if (agree(s.text, o.text) >= .97 || tok(s.text).length < tok(o.text).length * .85) { out.text = o.text; delete out.check; } else fromPdf.push(s.name);
  for (const k of ['time', 'range', 'dur']) if (!s[k] || same(s[k], o[k])) out[k] = o[k]; if (!s.dur) out.conc = o.conc; if (letters(s.comps) === letters(o.comps)) out.comps = o.comps; return out;
});
// Forms for Polymorph: the open rules' beasts, checked against the Monster Manual, plus the ones only the book has, typed off its pages.
const extra = path.join(root, 'private', 'book-beasts.json');
const beasts = [...JSON.parse(fs.readFileSync(path.join(here, 'open-beasts.json'), 'utf8')), ...(fs.existsSync(extra) ? JSON.parse(fs.readFileSync(extra, 'utf8')) : [])];
fs.writeFileSync(path.join(root, 'private', 'rulebook.json'), JSON.stringify({ format: 'bard-rulebook', spells, feats, beasts, subclasses }));

/* 5. Grade the reading on the spells whose official text we have */
let words = 0, bad = 0, numbers = 0, badNumbers = 0; const report = [];
for (const s of all.filter(official)) { const a = tok(s.text), b = tok(official(s).text), w = wrong(a, b), nums = a.filter(x => /\d/.test(x)), bn = w.filter(x => /\d/.test(x)); words += a.length; bad += w.length; numbers += nums.length; badNumbers += bn.length; report.push([w.length / Math.max(1, a.length), s.name, a.length, b.length, w.slice(0, 14).join(' '), w]); }
const BOOKONLY = LISTED.filter(n => !srd.has(plain(n))), hasSpell = n => spells.some(s => plain(s.name) === plain(n));
console.log(`Found ${all.length} spells (${spells.filter(s => !official(s)).length} not in the open rules, ${BOOKONLY.filter(hasSpell).length} of ${BOOKONLY.length} expected) and ${feats.length} of ${Object.values(FEATS).flat().length} feats.`);
console.log(`Compared with the official text of ${report.length} spells: ${(100 - bad / words * 100).toFixed(2)}% of ${words} words and ${(100 - badNumbers / numbers * 100).toFixed(2)}% of ${numbers} numbers agree.`);
const bookSubs = SUBCLASSES.filter(s => BOOKS.some(b => b.source === s.source)), wantedSubs = bookSubs.flatMap(s => s.features.map(f => [s, f])), subText = (s, f) => subclasses.find(x => x.name === s.name)?.features.find(x => x.name === f.name);
console.log(`Found ${subclasses.length} of ${bookSubs.length} subclasses, with ${wantedSubs.filter(([s, f]) => subText(s, f)?.text).length} of ${wantedSubs.length} features.`);
const open = wantedSubs.filter(([s, f]) => f.text && subText(s, f)); if (open.length) console.log(`Checked against the open rules: ${open.map(([s, f]) => `${f.name} ${(agree(subText(s, f).text, f.text) * 100).toFixed(0)}%`).join(', ')}.`);
const lostSubs = wantedSubs.filter(([s, f]) => !subText(s, f)?.text); if (lostSubs.length) console.log('Subclass features not found:', lostSubs.map(([s, f]) => `${f.name} (${s.name})`).join(', '));
const lostSpells = BOOKONLY.filter(n => !hasSpell(n)); if (lostSpells.length) console.log('Spells from the books not found:', lostSpells.join(', '));
const absent = SRD.filter(s => !all.some(x => official(x) === s)); if (absent.length) console.log('In the open rules but not found in the PDFs:', absent.map(s => s.name).join(', '));
const strange = all.filter(s => !official(s) && !listed.has(plain(s.name))); if (strange.length) console.log('Spells under a name the script does not know:', strange.map(s => `${s.name.slice(0, 50)} (${s.source})`).join(', '));
const flagged = [...spells, ...feats, ...subclasses.flatMap(s => s.features)].filter(s => s.check); console.log(`Written to private/rulebook.json, with ${beasts.length} beasts. ${flagged.length} entries are marked for a look at the PDF: ${flagged.map(s => s.name).join(', ')}.`);
if (process.argv.includes('--details')) console.log('text from the PDF instead of the open rules:', fromPdf.join(', '));
if (process.argv.includes('--details')) fs.writeFileSync(path.join(cache, 'all.json'), JSON.stringify(all));
// For what is missing: the line that looks most like its heading, which says what went wrong.
const nearest = (n, lines) => { const k = shape(n), best = lines.map(l => [Math.min(far(shape(l.text), k), far(shape(l.text).slice(0, k.length), k) + 1), l]).sort((a, b) => a[0] - b[0])[0]; return best && best[0] <= k.length / 2 ? `${n}: closest is "${best[1].text.slice(0, 40)}", PDF page ${best[1].page}` : `${n}: nothing like it`; };
const lost = raw.flatMap(b => FEATS[b.id].filter(n => !feats.some(f => f.name === n)).map(n => nearest(n, b.lines.feats))); if (lost.length) console.log('Feats not found:\n  ' + lost.join('\n  '));
if (absent.length && absent.length < 20) console.log('Spells not found:\n  ' + absent.map(s => nearest(s.name, raw[0].lines.spells)).join('\n  '));
const thin = subclasses.flatMap(s => s.features.filter(f => f.text && f.text.length < 40).map(f => `${f.name} (${s.name})`)); if (thin.length) console.log('Very short texts, have a look:', thin.join(', '));
if (process.argv.includes('--details')) { console.log(report.sort((a, b) => b[0] - a[0]).slice(0, 45).map(r => `${(r[0] * 100).toFixed(0)}% ${r[1]} ${r[2]}/${r[3]}: ${r[4]}`).join('\n')); const tally = {}; report.filter(r => r[2] < r[3] * 1.15).forEach(r => r[5].forEach(w => tally[w] = (tally[w] || 0) + 1)); console.log('slips:', Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 90).map(x => x.join(' ')).join(', ')); console.log('doubtful words:', [...spells, ...feats].flatMap(s => (s.check || []).map(w => s.name + ': ' + w)).join('; ')); const seen = {}; all.forEach(s => seen[s.name] = (seen[s.name] || 0) + 1); console.log('twice:', Object.keys(seen).filter(n => seen[n] > 1).join(', '), '| short or empty:', [...spells, ...feats].filter(s => s.text.length < 60 || s.level !== undefined && !(s.time && s.range && s.comps && s.dur)).map(s => s.name).join(', ')); }
