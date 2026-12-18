# Windows setup

How to get Groove Scribe running for development on Windows 10/11, with
[Claude Code](https://code.claude.com) as your coding assistant and
[GitHub Desktop](https://desktop.github.com) as a point-and-click Git tool.

You can follow this guide by hand, or install Claude Code (step 1) and then ask
Claude to do the rest:

> Follow the Windows setup guide at
> https://raw.githubusercontent.com/montulli/GrooveScribe/master/WINDOWS_SETUP.md.
> Use the branch `<branch name>`.

**Notes for Claude when following this guide:** run each step in order and skip
anything already installed. Steps marked **(you)** need the person at the
keyboard (browser sign-ins, Windows admin prompts): stop and ask them to do it.
After step 2, tools you just installed are not on your PATH until the person
restarts you; say so, and tell them which step to resume from.

## 1. Install Claude Code (you)

Open **PowerShell** (no need to run it as administrator) and run:

```powershell
irm https://claude.ai/install.ps1 | iex
```

Close PowerShell, open a new one, and check it worked:

```powershell
claude --version
```

Run `claude` once to log in. A browser opens to sign in with your Claude
account (Pro, Max, Team or Enterprise; the free plan does not include Claude
Code). If Claude asks whether to use an `ANTHROPIC_API_KEY`, say no so it uses
your subscription. Inside Claude, `/status` shows which account is in use.

## 2. Install the tools

Run these in PowerShell. Accept any Windows prompt asking for permission
**(you)**.

```powershell
winget install --id Git.Git -e
winget install --id GitHub.GitHubDesktop -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Microsoft.VisualStudioCode -e   # optional, recommended
```

| Tool               | Why                                                                       |
| ------------------ | ------------------------------------------------------------------------- |
| Git for Windows    | Version control; also provides Git Bash, which Claude Code uses for shell |
| GitHub Desktop     | Point-and-click branching, committing and pushing                         |
| Node.js (LTS, 22+) | Runs the tests, linter and formatter (`npm ...` commands)                 |
| Python 3           | Runs the local web server (below)                                         |
| VS Code (optional) | Editor; add the **Claude Code** extension from the Extensions panel       |

**Python must come from the Microsoft Store.** Our scripts call `python3`, and
only the Store version of Python creates that command (the python.org installer
creates `python` and `py`). Find and install the current version:

```powershell
winget search "Python 3" --source msstore
winget install --source msstore --id <Id of the newest "Python 3.x" in the list>
```

**Close and reopen PowerShell** (and restart Claude, if Claude is doing this)
so the new commands are found. Then check:

```powershell
git --version
node --version     # v22 or newer
python3 --version
```

## 3. Keep Unix line endings

Do this **before cloning**. By default Git on Windows rewrites line endings to
Windows style (CRLF) on checkout, which makes `npm run format:check` fail on
every file and can break the test fixtures. This setting keeps the files exactly
as they are in the repository:

```powershell
git config --global core.autocrlf input
```

## 4. Sign in to GitHub (you)

1. Create a GitHub account if you don't have one, and send your username to
   the project owner. They add you as a collaborator; accept the email invite.
   You can clone without this, but you need it to push.
2. Open **GitHub Desktop** and sign in (**File → Options → Accounts**).

## 5. Get the code

In GitHub Desktop: **File → Clone repository → URL**, enter
`montulli/GrooveScribe`, click **Clone**. It lands in
`Documents\GitHub\GrooveScribe` by default.

Or from PowerShell (then add it to GitHub Desktop with **File → Add local
repository**):

```powershell
cd $HOME\Documents\GitHub
git clone https://github.com/montulli/GrooveScribe.git
```

Switch to the branch you were asked to work from (use `master` if you weren't
given one): in GitHub Desktop click **Current Branch** and pick it, or run
`git checkout <branch name>` inside the `GrooveScribe` folder.

## 6. Install dependencies and run the app

From the `GrooveScribe` folder (in GitHub Desktop: **Repository → Open in
Command Prompt**):

```powershell
npm install
npm test
npm run serve
```

`npm test` runs the unit tests; all should pass. `npm run serve` starts a local
web server: open <http://localhost:8000/index.html>. Stop it with **Ctrl+C**.

Always use the `localhost` address. Opening `index.html` by double-clicking it
shows the page, but the browser blocks the sound files and nothing plays.

### The browser (E2E) tests don't run on Windows

`npm run test:e2e` compares the app against snapshots recorded on Linux (the
files ending in `-chromium-linux.*` in `tests-e2e/`). On Windows Playwright
looks for `-win32` snapshots instead, finds none and fails. Skip these tests on
Windows; they are run on Linux before changes are merged. **Never commit any
`*-win32.*` snapshot file** that a test run creates.

If you want to run them yourself, use WSL (Windows Subsystem for Linux) and
follow the Linux steps in [README.md](README.md).

## 7. Start working with Claude

In the `GrooveScribe` folder run `claude`, or open the folder in VS Code and
click the Claude icon. Claude reads [CLAUDE.md](CLAUDE.md) automatically: it
describes the architecture, the test commands and the project rules. A good
first prompt is _"Give me a tour of this project."_

Before committing, ask Claude to _"run the checks from CLAUDE.md, except the
E2E tests."_

## 8. Branch, commit and push (GitHub Desktop)

Never commit directly to `master`. Do each piece of work on its own feature
branch and merge it into `master` through a pull request:

1. **Start from the latest code.** Click **Current Branch**, pick `master`
   (or another base branch if you were given one), click **Fetch origin**,
   then **Pull origin** if it appears.
2. **Create a branch.** **Current Branch → New Branch**. Name it
   `yourname/short-description`, base it on that branch, click
   **Create Branch**, then **Publish branch**.
3. **Make your changes**, yourself or with Claude, and run the checks.
4. **Commit.** The **Changes** tab lists edited files. Look over each diff,
   tick the files to include, write a one-line summary (e.g. _"Fix metronome
   volume slider"_), and click **Commit to _your-branch_**.
5. **Push.** Click **Push origin**. Repeat steps 3–5 as often as you like.
6. **Open a pull request.** **Branch → Create Pull Request**. On GitHub,
   check that the **base** branch is `master` and create the pull request.
   That is how the change gets merged.

Claude can also make commits for you; they show up in GitHub Desktop the same
way. The project configures Claude to follow this workflow: it refuses to
commit on `master` or push to it, and works on a feature branch instead.

## Troubleshooting

| Problem                                                    | Fix                                                                                                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `claude`, `git`, `node` or `npm` is "not recognized"       | Close and reopen the terminal (and restart Claude) after installing.                                                                                                                                   |
| `python3` opens the Microsoft Store or is "not recognized" | Python isn't installed from the Store yet; see step 2.                                                                                                                                                 |
| `npm run format:check` fails on nearly every file          | The files were checked out with Windows line endings. Run step 3, then (if you have no changes to keep) delete the `GrooveScribe` folder and clone again.                                              |
| Port 8000 is already in use                                | Stop the other server, or run `python3 scripts/serve.py 8001` and open <http://localhost:8001/index.html>.                                                                                             |
| The page loads but there's no sound                        | You opened the file directly. Use <http://localhost:8000/index.html>.                                                                                                                                  |
| GitHub Desktop says you don't have permission to push      | Your collaborator invite hasn't been accepted yet (step 4).                                                                                                                                            |
| Claude uses an API key instead of your subscription        | Run `/status` in Claude. If it shows an API key, remove it with `Remove-Item Env:ANTHROPIC_API_KEY` in PowerShell (and from your Windows environment variables), then run `claude` again and `/login`. |
