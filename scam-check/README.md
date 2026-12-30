# Is This Link a Scam?

Paste a link, or the whole WhatsApp, SMS or email it came in, and see who really
owns the address and whether it uses a known trick. Written for the scams that go
round in South Africa: bank alerts, SARS refunds, parcel fees, SASSA grants, fake
jobs and voucher forwards.

![A road sign that reads: Is this link a scam? Paste it before you tap it.](share.png)

## Try it

* **In your browser:** https://jacquessmit557.github.io/sa-toolbox/scam-check/
* **On your own computer:** download this project (green Code button, Download ZIP),
  unzip it and open `index.html`. That is the whole installation.

It works offline and nothing you paste leaves your device. The page carries a rule
that tells the browser to block it from sending data anywhere.

## Why this exists

Most fake messages can be spotted from the address alone, but only if you know
which part to read. `takealot.com.prize-win.example` has nothing to do with
Takealot, and most people have never been told why.

Link scanners exist, but they want you to upload the link, they say "suspicious"
without saying why, and they do not know what a SASSA scam looks like. This one
takes the address apart in front of you, so you can spot the next one without
help.

## What it does

* **Takes the address apart.** The owner is shown large. The decoys around it are
  small, hatched and labelled.
* **Gives one of three answers**: stop, caution or clear. Each has its own sign
  shape, so you do not need to see colour, and each comes with its reasons.
* **Reads a whole message.** Every link in it, up to twelve, gets its own answer,
  including links written without `https://`.
* **Knows the names scammers borrow** and the addresses that belong to them:
  South African banks, shops, couriers, networks, insurers and government.
* **Tells a brand from a word.** `apple-tree-guesthouse.co.za` is a guesthouse.
  Apple next to "support" or "verify" is something else.
* **Catches disguises**: misspellings, digits for letters, lookalike letters from
  other alphabets, a real address parked in front of another one, text before an
  @ sign, bare number addresses.
* **Follows wrapped links on paper.** An Outlook or Google link that carries the
  real address inside it is judged by that address. Nothing is opened.
* **Reads the wording**: urgency, OTP requests, codes sent "by mistake", refunds,
  fees before a job or loan, changed banking details, and a message that names one
  company but links to another.
* **Judges messages with no link**, such as "send me the code", fake rentals, fake
  proof of payment, fees for a job, and the boss who can't talk right now.
* **Reads Afrikaans as well as English**, though it knows fewer Afrikaans phrases.
* **Checks the sender** of a pasted email, if its address is in the text.
* **Writes a warning you can forward**, with the address broken up so nobody can
  tap it. Pasted links are never made tappable on the page either.

## Tests

Nothing to install.

```bash
node tests/run.js
```

Or open `tests/index.html` in a browser. Both run the same 709 assertions from
`tests/cases.js` and `tests/batches.js`. About half the messages are ordinary ones that must stay quiet:
small `.co.za` shops, municipalities, schools, news stories about scams, invoices
and calendar invites. A checker that cries wolf stops being used.

The fair question is how it does on a message it has never seen. So each batch below
was written by an AI model that was not shown the rules, and scored once before
anything was fixed:

| Batch of 120 (60 scams, 60 ordinary) | Scams missed | False alarms |
| --- | --- | --- |
| First | 34 | 0 |
| Second, after fixing the first | 22 | 0 |
| Third, after fixing the second | 13 | 2 |

Every mistake led to better rules, and all but two of those messages now get the
right answer. Expect the third row, not a perfect score, on a new message: about
one scam in five got past it.

## Changing the rules

Everything the checker knows about names and wording is in `js/rules.js`: brands
and their real addresses, short link services, form and site builders, bait words
and phrases, each with its points. Add to a list, change the `REVIEWED` date, add
a case to `tests/cases.js` and run the tests.

If a brand's name is also an everyday word, put it under `common`, not `words`.

## Project layout

```
index.html          Structure and copy
css/styles.css      One stylesheet, light and dark, no web fonts
js/rules.js         Brands, hosts and phrases, the part to edit
js/checker.js       The checks, with no page code in them
js/app.js           Puts the answer on the page
share.png           The picture shown when the page is shared
tests/              One set of assertions, two ways to run it
```

`js/checker.js` also loads in Node, so the same checks can sit behind a chat bot
or a form.

## Limitations, stated plainly

* It reads the address and the wording. It never opens the link, so it cannot
  see what is on the page.
* Clear means no known trick was found. It does not mean safe. A brand new scam on
  a clean looking address will pass.
* It does not use a blocklist or look up how old an address is, because both need
  a network call and this makes none.
* A real website that has been broken into still has a real address.
* The list of brands was written by hand. About two in three of the
  addresses were checked against public sources in December 2026. Companies change
  and add addresses. A name that is not on the list gets only the
  general checks.
* An honest business that shares a brand's name, or a reseller that uses it, gets
  caution. From the address alone it looks the same as a copy.
* Short links and online forms always get caution, honest ones included.
* The wording rules cover English and common Afrikaans. Scams in isiZulu, isiXhosa,
  Sesotho and other languages are judged on their links only.
* The company names are there to recognise fakes. This is not connected to any of
  them.

## Licence

MIT. See [LICENSE](LICENSE).
