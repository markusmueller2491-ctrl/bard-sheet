// node test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from './rules.js';
import { sheetDocx } from './docx.js';

const SRD = JSON.parse(readFileSync(new URL('./spells.json', import.meta.url), 'utf8'));
const spell = n => structuredClone(SRD.find(s => s.name === n));
const bard = level => { const C = R.blankBard(); for (let l = 2; l <= level; l++) R.levelUp(C, { hp: 'avg' }); return C; };

// Derived numbers
let C = bard(7);
Object.assign(C.abilities, { dex: 16, con: 14, cha: 18, int: 9 });
C.skills = { persuasion: 2, arcana: 1 };
C.state.hp = R.hpMax(C);
assert.equal(R.hpMax(C), 8 + 6 * 5 + 14);
assert.equal(R.skill(C, 'persuasion'), 10);
assert.equal(R.skill(C, 'arcana'), 2);
assert.equal(R.skill(C, 'history'), 0, 'half proficiency');
assert.equal(R.initiative(C), 4);
assert.equal(R.spellDC(C), 15);
assert.deepEqual(R.attack(C, { ability: 'finesse', dice: '1d8', proficient: true }), { hit: 6, damage: '1d8+3' });
assert.equal(R.attack(C, { ability: 'str', dice: '1', proficient: true }).damage, '0', 'unarmed with a low Strength');
assert.deepEqual(R.slotsMax(7), [4, 3, 3, 1]);

// Dice
assert.equal(R.rollDice('2d6+3', { die: () => 4 }).total, 11);
assert.equal(R.rollDice('2d6+3', { die: () => 4, crit: true }).total, 19, 'a critical doubles dice, not the bonus');
assert.equal(R.rollDice('1d4-1', { die: () => 1 }).total, 0);
const seq = (...n) => () => n.shift();
assert.equal(R.rollD20(5, { mode: 1, die: seq(3, 17) }).total, 22);
assert.equal(R.rollD20(5, { mode: -1, die: seq(3, 17) }).total, 8);
assert.equal(R.rollD20(10, { min: 10, die: seq(4) }).total, 20);

// Spells
assert.equal(R.spellDice(C, spell('Healing Word')).dice, '1d4+4');
assert.equal(R.spellDice(C, spell('Healing Word'), 3).dice, '3d4+4');
assert.equal(R.spellDice(C, spell('Vicious Mockery')).dice, '2d4');
assert.equal(R.spellDice(C, spell('Sleep'), 2).dice, '7d8');
assert.equal(R.spellSave(spell('Vicious Mockery')), 'WIS');

// Damage, concentration, death
C.state.conc = 'Invisibility'; C.state.temp = 5;
R.damage(C, 30);
assert.deepEqual([C.state.temp, C.state.hp, C.state.concDC], [0, 27, 15]);
R.damage(C, 27);
assert.deepEqual([C.state.hp, C.state.conc, C.state.death.f], [0, null, 0]);
R.damage(C, 1); assert.equal(C.state.death.f, 1);
R.deathSave(C, 1); assert.equal(C.state.death.f, 3);
R.heal(C, 4); assert.deepEqual([C.state.hp, C.state.death.f], [4, 0]);
const D = bard(1); R.damage(D, 99); assert.equal(D.state.death.f, 3, 'massive damage');

// Rests
C.state.hdUsed = 5; C.state.used.bardic = 3;
R.spendSlot(C, 3, 1); R.spendSlot(C, 3, 9); assert.equal(R.slotsLeft(C, 3), 0);
R.shortRest(C); assert.equal(C.state.used.bardic, undefined, 'Font of Inspiration'); assert.equal(R.slotsLeft(C, 3), 0);
assert.equal(R.spendHitDie(C, 6), 8); assert.equal(C.state.hdUsed, 6);
R.longRest(C); assert.deepEqual([C.state.hp, C.state.hdUsed, R.slotsLeft(C, 3)], [R.hpMax(C), 3, 3]);

// Level 8
C.abilities.con = 15; const hp = R.hpMax(C); C.state.hp = hp - 10;
R.levelUp(C, { hp: 'roll', roll: 7, asi: 'split', a: 'con', b: 'cha', picks: [spell('Polymorph')] });
assert.equal(C.level, 8);
assert.equal(R.hpMax(C), hp + 7 + 2 + 8, 'a higher Constitution counts for every level');
assert.equal(C.state.hp, R.hpMax(C) - 10);
assert.equal(C.abilities.cha, 19); assert.equal(R.slotsLeft(C, 4), 2); assert.equal(R.known(C), 1);
C.abilities.cha = 20; R.levelUp(C, { hp: 'avg' }); R.levelUp(C, { hp: 'avg', expertise: ['stealth'] });
assert.equal(C.skills.stealth, 2); assert.equal(C.abilities.cha, 20);
assert.equal(R.fill(C, '{bi} {song}'), 'd10 d8'); assert.ok(C.features.some(f => f.id === 'secrets'));

// Feats: fixed bonuses count, and leave with the feat
const { feats } = JSON.parse(readFileSync(new URL('./more.json', import.meta.url), 'utf8'));
const take = (n, ab = '') => { const c = bard(7), f = feats.find(x => x.name === n); R.levelUp(c, { hp: 'avg', asi: 'feat', feat: n, featText: 'x', featInfo: f, featAb: ab }); return c; };
const none = bard(8);
assert.equal(R.hpMax(take('Tough')), R.hpMax(none) + 16); assert.equal(R.initiative(take('Alert')), R.initiative(none) + 5); assert.equal(R.speed(take('Mobile')), 40);
assert.equal(R.passive(take('Observant'), 'perception'), R.passive(none, 'perception') + 5);
const con = take('Resilient', 'con'); assert.equal(con.abilities.con, 14); assert.equal(R.save(con, 'con'), 5);
assert.equal(R.usesMax(con, take('Lucky').features.at(-1)), 3);
assert.equal(R.meets(none, feats.find(f => f.name === 'Ritual Caster').needs), false); assert.equal(R.meets(none, feats.find(f => f.name === 'Inspiring Leader').needs), true);
assert.equal(R.spellDice(none, { level: 0, text: 'takes 1d6 thunder damage. The damage increases when you reach 5th level (2d6).' }).dice, '2d6'); assert.equal(R.spellDice(none, { level: 2, text: 'takes 4d4 slashing damage.\nAt Higher Levels. the damage increases by 2d4 for each slot level above 2nd.' }, 4).dice, '8d4');
assert.ok(feats.every(f => !f.text), 'no feat texts in the public files');

// Rulebook file
assert.equal(R.readBook(JSON.stringify(C)), null); assert.throws(() => R.readBook('{"format":"bard-rulebook","spells":1}'));
assert.deepEqual(R.readBook('{"format":"bard-rulebook","spells":[{"name":"A","level":"3","text":"t"},{}],"feats":[{"name":"B","raises":["cha","x"]}]}'), { format: 'bard-rulebook', spells: [{ name: 'A', text: 't', level: 3, conc: false, ritual: false, classes: [] }], feats: [{ name: 'B', raises: ['cha'] }], beasts: [], subclasses: [] });

// Beast forms
const beasts = JSON.parse(readFileSync(new URL('./tools/open-beasts.json', import.meta.url), 'utf8'));
assert.equal(R.crValue('1/4'), .25); assert.equal(R.formLimit('Mass Polymorph', 7), 3.5); assert.equal(R.formLimit('Sleep', 7), null);
assert.equal(R.formsUpTo(beasts, 7)[0].name, 'Giant Ape'); assert.equal(R.formsUpTo(beasts, 8)[0].name, 'Tyrannosaurus Rex'); assert.ok(R.formsUpTo(beasts, 0).every(b => b.cr === '0'));
assert.equal(R.readBook(JSON.stringify({ format: 'bard-rulebook', spells: [], feats: [], beasts })).beasts.length, beasts.length);
for (const b of beasts) { const [, n, d, m] = b.dice.replace(/ /g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/); assert.equal(Math.max(1, Math.floor(n * (+d + 1) / 2 + +(m || 0))), b.hp, b.name); }

// Every level can be reached, and gains are listed
for (let l = 2; l <= 20; l++) assert.ok(Array.isArray(R.gains(C, l)));
assert.equal(bard(20).level, 20);

// Files
C.weapons[0].bonus = 0;
assert.deepEqual(R.readSheet(JSON.stringify(C)), C, 'a saved copy opens unchanged');
assert.throws(() => R.readSheet('{"a":1}')); assert.throws(() => R.readSheet('{"format":"bard-sheet","abilities":{},"spells":"x"}'));
assert.equal(R.readSheet('{"format":"bard-sheet","abilities":{"str":"<b>"}}').abilities.str, 0);

// Browse
const browse = JSON.parse(readFileSync(new URL('./browse.json', import.meta.url), 'utf8'));
for (const e of [...browse.rules, ...browse.gear, ...browse.magic]) { assert.ok(e.name, 'every entry has a name'); const html = R.markup(e.text); assert.ok(!/\*\*|^#|<[pt]d?>\|/m.test(html), `leftover markup in ${e.name}`); }
assert.equal(R.markup('#### A\n**b** *c* <i>\n- x\n- y\n\n| h |\n|---|\n| 1 |'), '<h4>A</h4><p><b>b</b> <em>c</em> &#60;i&#62;</p><ul><li>x</li><li>y</li></ul><div class="wide"><table><tr><th>h</th></tr><tr><td>1</td></tr></table></div>');
const entries = browse.rules.map(r => ({ name: r.name, find: r.text }));
assert.equal(R.search(entries, 'cover')[0].name, 'Cover'); assert.ok(R.search(entries, 'grappled').some(e => e.name === 'Melee Attacks')); assert.equal(R.search(entries, '').length, entries.length); assert.equal(R.search(entries, 'xyzzy').length, 0);
assert.equal(browse.gear.find(g => g.name === 'Rapier').facts, '1d8 piercing, finesse');

// Subclasses
const { subclasses } = JSON.parse(readFileSync(new URL('./more.json', import.meta.url), 'utf8')), sub = n => subclasses.find(s => s.name === 'College of ' + n);
assert.ok(subclasses.every(s => s.class in R.SUBCLASSES && (s.name === 'College of Lore' || s.features.every(f => !f.text))), 'only the open college has texts');
const col = bard(2); R.levelUp(col, { hp: 'avg', subclass: sub('Valor') });
assert.deepEqual(col.features.filter(f => f.kind === 'Subclass').map(f => f.name), ['Bonus Proficiencies', 'Combat Inspiration']); assert.ok(R.gains(col, 6).includes('Extra Attack')); assert.ok(/martial weapons/.test(col.proficiencies));
for (let l = 4; l <= 14; l++) R.levelUp(col, { hp: 'avg' }); assert.ok(col.features.some(f => f.name === 'Battle Magic')); assert.ok(!col.future.length);
R.setSubclass(col, sub('Whispers')); assert.equal(col.features.filter(f => f.kind === 'Subclass').length, 4); assert.equal(R.fill(col, '{blades}'), '5d6'); assert.equal(col.subclass, 'College of Whispers');
const own = bard(5); own.features.push({ id: 'x1', name: 'Silver Tongue', text: 'mine' }); R.setSubclass(own, sub('Eloquence')); assert.equal(own.features.filter(f => f.name === 'Silver Tongue').length, 1, 'a feature you wrote is not doubled');
const readSubs = R.joinSubclasses(subclasses, [{ name: 'College of Eloquence', features: [{ name: 'Unsettling Words', text: 'from the book' }] }, { name: 'College of Lore', features: [{ name: 'Cutting Words', text: 'scan' }] }]);
assert.equal(R.fillSubclass(own, readSubs), 1); assert.equal(own.features.find(f => f.name === 'Unsettling Words').text, 'from the book'); assert.equal(R.fillSubclass(own, readSubs), 0); assert.ok(readSubs[0].features[1].text.startsWith('Also at 3rd level'));
own.weapons[0].bonus = 0; assert.deepEqual(R.readSheet(JSON.stringify(own)), own);

// Word file
const odd = R.readSheet(JSON.stringify({ ...C, name: 'Äda & <Co>\u0001', spells: [spell('Sleep')], items: [{ name: 'Lute', qty: 1, weight: 2, notes: 'old\nworn' }] }));
const bytes = sheetDocx(odd), inside = new TextDecoder().decode(bytes);
assert.equal(inside.slice(0, 2), 'PK'); assert.ok(inside.includes('Äda &amp; &lt;Co&gt;</w:t>')); assert.ok(inside.includes('Sleep') && inside.includes('old worn')); assert.ok(!/undefined|NaN|\[object/.test(inside));
console.log('all passed');
