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
- **A real app**: installs on Windows, macOS and Linux, with its own window and an icon near the clock.
- **AI-assisted, if you want it**: ready-to-copy prompts for ChatGPT, Claude, Gemini and others, or an MCP server.
- **Bilingual**: English and French interface. It follows your browser language, and you can change it in **Settings**.

| Pipeline | Offer sorting |
|---|---|
| <img src="docs/en/pipeline.png" alt="Column pipeline, one card per application"> | <img src="docs/en/tri.png" alt="Sorting an offer with the keyboard: discard, later, idea or to apply"> |

*Screenshots show fictitious data.*

## Install

### App (recommended)

| System | Download | Install |
|---|---|---|
| Windows 10 and 11 | [R-Tracker-Setup.exe](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-Setup.exe) | Run it: R-Tracker installs for you only, without administrator rights, and opens. |
| macOS (Apple Silicon) | [R-Tracker-arm64.dmg](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-arm64.dmg) | Open it and drag R-Tracker into **Applications**. |
| Linux (Debian, Ubuntu) | [R-Tracker-amd64.deb](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-amd64.deb) | `sudo apt install ./R-Tracker-amd64.deb` |
| Linux (others) | [R-Tracker-x86_64.AppImage](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-x86_64.AppImage) | Make it executable (`chmod +x`), then run it. |

R-Tracker opens in its own window. Links to job offers open in your usual browser.

**Closing the window does not stop it**: R-Tracker stays near the clock (in the menu bar on macOS) for your reminders. Click its icon to reopen the window. To stop it, choose **Quit** from the icon menu. To make closing the window quit R-Tracker, untick **Keep R-Tracker running when its window is closed** in **Settings**.

Every [release](https://github.com/Rowuni/R-Tracker/releases) includes a `SHA256SUMS.txt` file to check your download.

> [!NOTE]
> The app is not signed.
> - **Windows** shows "Windows protected your PC": click **More info**, then **Run anyway**.
> - **macOS**: launch R-Tracker once, then click **Open Anyway** in **System Settings › Privacy & Security**.
> - **Ubuntu 24.04 and later**: prefer the `.deb`. The system stops the AppImage from starting its window sandbox.

> [!IMPORTANT]
> **Were you using the `r-tracker` executable (version 2.2.0 or older)?** Close it, install the new app, then delete the old file. Your data is picked up as is. If you had connected an AI (MCP), copy its configuration block again from **AI search**.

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
| `npm run desktop` | Opens the desktop app, with the project's data (`data/`) |
| `npm run package` | Builds the installer for your system in `release/` |

### Update

The app checks once a week for a new version (you can turn this off). A dot then appears on **About** in the menu.

- **App, on Windows and with the AppImage**: the **Install version…** button downloads the new version, checks its fingerprint, installs it and restarts R-Tracker.
- **App, on macOS and with the `.deb`**: download the new version and install it over the current one.
- **Source**: stop the app (`Ctrl+C`), then run `git pull`, `npm ci` and `npm run app`.

Your data stays where it is in both cases.

### Uninstall

Leaving should stay simple: no form, no questions about your reasons.

**From the app**: **Settings › Danger zone › Uninstall R-Tracker**. R-Tracker closes and removes itself, along with its start at login.

- By default, **your data is kept**: it is picked up again if you reinstall R-Tracker.
- To delete it too, turn on **Also delete my data** and type `SUPPRIMER`. This erases the database, the automatic backups in the data folder, the error log and the window settings.
- If you chose another folder for backups (OneDrive, Dropbox…), its copies are deleted only if you ask, and only the ones from this computer: copies from other computers and your other files stay.

**Without using the app**:

| System | Remove the app | Remove by hand |
|---|---|---|
| Windows | **Settings › Apps › R-Tracker › Uninstall**. A question offers to delete your data too (`No` by default). | Nothing: the start at login is removed. |
| macOS | Drag R-Tracker from **Applications** to the trash. | `~/Library/LaunchAgents/io.github.r-tracker.plist`, if you had turned on start at login. |
| Linux, `.deb` | `sudo apt remove r-tracker` | `~/.config/autostart/r-tracker.desktop`, if you had turned on start at login. |
| Linux, AppImage | Delete the `.AppImage` file. | The same `r-tracker.desktop` file. |

In every case, **data is never deleted silently**: to erase it without using the app, delete the folder listed in [Where the data is](#where-the-data-is).

### Try it first

On an empty tracker, the **guided tour** shows about twenty fictitious applications and removes them when you leave it: what you typed or set stays.

## Features

| | |
|---|---|
| **Pipeline** | Drag, rename, recolor, add or delete columns. Defaults: To sort, Idea, To apply, Applied, Interview, Accepted, Rejected, Withdrawn. Each column has a meaning (sent, interview, rejection…), which keeps follow-ups and statistics right. |
| **Dashboard** | Weekly goals, follow-ups to do, deadlines, upcoming interviews, response rate and week-by-week pace. |
| **Follow-ups** | After a few weeks without news (4 by default), suggests a last follow-up or moving the application to **No answer**. |
| **Statistics** | Funnel up to the offer, response time, response and interview rates by source, tag and work mode. |
| **Incoming call** | `Ctrl+Alt+R`, even with the window closed: three letters are enough to find the application and note the call. |
| **Interview notebook** | Questions asked, how it went, salary mentioned and promised answer date, with its reminder. Questions already asked help you prepare the next interview. |
| **Contacts** | Who you know in each company, and when to catch up. |
| **Ready-made answers** | Availability, introduction, links: copied in one click, here or from the extension. |
| **Offers to check** | When sorting, points out what deserves a look before applying: fees requested, contact through a private messaging app, a company that never answered. |
| **Pause** | Reminders and goals suspended for a few days, with nothing overdue when you return. |
| **Shareable summary** | A picture of your search in numbers, without any company, position or date. |
| **Several searches** | "Internship", then "Full-time": separate applications, statistics and profile. A finished search can be archived. |
| **Application details** | Link, contact, notes, interest, deadline and history. Duplicates (same company, position and location) are flagged. |
| **Ideas** | Companies and leads to look into, before they become applications. |
| **Calendar** | Interviews and calls to Google Calendar, Outlook or Apple Calendar, or as an `.ics` file. |
| **Import and export** | Import Excel, OpenDocument, CSV, JSON or pasted text, reviewed by you before anything is added. Export Excel, CSV or JSON, plus full backups. |
| **Notifications** | Morning summary, reminder an hour before an interview, deadlines, offers found. |
| **Appearance** | Light or dark theme, ten palettes, date format of your choice. |
| **Keyboard** | `Ctrl+K` search, `N` new application, `Ctrl+Alt+R` incoming call, `Ctrl+S` save. |

Notifications arrive while the app is running, even with its window closed. Check **Start R-Tracker when I log in** in Settings: it then starts without a window, with its icon near the clock. A guided tour walks you through the app on first use.

## Find offers with an AI

Describe your search once in **AI search** (role, contract types, industry, your city and the travel time you accept, remote work, dates, pay, and how much each criterion matters). This profile drives both ways to search.

<div align="center">
<img src="docs/en/profil.png" width="720" alt="Search profile, with the weight of each criterion">
</div>

| Method | What you need | How offers arrive |
|---|---|---|
| **Copy a prompt** | An AI that searches the web (ChatGPT, Claude, Gemini, Mistral, Perplexity, Copilot…) | The AI returns an Excel file or text, which you import |
| **Connect your AI (MCP)** | Claude Code, Claude Desktop or Codex | The AI reads and updates your tracker during the conversation |

In **Offers to sort**, you decide on each offer with the arrow keys, rate it (`1` to `5`), open it with `O` and undo with `Z`. A weekly goal helps you keep the pace.

More requests are already written in **Ready-made prompts**: target companies, sort offers, convert an old spreadsheet, write an application, follow up, prepare an interview.

<details>
<summary><strong>Connect an AI over MCP: the tools it gets</strong></summary>

The **AI search**, **Connect an AI** page shows the configuration to copy, with the paths for your machine.

| Tool | Purpose |
|---|---|
| `get_search_brief` | Read your profile and criteria |
| `add_offers` | Add offers to sort, without duplicates |
| `get_overview` | Take stock: follow-ups, interviews, figures |
| `find_applications`, `get_application` | Search and read an application |
| `update_application` | Change a status or complete an application (needs your permission) |
| `log_event` | Log a follow-up, an interview, a call (needs your permission) |

No tool deletes data. Changing what is already there is refused until you turn on **Let the connected AI change the tracker** (same page). ChatGPT and Claude in the browser cannot reach a local server: use the prompt to copy.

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
4. The first time you click the extension, paste the **pairing code** shown in R-Tracker, **Settings**, **Browser extension**.

After an update, replace the folder's content, then click **Reload** under the extension.

The extension only talks to R-Tracker, on your computer. It can add an offer and move an offer not yet sent to **Applied**: it reads your ready-made answers to copy them, but not your notes or contacts, and does not change anything else or delete anything.

## Data and privacy

### What leaves your computer

None of your data as long as you use neither an AI nor a synced folder. The weekly update check queries GitHub without sending anything from your tracker.

| If you… | What is sent |
|---|---|
| copy a prompt | your profile and, if the box stays checked, the tracked companies, positions and locations |
| connect an AI over MCP | everything it reads in your tracker, notes and contacts included |
| pick a synced folder | a copy of all your data, to the sync service |

The details are in the [privacy policy](PRIVACY.md#privacy-policy).

> [!IMPORTANT]
> The app only listens on `127.0.0.1`: do not expose it on a network. Only its window and the paired extension can talk to it: a browser does not get the installed app's interface. From source, open the one-time link shown in the terminal (`npm run app` does it for you). `npm run serve -- --disconnect` disconnects the browsers already linked.
>
> Your data is not encrypted: turn on disk encryption (BitLocker, FileVault or LUKS), especially on a laptop.

### Where the data is

| Installation | Folder |
|---|---|
| Source | `data/`, inside the repository (ignored by git) |
| App, Windows | `%APPDATA%\R-Tracker` |
| App, macOS | `~/Library/Application Support/R-Tracker` |
| App, Linux | `$XDG_DATA_HOME/r-tracker`, otherwise `~/.local/share/r-tracker` |

- A `.bak` copy is made before each format change, then deleted after 30 days.
- With the app, the `electron/` subfolder keeps the window's settings: size, language, theme.
- Errors are written to `r-tracker.log`: **About**, **Open the error log**.
- **Automatic backups**: a copy every day the data changes, and before each restore or deletion. The 7 most recent are kept and can be restored from **Settings**.
- **Several computers**: pick the same synced folder (OneDrive, Dropbox, iCloud Drive, Google Drive) on each one. The app offers to take newer data. There is no merge: work on one computer at a time.
- A database from the former Stage Tracker (`data/stage.db`) is picked up on first launch.

<details>
<summary><strong>Environment variables</strong></summary>

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | App port | `18742` |
| `STAGE_DB` | Database path | `data/r-tracker.db`, or the folder above for the app |
| `STAGE_DATA_DIR` | App data folder | see the table above |
| `STAGE_WEB_DIR` | Built interface folder | `dist/` |
| `STAGE_NOTIFICATIONS` | `off` to turn system notifications off | on |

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
