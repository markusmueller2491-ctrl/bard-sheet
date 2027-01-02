// D&D 5e (2014) rules. Pure functions: no DOM, so test.mjs can run them in Node.
// The classes themselves are data, in classes.js. shortcut: one class per character, no multiclassing.
import { CLASSES, OPTIONS } from './classes.js';
export { CLASSES, OPTIONS };

export const ABILITIES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
export const SKILLS = {
  acrobatics: ['Acrobatics', 'dex'], animal: ['Animal Handling', 'wis'], arcana: ['Arcana', 'int'], athletics: ['Athletics', 'str'],
  deception: ['Deception', 'cha'], history: ['History', 'int'], insight: ['Insight', 'wis'], intimidation: ['Intimidation', 'cha'],
  investigation: ['Investigation', 'int'], medicine: ['Medicine', 'wis'], nature: ['Nature', 'int'], perception: ['Perception', 'wis'],
  performance: ['Performance', 'cha'], persuasion: ['Persuasion', 'cha'], religion: ['Religion', 'int'], sleight: ['Sleight of Hand', 'dex'],
  stealth: ['Stealth', 'dex'], survival: ['Survival', 'wis'],
};
export const ORD = ['Cantrip', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

const SLOTS = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];

export const classOf = C => CLASSES[C.class] || CLASSES.bard;
// A value that changes with level: { 1: 'a', 5: 'b' } holds 'a' up to level 4 and 'b' from 5 on. Anything else is the same at every level.
export const at = (v, level) => v && typeof v === 'object' ? v[Object.keys(v).map(Number).filter(l => l <= level).sort((a, b) => b - a)[0]] : v;
// How this character casts spells: from the class, or from a subclass such as Eldritch Knight. Null for those who don't (yet).
export function casting(C, level = C.level) {
  const c = classOf(C).cast || C.sub?.cast; if (!c) return null;
  return level >= ({ half: 2, third: 3 }[c.type] || 1) ? c : null;
}
// Slots per spell level. Pact magic has all its slots at one level: [0, 0, 2].
export function slotsMax(C, level = C.level) {
  const c = casting(C, level); if (!c) return [];
  if (c.type === 'pact') return [...Array(Math.min(5, Math.ceil(level / 2)) - 1).fill(0), level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1];
  return SLOTS[Math.ceil(level / ({ half: 2, third: 3 }[c.type] || 1))] || [];
}
export const spellsKnownMax = (C, level = C.level) => { const c = casting(C, level); return !c ? 0 : c.book ? 4 + 2 * level : c.known?.[level - 1] || 0; };
export const cantripsMax = (C, level = C.level) => casting(C, level)?.cantrips?.[level - 1] || 0;
// Classes that prepare spells: how many at a time.
export const preparesMax = C => { const c = casting(C); return c?.prepares ? Math.max(1, abilityMod(C, c.ability) + Math.floor(C.level * c.prepares)) : 0; };
export const counts = s => s.level > 0 && !s.extra && !s.granted;
export const prepared = C => C.spells.filter(s => counts(s) && s.prepared).length;
export const ready = (C, s) => !counts(s) || !casting(C)?.prepares || !!s.prepared;
export const canRitual = (C, s) => !!s.ritual && (!!casting(C)?.ritual && (ready(C, s) || !!casting(C).book) || !!s.extra);
// Whose spells this character can choose from.
export const onList = (C, s) => { const own = casting(C)?.list || C.class; return [own, ...(C.sub?.lists || [])].some(c => s.classes?.includes(c)) || !!C.sub?.expands?.some(n => spellKey(n) === spellKey(s.name)); };
// The open rules leave out the wizards' names: Bigby's Hand is Arcane Hand there.
export const spellKey = n => String(n).toLowerCase().replace(/’/g, "'").replace(/^(melf|bigby|mordenkainen|nystul|evard|tenser|otiluke|tasha|drawmij|otto|leomund|rary)'s /, '').replace(/^arcane (?=(hand|sword)$)|^arcanist's /, '').replace(/[^a-z]/g, '');
// Mystic Arcanum: one spell of each level from 6 up, once per long rest and without a slot.
export const ARCANUM = { 11: 6, 13: 7, 15: 8, 17: 9 };
export const arcanum = (C, s) => casting(C)?.type === 'pact' && s.level > 5 && !s.extra;
export const arcanumUsed = (C, s) => !!C.state.used['arcanum' + s.level];

export const prof = level => 2 + Math.floor((level - 1) / 4);
export const mod = score => Math.floor((score - 10) / 2);
export const sign = n => (n < 0 ? '−' : '+') + Math.abs(n);
export const inspirationDie = level => 'd' + (level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6);
export const songDie = level => 'd' + (level >= 17 ? 12 : level >= 13 ? 10 : level >= 9 ? 8 : 6);

export const martialDie = level => 'd' + (level >= 17 ? 10 : level >= 11 ? 8 : level >= 5 ? 6 : 4);

export const abilityMod = (C, a) => mod(C.abilities[a]);
// Small sums in the class data, worked out from left to right and rounded down: 'level*5', 'cha+1', 'level+1/2'.
export function calc(C, expr) {
  const val = t => /^\d/.test(t) ? +t : t === 'level' ? C.level : t === 'prof' ? prof(C.level) : t in C.abilities ? abilityMod(C, t) : 0;
  const [first, ...rest] = String(expr).match(/[a-z]+|\d+|[-+*/]/g) || ['0']; let n = val(first);
  for (let i = 0; i < rest.length; i += 2) { const v = val(rest[i + 1] || '0'); n = { '+': n + v, '-': n - v, '*': n * v, '/': Math.floor(n / v) }[rest[i]]; }
  return n;
}
// The options chosen in a feature, such as a fighting style: names from the list, or { name, text } for one you wrote.
export const picked = f => (f.picks || []).map(p => typeof p === 'object' ? p : (OPTIONS[f.choose?.from] || []).find(o => o.name === p) || { name: p });
// Half the proficiency bonus on checks without it: Jack of All Trades, or Remarkable Athlete for some abilities.
export const jack = (C, a) => C.class === 'bard' && C.level >= 2 ? Math.floor(prof(C.level) / 2) : C.features.some(f => f.half?.includes(a)) ? Math.ceil(prof(C.level) / 2) : 0;
// Feats and features can carry fixed bonuses: { fx: { init: 5 } }. Deleting the feat takes the bonus with it.
export const fx = (C, k) => C.features.flatMap(f => [f, ...picked(f)]).reduce((n, f) => n + (f.fx?.[k] === undefined ? 0 : calc(C, at(f.fx[k], C.level) ?? 0)), 0);
const aura = C => C.features.reduce((n, f) => f.fx?.save ? Math.max(n, 1, calc(C, f.fx.save)) : n, 0);
export const save = (C, a) => abilityMod(C, a) + (C.saves.includes(a) ? prof(C.level) : 0) + aura(C);
export const skill = (C, s) => abilityMod(C, SKILLS[s][1]) + (C.skills[s] ? C.skills[s] * prof(C.level) : jack(C, SKILLS[s][1]));
export const passive = (C, s) => 10 + skill(C, s) + (s === 'insight' ? 0 : fx(C, 'passive'));
export const initiative = C => abilityMod(C, 'dex') + jack(C, 'dex') + fx(C, 'init');
export const speed = C => C.speed + fx(C, 'speed');
export const hpMax = C => Math.max(1, C.hpRolls + abilityMod(C, 'con') * C.level + (C.hpBonus || 0) + fx(C, 'hp') * C.level);
export const ac = C => C.armor.base + Math.min(abilityMod(C, 'dex'), C.armor.dexMax ?? 99) + (C.armor.add ? abilityMod(C, C.armor.add) : 0) + (C.armor.bonus || 0) + (C.armor.base > 10 ? fx(C, 'ac') : 0);
// Without a spellcasting class: the one set under Edit character, the one the class uses for its saves (ki), or the best of the three.
export const spellAbility = C => casting(C)?.ability || C.spellAbility || classOf(C).dc || ['cha', 'wis', 'int'].reduce((a, b) => C.abilities[b] > C.abilities[a] ? b : a);
export const hitDie = C => classOf(C).die;
export const critOn = C => Math.min(20, ...C.features.map(f => f.critOn || 20));
export const spellAttack = C => prof(C.level) + abilityMod(C, spellAbility(C));
export const spellDC = C => 8 + spellAttack(C);

export function attack(C, w) {
  const a = w.ability === 'finesse' ? (abilityMod(C, 'dex') > abilityMod(C, 'str') ? 'dex' : 'str') : w.ability;
  const m = abilityMod(C, a) + (w.bonus || 0), dice = fill(C, w.dice);
  const damage = /d/.test(dice) ? dice + (m ? (m < 0 ? m : '+' + m) : '') : String(Math.max(0, +dice + m || 0));
  // Only a ranged weapon always uses Dexterity, so that is how one is recognised.
  return { hit: m + (w.ability === 'dex' ? fx(C, 'ranged') : 0) + (w.proficient ? prof(C.level) : 0), damage };
}

export const NO_LIMIT = 99;
export function usesMax(C, f) {
  const m = at(f.uses?.max, C.level); if (m === undefined || m === '') return 0;
  return Math.max(m in ABILITIES ? 1 : 0, calc(C, m));
}

// Feature texts keep live numbers as {tokens}, so they never go stale after a level.
const TOKENS = {
  bi: C => inspirationDie(C.level), song: C => songDie(C.level), dc: spellDC, atk: C => sign(spellAttack(C)), jack: C => sign(jack(C)), cha: C => Math.max(1, abilityMod(C, 'cha')),
  blades: C => (C.level >= 15 ? 8 : C.level >= 10 ? 5 : C.level >= 5 ? 3 : 2) + 'd6', martial: C => martialDie(C.level), mdc: C => 8 + prof(C.level) + Math.max(abilityMod(C, 'str'), abilityMod(C, 'dex')),
};
export const fill = (C, text) => String(text ?? '').replace(/\{(\w+)\}|\{((?:level|prof|str|dex|con|int|wis|cha)(?:[-+*/]\w+)+)\}/g, (all, t, sum) => sum ? calc(C, sum) : Object.hasOwn(TOKENS, t) ? TOKENS[t](C) : /^(level|prof|str|dex|con|int|wis)$/.test(t) ? calc(C, t) : all);
// What a feature comes to at a level, such as the dice of Sneak Attack.
export const nowOf = (C, f, level = C.level) => { const t = at(f.now, level); return t ? fill({ ...C, level }, t) : ''; };
export const rollOf = (C, f) => { const t = at(f.roll, C.level); return t ? fill(C, t) : ''; };

export const rollDie = sides => 1 + Math.floor(Math.random() * sides);

export function rollDice(expr, { crit = false, die = rollDie } = {}) {
  let total = 0; const parts = [];
  for (const [, s, n, d] of String(expr).replace(/−/g, '-').replace(/\s/g, '').matchAll(/([+-]?)(\d+)(?:d(\d+))?/g)) {
    const k = s === '-' ? -1 : 1;
    if (!d) { total += k * n; parts.push((s || '') + n); continue; }
    const rolls = Array.from({ length: Math.min(100, n * (crit ? 2 : 1)) }, () => die(+d));
    total += k * rolls.reduce((a, b) => a + b, 0);
    parts.push((s || '') + '[' + rolls.join(' ') + ']');
  }
  return { total: Math.max(0, total), detail: parts.join(' ') };
}

export function rollD20(bonus, { mode = 0, min = 0, die = rollDie } = {}) {
  const dice = mode ? [die(20), die(20)] : [die(20)];
  const natural = mode < 0 ? Math.min(...dice) : Math.max(...dice);
  const used = Math.max(natural, min);
  return { natural, used, dice, total: used + bonus };
}

// Reads the dice out of the spell's own text.
// shortcut: takes the first dice mentioned, set `roll: false` (or a dice string) on a spell where that misleads.
export function spellDice(C, s, slot = s.level) {
  if (s.roll === false) return null;
  const text = s.text || '';
  const m = String(s.roll || text).match(/(\d+)d(\d+)/);
  if (!m) return null;
  let n = +m[1];
  if (s.level === 0) { if (/5th level/.test(text)) n *= C.level >= 17 ? 4 : C.level >= 11 ? 3 : C.level >= 5 ? 2 : 1; }
  else {
    const up = text.match(/(?:increases by|additional) (\d+)d(\d+) for each (?:spell )?slot level above/i);
    if (up && up[2] === m[2]) n += up[1] * (slot - s.level);
  }
  const plus = /(?:\+|plus) your spellcasting ability modifier/i.test(text) ? abilityMod(C, spellAbility(C)) : 0;
  const type = text.match(/\d+d\d+ (\w+) damage/i);
  const kind = type ? type[1].toLowerCase() + ' damage' : /regains?[^.]*hit points/i.test(text) ? 'healing' : '';
  return { dice: `${n}d${m[2]}${plus ? (plus < 0 ? plus : '+' + plus) : ''}`, kind };
}
export function spellSave(s) {
  const m = (s.text || '').match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i);
  return m ? m[1].slice(0, 3).toUpperCase() : null;
}
export const spellHasAttack = s => /spell attack/i.test(s.text || '');
export const known = C => C.spells.filter(s => counts(s) && !arcanum(C, s)).length;
export const cantrips = C => C.spells.filter(s => s.level === 0 && !s.extra && !s.granted).length;

export function damage(C, n) {
  const S = C.state, wasDown = S.hp === 0;
  const absorbed = Math.min(S.temp, n);
  S.temp -= absorbed;
  const max = hpMax(C), left = n - absorbed;
  if (wasDown && left > 0) S.death.f = left >= max ? 3 : Math.min(3, S.death.f + 1);
  // Massive damage: what is left over after reaching 0 equals your maximum.
  if (!wasDown && left - S.hp >= max) S.death.f = 3;
  S.hp = Math.max(0, S.hp - left);
  if (S.hp === 0) { S.conc = null; S.concDC = 0; }
  else if (S.conc && n > 0) S.concDC = Math.max(10, Math.floor(n / 2));
}
export function heal(C, n) {
  const S = C.state;
  if (n <= 0) return;
  S.hp = Math.min(hpMax(C), S.hp + n);
  S.death = { s: 0, f: 0 };
}
export function deathSave(C, natural) {
  const D = C.state.death;
  if (natural === 20) return heal(C, 1);
  if (natural === 1) D.f = Math.min(3, D.f + 2);
  else if (natural >= 10) D.s = Math.min(3, D.s + 1);
  else D.f = Math.min(3, D.f + 1);
}

const resetUses = (C, kinds) => C.features.forEach(f => { if (f.uses && kinds.includes(f.uses.reset)) delete C.state.used[f.id]; });
export const shortRest = C => { resetUses(C, ['short']); if (casting(C)?.type === 'pact') C.state.slotsUsed = []; };
export function longRest(C) {
  const S = C.state;
  resetUses(C, ['short', 'long']); Object.values(ARCANUM).forEach(l => { delete S.used['arcanum' + l]; });
  Object.assign(S, { hp: hpMax(C), temp: 0, slotsUsed: [], hdUsed: Math.max(0, S.hdUsed - Math.max(1, Math.floor(C.level / 2))), death: { s: 0, f: 0 }, conc: null, concDC: 0, exhaustion: Math.max(0, S.exhaustion - 1) });
}
export function spendHitDie(C, roll) {
  if (C.state.hdUsed >= C.level) return 0;
  C.state.hdUsed++;
  const n = Math.max(0, roll + abilityMod(C, 'con'));
  heal(C, n);
  return n;
}
export const slotsLeft = (C, lv) => (slotsMax(C)[lv - 1] || 0) - (C.state.slotsUsed[lv - 1] || 0);
export function spendSlot(C, lv, n = 1) {
  const max = slotsMax(C)[lv - 1] || 0;
  for (let i = 0; i < 9; i++) C.state.slotsUsed[i] ??= 0;
  C.state.slotsUsed[lv - 1] = Math.min(max, Math.max(0, C.state.slotsUsed[lv - 1] + n));
}

// The level a spell is cast at when you just tap Cast: its own, or that of the pact slots.
export const castLevel = (C, s) => s.level && casting(C)?.type === 'pact' ? Math.max(s.level, slotsMax(C).length) : s.level;

// What a level brings, in words.
export function gains(C, level) {
  const has = C.features.filter(f => f.level === undefined || f.level < level), out = comingAt(C, level).map(f => f.name), was = { ...C, level: level - 1 }, is = { ...C, level };
  for (const f of has) {
    const now = nowOf(C, f, level), n = usesMax(is, f);
    if (now && now !== nowOf(C, f, level - 1)) out.push(`${f.name}: ${now}`);
    if (n !== usesMax(was, f)) out.push(`${f.name}: ${n >= NO_LIMIT ? 'no limit' : f.pool && n > 6 || f.amount ? n : `${n} ${n === 1 ? 'use' : 'uses'}`}`);
  }
  if (prof(level) !== prof(level - 1)) out.push(`Proficiency bonus rises to ${sign(prof(level))}`);
  const now = slotsMax(C, level), before = slotsMax(C, level - 1);
  if (casting(C, level)?.type === 'pact') { if (now.join() !== before.join()) out.push(`Pact slots: ${now.at(-1)} of ${ORD[now.length]} level`); }
  else now.forEach((n, i) => { const more = n - (before[i] || 0); if (more > 0) out.push(`${more} more ${ORD[i + 1]}-level spell slot${more > 1 ? 's' : ''}`); });
  return out;
}
const comingAt = (C, level) => classOf(C).features.concat(C.future || []).filter(f => f.level === level && !C.features.some(x => x.id === f.id));
// Some features change the sheet itself: saving throws and ability scores.
function give(C, f) {
  for (const a of f.gives?.saves || []) if (!C.saves.includes(a)) C.saves.push(a);
  for (const [a, n] of Object.entries(f.gives?.abilities || {})) C.abilities[a] = Math.max(C.abilities[a], Math.min(24, C.abilities[a] + n));
}
export function addFeatures(C, level) {
  const add = comingAt(C, level);
  C.features.push(...structuredClone(add).map(f => ({ kind: 'Class', ...f }))); add.forEach(f => give(C, f));
  C.future = (C.future || []).filter(f => f.level !== level);
  if (level >= 5) { const b = C.features.find(f => f.id === 'bardic'); if (b?.uses) b.uses.reset = 'short'; }
}

// Subclasses. Each names its class.
export const subclassLevel = C => classOf(C).sub.level;
const slug = t => t.toLowerCase().replace(/[^a-z]+/g, '-');
const inSubclass = f => String(f.id).startsWith('sub-');
export const subclassFeatures = sub => sub.features.map(f => ({ ...structuredClone(f), id: `sub-${slug(sub.name)}-${slug(f.name)}`, kind: 'Subclass', source: sub.source, text: f.text || '' }));
export const currentSubclass = (C, subs) => subs.find(s => s.name.toLowerCase() === String(C.subclass).trim().toLowerCase()) || null;
// Sets or changes the subclass: features up to your level now, the rest as you reach them. Features you wrote yourself stay, and count as the ones you have.
export function setSubclass(C, sub) {
  const ours = classOf(C).features.map(f => f.id), mine = [...C.features, ...C.future].filter(f => !inSubclass(f) && !ours.includes(f.id)).map(f => slug(f.name)), old = C.features.filter(inSubclass);
  const add = subclassFeatures(sub).filter(f => !mine.includes(slug(f.name)));
  add.forEach(f => { const o = old.find(x => x.id === f.id); if (o?.picks) f.picks = o.picks; });
  C.features = [...C.features.filter(f => !inSubclass(f)), ...add.filter(f => f.level <= C.level)];
  add.filter(f => f.level <= C.level && !old.some(o => o.id === f.id)).forEach(f => give(C, f));
  C.future = [...C.future.filter(f => !inSubclass(f)), ...add.filter(f => f.level > C.level)];
  old.forEach(f => { if (!C.features.some(x => x.id === f.id)) delete C.state.used[f.id]; });
  C.subclass = sub.name;
  const keep = Object.fromEntries(['cast', 'spells', 'expands', 'lists'].filter(k => sub[k]).map(k => [k, structuredClone(sub[k])]));
  if (Object.keys(keep).length) C.sub = keep; else delete C.sub;
  if (sub.armor && C.armor.base <= 10 && !C.armor.add) C.armor = { ...sub.armor, bonus: C.armor.bonus || 0 };
  for (const p of (sub.proficiencies || '').split(', ')) if (p && !C.proficiencies.toLowerCase().includes(p)) C.proficiencies += (C.proficiencies ? ', ' : '') + p;
}
// A rulebook opened later fills in the texts that were missing. Returns how many.
export function fillSubclass(C, subs) {
  const texts = new Map(subs.flatMap(subclassFeatures).map(f => [f.id, f]));
  return [...C.features, ...C.future].filter(f => inSubclass(f) && !f.text && texts.get(f.id)?.text).map(f => { const t = texts.get(f.id); f.text = t.text; if (t.check) f.check = true; }).length;
}
// The numbers come with the app, the texts from the rulebook file; the open rules' own text wins.
export const joinSubclasses = (known, read = []) => known.map(s => { const r = read.find(x => slug(x.name) === slug(s.name)); return { ...s, features: s.features.map(f => { const t = r?.features.find(x => slug(x.name) === slug(f.name)); return f.text || !t ? f : { ...f, text: t.text, ...(t.check ? { check: true } : {}) }; }) }; });

// Spells that come with the subclass: always there, and not counted. Returns the names for this level.
export const grantedSpells = C => [C.sub?.spells, ...C.features.flatMap(picked).map(o => o.spells)].flatMap(t => Object.entries(t || {}).filter(([l]) => +l <= C.level).flatMap(([, n]) => n));
// Puts them on the sheet, and takes away those of a subclass you left. `all` is the spell list. Returns true when something changed.
export function syncGranted(C, all) {
  const want = new Map(grantedSpells(C).map(n => [spellKey(n), n])), before = C.spells.length; let changed = false;
  C.spells = C.spells.filter(s => !s.granted || want.has(spellKey(s.name))); changed = C.spells.length !== before;
  for (const [k] of want) {
    const have = C.spells.find(s => spellKey(s.name) === k); if (have) { if (!have.granted) { have.granted = true; changed = true; } continue; }
    const s = all.find(s => spellKey(s.name) === k); if (s) { const { classes, ...x } = structuredClone(s); C.spells.push({ ...x, granted: true }); changed = true; }
  }
  return changed;
}
// What this character can still choose, in the order of the rules.
export function stillToChoose(C) {
  const out = [], c = classOf(C), cast = casting(C);
  if (C.level >= c.sub.level && !C.subclass) out.push({ kind: 'subclass', name: c.sub.title });
  for (const f of C.features) { const n = f.choose ? at(f.choose.n, C.level) - (f.picks || []).length : 0; if (n > 0) out.push({ kind: 'option', id: f.id, name: f.name, n }); }
  if (cast) {
    const can = cantripsMax(C) - cantrips(C), sp = spellsKnownMax(C) - known(C); if (can > 0) out.push({ kind: 'cantrips', name: can > 1 ? 'cantrips' : 'cantrip', n: can });
    if (sp > 0) out.push({ kind: 'spells', name: sp > 1 ? 'spells' : 'spell', n: sp });
    if (cast.type === 'pact') for (const [l, lv] of Object.entries(ARCANUM)) if (C.level >= l && !C.spells.some(s => s.level === lv && !s.extra)) out.push({ kind: 'arcanum', name: `${ORD[lv]}-level arcanum`, level: lv });
    if (cast.prepares && !prepared(C)) out.push({ kind: 'prepare', name: 'prepared spells' });
  }
  return out;
}

export function levelUp(C, L) {
  const before = hpMax(C), level = C.level + 1;
  const raise = (a, n) => { if (a) C.abilities[a] = Math.max(C.abilities[a], Math.min(20, C.abilities[a] + n)); };
  C.level = level;
  const die = hitDie(C), avg = die / 2 + 1; C.hpRolls += L.hp === 'roll' ? Math.min(die, Math.max(1, +L.roll || avg)) : avg;
  addFeatures(C, level);
  if (classOf(C).asi.includes(level)) {
    const note = { id: 'asi' + level, kind: 'Feat', level };
    if (L.asi === 'two') { raise(L.a, 2); C.features.push({ ...note, name: 'Ability Score Improvement', text: `Level ${level}: ${ABILITIES[L.a]} +2` }); }
    else if (L.asi === 'split') { raise(L.a, 1); raise(L.b, 1); C.features.push({ ...note, name: 'Ability Score Improvement', text: `Level ${level}: ${ABILITIES[L.a]} +1, ${ABILITIES[L.b]} +1` }); }
    else if (L.asi === 'feat') {
      raise(L.featAb, 1);
      const { raises, needs, save: saves, ...known } = L.featInfo || {};
      if (saves && L.featAb && !C.saves.includes(L.featAb)) C.saves.push(L.featAb);
      C.features.push({ ...structuredClone(known), ...note, name: L.feat || 'Unnamed feat', text: L.featText || '' });
    }
    else C.features.push({ ...note, name: `Level ${level} improvement: still to choose`, text: 'Raise your scores under Edit character, or rename this to the feat you take.' });
  }
  (L.expertise || []).forEach(s => { C.skills[s] = 2; });
  if (L.subclass) setSubclass(C, L.subclass);
  if (L.swapOut && L.swapIn) C.spells = C.spells.filter(s => s.name !== L.swapOut).concat(L.swapIn);
  C.spells.push(...(L.cantrips || []), ...(L.picks || []));
  C.state.hp += hpMax(C) - before;
}

export const meets = (C, needs) => !needs || needs.any.some(a => C.abilities[a] >= needs.min);

export const freshState = () => ({ hp: 0, temp: 0, hdUsed: 0, slotsUsed: [], used: {}, inspiration: 0, death: { s: 0, f: 0 }, conditions: [], exhaustion: 0, conc: null, concDC: 0 });

export function newCharacter(id = 'bard') {
  const K = CLASSES[id] || CLASSES.bard, start = structuredClone(K.start);
  const C = {
    format: 'bard-sheet', class: K === CLASSES[id] ? id : 'bard', name: `New ${K.name.toLowerCase()}`, subclass: '', level: 1, race: '', background: '', alignment: '', about: '', languages: 'Common', proficiencies: K.proficiencies,
    abilities: start.abilities, saves: [...K.saves], skills: {}, hpRolls: K.die, hpBonus: 0, speed: 30,
    armor: start.armor, weapons: start.weapons,
    features: [], future: [], spells: [], items: [], coins: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, story: [], notes: '', state: freshState(),
  };
  addFeatures(C, 1);
  C.state.hp = hpMax(C);
  return C;
}

// A file from outside: reject what is not a sheet, fill what is missing, force the numbers to be numbers.
// Challenge ratings are written as 1/8, 1/4, 1/2 or a whole number.
export const crValue = cr => { const [a, b = 1] = String(cr).split('/').map(Number); return a / b; };
// The highest rating a form may have: the target's level for Polymorph, half of it for Mass Polymorph.
export const formLimit = (name, level, subclass) => name === 'Polymorph' ? level : name === 'Mass Polymorph' ? level / 2 : name !== 'Wild Shape' ? null : subclass === 'Circle of the Moon' ? Math.max(1, Math.floor(level / 3)) : level >= 8 ? 1 : level >= 4 ? .5 : .25;
export const formsUpTo = (beasts, max) => beasts.filter(b => crValue(b.cr) <= max).sort((a, b) => crValue(b.cr) - crValue(a.cr) || b.hp - a.hp || a.name.localeCompare(b.name));

// The light markup in browse.json as HTML: headings, lists, tables, bold and italic.
export function markup(text) {
  const inline = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`).replace(/\*{2,3}(.+?)\*{2,3}/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/(^|[\s(])_([^_]+)_(?=$|[\s.,;:)])/g, '$1<em>$2</em>');
  const kind = l => /^\|/.test(l) ? 'table' : /^[-*] /.test(l) ? 'ul' : /^\d+\. /.test(l) ? 'ol' : /^#/.test(l) ? 'h4' : 'p';
  const groups = [];
  for (const l of String(text || '').split('\n').map(l => l.trim()).filter(Boolean)) { const k = kind(l); if (groups.at(-1)?.[0] === k && !/^(p|h4)$/.test(k)) groups.at(-1)[1].push(l); else groups.push([k, [l]]); }
  const cells = l => l.replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
  return groups.map(([k, ls]) => k === 'table' ? `<div class="wide"><table>${ls.filter(l => !/^[|\s:-]+$/.test(l)).map((l, i) => `<tr>${cells(l).map(c => i ? `<td>${c}</td>` : `<th>${c}</th>`).join('')}</tr>`).join('')}</table></div>`
    : k === 'p' || k === 'h4' ? `<${k}>${inline(ls[0].replace(/^#+ */, ''))}</${k}>` : `<${k}>${ls.map(l => `<li>${inline(l.replace(/^([-*]|\d+\.) +/, ''))}</li>`).join('')}</${k}>`).join('');
}
// Search results: a hit in the name first, then a hit in the text. Every word has to be there.
export function search(list, q) {
  const words = String(q).toLowerCase().replace(/'/g, '’').split(/\s+/).filter(Boolean); if (!words.length) return list;
  const has = t => { const s = t.toLowerCase().replace(/'/g, '’'); return words.every(w => s.includes(w)); };
  const named = list.filter(e => has(e.name)); return [...named, ...list.filter(e => !named.includes(e) && has(e.name + ' ' + e.find))];
}

// The private file made by tools/make-rulebook.mjs. Returns null for any other file.
export function readBook(text) {
  const d = JSON.parse(text); if (d?.format !== 'bard-rulebook') return null;
  if (!Array.isArray(d.spells) || !Array.isArray(d.feats)) throw new Error('The rulebook file is damaged.');
  const str = o => Object.fromEntries(['name', 'school', 'time', 'range', 'comps', 'dur', 'text', 'source'].filter(k => k in o).map(k => [k, String(o[k])]));
  const spells = d.spells.filter(s => s?.name).map(s => ({ ...str(s), level: Math.min(9, Math.max(0, +s.level || 0)), conc: !!s.conc, ritual: !!s.ritual, classes: Array.isArray(s.classes) ? s.classes.map(String) : [], ...(s.check ? { check: true } : {}) }));
  const abil = a => (Array.isArray(a) ? a : []).filter(x => x in ABILITIES);
  const feats = d.feats.filter(f => f?.name).map(f => ({ ...str(f), ...(f.raises ? { raises: abil(f.raises) } : {}), ...(f.needs ? { needs: { any: abil(f.needs.any), min: +f.needs.min || 0 } } : {}) }));
  const parts = a => (Array.isArray(a) ? a : []).map(x => ({ name: String(x?.name || ''), text: String(x?.text || '') }));
  const beasts = (Array.isArray(d.beasts) ? d.beasts : []).filter(b => b?.name && Number.isFinite(crValue(b.cr))).map(b => ({ ...Object.fromEntries(['name', 'size', 'ac', 'dice', 'speed', 'skills', 'senses', 'defenses', 'cr', 'source'].filter(k => b[k]).map(k => [k, String(b[k])])),
    hp: +b.hp || 0, abilities: Object.keys(ABILITIES).map((_, i) => +b.abilities?.[i] || 0), traits: parts(b.traits), actions: parts(b.actions), reactions: parts(b.reactions) }));
  const subclasses = (Array.isArray(d.subclasses) ? d.subclasses : []).filter(s => s?.name).map(s => ({ class: String(s.class || ''), name: String(s.name), source: String(s.source || ''), features: (Array.isArray(s.features) ? s.features : []).filter(f => f?.name).map(f => ({ name: String(f.name), text: String(f.text || ''), ...(f.check ? { check: true } : {}) })) }));
  return { format: d.format, spells, feats, beasts, subclasses };
}
export function readSheet(text) {
  const d = JSON.parse(text);
  if (d?.format !== 'bard-sheet' || !d.abilities) throw new Error('This is not a character file from this app.');
  const base = newCharacter(CLASSES[d.class] ? d.class : 'bard'), C = { ...base, ...d, class: base.class, abilities: { ...base.abilities, ...d.abilities }, coins: { ...base.coins, ...d.coins }, armor: { ...base.armor, ...d.armor }, state: { ...freshState(), ...d.state } };
  const num = (o, keys) => keys.forEach(k => { o[k] = Number.isFinite(+o[k]) ? +o[k] : 0; });
  num(C, ['level', 'hpRolls', 'hpBonus', 'speed']); num(C.abilities, Object.keys(ABILITIES)); num(C.coins, ['pp', 'gp', 'ep', 'sp', 'cp']);
  num(C.armor, ['base', 'bonus']); num(C.state, ['hp', 'temp', 'hdUsed', 'inspiration', 'exhaustion', 'concDC']);
  C.level = Math.min(20, Math.max(1, Math.floor(C.level)));
  for (const k of ['saves', 'weapons', 'features', 'future', 'spells', 'items', 'story']) if (!Array.isArray(C[k])) throw new Error(`The file is damaged: "${k}" is not a list.`);
  C.spells.forEach(s => num(s, ['level']));
  C.items.forEach(i => num(i, ['qty', 'weight']));
  C.weapons.forEach(w => num(w, ['bonus']));
  const own = new Map(classOf(C).features.map(f => [f.id, f]));
  // A sheet from an older version: give its class features what this version knows about them, without touching what is there.
  C.features.forEach((f, i) => { f.id ||= 'f' + i; for (const [k, v] of Object.entries(own.get(f.id) || {})) if (!(k in f) && ['pool', 'amount', 'now', 'choose'].includes(k)) f[k] = structuredClone(v); });
  return C;
}
