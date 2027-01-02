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

assert.deepEqual(R.withMissing([{ name: 'A', text: 'book' }], [{ name: 'A' }, { name: 'B' }], x => x.name), [{ name: 'A', text: 'book' }, { name: 'B' }], 'what the scan missed stays in the list');

// Beast forms
const beasts = JSON.parse(readFileSync(new URL('./tools/open-beasts.json', import.meta.url), 'utf8'));
assert.equal(R.crValue('1/4'), .25); assert.equal(R.formLimit('Mass Polymorph', 7), 3.5); assert.equal(R.formLimit('Sleep', 7), null);
assert.equal(R.formsUpTo(beasts, 7)[0].name, 'Giant Ape'); assert.equal(R.formsUpTo(beasts, 8)[0].name, 'Tyrannosaurus Rex'); assert.ok(R.formsUpTo(beasts, 0).every(b => b.cr === '0'));
assert.equal(R.readBook(JSON.stringify({ format: 'bard-rulebook', spells: [], feats: [], beasts })).beasts.length, beasts.length);
for (const b of beasts) { const [, n, d, m] = b.dice.replace(/ /g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/); assert.equal(Math.max(1, Math.floor(n * (+d + 1) / 2 + +(m || 0))), b.hp, b.name); }

// Every level can be reached, and gains are listed
for (let l = 1; l < 20; l++) assert.ok(Array.isArray(R.gains(bard(l))));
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
assert.equal(new Set(subclasses.map(s => s.name)).size, subclasses.length); assert.ok(Object.entries(R.CLASSES).every(([k, c]) => subclasses.filter(s => s.class === k && openSubs.includes(s.name)).length === (c.source ? 0 : 1)));
assert.ok(Object.values(R.CLASSES).every(c => c.features.every(f => c.source ? !f.text : f.text)), 'a class from a book comes without texts');
assert.ok(Object.values(R.OPTIONS).flat().every(o => o.text ? !['PHB', 'XGE', 'TCE'].includes(o.source) : o.source), 'options from the books come without a text');
const col = bard(2); R.levelUp(col, { hp: 'avg', subclass: sub('Valor') });
assert.deepEqual(col.features.filter(f => f.kind === 'Subclass').map(f => f.name), ['Bonus Proficiencies', 'Combat Inspiration']); assert.ok(/martial weapons/.test(col.proficiencies));
for (let l = 4; l <= 14; l++) { if (l === 6) assert.ok(R.gains(col).includes('Extra Attack')); R.levelUp(col, { hp: 'avg' }); } assert.ok(col.features.some(f => f.name === 'Battle Magic')); assert.ok(!col.future.length);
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
const slotRow = (cls, level, sub) => R.classSlots(make(cls, level, sub)).join('');
assert.deepEqual([1, 2, 5, 11, 20].map(l => slotRow('wizard', l)), ['2', '3', '432', '433321', '433332211']);
assert.deepEqual([1, 2, 3, 5, 9, 13, 17, 20].map(l => slotRow('paladin', l)), ['', '2', '3', '42', '432', '4331', '43331', '43332']);
assert.deepEqual([1, 2, 3, 7, 9, 11, 17].map(l => slotRow('warlock', l)), ['1', '2', '02', '0002', '00002', '00003', '00004']);
assert.deepEqual([2, 3, 4, 7, 13, 19].map(l => slotRow('fighter', l, 'Eldritch Knight')), ['', '2', '3', '42', '432', '4331']); assert.equal(slotRow('fighter', 20), ''); assert.equal(slotRow('barbarian', 20), '');
assert.deepEqual(Object.fromEntries(Object.keys(R.CLASSES).map(k => [k, R.hpMax(make(k, 2)) - R.hpMax(make(k, 1)) - R.abilityMod(R.newCharacter(k), 'con')])), { barbarian: 7, bard: 5, cleric: 5, druid: 5, fighter: 6, monk: 5, paladin: 6, ranger: 6, rogue: 5, sorcerer: 4, warlock: 5, wizard: 4, artificer: 5 });
assert.deepEqual([1, 2, 3, 5, 9, 17, 20].map(l => slotRow('artificer', l)), ['2', '2', '3', '42', '432', '43331', '43332']);
for (const s of subclasses) for (const level of [1, 3, 11, 20]) {
  const c = make(s.class, level, s.name), has = level >= R.subclassLevel(c);
  assert.equal(c.subclass, has ? s.name : ''); assert.equal(c.features.filter(f => f.kind === 'Subclass').length, has ? s.features.filter(f => f.level <= level).length : 0, `${s.name} ${level}`);
  for (const f of c.features) { assert.ok(!/[{}]|undefined|NaN/.test(R.fill(c, f.text) + R.nowOf(c, f) + R.rollOf(c, f)), `${s.name}: ${f.name}`); if (f.uses) assert.ok(R.usesMax(c, f) >= 0 && Number.isInteger(R.usesMax(c, f)), f.name); if (f.spends) assert.ok(c.features.some(x => x.id === f.spends && R.usesMax(c, x) >= (f.cost || 1)), `${f.name} spends ${f.spends}`); if (f.choose) assert.ok(R.OPTIONS[f.choose.from].filter(o => (o.level || 1) <= level).length >= R.at(f.choose.n, level), f.name); }
  if (level < 20) assert.ok(R.gains(c).every(g => !/[{}]|undefined|NaN/.test(g))); R.stillToChoose(c);
  const saved = JSON.parse(JSON.stringify(c)); saved.weapons.forEach(w => { w.bonus = 0; }); assert.deepEqual(R.readSheet(JSON.stringify(saved)), saved);
  const word = new TextDecoder().decode(sheetDocx(c)); assert.ok(!/undefined|NaN|\[object/.test(word), s.name);
}
// Single rules
const monk = make('monk', 11); assert.equal(R.ac(monk), 14); assert.equal(R.speed(monk), 50); assert.equal(R.usesMax(monk, monk.features.find(f => f.id === 'ki')), 11); assert.equal(R.attack(monk, monk.weapons[0]).damage, '1d8+2'); assert.equal(R.spellDC(monk), 14);
monk.state.used.ki = 5; R.shortRest(monk); assert.equal(monk.state.used.ki, undefined); assert.ok(make('monk', 14).saves.length === 6);
const barb = make('barbarian', 5); assert.equal(R.ac(barb), 13); assert.equal(R.speed(barb), 40); assert.equal(R.nowOf(barb, barb.features[0]), '+2 damage'); assert.ok(R.gains(barb).includes('Rage: 4 uses')); assert.equal(make('barbarian', 20).abilities.str, 19);
const pal = make('paladin', 6); assert.equal(R.save(pal, 'str'), 2 + 2); assert.equal(R.usesMax(pal, pal.features.find(f => f.id === 'lay-on-hands')), 30); assert.equal(R.preparesMax(pal), 5); pal.features.find(f => f.id === 'style').picks = ['Defense']; assert.equal(R.ac(pal), 19);
const champ = make('fighter', 7, 'Champion'); assert.equal(R.critOn(champ), 19); assert.equal(R.jack(champ, 'str'), 2); assert.equal(R.jack(champ, 'wis'), 0); champ.features.find(f => f.id === 'style').picks = ['Archery']; assert.equal(R.attack(champ, champ.weapons[1]).hit, 1 + 3 + 2); assert.equal(R.attack(champ, champ.weapons[0]).hit, 2 + 3);
const rogue = make('rogue', 7); assert.equal(R.rollOf(rogue, rogue.features.find(f => f.id === 'sneak-attack')), '4d6');
const lock = make('warlock', 11, 'The Fiend'); R.spendPact(lock, 2); assert.equal(R.pactLeft(lock), 1); R.shortRest(lock); assert.deepEqual(R.pact(lock), { n: 3, level: 5 }); assert.equal(R.pactLeft(lock), 3); assert.deepEqual(R.slotsMax(lock), []); assert.equal(R.castWith(lock, { level: 1 }), 'p'); assert.equal(R.castWith(lock, { level: 0 }), 0);
assert.ok(R.onList(lock, spell('Fireball'))); assert.ok(!R.onList(make('warlock', 5), spell('Fireball'))); lock.spells.push(spell('True Seeing')); assert.equal(R.known(lock), 0); assert.ok(R.arcanum(lock, lock.spells[0])); lock.state.used.arcanum6 = 1; R.longRest(lock); assert.ok(!R.arcanumUsed(lock, lock.spells[0]));
const life = make('cleric', 5, 'Life Domain'); assert.equal(life.spells.filter(s => s.granted).length, 6); assert.equal(R.prepared(life), 0); assert.equal(R.preparesMax(life), 7); assert.ok(/heavy armor/.test(life.proficiencies)); assert.ok(R.stillToChoose(life).some(x => x.kind === 'prepare'));
R.setSubclass(life, subclasses.find(s => s.name === 'Light Domain')); R.syncGranted(life, SRD); assert.deepEqual(life.spells.map(s => s.name).sort(), ['Burning Hands', 'Daylight', 'Faerie Fire', 'Fireball', 'Flaming Sphere', 'Scorching Ray']);
const wiz = make('wizard', 3); wiz.spells.push(spell('Detect Magic'), { ...spell('Shield'), prepared: true }); assert.equal(R.prepared(wiz), 1); assert.ok(!R.ready(wiz, wiz.spells[0]) && R.canRitual(wiz, wiz.spells[0])); assert.equal(R.spellsKnownMax(wiz), 10);
const landed = make('druid', 5, 'Circle of the Land'); landed.features.find(f => f.name === 'Circle Spells').picks = ['Arctic']; R.syncGranted(landed, SRD); assert.deepEqual(landed.spells.map(s => s.name), ['Hold Person', 'Spike Growth', 'Sleet Storm', 'Slow']);
const drac = make('sorcerer', 4, 'Draconic Bloodline'); assert.equal(R.ac(drac), 14); assert.equal(R.hpMax(drac), 6 + 3 * 4 + 2 * 4 + 4); const d1 = R.newCharacter('sorcerer'); R.setSubclass(d1, subclasses.find(s => s.name === 'Draconic Bloodline')); assert.equal(d1.state.hp, R.hpMax(d1)); assert.equal(drac.state.hp, R.hpMax(drac));
assert.equal(R.spellKey('Otiluke’s Resilient Sphere'), R.spellKey('Resilient Sphere')); assert.equal(R.spellKey("Bigby's Hand"), R.spellKey('Arcane Hand')); assert.notEqual(R.spellKey('Arcane Gate'), R.spellKey('Gate'));
assert.equal(R.calc(wiz, 'level+1/2'), 2); assert.equal(R.formLimit('Wild Shape', 4), .5); assert.equal(R.formLimit('Wild Shape', 9, 'Circle of the Moon'), 3);
// A sheet from before there were other classes
const before = JSON.parse(JSON.stringify(bard(5))); delete before.class; before.features.forEach(f => { delete f.pool; delete f.now; }); const after = R.readSheet(JSON.stringify(before)); assert.equal(after.class, 'bard'); assert.ok(after.features.find(f => f.id === 'bardic').pool);
const oldLock = JSON.parse(JSON.stringify(make('warlock', 5))); delete oldLock.state.pactUsed; oldLock.state.slotsUsed = [0, 0, 1]; assert.equal(R.pactLeft(R.readSheet(JSON.stringify(oldLock))), 1);

// More than one class. path: 'fighter 5, wizard 3, fighter 1', in the order the levels are taken
const mix = (path, subs = {}, abilities = {}) => {
  let c; for (const [, cls, n] of path.matchAll(/(\w+) (\d+)/g)) for (let i = 0; i < +n; i++) {
    if (!c) { c = R.newCharacter(cls); Object.assign(c.abilities, abilities); } else R.levelUp(c, { hp: 'avg', cls });
    const s = subclasses.find(x => x.name === subs[cls]); if (s && !R.as(c, cls).subclass && R.as(c, cls).level >= R.CLASSES[cls].sub.level) R.setSubclass(c, s);
  } R.syncGranted(c, SRD); return c; };
const row = (...a) => R.slotsMax(mix(...a)).join('');
// The example in the rules: a ranger 4, wizard 3 has the slots of a 5th-level caster
assert.equal(row('ranger 4, wizard 3'), '432'); assert.equal(row('wizard 3, ranger 4'), '432');
assert.equal(row('wizard 3, ranger 1'), '42', 'a ranger of level 1 does not cast'); assert.equal(row('paladin 3, fighter 6'), '3', 'a single casting class keeps its own table'); assert.equal(row('paladin 5, ranger 5'), '43');
assert.equal(row('fighter 7, wizard 1', { fighter: 'Eldritch Knight' }), '42'); assert.equal(row('artificer 3, wizard 1'), '42', 'an artificer rounds up'); assert.equal(row('bard 10, cleric 10'), '433332211');
const wl = mix('warlock 3, sorcerer 3'); assert.deepEqual([R.slotsMax(wl), R.pact(wl)], [[4, 2], { n: 2, level: 2 }]);
wl.spells.push({ ...spell('Hold Person'), cls: 'warlock' }, { ...spell('Misty Step'), cls: 'sorcerer' }); assert.deepEqual(wl.spells.map(s => R.castWith(wl, s)), ['p', 2]); assert.equal(R.castWith(wl, { level: 3 }), null);
R.spendPact(wl, 2); R.spendSlot(wl, 1, 1); assert.equal(R.castWith(wl, wl.spells[0]), 2); R.shortRest(wl); assert.deepEqual([R.pactLeft(wl), R.slotsLeft(wl, 1)], [2, 3]); R.longRest(wl); assert.equal(R.slotsLeft(wl, 1), 4);
// Hit points, hit dice, proficiency bonus
const fw = mix('fighter 5, wizard 3', {}, { con: 14, int: 16, str: 16 }); assert.equal(fw.level, 8); assert.equal(R.hpMax(fw), 10 + 4 * 6 + 3 * 4 + 8 * 2); assert.equal(R.save(fw, 'str'), 3 + 3); assert.ok(!fw.saves.includes('int'), 'no saving throws from a second class');
assert.deepEqual(R.hitDice(fw), [{ die: 10, max: 5, used: 0 }, { die: 6, max: 3, used: 0 }]); R.useHitDice(fw, 10, 5); R.useHitDice(fw, 6, 9); assert.deepEqual(R.hitDice(fw).map(d => d.used), [5, 3]); fw.state.hp = 1; assert.equal(R.spendHitDie(fw, 4, 6), 0);
R.longRest(fw); assert.deepEqual(R.hitDice(fw).map(d => d.used), [1, 3], 'half of all hit dice, the biggest first'); assert.equal(R.spendHitDie(fw, 4, 10), 6);
// Each class by its own level, cantrips and proficiency by the character's
assert.equal(R.nowOf(mix('rogue 3, bard 4'), R.newCharacter('rogue').features.find(f => f.id === 'sneak-attack')), '2d6'); assert.equal(R.cantripsMax(R.as(fw, 'wizard')), 3); assert.equal(R.spellsKnownMax(R.as(fw, 'wizard')), 10); assert.equal(R.preparesMax(R.as(fw, 'wizard')), 6);
assert.equal(R.spellDice(fw, { level: 0, text: 'takes 1d10 fire damage. Increases when you reach 5th level (2d10).' }).dice, '2d10'); assert.equal(R.jack(mix('fighter 1, bard 1'), 'str'), 0); assert.equal(R.jack(mix('fighter 3, bard 2'), 'str'), 1);
const tough = mix('sorcerer 3, fighter 3', { sorcerer: 'Draconic Bloodline' }), plainHp = mix('sorcerer 3, fighter 3'); assert.equal(R.hpMax(tough) - R.hpMax(plainHp), 3, 'one per level of sorcerer'); tough.features.push({ id: 'x', kind: 'Feat', name: 'Tough', fx: { hp: 2 } }); assert.equal(R.hpMax(tough) - R.hpMax(plainHp), 3 + 12);
// Spells go with a class
const bc = mix('bard 3, cleric 3', { cleric: 'Life Domain' }, { cha: 16, wis: 14 }); bc.spells.push({ ...spell('Healing Word'), cls: 'bard' }, { ...spell('Guiding Bolt'), cls: 'cleric' }); const at = n => bc.spells.find(s => s.name === n);
assert.deepEqual([R.spellDC(bc, at('Healing Word')), R.spellDC(bc, at('Guiding Bolt')), R.spellDC(bc, at('Bless'))], [14, 13, 13]); assert.deepEqual([R.ready(bc, at('Healing Word')), R.ready(bc, at('Guiding Bolt')), R.ready(bc, at('Bless'))], [true, false, true]);
assert.deepEqual([R.known(R.as(bc, 'bard')), R.prepared(R.as(bc, 'cleric'))], [1, 0]); at('Guiding Bolt').prepared = true; assert.equal(R.prepared(R.as(bc, 'cleric')), 1); assert.ok(/medium armor/.test(bc.proficiencies));
const first = bard(2); first.spells.push(spell('Sleep')); R.levelUp(first, { hp: 'avg', cls: 'wizard', skills: [], picks: [spell('Shield')], cantrips: [spell('Light')] }); assert.deepEqual(first.spells.map(s => s.cls), ['bard', 'wizard', 'wizard']); assert.equal(R.known(R.as(first, 'wizard')), 1);
// Channel Divinity is one pool, Unarmored Defense comes once, subclasses stay apart
const cp = mix('paladin 3, cleric 2', { paladin: 'Oath of Devotion', cleric: 'Life Domain' }); assert.equal(cp.features.filter(f => R.base(f.id) === 'channel').length, 2); assert.equal(new Set(cp.features.filter(f => f.spends === 'channel' || R.base(f.id) === 'channel').map(f => R.poolOf(cp, f))).size, 1); assert.equal(R.usesMax(cp, R.poolOf(cp, cp.features.find(f => f.name === 'Turn Undead'))), 1);
assert.equal(R.usesMax(mix('paladin 3, cleric 6'), cp.features.find(f => f.id === 'channel')), 2); assert.equal(new Set(cp.features.map(f => f.id)).size, cp.features.length);
const mb = mix('monk 2, barbarian 2'); assert.equal(mb.features.filter(f => f.name === 'Unarmored Defense').length, 1); assert.equal(mb.armor.add, 'wis'); assert.equal(R.attack(mb, mb.weapons[0]).damage.slice(0, 3), '1d4');
assert.deepEqual([R.as(cp, 'paladin').subclass, R.as(cp, 'cleric').subclass], ['Oath of Devotion', 'Life Domain']); R.setSubclass(cp, subclasses.find(s => s.name === 'War Domain')); assert.ok(cp.features.some(f => f.name === 'Sacred Weapon')); assert.ok(!cp.features.some(f => f.name === 'Disciple of Life'));
assert.deepEqual([R.groupOf(cp, cp.features.find(f => f.name === 'Sacred Weapon')), R.groupOf(cp, cp.features.find(f => f.name === 'Turn Undead')), R.groupOf(cp, { id: 'x', kind: 'Feat' })], ['Paladin: Oath of Devotion', 'Cleric', 'Feat']);
// What it takes to add a class
const clerk = R.newCharacter('cleric'); assert.deepEqual(R.shortFor(clerk, 'wizard'), ['wizard']); clerk.abilities.wis = 12; clerk.abilities.int = 13; assert.deepEqual(R.shortFor(clerk, 'wizard'), ['cleric']); assert.equal(R.needsText('fighter'), 'Strength 13 or Dexterity 13'.replace(' 13 or', ' or')); assert.equal(R.needsText('monk'), 'Dexterity 13 and Wisdom 13');
assert.ok(R.gains(clerk, 'rogue').some(g => /thieves/.test(g))); assert.ok(R.gains(mix('fighter 5, bard 4'), 'bard').some(g => /Bardic Inspiration: d8/.test(g)));
// Every pair of classes: levels up to 20, saves, opens and exports
for (const a of Object.keys(R.CLASSES)) for (const b of Object.keys(R.CLASSES)) if (a !== b) {
  const pick = k => subclasses.filter(s => s.class === k).at(-1).name, c = mix(`${a} 6, ${b} 7, ${a} 4, ${b} 3`, { [a]: pick(a), [b]: pick(b) }), name = `${a} and ${b}`;
  assert.equal(c.level, 20, name); assert.deepEqual(R.classesOf(c).map(x => x.level), [10, 10], name); assert.equal(new Set(c.features.map(f => f.id)).size, c.features.length, name); assert.equal(R.slotsMax(c).length <= 9, true);
  for (const f of c.features) { assert.ok(!/[{}]|undefined|NaN/.test(R.textOf(c, f) + R.nowOf(c, f) + R.rollOf(c, f)), `${name}: ${f.name}`); if (f.spends) assert.ok(R.usesMax(c, R.poolOf(c, f)) >= 1, `${name}: ${f.name}`); }
  R.stillToChoose(c); c.weapons.forEach(w => { w.bonus = 0; }); assert.deepEqual(R.readSheet(JSON.stringify(c)), JSON.parse(JSON.stringify(c)), name); assert.ok(!/undefined|NaN|\[object/.test(new TextDecoder().decode(sheetDocx(c))), name);
}
const broken = JSON.parse(JSON.stringify(fw)); broken.also = [{ class: 'wizard', level: 99 }, { class: 'wizard', level: 1 }, { class: 'x', level: 1 }, null]; assert.deepEqual(R.readSheet(JSON.stringify(broken)).also, [{ class: 'wizard', level: 7, subclass: '' }]);
// The artificer's texts come from the rulebook file
const art = make('artificer', 3, 'Armorer'); R.readClassTexts([{ class: 'artificer', name: 'Artificer', features: [{ name: 'Infuse Item', text: 'from the book' }] }]); assert.equal(R.fillSubclass(art, subclasses), 1); assert.equal(art.features.find(f => f.id === 'infuse-item').text, 'from the book'); R.readClassTexts(); assert.ok(R.onList(art, { name: 'x', classes: ['artificer'] }));
console.log('all passed');
