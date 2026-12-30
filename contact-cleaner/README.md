# Contact List Cleaner

Turns a messy contact spreadsheet into a CSV file that GoHighLevel can import. Every correction is shown with the old value struck out, the new one beside it and the reason underneath, and anything uncertain is left for you to decide.

## How to use it

1. On the GitHub page, choose **Code**, then **Download ZIP**, and unzip the folder.
2. Open `index.html` in Chrome, Edge, Firefox or Safari.
3. Press **Try a sample** to see it work on an invented list, or drop your own .csv file in.

There is nothing to install and no account to make.

## Why this exists

Contact lists arrive with phone numbers Excel has chewed, three spellings of the same person, dates that could be March or May, and a column that says who asked to be left alone. An import tool rejects some of that and quietly accepts the rest. Fixing it by hand takes an afternoon, and most quick fixes change things without telling you. This one tells you.

## What it does

1. **Bring the list in.** Drop a .csv file, choose one, or paste cells straight from a spreadsheet. It works out commas, semicolons, tabs or pipes, copes with older Excel files that break accents, and finds the row with the headings. A workbook (.xlsx) is refused with the steps to save it as CSV.
2. **Match the columns.** Guessed from the headings, in English and Afrikaans and in the forms Google Contacts and Outlook export, and always changeable. A column it does not know can stay as a custom field or be left out. ID numbers and bank details start as left out.
3. **Review.** Questions first, then every row marked up.
   - Phones become `+27821234567`. A 0 lost to Excel goes back, `(0)` and `0027` are understood, two numbers in one cell are split. A number Excel rounded to `2.78212E+11` is refused, because its last digits are gone.
   - Emails are put in lower case and stripped of names and `mailto:`. A slip such as `gmial.com` is a suggestion you accept or not.
   - Names in all capitals or all small letters are fixed, with care for van der Merwe, du Plessis, O'Brien, McDonald and Mchunu. Mixed case is left alone.
   - Dates become `YYYY-MM-DD`. If a column does not show whether the day or the month comes first, you are asked.
   - Countries become their two letter code, because the import refuses names such as USA.
   - Duplicates are joined on Contact ID, email or phone. The fullest row is kept, blanks are filled, and anything that disagrees is written in the log. One phone or one email with different names, even names as close as Jan and Janine, is a question, not a merge, and so are two different Contact IDs. The same name alone is only a hint.
   - If any copy of a person says do not contact, the merged contact says so too, and so does everyone else on that email address.
4. **Download.** The clean file, a change log, and the refused rows with reasons. Long lists are split at 10 000 rows.

Rows in always equals clean plus merged away plus refused, and the sum is on the page.

Nothing is uploaded or stored. The page carries a security policy that tells the browser to block its outgoing connections. Reload the page and the list is gone.

## Tests

`node tests/run.js`, or open `tests/index.html` in a browser. Both run the same cases. They include 120 cleaning runs on shuffled lists that check two promises: the totals always add up, and no email or phone that came in is missing from the clean file, the refused file and the log together. There is also a speed check on 10 000 rows.

## Changing the rules

- `js/fields.js` holds the import rules, the headings it recognises, the typing slips, the consent words, the file limits and the word written in the DND column. The date the rules were checked is at the top.
- `js/countries.js` holds the dialling rules. Add a country by adding a row.

The import rules were read from HighLevel's public help pages in December 2026: .csv only, one header row, at least a first name, an email or a phone, phones in E.164 form, one date format throughout, lists separated by commas. The pages disagree on size. One says 20 MB or 10 000 rows, another says 30 MB, so files are split at the smaller figure.

## Project layout

```
index.html        the page
css/styles.css    the look, light and dark
js/fields.js      import rules and word lists
js/countries.js   dialling rules
js/csv.js         reading and writing files, and the formula guard
js/phones.js  js/emails.js  js/names.js  js/dates.js    one kind of value each
js/cleaner.js     matching, merging, the report and the files
js/sample.js      the invented sample list
js/app.js         the page's behaviour
tests/            the cases and two ways to run them
```

Everything except `app.js` runs without a page.

## Limitations, stated plainly

- It checks that a number or address has the right shape. It cannot tell whether anyone answers it.
- A shape can fit the wrong person's number. If the original has two digits swapped, the result has them swapped too.
- Number rules are included for twelve countries. For others only the length is checked, and a number without its country code becomes a question.
- Fixing capitals is a best guess. MACDONALD becomes Macdonald, and a surname of two words without van, de or similar is split at the last word.
- HighLevel's help pages say a DND column switches off every channel but do not list the words it accepts. The tool writes "Yes". Import one contact first and check.
- Two contacts who share an email or a phone may be refused or combined by the import, unless your account allows duplicate contacts.
- A field with several choices must use commas for the import, not slashes. The tool cannot tell which of your columns those are, so check them yourself.
- Spaces around a value are trimmed without a line in the log.
- Text that starts like a formula gets an apostrophe in front in every file, so a spreadsheet cannot run it. That apostrophe will show after the import. Phone numbers are not affected.
- Files start with a byte order mark so that Excel shows accents correctly. If an import shows an odd character in the first heading, match that column by hand.
- Cleaning a list does not give you permission to message it. Under POPIA that is a separate question.

HighLevel and GoHighLevel belong to their owner. This tool is independent and not affiliated with them.

## Licence

MIT. See LICENSE.
