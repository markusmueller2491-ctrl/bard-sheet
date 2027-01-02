// node test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from './rules.js';
import { sheetDocx } from './docx.js';

const SRD = JSON.parse(readFileSync(new URL('./spells.json', import.meta.url), 'utf8'));
const spell = n => structuredClone(SRD.find(s => s.name === n));
const bard = level => { const C = R.newCharacter('bard'); for (let l = 2; l <= level; l++) R.levelUp(C, { hp: 'avg' }); return C; };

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
assert.deepEqual(R.slotsMax(C), [4, 3, 3, 1]);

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
const openSubs = ['College of Lore', 'Path of the Berserker', 'Life Domain', 'Circle of the Land', 'Champion', 'Way of the Open Hand', 'Oath of Devotion', 'Hunter', 'Thief', 'Draconic Bloodline', 'The Fiend', 'School of Evocation'];
assert.ok(subclasses.every(s => s.class in R.CLASSES && s.features.every(f => openSubs.includes(s.name) ? f.text : !f.text)), 'only the open subclasses have texts');
assert.equal(new Set(subclasses.map(s => s.name)).size, subclasses.length); assert.ok(Object.keys(R.CLASSES).every(k => subclasses.filter(s => s.class === k && openSubs.includes(s.name)).length === 1));
assert.ok(Object.values(R.OPTIONS).flat().every(o => o.text ? !['PHB', 'XGE', 'TCE'].includes(o.source) : o.source), 'options from the books come without a text');
const col = bard(2); R.levelUp(col, { hp: 'avg', subclass: sub('Valor') });
assert.deepEqual(col.features.filter(f => f.kind === 'Subclass').map(f => f.name), ['Bonus Proficiencies', 'Combat Inspiration']); assert.ok(R.gains(col, 6).includes('Extra Attack')); assert.ok(/martial weapons/.test(col.proficiencies));
for (let l = 4; l <= 14; l++) R.levelUp(col, { hp: 'avg' }); assert.ok(col.features.some(f => f.name === 'Battle Magic')); assert.ok(!col.future.length);
R.setSubclass(col, sub('Whispers')); assert.equal(col.features.filter(f => f.kind === 'Subclass').length, 4); assert.equal(R.fill(col, '{blades}'), '5d6'); assert.equal(col.subclass, 'College of Whispers');
const own = bard(5); own.features.push({ id: 'x1', name: 'Silver Tongue', text: 'mine' }); R.setSubclass(own, sub('Eloquence')); assert.equal(own.features.filter(f => f.name === 'Silver Tongue').length, 1, 'a feature you wrote is not doubled');
const readSubs = R.joinSubclasses(subclasses, [{ name: 'College of Eloquence', features: [{ name: 'Unsettling Words', text: 'from the book' }] }, { name: 'College of Lore', features: [{ name: 'Cutting Words', text: 'scan' }] }]);
assert.equal(R.fillSubclass(own, readSubs), 1); assert.equal(own.features.find(f => f.name === 'Unsettling Words').text, 'from the book'); assert.equal(R.fillSubclass(own, readSubs), 0); assert.ok(readSubs.find(s => s.name === 'College of Lore').features[1].text.startsWith('Also at 3rd level'));
own.weapons[0].bonus = 0; assert.deepEqual(R.readSheet(JSON.stringify(own)), own);

// Word file
const odd = R.readSheet(JSON.stringify({ ...C, name: 'Äda & <Co>\u0001', spells: [spell('Sleep')], items: [{ name: 'Lute', qty: 1, weight: 2, notes: 'old\nworn' }] }));
const bytes = sheetDocx(odd), inside = new TextDecoder().decode(bytes);
assert.equal(inside.slice(0, 2), 'PK'); assert.ok(inside.includes('Äda &amp; &lt;Co&gt;</w:t>')); assert.ok(inside.includes('Sleep') && inside.includes('old worn')); assert.ok(!/undefined|NaN|\[object/.test(inside));

// Every class
const make = (cls, level, subName) => { const c = R.newCharacter(cls), s = subclasses.find(x => x.name === subName); if (s && c.level >= R.subclassLevel(c)) R.setSubclass(c, s); for (let l = 2; l <= level; l++) R.levelUp(c, { hp: 'avg', ...(s && !c.subclass && l >= R.subclassLevel(c) ? { subclass: s } : {}) }); R.syncGranted(c, SRD); return c; };
const slotRow = (cls, level, sub) => R.slotsMax(make(cls, level, sub)).join('');
assert.deepEqual([1, 2, 5, 11, 20].map(l => slotRow('wizard', l)), ['2', '3', '432', '433321', '433332211']);
assert.deepEqual([1, 2, 3, 5, 9, 13, 17, 20].map(l => slotRow('paladin', l)), ['', '2', '3', '42', '432', '4331', '43331', '43332']);
assert.deepEqual([1, 2, 3, 7, 9, 11, 17].map(l => slotRow('warlock', l)), ['1', '2', '02', '0002', '00002', '00003', '00004']);
assert.deepEqual([2, 3, 4, 7, 13, 19].map(l => slotRow('fighter', l, 'Eldritch Knight')), ['', '2', '3', '42', '432', '4331']); assert.equal(slotRow('fighter', 20), ''); assert.equal(slotRow('barbarian', 20), '');
assert.deepEqual(Object.fromEntries(Object.keys(R.CLASSES).map(k => [k, R.hpMax(make(k, 2)) - R.hpMax(make(k, 1)) - R.abilityMod(R.newCharacter(k), 'con')])), { barbarian: 7, bard: 5, cleric: 5, druid: 5, fighter: 6, monk: 5, paladin: 6, ranger: 6, rogue: 5, sorcerer: 4, warlock: 5, wizard: 4 });
for (const s of subclasses) for (const level of [1, 3, 11, 20]) {
  const c = make(s.class, level, s.name), has = level >= R.subclassLevel(c);
  assert.equal(c.subclass, has ? s.name : ''); assert.equal(c.features.filter(f => f.kind === 'Subclass').length, has ? s.features.filter(f => f.level <= level).length : 0, `${s.name} ${level}`);
  for (const f of c.features) { assert.ok(!/[{}]|undefined|NaN/.test(R.fill(c, f.text) + R.nowOf(c, f) + R.rollOf(c, f)), `${s.name}: ${f.name}`); if (f.uses) assert.ok(R.usesMax(c, f) >= 0 && Number.isInteger(R.usesMax(c, f)), f.name); if (f.spends) assert.ok(c.features.some(x => x.id === f.spends && R.usesMax(c, x) >= (f.cost || 1)), `${f.name} spends ${f.spends}`); if (f.choose) assert.ok(R.OPTIONS[f.choose.from].filter(o => (o.level || 1) <= level).length >= R.at(f.choose.n, level), f.name); }
  assert.ok(R.gains(c, Math.min(20, level + 1)).every(g => !/[{}]|undefined|NaN/.test(g))); R.stillToChoose(c);
  const saved = JSON.parse(JSON.stringify(c)); saved.weapons.forEach(w => { w.bonus = 0; }); assert.deepEqual(R.readSheet(JSON.stringify(saved)), saved);
  const word = new TextDecoder().decode(sheetDocx(c)); assert.ok(!/undefined|NaN|\[object/.test(word), s.name);
}
// Single rules
const monk = make('monk', 11); assert.equal(R.ac(monk), 14); assert.equal(R.speed(monk), 50); assert.equal(R.usesMax(monk, monk.features.find(f => f.id === 'ki')), 11); assert.equal(R.attack(monk, monk.weapons[0]).damage, '1d8+2'); assert.equal(R.spellDC(monk), 14);
monk.state.used.ki = 5; R.shortRest(monk); assert.equal(monk.state.used.ki, undefined); assert.ok(make('monk', 14).saves.length === 6);
const barb = make('barbarian', 5); assert.equal(R.ac(barb), 13); assert.equal(R.speed(barb), 40); assert.equal(R.nowOf(barb, barb.features[0]), '+2 damage'); assert.ok(R.gains(barb, 6).includes('Rage: 4 uses')); assert.equal(make('barbarian', 20).abilities.str, 19);
const pal = make('paladin', 6); assert.equal(R.save(pal, 'str'), 2 + 2); assert.equal(R.usesMax(pal, pal.features.find(f => f.id === 'lay-on-hands')), 30); assert.equal(R.preparesMax(pal), 5); pal.features.find(f => f.id === 'style').picks = ['Defense']; assert.equal(R.ac(pal), 19);
const champ = make('fighter', 7, 'Champion'); assert.equal(R.critOn(champ), 19); assert.equal(R.jack(champ, 'str'), 2); assert.equal(R.jack(champ, 'wis'), 0); champ.features.find(f => f.id === 'style').picks = ['Archery']; assert.equal(R.attack(champ, champ.weapons[1]).hit, 1 + 3 + 2); assert.equal(R.attack(champ, champ.weapons[0]).hit, 2 + 3);
const rogue = make('rogue', 7); assert.equal(R.rollOf(rogue, rogue.features.find(f => f.id === 'sneak-attack')), '4d6');
const lock = make('warlock', 11, 'The Fiend'); R.spendSlot(lock, 5, 2); assert.equal(R.slotsLeft(lock, 5), 1); R.shortRest(lock); assert.equal(R.slotsLeft(lock, 5), 3); assert.equal(R.castLevel(lock, { level: 1 }), 5); assert.equal(R.castLevel(lock, { level: 0 }), 0);
assert.ok(R.onList(lock, spell('Fireball'))); assert.ok(!R.onList(make('warlock', 5), spell('Fireball'))); lock.spells.push(spell('True Seeing')); assert.equal(R.known(lock), 0); assert.ok(R.arcanum(lock, lock.spells[0])); lock.state.used.arcanum6 = 1; R.longRest(lock); assert.ok(!R.arcanumUsed(lock, lock.spells[0]));
const life = make('cleric', 5, 'Life Domain'); assert.equal(life.spells.filter(s => s.granted).length, 6); assert.equal(R.prepared(life), 0); assert.equal(R.preparesMax(life), 7); assert.ok(/heavy armor/.test(life.proficiencies)); assert.ok(R.stillToChoose(life).some(x => x.kind === 'prepare'));
R.setSubclass(life, subclasses.find(s => s.name === 'Light Domain')); R.syncGranted(life, SRD); assert.deepEqual(life.spells.map(s => s.name).sort(), ['Burning Hands', 'Daylight', 'Faerie Fire', 'Fireball', 'Flaming Sphere', 'Scorching Ray']);
const wiz = make('wizard', 3); wiz.spells.push(spell('Detect Magic'), { ...spell('Shield'), prepared: true }); assert.equal(R.prepared(wiz), 1); assert.ok(!R.ready(wiz, wiz.spells[0]) && R.canRitual(wiz, wiz.spells[0])); assert.equal(R.spellsKnownMax(wiz), 10);
const landed = make('druid', 5, 'Circle of the Land'); landed.features.find(f => f.name === 'Circle Spells').picks = ['Arctic']; R.syncGranted(landed, SRD); assert.deepEqual(landed.spells.map(s => s.name), ['Hold Person', 'Spike Growth', 'Sleet Storm', 'Slow']);
const drac = make('sorcerer', 4, 'Draconic Bloodline'); assert.equal(R.ac(drac), 14); assert.equal(R.hpMax(drac), 6 + 3 * 4 + 2 * 4 + 4);
assert.equal(R.spellKey('Otiluke’s Resilient Sphere'), R.spellKey('Resilient Sphere')); assert.equal(R.spellKey("Bigby's Hand"), R.spellKey('Arcane Hand')); assert.notEqual(R.spellKey('Arcane Gate'), R.spellKey('Gate'));
assert.equal(R.calc(wiz, 'level+1/2'), 2); assert.equal(R.formLimit('Wild Shape', 4), .5); assert.equal(R.formLimit('Wild Shape', 9, 'Circle of the Moon'), 3);
// A sheet from before there were other classes
const before = JSON.parse(JSON.stringify(bard(5))); delete before.class; before.features.forEach(f => { delete f.pool; delete f.now; }); const after = R.readSheet(JSON.stringify(before)); assert.equal(after.class, 'bard'); assert.ok(after.features.find(f => f.id === 'bardic').pool);
console.log('all passed');
