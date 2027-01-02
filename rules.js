// D&D 5e (2014) rules for a bard. Pure functions: no DOM, so test.mjs can run them in Node.
// shortcut: bard progression only, add a class table here when another class is played.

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
const KNOWN = [0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22];
export const ASI_LEVELS = [4, 8, 12, 16, 19];
export const EXPERTISE_LEVELS = [3, 10];
export const SECRETS_LEVELS = [10, 14, 18];

export const slotsMax = level => SLOTS[level] || [];
export const spellsKnownMax = level => KNOWN[level] || 0;
export const cantripsMax = level => level >= 10 ? 4 : level >= 4 ? 3 : 2;
export const prof = level => 2 + Math.floor((level - 1) / 4);
export const mod = score => Math.floor((score - 10) / 2);
export const sign = n => (n < 0 ? '−' : '+') + Math.abs(n);
export const inspirationDie = level => 'd' + (level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6);
export const songDie = level => 'd' + (level >= 17 ? 12 : level >= 13 ? 10 : level >= 9 ? 8 : 6);

export const abilityMod = (C, a) => mod(C.abilities[a]);
export const jack = C => C.level >= 2 ? Math.floor(prof(C.level) / 2) : 0;
// Feats and features can carry fixed bonuses: { fx: { init: 5 } }. Deleting the feat takes the bonus with it.
export const fx = (C, k) => C.features.reduce((n, f) => n + (+f.fx?.[k] || 0), 0);
export const save = (C, a) => abilityMod(C, a) + (C.saves.includes(a) ? prof(C.level) : 0);
export const skill = (C, s) => abilityMod(C, SKILLS[s][1]) + (C.skills[s] ? C.skills[s] * prof(C.level) : jack(C));
export const passive = (C, s) => 10 + skill(C, s) + (s === 'insight' ? 0 : fx(C, 'passive'));
export const initiative = C => abilityMod(C, 'dex') + jack(C) + fx(C, 'init');
export const speed = C => C.speed + fx(C, 'speed');
export const hpMax = C => Math.max(1, C.hpRolls + abilityMod(C, 'con') * C.level + (C.hpBonus || 0) + fx(C, 'hp') * C.level);
export const ac = C => C.armor.base + Math.min(abilityMod(C, 'dex'), C.armor.dexMax ?? 99) + (C.armor.bonus || 0);
export const spellAttack = C => prof(C.level) + abilityMod(C, 'cha');
export const spellDC = C => 8 + spellAttack(C);

export function attack(C, w) {
  const a = w.ability === 'finesse' ? (abilityMod(C, 'dex') > abilityMod(C, 'str') ? 'dex' : 'str') : w.ability;
  const m = abilityMod(C, a) + (w.bonus || 0);
  const damage = /d/.test(w.dice) ? w.dice + (m ? (m < 0 ? m : '+' + m) : '') : String(Math.max(0, +w.dice + m || 0));
  return { hit: m + (w.proficient ? prof(C.level) : 0), damage };
}

export function usesMax(C, f) {
  const m = f.uses?.max;
  return m === 'cha' ? Math.max(1, abilityMod(C, 'cha')) : m === 'prof' ? prof(C.level) : +m || 0;
}

// Feature texts keep live numbers as {tokens}, so they never go stale after a level.
export const fill = (C, text) => String(text || '').replace(/\{(bi|song|dc|atk|jack|cha|blades)\}/g, (_, t) => ({
  bi: inspirationDie(C.level), song: songDie(C.level), dc: spellDC(C), atk: sign(spellAttack(C)), jack: sign(jack(C)), cha: Math.max(1, abilityMod(C, 'cha')),
  blades: (C.level >= 15 ? 8 : C.level >= 10 ? 5 : C.level >= 5 ? 3 : 2) + 'd6',
}[t]));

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
  const plus = /(?:\+|plus) your spellcasting ability modifier/i.test(text) ? abilityMod(C, 'cha') : 0;
  const type = text.match(/\d+d\d+ (\w+) damage/i);
  const kind = type ? type[1].toLowerCase() + ' damage' : /regains?[^.]*hit points/i.test(text) ? 'healing' : '';
  return { dice: `${n}d${m[2]}${plus ? (plus < 0 ? plus : '+' + plus) : ''}`, kind };
}
export function spellSave(s) {
  const m = (s.text || '').match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i);
  return m ? m[1].slice(0, 3).toUpperCase() : null;
}
export const spellHasAttack = s => /spell attack/i.test(s.text || '');
export const known = C => C.spells.filter(s => s.level > 0 && !s.extra).length;
export const cantrips = C => C.spells.filter(s => s.level === 0 && !s.extra).length;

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
export const shortRest = C => resetUses(C, ['short']);
export function longRest(C) {
  const S = C.state;
  resetUses(C, ['short', 'long']);
  Object.assign(S, { hp: hpMax(C), temp: 0, slotsUsed: [], hdUsed: Math.max(0, S.hdUsed - Math.max(1, Math.floor(C.level / 2))), death: { s: 0, f: 0 }, conc: null, concDC: 0, exhaustion: Math.max(0, S.exhaustion - 1) });
}
export function spendHitDie(C, roll) {
  if (C.state.hdUsed >= C.level) return 0;
  C.state.hdUsed++;
  const n = Math.max(0, roll + abilityMod(C, 'con'));
  heal(C, n);
  return n;
}
export const slotsLeft = (C, lv) => (slotsMax(C.level)[lv - 1] || 0) - (C.state.slotsUsed[lv - 1] || 0);
export function spendSlot(C, lv, n = 1) {
  const max = slotsMax(C.level)[lv - 1] || 0;
  for (let i = 0; i < 9; i++) C.state.slotsUsed[i] ??= 0;
  C.state.slotsUsed[lv - 1] = Math.min(max, Math.max(0, C.state.slotsUsed[lv - 1] + n));
}

// What a level brings. `replaces` updates are handled by the {tokens} in the texts.
export const BARD = [
  { level: 1, id: 'spellcasting', name: 'Spellcasting', text: 'Charisma is your spellcasting ability for your bard spells. Your magic comes from the heart and soul you pour into the performance of your music or oration. You use your Charisma whenever a spell refers to your spellcasting ability. In addition, you use your Charisma modifier when setting the saving throw DC for a bard spell you cast and when making an attack roll with one.\nSpell save DC = 8 + your proficiency bonus + your Charisma modifier = {dc}\nSpell attack modifier = your proficiency bonus + your Charisma modifier = {atk}\nYou can cast any bard spell you know as a ritual if that spell has the ritual tag.\nYou can use a musical instrument as a spellcasting focus for your bard spells.' },
  { level: 1, id: 'bardic', name: 'Bardic Inspiration', action: 'bonus', uses: { max: 'cha', reset: 'long' }, text: 'You can inspire others through stirring words or music. To do so, you use a bonus action on your turn to choose one creature other than yourself within 60 feet of you who can hear you. That creature gains one Bardic Inspiration die, a {bi}.\nOnce within the next 10 minutes, the creature can roll the die and add the number rolled to one ability check, attack roll, or saving throw it makes. The creature can wait until after it rolls the d20 before deciding to use the Bardic Inspiration die, but must decide before the GM says whether the roll succeeds or fails. Once the Bardic Inspiration die is rolled, it is lost. A creature can have only one Bardic Inspiration die at a time.\nYou can use this feature a number of times equal to your Charisma modifier (a minimum of once). You regain any expended uses when you finish a long rest.\nYour Bardic Inspiration die changes when you reach certain levels in this class. The die becomes a d8 at 5th level, a d10 at 10th level, and a d12 at 15th level.' },
  { level: 2, id: 'jack', name: 'Jack of All Trades', text: 'Starting at 2nd level, you can add half your proficiency bonus, rounded down, to any ability check you make that doesn’t already include your proficiency bonus.' },
  { level: 2, id: 'song', name: 'Song of Rest', text: 'Beginning at 2nd level, you can use soothing music or oration to help revitalize your wounded allies during a short rest. If you or any friendly creatures who can hear your performance regain hit points at the end of the short rest by spending one or more Hit Dice, each of those creatures regains an extra 1{song} hit points.\nThe extra hit points increase when you reach certain levels in this class: to 1d8 at 9th level, to 1d10 at 13th level, and to 1d12 at 17th level.' },
  { level: 3, id: 'expertise', name: 'Expertise', text: 'At 3rd level, choose two of your skill proficiencies. Your proficiency bonus is doubled for any ability check you make that uses either of the chosen proficiencies.\nAt 10th level, you can choose another two skill proficiencies to gain this benefit.' },
  { level: 5, id: 'font', name: 'Font of Inspiration', text: 'Beginning when you reach 5th level, you regain all of your expended uses of Bardic Inspiration when you finish a short or long rest.' },
  { level: 6, id: 'countercharm', name: 'Countercharm', action: 'action', text: 'At 6th level, you gain the ability to use musical notes or words of power to disrupt mind-influencing effects. As an action, you can start a performance that lasts until the end of your next turn. During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed. A creature must be able to hear you to gain this benefit. The performance ends early if you are incapacitated or silenced or if you voluntarily end it (no action required).' },
  { level: 10, id: 'secrets', name: 'Magical Secrets', text: 'By 10th level, you have plundered magical knowledge from a wide spectrum of disciplines. Choose two spells from any class, including this one. A spell you choose must be of a level you can cast, as shown on the Bard table, or a cantrip.\nThe chosen spells count as bard spells for you and are included in the number in the Spells Known column of the Bard table.\nYou learn two additional spells from any class at 14th level and again at 18th level.' },
  { level: 20, id: 'superior', name: 'Superior Inspiration', text: 'At 20th level, when you roll initiative and have no uses of Bardic Inspiration left, you regain one use.' },
];
export function gains(C, level) {
  const out = BARD.filter(f => f.level === level).concat((C.future || []).filter(f => f.level === level)).map(f => f.name);
  if (inspirationDie(level) !== inspirationDie(level - 1)) out.push(`Bardic Inspiration grows to ${inspirationDie(level)}`);
  if (level > 2 && songDie(level) !== songDie(level - 1)) out.push(`Song of Rest grows to ${songDie(level)}`);
  if (prof(level) !== prof(level - 1)) out.push(`Proficiency bonus rises to ${sign(prof(level))}`);
  const now = slotsMax(level), before = slotsMax(level - 1);
  now.forEach((n, i) => { if (n > (before[i] || 0)) out.push(`${n - (before[i] || 0)} more ${ORD[i + 1]}-level spell slot${n - (before[i] || 0) > 1 ? 's' : ''}`); });
  return out;
}
export function addFeatures(C, level) {
  const add = BARD.concat(C.future || []).filter(f => f.level === level && !C.features.some(x => x.id === f.id));
  C.features.push(...structuredClone(add).map(f => ({ kind: 'Class', ...f })));
  C.future = (C.future || []).filter(f => f.level !== level);
  if (level >= 5) { const b = C.features.find(f => f.id === 'bardic'); if (b?.uses) b.uses.reset = 'short'; }
}

// Subclasses. Each names its class, so other classes can use the same format.
export const SUBCLASSES = { bard: { title: 'Bard college', level: 3 } };
const slug = t => t.toLowerCase().replace(/[^a-z]+/g, '-');
const inSubclass = f => String(f.id).startsWith('sub-');
export const subclassFeatures = sub => sub.features.map(f => ({ ...structuredClone(f), id: `sub-${slug(sub.name)}-${slug(f.name)}`, kind: 'Subclass', source: sub.source, text: f.text || '' }));
export const currentSubclass = (C, subs) => subs.find(s => s.name.toLowerCase() === String(C.subclass).trim().toLowerCase()) || null;
// Sets or changes the subclass: features up to your level now, the rest as you reach them. Features you wrote yourself stay, and count as the ones you have.
export function setSubclass(C, sub) {
  const mine = [...C.features, ...C.future].filter(f => !inSubclass(f)).map(f => slug(f.name)), old = C.features.filter(inSubclass);
  const add = subclassFeatures(sub).filter(f => !mine.includes(slug(f.name)));
  C.features = [...C.features.filter(f => !inSubclass(f)), ...add.filter(f => f.level <= C.level)];
  C.future = [...C.future.filter(f => !inSubclass(f)), ...add.filter(f => f.level > C.level)];
  old.forEach(f => { if (!C.features.some(x => x.id === f.id)) delete C.state.used[f.id]; });
  C.subclass = sub.name;
  for (const p of (sub.proficiencies || '').split(', ')) if (p && !C.proficiencies.toLowerCase().includes(p)) C.proficiencies += (C.proficiencies ? ', ' : '') + p;
}
// A rulebook opened later fills in the texts that were missing. Returns how many.
export function fillSubclass(C, subs) {
  const texts = new Map(subs.flatMap(subclassFeatures).map(f => [f.id, f]));
  return [...C.features, ...C.future].filter(f => inSubclass(f) && !f.text && texts.get(f.id)?.text).map(f => { const t = texts.get(f.id); f.text = t.text; if (t.check) f.check = true; }).length;
}
// The numbers come with the app, the texts from the rulebook file; the open rules' own text wins.
export const joinSubclasses = (known, read = []) => known.map(s => { const r = read.find(x => slug(x.name) === slug(s.name)); return { ...s, features: s.features.map(f => { const t = r?.features.find(x => slug(x.name) === slug(f.name)); return f.text || !t ? f : { ...f, text: t.text, ...(t.check ? { check: true } : {}) }; }) }; });

export function levelUp(C, L) {
  const before = hpMax(C), level = C.level + 1;
  const raise = (a, n) => { if (a) C.abilities[a] = Math.max(C.abilities[a], Math.min(20, C.abilities[a] + n)); };
  C.level = level;
  C.hpRolls += L.hp === 'roll' ? Math.min(8, Math.max(1, +L.roll || 5)) : 5;
  addFeatures(C, level);
  if (ASI_LEVELS.includes(level)) {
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

export function blankBard() {
  const C = {
    format: 'bard-sheet', name: 'New bard', subclass: '', level: 1, race: '', background: '', alignment: '', about: '', languages: 'Common', proficiencies: 'Light armor, simple weapons, hand crossbow, longsword, rapier, shortsword',
    abilities: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 }, saves: ['dex', 'cha'], skills: {}, hpRolls: 8, hpBonus: 0, speed: 30,
    armor: { name: 'Leather', base: 11, bonus: 0 }, weapons: [{ name: 'Rapier', dice: '1d8', ability: 'finesse', proficient: true, type: 'piercing', range: '5 ft.' }],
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
export const formLimit = (name, level) => name === 'Polymorph' ? level : name === 'Mass Polymorph' ? level / 2 : null;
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
  const base = blankBard(), C = { ...base, ...d, abilities: { ...base.abilities, ...d.abilities }, coins: { ...base.coins, ...d.coins }, armor: { ...base.armor, ...d.armor }, state: { ...freshState(), ...d.state } };
  const num = (o, keys) => keys.forEach(k => { o[k] = Number.isFinite(+o[k]) ? +o[k] : 0; });
  num(C, ['level', 'hpRolls', 'hpBonus', 'speed']); num(C.abilities, Object.keys(ABILITIES)); num(C.coins, ['pp', 'gp', 'ep', 'sp', 'cp']);
  num(C.armor, ['base', 'bonus']); num(C.state, ['hp', 'temp', 'hdUsed', 'inspiration', 'exhaustion', 'concDC']);
  C.level = Math.min(20, Math.max(1, Math.floor(C.level)));
  for (const k of ['saves', 'weapons', 'features', 'future', 'spells', 'items', 'story']) if (!Array.isArray(C[k])) throw new Error(`The file is damaged: "${k}" is not a list.`);
  C.spells.forEach(s => num(s, ['level']));
  C.items.forEach(i => num(i, ['qty', 'weight']));
  C.weapons.forEach(w => num(w, ['bonus']));
  C.features.forEach((f, i) => { f.id ||= 'f' + i; });
  return C;
}
