<div align="center">

<img src="public/favicon.svg" width="80" alt="">

# R-Tracker

**The job application tracker that stays on your computer, with AI-powered offer search.**

[![CI](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/Rowuni/R-Tracker?label=release)](https://github.com/Rowuni/R-Tracker/releases/latest)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)
[![License CC BY-NC-SA 4.0](https://img.shields.io/badge/license-CC%20BY--NC--SA%204.0-green.svg)](LICENSE)

[Install](#install) · [Features](#features) · [Privacy](#data-and-privacy) · [Contributing](#contributing) · [Français](README.md)

<img src="docs/en/tableau-de-bord.png" alt="Dashboard: weekly goals, things to do and upcoming interviews">

</div>

R-Tracker follows your applications (internships, apprenticeships, full-time roles) from the job ad you spotted to the answer, and can hand the offer search to the AI of your choice.

- **Local**: no account, no remote server, no advertising. Your data lives in a SQLite file on your machine.
- **Ready to run**: one executable for Windows, macOS and Linux, nothing else to install.
- **AI-assisted, if you want it**: ready-to-copy prompts, built-in search with Claude Code, or an MCP server.
- **Bilingual**: English and French interface. It follows your browser language, and you can change it in **Settings**.

| Pipeline | Offer sorting |
|---|---|
| <img src="docs/en/pipeline.png" alt="Column pipeline, one card per application"> | <img src="docs/en/tri.png" alt="Sorting an offer with the keyboard: discard, later, idea or to apply"> |

*Screenshots show fictitious data.*

## Install

### Executable (recommended)

| System | Download |
|---|---|
| Windows | [r-tracker-windows-x64.zip](https://github.com/Rowuni/R-Tracker/releases/latest/download/r-tracker-windows-x64.zip) |
| macOS (Apple Silicon) | [r-tracker-macos-arm64.tar.gz](https://github.com/Rowuni/R-Tracker/releases/latest/download/r-tracker-macos-arm64.tar.gz) |
| Linux (x64) | [r-tracker-linux-x64.tar.gz](https://github.com/Rowuni/R-Tracker/releases/latest/download/r-tracker-linux-x64.tar.gz) |

Unpack the archive and run `r-tracker`: the app opens in your browser at `http://localhost:18742`. Close the program window to stop it. Launching it again while it runs just reopens the tab.

Every [release](https://github.com/Rowuni/R-Tracker/releases) includes a `SHA256SUMS.txt` file to check your download.

> [!NOTE]
> The executables are not signed.
> - **Windows** shows "Windows protected your PC": click **More info**, then **Run anyway**.
> - **macOS**: launch the program once, then click **Open Anyway** in **System Settings › Privacy & Security**.

### From source

You need [Node.js](https://nodejs.org) 22.22 or later.

```bash
git clone https://github.com/Rowuni/R-Tracker.git
cd R-Tracker
npm install
npm run app
```

| Command | Effect |
|---|---|
| `npm run app` | Builds the interface and opens the app |
| `npm run demo` | Starts with fictitious applications, in a throwaway database |
| `npm run package` | Builds the executable for your system in `release/` |

### Update

The app checks once a week for a new version (you can turn this off). A dot then appears on **About** in the menu.

- **Executable**: the **Install version…** button downloads the new version, checks its fingerprint, replaces the program and restarts R-Tracker. The old version is kept next to it until the next start. On macOS and Linux the new version runs without a window: **Settings**, **Stop R-Tracker** stops it. From version 2.1.0 or older, or if the program's folder cannot be written to, replace the program by hand.
- **Source**: stop the app (`Ctrl+C`), then run `git pull`, `npm ci` and `npm run app`.

Your data stays where it is in both cases.

### Try it first

On an empty tracker, the dashboard offers **Try it with sample data**: about twenty fictitious applications. A banner flags them, and one click removes them.

## Features

| | |
|---|---|
| **Pipeline** | Drag, rename, recolor, add or delete columns. Defaults: To sort, Idea, To apply, Applied, Interview, Accepted, Rejected, Withdrawn. Each column has a meaning (sent, interview, rejection…), which keeps follow-ups and statistics right. |
| **Dashboard** | Weekly goals, follow-ups to do, deadlines, upcoming interviews, response rate and week-by-week pace. |
| **Follow-ups** | After a few weeks without news (4 by default), suggests a last follow-up or moving the application to **No answer**. |
| **Statistics** | Funnel up to the offer, response time, response and interview rates by source, tag and work mode. |
| **Several searches** | "Internship", then "Full-time": separate applications, statistics and profile. A finished search can be archived. |
| **Application details** | Link, contact, notes, interest, deadline and history. Company and position duplicates are flagged. |
| **Ideas** | Companies and leads to look into, before they become applications. |
| **Calendar** | Interviews and calls to Google Calendar, Outlook or Apple Calendar, or as an `.ics` file. |
| **Import and export** | Import Excel, OpenDocument, CSV, JSON or pasted text, reviewed by you before anything is added. Export Excel, CSV or JSON, plus full backups. |
| **Notifications** | Morning summary, reminder an hour before an interview, deadlines, offers found. |
| **Appearance** | Light or dark theme, ten palettes, date format of your choice. |
| **Keyboard** | `Ctrl+K` search, `N` new application, `Ctrl+S` save. |

Notifications arrive while the app is running. With the executable, check **Start R-Tracker when I log in** in Settings: it then runs without a window. A guided tour walks you through the app on first use.

## Find offers with an AI

Describe your search once in **AI search** (role, topics, location, remote work, dates, pay, and how much each criterion matters). This profile drives the three ways to search.

<div align="center">
<img src="docs/en/profil.png" width="720" alt="Search profile, with the weight of each criterion">
</div>

| Method | What you need | How offers arrive |
|---|---|---|
| **Copy a prompt** | An AI that searches the web (ChatGPT, Claude, Gemini…) | The AI returns an Excel file or text, which you import |
| **Search from the app** | [Claude Code](https://code.claude.com/docs/en/setup) installed and signed in | Straight into **Offers to sort** |
| **Connect your AI (MCP)** | Claude Code, Claude Desktop or Codex | The AI reads and updates your tracker during the conversation |

In **Offers to sort**, you decide on each offer with the arrow keys, rate it (`1` to `5`), open it with `O` and undo with `Z`. A weekly goal helps you keep the pace.

With Claude Code, **scheduled search** searches on its own on the days and at the time you choose, then notifies you. The app must be running then; a missed slot is caught up at the next start.

More prompts are ready: target companies, sort offers, convert an old spreadsheet, write an application, follow up, prepare an interview.

<details>
<summary><strong>Connect an AI over MCP: the tools it gets</strong></summary>

The **AI search**, **Connect an AI** page shows the configuration to copy, with the paths for your machine.

| Tool | Purpose |
|---|---|
| `get_search_brief` | Read your profile and the offers already tracked |
| `add_offers` | Add offers to sort, without duplicates |
| `get_overview` | Take stock: follow-ups, interviews, figures |
| `find_applications`, `get_application` | Search and read an application |
| `update_application` | Change a status or complete an application |
| `log_event` | Log a follow-up, an interview, a call |

No tool deletes data. ChatGPT and Claude in the browser cannot reach a local server: use the prompt to copy.

</details>

## Browser extension

**Add to R-Tracker** puts the job ad you are reading into **To sort**, in one click or with `Alt+Shift+S`.

- Fields prefilled from LinkedIn, Indeed, Welcome to the Jungle, HelloWork, APEC and most job sites, for you to check before adding.
- Warns you if the offer or the company is already tracked.
- **I applied** button to move the offer to **Applied** without opening the app.
- Optionally, a **Tracked** badge next to ads you already track on LinkedIn, Indeed and Welcome to the Jungle. Access to these sites is only requested when you turn it on, and can be revoked.

It works with Chrome, Edge, Brave and Opera. Until it is published in the extension stores:

1. Download [r-tracker-extension.zip](https://github.com/Rowuni/R-Tracker/releases/latest/download/r-tracker-extension.zip) (or **Settings**, **Browser extension**), and unpack it into a folder you will keep.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and pick that folder.

After an update, replace the folder's content, then click **Reload** under the extension.

The extension only talks to R-Tracker, on your computer. It can add an offer and move an offer not yet sent to **Applied**: it does not read your notes, change anything else or delete anything.

## Data and privacy

### What leaves your computer

None of your data as long as you use neither an AI nor a synced folder. The weekly update check queries GitHub without sending anything from your tracker.

| If you… | What is sent |
|---|---|
| copy a prompt | your profile and, if the box stays checked, the names of tracked companies and positions |
| search from the app | the same, to Anthropic, with your Claude Code account |
| connect an AI over MCP | everything it reads in your tracker, notes and contacts included |
| pick a synced folder | a copy of all your data, to the sync service |

The details are in the [privacy policy](PRIVACY.md#privacy-policy).

> [!IMPORTANT]
> The app has no authentication: it only listens on `127.0.0.1`. Do not expose it on a network.

### Where the data is

| Installation | Folder |
|---|---|
| Source | `data/`, inside the repository (ignored by git) |
| Executable, Windows | `%APPDATA%\R-Tracker` |
| Executable, macOS | `~/Library/Application Support/R-Tracker` |
| Executable, Linux | `$XDG_DATA_HOME/r-tracker`, otherwise `~/.local/share/r-tracker` |

- A `.bak` copy is made before each format change.
- Errors are written to `r-tracker.log`: **About**, **Open the error log**.
- **Automatic backups**: a copy every day the data changes, and before each restore or deletion. The 7 most recent are kept and can be restored from **Settings**.
- **Several computers**: pick the same synced folder (OneDrive, Dropbox, iCloud Drive, Google Drive) on each one. The app offers to take newer data. There is no merge: work on one computer at a time.
- A database from the former Stage Tracker (`data/stage.db`) is picked up on first launch.

<details>
<summary><strong>Environment variables</strong></summary>

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | App port | `18742` |
| `STAGE_DB` | Database path | `data/r-tracker.db`, or the folder above for the executable |
| `STAGE_DATA_DIR` | Executable data folder | see the table above |
| `STAGE_WEB_DIR` | Built interface folder | `dist/` |
| `STAGE_NOTIFICATIONS` | `off` to turn system notifications off | on |
| `STAGE_CLAUDE_BIN` | Path to Claude Code if it is not found | looked up in `PATH` |

</details>

## Contributing

Contributions are welcome: fixes, features, translations, documentation.

- [Contributing guide](CONTRIBUTING.md) (in French; issues and pull requests in English are fine): setup, checks, architecture.
- [Code of conduct](CODE_OF_CONDUCT.md).
- [Report a bug or suggest an idea](https://github.com/Rowuni/R-Tracker/issues/new/choose).
- [Changelog](CHANGELOG.md).

**Stack**: TypeScript, React, Tailwind CSS, Express, SQLite (`node:sqlite`), Vite, Vitest and Playwright.

## Security

Never report a vulnerability in a public issue: follow the [security policy](SECURITY.md).

## License

R-Tracker is free, with no ads and no purchases, and its code is open, under the [CC BY-NC-SA 4.0](LICENSE) license:

- you may use, copy, modify and redistribute it, crediting the original project;
- no commercial use is allowed, of the app or of a modified version;
- a modified version must be shared under the same license.

Contact: [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com).
