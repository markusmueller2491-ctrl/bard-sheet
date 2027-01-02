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
const Class = (c = C) => R.classOf(c).name, subTitle = () => R.classOf(C).sub.title, subs = () => SUBS.filter(s => s.class === C.class);
// What is left of a feature's uses: marks to tap for a few, a counter for many.
function counter(f) {
  const max = R.usesMax(C, f), left = usesLeft(f), n = esc(f.name);
  if (max >= R.NO_LIMIT) return '<span class="soft">no limit</span>';
  return max <= 6 ? pips('use', f.id, left, max, n) : `<span class="step">${btn('use', f.id + '|-1', '−', 'link', `aria-label="${n}, one less"${left > 0 ? '' : ' disabled'}`)}${btn('setUse', f.id, `<b>${left}</b>`, 'link', `aria-label="${n}: ${left} left. Change"`)}<span class="soft">of ${max}</span>${btn('use', f.id + '|1', '+', 'link', `aria-label="${n}, one more"${left < max ? '' : ' disabled'}`)}</span>`;
}
const concWord = s => s.conc ? '<span class="tag">concentration</span>' : '';

function header() {
  const t = [['play', 'Play'], ['spells', 'Spells'], ['features', 'Features'], ['gear', 'Gear'], ['story', 'Story']];
  const last = undo.at(-1);
  return `<header><h1>${esc(C.name)}</h1>
    <nav aria-label="Sections">${t.map(([k, n]) => btn('tab', k, n, '', tab === k ? 'aria-current="page"' : '')).join('')}</nav>
    <div class="tools">${btn('undo', '', 'Undo', 'link', last ? `title="Undo: ${esc(last.label)}"` : 'disabled')}${btn('rest', '', 'Rest', 'link')}${btn('browse', '', 'Browse', 'link')}${btn('menu', '', 'More', 'link')}</div></header>`;
}

function rail() {
  const S = C.state, max = R.hpMax(C), low = S.hp <= max / 4, magic = R.casting(C) || C.spells.length, saves = magic || R.classOf(C).dc;
  const slots = R.slotsMax(C);
  return `<aside><div>
    ${btn('hp', '', `<b>${S.hp}</b> <span>of ${max} hit points${S.temp ? `, +${S.temp} temporary` : ''}</span>`, 'hp' + (low ? ' low' : ''), 'aria-label="Hit points: ' + S.hp + ' of ' + max + '. Change"')}
    <div class="bar"><i style="width:${Math.min(100, S.hp / max * 100)}%"></i></div>
    <div class="two">${btn('hp', '', 'Damage or heal', 'btn main')}${btn('insp', '', 'Heroic Inspiration', 'btn' + (S.inspiration ? ' lit' : ''), `aria-pressed="${!!S.inspiration}"`)}</div>
    ${S.hp === 0 ? deathBlock() : ''}
    ${S.conc ? `<div class="alert"><b>Concentrating on ${esc(S.conc)}</b><br>${S.concDC ? `Constitution save, DC ${S.concDC}
      <div class="row">${btn('concSave', '', `Roll ${R.sign(R.save(C, 'con'))}`)}${btn('concKeep', '', 'Kept')}${btn('concEnd', '', 'Lost')}</div>` : btn('concEnd', '', 'End it', 'link flush')}</div>` : ''}
    <div class="vit"><div><b>${R.ac(C)}</b><small>Armor class</small></div>${btn('init', '', `<b>${R.sign(R.initiative(C))}</b><small>Initiative</small>`, '')}<div><b>${R.speed(C)}</b><small>Speed, ft.</small></div>
    ${saves ? `<div><b>${R.spellDC(C)}</b><small>${R.casting(C) || !R.classOf(C).dc ? 'Spell save DC' : 'Ki save DC'}</small></div>` : `<div><b>${R.passive(C, 'insight')}</b><small>Passive insight</small></div>`}${magic ? btn('spellAtk', 'Spell attack', `<b>${R.sign(R.spellAttack(C))}</b><small>Spell attack</small>`, '') : `<div><b>${R.passive(C, 'perception')}</b><small>Passive perception</small></div>`}<div><b>${R.sign(R.prof(C.level))}</b><small>Proficiency</small></div></div>
    </div><div>
    ${C.features.filter(f => f.pool && R.usesMax(C, f)).map(f => `<div class="pool"><span>${esc(f.name)}${R.nowOf(C, f) ? ` <b>${esc(R.nowOf(C, f))}</b>` : ''}</span>${counter(f)}</div>`).join('')}
    ${slots.map((n, i) => !n ? '' : `<div class="pool"><span>${R.ORD[i + 1]} slots</span>${pips('slot', i + 1, R.slotsLeft(C, i + 1), n, R.ORD[i + 1] + '-level slot')}</div>`).join('')}
    <div class="pool"><span>Hit dice <b>d${R.hitDie(C)}</b></span><span class="step">${btn('hd', -1, '−', 'link', `aria-label="One hit die less"${S.hdUsed >= C.level ? ' disabled' : ''}`)}<b>${C.level - S.hdUsed}</b><span class="soft">&nbsp;of ${C.level}</span>${btn('hd', 1, '+', 'link', `aria-label="One hit die more"${S.hdUsed ? '' : ' disabled'}`)}</span></div>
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
      const f = C.features.filter(x => x.action === k), s = C.spells.filter(x => re.test(x.time) && R.ready(C, x));
      return f.length + s.length || k === 'reaction' ? `<h2>${title}</h2>${f.map(featureRow).join('')}
        ${s.length ? `<div class="row">${s.sort(byLevel).map(x => btn('goSpell', x.name, esc(x.name), 'link flush')).join('')}</div>` : ''}
        ${k === 'action' ? '<p class="soft">Always: attack, dash, disengage, dodge, help, hide, ready, search, use an object, grapple, shove.</p>' : ''}
        ${k === 'bonus' ? '<p class="soft">With a light weapon in each hand: a second attack, without your modifier on its damage.</p>' : ''}
        ${k === 'reaction' ? '<p class="soft">Always: an opportunity attack when an enemy leaves your reach.</p>' : ''}` : ''; }).join('')}
  </div></div>`;
}
const byLevel = (a, b) => a.level - b.level || a.name.localeCompare(b.name);

const notRead = (what, source) => what ? `<p class="alert">Parts of this were hard to read in the scan. Compare it with the ${esc(source)}.</p>` : '';
function featureRow(f) {
  const id = 'f:' + f.id, isOpen = open.has(id), pool = f.spends ? feature(f.spends) : f, max = pool ? R.usesMax(C, pool) : 0, left = max ? usesLeft(pool) : 0, roll = R.rollOf(C, f);
  const button = f.spends || f.pool || (f.uses && roll), cost = f.cost || 1, now = f.pool ? '' : R.nowOf(C, f), names = R.picked(f).map(o => o.name).join(', ');
  return `<div class="item"><div class="head">${btn('open', id, `${esc(f.name)}${[names, now, f.source].some(Boolean) ? `<small>${[names, now, f.source].filter(Boolean).map(esc).join(', ')}</small>` : ''}`, 'open', `aria-expanded="${isOpen}"`)}
    ${f.uses && !button ? counter(f) : ''}
    ${button && max ? btn('spend', f.id, max >= R.NO_LIMIT ? 'Use' : `Use${cost > 1 ? ' ' + cost : ''}, ${left} left`, 'btn', left >= cost ? '' : 'disabled') : !f.uses && roll ? btn('rollFeature', f.id, `Roll ${esc(roll)}`) : ''}</div>
    ${isOpen ? `<div class="body pre">${notRead(f.check, f.source)}${f.text || !String(f.id).startsWith('sub-') ? esc(R.fill(C, f.text)) : needsBook('The full text appears here')}${f.choose ? optionsChosen(f) : ''}${f.id === 'wild-shape' ? beastForms(f) : ''}<div class="row">${btn('editFeature', f.id, 'Edit', 'link flush')}</div></div>` : ''}</div>`;
}
/* Choices inside a feature: a fighting style, invocations, metamagic */
const optionText = o => o.text ? `<p class="pre">${esc(o.text)}</p>` : `<p class="soft">${o.source ? `In the ${esc(o.source)}.` : 'No text.'}</p>`;
const optionsChosen = f => `${R.picked(f).map(o => `<h4>${esc(o.name)}</h4>${optionText(o)}`).join('')}<div class="row">${btn('option', f.id, (f.picks || []).length ? 'Change the choice' : 'Choose', 'btn')}</div>`;
function optionView(id) {
  const f = feature(id), n = R.at(f.choose.n, C.level), have = f.picks || [], own = have.filter(p => typeof p === 'object'), elsewhere = C.features.filter(x => x !== f && x.choose?.from === f.choose.from).flatMap(x => x.picks || []);
  const row = (o, on, arg) => `<div class="item"><div class="head"><details class="grow"><summary class="open">${esc(o.name)}${o.needs || o.source ? `<small>${esc([o.needs && `Needs ${o.needs}`, o.source].filter(Boolean).join(', '))}</small>` : ''}</summary><div class="body">${optionText(o)}</div></details>${btn('optionDo', `${id}|${arg}`, on ? 'Chosen' : 'Choose', 'btn' + (on ? ' on' : ''), `aria-pressed="${on}" aria-label="${esc(o.name)}"${!on && have.length >= n ? ' disabled' : ''}`)}</div></div>`;
  return `<p class="soft">${have.length} of ${n} chosen. Tap a name to read it${have.length >= n ? ', or a chosen one to give it up' : ''}.</p>${own.map(o => row(o, true, o.name)).join('')}${(R.OPTIONS[f.choose.from] || []).filter(o => (o.level || 1) <= C.level && !elsewhere.includes(o.name)).map(o => row(o, have.includes(o.name), o.name)).join('')}
    <div class="end">${have.length < n ? btn('optionOwn', id, 'Write your own', 'link') : ''}${btn('close', '', 'Done', 'btn main')}</div>`;
}
const choiceLabel = c => c.kind === 'option' ? `${esc(c.name)}${c.n > 1 ? `: ${c.n}` : ''}` : c.kind === 'subclass' ? esc(c.name) : c.n ? `${c.n} ${c.name}` : c.name.replace(/^./, x => x.toUpperCase());
function choices() {
  const list = R.stillToChoose(C);
  return list.length ? `<div class="alert"><b>Still to choose</b><div class="row">${list.map(c => btn('choose', `${c.kind}|${c.id || c.level || ''}`, choiceLabel(c))).join('')}</div></div>` : '';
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
const formMax = name => forms.max[name] ?? R.formLimit(name, C.level, C.subclass);
function beastForms(s) {
  if (R.formLimit(s.name, C.level) === null) return '';
  if (!BOOK?.beasts?.length) return '<p class="soft">Beast forms appear here once you open your newest rulebook file, under More.</p>';
  return `<details class="forms" ${forms.open ? 'open' : ''}><summary>Beast forms</summary>
    <label class="f"><span>Highest challenge rating${s.name === 'Wild Shape' ? '. No flying speed before level 8, no swimming speed before level 4' : `: ${s.name === 'Polymorph' ? 'the target’s level' : 'half the target’s level'}, or its own challenge rating if it has one`}</span><input type="number" inputmode="decimal" min="0" max="30" step="any" value="${esc(formMax(s.name))}" data-forms="${esc(s.name)}" class="own"></label>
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
  const id = 's:' + s.name, isOpen = open.has(id), i = C.spells.indexOf(s), dice = R.spellDice(C, s), max = R.slotsMax(C), ready = R.ready(C, s), ritual = R.canRitual(C, s), arc = R.arcanum(C, s), at = R.castLevel(C, s);
  const levels = ready && !arc ? max.map((n, k) => n && k + 1).filter(l => l >= s.level && l) : [];
  // Without spell slots, as with a spell from a feat or an item, a cast costs nothing here.
  const free = s.level && ready && !max.length, once = arc ? btn('cast', `${i}|a`, 'Cast', 'btn', R.arcanumUsed(C, s) ? 'disabled' : `aria-label="Cast ${esc(s.name)}"`) : free ? btn('cast', `${i}|n`, 'Cast', 'btn', `aria-label="Cast ${esc(s.name)}"`) : '';
  const cast = s.level === 0 ? (dice ? btn('cast', `${i}|0`, `Roll ${dice.dice}`) : '') : once || (isOpen ? '' : ready ? btn('cast', `${i}|${at}`, 'Cast', 'btn', R.slotsLeft(C, at) > 0 ? `aria-label="Cast ${esc(s.name)}"` : 'disabled') : ritual ? btn('cast', `${i}|r`, 'Ritual', 'btn', `aria-label="Cast ${esc(s.name)} as a ritual"`) : '');
  const tag = t => `<span class="tag">${t}</span>`;
  return `<div class="item${ready ? '' : ' unready'}"><div class="head">${btn('open', id, `${esc(s.name)}${concWord(s)}${s.ritual ? tag('ritual') : ''}${s.granted ? tag('always there') : s.extra ? tag('extra') : arc ? tag('once per long rest') : ready ? '' : tag('not prepared')}<small>${spellFacts(s)}</small>`, 'open', `aria-expanded="${isOpen}"`)}${cast}</div>
    ${isOpen ? `<div class="body">${s.level ? `<div class="row">${levels.map(l => btn('cast', `${i}|${l}`, `Cast at ${R.ORD[l]}${dice && l > s.level && R.spellDice(C, s, l).dice !== dice.dice ? `: ${R.spellDice(C, s, l).dice}` : ''}`, 'btn' + (l === at ? ' main' : ''), R.slotsLeft(C, l) > 0 ? '' : 'disabled')).join('')}${ritual ? btn('cast', `${i}|r`, 'As a ritual, no slot') : ''}</div>` : ''}
      ${R.spellHasAttack(s) ? `<div class="row">${btn('spellAtk', s.name, `Attack ${R.sign(R.spellAttack(C))}`)}</div>` : ''}
      ${spellBody(s)}<div class="row">${R.casting(C)?.prepares && R.counts(s) ? btn('prepOne', i, s.prepared ? 'Stop preparing' : 'Prepare', 'btn', !s.prepared && R.prepared(C) >= R.preparesMax(C) ? 'disabled' : '') : ''}${btn('editSpell', i, 'Edit')}${s.granted ? '' : btn('dropSpell', i, 'Remove from my spells', 'btn hurt')}</div></div>` : ''}</div>`;
}
const FILTERS = { all: ['All', () => true], action: ['Action', s => /^1 action/i.test(s.time)], bonus: ['Bonus action', s => /^1 bonus/i.test(s.time)], free: ['No concentration', s => !s.conc], ritual: ['Ritual', s => s.ritual], ready: ['Prepared', s => R.ready(C, s)] };
function spells() {
  const cast = R.casting(C), c = R.cantrips(C), cm = R.cantripsMax(C), k = R.known(C), slots = R.slotsMax(C), list = C.spells.filter(FILTERS[filter][1]).sort((a, b) => R.ready(C, b) - R.ready(C, a) || byLevel(a, b));
  const has = !cast ? '' : [cast.book ? `${k} spells in the spellbook` : cast.known ? `${k} of ${R.spellsKnownMax(C)} spells known` : '', cast.prepares ? `${R.prepared(C)} of ${R.preparesMax(C)} prepared` : '', cm ? `${c} of ${cm} cantrips` : ''].filter(Boolean).join(', ') + '.';
  return `<div class="row">${Object.entries(FILTERS).filter(([f]) => f !== 'ready' || cast?.prepares).map(([f, [n]]) => btn('filter', f, n, 'btn mini' + (filter === f ? ' on' : ''), `aria-pressed="${filter === f}"`)).join('')}<span class="grow"></span>${cast?.prepares ? btn('prepare', '', 'Prepare spells', 'btn main') : ''}${btn('addSpell', '', 'Add a spell')}</div>
    <p class="soft t8">${has || `A level ${C.level} ${Class().toLowerCase()} has no spells from the class. Add one here if a feat, your species or an item gives it.`}</p>${choices()}
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => { const s = list.filter(x => x.level === l), at = cast?.type === 'pact' ? slots.length : l; return s.length ? `<h2>${l ? R.ORD[l] + ' level' : 'Cantrips'}<span class="aside">${!l ? 'No slot needed' : cast?.type === 'pact' && l > 5 ? 'No slot, once per long rest' : slots.length ? `${R.slotsLeft(C, at)} of ${slots[at - 1] || 0} slots left` : ''}</span></h2>${s.map(spellRow).join('')}` : ''; }).join('') || '<p class="t16">No spells here yet.</p>'}`;
}
/* Preparing spells: from the whole class list, or from the spellbook */
let PREP = null;
function prepareView() {
  const max = R.preparesMax(C), book = R.casting(C).book;
  return `<p class="soft"><b id="pcount">${PREP.on.size} of ${max}</b> prepared. ${book ? 'This is your spellbook; add spells to it with Add a spell.' : `Every ${Class().toLowerCase()} spell you have slots for.`} You can change them after a long rest.</p>
    ${PREP.list.map((s, i) => `${s.level !== PREP.list[i - 1]?.level ? `<h3>${R.ORD[s.level]} level</h3>` : ''}<div class="item"><div class="head"><details class="grow" data-prep-body="${i}"><summary class="open">${esc(s.name)}${concWord(s)}${s.ritual ? '<span class="tag">ritual</span>' : ''}<small>${spellFacts(s)}</small></summary><div class="body"></div></details><label class="pick"><input type="checkbox" data-prep="${i}" ${PREP.on.has(s.name) ? 'checked' : PREP.on.size >= max ? 'disabled' : ''} aria-label="Prepare ${esc(s.name)}"></label></div></div>`).join('') || `<p>${book ? 'The spellbook is empty.' : 'Nothing here yet.'}</p>`}
    <div class="end sticky">${btn('prepareDo', '', 'Done', 'btn main')}</div>`;
}
function features() {
  const kinds = [...new Set(C.features.map(f => f.kind || 'Other'))];
  return choices() + kinds.map((k, i) => `<h2>${esc(k)}${i ? '' : btn('editFeature', '', 'Add', 'link')}</h2>${C.features.filter(f => (f.kind || 'Other') === k).map(featureRow).join('')}`).join('')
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
    $('#app').innerHTML = `<main class="welcome"><h1>Character Sheet</h1><p>A character sheet for the table: hit points, spells, rests and new levels. It works without internet, and your character stays on this device.</p>
      <div class="row">${btn('import', '', 'Open a character file', 'btn main')}${btn('blank', '', 'Start a new character')}</div></main>`;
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
function form(title, fields, values, done, remove, intro = '') {
  formDone = f => done(Object.fromEntries(fields.map(([k, , t]) => [k, t === 'check' ? f.elements[k].checked : t === 'number' || k === 'level' ? +f.elements[k].value || 0 : f.elements[k].value.trim()])));
  formDelete = remove;
  show(title, () => `<form id="form">${intro}<div class="fields">${fields.map(([k, l, t = 'text', o]) => {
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
  const die = R.hitDie(C), left = C.level - C.state.hdUsed, con = R.sign(R.abilityMod(C, 'con'));
  return `<p>${C.state.hp} of ${R.hpMax(C)} hit points, ${left} of ${C.level} hit dice left.</p>
    <h3>Short rest, 1 hour</h3><p class="soft">Spend as many hit dice as you like, then finish.${R.casting(C)?.type === 'pact' ? ' Your pact slots come back too.' : ''}</p>
    <div class="row">${btn('hitDie', '', `Roll a hit die, d${die} ${con}`, 'btn', left ? '' : 'disabled')}<input id="own" type="number" inputmode="numeric" min="1" max="${die}" placeholder="Your own roll" aria-label="Your own d${die} roll" class="own">${btn('hitDie', 'own', 'Add it', 'btn', left ? '' : 'disabled')}
    ${feature('song') ? btn('songDie', '', `Song of Rest, ${R.songDie(C.level)}`) : ''}</div>
    <div class="end">${btn('shortRest', '', 'Finish the short rest', 'btn main')}</div>
    <h3>Long rest, 8 hours</h3><p class="soft">All hit points, ${R.slotsMax(C).length ? 'all spell slots, ' : ''}all uses, and up to ${Math.max(1, Math.floor(C.level / 2))} hit dice.</p>
    <div class="end">${btn('longRest', '', 'Finish a long rest', 'btn main')}</div>`;
};

let CONDITIONS = {}, BOOK = null;
const bookCounts = () => `${BOOK.spells.length} spells, ${BOOK.feats.length} feats, ${BOOK.subclasses.filter(s => s.features.length).length} subclasses and ${BOOK.beasts.length} beasts`;
const EXHAUST = ['None', 'Disadvantage on ability checks', 'Speed halved', 'Disadvantage on attacks and saves', 'Hit point maximum halved', 'Speed 0', 'Death'];
const condView = () => `${Object.entries(CONDITIONS).map(([n, t]) => { const on = C.state.conditions.includes(n); return `<div class="item"><div class="head"><div class="grow"><h3>${n}</h3><p class="soft pre">${esc(t)}</p></div>${btn('cond', n, on ? 'Active' : 'Set', 'btn' + (on ? ' on' : ''), `aria-pressed="${on}" aria-label="${n}"`)}</div></div>`; }).join('')}
  <div class="item"><div class="head"><div class="grow"><h3>Exhaustion ${C.state.exhaustion}</h3><span class="soft">${EXHAUST[C.state.exhaustion]}${C.state.exhaustion > 1 ? ', and everything before it' : ''}</span></div>${btn('exhaust', -1, 'Less')}${btn('exhaust', 1, 'More')}</div></div>`;

const menuView = () => `<div class="item"><div class="head"><div class="grow"><h3>Level up</h3><span class="soft">${C.level < 20 ? `Go from level ${C.level} to ${C.level + 1}` : 'Level 20, the highest there is'}</span></div>${btn('level', '', 'Start', 'btn main', C.level < 20 ? '' : 'disabled')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>${subTitle()}</h3><span class="soft">${C.subclass ? esc(C.subclass) : C.level < R.subclassLevel(C) ? `You choose one at level ${R.subclassLevel(C)}` : 'Not chosen yet'}</span></div>${btn('subclass', '', C.subclass ? 'Change' : 'Choose', 'btn', C.level < R.subclassLevel(C) ? 'disabled' : '')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Edit character</h3><span class="soft">Scores, skills, armor, hit points, descriptions</span></div>${btn('edit', '', 'Open')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Save a copy</h3><span class="soft">${store.get('copied') ? 'Last copy: ' + esc(new Date(store.get('copied')).toLocaleDateString()) : 'No copy saved yet. The sheet lives only on this device.'}</span></div>${btn('export', '', 'Save')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Export as a document</h3><span class="soft">A Word file to read, print or edit. For Google Docs, save it to Google Drive and open it there.</span></div>${btn('exportDoc', '', 'Export')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Open a character file</h3><span class="soft">Replaces ${esc(C.name)} here. Undo brings the old sheet back.</span></div>${btn('import', '', 'Open')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>New character</h3><span class="soft">Starts an empty sheet in place of ${esc(C.name)}. Save a copy first if you want to keep this one.</span></div>${btn('blank', '', 'Start')}</div></div>
  <div class="item"><div class="head"><div class="grow"><h3>Rulebook file</h3><span class="soft">${BOOK ? `${bookCounts()}, kept on this device` : 'Not opened yet. It adds the spells, feats and subclasses from your own books.'}</span></div>${btn('import', '', BOOK ? 'Replace' : 'Open')}</div></div>
  <p class="soft small t16">Includes material from the System Reference Document 5.1 by Wizards of the Coast LLC, available under the <a href="https://creativecommons.org/licenses/by/4.0/legalcode">Creative Commons Attribution 4.0 License</a>. Unofficial, not endorsed by Wizards of the Coast. Typeface: EB Garamond, SIL Open Font License.</p>`;

/* Spell picker, used by "Add a spell" and by levelling up */
let P = null;
function pickSpell(opts) {
  P = { q: '', all: false, level: '', max: 9, min: 0, taken: [], ...opts };
  show(opts.title, () => `<label class="f"><span>Search by name or text</span><input id="q" type="search" autocomplete="off"></label>
    <div class="row t8"><select id="plevel" aria-label="Spell level"><option value="">Every level</option>${R.ORD.map((n, i) => i >= P.min && i <= P.max ? `<option value="${i}">${i ? n + ' level' : 'Cantrips'}</option>` : '').join('')}</select>
    <label class="pick"><input type="checkbox" id="pall" ${P.all ? 'checked' : ''}>Every class, not only ${Class().toLowerCase()}</label><span class="grow"></span>${btn('ownSpell', '', 'Write your own', 'link')}</div><div id="plist">${pickList()}</div>`);
}
function pickList() {
  const q = P.q.toLowerCase(), list = SRD.filter(s => s.level >= P.min && s.level <= P.max && (P.level === '' || s.level === +P.level) && (P.all || R.onList(C, s)) && !P.taken.includes(s.name) && (!q || (s.name + ' ' + s.text).toLowerCase().includes(q)));
  list.sort((a, b) => b.name.toLowerCase().includes(q) - a.name.toLowerCase().includes(q) || byLevel(b, a) * (P.min ? 1 : -1) || 0);
  return list.map(s => `<details class="item"><summary class="open">${esc(s.name)}${concWord(s)}<small>${s.level ? R.ORD[s.level] : 'Cantrip'}, ${spellFacts(s)}</small></summary><div class="body"><div class="row">${btn('picked', s.name, 'Choose ' + esc(s.name), 'btn main')}</div>${spellBody(s)}</div></details>`).join('')
    || `<p>Nothing found. ${BOOK ? 'Homebrew goes in with “Write your own”.' : 'Spells outside the open rules appear once you open your rulebook file, under More.'}</p>`;
}
const SPELL_FIELDS = [['name', 'Name'], ['level', 'Level', 'select', R.ORD.map((n, i) => [i, n])], ['time', 'Casting time', 'select', ['1 action', '1 bonus action', '1 reaction', '1 minute', '10 minutes', '1 hour'].map(x => [x, x])], ['range', 'Range'], ['dur', 'Duration'], ['comps', 'Components'], ['school', 'School'], ['source', 'Source'],
  ['conc', 'Needs concentration', 'check'], ['ritual', 'Can be a ritual', 'check'], ['extra', 'Extra: doesn’t count toward your spells (a feat, an item)', 'check'], ['text', 'What it does. Dice and saving throws are read from this text.', 'area']];
const spellFields = s => SPELL_FIELDS.map(f => f[0] === 'time' && s.time && !f[3].some(([v]) => v === s.time) ? [f[0], f[1], f[2], [...f[3], [s.time, s.time]].map(([v, n]) => [esc(v), esc(n)])] : f);
const plain = s => { const { classes, ...x } = structuredClone(s); return x; };

/* Browse: everything there is to look up. A text is put on the page when its entry is opened. */
let BROWSE = { rules: [], gear: [], magic: [] };
const B = { kind: 'rules', q: '', lists: {}, shown: [] };
const KINDS = { rules: 'Rules', conditions: 'Conditions', classes: 'Classes', subs: 'Subclasses', spells: 'Spells', feats: 'Feats', gear: 'Equipment', magic: 'Magic items', beasts: 'Beasts' };
const needsBook = what => `<p class="soft">${what} once you open your rulebook file, under More.</p>`;
// For looking up: your own numbers when it is your class, and plain wording when it is another.
const lookup = (cls, t) => { const mine = C && C.class === cls; return esc(R.fill(mine ? C : R.newCharacter(cls), mine ? t : String(t || '').replace(/ = \{(dc|atk)\}/g, ''))); };
const subBody = s => `${s.features.map(f => `<h4>${esc(f.name)}<small>${R.ORD[f.level] || f.level + 'th'} level</small></h4>${notRead(f.check, s.source)}${f.text ? `<p class="pre">${lookup(s.class, f.text)}</p>` : ''}${f.choose ? `<p>${(R.OPTIONS[f.choose.from] || []).map(o => `<b>${esc(o.name)}.</b> ${esc(o.text || '')}`).join(R.OPTIONS[f.choose.from]?.[0]?.text ? '<br>' : ' ')}</p>` : ''}`).join('')}${spellTable(s)}${s.features.every(f => f.text) ? '' : needsBook('The full texts appear here')}`;
const spellTable = s => s.spells ? `<h4>Spells it gives you</h4><p>${Object.entries(s.spells).map(([l, n]) => `Level ${l}: ${n.map(esc).join(', ')}`).join('<br>')}</p>` : s.expands ? `<h4>Added to your spell list</h4><p>${s.expands.map(esc).join(', ')}</p>` : '';
function classBody(k) {
  const c = R.CLASSES[k], list = a => a.map(x => R.SKILLS[x][0]).join(', ');
  return `<p>Hit die d${c.die}. Saving throws: ${c.saves.map(a => R.ABILITIES[a]).join(' and ')}. ${c.skills.n} skills${c.skills.from.length > 17 ? ' of your choice' : ` from ${list(c.skills.from)}`}.</p><p>${esc(c.proficiencies)}.</p><p>${esc(c.sub.title)} at level ${c.sub.level}, improvements at levels ${c.asi.join(', ')}.</p>
    ${c.features.map(f => `<h4>${esc(f.name)}<small>${R.ORD[f.level] || f.level + 'th'} level</small></h4><p class="pre">${lookup(k, f.text)}</p>${f.choose ? `<details><summary class="open">The options</summary><div class="body">${R.OPTIONS[f.choose.from].map(o => `<h4>${esc(o.name)}</h4>${optionText(o)}`).join('')}</div></details>` : ''}`).join('')}`;
}
const subNames = s => s.features.map(f => f.name).join(', ');
const subView = () => { const now = R.currentSubclass(C, subs()); return `<p class="soft">Features up to level ${C.level} go on your sheet now, the rest as you reach them. Features you wrote yourself stay as they are.</p><div class="browse">${subs().map((s, i) => `<details class="item"><summary class="open">${esc(s.name)}${s === now ? '<span class="tag">yours</span>' : ''}<small>${esc(subNames(s))}</small></summary><div class="body"><div class="row">${btn('subclassDo', i, `${s === now ? 'Renew' : 'Choose'} ${esc(s.name)}`, 'btn main')}</div>${subBody(s)}</div></details>`).join('')}</div>`; };
const featNeeds = f => f.needs ? `Needs ${f.needs.any.map(a => R.ABILITIES[a]).join(' or ')} ${f.needs.min}` : '';
function browseLists() {
  const heads = t => [...t.matchAll(/^#+ (.*)$/gm)].map(m => m[1]).join(', '), beasts = BOOK?.beasts || [];
  return {
    rules: BROWSE.rules.map(r => ({ name: r.name, small: [r.part, heads(r.text)].filter(Boolean).join(': '), find: r.part + ' ' + r.text, body: () => R.markup(r.text) })),
    conditions: [...Object.entries(CONDITIONS).map(([name, t]) => ({ name, small: '', find: t, body: () => `<p class="pre">${esc(t)}</p>` })),
      { name: 'Exhaustion', small: 'Six levels, each with everything before it', find: EXHAUST.join(' '), body: () => `<ol>${EXHAUST.slice(1).map(t => `<li>${t}</li>`).join('')}</ol><p>A long rest with food and drink takes away one level.</p>` }],
    spells: [...SRD].sort(byLevel).map(s => ({ name: s.name, tag: s.conc ? 'concentration' : '', small: [s.level ? `${R.ORD[s.level]} level` : 'Cantrip', (s.classes || []).join(' '), String(s.time || '').split(', which')[0], s.range].filter(Boolean).join(', '), find: `${s.school} ${s.text}`, body: () => spellBody(s) })),
    feats: FEATS.map(f => ({ name: f.name, small: featNeeds(f), find: f.text || '', body: () => f.text ? `<p class="soft">${esc(f.source)}</p><p class="pre">${esc(f.text)}</p>` : `${f.raises ? `<p>Raises ${f.raises.map(a => R.ABILITIES[a]).join(' or ')} by 1.</p>` : ''}<p class="soft">In the ${esc(f.source)}.</p>${needsBook('The full text appears here')}` })),
    classes: Object.entries(R.CLASSES).map(([k, c]) => ({ name: c.name, small: `d${c.die}, ${c.cast ? `casts with ${R.ABILITIES[c.cast.ability]}` : 'no spells of its own'}`, find: c.features.map(f => `${f.name} ${f.text}`).join(' '), body: () => classBody(k) })),
    subs: [...SUBS.filter(s => s.class === C?.class), ...SUBS.filter(s => s.class !== C?.class)].map(s => ({ name: s.name, tag: s.class, small: subNames(s), find: s.class + ' ' + s.features.map(f => `${f.name} ${f.text || ''}`).join(' '), body: () => subBody(s) })),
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
  const n = C.level + 1, K = R.classOf(C), cast = R.casting(C, n), top = R.slotsMax(C, n).length, newSpells = cast?.book ? 2 : Math.max(0, R.spellsKnownMax(C, n) - R.known(C)), newCan = Math.max(0, R.cantripsMax(C, n) - R.cantrips(C)), die = K.die;
  const arc = cast?.type === 'pact' ? R.ARCANUM[n] : 0, mine = subs();
  const abil = (k, label, only) => `<label class="f"><span>${label}</span><select data-l="${k}"><option value="">Choose</option>${Object.entries(R.ABILITIES).filter(([a]) => !only || only.includes(a)).map(([a, x]) => `<option value="${a}" ${L[k] === a ? 'selected' : ''} ${C.abilities[a] >= 20 ? 'disabled' : ''}>${x}, now ${C.abilities[a]}</option>`).join('')}</select></label>`;
  const radio = (k, v, label) => `<label class="pick"><input type="radio" name="${k}" data-l="${k}" value="${v}" ${L[k] === v ? 'checked' : ''}>${label}</label>`;
  const chosen = (key, list) => list.map((s, i) => `<div class="pool"><span><b>${esc(s.name)}</b> <span class="soft">${s.level ? R.ORD[s.level] + ' level' : 'cantrip'}</span></span>${btn('unpick', `${key}|${i}`, 'Remove', 'link')}</div>`).join('');
  const con = R.abilityMod(C, 'con'), secrets = cast?.anyClass?.includes(n), g = R.gains(C, n);
  return `${g.length ? `<h3>You gain</h3><ul>${g.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${n >= K.sub.level && !C.subclass && mine.length ? `<h3>${subTitle()}</h3><div class="fields"><label class="f wide"><span>Its features go on your sheet as you reach their levels</span><select data-l="subPick"><option value="">Decide later, under More</option>${mine.map(s => `<option ${L.subPick === s.name ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div>${L.subclass ? `<div class="browse"><div class="body">${subBody(L.subclass)}</div></div>${L.subclass.note ? `<p class="soft">${esc(L.subclass.note)}</p>` : ''}` : ''}` : ''}
    ${g.includes('Additional Magical Secrets') ? '<p class="soft">Add the two spells afterwards: Spells, Add a spell, Every class. Then edit each one and mark it as extra.</p>' : ''}
    <h3>Hit points</h3>${radio('hp', 'avg', `Take the average: ${die / 2 + 1} ${R.sign(con)}`)}<div class="row">${radio('hp', 'roll', `Roll a d${die} ${R.sign(con)}`)}${L.hp === 'roll' ? `<input data-l="roll" type="number" inputmode="numeric" min="1" max="${die}" value="${esc(L.roll)}" aria-label="Your d${die} roll" placeholder="Your roll" class="own">${btn('hpRoll', '', 'Roll for me')}` : ''}</div>
    ${K.asi.includes(n) ? `<h3>Improvement</h3>${radio('asi', 'two', 'Raise one score by 2')}${L.asi === 'two' ? `<div class="fields">${abil('a', 'Score')}</div>` : ''}
      ${radio('asi', 'split', 'Raise two scores by 1')}${L.asi === 'split' ? `<div class="fields">${abil('a', 'First')}${abil('b', 'Second')}</div>` : ''}
      ${radio('asi', 'feat', 'Take a feat')}${L.asi === 'feat' ? `<div class="fields"><label class="f"><span>Feat</span><select data-l="featPick"><option value="">Write my own</option>${FEATS.map(f => `<option ${L.featPick === f.name ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      ${L.featInfo ? '' : `<label class="f"><span>Its name</span><input data-l="feat" value="${esc(L.feat)}" autocomplete="off"></label>`}${!L.featInfo || L.featInfo.raises ? abil('featAb', L.featInfo ? 'Raises by 1' : 'Score it raises by 1, if any', L.featInfo?.raises) : ''}
      ${L.featInfo && !R.meets(C, L.featInfo.needs) ? `<p class="alert down wide"><b>${esc(C.name)} doesn’t qualify.</b> ${esc(L.feat)} needs ${L.featInfo.needs.any.map(a => R.ABILITIES[a]).join(' or ')} ${L.featInfo.needs.min}. Ask your DM before you take it.</p>` : ''}<label class="f wide"><span>What it does${BOOK ? '' : '. Open your rulebook file under More to fill this in from the book'}</span><textarea data-l="featText">${esc(L.featText)}</textarea></label></div><p class="soft">Spells from the feat go in afterwards: Spells, Add a spell, then mark them as extra.</p>` : ''}` : ''}
    ${K.expertise.includes(n) ? `<h3>Expertise in two skills</h3><div class="cols">${Object.keys(R.SKILLS).filter(s => C.skills[s] === 1).map(s => `<label class="pick"><input type="checkbox" data-expert="${s}" ${L.expertise.includes(s) ? 'checked' : ''} ${L.expertise.length > 1 && !L.expertise.includes(s) ? 'disabled' : ''}>${R.SKILLS[s][0]}</label>`).join('')}</div>` : ''}
    ${newCan ? `<h3>New cantrip${newCan > 1 ? 's' : ''}: ${L.cantrips.length} of ${newCan}</h3>${chosen('cantrips', L.cantrips)}${L.cantrips.length < newCan ? btn('lpick', 'cantrips', 'Choose a cantrip') : ''}` : ''}
    ${newSpells ? `<h3>${cast.book ? 'New in the spellbook' : `New spell${newSpells > 1 ? 's' : ''}`}: ${L.picks.length} of ${newSpells}</h3><p class="soft">Up to ${R.ORD[top]} level${secrets ? ', from any class' : ''}.</p>${chosen('picks', L.picks)}${L.picks.length < newSpells ? btn('lpick', 'picks', 'Choose a spell') : ''}` : ''}
    ${arc ? `<h3>Mystic Arcanum</h3><p class="soft">One ${R.ORD[arc]}-level spell, once per long rest and without a slot.</p>${chosen('arcana', L.arcana)}${L.arcana.length ? '' : btn('lpick', 'arcana', 'Choose a spell')}` : ''}
    ${cast?.known && R.known(C) ? `<h3>Swap a spell, if you like</h3><div class="row"><select data-l="swapOut" aria-label="Spell to give up"><option value="">Keep them all</option>${C.spells.filter(s => R.counts(s) && !R.arcanum(C, s)).sort(byLevel).map(s => `<option ${L.swapOut === s.name ? 'selected' : ''} value="${esc(s.name)}">Give up ${esc(s.name)}</option>`).join('')}</select>${L.swapOut ? (L.swapIn ? `for <b>${esc(L.swapIn.name)}</b>${btn('unpick', 'swapIn|0', 'Remove', 'link')}` : btn('lpick', 'swapIn', 'Choose its replacement')) : ''}</div>` : ''}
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

  check: a => { const half = R.jack(C, a); d20(`${R.ABILITIES[a]} check${half ? `, with ${C.class === 'bard' ? 'Jack of All Trades' : 'Remarkable Athlete'}` : ''}`, R.abilityMod(C, a) + half); renderTray(); },
  save: a => { d20(`${R.ABILITIES[a]} save`, R.save(C, a)); renderTray(); },
  skill: a => { d20(R.SKILLS[a][0], R.skill(C, a), C.features.some(f => f.min10 === true ? C.skills[a] : f.min10?.includes(a)) ? 10 : 0); renderTray(); },
  init: () => { d20('Initiative', R.initiative(C)); renderTray(); },
  spellAtk: a => { d20(a, R.spellAttack(C)); renderTray(); },
  hit: a => { const w = C.weapons[a]; crit = d20(`${w.name} to hit`, R.attack(C, w).hit).natural >= R.critOn(C) ? a : false; if (crit !== false) tray.detail += ' Your next damage roll is critical.'; renderTray(); },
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
  use: a => { const [id, d] = split(a), f = feature(id); commit(f.name, c => { c.state.used[id] = Math.min(R.usesMax(c, f), Math.max(0, (c.state.used[id] || 0) - d)); }); },
  setUse: a => { const f = feature(a), max = R.usesMax(C, f); form(esc(f.name), [['n', `Left, of ${max}`, 'number']], { n: usesLeft(f) }, v => { close(); commit(f.name, c => { c.state.used[a] = Math.min(max, Math.max(0, max - Math.floor(v.n))); }); }); },
  rollFeature: a => { const f = feature(a), r = R.rollDice(R.rollOf(C, f)); say(r.total, f.name, r.detail); renderTray(); },
  spend: a => {
    const f = feature(a), pool = f.spends ? feature(f.spends) : f, left = usesLeft(pool), limit = R.usesMax(C, pool) < R.NO_LIMIT;
    const pay = n => commit(f.name, c => { if (limit) c.state.used[pool.id] = (c.state.used[pool.id] || 0) + n; });
    if (f.amount) return form(esc(f.name), [['n', `How many of the ${left} left`, 'number']], { n: '' }, v => { const n = Math.min(left, Math.floor(v.n)); if (!(n > 0)) return; close(); say(n, f.name, `${left - n} left`); pay(n); });
    const cost = f.cost || 1, roll = R.rollOf(C, f), after = limit ? `${left - cost} left` : '';
    if (roll) { const r = R.rollDice(roll); say(r.total, f.heals ? `${f.name}: you regain ${r.total}` : f.name, [r.detail, after].filter(Boolean).join('. ')); pay(cost); if (f.heals) { R.heal(C, r.total); persist(); render(); } return; }
    if (a === 'bardic') say(R.inspirationDie(C.level), f.name, 'Give this die to an ally.');
    else say('', f.name, pool === f ? after || 'Used.' : `${pool.name}: ${cost} spent, ${after}`);
    pay(cost);
  },
  cast: a => {
    const [i, l] = split(a), s = C.spells[i], ritual = l === 'r', slotless = /[ran]/.test(l), lv = slotless ? s.level : +l, d = R.spellDice(C, s, lv), old = C.state.conc, save = R.spellSave(s);
    const r = d && R.rollDice(d.dice);
    const extra = [save ? `${save} save DC ${R.spellDC(C)}` : '', r ? `${d.dice} ${d.kind}: ${r.detail}` : '', s.conc && old && old !== s.name ? `${old} ends` : ''].filter(Boolean).join('. ');
    say(r ? r.total : '', `${s.name}${ritual ? ' as a ritual' : lv && !slotless ? ` with a ${R.ORD[lv]}-level slot` : ''}`, extra);
    if ((!lv || l === 'r' || l === 'n') && !s.conc) return renderTray();
    commit(`cast ${s.name}`, c => { if (l === 'a') c.state.used['arcanum' + s.level] = 1; else if (lv && !slotless) R.spendSlot(c, lv); if (s.conc) { c.state.conc = s.name; c.state.concDC = 0; } });
  },

  rest: () => show('Rest', restView, { live: true }),
  hitDie: a => { const n = a === 'own' ? +$('#own').value : R.rollDie(R.hitDie(C)); if (!(n >= 1 && n <= R.hitDie(C))) return $('#own').focus(); let got; commit('hit die', c => { got = R.spendHitDie(c, n); say(got, 'Hit die', `d${R.hitDie(c)}: ${n} ${R.sign(R.abilityMod(c, 'con'))}`); }); },
  songDie: () => { const r = R.rollDice('1' + R.songDie(C.level)); say(r.total, 'Song of Rest', 'Once per short rest, for everyone who spent a hit die'); commit('Song of Rest', c => R.heal(c, r.total)); },
  shortRest: () => { close(); say('', 'Short rest finished'); commit('short rest', R.shortRest); },
  longRest: () => { close(); say('', 'Long rest finished', 'Everything is restored.'); commit('long rest', R.longRest); },
  conds: () => show('Conditions', condView, { live: true }),
  cond: a => commit(a, c => { const l = c.state.conditions; c.state.conditions = l.includes(a) ? l.filter(x => x !== a) : [...l, a]; if (c.state.conditions.includes(a) && ['Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious'].includes(a)) { c.state.conc = null; c.state.concDC = 0; } }),
  exhaust: a => commit('exhaustion', c => { c.state.exhaustion = Math.min(6, Math.max(0, c.state.exhaustion + +a)); }),

  qty: a => { const [i, d] = split(a); commit(C.items[i].name, c => { c.items[i].qty = Math.max(0, c.items[i].qty + +d); }); },
  drink: a => { const it = C.items[a], r = R.rollDice(it.heal); say(r.total, `${it.name}: you regain ${r.total}`, r.detail); commit(it.name, c => { c.items[a].qty--; R.heal(c, r.total); }); },
  coin: k => form('Money', [['n', `Amount in ${k}`, 'number']], { n: C.coins[k] }, v => { close(); commit('money', c => { c.coins[k] = Math.max(0, v.n); }); }),

  editWeapon: a => editIn('weapons', +a, 'attack', [['name', 'Name'], ['dice', 'Damage dice, such as 1d8'], ['ability', 'Uses', 'select', [['finesse', 'Better of Str and Dex'], ['str', 'Strength'], ['dex', 'Dexterity'], ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']]], ['bonus', 'Magic bonus', 'number'], ['range', 'Range'], ['type', 'Damage type'], ['proficient', 'Proficient', 'check']], { name: '', dice: '1d6', ability: 'finesse', bonus: 0, proficient: true }),
  editItem: a => editIn('items', +a, 'item', [['name', 'Name'], ['cat', 'Group'], ['qty', 'How many', 'number'], ['weight', 'Weight each, lb.', 'number'], ['heal', 'Heals, such as 2d4+2'], ['value', 'Value, gp', 'number'], ['notes', 'Notes', 'area']], { name: '', cat: C.items[0]?.cat || 'Equipment', qty: 1, weight: 0 }),
  editStory: a => editIn('story', +a, 'section', [['title', 'Title'], ['text', 'Text', 'area']], { title: '', text: '' }),
  editSpell: a => editIn('spells', +a, 'spell', spellFields(C.spells[a]), {}),
  dropSpell: a => { const n = C.spells[a].name; say('', `${n} removed`, 'Undo brings it back.'); commit(`remove ${n}`, c => c.spells.splice(a, 1)); },
  editFeature: a => {
    const i = C.features.findIndex(f => f.id === a), f = C.features[i] || {}, ABIL = Object.entries(R.ABILITIES).map(([k, n]) => [k, n + ' modifier']), limits = [['', 'No limit'], ['1', '1'], ['2', '2'], ['3', '3'], ...ABIL, ['prof', 'Proficiency bonus']], max = f.uses?.max ?? '', known = limits.some(([v]) => v === String(max));
    form(i < 0 ? 'Add feature' : 'Edit feature', [['name', 'Name'], ['kind', 'Group'], ['action', 'Takes', 'select', [['', 'No action'], ['action', 'Action'], ['bonus', 'Bonus action'], ['reaction', 'Reaction']]], ['source', 'Source'], ['max', 'Uses', 'select', known ? limits : [...limits, ['rule', 'As the class says']]], ['reset', 'Uses come back on a', 'select', [['long', 'Long rest'], ['short', 'Short rest']]], ['text', 'What it does', 'area']],
      { kind: 'Feat', ...f, max: known ? max : 'rule', reset: f.uses?.reset }, ({ max, reset, ...v }) => { close(); commit(v.name, c => { const n = { ...v, uses: max ? { max: max === 'rule' ? f.uses.max : max, reset } : undefined }; if (i < 0) c.features.push({ id: 'x' + Date.now(), ...n }); else Object.assign(c.features[i], n); }); },
      i < 0 ? null : () => { close(); commit(`delete ${f.name}`, c => c.features.splice(i, 1)); });
  },
  edit: first => {
    const K = R.classOf(C), abil = Object.entries(R.ABILITIES), skl = Object.entries(R.SKILLS);
    form(first === 'new' ? `New ${K.name.toLowerCase()}` : 'Edit character', [['name', 'Name'], ...(first === 'new' ? [] : [['subclass', K.sub.title], ['level', 'Level (use Level up to advance)', 'number']]), ['race', 'Species'], ['background', 'Background'], ['alignment', 'Alignment'],
      ...abil.map(([a, n]) => ['ab_' + a, n, 'number']), ['max', 'Hit point maximum', 'number'], ['speed', 'Speed without feats', 'number'], ['aname', 'Armor'], ['abase', 'Armor class before Dexterity', 'number'], ['abonus', 'Shield and other bonuses', 'number'], ['adex', 'Dexterity that counts for armor', 'select', [['', 'All of it'], ['2', 'At most 2, medium armor'], ['3', 'At most 3'], ['0', 'None, heavy armor']]], ['aadd', 'Armor class also adds', 'select', [['', 'Nothing else'], ['con', 'Constitution'], ['wis', 'Wisdom']]], ...(R.casting(C) ? [] : [['spellAbility', 'Spells from feats and items use', 'select', [['', 'The best of the three'], ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']]]]), ['hdLeft', 'Hit dice left', 'number'],
      ...abil.map(([a, n]) => ['sv_' + a, n + ' save proficiency', 'check']), ...skl.map(([s, [n]]) => ['sk_' + s, n, 'select', [[0, 'Not proficient'], [1, 'Proficient'], [2, 'Expert']]]),
      ['languages', 'Languages', 'area'], ['proficiencies', 'Other proficiencies', 'area'], ['about', 'Appearance', 'area']],
    { ...C, max: R.hpMax(C), aname: C.armor.name, abase: C.armor.base, abonus: C.armor.bonus, adex: C.armor.dexMax ?? '', aadd: C.armor.add || '', hdLeft: C.level - C.state.hdUsed, ...Object.fromEntries([...abil.map(([a]) => ['ab_' + a, C.abilities[a]]), ...abil.map(([a]) => ['sv_' + a, C.saves.includes(a)]), ...skl.map(([s]) => ['sk_' + s, C.skills[s] || 0])]) },
    v => { close(); commit('edit character', c => {
      const oldMax = R.hpMax(c);
      if (!('level' in v)) Object.assign(v, { subclass: c.subclass, level: c.level });
      for (const k of ['name', 'subclass', 'race', 'background', 'alignment', 'languages', 'proficiencies', 'about', 'speed']) c[k] = v[k];
      c.level = Math.min(20, Math.max(1, Math.floor(v.level))); c.armor = { ...c.armor, name: v.aname, base: v.abase, bonus: v.abonus, dexMax: v.adex === '' ? undefined : +v.adex, add: v.aadd || undefined }; if ('spellAbility' in v) c.spellAbility = v.spellAbility || undefined;
      abil.forEach(([a]) => { c.abilities[a] = Math.min(30, Math.max(1, v['ab_' + a])); }); c.saves = abil.map(([a]) => a).filter(a => v['sv_' + a]);
      skl.forEach(([s]) => { c.skills[s] = +v['sk_' + s]; });
      // Only a maximum you typed yourself overrides the calculated one.
      if (v.max !== oldMax) c.hpBonus = (c.hpBonus || 0) + v.max - R.hpMax(c);
      c.state.hdUsed = Math.min(c.level, Math.max(0, c.level - v.hdLeft)); c.state.hp = first === 'new' ? R.hpMax(c) : Math.min(c.state.hp, R.hpMax(c));
    }); if (first === 'new') { tab = 'features'; render(); } }, null, first !== 'new' ? '' : `<p>A ${K.name.toLowerCase()} is proficient in ${K.skills.n} skills${K.skills.from.length > 17 ? ' of your choice' : `: pick from ${K.skills.from.map(x => R.SKILLS[x][0]).join(', ')}`}. Your background and species add more.${K.expertise.includes(1) ? ' Make two of them expert.' : ''}</p><p class="soft intro">The scores are the usual ones for this class, before your species adds to them. The rest of your choices come after this.</p>`);
  },
  formDelete: () => formDelete?.(),

  addSpell: () => pickSpell({ title: 'Add a spell', taken: C.spells.map(s => s.name), done: s => { close(); const cast = R.casting(C); if (!cast && s.level >= 0) s.extra = true; else if (cast.prepares && !cast.book && R.counts(s) && R.prepared(C) < R.preparesMax(C)) s.prepared = true; commit(`add ${s.name}`, c => c.spells.push(s)); } }),
  prepare: () => { const book = R.casting(C).book, top = R.slotsMax(C).length, own = C.spells.filter(R.counts), have = new Set(C.spells.map(s => s.name)); PREP = { list: [...own, ...(book ? [] : SRD.filter(s => s.level > 0 && s.level <= top && R.onList(C, s) && !have.has(s.name)))].sort(byLevel), on: new Set(own.filter(s => s.prepared).map(s => s.name)) }; show('Prepare spells', prepareView); },
  // From a class list, only the prepared ones stay on the sheet; the list is always there to pick from. Spells you wrote or changed stay.
  prepareDo: () => { const book = R.casting(C).book, { on, list } = PREP; close(); commit('prepare spells', c => {
    c.spells = c.spells.filter(s => !R.counts(s) || book || on.has(s.name) || !SRD.some(x => x.name === s.name && x.text === s.text)); c.spells.forEach(s => { if (R.counts(s)) s.prepared = on.has(s.name); });
    list.filter(s => on.has(s.name) && !c.spells.some(x => x.name === s.name)).forEach(s => c.spells.push({ ...plain(s), prepared: true })); }); },
  prepOne: a => commit(C.spells[a].name, c => { c.spells[a].prepared = !c.spells[a].prepared; }),

  choose: a => { const [k, x] = split(a), top = R.slotsMax(C).length, add = { taken: C.spells.map(s => s.name), done: s => { close(); commit(`add ${s.name}`, c => c.spells.push(s)); } };
    if (k === 'subclass') ACT.subclass(); else if (k === 'option') ACT.option(x); else if (k === 'prepare') ACT.prepare();
    else pickSpell(k === 'cantrips' ? { ...add, title: 'Choose a cantrip', min: 0, max: 0 } : k === 'arcanum' ? { ...add, title: 'Choose an arcanum', min: +x, max: +x } : { ...add, title: 'Choose a spell', min: 1, max: top }); },
  option: a => show(esc(feature(a).name), () => optionView(a), { live: true }),
  optionDo: a => { const [id, n] = split(a); commit(n, c => { const f = c.features.find(f => f.id === id), list = f.picks || [], name = p => p.name || p; f.picks = list.some(p => name(p) === n) ? list.filter(p => name(p) !== n) : [...list, n]; R.syncGranted(c, SRD); }); },
  optionOwn: a => form('Write your own', [['name', 'Name'], ['text', 'What it does', 'area']], {}, v => { if (!v.name) return; close(); commit(v.name, c => { const f = c.features.find(f => f.id === a); f.picks = [...(f.picks || []), v]; }); ACT.option(a); }),
  picked: a => P.done(plain(SRD.find(s => s.name === a))),
  ownSpell: () => { const done = P.done; form('Write a spell', spellFields({}), { level: Math.max(P.min, Math.min(P.max, 1)), time: '1 action', dur: 'Instantaneous' }, v => { if (!v.name) return; done({ ...v, level: +v.level }); }); },

  browse: () => { B.lists = browseLists(); show('Browse', browseView); },
  browseKind: a => { B.kind = a; drawBrowse(); $('#dlg').scrollTop = 0; $(`[data-act=browseKind][data-arg=${a}]`).focus({ preventScroll: true }); },

  menu: () => show(esc(C.name), menuView),
  level: () => { L = { hp: 'avg', roll: '', asi: '', a: '', b: '', feat: '', featPick: '', featInfo: null, featText: '', featAb: '', picks: [], cantrips: [], arcana: [], expertise: [], swapOut: '', swapIn: null, subPick: '', subclass: null }; openLevel(); },
  hpRoll: () => { L.roll = R.rollDie(R.hitDie(C)); drawDialog(); },
  lpick: k => {
    const n = C.level + 1, can = k === 'cantrips', arc = k === 'arcana' && R.ARCANUM[n], top = R.slotsMax(C, n).length;
    pickSpell({ title: can ? 'Choose a cantrip' : 'Choose a spell', min: can ? 0 : arc || 1, max: can ? 0 : arc || top, all: k === 'picks' && !!R.casting(C, n)?.anyClass?.includes(n), taken: [...C.spells, ...L.picks, ...L.cantrips, ...L.arcana, L.swapIn].filter(Boolean).map(s => s.name), done: s => { if (k === 'swapIn') L.swapIn = s; else L[k].push(s); openLevel(); } });
  },
  unpick: a => { const [k, i] = split(a); if (k === 'swapIn') L.swapIn = null; else L[k].splice(i, 1); drawDialog(); },
  levelDo: () => {
    if (L.hp === 'roll' && !(+L.roll >= 1 && +L.roll <= R.hitDie(C))) return $('[data-l=roll]').focus();
    if (L.asi === 'split' && L.a === L.b) L.b = '';
    if ((L.asi === 'two' && !L.a) || (L.asi === 'split' && (!L.a || !L.b))) { drawDialog(); return $('[data-l=b], [data-l=a]').focus(); }
    const n = C.level + 1; close(); L.picks = [...L.picks, ...L.arcana]; say(n, `${C.name} is now level ${n}`, 'Undo takes it back.'); commit(`level ${n}`, c => { R.levelUp(c, L); R.syncGranted(c, SRD); }); if (R.stillToChoose(C).length) { tab = 'features'; render(); scrollTo(0, 0); }
  },

  subclass: () => show(subTitle(), subView),
  subclassDo: a => { const s = subs()[a]; close(); tab = 'features'; say('', s.name, s.note || 'Its features are on your sheet.'); commit(s.name, c => { R.setSubclass(c, s); R.syncGranted(c, SRD); }); scrollTo(0, 0); },

  blank: () => show('New character', () => `<p class="soft">${C ? `This replaces ${esc(C.name)} here. ` : ''}Choose a class.</p><div class="browse">${Object.entries(R.CLASSES).map(([k, c]) => `<details class="item"><summary class="open">${esc(c.name)}<small>d${c.die}, ${c.cast ? `casts with ${R.ABILITIES[c.cast.ability]}` : 'no spells of its own'}</small></summary><div class="body"><div class="row">${btn('blankDo', k, `Start a ${c.name.toLowerCase()}`, 'btn main')}</div>${classBody(k)}</div></details>`).join('')}</div>`),
  blankDo: k => { close(); open = new Set(); filter = 'all'; say('', `A new ${R.CLASSES[k].name.toLowerCase()}`, C ? `Undo brings ${C.name} back.` : ''); commit('new character', () => { C = R.newCharacter(k); }); ACT.edit('new'); },
  import: () => { const f = Object.assign(document.createElement('input'), { type: 'file' }); f.onchange = async () => {
    try { const text = await f.files[0].text(), book = R.readBook(text);
      if (book) { localStorage.setItem('rulebook', JSON.stringify(book)); useBook(book); say('', 'Your rulebook is ready', `${bookCounts()}, saved on this device.`); if (C && R.fillSubclass(structuredClone(C), SUBS)) commit('subclass texts', c => R.fillSubclass(c, SUBS)); else render(); grantLate(); if (view) drawDialog(); navigator.storage?.persist?.(); return; }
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
  const k = e.target.dataset?.prepBody; if (k !== undefined && e.target.open) { const b = e.target.lastElementChild; if (!b.innerHTML) b.innerHTML = spellBody(PREP.list[k]); }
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
  else if (d.prep) { const n = PREP.list[d.prep].name, max = R.preparesMax(C); t.checked ? PREP.on.add(n) : PREP.on.delete(n); $('#pcount').textContent = `${PREP.on.size} of ${max}`; document.querySelectorAll('[data-prep]').forEach(x => { x.disabled = !x.checked && PREP.on.size >= max; }); }
  else if (d.expert) { L.expertise = t.checked ? [...L.expertise, d.expert] : L.expertise.filter(x => x !== d.expert); drawDialog(); }
  else if (d.l === 'featPick') { const f = FEATS.find(x => x.name === t.value) || null; Object.assign(L, { featInfo: f, feat: f?.name || '', featText: f?.text || '', featAb: f?.raises?.length === 1 ? f.raises[0] : '' }); drawDialog(); }
  else if (d.l === 'subPick') { L.subclass = subs().find(s => s.name === t.value) || null; drawDialog(); }
  else if (['hp', 'asi', 'swapOut'].includes(d.l)) drawDialog();
});
// The event arrives late: by then the next dialog may already be open.
$('#dlg').addEventListener('close', () => { if (!$('#dlg').open) view = null; });

render();
let META = [], SUBMETA = [];
function useBook(book) {
  BOOK = book; SRD = onLists(book.spells); SUBS = R.joinSubclasses(SUBMETA, book.subclasses);
  FEATS = book.feats.map(f => ({ ...f, ...META.find(m => m.name === f.name), text: f.text, source: f.source })).sort((a, b) => a.name.localeCompare(b.name));
}
// Which classes can learn a spell, where the open rules and the scans don't say.
let LISTS = new Map();
const onLists = all => { all.forEach(s => { s.classes = [...new Set([...(s.classes || []), ...(LISTS.get(R.spellKey(s.name)) || [])])]; }); return all; };
// Spells of your subclass that only the rulebook has go on the sheet once it is there.
const grantLate = () => { if (C && R.syncGranted(structuredClone(C), SRD)) commit('spells of your subclass', c => R.syncGranted(c, SRD)); };
Promise.all(['spells.json', 'more.json'].map(f => fetch(f).then(r => r.json()))).then(([srd, more]) => {
  LISTS = new Map(Object.entries(more.spellClasses).map(([n, c]) => [R.spellKey(n), c]));
  SRD = onLists(srd); META = FEATS = more.feats; CONDITIONS = more.conditions; SUBS = SUBMETA = more.subclasses;
  const book = store.get('rulebook'); if (book) useBook(R.readBook(book));
  grantLate();
}).catch(() => { say('!', 'The spell list could not be loaded', 'Open the app once with internet.'); renderTray(); });
fetch('browse.json').then(r => r.json()).then(d => { BROWSE = d; }).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
