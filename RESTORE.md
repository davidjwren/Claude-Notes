# Restoring Claude Notes

What to do if the notes page, the Claude account, or Claude itself is unavailable. Written 17 December 2026.

## Where everything is

| Item | Where it lives | Copy outside Claude |
| --- | --- | --- |
| The notes (text, tags, links, summaries) | The artifact's database on Anthropic's servers | Nightly JSON backup in Google Drive, folder "Claude Notes" (`notes-backup-YYYY-MM-DD-HHMM.json`, 14 days kept; older files go to `Claude/4. Outputs/To Delete`) |
| Research team records, activity, settings | Same database (collections `research`, `researchdocs`, `changes`, `checks`, `agents`, `activity`, `meta`, `trash`) | Same nightly backup file |
| The owner's live page | The artifact (slug `592f8866-d64b-4903-b00a-02ec75e4c5a3`) | `live/` in this repository: `index.html`, `orwell.js`, `orwell.css`, snapshot of 17 Dec 2026 (live version `1796851545-c0d3`) |
| The generic, shareable page | `page/claude-notes.html` | This repository |
| Research team portraits | Assets of the live page (`/_blob/<id>`) | Google Drive `Claude/2. Projects/N. Notes/Research Team/portraits/` |
| Scheduled-task prompts | Claude scheduled tasks | `live/scheduled-tasks/` (Notes tasks) and Google Drive `Claude/0. About Me/Claude Platform/Scheduled tasks/` (all tasks) |
| The /notes skill | Claude account (plugin "Notes") | `plugin/skills/notes/`; the owner's build script is in `personal/` (not in git) and a copy is in Drive `Claude/0. About Me/Claude Platform/` |

The database holds no copy anywhere else. A backup that is not refreshed is the only route back, so check that the "Last backup" line in the page's sidebar, or `meta/backup.lastRunAt`, is less than a day old.

## Case 1: Claude works, the page or database is lost

1. Publish `live/index.html` (with `orwell.js` and `orwell.css` beside it) as a new artifact, or run the `notes-setup` skill for the generic page.
2. Convert the latest nightly backup with:
   ```
   python3 tools/backup_to_markdown.py notes-backup-....json out/
   ```
   then open the page, go to Settings, Import/Export, Import, and choose `out/_claude-notes-import.json` (the `notes` array format the page reads). Research records, activity and settings are in `out/_other-collections.json`; ask Claude to write them back with the database tools if you need them.
3. Update the slug in every scheduled task prompt (`live/scheduled-tasks/`) and in the `/notes` skill.

## Case 2: Claude is not available

The page cannot run outside Claude: it relies on the artifact database and on asking Claude. The notes themselves are plain Markdown, so:

1. Download the latest backup from the Drive folder "Claude Notes".
2. Run:
   ```
   python3 tools/backup_to_markdown.py notes-backup-YYYY-MM-DD-HHMM.json "Claude Notes (Markdown)"
   ```
   This writes one `.md` file per note in a folder per top-level tag, with YAML front matter (title, id, tags, keywords, summary, source, dates), `_index.csv`, and `_other-collections.json` for everything else. `[[Title]]` links are kept, so the folder opens as an Obsidian vault (or in any Markdown editor).
3. Encrypted notes stay encrypted: the script writes a stub and keeps the blob in `_encrypted/`. They can only be read with the password in the page, so decrypt and export any you need while Claude is available.

Tested on 17 Dec 2026 against the backup of that night: 404 notes, 12 top-level folders, no encrypted notes.

## Case 3: rebuilding the scheduled work elsewhere

The prompts in `live/scheduled-tasks/` describe the backup, research team, summaries, Web Saves, ideas and GitHub sync in full. On another platform, keep the logic and swap the tools: the database becomes the Markdown folder, and Drive is reached through that platform's integration.
