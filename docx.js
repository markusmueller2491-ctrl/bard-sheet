// The character sheet as a Word file, which Google Docs, Word and Pages all open. Pure functions: no DOM, so test.mjs can run them in Node.
import * as R from './rules.js';

const x = v => String(v ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const run = (t, bold) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
// A paragraph is a text, or a list of pieces where ['text'] is bold.
const p = (t, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${(Array.isArray(t) ? t : [t]).map(s => Array.isArray(s) ? run(s[0], true) : run(s)).join('')}</w:p>`;
const text = t => String(t || '').split(/\n+/).filter(l => l.trim()).map(l => p(l)).join('');
const WIDTH = 9638; // A4 with margins of 2 cm, in twentieths of a point
function table(rows, widths, { head = true, style = 'Cell' } = {}) {
  const sum = widths.reduce((a, b) => a + b, 0), w = widths.map(n => Math.round(n / sum * WIDTH));
  return `<w:tbl><w:tblPr><w:tblStyle w:val="Lines"/><w:tblW w:w="${WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map(n => `<w:gridCol w:w="${n}"/>`).join('')}</w:tblGrid>${rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/>${head && !i ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((c, k) => `<w:tc><w:tcPr><w:tcW w:w="${w[k]}" w:type="dxa"/></w:tcPr>${p(head && !i ? [[c]] : c, style)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${p('', 'Gap')}`;
}

function body(C) {
  const out = [], add = (...s) => out.push(...s), h = (t, n = 1) => add(p(t, 'Heading' + n)), list = (...a) => a.filter(Boolean).join(', ');
  const byLevel = (a, b) => a.level - b.level || a.name.localeCompare(b.name);
  add(p(C.name, 'Title'), p(list(R.multi(C) ? `Level ${C.level}: ${R.classLine(C)}` : `Level ${C.level} ${R.classOf(C).name.toLowerCase()}`, ...R.classesOf(C).map(x => x.subclass), C.race, C.background, C.alignment), 'Subtitle'));

  const ab = Object.entries(R.ABILITIES);
  add(table([ab.map(a => a[1]), ab.map(([a]) => [[R.sign(R.abilityMod(C, a))], ` (${C.abilities[a]})`]), ab.map(([a]) => C.saves.includes(a) ? [[`Save ${R.sign(R.save(C, a))}`]] : `Save ${R.sign(R.save(C, a))}`)], ab.map(() => 1), { style: 'Center' }));
  const facts = [['Armor class', R.ac(C)], ['Hit points', `${C.state.hp} of ${R.hpMax(C)}`], ['Hit dice', R.hitDice(C).map(d => `${d.max - d.used} of ${d.max}d${d.die}`).join(', ')], ['Initiative', R.sign(R.initiative(C))], ['Speed', `${R.speed(C)} ft.`], ['Proficiency', R.sign(R.prof(C.level))],
    ...(R.casters(C).length > 1 ? R.casters(C).flatMap(V => [[`${R.classOf(V).name} spell save DC`, R.spellDC(V)], [`${R.classOf(V).name} spell attack`, R.sign(R.spellAttack(V))]]) : R.casters(C).length || C.spells.length ? [['Spell save DC', R.spellDC(C)], ['Spell attack', R.sign(R.spellAttack(C))]] : []), ...R.classesOf(C).filter(x => R.classOf(x).dc).map(x => ['Ki save DC', R.spellDC(R.as(C, x.class))]),
    ...C.features.filter(f => f.pool && R.poolOf(C, f) === f && R.nowOf(C, f) && !/DC/.test(R.nowOf(C, f))).map(f => [f.name, R.nowOf(C, f)]), ['Passive perception', R.passive(C, 'perception')], ['Passive investigation', R.passive(C, 'investigation')], ['Passive insight', R.passive(C, 'insight')]];
  while (facts.length % 3) facts.push(['', '']);
  add(table(facts.flatMap((_, i) => i % 3 ? [] : [facts.slice(i, i + 3).map(([n, v]) => [`${n} `, [String(v)]])]), [1, 1, 1], { head: false }));

  h('Skills');
  const skills = Object.keys(R.SKILLS).map(s => { const t = `${R.SKILLS[s][0]} ${R.sign(R.skill(C, s))}${C.skills[s] === 2 ? ' (expert)' : ''}`; return C.skills[s] ? [[t]] : t; });
  add(table([0, 1, 2, 3, 4, 5].map(i => [skills[i], skills[i + 6], skills[i + 12]]), [1, 1, 1], { head: false }), p('Bold: proficient.', 'Small'));

  if (C.weapons.length) { h('Attacks'); add(table([['Attack', 'To hit', 'Damage', 'Range'], ...C.weapons.map(w => { const a = R.attack(C, w); return [w.name, R.sign(a.hit), `${a.damage.replace('-', '−')} ${w.type || ''}`.trim(), w.range || '']; })], [3, 1, 2, 2])); }

  for (const kind of [...new Set(C.features.map(f => R.groupOf(C, f)))]) {
    h(`Features: ${kind}`);
    for (const f of C.features.filter(f => R.groupOf(C, f) === kind)) {
      const uses = f.uses && R.usesMax(C, f);
      h(f.name, 2);
      const small = list({ action: 'Action', bonus: 'Bonus action', reaction: 'Reaction' }[f.action], uses ? uses >= R.NO_LIMIT ? 'no limit to its uses' : `${uses} ${f.amount ? 'points' : uses === 1 ? 'use' : 'uses'} per ${f.uses.reset === 'short' ? 'short or long' : 'long'} rest` : '', f.pool ? '' : R.nowOf(C, f), f.source);
      if (small) add(p(small, 'Small')); add(text(R.textOf(C, f))); for (const o of R.picked(f)) add(p([[`${o.name}. `], String(o.text || (o.source ? `In the ${o.source}.` : '')).replace(/\n+/g, ' ')]));
    }
  }
  h('Proficiencies and languages'); add(text(C.proficiencies), p(`Languages: ${C.languages}`));

  if (C.items.length || Object.values(C.coins).some(Boolean)) {
    h('Gear');
    const coins = Object.entries(C.coins).filter(c => c[1]).map(([k, n]) => `${n} ${k}`).join(', '); if (coins) add(p(['Money: ', [coins]]));
    if (C.items.length) add(table([['Item', 'How many', 'Weight', 'Notes'], ...C.items.map(i => [i.name, String(i.qty), i.weight ? `${Math.round(i.qty * i.weight * 100) / 100} lb.` : '', String(i.notes || '').replace(/\n+/g, ' ')])], [3, 1, 1, 4]));
  }
  if (C.about || C.story.length) { h('Story'); add(text(C.about)); for (const s of C.story) { h(s.title, 2); add(text(s.text)); } }
  if (C.notes) { h('Session notes'); add(text(C.notes)); }

  if (C.spells.length) {
    h('Spells'); const slots = R.slotsMax(C).map((n, i) => n && `${n} of ${R.ORD[i + 1]} level`).filter(Boolean), pact = R.pact(C), casters = R.casters(C); if (slots.length) add(p(`Slots: ${slots.join(', ')}.`)); if (pact) add(p(`Pact slots: ${pact.n} of ${R.ORD[pact.level]} level.`)); for (const V of casters) if (R.casting(V).prepares) add(p(`Prepared${casters.length > 1 ? `, ${R.classOf(V).name.toLowerCase()}` : ''}: ${R.prepared(V)} of ${R.preparesMax(V)}.`));
    let level = -1;
    for (const s of [...C.spells].sort(byLevel)) {
      if (s.level !== level) { level = s.level; h(level ? `${R.ORD[level]} level` : 'Cantrips', 2); }
      h(s.name, 3); add(p(list(s.school, s.time, s.range, s.dur && (s.conc ? 'concentration, ' : '') + s.dur, s.ritual && 'ritual', casters.length > 1 && R.classOf(R.spellView(C, s)).name.toLowerCase(), !R.ready(C, s) && 'not prepared', s.comps, s.source), 'Small'), text(s.text));
    }
  }
  return out.join('');
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const style = (id, name, { size, color, before = 0, after = 0, bold, italic, next, center, keep, outline } = {}) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/>${next ? '<w:next w:val="Normal"/>' : ''}<w:qFormat/><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:before="${before}" w:after="${after}"/>${center ? '<w:jc w:val="center"/>' : ''}${outline !== undefined ? `<w:outlineLvl w:val="${outline}"/>` : ''}</w:pPr><w:rPr>${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}${size ? `<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>` : ''}</w:rPr></w:style>`;
const border = side => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="DCD6D3"/>`;
const STYLES = `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="EB Garamond" w:hAnsi="EB Garamond" w:eastAsia="EB Garamond" w:cs="EB Garamond"/><w:sz w:val="23"/><w:szCs w:val="23"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${style('Title', 'Title', { size: 30, color: '7A2942', bold: 1, italic: 1, next: 1, keep: 1 })}${style('Subtitle', 'Subtitle', { size: 13, color: '625F6B', after: 200, next: 1 })}
${style('Heading1', 'heading 1', { size: 18, color: '7A2942', bold: 1, italic: 1, before: 320, after: 80, next: 1, keep: 1, outline: 0 })}${style('Heading2', 'heading 2', { size: 14, bold: 1, before: 200, after: 20, next: 1, keep: 1, outline: 1 })}${style('Heading3', 'heading 3', { size: 12, color: '7A2942', bold: 1, before: 140, after: 0, next: 1, keep: 1, outline: 2 })}
${style('Small', 'Small', { size: 10, color: '625F6B', after: 40 })}${style('Cell', 'Cell')}${style('Center', 'Center', { center: 1 })}${style('Gap', 'Gap', { size: 5 })}
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="Lines"><w:name w:val="Lines"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;

/* A zip without compression: all a Word file needs */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const v of b) c = CRC[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], index = []; let at = 0;
  const push = (to, b) => { to.push(b); return b.length; };
  const bytes = f => { const b = new Uint8Array(f.reduce((n, [s]) => n + s, 0)), v = new DataView(b.buffer); let i = 0; for (const [s, n] of f) { s === 4 ? v.setUint32(i, n, true) : v.setUint16(i, n, true); i += s; } return b; };
  let indexSize = 0;
  for (const [name, content] of files) {
    const n = enc.encode(name), d = enc.encode(content), common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    indexSize += push(index, bytes([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]])) + push(index, n);
    at += push(parts, bytes([[4, 0x04034b50], ...common])) + push(parts, n) + push(parts, d);
  }
  const all = [...parts, ...index, bytes([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, indexSize], [4, at], [2, 0]])], out = new Uint8Array(all.reduce((n, b) => n + b.length, 0));
  let i = 0; for (const b of all) { out.set(b, i); i += b.length; }
  return out;
}

export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export function sheetDocx(C) {
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DOCX}.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', `${XML}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['word/styles.xml', STYLES],
    ['word/document.xml', `${XML}<w:document ${NS}><w:body>${body(C)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ]);
}
