# The research team

A set of scheduled tasks that works through the Research to-do list and keeps notes current. The prompts, the timetable and the full record formats are in the project's `docs/research-team.md`; this file is what the skill needs in a chat.

## Records

| Record | Holds |
|---|---|
| `meta/research` | `{rates, paused, queueCap, geminiWaitDays, exclude, drive}`: the flow rates (topics for each agent in one run), the pause switch and the Drive folder ids |
| `research/<id>` | One topic: `topic`, `stage` (`briefed`, `researched`, `reviewed`, `filed` or `failed`), `depth`, `brief`, `claude` and `gemini` status, `paper`, `filed: {created, edited}` (note ids), `error` |
| `researchdocs/<id>.claude`, `.gemini`, `.paper` | The two drafts and the reviewed paper, each `{text, at}` |
| `agents/<name>` | `{lastRun, ok, summary, total}` for `manager`, `claude`, `reviewer`, `librarian`, `maintenance` |
| `changes/<id>` | A note the team created or edited: `{at, agent, noteId, title, kind, summary, before}`; `before` is the full text before an edit |
| `checks/<noteId>` | `{checked, result, note}`: Maintenance's last look at a note |

## Requests

- **"Research status"**: read `meta/research`, list `research` and `agents`, and count the open tasks in `bodies/todo-research`. Report the queue, how many topics sit at each stage, any at `failed` with their `error`, and each agent's last run. Keep it to a few lines.
- **"Research <topic>"**: add it to the Research to-do list; say that the team picks it up overnight.
- **"Change the flow rate / pause the research team"**: `update` `meta/research` with its version (`rates.<agent>`, or `paused`). Confirm the new setting in one line.
- **"Undo the change to <note>"**: find the newest `changes` record for that note. For `kind: edited`, show the `summary`, ask once, then write `before` back as the note's text (schema.md, Editing). For `kind: created`, offer to move the note to Recently deleted. Never delete a `changes` record.
- **"Retry <topic>"** (a topic at `failed`): ask whether to send it round again; if yes, add its `topic` text to the Research to-do list as a new task and leave the failed record as it is.

Do not run an agent's work in a chat unless the user asks for that agent by name; the scheduled tasks own the pipeline, and two writers on one topic conflict.
