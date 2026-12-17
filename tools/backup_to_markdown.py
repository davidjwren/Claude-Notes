#!/usr/bin/env python3
"""Turn a Claude Notes backup into a folder of Markdown files you can open without Claude.

Usage:
    python3 backup_to_markdown.py <backup.json> <output folder>

Reads both backup formats:
  - the nightly task's file ("notes-backup-YYYY-MM-DD-HHMM.json"):
    {"backup_of", "slug", "at", "collections": {"notes": {id: index}, "bodies": {id: {text, updated}}, ...}}
  - Settings -> Download all, and the format in docs/scheduled-tasks.md:
    {"notes": [{"id", "index": {...}, "body": {"text", "updated"}}]}

Output:
  - one .md file per note, placed in the folder given by its first tag (e.g. Tax/AEOI/CRS),
    with YAML front matter (title, id, tags, keywords, summary, source, created, updated);
  - [[Title]] links are kept as they are, so the folder opens as an Obsidian vault;
  - a note with enc: true is written as a stub saying it is encrypted (the blob is kept in
    _encrypted/<id>.txt; it can only be read with the password in the Claude Notes page);
  - _index.csv listing every note, and _other-collections.json with everything else
    in the backup (research, activity, meta and so on).
Standard library only. Python 3.8 or later.
"""
import csv, json, os, re, sys

BAD = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def safe(name, fallback):
    name = BAD.sub('-', (name or '').strip()).strip(' .')
    return (name or fallback)[:120]


def load(path):
    d = json.load(open(path, encoding='utf-8'))
    if 'collections' in d:
        c = d['collections']
        notes, bodies = c.get('notes', {}), c.get('bodies', {})
        items = [(i, idx, bodies.get(i, {})) for i, idx in notes.items()]
        other = {k: v for k, v in c.items() if k not in ('notes', 'bodies')}
    else:
        items = [(n['id'], n.get('index', {}), n.get('body', {})) for n in d.get('notes', [])]
        other = {k: v for k, v in d.items() if k != 'notes'}
    return items, other


def yaml_str(v):
    return json.dumps(v, ensure_ascii=False)


def main(src, out):
    items, other = load(src)
    os.makedirs(out, exist_ok=True)
    used, rows = set(), []
    for nid, idx, body in sorted(items, key=lambda t: (t[1].get('title') or '').lower()):
        tags = idx.get('tags') or []
        folder = os.path.join(*[safe(p, 'x') for p in tags[0].split('/')]) if tags else 'Untagged'
        title = idx.get('title') or nid
        fname = safe(title, nid)
        rel = os.path.join(folder, fname + '.md')
        n = 2
        while rel.lower() in used:
            rel = os.path.join(folder, f'{fname} ({n}).md'); n += 1
        used.add(rel.lower())
        text = body.get('text') or ''
        if idx.get('enc'):
            os.makedirs(os.path.join(out, '_encrypted'), exist_ok=True)
            open(os.path.join(out, '_encrypted', nid + '.txt'), 'w', encoding='utf-8').write(text)
            text = ('This note is encrypted. The encrypted text is in _encrypted/' + nid +
                    '.txt; open it in the Claude Notes page with your password to read it.\n')
        fm = ['---', 'title: ' + yaml_str(title), 'id: ' + yaml_str(nid)]
        for k in ('tags', 'keywords', 'summary', 'source', 'created', 'updated', 'url'):
            if idx.get(k) not in (None, '', []):
                fm.append(f'{k}: {yaml_str(idx[k])}')
        fm.append('---\n')
        p = os.path.join(out, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'w', encoding='utf-8').write('\n'.join(fm) + text.rstrip() + '\n')
        rows.append([nid, title, '; '.join(tags), idx.get('source', ''), idx.get('updated', ''), rel])
    with open(os.path.join(out, '_index.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['id', 'title', 'tags', 'source', 'updated', 'file']); w.writerows(rows)
    json.dump(other, open(os.path.join(out, '_other-collections.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    # The same notes in the format Settings -> Import reads, for restoring into a new Notes page
    imp = {'backup_of': 'Claude Notes', 'source': 'backup_to_markdown.py', 'note_count': len(items),
           'notes': [{'id': i, 'index': {k: v for k, v in idx.items() if k != 'id'}, 'body': body} for i, idx, body in items]}
    json.dump(imp, open(os.path.join(out, '_claude-notes-import.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'{len(rows)} notes written to {out}')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
