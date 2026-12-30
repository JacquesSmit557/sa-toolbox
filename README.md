# SA Toolbox

Free tools for everyday South African admin. Each one is a page you open and use.
There is no account, and what you type into a page stays on your device.

![A steel parts cabinet. Each drawer label is a free tool](share.png)

**Use them online:** https://jacquessmit557.github.io/sa-toolbox/

<!-- tools: written by scripts/build.js -->
| Tool | What it does | Use it | Keep it |
| --- | --- | --- | --- |
| **[Is this link a scam?](scam-check/README.md)** | Paste a link, an SMS or a WhatsApp. See who really owns the address, and why it looks right or wrong. | [Open](https://jacquessmit557.github.io/sa-toolbox/scam-check/) | [Download, 250 KB](https://github.com/JacquesSmit557/sa-toolbox/raw/main/downloads/scam-check.zip) |
| **[Renewal Radar](renewal-radar/README.md)** | Licences, insurance, domains and warranties on one board, sorted by how soon they run out. | [Open](https://jacquessmit557.github.io/sa-toolbox/renewal-radar/) | [Download, 346 KB](https://github.com/JacquesSmit557/sa-toolbox/raw/main/downloads/renewal-radar.zip) |
| **[What will WhatsApp cost me?](whatsapp-cost/README.md)** | Type what you send in a month. Get a till slip in rand, with every assumption printed on it. | [Open](https://jacquessmit557.github.io/sa-toolbox/whatsapp-cost/) | [Download, 234 KB](https://github.com/JacquesSmit557/sa-toolbox/raw/main/downloads/whatsapp-cost.zip) |
| **[Contact List Cleaner](contact-cleaner/README.md)** | Turn a messy contact spreadsheet into a clean import file. Every correction is shown before you download. | [Open](https://jacquessmit557.github.io/sa-toolbox/contact-cleaner/) | [Download, 207 KB](https://github.com/JacquesSmit557/sa-toolbox/raw/main/downloads/contact-cleaner.zip) |
<!-- end of tools -->

New tools and updates are listed in [What changed](CHANGELOG.md).

## Keep your own copy

1. Download the tool you want from the table above. For all of them, press the
   green **Code** button and choose **Download ZIP**.
2. Unzip the file.
3. Open `index.html` in any browser.

It works without internet from then on.

## Ask for a tool

Is there something you do by hand every month?
[Tell me about it](https://github.com/JacquesSmit557/sa-toolbox/issues/new?template=tool-idea.yml).
The best tools here should come from real jobs. Everyone can read what you write
there, so leave out names, phone numbers and account numbers.

## What every tool here promises

* **It runs on your device.** The pages load nothing from the internet and send
  nothing. The one exception is the optional email reminder in Renewal Radar,
  which you set up yourself with your own mail account.
* **It says where its facts come from.** Rates, dates and rules sit in one file
  with their source and the day they were checked, and the page warns you when
  they may be out of date.
* **It says what it can't do.** Each tool has its own page with its limits.
* **It is tested.** Every tool has checks that run again with each change.

These tools are not legal, tax or financial advice.

## For developers

There is nothing to install and no build step inside a tool: plain HTML, CSS and
JavaScript.

```bash
node scripts/check.js     # the checks for the box and for every tool
node scripts/build.js     # makes the front page, downloads and tables again
```

To add or update a tool: run `node scripts/bring-in.js <folder> <name-in-the-box>`,
add its entry to `catalogue.json` and its emblem to `emblems/`, then build and
check. Nothing on the front page is written by hand.

```
catalogue.json     The list of tools and changes, the part to edit
scripts/           Bring a tool in, build the front page, check everything
emblems/           One small drawing for each tool
css/home.css       The front page
downloads/         One zip file for each tool, made by the build
<tool>/            Each tool, complete, with its own README and tests
```

## Licence

MIT. See [LICENSE](LICENSE). Use it, change it and share it, for paid work too.
