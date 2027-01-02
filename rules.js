// D&D 5e (2014) rules. Pure functions: no DOM, so test.mjs can run them in Node.
// The classes themselves are data, in classes.js.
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

// Multiclassing. C.level is the level of the character. The first class is on the sheet itself, the others are in C.also, each with its own level and subclass.
// What depends on a class works on a view of the sheet, made by as(): there, level and subclass are those of that class, and total is the character's.
export const classesOf = C => C.all || [{ class: C.class, level: C.level - (C.also || []).reduce((n, x) => n + x.level, 0), subclass: C.subclass, sub: C.sub }, ...(C.also || [])];
export const as = (C, cls) => { const all = classesOf(C), own = all.find(x => x.class === cls); return { ...C, class: cls, level: own?.level || 0, subclass: own?.subclass || '', sub: own?.sub, total: C.total ?? C.level, all }; };
export const multi = C => classesOf(C).length > 1;
const has = (C, cls) => classesOf(C).some(x => x.class === cls), total = C => C.total ?? C.level, me = C => C.all ? C : as(C, C.class);
const whole = C => C.all ? { ...C, ...C.all[0], level: C.total, all: undefined, total: undefined } : C;
export const classLine = C => classesOf(C).map(x => `${classOf(x).name} ${x.level}`).join(', ');
// The class a feature belongs to; feats and features of your own belong to none, and go by the level of the character.
export const clsOf = (C, f) => f.cls || (/^(Class|Subclass)$/.test(f.kind) ? classesOf(C)[0].class : '');
export const of = (C, f) => { const k = clsOf(C, f); return k && has(C, k) ? as(C, k) : whole(C); };
// Features of a second class carry its name in their id: 'fighter.style'.
export const base = id => String(id).replace(/^[a-z]+\./, '');
const idIn = (C, cls, id) => classesOf(C)[0].class === cls ? id : `${cls}.${id}`;
// Which feature holds the uses: another one of the same class, or itself. Channel Divinity from two classes is one pool.
export function poolOf(C, f) {
  const want = f.spends || (base(f.id) === 'channel' ? 'channel' : ''); if (!want) return f;
  const all = C.features.filter(x => x.uses && base(x.id) === want); return want !== 'channel' && all.find(x => clsOf(C, x) === clsOf(C, f)) || all[0];
}
// The heading a feature stands under.
export const groupOf = (C, f) => { const k = multi(C) && clsOf(C, f); return !k || !has(C, k) ? f.kind || 'Other' : inSubclass(f) ? `${CLASSES[k].name}: ${as(C, k).subclass}` : CLASSES[k].name; };
// Ability scores needed to add a class, for every class you have and the new one. Returns the classes that fall short.
export const meetsClass = (C, k) => { const m = CLASSES[k].multi; return (m.any || m.all)[m.any ? 'some' : 'every'](a => C.abilities[a] >= 13); };
export const shortFor = (C, cls) => [...classesOf(C).map(x => x.class), cls].filter(k => !meetsClass(C, k));
export const needsText = k => CLASSES[k].multi.any ? CLASSES[k].multi.any.map(a => ABILITIES[a]).join(' or ') + ' 13' : CLASSES[k].multi.all.map(a => ABILITIES[a] + ' 13').join(' and ');

// How a class casts spells: by itself, or through a subclass such as Eldritch Knight. Null for those who don't (yet).
const SLOW = { half: 2, third: 3 };
export function casting(C) {
  const V = me(C), c = classOf(V).cast || V.sub?.cast; if (!c) return null;
  return V.level >= (c.up ? 1 : SLOW[c.type] || 1) ? c : null;
}
export const casters = C => classesOf(C).map(x => as(C, x.class)).filter(casting);
// Slots per spell level of one class by itself, which also says what it can learn and prepare. Pact magic has all its slots at one level: [0, 0, 2].
export function classSlots(C) {
  const V = me(C), c = casting(V), level = V.level; if (!c) return [];
  if (c.type === 'pact') return [...Array(Math.min(5, Math.ceil(level / 2)) - 1).fill(0), level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1];
  return SLOTS[Math.ceil(level / (SLOW[c.type] || 1))] || [];
}
// The slots of the character, without pact magic. Two or more casting classes add up their levels: half or a third of the slower ones.
export function slotsMax(C) {
  const all = casters(C).filter(V => casting(V).type !== 'pact'); if (all.length < 2) return all.length ? classSlots(all[0]) : [];
  return SLOTS[all.reduce((n, V) => { const c = casting(V); return n + Math[c.up ? 'ceil' : 'floor'](V.level / (SLOW[c.type] || 1)); }, 0)];
}
// Pact magic: how many slots, and of which level. Null without it.
export function pact(C) { const V = casters(C).find(V => casting(V).type === 'pact'), a = V && classSlots(V); return a ? { n: a.at(-1), level: a.length } : null; }
export const pactLeft = C => (pact(C)?.n || 0) - (C.state.pactUsed || 0);
export const spendPact = (C, n = 1) => { C.state.pactUsed = Math.min(pact(C)?.n || 0, Math.max(0, (C.state.pactUsed || 0) + n)); };
export const spellsKnownMax = C => { const V = me(C), c = casting(V); return !c ? 0 : c.book ? 4 + 2 * V.level : c.known?.[V.level - 1] || 0; };
export const cantripsMax = C => casting(C)?.cantrips?.[me(C).level - 1] || 0;
// Classes that prepare spells: how many at a time.
export const preparesMax = C => { const c = casting(C); return c?.prepares ? Math.max(1, abilityMod(C, c.ability) + Math.floor(me(C).level * c.prepares)) : 0; };
// The class a spell goes with: its own, or the first that casts.
export const spellView = (C, s) => C.all && !s ? C : s?.cls && has(C, s.cls) ? as(C, s.cls) : casters(C)[0] || as(C, classesOf(C)[0].class);
const mine = (C, s) => spellView(C, s).class === C.class;
export const counts = s => s.level > 0 && !s.extra && !s.granted;
export const prepared = C => C.spells.filter(s => counts(s) && s.prepared && mine(C, s)).length;
export const ready = (C, s) => !counts(s) || !casting(spellView(C, s))?.prepares || !!s.prepared;
export const canRitual = (C, s) => { const c = casting(spellView(C, s)); return !!s.ritual && (!!c?.ritual && (ready(C, s) || !!c.book) || !!s.extra); };
// Whose spells a class can choose from.
export const onList = (X, s) => { const C = me(X); const own = casting(C)?.list || C.class; return [own, ...(C.sub?.lists || [])].some(c => s.classes?.includes(c)) || !!C.sub?.expands?.some(n => spellKey(n) === spellKey(s.name)); };
// The open rules leave out the wizards' names: Bigby's Hand is Arcane Hand there.
export const spellKey = n => String(n).toLowerCase().replace(/’/g, "'").replace(/^(melf|bigby|mordenkainen|nystul|evard|tenser|otiluke|tasha|drawmij|otto|leomund|rary)'s /, '').replace(/^arcane (?=(hand|sword)$)|^arcanist's /, '').replace(/[^a-z]/g, '');
// Mystic Arcanum: one spell of each level from 6 up, once per long rest and without a slot.
export const ARCANUM = { 11: 6, 13: 7, 15: 8, 17: 9 };
export const arcanum = (C, s) => casting(spellView(C, s))?.type === 'pact' && s.level > 5 && !s.extra;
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
  const val = t => /^\d/.test(t) ? +t : t === 'level' ? C.level : t === 'prof' ? prof(total(C)) : t in C.abilities ? abilityMod(C, t) : 0;
  const [first, ...rest] = String(expr).match(/[a-z]+|\d+|[-+*/]/g) || ['0']; let n = val(first);
  for (let i = 0; i < rest.length; i += 2) { const v = val(rest[i + 1] || '0'); n = { '+': n + v, '-': n - v, '*': n * v, '/': Math.floor(n / v) }[rest[i]]; }
  return n;
}
// The options chosen in a feature, such as a fighting style: names from the list, or { name, text } for one you wrote.
export const picked = f => (f.picks || []).map(p => typeof p === 'object' ? p : (OPTIONS[f.choose?.from] || []).find(o => o.name === p) || { name: p });
// Half the proficiency bonus on checks without it: Jack of All Trades, or Remarkable Athlete for some abilities.
export const jack = (C, a) => Math.max(as(C, 'bard').level >= 2 ? Math.floor(prof(total(C)) / 2) : 0, C.features.some(f => f.half?.includes(a)) ? Math.ceil(prof(total(C)) / 2) : 0);
// Feats and features can carry fixed bonuses: { fx: { init: 5 } }. Deleting the feat takes the bonus with it.
const bonuses = (C, k) => C.features.flatMap(f => { const V = of(C, f); return [f, ...picked(f)].filter(x => x.fx?.[k] !== undefined).map(x => [calc(V, at(x.fx[k], V.level) ?? 0), V.level]); });
export const fx = (C, k) => bonuses(C, k).reduce((n, [b]) => n + b, 0);
const aura = C => C.features.reduce((n, f) => f.fx?.save ? Math.max(n, 1, calc(C, f.fx.save)) : n, 0);
export const save = (C, a) => abilityMod(C, a) + (C.saves.includes(a) ? prof(total(C)) : 0) + aura(C);
export const skill = (C, s) => abilityMod(C, SKILLS[s][1]) + (C.skills[s] ? C.skills[s] * prof(total(C)) : jack(C, SKILLS[s][1]));
export const passive = (C, s) => 10 + skill(C, s) + (s === 'insight' ? 0 : fx(C, 'passive'));
export const initiative = C => abilityMod(C, 'dex') + jack(C, 'dex') + fx(C, 'init');
export const speed = C => C.speed + fx(C, 'speed');
// A bonus per level counts the levels of the class it comes from.
export const hpMax = C => Math.max(1, C.hpRolls + abilityMod(C, 'con') * total(C) + (C.hpBonus || 0) + bonuses(C, 'hp').reduce((n, [b, level]) => n + b * level, 0));
export const ac = C => C.armor.base + Math.min(abilityMod(C, 'dex'), C.armor.dexMax ?? 99) + (C.armor.add ? abilityMod(C, C.armor.add) : 0) + (C.armor.bonus || 0) + (C.armor.base > 10 ? fx(C, 'ac') : 0);
// Without a spellcasting class: the one set under Edit character, the one the class uses for its saves (ki), or the best of the three.
export const spellAbility = (C, s) => { const V = spellView(C, s); return casting(V)?.ability || C.spellAbility || classOf(V).dc || ['cha', 'wis', 'int'].reduce((a, b) => C.abilities[b] > C.abilities[a] ? b : a); };
export const hitDie = C => classOf(C).die;
export const critOn = C => Math.min(20, ...C.features.map(f => f.critOn || 20));
export const spellAttack = (C, s) => prof(total(C)) + abilityMod(C, spellAbility(C, s));
export const spellDC = (C, s) => 8 + spellAttack(C, s);

export function attack(C, w) {
  const a = w.ability === 'finesse' ? (abilityMod(C, 'dex') > abilityMod(C, 'str') ? 'dex' : 'str') : w.ability;
  const m = abilityMod(C, a) + (w.bonus || 0), dice = fill(has(C, 'monk') ? as(C, 'monk') : C, w.dice);
  const damage = /d/.test(dice) ? dice + (m ? (m < 0 ? m : '+' + m) : '') : String(Math.max(0, +dice + m || 0));
  // Only a ranged weapon always uses Dexterity, so that is how one is recognised.
  return { hit: m + (w.ability === 'dex' ? fx(C, 'ranged') : 0) + (w.proficient ? prof(total(C)) : 0), damage };
}

export const NO_LIMIT = 99;
export function usesMax(C, f) {
  if (base(f.id) === 'channel') return Math.max(...C.features.filter(x => base(x.id) === 'channel').concat(f).map(x => usesOf(C, x)));
  return usesOf(C, f);
}
function usesOf(C, f) {
  const V = of(C, f), m = at(f.uses?.max, V.level); if (m === undefined || m === '') return 0;
  return Math.max(m in ABILITIES ? 1 : 0, calc(V, m));
}
// How many options a feature lets you choose.
export const choiceMax = (C, f) => f.choose ? at(f.choose.n, of(C, f).level) || 0 : 0;

// Feature texts keep live numbers as {tokens}, so they never go stale after a level.
const TOKENS = {
  bi: C => inspirationDie(C.level), song: C => songDie(C.level), dc: C => spellDC(C), atk: C => sign(spellAttack(C)), jack: C => sign(jack(C)), cha: C => Math.max(1, abilityMod(C, 'cha')), int1: C => Math.max(1, abilityMod(C, 'int')), int2: C => Math.max(2, 2 * abilityMod(C, 'int')),
  blades: C => (C.level >= 15 ? 8 : C.level >= 10 ? 5 : C.level >= 5 ? 3 : 2) + 'd6', martial: C => martialDie(C.level), mdc: C => 8 + prof(total(C)) + Math.max(abilityMod(C, 'str'), abilityMod(C, 'dex')),
};
export const fill = (C, text) => String(text ?? '').replace(/\{(\w+)\}|\{((?:level|prof|str|dex|con|int|wis|cha)(?:[-+*/]\w+)+)\}/g, (all, t, sum) => sum ? calc(C, sum) : Object.hasOwn(TOKENS, t) ? TOKENS[t](C) : /^(level|prof|str|dex|con|int|wis)$/.test(t) ? calc(C, t) : all);
// The text of a feature, and what it comes to now, such as the dice of Sneak Attack.
export const textOf = (C, f) => fill(of(C, f), f.text);
export const nowOf = (C, f) => { const V = of(C, f), t = at(f.now, V.level); return t ? fill(V, t) : ''; };
export const rollOf = (C, f) => { const V = of(C, f), t = at(f.roll, V.level); return t ? fill(V, t) : ''; };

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
  if (s.level === 0) { if (/5th level/.test(text)) { const l = total(C); n *= l >= 17 ? 4 : l >= 11 ? 3 : l >= 5 ? 2 : 1; } }
  else {
    const up = text.match(/(?:increases by|additional) (\d+)d(\d+) for each (?:spell )?slot level above/i);
    if (up && up[2] === m[2]) n += up[1] * (slot - s.level);
  }
  const plus = /(?:\+|plus) your spellcasting ability modifier/i.test(text) ? abilityMod(C, spellAbility(C, s)) : 0;
  const type = text.match(/\d+d\d+ (\w+) damage/i);
  const kind = type ? type[1].toLowerCase() + ' damage' : /regains?[^.]*hit points/i.test(text) ? 'healing' : '';
  return { dice: `${n}d${m[2]}${plus ? (plus < 0 ? plus : '+' + plus) : ''}`, kind };
}
export function spellSave(s) {
  const m = (s.text || '').match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i);
  return m ? m[1].slice(0, 3).toUpperCase() : null;
}
export const spellHasAttack = s => /spell attack/i.test(s.text || '');
export const known = C => C.spells.filter(s => counts(s) && !arcanum(C, s) && mine(C, s)).length;
export const cantrips = C => C.spells.filter(s => s.level === 0 && !s.extra && !s.granted && mine(C, s)).length;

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
export const shortRest = C => { resetUses(C, ['short']); C.state.pactUsed = 0; };
export function longRest(C) {
  const S = C.state;
  resetUses(C, ['short', 'long']); Object.values(ARCANUM).forEach(l => { delete S.used['arcanum' + l]; });
  Object.assign(S, { hp: hpMax(C), temp: 0, slotsUsed: [], pactUsed: 0, death: { s: 0, f: 0 }, conc: null, concDC: 0, exhaustion: Math.max(0, S.exhaustion - 1) });
  // Half of all hit dice come back, the biggest first.
  let back = Math.max(1, Math.floor(C.level / 2)); for (const d of hitDice(C).sort((a, b) => b.die - a.die)) { const n = Math.min(back, d.used); useHitDice(C, d.die, -n); back -= n; }
}
// Hit dice by size. Those of the first class are counted in hdUsed, other sizes in hdMore.
export function hitDice(C) {
  const first = hitDie(C), sizes = new Map(); for (const x of classesOf(C)) { const d = classOf(x).die; sizes.set(d, (sizes.get(d) || 0) + x.level); }
  return [...sizes].map(([die, max]) => ({ die, max, used: Math.min(max, (die === first ? C.state.hdUsed : C.state.hdMore?.[die]) || 0) }));
}
export function useHitDice(C, die, n) {
  const d = hitDice(C).find(x => x.die === die); if (!d) return; const used = Math.min(d.max, Math.max(0, d.used + n));
  if (die === hitDie(C)) C.state.hdUsed = used; else C.state.hdMore = { ...C.state.hdMore, [die]: used };
}
export function spendHitDie(C, roll, die = hitDie(C)) {
  const d = hitDice(C).find(x => x.die === die); if (!d || d.used >= d.max) return 0;
  useHitDice(C, die, 1);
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

// What a spell is cast with when you just tap Cast: 0 for a cantrip, the level of a slot, or 'p' for a pact slot. Null without any.
export const leftIn = (C, w) => w === 'p' ? pactLeft(C) : slotsLeft(C, w);
export function castWith(C, s) {
  if (!s.level) return 0; const p = pact(C), can = [...(slotsMax(C)[s.level - 1] ? [s.level] : []), ...(p && p.level >= s.level ? ['p'] : [])];
  if (casting(spellView(C, s))?.type === 'pact') can.reverse();
  return can.find(w => leftIn(C, w) > 0) ?? can[0] ?? null;
}

// The sheet with one more level in a class, old or new. Only the levels: levelUp does the rest.
export function bump(C, cls) {
  const also = (C.also || []).map(x => x.class === cls ? { ...x, level: x.level + 1 } : x); if (!has(C, cls)) also.push({ class: cls, level: 1, subclass: '' });
  return { ...C, level: C.level + 1, ...(also.length ? { also } : {}) };
}
// What the next level in a class brings, in words.
export function gains(C, cls = C.class) {
  const next = bump(C, cls), out = comingAt(as(next, cls)).map(f => f.name);
  if (!has(C, cls) && CLASSES[cls].multi.proficiencies) out.push(`Proficiencies: ${CLASSES[cls].multi.proficiencies}`);
  for (const f of C.features) {
    const now = nowOf(next, f), n = usesMax(next, f);
    if (now && now !== nowOf(C, f)) out.push(`${f.name}: ${now}`);
    if (n !== usesMax(C, f) && poolOf(C, f) === f) out.push(`${f.name}: ${n >= NO_LIMIT ? 'no limit' : f.pool && n > 6 || f.amount ? n : `${n} ${n === 1 ? 'use' : 'uses'}`}`);
  }
  if (prof(next.level) !== prof(C.level)) out.push(`Proficiency bonus rises to ${sign(prof(next.level))}`);
  const before = slotsMax(C), p = pact(next), q = pact(C);
  slotsMax(next).forEach((n, i) => { const more = n - (before[i] || 0); if (more > 0) out.push(`${more} more ${ORD[i + 1]}-level spell slot${more > 1 ? 's' : ''}`); });
  if (p && (p.n !== q?.n || p.level !== q.level)) out.push(`Pact slots: ${p.n} of ${ORD[p.level]} level`);
  return out;
}
// Features of a class at the level it has in this view. A second Unarmored Defense is not possible.
const comingAt = V => classOf(V).features.map(f => ({ ...f, id: idIn(V, V.class, f.id), cls: V.class })).concat((V.future || []).filter(f => clsOf(V, f) === V.class || !clsOf(V, f)))
  .filter(f => f.level === V.level && !V.features.some(x => x.id === f.id || base(f.id) === 'unarmored' && base(x.id) === 'unarmored'));
// Some features change the sheet itself: saving throws and ability scores.
function give(C, f) {
  for (const a of f.gives?.saves || []) if (!C.saves.includes(a)) C.saves.push(a);
  for (const [a, n] of Object.entries(f.gives?.abilities || {})) C.abilities[a] = Math.max(C.abilities[a], Math.min(24, C.abilities[a] + n));
}
export function addFeatures(C, cls = C.class) {
  const V = as(C, cls), add = comingAt(V);
  C.features.push(...structuredClone(add).map(f => ({ kind: 'Class', ...f }))); add.forEach(f => give(C, f));
  C.future = (C.future || []).filter(f => !(f.level === V.level && [cls, ''].includes(clsOf(C, f))));
  if (cls === 'bard' && V.level >= 5) { const b = C.features.find(f => base(f.id) === 'bardic'); if (b?.uses) b.uses.reset = 'short'; }
}

// Subclasses. Each names its class.
export const subclassLevel = C => classOf(C).sub.level;
const slug = t => t.toLowerCase().replace(/[^a-z]+/g, '-');
export const inSubclass = f => String(f.id).startsWith('sub-');
export const subclassFeatures = sub => sub.features.map(f => ({ ...structuredClone(f), id: `sub-${slug(sub.name)}-${slug(f.name)}`, kind: 'Subclass', cls: sub.class, source: sub.source, text: f.text || '' }));
export const currentSubclass = (C, subs) => subs.find(s => s.name.toLowerCase() === String(C.subclass).trim().toLowerCase()) || null;
// Sets or changes the subclass: features up to your level now, the rest as you reach them. Features you wrote yourself stay, and count as the ones you have.
export function setSubclass(C, sub) {
  const entry = C.class === sub.class ? C : C.also?.find(x => x.class === sub.class); if (!entry) return;
  const { level } = as(C, sub.class), max = hpMax(C), theirs = f => inSubclass(f) && clsOf(C, f) === sub.class, ofClass = f => CLASSES[clsOf(C, f)]?.features.some(x => x.id === base(f.id));
  const own = [...C.features, ...C.future].filter(f => !inSubclass(f) && !ofClass(f)).map(f => slug(f.name)), old = C.features.filter(theirs);
  const add = subclassFeatures(sub).filter(f => !own.includes(slug(f.name)));
  add.forEach(f => { const o = old.find(x => x.id === f.id); if (o?.picks) f.picks = o.picks; });
  C.features = [...C.features.filter(f => !theirs(f)), ...add.filter(f => f.level <= level)];
  add.filter(f => f.level <= level && !old.some(o => o.id === f.id)).forEach(f => give(C, f));
  C.future = [...C.future.filter(f => !theirs(f)), ...add.filter(f => f.level > level)];
  old.forEach(f => { if (!C.features.some(x => x.id === f.id)) delete C.state.used[f.id]; });
  entry.subclass = sub.name;
  const keep = Object.fromEntries(['cast', 'spells', 'expands', 'lists'].filter(k => sub[k]).map(k => [k, structuredClone(sub[k])]));
  if (Object.keys(keep).length) entry.sub = keep; else delete entry.sub;
  if (sub.armor && C.armor.base <= 10 && !C.armor.add) C.armor = { ...sub.armor, bonus: C.armor.bonus || 0 };
  addProficiencies(C, sub.proficiencies);
  C.state.hp = Math.min(hpMax(C), C.state.hp + Math.max(0, hpMax(C) - max));
}
function addProficiencies(C, list) { for (const p of (list || '').split(', ')) if (p && !C.proficiencies.toLowerCase().includes(p.toLowerCase())) C.proficiencies += (C.proficiencies ? ', ' : '') + p; }
// A rulebook opened later fills in the texts that were missing. Returns how many.
export function fillSubclass(C, subs) {
  const texts = new Map(subs.flatMap(subclassFeatures).map(f => [f.id, f])), text = f => inSubclass(f) ? texts.get(f.id) : fromBook(f) ? CLASSES[f.cls].features.find(x => x.id === base(f.id)) : null;
  return [...C.features, ...C.future].filter(f => !f.text && text(f)?.text).map(f => { const t = text(f); f.text = t.text; if (t.check) f.check = true; }).length;
}
// A class that is not in the open rules has its texts in the rulebook file too, under its own name among the subclasses.
export const fromBook = f => inSubclass(f) || !!CLASSES[f.cls]?.source && CLASSES[f.cls].features.some(x => x.id === base(f.id));
export function readClassTexts(read = []) {
  for (const [k, c] of Object.entries(CLASSES)) if (c.source) for (const f of c.features) {
    const t = read.find(x => x.class === k && x.name === c.name)?.features.find(x => slug(x.name) === slug(f.name)); f.text = t?.text || ''; if (t?.check) f.check = true; else delete f.check;
  }
}
// The numbers come with the app, the texts from the rulebook file; the open rules' own text wins.
export const joinSubclasses = (known, read = []) => known.map(s => { const r = read.find(x => slug(x.name) === slug(s.name)); return { ...s, features: s.features.map(f => { const t = r?.features.find(x => slug(x.name) === slug(f.name)); return f.text || !t ? f : { ...f, text: t.text, ...(t.check ? { check: true } : {}) }; }) }; });

// Spells that come with the subclass: always there, and not counted. Returns [name, class] for the levels you have.
export const grantedSpells = C => { const upTo = (t, level, cls) => Object.entries(t || {}).filter(([l]) => +l <= level).flatMap(([, n]) => n.map(x => [x, cls]));
  return [...classesOf(C).flatMap(x => upTo(x.sub?.spells, x.level, x.class)), ...C.features.flatMap(f => { const V = of(C, f); return picked(f).flatMap(o => upTo(o.spells, V.level, V.class)); })]; };
// Puts them on the sheet, and takes away those of a subclass you left. `all` is the spell list. Returns true when something changed.
export function syncGranted(C, all) {
  const want = new Map(grantedSpells(C).map(([n, cls]) => [spellKey(n), cls])), before = C.spells.length; let changed = false;
  C.spells = C.spells.filter(s => !s.granted || want.has(spellKey(s.name))); changed = C.spells.length !== before;
  for (const [k, cls] of want) {
    const have = C.spells.find(s => spellKey(s.name) === k); if (have) { if (!have.granted) { have.granted = true; changed = true; } continue; }
    const s = all.find(s => spellKey(s.name) === k); if (s) { const { classes, ...x } = structuredClone(s); C.spells.push({ ...x, granted: true, cls }); changed = true; }
  }
  return changed;
}
// What this character can still choose, in the order of the rules.
export function stillToChoose(C) {
  const out = [], views = classesOf(C).map(x => as(C, x.class));
  for (const V of views) if (V.level >= classOf(V).sub.level && !V.subclass) out.push({ kind: 'subclass', name: classOf(V).sub.title, cls: V.class });
  for (const f of C.features) { const n = choiceMax(C, f) - (f.picks || []).length; if (n > 0) out.push({ kind: 'option', id: f.id, name: f.name, n, cls: clsOf(C, f) }); }
  for (const V of views) {
    const cast = casting(V), cls = V.class; if (!cast) continue;
    const can = cantripsMax(V) - cantrips(V), sp = spellsKnownMax(V) - known(V); if (can > 0) out.push({ kind: 'cantrips', name: can > 1 ? 'cantrips' : 'cantrip', n: can, cls });
    if (sp > 0) out.push({ kind: 'spells', name: sp > 1 ? 'spells' : 'spell', n: sp, cls });
    if (cast.type === 'pact') for (const [l, lv] of Object.entries(ARCANUM)) if (V.level >= l && !C.spells.some(s => s.level === lv && arcanum(C, s))) out.push({ kind: 'arcanum', name: `${ORD[lv]}-level arcanum`, level: lv, cls });
    if (cast.prepares && !prepared(V)) out.push({ kind: 'prepare', name: 'prepared spells', cls });
  }
  return out;
}

// One level more, in the class L.cls. A class you don't have yet is added.
export function levelUp(C, L) {
  const cls = L.cls || C.class, before = hpMax(C), hp = C.state.hp, added = !has(C, cls);
  const raise = (a, n) => { if (a) C.abilities[a] = Math.max(C.abilities[a], Math.min(20, C.abilities[a] + n)); };
  // From here on it matters which class a spell goes with.
  if (added) C.spells.forEach(s => { s.cls ||= spellView(C, s).class; });
  Object.assign(C, bump(C, cls));
  const K = CLASSES[cls], level = as(C, cls).level;
  if (added) { addProficiencies(C, K.multi.proficiencies); const add = K.start.armor.add; if (add && !C.features.some(f => base(f.id) === 'unarmored') && C.armor.base <= 10 && !C.armor.add && !(cls === 'monk' && C.armor.bonus)) C.armor = { ...C.armor, name: K.start.armor.name, add }; }
  (L.skills || []).forEach(s => { C.skills[s] ||= 1; });
  const avg = K.die / 2 + 1; C.hpRolls += L.hp === 'roll' ? Math.min(K.die, Math.max(1, +L.roll || avg)) : avg;
  addFeatures(C, cls);
  if (K.asi.includes(level)) {
    const note = { id: idIn(C, cls, 'asi' + level), kind: 'Feat', level }, when = `${multi(C) ? K.name + ' level' : 'Level'} ${level}`;
    if (L.asi === 'two') { raise(L.a, 2); C.features.push({ ...note, name: 'Ability Score Improvement', text: `${when}: ${ABILITIES[L.a]} +2` }); }
    else if (L.asi === 'split') { raise(L.a, 1); raise(L.b, 1); C.features.push({ ...note, name: 'Ability Score Improvement', text: `${when}: ${ABILITIES[L.a]} +1, ${ABILITIES[L.b]} +1` }); }
    else if (L.asi === 'feat') {
      raise(L.featAb, 1);
      const { raises, needs, save: saves, ...known } = L.featInfo || {};
      if (saves && L.featAb && !C.saves.includes(L.featAb)) C.saves.push(L.featAb);
      C.features.push({ ...structuredClone(known), ...note, name: L.feat || 'Unnamed feat', text: L.featText || '' });
    }
    else C.features.push({ ...note, name: `${when} improvement: still to choose`, text: 'Raise your scores under Edit character, or rename this to the feat you take.' });
  }
  (L.expertise || []).forEach(s => { C.skills[s] = 2; });
  if (L.subclass) setSubclass(C, L.subclass);
  if (L.swapOut && L.swapIn) C.spells = C.spells.filter(s => s.name !== L.swapOut).concat({ ...L.swapIn, cls });
  C.spells.push(...[...(L.cantrips || []), ...(L.picks || [])].map(s => ({ ...s, cls })));
  C.state.hp = hp + hpMax(C) - before;
}

export const meets = (C, needs) => !needs || needs.any.some(a => C.abilities[a] >= needs.min);

export const freshState = () => ({ hp: 0, temp: 0, hdUsed: 0, slotsUsed: [], pactUsed: 0, used: {}, inspiration: 0, death: { s: 0, f: 0 }, conditions: [], exhaustion: 0, conc: null, concDC: 0 });

export function newCharacter(id = 'bard') {
  const K = CLASSES[id] || CLASSES.bard, start = structuredClone(K.start);
  const C = {
    format: 'bard-sheet', class: K === CLASSES[id] ? id : 'bard', name: `New ${K.name.toLowerCase()}`, subclass: '', level: 1, race: '', background: '', alignment: '', about: '', languages: 'Common', proficiencies: K.proficiencies,
    abilities: start.abilities, saves: [...K.saves], skills: {}, hpRolls: K.die, hpBonus: 0, speed: 30,
    armor: start.armor, weapons: start.weapons,
    features: [], future: [], spells: [], items: [], coins: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, story: [], notes: '', state: freshState(),
  };
  addFeatures(C);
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

// The list from the rulebook file, plus what the app knows and the file lacks.
export const withMissing = (read, known, key) => { const have = new Set(read.map(key)); return [...read, ...known.filter(x => !have.has(key(x)))]; };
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
  const blank = newCharacter(CLASSES[d.class] ? d.class : 'bard'), C = { ...blank, ...d, class: blank.class, abilities: { ...blank.abilities, ...d.abilities }, coins: { ...blank.coins, ...d.coins }, armor: { ...blank.armor, ...d.armor }, state: { ...freshState(), ...d.state } };
  const num = (o, keys) => keys.forEach(k => { o[k] = Number.isFinite(+o[k]) ? +o[k] : 0; });
  num(C, ['level', 'hpRolls', 'hpBonus', 'speed']); num(C.abilities, Object.keys(ABILITIES)); num(C.coins, ['pp', 'gp', 'ep', 'sp', 'cp']);
  num(C.armor, ['base', 'bonus']); num(C.state, ['hp', 'temp', 'hdUsed', 'inspiration', 'exhaustion', 'concDC', 'pactUsed']);
  C.level = Math.min(20, Math.max(1, Math.floor(C.level)));
  // Further classes: known ones, each once, and a level or more left for the first.
  if (d.also) { const seen = [C.class]; let room = C.level - 1; C.also = (Array.isArray(d.also) ? d.also : []).flatMap(x => { const level = Math.min(room, Math.floor(+x?.level || 0)); if (!CLASSES[x?.class] || seen.includes(x.class) || level < 1) return []; seen.push(x.class); room -= level; return [{ ...x, level, subclass: String(x.subclass || '') }]; }); if (!C.also.length) delete C.also; }
  // Before there was more than one class, a warlock's slots were counted with the others.
  if (C.class === 'warlock' && d.state && !('pactUsed' in d.state)) { C.state.pactUsed = (C.state.slotsUsed || []).reduce((n, x) => n + (+x || 0), 0); C.state.slotsUsed = []; }
  for (const k of ['saves', 'weapons', 'features', 'future', 'spells', 'items', 'story']) if (!Array.isArray(C[k])) throw new Error(`The file is damaged: "${k}" is not a list.`);
  C.spells.forEach(s => num(s, ['level']));
  C.items.forEach(i => num(i, ['qty', 'weight']));
  C.weapons.forEach(w => num(w, ['bonus']));
  // A sheet from an older version: give its class features what this version knows about them, without touching what is there.
  C.features.forEach((f, i) => { f.id ||= 'f' + i; const own = CLASSES[clsOf(C, f) || C.class]?.features.find(x => x.id === base(f.id)); for (const [k, v] of Object.entries(own || {})) if (!(k in f) && ['pool', 'amount', 'now', 'choose'].includes(k)) f[k] = structuredClone(v); });
  return C;
}
