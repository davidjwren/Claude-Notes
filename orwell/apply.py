"""Add Orwell mode to a copy of the Notes page.

    python3 orwell/apply.py <page.html> [<page.html> ...]

Each change is an exact-match edit, so the same script applies to the repo page and to the live page. A page that already
has Orwell mode gets its rules, page code and styles replaced with the current ones (orwell/rules.js, ui.js, orwell.css).
"""
import pathlib, re, sys
here = pathlib.Path(__file__).parent
js = (here / 'rules.js').read_text().replace("if (typeof module !== 'undefined') module.exports = OW;\n", '') + (here / 'ui.js').read_text()
css = (here / 'orwell.css').read_text()
JS0, JS1, CSS0, CSS1 = '/* orwell:start */\n', '/* orwell:end */\n', '/* orwell-css:start */\n', '/* orwell-css:end */\n'

EDITS = [  # (text that must occur exactly once, what replaces it)
    ('</style>', CSS0 + css + CSS1 + '</style>'),
    ('<button id="focusbtn"', '<button id="owbtn" type="button" role="menuitemcheckbox" aria-checked="false" data-icon="edit" title="Highlight what breaks Orwell’s rules for plain English">Orwell mode<span class="tick" data-icon="done"></span></button><button id="focusbtn"'),
    ('<div id="ebody" class="ebody">', '<div id="owbar" class="owbar" hidden><span id="owcount"></span><span><span class="owdot w"></span>Words</span><span><span class="owdot f"></span>Effect</span><span><span class="owdot s"></span>Sentences</span><span><span class="owdot p"></span>Paragraphs</span><span><span class="owdot b"></span>Barbarous</span><span class="grow"></span><button id="owwords" class="btn ghost" type="button" title="Your own words to flag">My words</button><button id="owai" class="btn ghost" type="button" data-icon="sparkle" title="Ask Claude for what the word lists cannot judge" hidden><span>Check with Claude</span></button></div><div id="ebody" class="ebody">'),
    ('<div id="pmenu"', '<div id="owpop" class="owpop" role="dialog" aria-label="Orwell’s suggestion" hidden></div>\n<div id="pmenu"'),
    ('\nconst hli = s =>', '\n' + JS0 + js + JS1 + 'const hli = s =>'),
    ("if (a != null) { liveActive(a, b); setSel($('pv'), a, b); } }\n", "if (a != null) { liveActive(a, b); setSel($('pv'), a, b); } orwellPaint(); }\n"),
    ("  if (pvOn) { const t = $('body').value; liveSet(t);", "  if (!pvOn) orwellPaint();\n  if (pvOn) { const t = $('body').value; liveSet(t);"),
    ("if (!s) setChat(false); renderNotes();\n", "if (!s) setChat(false); renderNotes(); orwellPaint();\n"),  # Check with Claude shows once Claude is available
]

for path in map(pathlib.Path, sys.argv[1:]):
    page = path.read_text()
    if JS0 in page:  # already there: refresh the two blocks only
        page = re.sub(re.escape(JS0) + '.*?' + re.escape(JS1), lambda m: JS0 + js + JS1, page, flags=re.S)
        page = re.sub(re.escape(CSS0) + '.*?' + re.escape(CSS1), lambda m: CSS0 + css + CSS1, page, flags=re.S)
    else:
        for old, new in EDITS:
            assert page.count(old) == 1, f'{path}: expected exactly one of {old[:50]!r}, found {page.count(old)}'
            page = page.replace(old, new)
    path.write_text(page)
    print('Orwell mode applied to', path)
