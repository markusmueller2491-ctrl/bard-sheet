// The Mac's part of make-rulebook.mjs, run by osascript, which every Mac has. Nothing leaves this computer.
//   osascript -l JavaScript tools/mac.js pages <pdf> <first> <last> <folder>   reads pages with the Mac's text recognition
//   osascript -l JavaScript tools/mac.js words <in> <out>                      writes the words the Mac's spell checker does not know
// Both write the same files as read-pages.ps1 and check-words.ps1 do on Windows.
ObjC.import('Foundation'); ObjC.import('AppKit'); ObjC.import('PDFKit'); ObjC.import('Vision');
const UTF8 = 4, CROP_BOX = 1, ACCURATE = 0, WIDTH = 2600;

function save(file, text) {
  if (!$(text).writeToFileAtomicallyEncodingError($(file), true, UTF8, $())) throw new Error('Could not write ' + file);
}

function pages(pdf, first, last, out) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath($(pdf)));
  if (doc.isNil()) throw new Error('This PDF could not be opened: ' + pdf);
  const count = Number(doc.pageCount);
  if (last > count) throw new Error(`Page ${last} is needed, but this PDF has only ${count} pages: ${pdf}`);
  for (let n = first; n <= last; n++) {
    const page = doc.pageAtIndex(n - 1), size = page.boundsForBox(CROP_BOX).size, turned = Number(page.rotation) % 180 !== 0;
    const ratio = turned ? size.width / size.height : size.height / size.width, height = Math.round(WIDTH * ratio);
    const picture = page.thumbnailOfSizeForBox($.NSMakeSize(WIDTH, height), CROP_BOX).TIFFRepresentation;
    const request = $.VNRecognizeTextRequest.alloc.init;
    request.recognitionLevel = ACCURATE; request.usesLanguageCorrection = true; request.recognitionLanguages = $(['en-US']);
    const handler = $.VNImageRequestHandler.alloc.initWithDataOptions(picture, $({}));
    if (!handler.performRequestsError($([request]), $())) throw new Error(`The text on page ${n} could not be read`);
    // Vision measures from the bottom left in fractions of the page; the script wants pixels from the top left.
    const pixels = r => [r.origin.x * WIDTH, (1 - r.origin.y - r.size.height) * height, r.size.width * WIDTH, r.size.height * height].map(Math.round);
    const lines = ObjC.unwrap(request.results).map(found => {
      const best = ObjC.unwrap(found.topCandidates(1))[0]; if (!best) return [];
      const text = ObjC.unwrap(best.string), whole = pixels(found.boundingBox), words = [];
      for (const m of text.matchAll(/\S+/g)) {
        const box = best.boundingBoxForRangeError($.NSMakeRange(m.index, m[0].length), $());
        words.push([...(box.isNil() ? [Math.round(whole[0] + whole[2] * m.index / text.length), whole[1], Math.round(whole[2] * m[0].length / text.length), whole[3]] : pixels(box.boundingBox)), m[0]]);
      }
      return words;
    }).filter(l => l.length);
    save(`${out}/${String(n).padStart(4, '0')}.json`, JSON.stringify({ page: n, width: WIDTH, height, lines }));
  }
}

function words(from, to) {
  const checker = $.NSSpellChecker.sharedSpellChecker; checker.automaticallyIdentifiesLanguages = false;
  if (!checker.setLanguage($('en_US')) && !checker.setLanguage($('en'))) throw new Error('The English spell checker is not available on this Mac.');
  const unknown = w => Number(checker.checkSpellingOfStringStartingAt($(w), 0).length) > 0;
  if (unknown('weather') || !unknown('wcathcr')) throw new Error('The spell checker gives answers that make no sense.');
  const text = ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError($(from), UTF8, $()));
  save(to, text.split(/\r?\n/).filter(w => w && unknown(w)).join('\n'));
}

function run([task, ...a]) {
  if (task === 'pages') pages(a[0], +a[1], +a[2], a[3]); else if (task === 'words') words(a[0], a[1]); else throw new Error('Unknown task: ' + task);
}
