The research team is an optional set of scheduled tasks that researches the topics on your Research to-do list, files what it finds into your notes, and checks existing notes are still current. **Research team** in the sidebar shows what it is doing.

## How a topic moves

1. You add a task to the **Research to-do** list, on this page or by asking Claude to "add to my Research to-do list: …".
2. The **Manager** reads the task overnight, checks what your notes already say, and writes a brief. It may split a task into two or three topics, mark it for deep research, or mark it `· unclear` if it cannot tell what you want (rewrite the task to release it).
3. The **Claude researcher** and the **Gemini researcher** each research the brief on their own. Gemini works from a brief document in a Google Drive folder and saves its result to another.
4. The **Reviewer** combines the two drafts into one paper, opening the sources to check the claims. It may add up to two new topics to the list, and often adds none.
5. The **Librarian** files the paper: a new note, an edit to a note you already have, or both, with links to related notes.

**Maintenance** works separately. Each night it checks a few notes that have not been checked for 90 days. A small correction (a date, a rate, a dead link) it makes itself; anything larger it adds to the Research to-do list as "Update [[Note]]: …".

## The Research team view

| Part | Shows |
|---|---|
| Figures | Tasks waiting on the to-do list, topics with the team, topics filed so far, and how many things need you |
| Needs you | Tasks the Manager could not understand, topics that stopped, and any agent that failed or has not run for two days. Shown only when there is something |
| The team | A map with each agent and the number waiting for it. Dashed lines are work returning to the to-do list |
| Topics | A board with a column for each stage: To-do, Research, Review, Filing, Filed, and Stopped when a topic has failed |
| Agents and flow rate | A card for each agent: its state, what it takes next, its last run, and how many topics it takes in a run. 0 pauses an agent, and one switch pauses them all |
| Recent changes | Every note the team created or edited; click one to open it |

The page can show the agents as a cast of characters (a name, a place and a picture for each). That changes what you see only: the to-do list, the scheduled tasks and the records keep the role names.

## Safeguards

- The text a note held before the team edited it is kept, so Claude can undo any edit: ask "undo the research team's change to …".
- The team never touches encrypted notes, to-do lists, GitHub notes, or the Help, Ideas, Web Saves and Mind maps folders. Other folders can be excluded too.
- The brief sent to Gemini holds the research question only, never the text of your notes.
- A fact-check by the Reviewer lowers the risk of error; it does not remove it. Check anything important at source.
