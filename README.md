# Bard Sheet

A D&D 5e (2014 rules) character sheet for bards, made for an iPad at the table. It works offline, and the character stays on the device.

- `index.html`, `app.css`, `app.js`: the app. `rules.js`: the calculations, tested by `node test.mjs`.
- `spells.json`: the 319 spells of the System Reference Document 5.1.
- `more.json`: bard spells and feats from other books, as short summaries in our own words, never the books' text.
- `sw.js`: offline use. A change shows up the second time the app is opened.
- `private/` (not in git): the character file. Never commit it: it holds rulebook text and personal notes.

This work includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. Spell data was reformatted from dnd5eapi.co. Unofficial, not endorsed by Wizards of the Coast.

Typeface: EB Garamond, SIL Open Font License 1.1 (https://openfontlicense.org).
