# Character Sheet

A D&D 5e (2014 rules) character sheet for the twelve classes of the Player's Handbook and the artificer, multiclassing included, made for an iPad at the table. It works offline, and the character stays on the device.

- `index.html`, `app.css`, `app.js`: the app. `rules.js`: the calculations, tested by `node test.mjs`.
- `classes.js`: the classes and the choices inside them, as data from the SRD. The artificer is not in the SRD: names, levels and numbers only, its texts come from the rulebook file. A character has a first class and, in `also`, any others, each with its own level and subclass.
- `spells.json`: the 319 spells of the System Reference Document 5.1.
- `more.json`: condition texts and one subclass per class from the SRD. For other books only names, levels and numbers: subclasses, feats, and which class learns which spell. No text from them.
- `browse.json`: rules, equipment and magic items from the SRD, for the Browse screen.
- `docx.js`: the sheet as a Word file, for Google Docs or printing.
- `tools/make-rulebook.mjs`: makes `private/rulebook.json` (spells, feats, beasts and subclasses) from your own rulebook PDFs in `private/books` (Windows or Mac: `node tools/make-rulebook.mjs`). The app opens that file on the device.
- `tools/open-beasts.json`: the beasts of the SRD, corrected against the Monster Manual, for Polymorph. Beasts that only the book has go in `private/book-beasts.json`.
- `sw.js`: offline use. A change shows up the second time the app is opened.
- `private/` (not in git): the character file and the rulebook file. Never commit them: they hold rulebook text and personal notes.

This work includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. Rules data was reformatted from dnd5eapi.co and open5e.com and corrected. Unofficial, not endorsed by Wizards of the Coast.

Typeface: EB Garamond, SIL Open Font License 1.1 (https://openfontlicense.org).
