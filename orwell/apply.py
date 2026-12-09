"""Add Orwell mode to a copy of the Notes page.

    python3 orwell/apply.py <page.html> [<page.html> ...]
    python3 orwell/apply.py --external <page.html>

Each change is an exact-match edit, so the same script applies to the repo page and to the live page. A page that already
has Orwell mode gets its rules, page code and styles replaced with the current ones (orwell/rules.js, ui.js, orwell.css).

--external is how the live artifact carries it: the code and styles are written beside the page as orwell.js and
orwell.css and the page only loads them. The live page's HTML cannot be fetched to disk, so those two files are published
with publish_files and the small page edits below are made with edit_version (see WORKLOG, 2026-12-09).
"""
import pathlib, re, sys
here = pathlib.Path(__file__).parent
js = (here / 'rules.js').read_text().replace("if (typeof module !== 'undefined') module.exports = OW;\n", '') + (here / 'ui.js').read_text()
css = (here / 'orwell.css').read_text()
JS0, JS1, CSS0, CSS1 = '/* orwell:start */\n', '/* orwell:end */\n', '/* orwell-css:start */\n', '/* orwell-css:end */\n'
ext = '--external' in sys.argv
# The page's script sits in a block, so its let and const names are out of reach of a second file. External mode hands them
# over as getters (read when used, so a name declared further down the page is fine) and runs ui.js inside with (H).
HOST = 'owBoot({ get $() { return $; }, get store() { return store; }, get esc() { return esc; }, get pvOn() { return pvOn; }, get mode() { return mode; }, get current() { return current; }, get readOnly() { return readOnly; }, get sample() { return sample; }, get liveOK() { return liveOK; }, set liveT(v) { liveT = v; }, get setSaved() { return setSaved; }, get aiError() { return aiError; }, get estTokens() { return estTokens; }, get modelOpts() { return modelOpts; } });\n'
rules, ui = js.split('/* Orwell mode, the page side.', 1)
ext_js = rules + 'function owBoot(H) { with (H) {\n/* Orwell mode, the page side.' + ui + 'owInit(); window.orwellPaint = orwellPaint;\n} }\n'
POP = '<div id="owpop" class="owpop" role="dialog" aria-label="Orwell’s suggestion" hidden></div>'

EDITS = [  # (text that must occur exactly once, what replaces it)
    ('<button id="focusbtn"', '<button id="owbtn" type="button" role="menuitemcheckbox" aria-checked="false" data-icon="edit" title="Highlight what breaks Orwell’s rules for plain English">Orwell mode<span class="tick" data-icon="done"></span></button><button id="focusbtn"'),
    ('<div id="ebody" class="ebody">', '<div id="owbar" class="owbar" hidden><span id="owcount"></span><span><span class="owdot w"></span>Words</span><span><span class="owdot f"></span>Effect</span><span><span class="owdot s"></span>Sentences</span><span><span class="owdot p"></span>Paragraphs</span><span><span class="owdot b"></span>Barbarous</span><span class="grow"></span><button id="owwords" class="btn ghost" type="button" title="Your own words to flag">My words</button><button id="owai" class="btn ghost" type="button" data-icon="sparkle" title="Ask Claude for what the word lists cannot judge" hidden><span>Check with Claude</span></button></div><div id="ebody" class="ebody">'),
    ('<div id="pmenu"', ('<link rel="stylesheet" href="orwell.css">' + POP + '<script src="orwell.js"></script>' if ext else POP) + '\n<div id="pmenu"'),
    ('\nconst hli = s =>', '\n' + (HOST if ext else JS0 + js + JS1 + 'owInit();\n') + 'const hli = s =>'),
    ("if (a != null) { liveActive(a, b); setSel($('pv'), a, b); } }\n", "if (a != null) { liveActive(a, b); setSel($('pv'), a, b); } orwellPaint(); }\n"),
    ("  if (pvOn) { const t = $('body').value; liveSet(t);", "  if (!pvOn) orwellPaint();\n  if (pvOn) { const t = $('body').value; liveSet(t);"),
    ("if (!s) setChat(false); renderNotes();\n", "if (!s) setChat(false); renderNotes(); orwellPaint();\n"),  # Check with Claude shows once Claude is available
] + ([] if ext else [('</style>', CSS0 + css + CSS1 + '</style>')])

for path in map(pathlib.Path, (a for a in sys.argv[1:] if a != '--external')):
    page = path.read_text()
    if ext:
        (path.parent / 'orwell.js').write_text(ext_js); (path.parent / 'orwell.css').write_text(css)
    if JS0 in page:  # already there: refresh the two blocks only
        page = re.sub(re.escape(JS0) + '.*?' + re.escape(JS1), lambda m: JS0 + js + JS1, page, flags=re.S)
        page = re.sub(re.escape(CSS0) + '.*?' + re.escape(CSS1), lambda m: CSS0 + css + CSS1, page, flags=re.S)
    elif 'src="orwell.js"' not in page:
        for old, new in EDITS:
            assert page.count(old) == 1, f'{path}: expected exactly one of {old[:50]!r}, found {page.count(old)}'
            page = page.replace(old, new)
    path.write_text(page)
    print('Orwell mode applied to', path)
