import * as R from './rules.js';
import { sheetDocx, DOCX } from './docx.js';

const $ = (s, e = document) => e.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const btn = (act, arg, label, cls = 'btn', more = '') => `<button type="button" class="${cls}" data-act="${act}" data-arg="${esc(arg)}" ${more}>${label}</button>`;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } } };

let SRD = [], FEATS = [], SUBS = [], tab = 'play', mode = 0, crit = false, open = new Set(), filter = 'all', tray = null, view = null, saveFailed = false;
let undo = JSON.parse(store.get('undo') || '[]');
let C = null;
try { C = store.get('sheet') ? R.readSheet(store.get('sheet')) : null; } catch (e) { say('!', 'Your saved sheet could not be read', e.message); }

function persist() {
  try { localStorage.setItem('sheet', JSON.stringify(C)); saveFailed = false; }
  catch { saveFailed = true; }
  // The undo history is a convenience: when storage is tight, it goes first.
  try { localStorage.setItem('undo', JSON.stringify(undo)); } catch { localStorage.removeItem('undo'); }
}
function commit(label, fn) {
  if (C) undo = [...undo, { label, sheet: JSON.stringify(C) }].slice(-15);
  fn(C);
  persist(); render();
}
function say(big, title, detail = '') { tray = { big, title, detail }; }

/* ---------- Pieces ---------- */
const line = (act, arg, name, value, { prof, note = '' } = {}) =>
  btn(act, arg, `<span class="n">${name}</span>${note ? `<small>${note}</small>` : ''}<span class="dots"></span><b>${value}</b>`, 'line' + (prof ? ' prof' : ''), `aria-label="Roll ${name}, ${value}"`);
const pips = (act, arg, left, max, name, bad = '') => `<span class="pips">${Array.from({ length: max }, (_, i) =>
  btn(act, `${arg}|${i < left ? -1 : 1}`, '', `pip ${bad} ${i < left ? 'full' : ''}`, `aria-label="${name} ${i + 1} of ${max}, ${i < left ? 'filled' : 'empty'}"`)).join('')}</span>`;
const usesLeft = f => R.usesMax(C, f) - (C.state.used[f.id] || 0);
const feature = id => C.features.find(f => f.id === id);
const concWord = s => s.conc ? '<span class="tag">concentration</span>' : '';

function header() {
  const t = [['play', 'Play'], ['spells', 'Spells'], ['features', 'Features'], ['gear', 'Gear'], ['story', 'Story']];
  const last = undo.at(-1);
  return `<header><h1>${esc(C.name)}</h1>
    <nav aria-label="Sections">${t.map(([k, n]) => btn('tab', k, n, '', tab === k ? 'aria-current="page"' : '')).join('')}</nav>
    <div class="tools">${btn('undo', '', 'Undo', 'link', last ? `title="Undo: ${esc(last.label)}"` : 'disabled')}${btn('rest', '', 'Rest', 'link')}${btn('browse', '', 'Browse', 'link')}${btn('menu', '', 'More', 'link')}</div></header>`;
}

function rail() {
  const S = C.state, max = R.hpMax(C), low = S.hp <= max / 4, bardic = feature('bardic');
  const slots = R.slotsMax(C.level);
  return `<aside><div>
    ${btn('hp', '', `<b>${S.hp}</b> <span>of ${max} hit points${S.temp ? `, +${S.temp} temporary` : ''}</span>`, 'hp' + (low ? ' low' : ''), 'aria-label="Hit points: ' + S.hp + ' of ' + max + '. Change"')}
    <div class="bar"><i style="width:${Math.min(100, S.hp / max * 100)}%"></i></div>
    <div class="two">${btn('hp', '', 'Damage or heal', 'btn main')}${btn('insp', '', 'Heroic Inspiration', 'btn' + (S.inspiration ? ' lit' : ''), `aria-pressed="${!!S.inspiration}"`)}</div>
    ${S.hp === 0 ? deathBlock() : ''}
    ${S.conc ? `<div class="alert"><b>Concentrating on ${esc(S.conc)}</b><br>${S.concDC ? `Constitution save, DC ${S.concDC}
      <div class="row">${btn('concSave', '', `Roll ${R.sign(R.save(C, 'con'))}`)}${btn('concKeep', '', 'Kept')}${btn('concEnd', '', 'Lost')}</div>` : btn('concEnd', '', 'End it', 'link flush')}</div>` : ''}
    <div class="vit"><div><b>${R.ac(C)}</b><small>Armor class</small></div>${btn('init', '', `<b>${R.sign(R.initiative(C))}</b><small>Initiative</small>`, '')}<div><b>${R.speed(C)}</b><small>Speed, ft.</small></div>
    <div><b>${R.spellDC(C)}</b><small>Spell save DC</small></div>${btn('spellAtk', 'Spell attack', `<b>${R.sign(R.spellAttack(C))}</b><small>Spell attack</small>`, '')}<div><b>${R.sign(R.prof(C.level))}</b><small>Proficiency</small></div></div>
    </div><div>
    ${bardic ? `<div class="pool"><span>Bardic Inspiration <b>${R.inspirationDie(C.level)}</b></span>${pips('use', 'bardic', usesLeft(bardic), R.usesMax(C, bardic), 'Bardic Inspiration')}</div>` : ''}
    ${slots.map((n, i) => `<div class="pool"><span>${R.ORD[i + 1]} slots</span>${pips('slot', i + 1, R.slotsLeft(C, i + 1), n, R.ORD[i + 1] + '-level slot')}</div>`).join('')}
    <div class="pool"><span>Hit dice <b>d8</b></span><span class="step">${btn('hd', -1, '−', 'link', `aria-label="One hit die less"${S.hdUsed >= C.level ? ' disabled' : ''}`)}<b>${C.level - S.hdUsed}</b><span class="soft">&nbsp;of ${C.level}</span>${btn('hd', 1, '+', 'link', `aria-label="One hit die more"${S.hdUsed ? '' : ' disabled'}`)}</span></div>
    ${btn('conds', '', S.conditions.length || S.exhaustion ? esc([...S.conditions, S.exhaustion ? 'Exhaustion ' + S.exhaustion : ''].filter(Boolean).join(', ')) : 'Conditions: none', 'link flush')}
  </div></aside>`;
}
function deathBlock() {
  const D = C.state.death;
  if (D.f >= 3) return `<div class="alert down"><b>${esc(C.name)} has died.</b><br>Healing here brings the sheet back.</div>`;
  if (D.s >= 3) return `<div class="alert down"><b>Stable at 0 hit points</b></div>`;
  return `<div class="alert down"><b>Dying</b><div class="pool"><span>Saves</span>${pips('death', 's', D.s, 3, 'Success')}</div><div class="pool"><span>Failures</span>${pips('death', 'f', D.f, 3, 'Failure', 'bad')}</div>
    <div class="row t8">${btn('deathRoll', '', 'Roll death save')}</div></div>`;
}

const TIMES = [['action', 'Action', /^1 action/i], ['bonus', 'Bonus action', /^1 bonus/i], ['reaction', 'Reaction', /^1 reaction/i]];
function play() {
  const skills = Object.keys(R.SKILLS);
  const skillLine = s => line('skill', s, R.SKILLS[s][0], R.sign(R.skill(C, s)), { prof: C.skills[s], note: C.skills[s] === 2 ? 'expert' : '' });
  return `<div class="bunting">${Object.entries(R.ABILITIES).map(([a, n]) => `<div>
      ${btn('check', a, `<small>${n}</small><b>${R.sign(R.abilityMod(C, a))}</b><small>${C.abilities[a]}</small>`, 'flag', `aria-label="Roll a ${n} check"`)}
      ${btn('save', a, `Save <b>${R.sign(R.save(C, a))}</b>`, 'sv' + (C.saves.includes(a) ? ' prof' : ''), `aria-label="Roll a ${n} save"`)}</div>`).join('')}</div>
  <div class="cols"><div>
    <h2>Skills</h2>${skills.map(skillLine).join('')}
    <p class="soft t8">Passive perception ${R.passive(C, 'perception')}, investigation ${R.passive(C, 'investigation')}, insight ${R.passive(C, 'insight')}</p>
  </div><div>
    <h2>Attacks ${btn('editWeapon', -1, 'Add', 'link')}</h2>
    ${C.weapons.map((w, i) => { const a = R.attack(C, w); return `<div class="item"><div class="head">${btn('editWeapon', i, `${esc(w.name)}<small>${esc(w.range)} ${esc(w.type)}</small>`, 'open', `aria-label="Edit ${esc(w.name)}"`)}
      ${btn('hit', i, `${R.sign(a.hit)} to hit`)}${btn('dmg', i, esc(a.damage.replace('-', '−')), 'btn dice', `aria-label="Roll ${esc(w.name)} damage"`)}</div></div>`; }).join('')}
    ${TIMES.map(([k, title, re]) => {
      const f = C.features.filter(x => x.action === k), s = C.spells.filter(x => re.test(x.time));
      return f.length + s.length || k === 'reaction' ? `<h2>${title}</h2>${f.map(featureRow).join('')}
        ${s.length ? `<div class="row">${s.sort(byLevel).map(x => btn('goSpell', x.name, esc(x.name), 'link flush')).join('')}</div>` : ''}
        ${k === 'action' ? '<p class="soft">Always: attack, dash, disengage, dodge, help, hide, ready, search, use an object, grapple, shove.</p>' : ''}
        ${k === 'bonus' ? '<p class="soft">With a light weapon in each hand: a second attack, without your modifier on its damage.</p>' : ''}
        ${k === 'reaction' ? '<p class="soft">Always: an opportunity attack when an enemy leaves your reach.</p>' : ''}` : ''; }).join('')}
  </div></div>`;
}
const byLevel = (a, b) => a.level - b.level || a.name.localeCompare(b.name);

function featureRow(f) {
  const id = 'f:' + f.id, isOpen = open.has(id), left = f.spends ? usesLeft(feature(f.spends) || { id: '' }) : f.uses ? usesLeft(f) : null;
  return `<div class="item"><div class="head">${btn('open', id, `${esc(f.name)}${f.source ? `<small>${esc(f.source)}</small>` : ''}`, 'open', `aria-expanded="${isOpen}"`)}
    ${f.uses && f.id !== 'bardic' ? pips('use', f.id, left, R.usesMax(C, f), f.name) : ''}
    ${f.spends || f.id === 'bardic' ? btn('spend', f.id, `Use, ${left} left`, 'btn', left > 0 ? '' : 'disabled') : ''}</div>
    ${isOpen ? `<div class="body pre">${f.check ? `<p class="alert">Parts of this were hard to read in the scan. Compare it with the ${esc(f.source)}.</p>` : ''}${f.text || !String(f.id).startsWith('sub-') ? esc(R.fill(C, f.text)) : needsBook('The full text appears here')}<div class="row">${btn('editFeature', f.id, 'Edit', 'link flush')}</div></div>` : ''}</div>`;
}

function spellFacts(s) {
  const save = R.spellSave(s), d = R.spellDice(C, s);
  return [String(s.time || '').split(', which')[0], s.range, save && s.level >= 0 ? `${save} save DC ${R.spellDC(C)}` : '', d ? `${d.dice}${d.kind ? ' ' + d.kind : ''}` : ''].filter(Boolean).map(esc).join(', ');
}
function spellBody(s) {
  return `<p class="soft">${[`${s.level ? R.ORD[s.level] + '-level ' : ''}${s.school || ''}${s.level ? '' : ' cantrip'}`, /, which/.test(s.time) ? s.time : '', s.comps, s.dur, s.source].filter(Boolean).map(esc).join('. ')}</p>${s.check ? `<p class="alert">Parts of this were hard to read in the scan. Compare it with ${esc(s.source)}.</p>` : ''}<p class="pre">${esc(s.text)}</p>${beastForms(s)}`;
}
/* Forms for Polymorph, inside the spell itself */
const forms = { open: false, max: {} };
const formMax = name => forms.max[name] ?? R.formLimit(name, C.level);
function beastForms(s) {
  if (R.formLimit(s.name, C.level) === null) return '';
  if (!BOOK?.beasts?.length) return '<p class="soft">Beast forms appear here once you open your newest rulebook file, under More.</p>';
  return `<details class="forms" ${forms.open ? 'open' : ''}><summary>Beast forms</summary>
    <label class="f"><span>Highest challenge rating: ${s.name === 'Polymorph' ? 'the target’s level' : 'half the target’s level'}, or its own challenge rating if it has one</span><input type="number" inputmode="decimal" min="0" max="30" step="any" value="${esc(formMax(s.name))}" data-forms="${esc(s.name)}" class="own"></label>
    <div>${beastList(formMax(s.name))}</div></details>`;
}
function beastBody(b) {
  const part = (t, a) => a.length ? `${t ? `<h4>${t}</h4>` : ''}${a.map(x => `<p><b>${esc(x.name)}.</b> ${esc(x.text)}</p>`).join('')}` : '';
  return `<p class="soft">${[`${b.size} beast`, `AC ${b.ac}`, `${b.hp} hit points (${b.dice})`, b.source].filter(Boolean).map(esc).join('. ')}</p>
    <p class="scores">${Object.keys(R.ABILITIES).map((a, i) => `<span>${a.toUpperCase()} <b>${b.abilities[i]}</b> (${R.sign(Math.floor((b.abilities[i] - 10) / 2))})</span>`).join(' ')}</p>
    <p>${[b.skills && `Skills: ${b.skills}`, b.senses && `Senses: ${b.senses}`, b.defenses].filter(Boolean).map(esc).join('. ')}</p>
    ${part('', b.traits)}${part('Actions', b.actions)}${part('Reactions', b.reactions)}`;
}
const beastFacts = b => `CR ${b.cr}, ${b.hp} hit points, AC ${parseInt(b.ac)}, ${b.speed}`;
const beastList = max => R.formsUpTo(BOOK.beasts, +max || 0).map(b => `<details class="item"><summary class="open">${esc(b.name)}<small>${esc(beastFacts(b))}</small></summary><div class="body">${beastBody(b)}</div></details>`).join('');
function spellRow(s) {
  const id = 's:' + s.name, isOpen = open.has(id), i = C.spells.indexOf(s), dice = R.spellDice(C, s);
  const levels = R.slotsMax(C.level).map((_, k) => k + 1).filter(l => l >= s.level);
  const cast = s.level === 0 ? (dice ? btn('cast', `${i}|0`, `Roll ${dice.dice}`) : '')
    : isOpen ? '' : btn('cast', `${i}|${s.level}`, `Cast`, 'btn', R.slotsLeft(C, s.level) > 0 ? `aria-label="Cast ${esc(s.name)}"` : 'disabled');
  return `<div class="item"><div class="head">${btn('open', id, `${esc(s.name)}${concWord(s)}${s.ritual ? '<span class="tag">ritual</span>' : ''}${s.extra ? '<span class="tag">extra</span>' : ''}<small>${spellFacts(s)}</small>`, 'open', `aria-expanded="${isOpen}"`)}${cast}</div>
    ${isOpen ? `<div class="body">${s.level ? `<div class="row">${levels.map(l => btn('cast', `${i}|${l}`, `Cast at ${R.ORD[l]}${dice && l > s.level && R.spellDice(C, s, l).dice !== dice.dice ? `: ${R.spellDice(C, s, l).dice}` : ''}`, 'btn' + (l === s.level ? ' main' : ''), R.slotsLeft(C, l) > 0 ? '' : 'disabled')).join('')}${s.ritual ? btn('cast', `${i}|r`, 'As a ritual, no slot') : ''}</div>` : ''}
      ${R.spellHasAttack(s) ? `<div class="row">${btn('spellAtk', s.name, `Attack ${R.sign(R.spellAttack(C))}`)}</div>` : ''}
      ${spellBody(s)}<div class="row">${btn('editSpell', i, 'Edit')}${btn('dropSpell', i, 'Remove from my spells', 'btn hurt')}</div></div>` : ''}</div>`;
}
const FILTERS = { all: ['All', () => true], action: ['Action', s => /^1 action/i.test(s.time)], bonus: ['Bonus action', s => /^1 bonus/i.test(s.time)], free: ['No concentration', s => !s.conc], ritual: ['Ritual', s => s.ritual] };
function spells() {
  const list = C.spells.filter(FILTERS[filter][1]), k = R.known(C), km = R.spellsKnownMax(C.level), c = R.cantrips(C), cm = R.cantripsMax(C.level);
  return `<div class="row">${Object.entries(FILTERS).map(([f, [n]]) => btn('filter', f, n, 'btn mini' + (filter === f ? ' on' : ''), `aria-pressed="${filter === f}"`)).join('')}<span class="grow"></span>${btn('addSpell', '', 'Add a spell')}</div>
    <p class="soft t8">${k} of ${km} spells known, ${c} of ${cm} cantrips.${k < km || c < cm ? ' <b>You can still pick more.</b>' : ''}</p>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => { const s = list.filter(x => x.level === l).sort(byLevel); return s.length ? `<h2>${l ? R.ORD[l] + ' level' : 'Cantrips'}<span class="aside">${l ? `${R.slotsLeft(C, l)} of ${R.slotsMax(C.level)[l - 1] || 0} slots left` : 'No slot needed'}</span></h2>${s.map(spellRow).join('')}` : ''; }).join('') || '<p class="t16">No spells here yet.</p>'}`;
}
function features() {
  const kinds = [...new Set(C.features.map(f => f.kind || 'Other'))];
  return kinds.map((k, i) => `<h2>${esc(k)}${i ? '' : btn('editFeature', '', 'Add', 'link')}</h2>${C.features.filter(f => (f.kind || 'Other') === k).map(featureRow).join('')}`).join('')
    + `<h2>Proficiencies and languages ${btn('edit', '', 'Edit', 'link')}</h2><p class="pre">${esc(C.proficiencies)}\nLanguages: ${esc(C.languages)}</p>`;
}
function gear() {
  const cats = [...new Set(C.items.map(i => i.cat || 'Other'))], lb = C.items.reduce((n, i) => n + i.qty * i.weight, 0), cap = C.abilities.str * 15;
  const names = { pp: 'Platinum', gp: 'Gold', ep: 'Electrum', sp: 'Silver', cp: 'Copper' };
  return `<h2>Money</h2><div class="row">${Object.entries(names).map(([k, n]) => btn('coin', k, `${n} <b>${C.coins[k]}</b>`)).join('')}</div>
    ${cats.map((c, n) => `<h2>${esc(c)}${n ? '' : btn('editItem', -1, 'Add', 'link')}</h2>${C.items.map((it, i) => (it.cat || 'Other') !== c ? '' : `<div class="item"><div class="head">
      ${btn('editItem', i, `${esc(it.name)}<small>${esc(it.notes)}</small>`, 'open', `aria-label="Edit ${esc(it.name)}"`)}
      ${it.heal && it.qty > 0 ? btn('drink', i, `Use ${esc(it.heal)}`) : ''}
      <span class="qty">${btn('qty', `${i}|-1`, '−', 'link', `aria-label="One ${esc(it.name)} less"`)}<b>${it.qty}</b>${btn('qty', `${i}|1`, '+', 'link', `aria-label="One ${esc(it.name)} more"`)}</span></div></div>`).join('')}`).join('') || `<h2>Items ${btn('editItem', -1, 'Add', 'link')}</h2>`}
    <p class="soft t16">Carrying ${Math.round(lb * 10) / 10} of ${cap} lb.</p>`;
}
function story() {
  return `<h2>Session notes</h2><label><span class="soft">Saved as you type</span><textarea data-note="notes" class="notes">${esc(C.notes)}</textarea></label>
    <h2>Who I am ${btn('edit', '', 'Edit', 'link')}</h2><p>${[C.race, C.background, C.alignment].filter(Boolean).map(esc).join(', ')}</p><p class="pre">${esc(C.about)}</p>
    ${C.story.map((s, i) => `<h2>${esc(s.title)}${btn('editStory', i, 'Edit', 'link')}</h2><p class="pre">${esc(s.text)}</p>`).join('')}
    <p class="t16">${btn('editStory', -1, 'Add a section')}</p>`;
}

function render() {
  const a = document.activeElement, keep = a?.dataset?.act ? `[data-act="${a.dataset.act}"][data-arg="${CSS.escape(a.dataset.arg)}"]` : null;
  if (!C) {
    $('#app').innerHTML = `<main class="welcome"><h1>Bard Sheet</h1><p>A character sheet for the table: hit points, spells, rests and new levels. It works without internet, and your character stays on this device.</p>
      <div class="row">${btn('import', '', 'Open a character file', 'btn main')}${btn('blank', '', 'Start a new bard')}</div></main>`;
  } else {
    $('#app').innerHTML = `<div class="sheet">${header()}<div class="page">${rail()}<main>${{ play, spells, features, gear, story }[tab]()}</main></div></div>`;
  }
  renderTray();
  if (view && $('#dlg').open && view.live) drawDialog();
  if (keep && !document.activeElement?.dataset?.act) (($('#dlg').open && $(keep, $('#dlg'))) || $(keep))?.focus({ preventScroll: true });
}
function renderTray() {
  const m = [[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']];
  $('#tray').innerHTML = !C ? '' : `${tray && tray.big !== "" ? `<span class="big">${esc(tray.big)}</span>` : ''}<span class="out">${saveFailed ? '<b>Not saved on this device. Save a copy under More.</b>' : tray ? `<b>${esc(tray.title)}</b><small>${esc(tray.detail)}</small>` : 'Tap any number to roll it.'}</span>
    <span class="row">${m.map(([v, n]) => btn('mode', v, n, 'btn mini' + (mode === v ? ' on' : ''), `aria-pressed="${mode === v}"`)).join('')}</span>`;
}

/* ---------- Dialogs ---------- */
function show(title, body, { live = false } = {}) { view = { title, body, live }; drawDialog(); if (!$('#dlg').open) $('#dlg').showModal(); $('#dlg').scrollTop = 0; }
function drawDialog() { $('#dlg').innerHTML = `<div class="top"><h2>${view.title}</h2>${btn('close', '', 'Close', 'link')}</div>${view.body()}`; }
function close() { view = null; formDone = null; $('#dlg').close(); }

let formDone = null, formDelete = null;
// fields: [key, label, type, options]; types: text, number, area, check, select
function form(title, fields, values, done, remove) {
  formDone = f => done(Object.fromEntries(fields.map(([k, , t]) => [k, t === 'check' ? f.elements[k].checked : t === 'number' || k === 'level' ? +f.elements[k].value || 0 : f.elements[k].value.trim()])));
  formDelete = remove;
  show(title, () => `<form id="form"><div class="fields">${fields.map(([k, l, t = 'text', o]) => {
    const v = values[k];
    if (t === 'check') return `<label class="pick"><input type="checkbox" name="${k}" ${v ? 'checked' : ''}>${l}</label>`;
    if (t === 'area') return `<label class="f wide"><span>${l}</span><textarea name="${k}">${esc(v)}</textarea></label>`;
    if (t === 'select') return `<label class="f"><span>${l}</span><select name="${k}">${o.map(([x, n]) => `<option value="${x}" ${String(v ?? '') === String(x) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    return `<label class="f"><span>${l}</span><input name="${k}" ${t === 'number' ? 'type="number" inputmode="decimal" step="any"' : 'type="text"'} value="${esc(v)}" autocomplete="off"></label>`;
  }).join('')}</div><div class="end">${remove ? btn('formDelete', '', 'Delete', 'btn hurt') : ''}<button class="btn main">Save</button></div></form>`);
}
// Edit one entry of a list on the sheet; index -1 adds a new one.
function editIn(key, i, title, fields, blank) {
  const old = i >= 0 ? C[key][i] : blank;
  form(i >= 0 ? `Edit ${title}` : `Add ${title}`, fields, old, v => { close(); commit(`${title} ${v.name || v.title}`, c => { if (i >= 0) Object.assign(c[key][i], v); else c[key].push({ ...blank, ...v }); }); },
    i >= 0 ? () => { close(); commit(`delete ${old.name || old.title}`, c => c[key].splice(i, 1)); } : null);
}

let pad = '';
const hpView = () => `<div class="num" aria-live="polite">${pad || '0'}</div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => btn('key', n, n)).join('')}${btn('key', 'c', 'Clear')}${btn('key', 0, 0)}${btn('key', 'b', 'Back')}</div>
  <div class="keys">${btn('hpDo', 'damage', 'Damage', 'btn hurt')}${btn('hpDo', 'heal', 'Heal', 'btn main')}${btn('hpDo', 'temp', 'Temporary')}</div>`;

const restView = () => {
  const left = C.level - C.state.hdUsed, con = R.sign(R.abilityMod(C, 'con'));
  return `<p>${C.state.hp} of ${R.hpMax(C)} hit points, ${left} of ${C.level} hit dice left.</p>
    <h3>Short rest, 1 hour</h3><p class="soft">Spend as many hit dice as you like, then finish.</p>
    <div class="row">${btn('hitDie', '', `Roll a hit die, d8 ${con}`, 'btn', left ? '' : 'disabled')}<input id="own" type="number" inputmode="numeric" min="1" max="8" placeholder="Your own roll" aria-label="Your own d8 roll" class="own">${btn('hitDie', 'own', 'Add it', 'btn', left ? '' : 'disabled')}
    ${C.level >= 2 ? btn('songDie', '', `Song of Rest, ${R.songDie(C.level)}`) : ''}</div>
    <div class="end">${btn('shortRest', '', 'Finish the short rest', 'btn main')}</div>
    <h3>Long rest, 8 hours</h3><p class="soft">All hit points, all spell slots, all uses, and up to ${Math.max(1, Math.floor(C.level / 2))} hit dice.</p>
    <div class="end">${btn('longRest', '', 'Finish a long rest', 'btn main')}</div>`;
};

let CONDITIONS = {}, BOOK = null;
const bookCounts = () => `${BOOK.spells.length} spells, ${BOOK.feats.length} feats, ${BOOK.subclasses.filter(s => s.features.length).length} colleges and ${BOOK.beasts.length} beasts`;
const EXHAUST = ['None', 'Disadvantage on ability checks', 'Speed halved', 'Disadvantage on attacks and saves', 'Hit point maximum halved', 'Speed 0', 'Death'];
const condView = () => `${Object.entries(CONDITIONS).map(([n, t]) => { const on = C.state.conditions.includes(n); return `<div class="item"><div class="head"><div class="grow"><h3>${n}</h3><p class="soft pre">${esc(t)}</p></div>${btn('cond', n, on ? 'Active' : 'Set', 'btn' + (on ? ' on' : ''), `aria-pressed="${on}" aria-label="${n}"`)}</div></div>`; }).join('')}
  <div class="item"><div class="head"><div class="grow"><h3>Exhaustion ${C.state.exhaustion}</h3><span class="soft">${EXHAUST[C.state.exhaustion]}${C.state.exhaustion > 1 ? ', and everything before it' : ''}</span></div>${btn('exhaust', -1, 'Less')}${btn('exhaust', 1, 'More')}</div></div>`;

const menuView = () => `<div class="item"><div class="head"><div class="grow"><h3>Level up</h3><span class="soft">${C.level < 20 ? `Go from level ${C.level} to ${C.level + 1}` : 'Level 20, the highest there is'}</span></div>${btn('level', '', 'Start', 'btn main', C.level < 20 ? '' : 'disabled')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>${SUBCLASS.title}</h3><span class="soft">${C.subclass ? esc(C.subclass) : C.level < SUBCLASS.level ? `You choose one at level ${SUBCLASS.level}` : 'Not chosen yet'}</span></div>${btn('subclass', '', C.subclass ? 'Change' : 'Choose', 'btn', C.level < SUBCLASS.level ? 'disabled' : '')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Edit character</h3><span class="soft">Scores, skills, armor, hit points, descriptions</span></div>${btn('edit', '', 'Open')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Save a copy</h3><span class="soft">${store.get('copied') ? 'Last copy: ' + esc(new Date(store.get('copied')).toLocaleDateString()) : 'No copy saved yet. The sheet lives only on this device.'}</span></div>${btn('export', '', 'Save')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Export as a document</h3><span class="soft">A Word file to read, print or edit. For Google Docs, save it to Google Drive and open it there.</span></div>${btn('exportDoc', '', 'Export')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Open a character file</h3><span class="soft">Replaces ${esc(C.name)} here. Undo brings the old sheet back.</span></div>${btn('import', '', 'Open')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Rulebook file</h3><span class="soft">${BOOK ? `${bookCounts()}, kept on this device` : 'Not opened yet. It adds the spells and feats from your own books.'}</span></div>${btn('import', '', BOOK ? 'Replace' : 'Open')}</div></div>
  <p class="soft small t16">Includes material from the System Reference Document 5.1 by Wizards of the Coast LLC, available under the <a href="https://creativecommons.org/licenses/by/4.0/legalcode">Creative Commons Attribution 4.0 License</a>. Unofficial, not endorsed by Wizards of the Coast. Typeface: EB Garamond, SIL Open Font License.</p>`;

/* Spell picker, used by "Add a spell" and by levelling up */
let P = null;
function pickSpell(opts) {
  P = { q: '', all: false, level: '', max: 9, min: 0, taken: [], ...opts };
  show(opts.title, () => `<label class="f"><span>Search by name or text</span><input id="q" type="search" autocomplete="off"></label>
    <div class="row t8"><select id="plevel" aria-label="Spell level"><option value="">Every level</option>${R.ORD.map((n, i) => i >= P.min && i <= P.max ? `<option value="${i}">${i ? n + ' level' : 'Cantrips'}</option>` : '').join('')}</select>
    <label class="pick"><input type="checkbox" id="pall" ${P.all ? 'checked' : ''}>Every class, not only bard</label><span class="grow"></span>${btn('ownSpell', '', 'Write your own', 'link')}</div><div id="plist">${pickList()}</div>`);
}
function pickList() {
  const q = P.q.toLowerCase(), list = SRD.filter(s => s.level >= P.min && s.level <= P.max && (P.level === '' || s.level === +P.level) && (P.all || s.classes.includes('bard')) && !P.taken.includes(s.name) && (!q || (s.name + ' ' + s.text).toLowerCase().includes(q)));
  list.sort((a, b) => b.name.toLowerCase().includes(q) - a.name.toLowerCase().includes(q) || byLevel(b, a) * (P.min ? 1 : -1) || 0);
  return list.map(s => `<details class="item"><summary class="open">${esc(s.name)}${concWord(s)}<small>${s.level ? R.ORD[s.level] : 'Cantrip'}, ${spellFacts(s)}</small></summary><div class="body"><div class="row">${btn('picked', s.name, 'Choose ' + esc(s.name), 'btn main')}</div>${spellBody(s)}</div></details>`).join('')
    || `<p>Nothing found. ${BOOK ? 'Homebrew goes in with “Write your own”.' : 'Spells outside the open rules appear once you open your rulebook file, under More.'}</p>`;
}
const SPELL_FIELDS = [['name', 'Name'], ['level', 'Level', 'select', R.ORD.map((n, i) => [i, n])], ['time', 'Casting time', 'select', ['1 action', '1 bonus action', '1 reaction', '1 minute', '10 minutes', '1 hour'].map(x => [x, x])], ['range', 'Range'], ['dur', 'Duration'], ['comps', 'Components'], ['school', 'School'], ['source', 'Source'],
  ['conc', 'Needs concentration', 'check'], ['ritual', 'Can be a ritual', 'check'], ['extra', 'Extra: doesn’t count toward spells known (a feat, an item)', 'check'], ['text', 'What it does. Dice and saving throws are read from this text.', 'area']];
const spellFields = s => SPELL_FIELDS.map(f => f[0] === 'time' && s.time && !f[3].some(([v]) => v === s.time) ? [f[0], f[1], f[2], [...f[3], [s.time, s.time]].map(([v, n]) => [esc(v), esc(n)])] : f);
const plain = s => { const { classes, ...x } = structuredClone(s); return x; };

/* Browse: everything there is to look up. A text is put on the page when its entry is opened. */
let BROWSE = { rules: [], gear: [], magic: [] };
const B = { kind: 'rules', q: '', lists: {}, shown: [] };
const KINDS = { rules: 'Rules', conditions: 'Conditions', spells: 'Spells', feats: 'Feats', subs: 'Colleges', gear: 'Equipment', magic: 'Magic items', beasts: 'Beasts' };
const needsBook = what => `<p class="soft">${what} once you open your rulebook file, under More.</p>`;
const SUBCLASS = R.SUBCLASSES.bard;
const subBody = s => `${s.features.map(f => `<h4>${esc(f.name)}<small>${R.ORD[f.level] || f.level + 'th'} level</small></h4>${f.check ? `<p class="alert">Parts of this were hard to read in the scan. Compare it with the ${esc(s.source)}.</p>` : ''}${f.text ? `<p class="pre">${esc(C ? R.fill(C, f.text) : f.text)}</p>` : ''}`).join('')}${s.features.every(f => f.text) ? '' : needsBook('The full texts appear here')}`;
const subNames = s => s.features.map(f => f.name).join(', ');
const subView = () => { const now = R.currentSubclass(C, SUBS); return `<p class="soft">Features up to level ${C.level} go on your sheet now, the rest as you reach them. Features you wrote yourself stay as they are.</p><div class="browse">${SUBS.map((s, i) => `<details class="item"><summary class="open">${esc(s.name)}${s === now ? '<span class="tag">yours</span>' : ''}<small>${esc(subNames(s))}</small></summary><div class="body"><div class="row">${btn('subclassDo', i, `${s === now ? 'Renew' : 'Choose'} ${esc(s.name)}`, 'btn main')}</div>${subBody(s)}</div></details>`).join('')}</div>`; };
const featNeeds = f => f.needs ? `Needs ${f.needs.any.map(a => R.ABILITIES[a]).join(' or ')} ${f.needs.min}` : '';
function browseLists() {
  const heads = t => [...t.matchAll(/^#+ (.*)$/gm)].map(m => m[1]).join(', '), beasts = BOOK?.beasts || [];
  return {
    rules: BROWSE.rules.map(r => ({ name: r.name, small: [r.part, heads(r.text)].filter(Boolean).join(': '), find: r.part + ' ' + r.text, body: () => R.markup(r.text) })),
    conditions: [...Object.entries(CONDITIONS).map(([name, t]) => ({ name, small: '', find: t, body: () => `<p class="pre">${esc(t)}</p>` })),
      { name: 'Exhaustion', small: 'Six levels, each with everything before it', find: EXHAUST.join(' '), body: () => `<ol>${EXHAUST.slice(1).map(t => `<li>${t}</li>`).join('')}</ol><p>A long rest with food and drink takes away one level.</p>` }],
    spells: [...SRD].sort(byLevel).map(s => ({ name: s.name, tag: s.conc ? 'concentration' : '', small: [s.level ? `${R.ORD[s.level]} level` : 'Cantrip', s.classes?.includes('bard') ? 'bard' : '', String(s.time || '').split(', which')[0], s.range].filter(Boolean).join(', '), find: `${s.school} ${s.text}`, body: () => spellBody(s) })),
    feats: FEATS.map(f => ({ name: f.name, small: featNeeds(f), find: f.text || '', body: () => f.text ? `<p class="soft">${esc(f.source)}</p><p class="pre">${esc(f.text)}</p>` : `${f.raises ? `<p>Raises ${f.raises.map(a => R.ABILITIES[a]).join(' or ')} by 1.</p>` : ''}<p class="soft">In the ${esc(f.source)}.</p>${needsBook('The full text appears here')}` })),
    subs: SUBS.map(s => ({ name: s.name, small: subNames(s), find: s.features.map(f => `${f.name} ${f.text || ''}`).join(' '), body: () => subBody(s) })),
    gear: BROWSE.gear.map(g => ({ name: g.name, small: [g.kind, g.facts, g.cost, g.weight].filter(Boolean).join(', '), find: `${g.kind} ${g.facts || ''} ${g.text || ''}`, body: g.text ? () => R.markup(g.text) : null })),
    magic: BROWSE.magic.map(m => ({ name: m.name, small: m.kind, find: `${m.kind} ${m.text}`, body: () => R.markup(m.text) })),
    beasts: [...beasts].sort((a, b) => R.crValue(a.cr) - R.crValue(b.cr) || a.name.localeCompare(b.name)).map(b => ({ name: b.name, small: beastFacts(b), find: [b.size, b.skills, ...[b.traits, b.actions, b.reactions].flat().map(t => `${t.name} ${t.text}`)].join(' '), body: () => beastBody(b) })),
  };
}
function browseParts() {
  const found = Object.fromEntries(Object.keys(KINDS).map(k => [k, R.search(B.lists[k], B.q)])), list = B.shown = found[B.kind];
  const elsewhere = Object.keys(KINDS).filter(k => found[k].length);
  return { kinds: Object.entries(KINDS).map(([k, n]) => btn('browseKind', k, `${n}${B.q ? ` <b>${found[k].length}</b>` : ''}`, 'btn mini' + (B.kind === k ? ' on' : ''), `aria-pressed="${B.kind === k}"`)).join(''),
    list: list.map((e, i) => { const head = `${esc(e.name)}${e.tag ? `<span class="tag">${e.tag}</span>` : ''}${e.small ? `<small>${esc(e.small)}</small>` : ''}`; return e.body ? `<details class="item" data-entry="${i}"><summary class="open">${head}</summary><div class="body"></div></details>` : `<div class="item"><div class="open">${head}</div></div>`; }).join('')
      || (B.kind === 'beasts' && !BOOK?.beasts?.length ? needsBook('Beasts appear here') : !B.q ? '<p>Nothing here yet. Open the app once with internet.</p>' : `<p>Nothing found under ${KINDS[B.kind]}.${elsewhere.length ? ` Try ${elsewhere.map(k => KINDS[k]).join(', ')}.` : ''}</p>`) };
}
const browseView = () => { const { kinds, list } = browseParts(); return `<label class="f"><span>Search</span><input id="bq" type="search" autocomplete="off" value="${esc(B.q)}"></label><div id="bkinds" class="row t8">${kinds}</div><div id="blist" class="browse t8">${list}</div>`; };
const drawBrowse = () => { const { kinds, list } = browseParts(); $('#bkinds').innerHTML = kinds; $('#blist').innerHTML = list; };

/* Level up */
let L = null;
const levelView = () => {
  const n = C.level + 1, top = R.slotsMax(n).length, newSpells = Math.max(0, R.spellsKnownMax(n) - R.known(C)), newCan = Math.max(0, R.cantripsMax(n) - R.cantrips(C));
  const abil = (k, label, only) => `<label class="f"><span>${label}</span><select data-l="${k}"><option value="">Choose</option>${Object.entries(R.ABILITIES).filter(([a]) => !only || only.includes(a)).map(([a, x]) => `<option value="${a}" ${L[k] === a ? 'selected' : ''} ${C.abilities[a] >= 20 ? 'disabled' : ''}>${x}, now ${C.abilities[a]}</option>`).join('')}</select></label>`;
  const radio = (k, v, label) => `<label class="pick"><input type="radio" name="${k}" data-l="${k}" value="${v}" ${L[k] === v ? 'checked' : ''}>${label}</label>`;
  const chosen = (key, list) => list.map((s, i) => `<div class="pool"><span><b>${esc(s.name)}</b> <span class="soft">${s.level ? R.ORD[s.level] + ' level' : 'cantrip'}</span></span>${btn('unpick', `${key}|${i}`, 'Remove', 'link')}</div>`).join('');
  const con = R.abilityMod(C, 'con'), secrets = R.SECRETS_LEVELS.includes(n), g = R.gains(C, n);
  return `${g.length ? `<h3>You gain</h3><ul>${g.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${n >= SUBCLASS.level && !C.subclass && SUBS.length ? `<h3>${SUBCLASS.title}</h3><div class="fields"><label class="f wide"><span>Its features go on your sheet as you reach their levels</span><select data-l="subPick"><option value="">Decide later, under More</option>${SUBS.map(s => `<option ${L.subPick === s.name ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div>${L.subclass ? `<div class="browse"><div class="body">${subBody(L.subclass)}</div></div>${L.subclass.note ? `<p class="soft">${esc(L.subclass.note)}</p>` : ''}` : ''}` : ''}
    ${g.includes('Additional Magical Secrets') ? '<p class="soft">Add the two spells afterwards: Spells, Add a spell, Every class. Then edit each one and mark it as extra.</p>' : ''}
    <h3>Hit points</h3>${radio('hp', 'avg', `Take the average: 5 ${R.sign(con)}`)}<div class="row">${radio('hp', 'roll', `Roll a d8 ${R.sign(con)}`)}${L.hp === 'roll' ? `<input data-l="roll" type="number" inputmode="numeric" min="1" max="8" value="${esc(L.roll)}" aria-label="Your d8 roll" placeholder="Your roll" class="own">${btn('hpRoll', '', 'Roll for me')}` : ''}</div>
    ${R.ASI_LEVELS.includes(n) ? `<h3>Improvement</h3>${radio('asi', 'two', 'Raise one score by 2')}${L.asi === 'two' ? `<div class="fields">${abil('a', 'Score')}</div>` : ''}
      ${radio('asi', 'split', 'Raise two scores by 1')}${L.asi === 'split' ? `<div class="fields">${abil('a', 'First')}${abil('b', 'Second')}</div>` : ''}
      ${radio('asi', 'feat', 'Take a feat')}${L.asi === 'feat' ? `<div class="fields"><label class="f"><span>Feat</span><select data-l="featPick"><option value="">Write my own</option>${FEATS.map(f => `<option ${L.featPick === f.name ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      ${L.featInfo ? '' : `<label class="f"><span>Its name</span><input data-l="feat" value="${esc(L.feat)}" autocomplete="off"></label>`}${!L.featInfo || L.featInfo.raises ? abil('featAb', L.featInfo ? 'Raises by 1' : 'Score it raises by 1, if any', L.featInfo?.raises) : ''}
      ${L.featInfo && !R.meets(C, L.featInfo.needs) ? `<p class="alert down wide"><b>${esc(C.name)} doesn’t qualify.</b> ${esc(L.feat)} needs ${L.featInfo.needs.any.map(a => R.ABILITIES[a]).join(' or ')} ${L.featInfo.needs.min}. Ask your DM before you take it.</p>` : ''}<label class="f wide"><span>What it does${BOOK ? '' : '. Open your rulebook file under More to fill this in from the book'}</span><textarea data-l="featText">${esc(L.featText)}</textarea></label></div><p class="soft">Spells from the feat go in afterwards: Spells, Add a spell, then mark them as extra.</p>` : ''}` : ''}
    ${R.EXPERTISE_LEVELS.includes(n) ? `<h3>Expertise in two skills</h3><div class="cols">${Object.keys(R.SKILLS).filter(s => C.skills[s] === 1).map(s => `<label class="pick"><input type="checkbox" data-expert="${s}" ${L.expertise.includes(s) ? 'checked' : ''} ${L.expertise.length > 1 && !L.expertise.includes(s) ? 'disabled' : ''}>${R.SKILLS[s][0]}</label>`).join('')}</div>` : ''}
    ${newCan ? `<h3>New cantrip${newCan > 1 ? 's' : ''}: ${L.cantrips.length} of ${newCan}</h3>${chosen('cantrips', L.cantrips)}${L.cantrips.length < newCan ? btn('lpick', 'cantrips', 'Choose a cantrip') : ''}` : ''}
    ${newSpells ? `<h3>New spell${newSpells > 1 ? 's' : ''}: ${L.picks.length} of ${newSpells}</h3><p class="soft">Up to ${R.ORD[top]} level${secrets ? ', from any class' : ''}.</p>${chosen('picks', L.picks)}${L.picks.length < newSpells ? btn('lpick', 'picks', 'Choose a spell') : ''}` : ''}
    <h3>Swap a spell, if you like</h3><div class="row"><select data-l="swapOut" aria-label="Spell to give up"><option value="">Keep them all</option>${C.spells.filter(s => s.level && !s.extra).sort(byLevel).map(s => `<option ${L.swapOut === s.name ? 'selected' : ''} value="${esc(s.name)}">Give up ${esc(s.name)}</option>`).join('')}</select>${L.swapOut ? (L.swapIn ? `for <b>${esc(L.swapIn.name)}</b>${btn('unpick', 'swapIn|0', 'Remove', 'link')}` : btn('lpick', 'swapIn', 'Choose its replacement')) : ''}</div>
    <div class="end">${btn('levelDo', '', `Become level ${n}`, 'btn main')}</div>`;
};
const openLevel = () => show(`Level ${C.level + 1}`, levelView);

/* ---------- Actions ---------- */
function d20(title, bonus, min = 0) {
  const r = R.rollD20(bonus, { mode, min });
  say(r.total, title, `d20: ${r.dice.join(' and ')}${r.used !== r.natural ? `, counts as ${r.used}` : ''} ${R.sign(bonus)}${r.natural === 20 ? '. Natural 20.' : r.natural === 1 ? '. Natural 1.' : ''}`);
  mode = 0; return r;
}
const split = a => a.split('|');
const ACT = {
  tab: a => { tab = a; render(); scrollTo(0, 0); },
  mode: a => { mode = +a; renderTray(); },
  undo: () => { const u = undo.pop(); if (!u) return; C = R.readSheet(u.sheet); say('', 'Undone', u.label); persist(); render(); },
  open: a => { open.has(a) ? open.delete(a) : open.add(a); render(); },
  filter: a => { filter = a; render(); },
  close: () => close(),
  goSpell: a => { tab = 'spells'; filter = 'all'; open.add('s:' + a); render(); [...document.querySelectorAll('[data-act=open]')].find(b => b.dataset.arg === 's:' + a)?.scrollIntoView({ block: 'center' }); },

  check: a => { d20(`${R.ABILITIES[a]} check${R.jack(C) ? ', with Jack of All Trades' : ''}`, R.abilityMod(C, a) + R.jack(C)); renderTray(); },
  save: a => { d20(`${R.ABILITIES[a]} save`, R.save(C, a)); renderTray(); },
  skill: a => { d20(R.SKILLS[a][0], R.skill(C, a), C.features.some(f => f.min10?.includes(a)) ? 10 : 0); renderTray(); },
  init: () => { d20('Initiative', R.initiative(C)); renderTray(); },
  spellAtk: a => { d20(a, R.spellAttack(C)); renderTray(); },
  hit: a => { const w = C.weapons[a]; crit = d20(`${w.name} to hit`, R.attack(C, w).hit).natural === 20 ? a : false; if (crit !== false) tray.detail += ' Your next damage roll is critical.'; renderTray(); },
  dmg: a => { const w = C.weapons[a], c = crit === a, r = R.rollDice(R.attack(C, w).damage, { crit: c }); crit = false; say(r.total, `${w.name}, ${w.type || ''} damage${c ? ', critical' : ''}`, r.detail); renderTray(); },

  hp: () => { pad = ''; show('Hit points', hpView, { live: true }); },
  key: a => { pad = a === 'c' ? '' : a === 'b' ? pad.slice(0, -1) : (pad + a).replace(/^0+/, '').slice(0, 3); drawDialog(); },
  hpDo: a => { const n = +pad; if (!n && a !== 'temp') return; close(); commit(`${a} ${n}`, c => { if (a === 'damage') R.damage(c, n); else if (a === 'heal') R.heal(c, n); else c.state.temp = n; }); },
  insp: () => commit('heroic inspiration', c => { c.state.inspiration = c.state.inspiration ? 0 : 1; }),
  concSave: () => { const dc = C.state.concDC; if (R.fx(C, 'conc')) mode = Math.min(1, mode + 1); const r = d20(`Concentration, DC ${dc}`, R.save(C, 'con')); commit('concentration save', c => { c.state.concDC = 0; if (r.total < dc) { tray.title = `Concentration lost: ${c.state.conc} ends`; c.state.conc = null; } else tray.title = `You keep ${c.state.conc}`; }); },
  concKeep: () => commit('concentration kept', c => { c.state.concDC = 0; }),
  concEnd: () => commit(`end ${C.state.conc}`, c => { c.state.conc = null; c.state.concDC = 0; }),
  death: a => { const [k, d] = split(a); commit('death save', c => { c.state.death[k] = Math.min(3, Math.max(0, c.state.death[k] + +d)); }); },
  deathRoll: () => { const r = d20('Death save', 0); commit('death save', c => R.deathSave(c, r.natural)); },
  hd: a => commit('hit dice', c => { c.state.hdUsed = Math.min(c.level, Math.max(0, c.state.hdUsed - a)); }),
  slot: a => { const [l, d] = split(a); commit(`${R.ORD[l]}-level slot`, c => R.spendSlot(c, +l, -d)); },
  use: a => { const [id, d] = split(a); commit(feature(id).name, c => { c.state.used[id] = Math.max(0, (c.state.used[id] || 0) - d); }); },
  spend: a => { const f = feature(a), pool = f.spends || a; if (f.roll) { const r = R.rollDice(R.fill(C, f.roll)); say(r.total, f.name, r.detail); } else if (f.spends) say('', f.name, 'One use of Bardic Inspiration spent.'); else say(R.inspirationDie(C.level), f.name, 'Give this die to an ally.'); commit(f.name, c => { c.state.used[pool] = (c.state.used[pool] || 0) + 1; }); },
  cast: a => {
    const [i, l] = split(a), s = C.spells[i], ritual = l === 'r', lv = ritual ? s.level : +l, d = R.spellDice(C, s, lv), old = C.state.conc, save = R.spellSave(s);
    const r = d && R.rollDice(d.dice);
    const extra = [save ? `${save} save DC ${R.spellDC(C)}` : '', r ? `${d.dice} ${d.kind}: ${r.detail}` : '', s.conc && old && old !== s.name ? `${old} ends` : ''].filter(Boolean).join('. ');
    say(r ? r.total : '', `${s.name}${ritual ? ' as a ritual' : lv ? ` with a ${R.ORD[lv]}-level slot` : ''}`, extra);
    if (!lv && !s.conc) return renderTray();
    commit(`cast ${s.name}`, c => { if (lv && !ritual) R.spendSlot(c, lv); if (s.conc) { c.state.conc = s.name; c.state.concDC = 0; } });
  },

  rest: () => show('Rest', restView, { live: true }),
  hitDie: a => { const n = a === 'own' ? +$('#own').value : R.rollDie(8); if (!(n >= 1 && n <= 8)) return $('#own').focus(); let got; commit('hit die', c => { got = R.spendHitDie(c, n); say(got, 'Hit die', `d8: ${n} ${R.sign(R.abilityMod(c, 'con'))}`); }); },
  songDie: () => { const r = R.rollDice('1' + R.songDie(C.level)); say(r.total, 'Song of Rest', 'Once per short rest, for everyone who spent a hit die'); commit('Song of Rest', c => R.heal(c, r.total)); },
  shortRest: () => { close(); say('', 'Short rest finished'); commit('short rest', R.shortRest); },
  longRest: () => { close(); say('', 'Long rest finished', 'Everything is restored.'); commit('long rest', R.longRest); },
  conds: () => show('Conditions', condView, { live: true }),
  cond: a => commit(a, c => { const l = c.state.conditions; c.state.conditions = l.includes(a) ? l.filter(x => x !== a) : [...l, a]; if (c.state.conditions.includes(a) && ['Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious'].includes(a)) { c.state.conc = null; c.state.concDC = 0; } }),
  exhaust: a => commit('exhaustion', c => { c.state.exhaustion = Math.min(6, Math.max(0, c.state.exhaustion + +a)); }),

  qty: a => { const [i, d] = split(a); commit(C.items[i].name, c => { c.items[i].qty = Math.max(0, c.items[i].qty + +d); }); },
  drink: a => { const it = C.items[a], r = R.rollDice(it.heal); say(r.total, `${it.name}: you regain ${r.total}`, r.detail); commit(it.name, c => { c.items[a].qty--; R.heal(c, r.total); }); },
  coin: k => form('Money', [['n', `Amount in ${k}`, 'number']], { n: C.coins[k] }, v => { close(); commit('money', c => { c.coins[k] = Math.max(0, v.n); }); }),

  editWeapon: a => editIn('weapons', +a, 'attack', [['name', 'Name'], ['dice', 'Damage dice, such as 1d8'], ['ability', 'Uses', 'select', [['finesse', 'Better of Str and Dex'], ['str', 'Strength'], ['dex', 'Dexterity']]], ['bonus', 'Magic bonus', 'number'], ['range', 'Range'], ['type', 'Damage type'], ['proficient', 'Proficient', 'check']], { name: '', dice: '1d6', ability: 'finesse', bonus: 0, proficient: true }),
  editItem: a => editIn('items', +a, 'item', [['name', 'Name'], ['cat', 'Group'], ['qty', 'How many', 'number'], ['weight', 'Weight each, lb.', 'number'], ['heal', 'Heals, such as 2d4+2'], ['value', 'Value, gp', 'number'], ['notes', 'Notes', 'area']], { name: '', cat: C.items[0]?.cat || 'Equipment', qty: 1, weight: 0 }),
  editStory: a => editIn('story', +a, 'section', [['title', 'Title'], ['text', 'Text', 'area']], { title: '', text: '' }),
  editSpell: a => editIn('spells', +a, 'spell', spellFields(C.spells[a]), {}),
  dropSpell: a => { const n = C.spells[a].name; say('', `${n} removed`, 'Undo brings it back.'); commit(`remove ${n}`, c => c.spells.splice(a, 1)); },
  editFeature: a => {
    const i = C.features.findIndex(f => f.id === a), f = C.features[i] || {};
    form(i < 0 ? 'Add feature' : 'Edit feature', [['name', 'Name'], ['kind', 'Group'], ['action', 'Takes', 'select', [['', 'No action'], ['action', 'Action'], ['bonus', 'Bonus action'], ['reaction', 'Reaction']]], ['source', 'Source'], ['max', 'Uses', 'select', [['', 'No limit'], ['1', '1'], ['2', '2'], ['3', '3'], ['cha', 'Charisma modifier'], ['prof', 'Proficiency bonus']]], ['reset', 'Uses come back on a', 'select', [['long', 'Long rest'], ['short', 'Short rest']]], ['text', 'What it does', 'area']],
      { kind: 'Feat', ...f, max: f.uses?.max, reset: f.uses?.reset }, ({ max, reset, ...v }) => { close(); commit(v.name, c => { const n = { ...v, uses: max ? { max, reset } : undefined }; if (i < 0) c.features.push({ id: 'x' + Date.now(), ...n }); else Object.assign(c.features[i], n); }); },
      i < 0 ? null : () => { close(); commit(`delete ${f.name}`, c => c.features.splice(i, 1)); });
  },
  edit: () => {
    const abil = Object.entries(R.ABILITIES), skl = Object.entries(R.SKILLS);
    form('Edit character', [['name', 'Name'], ['subclass', 'College'], ['level', 'Level (use Level up to advance)', 'number'], ['race', 'Species'], ['background', 'Background'], ['alignment', 'Alignment'],
      ...abil.map(([a, n]) => ['ab_' + a, n, 'number']), ['max', 'Hit point maximum', 'number'], ['speed', 'Speed without feats', 'number'], ['aname', 'Armor'], ['abase', 'Armor class before Dexterity', 'number'], ['abonus', 'Shield and other bonuses', 'number'], ['hdLeft', 'Hit dice left', 'number'],
      ...abil.map(([a, n]) => ['sv_' + a, n + ' save proficiency', 'check']), ...skl.map(([s, [n]]) => ['sk_' + s, n, 'select', [[0, 'Not proficient'], [1, 'Proficient'], [2, 'Expert']]]),
      ['languages', 'Languages', 'area'], ['proficiencies', 'Other proficiencies', 'area'], ['about', 'Appearance', 'area']],
    { ...C, max: R.hpMax(C), aname: C.armor.name, abase: C.armor.base, abonus: C.armor.bonus, hdLeft: C.level - C.state.hdUsed, ...Object.fromEntries([...abil.map(([a]) => ['ab_' + a, C.abilities[a]]), ...abil.map(([a]) => ['sv_' + a, C.saves.includes(a)]), ...skl.map(([s]) => ['sk_' + s, C.skills[s] || 0])]) },
    v => { close(); commit('edit character', c => {
      const oldMax = R.hpMax(c);
      for (const k of ['name', 'subclass', 'race', 'background', 'alignment', 'languages', 'proficiencies', 'about', 'speed']) c[k] = v[k];
      c.level = Math.min(20, Math.max(1, Math.floor(v.level))); c.armor = { ...c.armor, name: v.aname, base: v.abase, bonus: v.abonus };
      abil.forEach(([a]) => { c.abilities[a] = Math.min(30, Math.max(1, v['ab_' + a])); }); c.saves = abil.map(([a]) => a).filter(a => v['sv_' + a]);
      skl.forEach(([s]) => { c.skills[s] = +v['sk_' + s]; });
      // Only a maximum you typed yourself overrides the calculated one.
      if (v.max !== oldMax) c.hpBonus = (c.hpBonus || 0) + v.max - R.hpMax(c);
      c.state.hdUsed = Math.min(c.level, Math.max(0, c.level - v.hdLeft)); c.state.hp = Math.min(c.state.hp, R.hpMax(c));
    }); });
  },
  formDelete: () => formDelete?.(),

  addSpell: () => pickSpell({ title: 'Add a spell', taken: C.spells.map(s => s.name), done: s => { close(); commit(`add ${s.name}`, c => c.spells.push(s)); } }),
  picked: a => P.done(plain(SRD.find(s => s.name === a))),
  ownSpell: () => { const done = P.done; form('Write a spell', spellFields({}), { level: Math.max(P.min, Math.min(P.max, 1)), time: '1 action', dur: 'Instantaneous' }, v => { if (!v.name) return; done({ ...v, level: +v.level }); }); },

  browse: () => { B.lists = browseLists(); show('Browse', browseView); },
  browseKind: a => { B.kind = a; drawBrowse(); $('#dlg').scrollTop = 0; $(`[data-act=browseKind][data-arg=${a}]`).focus({ preventScroll: true }); },

  menu: () => show(esc(C.name), menuView),
  level: () => { L = { hp: 'avg', roll: '', asi: '', a: '', b: '', feat: '', featPick: '', featInfo: null, featText: '', featAb: '', picks: [], cantrips: [], expertise: [], swapOut: '', swapIn: null, subPick: '', subclass: null }; openLevel(); },
  hpRoll: () => { L.roll = R.rollDie(8); drawDialog(); },
  lpick: k => {
    const n = C.level + 1, can = k === 'cantrips', top = R.slotsMax(n).length;
    pickSpell({ title: can ? 'Choose a cantrip' : 'Choose a spell', min: can ? 0 : 1, max: can ? 0 : top, all: k === 'picks' && R.SECRETS_LEVELS.includes(n), taken: [...C.spells, ...L.picks, ...L.cantrips, L.swapIn].filter(Boolean).map(s => s.name), done: s => { if (k === 'swapIn') L.swapIn = s; else L[k].push(s); openLevel(); } });
  },
  unpick: a => { const [k, i] = split(a); if (k === 'swapIn') L.swapIn = null; else L[k].splice(i, 1); drawDialog(); },
  levelDo: () => {
    if (L.hp === 'roll' && !(+L.roll >= 1 && +L.roll <= 8)) return $('[data-l=roll]').focus();
    if (L.asi === 'split' && L.a === L.b) L.b = '';
    if ((L.asi === 'two' && !L.a) || (L.asi === 'split' && (!L.a || !L.b))) { drawDialog(); return $('[data-l=b], [data-l=a]').focus(); }
    const n = C.level + 1; close(); say(n, `${C.name} is now level ${n}`, 'Undo takes it back.'); commit(`level ${n}`, c => R.levelUp(c, L));
  },

  subclass: () => show(SUBCLASS.title, subView),
  subclassDo: a => { const s = SUBS[a]; close(); tab = 'features'; say('', s.name, s.note || 'Its features are on your sheet.'); commit(s.name, c => R.setSubclass(c, s)); scrollTo(0, 0); },

  blank: () => { C = R.blankBard(); persist(); render(); ACT.edit(); },
  import: () => { const f = Object.assign(document.createElement('input'), { type: 'file' }); f.onchange = async () => {
    try { const text = await f.files[0].text(), book = R.readBook(text);
      if (book) { localStorage.setItem('rulebook', JSON.stringify(book)); useBook(book); say('', 'Your rulebook is ready', `${bookCounts()}, saved on this device.`); if (C && R.fillSubclass(structuredClone(C), SUBS)) commit('college texts', c => R.fillSubclass(c, SUBS)); else render(); if (view) drawDialog(); navigator.storage?.persist?.(); return; }
      const next = R.readSheet(text); if ($('#dlg').open) close(); say('', `${next.name} is ready`, 'Saved on this device.'); commit('open a character file', () => { C = next; }); navigator.storage?.persist?.(); }
    catch (e) { alert(`That file could not be opened. ${e instanceof SyntaxError ? 'It is not a file from this app.' : e.name === 'QuotaExceededError' ? 'This device has no room for it.' : e.message}`); }
  }; f.click(); },
  export: async () => { if (await saveFile(JSON.stringify(C, null, 1), 'json', 'application/json')) { localStorage.setItem('copied', new Date().toISOString()); if (view) drawDialog(); } },
  exportDoc: () => saveFile(sheetDocx(C), 'docx', DOCX),
};
// The share sheet on a tablet or phone, a download elsewhere. True when the file was handed over.
async function saveFile(content, ending, type) {
  const file = new File([content], `${C.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.${ending}`, { type });
  try {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9999); }
    return true;
  } catch (e) { if (e.name !== 'AbortError') alert('The file could not be saved: ' + e.message); return false; }
}

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg); });
document.addEventListener('toggle', e => { if (e.target.classList?.contains('forms')) forms.open = e.target.open;
  const i = e.target.dataset?.entry; if (i !== undefined && e.target.open) { const b = e.target.lastElementChild; if (!b.innerHTML) b.innerHTML = B.shown[i].body(); } }, true);
document.addEventListener('submit', e => { e.preventDefault(); formDone?.(e.target); });
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.note) { C[d.note] = t.value; persist(); if (saveFailed) renderTray(); }
  else if (t.id === 'bq') { B.q = t.value.trim(); drawBrowse(); }
  else if (t.id === 'q') { P.q = t.value.trim(); $('#plist').innerHTML = pickList(); }
  else if (d.forms) { forms.max[d.forms] = t.value; t.closest('details').lastElementChild.innerHTML = beastList(t.value); }
  else if (d.l) L[d.l] = t.value;
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'plevel') { P.level = t.value; $('#plist').innerHTML = pickList(); }
  else if (t.id === 'pall') { P.all = t.checked; $('#plist').innerHTML = pickList(); }
  else if (d.expert) { L.expertise = t.checked ? [...L.expertise, d.expert] : L.expertise.filter(x => x !== d.expert); drawDialog(); }
  else if (d.l === 'featPick') { const f = FEATS.find(x => x.name === t.value) || null; Object.assign(L, { featInfo: f, feat: f?.name || '', featText: f?.text || '', featAb: f?.raises?.length === 1 ? f.raises[0] : '' }); drawDialog(); }
  else if (d.l === 'subPick') { L.subclass = SUBS.find(s => s.name === t.value) || null; drawDialog(); }
  else if (['hp', 'asi', 'swapOut'].includes(d.l)) drawDialog();
});
// The event arrives late: by then the next dialog may already be open.
$('#dlg').addEventListener('close', () => { if (!$('#dlg').open) view = null; });

render();
let META = [], SUBMETA = [];
function useBook(book) {
  BOOK = book; SRD = book.spells; SUBS = R.joinSubclasses(SUBMETA, book.subclasses);
  FEATS = book.feats.map(f => ({ ...f, ...META.find(m => m.name === f.name), text: f.text, source: f.source })).sort((a, b) => a.name.localeCompare(b.name));
}
Promise.all(['spells.json', 'more.json'].map(f => fetch(f).then(r => r.json()))).then(([srd, more]) => {
  srd.filter(s => more.alsoBard.includes(s.name)).forEach(s => s.classes.push('bard'));
  SRD = srd; META = FEATS = more.feats; CONDITIONS = more.conditions; SUBS = SUBMETA = more.subclasses.filter(s => s.class === 'bard');
  const book = store.get('rulebook'); if (book) useBook(R.readBook(book));
}).catch(() => { say('!', 'The spell list could not be loaded', 'Open the app once with internet.'); renderTray(); });
fetch('browse.json').then(r => r.json()).then(d => { BROWSE = d; }).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
