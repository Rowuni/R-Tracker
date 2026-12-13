# R-Tracker

[![CI](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/Rowuni/R-Tracker?label=release)](https://github.com/Rowuni/R-Tracker/releases/latest)
[![License CC BY-NC-SA 4.0](https://img.shields.io/badge/license-CC%20BY--NC--SA%204.0-green.svg)](LICENSE)

[Français](README.md) · **English**

Track your job applications (internships, apprenticeships, full-time roles) on your own computer, and let your AI find offers for you.

Everything runs locally: no account, no remote server, your data stays in a SQLite file on your machine.

The interface is available in English and French. It follows your browser language; you can change it in **Settings**.

## Install

### Standalone executable

Download the archive for your system from the repository's **Releases** page:

| System | File |
|---|---|
| Windows | `r-tracker-windows-x64.zip` |
| macOS (Apple Silicon) | `r-tracker-macos-arm64.tar.gz` |
| Linux | `r-tracker-linux-x64.tar.gz` |

Unpack it and run `r-tracker`: the app opens in your browser. Close the program window to stop it; launching it again while it runs just reopens the tab. Each release also lists `SHA256SUMS.txt`, to check your download.

The executables are not signed. On first launch, Windows shows "Windows protected your PC": click **More info**, then **Run anyway**. On macOS, launch it once, then click **Open Anyway** in **System Settings › Privacy & Security**.

Your data is stored in your user folder, not next to the program: you can move or update the program without losing anything (see [Data and settings](#data-and-settings)).

**Updating**: when a new version is published, a dot appears on **About** in the menu. From version 2.2.0, the **Install version…** button on that page does everything:
- it downloads the program for your system and checks its fingerprint (`SHA256SUMS.txt`);
- it replaces the program and restarts R-Tracker, then the page reloads by itself;
- it keeps the old version next to it (`r-tracker.old.exe`) until the next start.

Your data stays where it is. From an older version, or if the program's folder cannot be written to, the page links to the download: replace the program with the new one. The app checks once a week; you can turn this off.

### From source

You need [Node.js](https://nodejs.org) 22.13 or later.

```bash
git clone https://github.com/Rowuni/R-Tracker.git
cd R-Tracker
npm install
npm run app
```

`npm run app` builds the interface and opens the app in your browser. `npm run demo` starts with fictitious applications in a throwaway database, and `npm run package` builds the executable for your system in `release/`.

**Updating**: stop the app (`Ctrl+C` in its terminal), then, in the same folder:

```bash
git pull
npm ci
npm run app
```

Your data stays in `data/`, which git ignores. A database created before the project was renamed, back when it was called Stage Tracker (`data/stage.db`), is picked up automatically on first launch, and a `.bak` copy is made before every format change. If you use the extension, also replace its folder with the new version (step 1 below), then click **Reload** under the extension in `chrome://extensions`.

### Try it first

On an empty tracker, the dashboard offers **Try it with sample data**: about twenty fictitious applications, in your language. A banner reminds you they are there, and one click removes them to start from scratch, settings included.

### Add offers from your browser

The **Add to R-Tracker** extension puts the job ad you are reading into **To sort**, in one click or with `Alt+Shift+S`. Company, position, location, link and description are prefilled from LinkedIn, Indeed, Welcome to the Jungle, HelloWork, APEC and most job sites. You check them before adding, and the extension warns you if the offer or the company is already tracked. After applying on the site, the **I applied** button moves the tracked offer to **Applied**, without opening the app.

On request, the extension also flags offers you already track in LinkedIn, Indeed and Welcome to the Jungle listings: a **Tracked · Applied** badge appears next to the ad. This needs access to those three sites, which the extension only asks for when you turn the option on (**Turn on**, at the bottom of its window) and which you can revoke at any time.

It works with Chrome, Edge, Brave and Opera. Until it is published in the extension stores:

1. **Settings, Browser extension, Download the extension** (or `r-tracker-extension.zip` on the Releases page), then unpack the archive into a folder you will keep;
2. open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**;
3. click **Load unpacked** and pick the folder.

The extension only talks to R-Tracker, on your computer. It only reads the page when you click, or, if you turned badges on, the job ad links of the three sites above, which it only sends to R-Tracker. It can only add offers and move an offer not yet sent to **Applied**: it cannot read your notes, change anything else, or delete.

## Find offers with an AI

Describe your search once in **AI search**: role, topics, location, remote work, dates, pay, and how much each criterion matters. This profile is saved and drives the three ways to search.

| | What you need | How offers arrive |
|---|---|---|
| **Copy a prompt** | Any AI that searches the web (ChatGPT, Claude, Gemini…) | The AI returns an Excel file or text, which you import |
| **Search from the app** | [Claude Code](https://code.claude.com/docs/en/setup) installed and signed in | Straight into **Offers to sort** |
| **Connect your AI (MCP)** | Claude Code, Claude Desktop or Codex | The AI reads and updates your tracker during the conversation |

Offers land in **Offers to sort**, where you decide on each one with the arrow keys (and rate it from 1 to 5). A weekly goal of sorted offers helps you keep the pace: each offer only counts once, even if you undo and sort it again.

With Claude Code, **scheduled search** searches on its own on the days and at the time you choose (for example every Monday at 9 am), then a notification says "12 new offers to sort". The app must be running then; a missed slot is caught up at the next start.

More prompts are ready: target companies, sort offers, convert an old spreadsheet, write an application, follow up, prepare an interview.

### Connect an AI over MCP

The **AI search, Connect an AI** page shows the configuration to copy, with the right paths for your machine. The AI then has these tools:

| Tool | Purpose |
|---|---|
| `get_search_brief` | Read your profile and the offers already tracked |
| `add_offers` | Add offers to sort, without duplicates |
| `get_overview` | Take stock: follow-ups, interviews, figures |
| `find_applications`, `get_application` | Search and read an application |
| `update_application` | Change a status or complete an application |
| `log_event` | Log a follow-up, an interview, a call |

No tool deletes data. ChatGPT and Claude in the browser cannot reach a local server: use the prompt to copy.

### What leaves your computer

None of your data, as long as you do not use an AI. The only exception, with nothing from your tracker: the executable asks GitHub for the latest version number once a week (can be turned off in **About**).

With an AI:

- a **copied prompt** contains your profile and, if you leave the box checked, the names of the companies and positions already tracked;
- a **search from the app** sends the same to Anthropic, with your Claude Code account and its quota. The agent reads untrusted web pages: it has no access to your files, a terminal, or your notes and contacts;
- an **AI connected over MCP** can read your whole tracker, notes and contacts included.

The details are in the [privacy policy](PRIVACY.md#privacy-policy).

## Track your applications

- **Pipeline**: drag cards from one column to another, and headers to reorder columns. Default columns: To sort, Idea, To apply, Applied, Interview, Accepted, Rejected. Add more (Offer received, Withdrawn, Case study…), rename, recolor or delete them. Each column has a meaning (sent, interview, rejection…), which keeps follow-ups and statistics right.
- **Dashboard**: weekly goals (applications sent and offers sorted), follow-ups to do, upcoming deadlines and interviews, response rate, week-by-week pace, and the path from application to offer. A **guided tour** walks through the app, pointing at where to click, and has you create a first application.
- **No answer**: after a few weeks without news (4 by default, adjustable), the dashboard suggests a last follow-up or moving the application to **No answer**.
- **Deadline**: an offer's application deadline (read from the page by the extension when the site shows it) triggers a reminder a week before, then a notification two days before.
- **Statistics**: funnel from applications to offers, response time, and response and interview rates by source, tag and work mode.
- **Several searches**: "Internship 2026", then "Full-time 2027". Each search has its own applications, statistics and profile; switch from the menu at the top left. A finished search can be archived: nothing is lost, it stays viewable.
- **Application details**: link, contact, notes, interest, and a history of interviews, calls and follow-ups. When you create an application, the app warns you if the company and position are already tracked.
- **Calendar**: add an interview or a call to your calendar (Google Calendar, Outlook, Apple Calendar) from its details, or all upcoming meetings at once from the dashboard, as an `.ics` file.
- **Browser extension**: an offer read on a job site lands in **To sort** in one click, **I applied** moves it forward, and a badge flags offers already tracked (see above).
- **Import**: Excel, OpenDocument, CSV, JSON or pasted text. Columns are recognized in English and French, duplicates are flagged, and nothing is added before you agree. Templates are available on the Import page.
- **Export**: from the pipeline (honoring filters) or the application list, as Excel, CSV or JSON; full backup (all searches) to restore later.
- **Notifications**: every morning, a system notification sums up the day's interviews and things to do, another one warns you an hour before an interview, and a last one announces offers found by scheduled search, even with the browser closed. They arrive while the app is running: with the executable, check **Start R-Tracker when I log in** in Settings, and it then runs without a window.
- **Appearance**: light or dark theme, five color palettes, English or French interface. The chosen language also applies to prompts and to the connected AI's answers.
- **Keyboard**: `Ctrl+K` to search, `N` for a new application, `Ctrl+S` to save; in Offers to sort, `←` `↓` `↑` `→` to decide, `1` to `5` to rate, `O` to open the job ad, `Z` to undo.

## Data and settings

From source, the database is in `data/r-tracker.db`, excluded from git. The executable stores it in your user folder:

| System | Folder |
|---|---|
| Windows | `%APPDATA%\R-Tracker` |
| macOS | `~/Library/Application Support/R-Tracker` |
| Linux | `$XDG_DATA_HOME/r-tracker`, otherwise `~/.local/share/r-tracker` |

A `.bak` copy is made before each format change. Errors are written to `r-tracker.log` in the same folder (two files of at most 1 MB): **About, Open the error log**.

**Automatic backups**: a copy of all your data every day it changes, and before each restore or deletion, in the `backups` subfolder next to the database. Pick a synced folder instead (OneDrive, Dropbox, iCloud Drive, Google Drive: the app suggests the ones it finds) to keep them safe from a disk failure. The 7 most recent are kept, and each one can be restored in one click from **Settings**.

**Several computers**: pick the same synced folder on each one. When another computer left newer data there, a banner offers to take it; if you also changed your applications on this side, the app says so and asks for confirmation. A copy of the current state is always made first. Each computer only deletes its own copies. There is no merge: work on one computer at a time.

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | App port | `18742` |
| `STAGE_DB` | Database path | `data/r-tracker.db`, or the folder above for the executable |
| `STAGE_DATA_DIR` | Executable data folder | see the table above |
| `STAGE_WEB_DIR` | Built interface folder | `dist/` |
| `STAGE_NOTIFICATIONS` | `off` to turn system notifications off | on |
| `STAGE_CLAUDE_BIN` | Path to Claude Code if it is not found | looked up in `PATH` |

The app has no authentication: it only listens on `127.0.0.1`. Do not expose it on a network.

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) (in French; issues and pull requests in English are fine) and the [code of conduct](CODE_OF_CONDUCT.md). For a security issue, see [SECURITY.md](SECURITY.md). Changes in each release are listed in [CHANGELOG.md](CHANGELOG.md).

## License

R-Tracker is free, with no ads and no purchases, and its code is open. It is released under the [CC BY-NC-SA 4.0](LICENSE) license:

- you may use it, and copy, modify and redistribute its code, crediting the original project;
- no commercial use is allowed, of the application or of a modified version;
- a modified version must be shared under the same license, so it stays free and non-commercial.

Contact: [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com).
