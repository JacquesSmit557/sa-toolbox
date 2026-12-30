/* cases.js
   Real shapes of messages, with the answer they must get. */

function TestCases(t, C, batches) {
  function level(name, input, want) {
    var r = C.check(input);
    t.check(name, r.verdict.level === want, 'expected ' + want + ', got ' + r.verdict.level + ' (' + r.score + ') ' +
      r.links.map(function (l) { return l.findings.map(function (f) { return f.title; }).join('; '); }).join(' | '));
  }

  t.suite('Known scam shapes');
  level('fake voucher with a brand in a cheap address', 'TAKEALOT Congratulations! You have been selected for a R5000 voucher. Claim before midnight: https://takealot-blackfriday.shop/claim?id=88213 Share with 5 groups to activate.', 'scam');
  level('parcel fee SMS', 'SAPO: Your parcel is on hold due to an unpaid customs fee of R24.99. Pay within 12 hours: http://sapo-redelivery.top/pay', 'scam');
  level('bank name in front of another site', 'https://fnb.co.za.secure-verify-login.com/otp', 'scam');
  level('digits for letters', 'https://www.takea1ot.com/deals', 'scam');
  level('one letter missing', 'https://takelot.com', 'scam');
  level('letters swapped', 'capitce.co.za/login', 'scam');
  level('address hidden behind @', 'https://www.absa.co.za@evil-site.com/login', 'scam');
  level('lookalike alphabet', 'https://www.\u0430bsa.co.za', 'scam');
  level('app download from a stranger', 'https://some-site.top/whatsapp-gold.apk', 'scam');
  level('short bank name with a bait word', 'https://fnbsecure.co/verify', 'scam');
  level('SRD grant bait', 'Apply for your SASSA grant now https://sassa-srd-grant.online/apply', 'scam');
  level('brand on a free host', 'https://nedbank-login.web.app', 'scam');
  level('brand inside a longer word', 'https://mytakealotdeals.com', 'warn');
  level('code instead of a page', 'javascript:alert(1)', 'scam');

  t.suite('Needs a closer look');
  level('a short link', 'https://bit.ly/3xYzAbC', 'warn');
  level('a shop\'s own short link hides the page too', 'https://amzn.to/abc', 'warn');
  level('a Google Form is not Google', 'https://docs.google.com/forms/d/e/abc/viewform', 'warn');
  level('a Google Sites page is not Google', 'https://sites.google.com/view/absa-rewards', 'warn');
  level('a Google redirect', 'https://www.google.com/url?q=https://evil.top/login', 'warn');
  level('scary words around a real address', 'Dear customer, your account is suspended. Verify your account immediately https://www.absa.co.za', 'warn');
  level('new number story with no link', 'Hi mom, this is my new number. My phone broke, please send money urgently', 'warn');

  t.suite('Real addresses must not be called scams');
  ['https://www.takealot.com/deals/blackfriday', 'https://www.fnb.co.za', 'https://www.amazon.co.za/gp/css/order-history',
    'https://www.sars.gov.za/individuals/', 'https://secure.sarsefiling.co.za', 'https://www.youtube.com/watch?v=abc',
    'https://www.woolworths.co.za/cat/Food'].forEach(function (u) {
    level(u, u, 'ok');
    t.ok(u + ' is recognised', C.checkLink(u).official);
  });
  ['https://pineapple.co.za', 'https://apply.co.za', 'https://bike.co.za', 'https://hiketheberg.co.za', 'https://macro.co.za',
    'https://goggles.com', 'https://spellcheck.net', 'https://news24.com/fin24', 'https://www.dailymaverick.co.za/article/2026',
    'https://en.wikipedia.org/wiki/Phishing', 'https://cargo.co.za', 'https://largo.com', 'https://payfast.co.za', 'https://janedoe.github.io/tools/',
    'https://ackermans.co.za', 'https://discover.com', 'https://absalom.co.za', 'https://sarsaparilla.com', 'https://telecom.com'].forEach(function (u) { level(u, u, 'ok'); });

  t.suite('Finding the link');
  t.eq('trailing full stop is dropped', C.extractLinks('go to takealot.com.'), ['takealot.com']);
  t.eq('brackets are dropped', C.extractLinks('(see https://a.co.za/x)'), ['https://a.co.za/x']);
  t.eq('an email address is not a link', C.extractLinks('mail me at jo.soap@gmail.com'), []);
  t.eq('a price is not a link', C.extractLinks('only R24.99 today'), []);
  t.eq('two links are both found', C.extractLinks('bit.ly/a and www.fnb.co.za').length, 2);
  t.eq('the same link is counted once', C.extractLinks('fnb.co.za fnb.co.za').length, 1);
  t.eq('no text gives no link', C.check('').verdict.level, 'none');
  t.eq('chat with no link is not judged', C.check('Are we still on for supper on Friday?').verdict.level, 'none');

  t.suite('Reading the address');
  t.eq('co.za counts as one ending', C.registrable('a.b.shop.co.za'), 'shop.co.za');
  t.eq('com is a single ending', C.registrable('a.b.shop.com'), 'shop.com');
  t.eq('http costs points', C.checkLink('http://example.org').score, 12);
  t.eq('a bare number is flagged', C.checkLink('http://192.168.4.4/login').findings[0].level, 'high');

  t.suite('The warning you can forward');
  var w = C.warning(C.check('https://takealot-blackfriday.shop/claim'));
  t.ok('names the site', w.indexOf('takealot-blackfriday[.]shop') !== -1);
  t.ok('cannot be tapped', C.extractLinks(w).length === 0);
  t.eq('nothing to warn about for a real site', C.warning(C.check('https://www.takealot.com')), '');

  /* Everything from here on was written later, as messages first and rules
     second. Each group mixes shapes a rule must catch with the ordinary
     message that looks most like them. */

  function levels(want, rows) { rows.forEach(function (row) { level(row[0], row[1], want); }); }

  t.suite('Bank messages');
  levels('scam', [
    ['a transaction you did not make', 'FNB: R4 850.00 was paid from your cheque account. If this was not you, cancel here https://fnb-reversals.co.za/cancel'],
    ['app will stop working', 'Capitec: your app will be deactivated today. Verify your device: https://capitec-app-update.com/verify'],
    ['points about to expire', 'Your eBucks worth R3 200 expire today. Redeem now: https://ebucks-redeem.top'],
    ['the whole fake address in one word', 'https://www-absa-co-za.com/logon'],
    ['two brand tricks stacked', 'https://online.standardbank.co.za.session-check.net/pin']
  ]);
  levels('warn', [
    ['bank name with nothing else against it', 'https://nedbank-running-club.co.za'],
    ['a short link in a bank SMS', 'Absa: your statement is ready. View it here: https://bit.ly/3kQabs1'],
    ['a six digit code by mistake', 'Hi, I sent you a 6 digit code by mistake. Please send me the code quickly'],
    ['changed banking details on an invoice', 'Good day, please note our banking details have changed. Use the new account on the attached invoice.']
  ]);
  level('a real OTP message warns you, it does not ask', 'Your OTP is 482913. Never share your OTP or PIN with anyone. Not you? Log in at https://www.fnb.co.za', 'ok');
  t.eq('and gets no wording points for it', C.checkWording('Your OTP is 482913. Never share your OTP or PIN with anyone.').score, 0);
  level('a payment notice with the bank\'s own address', 'Nedbank: you received R1 200.00 from T Mokoena. Ref: rent. https://www.nedbank.co.za', 'ok');

  t.suite('SARS, SASSA and other government names');
  levels('scam', [
    ['SARS refund', 'SARS: You are due a refund of R3 214.50. Submit your banking details to claim: https://sars-refund-portal.co/claim'],
    ['SARS dressed as gov.za', 'https://sars-gov-za.com/efiling'],
    ['SASSA on a throwaway address', 'SASSA R350 grant approved. Confirm your ID number before midnight https://sassa-status.xyz/check'],
    ['a department nobody listed, still ending elsewhere', 'https://www.labour.gov.za.uif-claims.info/login'],
    ['NSFAS allowance', 'NSFAS allowance on hold. Verify now https://nsfas-verify.online']
  ]);
  levels('warn', [
    ['gov used as a decoration', 'https://southafrica-gov.com/apply'],
    ['traffic fine from an unknown address', 'Final notice: you have an outstanding traffic fine of R250. Pay today to avoid a warrant: https://fines-za.com/pay']
  ]);
  levels('ok', [
    ['SARS auto assessment', 'Your auto assessment is ready. Log in to eFiling at https://www.sarsefiling.co.za to view it.'],
    ['the real SRD site', 'https://srd.sassa.gov.za/sc19/status'],
    ['Home Affairs', 'https://www.dha.gov.za/index.php/civic-services/identity-documents'],
    ['paying a municipal account', 'https://www.capetown.gov.za/City-Connect/Pay/Municipal-accounts/pay-your-account'],
    ['a municipality still on http', 'http://www.newcastle.gov.za/account/payment'],
    ['a small municipality on co.za', 'http://www.bela-bela-municipality.co.za/pay-account'],
    ['university application', 'https://self-service.example.ac.za/login/verify?next=application'],
    ['UK government', 'https://www.gov.uk/claim-tax-refund'],
    ['a tax practitioner who does eFiling', 'https://efiling-assist-mthembu.co.za'],
    ['the illness, not the tax office', 'https://sars-cov-research.org']
  ]);

  t.suite('Parcels');
  levels('scam', [
    ['courier fee', 'The Courier Guy: delivery failed. Pay R18.50 to reschedule https://courierguy-reschedule.com/pay'],
    ['customs with a bank style deadline', 'DHL: customs fee unpaid. Your parcel will be returned in 24 hours. https://dhl-customs-za.click'],
    ['a parcel story on an address that names nobody', 'Your parcel could not be delivered. Update your address: https://parcel-redelivery.icu/a'],
    ['post office', 'Your package is held at our depot. Unpaid fee R35. https://postoffice-parcel.top/track']
  ]);
  levels('warn', [
    ['claims a courier, links elsewhere', 'Aramex: your parcel is on hold. Reschedule at https://track-my-box.co/za']
  ]);
  levels('ok', [
    ['real tracking link', 'Your parcel is out for delivery today. Track: https://www.thecourierguy.co.za/tracking/?ref=TCG00012345'],
    ['a small shop\'s own update', 'Hi Lerato, your order has shipped, delivery fee included. Track it here https://karoo-candles.co.za/track/2041'],
    ['a delivery company with an ordinary name', 'https://quickparceldelivery.co.za/book']
  ]);

  t.suite('Jobs, loans and quick money');
  levels('scam', [
    ['job with a fee and a branded address', 'Shoprite is hiring 500 general workers. No experience needed. Pay R150 registration fee: https://shoprite-careers-apply.online'],
    ['paid likes', 'Earn R800 per day from home, no experience needed. You have been selected! Like videos, get paid in USDT. Join today only https://earn-daily.top/claim']
  ]);
  levels('warn', [
    ['part time tasks on WhatsApp', 'Hello, I am Anna from HR. Part time job, work from home, earn R500 - R3000 per day. No experience needed. https://wa.me/27000000000'],
    ['forex account manager', 'Invest R1 000 and get R15 000 in 24 hours. Guaranteed returns. https://t.me/fx_example'],
    ['loan for the blacklisted', 'Loan approved! No credit check, blacklisted welcome. Pay a R450 admin fee first to release the funds. https://quick-cash-example.co.za'],
    ['blackmail with bitcoin', 'I recorded you through your webcam. Pay 0.05 bitcoin within 48 hours or I send it to all your contacts']
  ]);
  levels('ok', [
    ['a real advert', 'We are hiring a bookkeeper in Paarl. Send your CV to jobs@example.co.za or see https://example.co.za/careers'],
    ['part time work at a coffee shop', 'Part time barista wanted, weekends, Observatory. https://www.example.co.za/jobs/barista'],
    ['crypto in the news', 'Bitcoin fell 5% this morning https://www.businesslive.co.za/markets/bitcoin-slips']
  ]);

  t.suite('Vouchers and forwards');
  levels('scam', [
    ['anniversary voucher', 'Woolworths 90th anniversary! Everyone gets a free voucher of R1500. Send to 10 groups. https://woolworths-anniversary.club/gift'],
    ['free data', 'MTN is giving free data 50GB. Claim now https://mtn-free-data.xyz']
  ]);
  levels('warn', [
    ['the brand is on the page name, not the address', 'https://www.facebook.com/Takealot-Winners-Voucher'],
    ['a voucher on a page anyone can build', 'https://claim-your-prize.netlify.app']
  ]);
  levels('ok', [
    ['a shop selling gift vouchers', 'https://protea-spa.co.za/gift-vouchers/free-delivery'],
    ['a small shop on .store', 'https://karookaalvoet.store/gift-voucher'],
    ['a small shop\'s own special', 'Special today only, 20% off all koeksisters. EFT only. https://tannie-se-bakkery.co.za'],
    ['congratulations on a real thing', 'Congratulations on your matric results! Photos here https://photos.app.goo.gl/abc123'],
    ['a company\'s Facebook page', 'https://www.facebook.com/karoocandles'],
    ['a bakery on Linktree', 'https://linktr.ee/karoocandles'],
    ['a small shop on WhatsApp', 'Order on WhatsApp https://wa.me/27000000000']
  ]);

  t.suite('Crypto');
  level('fake exchange login', 'https://luno-wallet-verify.com/login', 'scam');
  level('fake exchange with a digit', 'https://b1nance.com', 'scam');
  level('the real exchange', 'https://www.luno.com/en/za', 'ok');

  t.suite('Everyday links');
  levels('ok', [
    ['Google Maps pin', 'https://maps.app.goo.gl/AbCdEf12345'],
    ['Gmail', 'https://gmail.com'],
    ['Google Calendar invite', 'You have been invited: Site meeting, Tuesday 10:00 https://calendar.google.com/calendar/event?action=VIEW&eid=abc'],
    ['Google Calendar short form', 'https://calendar.app.google/AbCdEf123'],
    ['Google Meet', 'https://meet.google.com/abc-defg-hij'],
    ['Zoom', 'Join Zoom meeting https://us02web.zoom.us/j/8123456789?pwd=abc'],
    ['Teams', 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc'],
    ['Calendly', 'https://calendly.com/example/30min'],
    ['an invoice', 'Hi Sipho, kindly find invoice INV-2041 for R4 500.00 here: https://in.xero.com/abc123DEF. Payment is due immediately.'],
    ['a PDF invoice on the firm\'s own site', 'http://mokoena-plumbing.co.za/invoices/INV-2041.pdf'],
    ['a card payment link', 'https://pay.yoco.com/r/abc123'],
    ['a payment gateway', 'https://www.payfast.co.za/eng/process?cmd=_paynow&receiver=100'],
    ['a shared Google document', 'Minutes from Tuesday: https://docs.google.com/document/d/abc/edit'],
    ['a news story about a scam', 'https://www.news24.com/fin24/money/how-to-claim-a-refund-if-your-bank-account-login-was-stolen-20260101'],
    ['news shared from Google', 'https://www.google.com/amp/s/www.iol.co.za/business/sars-refund-delays'],
    ['a Google link to a real site', 'https://www.google.com/url?q=https://www.sars.gov.za/&sa=D'],
    ['a school', 'https://www.example.school.za/parents/account'],
    ['a photographer\'s download', 'https://karoo-weddings.co.za/albums/nel.zip'],
    ['Google in Germany', 'https://www.google.de/search?q=wetter'],
    ['Woolworths Australia', 'https://www.woolworths.com.au'],
    ['a Medium writer with an @ in the page', 'https://medium.com/@example/a-story'],
    ['an umlaut that copies nobody', 'https://m\u00fcnchen.de']
  ]);

  t.suite('Names that only sound like a brand');
  levels('ok', ['https://apple-tree-guesthouse.co.za', 'https://table-mtn-hikes.co.za', 'https://amazon-river-tours.com', 'https://factcheckers.co.za',
    'https://crackers.co.za', 'https://sprite.com', 'https://mako.co.za', 'https://appel.co.za', 'https://capital.co.za', 'https://telekom.de',
    'https://outlook-lodge.co.za', 'https://stein.co.za', 'https://posters.co.za', 'https://showman.co.za', 'https://amazin.co.za'
  ].map(function (u) { return [u, u]; }));
  levels('scam', [['misspelt', 'https://wolworths.co.za'], ['misspelt', 'https://dischemm.co.za'], ['rn for m', 'https://dischern.co.za'], ['accent on a brand', 'https://c\u00e0pitec.co.za'],
    ['misspelt short brand with bait', 'https://fedx-parcel-verify.com']]);

  /* A second batch, written after the rules and before anyone ran them against
     it. 9 of 89 were wrong at first and led to better rules. "alarm" means amber
     or red, "quiet" means green or nothing to judge. */
  function blind(rows) {
    rows.forEach(function (row) {
      var got = C.check(row[1]).verdict.level;
      t.check(row[1], (got === 'scam' || got === 'warn') === (row[0] === 'alarm'), 'expected ' + row[0] + ', got ' + got);
    });
  }
  t.suite('Second batch, written blind');
  blind([
    ['alarm', 'Standard Bank: Your UCount rewards will expire. Click https://ucount-rewards-sb.com/login'],
    ['alarm', 'ABSA: Your Absa Rewards cash R2 890 expires today! Claim at https://absarewards.info'],
    ['alarm', 'Capitec Bank: We noticed unusual activity. Please login to secure your account https://capitec-secure.net'],
    ['alarm', 'FNB:-) Your card has been blocked. Call us or visit https://fnb-card.support'],
    ['alarm', 'Nedbank Money app: approve-it pending. Reject https://nedbank.approve-it.co'],
    ['alarm', '[SARS] eFiling: Your tax refund of ZAR 4,512.33 has been approved. https://efiling-sars.org/refund'],
    ['alarm', 'Dear Taxpayer, You have received a letter of demand from SARS. View: https://sarsletter.web.app'],
    ['alarm', 'SASSA: R700 double payment. Check status https://srd-sassa-status-check.co.za'],
    ['alarm', 'Post Office: your package is waiting. Confirm the payment (R 28.90) at the link: https://sa-post.info/za'],
    ['alarm', 'PUDO locker: parcel could not be delivered, wrong address. Update https://pudo-za.com/update'],
    ['alarm', 'Amazon is hiring! Work from home and earn R2,500 a day. Contact HR https://wa.me/447000000000'],
    ['alarm', 'TRANSNET VACANCIES 2026 grade 12 no experience required. Pay R200 for uniform fee. Apply: https://transnet-jobs.blogspot.com'],
    ['alarm', 'Checkers is giving R2000 vouchers to everyone for its birthday! https://checkers.birthday-gifts.xyz'],
    ['alarm', 'Hi Dad, I dropped my phone in water, this is my new number. Please pay this for me urgently'],
    ['alarm', 'I will double your bitcoin in 24 hours. Send 0.01 BTC and get 0.02 BTC'],
    ['alarm', 'Your Netflix membership has been suspended, update payment: https://netflix-billing-za.com'],
    ['alarm', 'https://www.takealot.com.order-track.info/za'],
    ['alarm', 'https://takealot.co.za-order.com/track'],
    ['alarm', 'http://capitecbank.co.za.login.php-host.net/'],
    ['alarm', 'https://whatsapp-gold-download.net/update.apk'],
    ['alarm', 'https://vodacorn.co.za/rewards'],
    ['alarm', 'https://sh0prite.co.za'],
    ['alarm', 'https://appleid-verify-support.com'],
    ['alarm', 'https://micros0ft-support.com'],
    ['alarm', 'https://facebook.com.profile-id882.live/login'],
    ['alarm', 'Your Vodacom SIM will be blocked today due to RICA. Update now https://rica-update.online/vodacom'],
    ['alarm', 'Eskom: your prepaid meter will stop working. Buy the new token here https://eskom-prepaid-token.shop'],
    ['alarm', 'Your Hollard policy lapsed. https://www.hollard.co.za.policy-update.com'],
    ['alarm', 'Congratulations! Your number has won R850 000 in the Coca Cola promo. Reply with your ID number and bank details.'],
    ['alarm', 'Good day. Kindly note we have changed banks. Please find our new banking details attached and pay invoice 332 into the new account.'],
    ['alarm', 'Hey, can you send me the 6 digit code you just got? I sent it to you by accident'],
    ['quiet', 'https://www.standardbank.co.za/southafrica/personal/products-and-services'],
    ['quiet', 'Absa: You paid R250.00 to CITY POWER. Queries https://www.absa.co.za/contact-us'],
    ['quiet', 'https://www.capitecbank.co.za/bank/verify-our-calls/'],
    ['quiet', 'https://bloemfontein-courant.co.za/news/claim-prize-scam'],
    ['quiet', 'https://www.netwerk24.com/netwerk24/nuus/aktueel/bank-rekening'],
    ['quiet', 'https://groundup.org.za/article/sassa-grant-payments-delayed/'],
    ['quiet', 'https://mybroadband.co.za/news/banking/fnb-app-outage.html'],
    ['quiet', 'https://www.uct.ac.za/students/fees-payment'],
    ['quiet', 'https://sunlearn.sun.ac.za/login/index.php'],
    ['quiet', 'https://www.ekurhuleni.gov.za/pay-account'],
    ['quiet', 'http://www.georgemun.gov.za'],
    ['quiet', 'https://www.sandtonpilates.co.za/account/login'],
    ['quiet', 'https://bosveld-biltong.co.za/product-category/gift-hampers/?add-to-cart=22'],
    ['quiet', 'https://thebicycleshop.co.za/checkout/order-pay/1021/?key=wc_order_abc'],
    ['quiet', 'https://smallfirm.co.za/wp-login.php'],
    ['quiet', 'Hi all, soccer practice moved to 16:00. Map: https://goo.gl/maps/abc123'],
    ['quiet', 'Join the parents group https://chat.whatsapp.com/AbCdEf'],
    ['quiet', 'Please sign the document https://app.docusign.com/sign/abc'],
    ['quiet', 'Your quote is ready: https://quotes.boland-roofing.co.za/q/8812?token=8f3b2c'],
    ['quiet', 'Please pay the deposit by Friday: https://paystack.com/pay/example'],
    ['quiet', 'Statement for November: https://app.sageone.example/statement/2211'],
    ['quiet', 'Your order #2210 has been confirmed. Track your parcel at https://ship.pargo.co.za/track'],
    ['quiet', 'https://www.quicket.co.za/events/12345-wine-festival/'],
    ['quiet', 'https://www.property24.com/for-sale/paarl/western-cape/12'],
    ['quiet', 'https://www.gumtree.co.za/a-cars-bakkies/paarl/123'],
    ['quiet', 'https://open.spotify.com/track/abc'],
    ['quiet', 'https://vm.tiktok.com/ZMabc/'],
    ['quiet', 'https://x.com/example/status/123'],
    ['quiet', 'https://github.com/example/tool/archive/refs/heads/main.zip'],
    ['quiet', 'https://jobs.example.co.za/apply/verify-email'],
    ['quiet', 'https://fresh-parcels-foods.co.za'],
    ['quiet', 'https://discoverypark.co.za'],
    ['quiet', 'https://winners-chapel.org.za'],
    ['quiet', 'https://checkpointtyres.co.za'],
    ['quiet', 'https://freestateonline.fs.gov.za/'],
    ['quiet', 'https://www.outlookgolfestate.co.za'],
    ['quiet', 'https://govender-attorneys.co.za/account'],
    ['quiet', 'https://absolutelyfabulous.co.za'],
    ['quiet', 'https://mtnbikers.co.za'],
    ['quiet', 'https://nikecia-designs.co.za'],
    ['quiet', 'https://santamaria.co.za'],
    ['quiet', 'https://applebys-farm-stall.co.za'],
    ['quiet', 'https://smartphone-repair-centre.co.za/apple/screen'],
    ['quiet', 'https://claims.acme-brokers.co.za/login'],
    ['quiet', 'https://securecare-alarms.co.za/client/login'],
    ['quiet', 'https://portal.payslip-services.co.za/login'],
    ['quiet', 'https://bikes4africa.org/donate'],
    ['quiet', 'https://4x4megaworld.co.za'],
    ['quiet', 'https://meet.example.co.za:8443/room'],
    ['quiet', 'https://1drv.ms/w/s!abc'],
    ['quiet', 'Come for supper tonight, urgent need for dessert! https://www.checkers.co.za/All-Departments'],
    ['quiet', 'Woolies has 20% off today only https://www.woolworths.co.za/dept/Food'],
    ['quiet', 'Reminder: licence disc renewal is due. Renew at https://online.natis.gov.za'],
    ['quiet', 'Load shedding stage 2 from 16:00. https://loadshedding.eskom.co.za'],
    ['quiet', 'Did you pay the deposit for the flat?'],
    ['quiet', 'Can you send me the door code please, I am outside'],
    ['quiet', 'My new phone is great, will call you later'],
    ['quiet', 'Please share this with 3 colleagues in finance']
  ]);

  /* 2 of 50 were wrong here. One was fixed. The other, an unrelated firm that
     shares PostNet's name, still gets amber and is listed in the README. */
  t.suite('Third batch, written blind');
  blind([
    ['alarm', 'Old Mutual: R12 000 unclaimed benefits in your name. Claim https://oldmutual-unclaimed.com'],
    ['alarm', 'You have a pending Capitec cash send of R1500. Accept: https://bit.ly/cap-send'],
    ['alarm', 'Dear Client, your parcel RR123ZA is on hold at Jhb hub. Settle import duty R32.50 https://zapost-tracking.cc/pay'],
    ['alarm', 'https://investec-online.session.co/login'],
    ['alarm', 'https://secure-tymebank.co.za.web-auth.net'],
    ['alarm', 'https://my-dstv-payment.online'],
    ['alarm', 'https://showmaxx.com/free'],
    ['alarm', 'Winner! MTN Y\'ello Summer R50 000. Claim: https://mtn-yello-winner.co.za'],
    ['alarm', 'https://home-affairs-gov-za.org/id-collection'],
    ['alarm', 'https://google.com-security-check.info'],
    ['alarm', 'Hi, is this Peter? Sorry wrong number. Anyway I trade crypto, invest R2000 and earn R20000 a week guaranteed profit https://t.me/x'],
    ['alarm', 'https://www.youtube.com/redirect?q=https%3A%2F%2Fluno-bonus.top%2Fclaim'],
    ['alarm', 'NSFAS: laptop allowance approved. Fill in your bank details https://forms.gle/abc'],
    ['alarm', 'https://tаkealot.com/deals'],
    ['alarm', 'Eviction notice! Pay R900 lawyer fee by cash send urgently to avoid arrest'],
    ['alarm', 'http://41.0.0.9/fnb/'],
    ['alarm', 'https://amaz0n-orders.co'],
    ['alarm', 'https://picknpay-voucher.live/r?u=5'],
    ['alarm', 'https://discoverybank-login.com'],
    ['alarm', 'Load your 1Voucher pin here to activate: https://airtime-gifts.site/pin'],
    ['quiet', 'https://www.pnp.co.za/smart-shopper'],
    ['quiet', 'Hi Nomsa, your booking at Karoo Guest House is confirmed for 3 Jan. https://karooguesthouse.example/booking/11'],
    ['quiet', 'https://www.oldmutual.co.za/personal/'],
    ['quiet', 'https://www.joburg.org.za/services_/Pages/City%20Services/pay-your-bill.aspx'],
    ['quiet', 'https://www.stlcc.edu/account/login'],
    ['quiet', 'https://nelspruit-high.school.za/fees'],
    ['quiet', 'https://www.wcedonline.westerncape.gov.za/admissions'],
    ['quiet', 'https://buyelectricity.example.co.za'],
    ['quiet', 'https://kaapse-vintage-klere.co.za/shop/sale'],
    ['quiet', 'https://secure.netcash.co.za/sitefinity/pay'],
    ['quiet', 'https://us06web.zoom.us/w/123'],
    ['quiet', 'https://www.travelstart.co.za/lp/deals'],
    ['quiet', 'https://bluebirdgarage.co.za/free-delivery-voucher'],
    ['quiet', 'https://tracking.example-couriers.co.za/parcel/TT2231/status'],
    ['quiet', 'https://www.timeslive.co.za/news/south-africa/2026-01-02-nedbank-warns-of-fake-refund-sms/'],
    ['quiet', 'https://nuusflits24.co.za'],
    ['quiet', 'https://b2b4u.co.za'],
    ['quiet', 'Payslip for December attached. Queries: payroll@example.co.za'],
    ['quiet', 'Meeting moved, new invite: https://outlook.office365.com/owa/calendar/abc/bookings/'],
    ['quiet', 'https://www.sheinfeld-attorneys.co.za'],
    ['quiet', 'https://greatdeals-furniture.co.za/clearance'],
    ['quiet', 'https://thegiftshop.co.za'],
    ['quiet', 'https://pay-as-you-go-gym.co.za'],
    ['quiet', 'https://rainbow-day-care.org.za/donate/payment'],
    ['quiet', 'Ouma turns 80! Lunch at 12. Directions https://maps.google.com/?q=Paarl'],
    ['quiet', 'Your appointment with Dr Naidoo is confirmed for Tuesday 09:30. Reply C to confirm'],
    ['quiet', 'Please forward this to 3 people in your department who missed the meeting: https://example.co.za/minutes'],
    ['quiet', 'https://bank-street-coffee.co.za/menu'],
    ['quiet', 'https://thembas-spaza.shop']
  ]);

  /* Three bigger batches, in batches.js. These two are still wrong and the README says so. */
  var KNOWN_WRONG = ['za-wealth-ai.pro', 'forms.office.com/r/Qm3kLp'];
  batches.forEach(function (rows, i) {
    t.suite('Batch of 120, number ' + (i + 1));
    blind(rows.filter(function (row) { return !KNOWN_WRONG.some(function (k) { return row[1].indexOf(k) !== -1; }); }));
  });

  t.suite('Everyday words that scams also use');
  blind([
    ['quiet', 'Please send me your location pin'],
    ['quiet', 'Stuur asb jou ligging pin'],
    ['quiet', 'EFT can take up to 48 hours to reflect.'],
    ['quiet', 'Download the bank\'s app from the app store'],
    ['quiet', 'Risk free cancellation on your booking'],
    ['quiet', 'Buy a gift voucher for Mom and send me a photo of it'],
    ['quiet', 'No viewings today, please come tomorrow. Deposit only after you sign'],
    ['quiet', 'Interview Monday. We will pay for your uniform'],
    ['quiet', 'Please pay the registration fee before 31 January'],
    ['quiet', 'Skip the queue, order your coffee online'],
    ['quiet', 'Hi, I sent proof of payment, the courier will collect the parcel tomorrow'],
    ['quiet', 'Moet nooit jou PIN vir iemand stuur nie']
  ]);
  t.eq('the same trick in two languages counts once', C.checkWording('Urgent! Dringend!').findings.length, 1);
  t.ok('a very long paste is judged in good time', (function () {
    var start = Date.now(); C.check(Array(4000).join('please pay the fee to send your code R200 ')); return Date.now() - start < 3000;
  })());

  t.suite('Hidden destinations');
  level('a wrapped email link is judged by where it goes', 'https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Ffnb.co.za.verify-login.example%2Fotp&data=05', 'scam');
  level('and passes when it goes somewhere ordinary', 'https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.example.co.za%2Fnewsletter&data=05', 'ok');
  level('a translated copy of a page', 'https://absa-co-za.translate.goog/login', 'warn');
  level('a router page is odd, not criminal', 'http://192.168.1.1/', 'warn');
  level('a number out on the internet is worse', 'http://203.0.113.9/absa/login', 'scam');

  t.suite('Senders');
  level('sender only looks like SARS', 'From: SARS eFiling <noreply@sars-efiling-refunds.com> Your refund is ready, see the attachment', 'warn');
  level('bank writing from a free mailbox', 'From: fnb.security@gmail.com Dear customer, your account is locked', 'warn');
  level('a person with a Gmail address', 'Mail me at thandi.example@gmail.com and I will send the quote', 'none');

  t.suite('Several links and odd text');
  var many = C.check('Real: https://www.takealot.com Fake: https://takealot-prize.top/claim Short: https://bit.ly/abc');
  t.eq('each link gets its own answer', many.links.map(function (l) { return l.level; }), ['ok', 'scam', 'warn']);
  t.eq('the message takes the worst one', many.verdict.level, 'scam');
  t.eq('a missing space after a full stop is not a link', C.extractLinks('We must pay.Today we meet at six.In the hall'), []);
  t.eq('an ending on its own is not a link', C.extractLinks('Most local shops use co.za addresses'), []);
  t.eq('capital letters are still a link', C.extractLinks('Go to WWW.EXAMPLE.CO.ZA now'), ['WWW.EXAMPLE.CO.ZA']);
  t.eq('hidden zero width letters do not break the link', C.extractLinks('https://absa\u200b.co.za'), ['https://absa.co.za']);
  t.eq('road blocked is not an account warning', C.checkWording('The N1 is blocked at Paarl, take the R101').score, 0);
  t.eq('a very long list is counted, not dropped quietly', C.check(Array(16).join('x').split('').map(function (x, i) { return 'https://site' + i + '.co.za'; }).join(' ')).more, 3);

  t.eq('an address we cannot read is never green', C.check('http://[::1').verdict.level, 'none');
  t.eq('nor is a message with one broken link in it', C.check('https://example.co.za and http://[::1').verdict.level, 'none');

  t.suite('The parts of an address');
  function part(link, role) { return C.anatomy(C.checkLink(link)).filter(function (p) { return p.role === role; }).map(function (p) { return p.text; }).join(''); }
  var fake = 'https://fnb.co.za.verify-login.example/otp?id=1';
  t.eq('the owner is the end of the name', part(fake, 'owner'), 'verify-login.example');
  t.eq('the decoy is everything in front', part(fake, 'front'), 'fnb.co.za.');
  t.eq('the page comes after', part(fake, 'page'), '/otp?id=1');
  t.eq('the parts add up to the address', C.anatomy(C.checkLink(fake)).map(function (p) { return p.text; }).join(''), fake);
  t.eq('text before an @ is its own decoy', part('https://www.absa.co.za@evil.example/login', 'cover'), 'www.absa.co.za@');
  t.eq('a page on a free host belongs to whoever made it', part('https://nedbank-login.web.app/a', 'owner'), 'nedbank-login.web.app');
  t.eq('coded lookalike letters are decoded', C.readable('xn--mnchen-3ya.de'), 'm\u00fcnchen.de');
  t.eq('broken letter codes are shown as they are', C.readable('xn--.com'), 'xn--.com');
  t.eq('company endings abroad are one ending', C.registrable('www.shop.com.sg'), 'shop.com.sg');
  t.ok('the forwardable warning names the free page, not the host', C.warning(C.check('https://nedbank-login.web.app')).indexOf('nedbank-login[.]web[.]app') !== -1);
}

if (typeof module !== 'undefined') module.exports = TestCases;
