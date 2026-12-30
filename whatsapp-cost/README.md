# What Will WhatsApp Cost Me?

Type what your business sends in a month and get the bill in rand, printed like a
till slip, with every assumption on it. It is for South African businesses that
send through the WhatsApp Business Platform, the API used by CRMs, chatbots and
bulk senders. The ordinary WhatsApp Business phone app is not charged.

![The calculator with an invented online shop filled in](preview.png)

**How to use it:** press the green Code button, choose Download ZIP, unzip it and
open `index.html` in any browser. There is nothing to install.

## Why this exists

From 1 October 2026 two things that used to be free are charged: ordinary replies
after the first 1,000 a month on each phone number, and utility messages sent
while a customer's 24 hour window is open. The rates are published in US dollars,
with bands, free tiers and free windows, and the answer most people want is one
number in rand.

## What it does

* **Prices a whole month**: replies, utility, marketing and authentication, with
  the count, what was free, what was charged and at which rate.
* **Compares it with the same month at the old prices**, before 1 October 2026.
* **Shows the next message**: how many free replies are left, and what one more of
  each kind costs. It does not suggest sending one kind as another, because Meta
  decides the category from what the message says.
* **Prices one campaign**: messages sent, share delivered, share who reply, the
  total, and the cost of each reply.
* **Adds what your bank and provider add**: exchange rate, bank spread, a fee per
  message, a fee per month, and VAT on either side if you tick it.
* **Takes free ad windows off first**, for people who arrive from a click to
  WhatsApp ad or a Facebook page button.
* **Copies a plain text summary**, prints to one page or a PDF, and makes a link
  that carries the numbers.
* **Warns you when its rates may be out of date**, from 1 April 2027.
  Meta's 1 January 2027 update leaves South Africa as it is.

Nothing is stored and nothing is sent. The link holds the numbers in the part of
the address after the `#`, which browsers do not send to a server.

## The rates

US dollars per message delivered to a South African number. Meta only, before VAT
and provider fees. In effect from 1 October 2026, checked 30 December 2026.

| Message | Now | Before 1 October 2026 |
| --- | --- | --- |
| Marketing | 0.0379 | 0.0379 |
| Utility | 0.0095 | 0.0076, free in an open 24 hour window |
| Authentication | 0.0095 | 0.0076 |
| Replies (service) | 0.0095 after 1,000 free per number per month | free |
| Authentication, international | 0.0200, shown but not used in any sum | not listed |

Sources:

* Meta, "Pricing on the WhatsApp Business Platform", developer page
* Three published copies of the 1 October 2026 rate card for South Africa, which
  agree with each other: calypso.so, ik.io and chatmaxima.com
* [HighLevel's notice of the 1 January 2027 update](https://ideas.gohighlevel.com/announcements/whatsapp-message-rates-update-for-january-1-2027),
  which changes only India, Indonesia and Colombia
* cosend.app, a published copy of the 1 January 2027 rate card, with the same
  South African rates

**The limits of the volume bands come from only one of those copies, calypso.so.**
The discounted rates themselves also match chatmaxima.com. Check the limits against
Meta's own rate card before you rely on them. They only matter above
100,000 utility or 300,000 authentication messages in a month.

The exchange rate starts at R17.73 to the dollar, the reference rate on
23 December 2026. Change it to today's.

## Tests

```bash
node tests/run.js
```

Or open `tests/index.html` in a browser. Both run the same assertions from
`tests/cases.js`. The worked examples are done by hand in the comments, to the
cent, so you can follow them with a pocket calculator.

## Changing the rates

Everything is in `js/rates.js`: rates, bands, dates, sources, the exchange rate
and the VAT percentage. Rates are whole micro-dollars, so `37900` means
US$0.0379. When Meta publishes a new card:

1. Move the rates in `current` to `previous` if you want the comparison to follow.
2. Put the new rates in `current`.
3. Update `effectiveFrom`, `checked` and `nextPossibleChange`.
4. Update the worked examples in `tests/cases.js` by hand, then run the tests.

Some wording on the page describes the October 2026 change. Search `index.html`
for "October" when you do this.

## Project layout

```
index.html          Structure and copy
preview.png         The picture shown when somebody shares the link
css/styles.css      One stylesheet: light, dark and print
js/rates.js         Rates, bands, dates and sources, the part to edit
js/engine.js        The sums, in whole numbers, with no page code in them
js/inputs.js        Reads typed numbers, and the share link
js/format.js        Rand, dates, the assumptions and the copied summary
js/samples.js       Three invented businesses
js/app.js           Puts the answer on the page
tests/              One set of assertions, two ways to run it
```

Everything except `js/app.js` also loads in Node.

## How it rounds

Amounts are held as exact whole numbers and rounded once, half up, to the cent.
The lines on the slip are rounded for show, so when they add up to a cent more or
less than the total, the slip prints a rounding line.

## Limitations, stated plainly

* It is an estimate, not a quote. Your invoice from Meta or your provider wins.
* South African phone numbers only. Other countries have other rates.
* Bills come in US dollars or another supported currency. The rand figure is a
  conversion at the rate you type.
* Replies are taken as spread evenly over your phone numbers. If one number gets
  most of them, you use less of the free allowance and pay more.
* Replies in a free ad window are taken as not using up the free 1,000. That is
  this tool's reading, so check it on a real invoice.
* Bands count your whole business portfolio. This only knows what you type.
* The old price uses flat rates. Any volume discount from before October 2026 is
  not in it.
* A provider fee per message is counted on every delivered message. Yours may
  count differently.
* Whether VAT applies to Meta's charges is a question for your accountant.

Not affiliated with, endorsed by or connected to Meta or WhatsApp.

## Licence

MIT. See [LICENSE](LICENSE).
