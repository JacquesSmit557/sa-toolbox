# Renewal Radar

A departures board for everything that expires: licences, insurance, domains,
certificates, warranties. What is due next is at the top, the next twelve months
are on one strip, and a calendar file or an email can do the reminding.

![The Renewal Radar board with sixteen invented sample items](docs/preview.png)

## Try it

* **In your browser:** <https://jacquessmit557.github.io/sa-toolbox/renewal-radar/>, on a phone or a computer.
* **On your own computer:** press **Code**, then **Download ZIP** at the top of this page. Unzip it
  and double click `index.html`. That is the whole installation.

Press **Try a sample** to see it filled in. The list you type stays in the browser you typed it in,
so the online copy and a downloaded copy each keep their own.

A separate Python script in `notifier/` can email you the same reminders on a
schedule. You only need it if you want the emails.

## Why this exists

The cost of forgetting is never the renewal fee. It is the fine, the rejected
claim, the expired certificate found during an audit, or the domain that lapsed
quietly and took the email with it.

There is no shortage of apps that could hold this information. The reason it
ends up in nobody's app is that it is spread across a wallet, a filing cabinet,
three email inboxes and a registrar dashboard. The only thing that works is a
single boring list with dates, sorted by urgency, that shouts at you before the
date rather than after it.

This is that list.

## What it does

* **Shows what is next** in large figures, with anything already expired directly
  underneath.
* **Draws the next twelve months** as a strip with one mark per item. Tap it, or
  use the arrow keys and Enter, to jump to the item in the list.
* **Groups the list by urgency**: expired, within 7, 30 and 90 days, and further
  out. Each group has its own word and shape as well as its colour.
* **Handles renewal cycles** from monthly to ten yearly. Press **Renewed** and the
  date rolls forward, clamped to the end of the month: 31 January goes to 28
  February, and then back to 31 March.
* **Adds up the cost**, per year and month by month, in whole cents.
* **Undoes the last change**, including a delete, an import and a cleared board.
* **Writes a calendar file** with a repeating event per item and alarms at 90, 30
  and 7 days, for Google Calendar, Outlook or Apple Calendar.
* **Reads and writes CSV**, and saves a JSON backup that also feeds the emails.
* **Searches and filters** by text, category and urgency.

Press **Try a sample** for sixteen invented items dated around today.

## Spreadsheets, in and out

**Files, Bring in, Spreadsheet (CSV)** reads a file with a header row. Only two columns are required, a
name and an expiry date. Everything else is optional and matched on the header
name, ignoring case, spaces and punctuation, so `Expiry Date`, `expiry_date` and
`EXPIRYDATE` all land in the same place.

| Column | Also accepted as | Required |
| --- | --- | --- |
| name | item, title, what | yes |
| expires | expiry, expiry date, due date, renewal date, valid until | yes |
| category | type, kind, group | no |
| cycle | renews, renewal, repeat, frequency, every | no |
| cost | price, amount, fee, value | no |
| owner | who, where, provider, supplier, vendor, issuer | no |
| url | link, website | no |
| notes | note, comment, remarks, details | no |

Dates are never guessed. `2026-09-11` is always clear. `15/11/2026` can only be day
first and `11/15/2026` can only be month first, so one date like that settles the
whole file, and the import says which line settled it. If a file holds dates such
as `04/05/2026` and nothing in it settles the order, you are asked before anything
is imported.

Costs may carry a rand sign and thousands separators. A cost that could be read
two ways, such as `1.234`, is refused. A renewal cycle can be a key (`annual`,
`halfYear`) or words (`every year`, `6 months`), and one it does not recognise gets
the row refused. Commas, semicolons, tabs and an Excel `sep=` line all work.

Nothing is overwritten. An imported row that matches an item already on the
radar, by name and expiry date, is reported as a duplicate and left out, and so
is a row repeated inside the file itself. Rows it cannot use are listed with the
line number and the reason.

`data/sample-import.csv` is a working example with faults left in on purpose.
Bring in `data/sample-data.json` as a backup first, then the CSV: four rows are
added, two are duplicates and one has an impossible date. (**Load the sample** moves
its dates to suit today, so use the file for this one.)

The CSV that comes out has the same columns, so it can be edited and brought back.
Any cell that a spreadsheet would run as a formula gets an apostrophe in front,
which the import takes off again. It starts with a byte order mark so that Excel
reads accented names correctly.

## Email reminders

The web app is the place you edit. The notifier is the thing that pokes you.

```bash
# 1. Files, Take out, Backup (JSON). Save the file as notifier/items.json
# 2. See what is due, without sending anything
python3 notifier/remind.py notifier/items.json --check

# 3. Look at the email that would be sent
python3 notifier/remind.py notifier/items.json --dry-run

# 4. Check the settings before trusting them to a schedule
cp notifier/config.example.env notifier/.env   # then edit it
python3 notifier/remind.py --check-config

# 5. Send for real
python3 notifier/remind.py notifier/items.json
```

`--check`, `--dry-run` and `--check-config` never open a connection. With no
file named it looks for `$RADAR_ITEMS`, then `items.json`, and falls back to
`data/sample-data.json`, so `python3 notifier/remind.py --dry-run` shows you
what the email looks like before you have exported anything. The sample is only
ever shown. A real run with no items file stops with an error.

`--check-config` reads the settings and either lists what is missing or prints
what it would use. It never prints the password, only whether one is set, and an
error from the mail server has the password taken out before you see it.

On a day when nothing crosses a threshold there is no email to show, so
`--dry-run` says so and names the next date that does send, which you can then
pass to `--today`.

```
SMTP_HOST   the mail server to send through, required
SMTP_PORT   587 for starttls, 465 for ssl, default 587
SMTP_USER   the account to log in as, leave empty for a server that needs no login
SMTP_PASS   the password for that account, an app password for Gmail
SMTP_FROM   the From address, falls back to SMTP_USER
SMTP_TO     one address, or several separated by commas, required
SMTP_TLS    starttls, ssl or none, default starttls
RADAR_ITEMS optional default path to the exported items file
```

Environment variables win over the file, so a scheduled job can override one
setting without editing anything.

It emails when an item is 90, 30, 7, 1 and 0 days out, and then every seven days
while it stays overdue. A state file records what has already been sent, so a
daily schedule sends one email when something crosses a threshold rather than
the same email every morning. Renewing an item resets its reminders, because the
state key includes the expiry date.

Test any date without waiting for it:

```bash
python3 notifier/remind.py notifier/items.json --check --today 2026-12-08
```

Standard library only. No packages to install.

### Running it on a schedule

Linux or macOS, every morning at seven:

```cron
0 7 * * * cd /path/to/renewal-radar && /usr/bin/python3 notifier/remind.py notifier/items.json
```

Windows, using Task Scheduler:

```
Program:   python
Arguments: notifier\remind.py notifier\items.json
Start in:  C:\path\to\renewal-radar
Trigger:   Daily at 07:00
```

## Tests

Two suites, neither of which needs anything installed.

```bash
# The browser half: dates, renewal cycles, the calendar file, CSV in and out,
# storage that is full or blocked. Open tests/index.html in a browser, or:
node tests/run.js

# The notifier: reminder windows, the message, the settings, the command line,
# header injection and leaked passwords. SMTP is faked, so nothing leaves the machine.
python3 -m unittest discover -s notifier/tests
```

`tests/index.html` opens straight from the filesystem and reports pass or fail
for every assertion. `tests/run.js` runs the same file of assertions from a
terminal and exits non zero on a failure. It has a few more, because only the
terminal can change its time zone to test midnight in Johannesburg. The two share `tests/cases.js`, so
there is one copy of the expectations.

## Changing the rules

The urgency bands, renewal cycles, categories and reminder days are lists at the
top of `js/model.js`. `LEAD_TIMES` and `OVERDUE_EVERY` also exist in
`notifier/remind.py`, and a test fails if the two disagree. There are no rates in
here: every amount is one you typed.

## Privacy and storage

* Items live in this browser's local storage. Nothing is uploaded, there is no
  account and no server.
* The web app makes no network requests at all. The notifier makes exactly one:
  the SMTP connection to your own mail server, when you ask it to send.
* `.gitignore` excludes `notifier/.env`, `notifier/items.json` and
  `notifier/state.json`, so real data and a real password cannot be committed by
  accident.
* Browser clean ups can wipe local storage without warning, so take a backup now
  and then. If the browser is full or blocks storage, the page says so.
* **Remove everything** deletes the list from the browser. Undo works until you
  close the page.

## Project layout

```
index.html              Structure and copy
css/styles.css          One stylesheet, dark and light, no web fonts
js/storage.js           Local storage, validation, full and blocked browsers
js/model.js             Dates, bands, cycles, money, the strip, the calendar file
js/csv.js               CSV in and out, validation, duplicates, formula guard
js/app.js               Rendering and events
js/sample-data.js       Sixteen invented starter items
data/sample-data.json   The same items as a backup file
data/sample-import.csv  An example spreadsheet, faults included
docs/preview.png        The picture at the top of this page
tests/index.html        The browser test page
tests/cases.js          Every assertion, shared by both runners
tests/harness.js        The assertions and the results view
tests/run.js            The same suite from a terminal
notifier/remind.py      Email reminders, standard library only
notifier/tests/         unittest suite with SMTP faked
notifier/config.example.env   SMTP settings template
```

`model.js`, `csv.js` and `storage.js` never touch the page, so they load in Node
as well as in a browser.

## Limitations, stated plainly

* Reminders only fire when the notifier actually runs. If the machine is off at
  seven in the morning, that day's check does not happen. The calendar export
  exists precisely so you are not depending on one mechanism.
* There is no shared or multi user mode. Two people tracking the same items
  means two exports, or one file on a shared drive and one machine running the
  notifier.
* Costs are in rand and stay as you typed them. The totals are an estimate and know
  nothing about next year's increase.
* The calendar file is a snapshot. Change an item and you need to export again, and
  not every calendar replaces the old event. An expired item that repeats goes in
  at its next date, with a line in the description saying it was not renewed.
* The app trusts the dates you enter. It has no way to check a licence against
  the issuing authority.
* A file that mixes day first and month first dates cannot be read correctly in one
  go. You pick one order, and dates impossible in that order are refused.
* Duplicate detection matches on the name and the expiry date exactly. The same
  policy entered twice under two different names is two items.
* The strip shows one mark per item, at its next date. A monthly item is one mark,
  not twelve. The month by month amounts do count all twelve.
* The day of the month is remembered through a short February in the JSON backup,
  but not in the CSV.
* Search is a plain text match across the name, category, provider and notes.
  There is no query syntax.

## Licence

MIT. See [LICENSE](LICENSE).
