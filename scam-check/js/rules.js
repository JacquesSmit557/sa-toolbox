/* rules.js
   Every list the checker uses, in one place. To teach it a new shop, bank or
   scam ending, edit this file and add a case to tests/cases.js. */

var Rules = (function () {
  'use strict';

  /* The day somebody last went through these lists by hand. Shown on the page. */
  var REVIEWED = '24 December 2026';

  /* Endings made of two parts, so shop.co.za is read as one name. Two letter
     countries with co, com, org and so on in front are worked out in
     checker.js. This list is for the ones that do not follow that pattern. */
  var MULTI_SUFFIX = ['co.za', 'org.za', 'gov.za', 'ac.za', 'net.za', 'web.za', 'nom.za', 'law.za', 'school.za', 'mil.za',
    'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'nhs.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'com.br', 'co.in', 'co.jp',
    'com.ng', 'co.ke', 'com.cn', 'com.mx', 'co.zw', 'co.bw', 'com.na', 'co.na', 'co.ls', 'co.sz', 'co.mz'];

  /* Endings that are handed out only after somebody checks who is asking. */
  var CHECKED_ENDINGS = [
    { re: /(^|\.)gov\.za$/, who: 'a South African government body' },
    { re: /(^|\.)ac\.za$/, who: 'a South African university or college' },
    { re: /(^|\.)school\.za$/, who: 'a South African school' },
    { re: /(^|\.)mil\.za$/, who: 'the South African military' },
    { re: /(^|\.)gov\.[a-z]{2}$|\.gov$/, who: 'a government' },
    { re: /(^|\.)(ac|edu)\.[a-z]{2}$|\.edu$/, who: 'a university or college' }
  ];

  /* The names scammers copy most in South Africa.
     domains  the addresses that really belong to it. The first is shown to the reader.
     words    names nobody uses by accident. One of these in a stranger's address counts.
     common   ordinary words that are also a brand (apple, checkers). These only
              count next to something else a fake would use.
     abroad   it runs sites in other countries, so google.de is not an alarm. */
  var BRANDS = [
    { name: 'Takealot', domains: ['takealot.com', 'takealot.group'], words: ['takealot'] },
    { name: 'Amazon', abroad: true, domains: ['amazon.co.za', 'amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.in', 'amazon.ca', 'amazon.com.au'], words: [], common: ['amazon'] },
    { name: 'SHEIN', domains: ['shein.com'], words: ['shein'] },
    { name: 'Temu', domains: ['temu.com'], words: ['temu'] },
    { name: 'Makro', domains: ['makro.co.za'], words: [], common: ['makro'] },
    { name: 'Checkers', domains: ['checkers.co.za', 'sixty60.co.za'], words: ['sixty60'], common: ['checkers'] },
    { name: 'Shoprite', abroad: true, domains: ['shoprite.co.za', 'shopriteholdings.co.za'], words: ['shoprite'] },
    { name: 'Pick n Pay', says: ['pnp'], domains: ['pnp.co.za', 'picknpay.com', 'picknpay.co.za'], words: ['picknpay'] },
    { name: 'Woolworths', abroad: true, domains: ['woolworths.co.za', 'woolworthsholdings.co.za'], words: ['woolworths', 'woolies'] },
    { name: 'Mr Price', domains: ['mrp.com', 'mrpricegroup.com'], words: ['mrprice'] },
    { name: 'Superbalist', domains: ['superbalist.com'], words: ['superbalist'] },
    { name: 'Incredible Connection', domains: ['incredible.co.za'], words: ['incredibleconnection'] },
    { name: 'HiFi Corp', domains: ['hificorp.co.za'], words: ['hificorp'] },
    { name: 'Clicks', domains: ['clicks.co.za'], words: [], common: ['clicks'] },
    { name: 'PEP', domains: ['pepstores.com'], words: ['pepstores'] },
    { name: 'Ackermans', domains: ['ackermans.co.za'], words: ['ackermans'] },
    { name: 'Dis Chem', domains: ['dischem.co.za'], words: ['dischem'] },
    { name: 'FNB', abroad: true, says: ['ebucks'], domains: ['fnb.co.za', 'ebucks.com'], words: ['fnb', 'ebucks'] },
    { name: 'Absa', abroad: true, domains: ['absa.co.za', 'absa.africa'], words: ['absa'] },
    { name: 'Standard Bank', abroad: true, domains: ['standardbank.co.za', 'standardbank.com'], words: ['standardbank'] },
    { name: 'Capitec', domains: ['capitecbank.co.za'], words: ['capitec', 'capitecbank'] },
    { name: 'Nedbank', domains: ['nedbank.co.za'], words: ['nedbank'] },
    { name: 'GoTyme Bank', says: ['gotyme', 'tymebank', 'tyme bank'], domains: ['gotyme.co.za', 'tymebank.co.za'], words: ['gotyme', 'gotymebank', 'tymebank'] },
    { name: 'Investec', domains: ['investec.com', 'investec.co.za'], words: ['investec'] },
    { name: 'African Bank', domains: ['africanbank.co.za'], words: ['africanbank'] },
    { name: 'Discovery', domains: ['discovery.co.za', 'discovery.bank'], words: ['discoverybank'] },
    { name: 'Old Mutual', domains: ['oldmutual.co.za', 'oldmutual.com'], words: ['oldmutual'] },
    { name: 'Sanlam', domains: ['sanlam.co.za', 'sanlam.com'], words: ['sanlam'] },
    { name: 'Santam', domains: ['santam.co.za'], words: ['santam'] },
    { name: 'OUTsurance', domains: ['outsurance.co.za'], words: ['outsurance'] },
    { name: 'Hollard', domains: ['hollard.co.za'], words: ['hollard'] },
    { name: 'Bidvest Bank', domains: ['bidvestbank.co.za', 'bidvest.co.za', 'bidvest.com'], words: ['bidvest', 'bidvestbank'] },
    { name: 'Payfast', domains: ['payfast.io', 'payfast.co.za'], words: ['payfast'] },
    { name: 'Ozow', domains: ['ozow.com'], words: ['ozow'] },
    { name: 'SARS', says: ['efiling'], domains: ['sars.gov.za', 'sarsefiling.co.za'], words: ['sarsefiling'], common: ['sars', 'efiling'] },
    { name: 'SASSA', domains: ['sassa.gov.za'], words: ['sassa'] },
    { name: 'Home Affairs', domains: ['dha.gov.za'], words: ['homeaffairs'], common: ['dha'] },
    { name: 'the UIF', says: ['uif'], domains: ['labour.gov.za', 'ufiling.co.za'], words: ['ufiling'], common: ['uif'] },
    { name: 'NSFAS', domains: ['nsfas.org.za'], words: ['nsfas'] },
    { name: 'AARTO', says: ['rtia'], domains: ['aarto.gov.za'], words: ['aarto', 'rtia'] },
    { name: 'SAPS', domains: ['saps.gov.za'], words: [], common: ['saps'] },
    { name: 'City of Johannesburg', says: ['city power', 'joburg water'], domains: ['joburg.org.za'], words: ['cityofjoburg', 'cityofjohannesburg', 'citypower'] },
    { name: 'City of Cape Town', domains: ['capetown.gov.za'], words: ['cityofcapetown'] },
    { name: 'Transnet', domains: ['transnet.net'], words: ['transnet'] },
    { name: 'Sasol', domains: ['sasol.com'], words: ['sasol'] },
    { name: 'Eskom', domains: ['eskom.co.za'], words: ['eskom'] },
    { name: 'SA Post Office', says: ['sapo', 'post office'], domains: ['postoffice.co.za'], words: ['sapostoffice'], common: ['sapo', 'postoffice'] },
    { name: 'DHL', abroad: true, domains: ['dhl.com', 'dhl.co.za'], words: ['dhl'] },
    { name: 'FedEx', domains: ['fedex.com'], words: ['fedex'] },
    { name: 'Aramex', domains: ['aramex.com', 'aramex.co.za'], words: ['aramex'] },
    { name: 'The Courier Guy', says: ['pudo'], domains: ['thecourierguy.co.za'], words: ['courierguy', 'thecourierguy'], common: ['pudo'] },
    { name: 'PostNet', domains: ['postnet.co.za'], words: ['postnet'] },
    { name: 'Pargo', domains: ['pargo.co.za'], words: ['pargo'] },
    { name: 'PayPal', domains: ['paypal.com'], words: ['paypal'] },
    { name: 'Luno', domains: ['luno.com'], words: ['luno'] },
    { name: 'Binance', domains: ['binance.com'], words: ['binance'] },
    { name: 'Apple', abroad: true, domains: ['apple.com', 'icloud.com'], words: ['icloud', 'appleid'], common: ['apple'] },
    { name: 'Microsoft', abroad: true, domains: ['microsoft.com', 'live.com', 'office.com', 'microsoftonline.com', 'outlook.com', 'office365.com', 'hotmail.com', 'bing.com'], words: ['microsoft', 'office365'], common: ['outlook'] },
    { name: 'Google', abroad: true, domains: ['google.com', 'google.co.za', 'youtube.com', 'youtu.be', 'gmail.com', 'google'], words: ['google', 'gmail'] },
    { name: 'Netflix', domains: ['netflix.com'], words: ['netflix'] },
    { name: 'WhatsApp', domains: ['whatsapp.com', 'whatsapp.net'], words: ['whatsapp'] },
    { name: 'Facebook', domains: ['facebook.com', 'fb.com', 'meta.com', 'messenger.com'], words: ['facebook'] },
    { name: 'Instagram', domains: ['instagram.com'], words: ['instagram'] },
    { name: 'LinkedIn', domains: ['linkedin.com'], words: ['linkedin'] },
    { name: 'Vodacom', abroad: true, domains: ['vodacom.co.za', 'vodacom.com', 'vodamail.co.za'], words: ['vodacom'] },
    { name: 'MTN', abroad: true, domains: ['mtn.co.za', 'mtn.com'], words: [], common: ['mtn'] },
    { name: 'Telkom', domains: ['telkom.co.za', 'telkomsa.net'], words: ['telkom'] },
    { name: 'Cell C', domains: ['cellc.co.za'], words: ['cellc'] },
    { name: 'DStv', says: ['showmax', 'multichoice'], domains: ['dstv.com', 'dstv.co.za', 'multichoice.com', 'multichoice.co.za'], words: ['dstv', 'multichoice', 'showmax'] },
    { name: 'eBay', abroad: true, domains: ['ebay.com'], words: ['ebay'] },
    { name: 'AliExpress', domains: ['aliexpress.com'], words: ['aliexpress'] },
    { name: 'Nike', abroad: true, domains: ['nike.com'], words: ['nike'] },
    { name: 'Adidas', abroad: true, domains: ['adidas.com', 'adidas.co.za'], words: ['adidas'] }
  ];

  /* Countries where a brand marked abroad may well run its own site. Endings
     that anyone buys for the look of them (.co, .me, .cc) are left out. */
  var COUNTRIES = ['uk', 'ie', 'de', 'fr', 'es', 'it', 'nl', 'be', 'pt', 'ch', 'at', 'pl', 'se', 'no', 'dk', 'fi', 'au', 'nz',
    'ca', 'us', 'mx', 'br', 'jp', 'in', 'ae', 'ng', 'ke', 'gh', 'ug', 'tz', 'zm', 'zw', 'bw', 'na', 'ls', 'sz', 'mz', 'mw'];

  /* Real companies' addresses where the page itself is made by a stranger, or
     that pass you on to somewhere else. The company name proves nothing here. */
  var BORROWED = [
    { host: 'docs.google.com', path: /^\/forms/, what: 'a Google Form', why: 'form' },
    { host: 'forms.gle', path: /^/, what: 'a Google Form', why: 'form' },
    { host: 'forms.office.com', path: /^/, what: 'a Microsoft Form', why: 'form' },
    { host: 'typeform.com', path: /^\/to\//, what: 'an online form', why: 'form' },
    { host: 'jotform.com', path: /^\/\d/, what: 'an online form', why: 'form' },
    { host: 'sites.google.com', path: /^/, what: 'a free Google Sites page', why: 'page' },
    { host: 'translate.goog', path: /^/, what: 'a copy of somebody\'s page shown through Google Translate', why: 'page' },
    { host: 'docs.google.com', path: /^/, what: 'a shared Google document', why: 'share' },
    { host: 'drive.google.com', path: /^/, what: 'a shared Google Drive file', why: 'share' },
    { host: 'photos.app.goo.gl', path: /^/, what: 'a shared Google Photos album', why: 'share' },
    { host: 'onedrive.live.com', path: /^/, what: 'a shared OneDrive file', why: 'share' },
    { host: '1drv.ms', path: /^/, what: 'a shared OneDrive file', why: 'share' },
    { host: 'sharepoint.com', path: /^/, what: 'a shared SharePoint file', why: 'share' },
    { host: 'dropbox.com', path: /^\/(s|scl|sh)\//, what: 'a shared Dropbox file', why: 'share' },
    { host: 'wetransfer.com', path: /^\/downloads/, what: 'a WeTransfer download', why: 'share' },
    { host: 'we.tl', path: /^/, what: 'a WeTransfer download', why: 'share' },
    { host: 'google.com', path: /^\/(url|amp)/, what: 'a Google link that sends you to another site', why: 'jump' },
    { host: 'google.co.za', path: /^\/(url|amp)/, what: 'a Google link that sends you to another site', why: 'jump' },
    { host: 'youtube.com', path: /^\/redirect/, what: 'a YouTube link that sends you to another site', why: 'jump' },
    { host: 'facebook.com', path: /^\/l\.php/, what: 'a Facebook link that sends you to another site', why: 'jump' },
    { host: 'l.instagram.com', path: /^/, what: 'an Instagram link that sends you to another site', why: 'jump' },
    { host: 'linkedin.com', path: /^\/(redir|safety\/go)/, what: 'a LinkedIn link that sends you to another site', why: 'jump' },
    { host: 'safelinks.protection.outlook.com', path: /^/, what: 'an email link wrapped by Outlook', why: 'jump' },
    { host: 'facebook.com', path: /^\/(?!$|(help|login|business|policies|privacy|settings|security|recover|checkpoint)\b)/, what: 'a page or post on Facebook', why: 'social' },
    { host: 'instagram.com', path: /^\/(?!$|(accounts|about|legal|direct)\b)/, what: 'an Instagram account or post', why: 'social' },
    { host: 'linktr.ee', path: /^/, what: 'a Linktree page, a list of somebody\'s links', why: 'social' },
    { host: 'chat.whatsapp.com', path: /^/, what: 'an invite to a WhatsApp group', why: 'chat' },
    { host: 'wa.me', path: /^/, what: 'a WhatsApp chat with a stranger\'s number', why: 'chat' },
    { host: 'api.whatsapp.com', path: /^/, what: 'a WhatsApp chat with a stranger\'s number', why: 'chat' },
    { host: 't.me', path: /^/, what: 'a Telegram chat or channel', why: 'chat' },
    { host: 'paypal.me', path: /^/, what: 'a personal PayPal payment link', why: 'pay' }
  ];

  /* What each kind above costs, and the sentence that explains it. */
  var BORROWED_COST = {
    form: { level: 'med', pts: 24, detail: 'Anyone can make one. Never type a password, PIN, OTP, ID number or card number into a form like this.' },
    page: { level: 'med', pts: 22, detail: 'Anyone can put a page there in minutes. The company\'s name in the address doesn\'t vouch for it.' },
    share: { level: 'med', pts: 9, detail: 'Normal between people who know each other. The company only stores it and hasn\'t checked who made it.' },
    social: { level: 'med', pts: 8, detail: 'Anyone can open one under any name. Look for the page through the company\'s own website.' },
    chat: { level: 'med', pts: 14, detail: 'WhatsApp and Telegram don\'t check who is behind it. Shops and banks list their numbers on their own websites.' },
    pay: { level: 'med', pts: 24, detail: 'The money goes to a person, not to PayPal. Only pay someone you know.' }
  };

  var SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at', 'tiny.cc', 'ow.ly',
    's.id', 't.ly', 'rebrand.ly', 'bit.do', 'goo.su', 'goo.gl', 'g.co', 'fb.me', 'amzn.to', 'amzn.eu', 'a.co', 'v.gd', 'bl.ink',
    'short.io', 'lnk.to', 'lnkd.in', 'buff.ly', 'tr.ee', 'qrco.de', 'shorturl.asia', 'u.to', 'clck.ru'];

  /* Under one of the names above, but always showing the same known thing. */
  var NOT_SHORT = [
    { host: 'maps.app.goo.gl', path: /^/ },
    { host: 'photos.app.goo.gl', path: /^/ },
    { host: 'goo.gl', path: /^\/maps\// }
  ];

  /* Anyone can have name.weebly.com in minutes, so the whole name is the maker's. */
  var FREE_HOSTS = ['weebly.com', 'wixsite.com', 'web.app', 'firebaseapp.com', 'pages.dev', 'netlify.app', 'vercel.app',
    'github.io', 'glitch.me', '000webhostapp.com', 'blogspot.com', 'herokuapp.com', 'r2.dev', 'workers.dev',
    'square.site', 'ngrok.io', 'ngrok-free.app', 'godaddysites.com', 'webflow.io', 'framer.website', 'framer.app', 'carrd.co',
    'typeform.com', 'jotform.com', 'amazonaws.com', 'googleapis.com', 'googleusercontent.com', 'onrender.com', 'myshopify.com',
    'wordpress.com'];

  /* Help desks and job boards where big companies do have a page of their own,
     so mtn.zendesk.com is normal and still not proof. */
  var PLATFORMS = ['zendesk.com', 'freshdesk.com', 'myworkdayjobs.com', 'workday.com', 'atlassian.net', 'slack.com',
    'service-now.com', 'qualtrics.com', 'surveymonkey.com', 'onelink.me', 'taleo.net', 'successfactors.com', 'statuspage.io'];

  /* Endings that cost next to nothing and fill the scam reports. */
  var THROWAWAY_TLDS = ['xyz', 'top', 'icu', 'buzz', 'click', 'rest', 'cfd', 'sbs', 'cyou', 'monster', 'quest', 'tk', 'ml',
    'ga', 'cf', 'gq', 'win', 'bid', 'loan', 'pw', 'cam', 'lol', 'mom', 'bond', 'boats', 'autos', 'su', 'cc'];

  /* Newer endings that honest small shops use as well. */
  var OPEN_TLDS = ['shop', 'store', 'club', 'live', 'online', 'site', 'link', 'vip', 'fun', 'beauty', 'hair', 'makeup', 'skin',
    'today', 'sale', 'deals', 'bargains', 'best', 'life', 'world', 'work', 'support', 'help', 'info'];

  /* Only used to decide whether "word.word" in a message is a web address. */
  var KNOWN_TLDS = ['com', 'net', 'org', 'za', 'io', 'co', 'app', 'me', 'uk', 'us', 'de', 'biz', 'ly', 'gl', 'to', 'ai',
    'gov', 'edu', 'gle', 'gy', 'gd', 'be', 'eu', 'ee', 'id', 'at', 'ru', 'in', 'na', 'bw', 'zw', 'ke', 'ng', 'dev',
    'africa', 'joburg', 'capetown', 'durban', 'bank', 'group', 'google', 'goog', 'tl', 'ms', 'tv', 'fr', 'nl', 'au', 'ca',
    'page', 'tech', 'digital', 'agency', 'solutions', 'services', 'finance', 'email'].concat(THROWAWAY_TLDS, OPEN_TLDS);

  /* Words in an address that ask for something. Matched as whole pieces, so
     "refund" counts and "refundamental" does not. An s on the end is ignored. */
  var BAIT_STRONG = ['login', 'logon', 'signin', 'verify', 'verification', 'password', 'otp', 'claim', 'prize', 'winner',
    'refund', 'reward', 'redeliver', 'redelivery', 'redeem', 'unlock', 'confirm', 'suspend', 'suspended', 'reactivate',
    'reversal', 'giveaway', 'srd', 'bevestig', 'terugbetaling', 'terugbetalings', 'wagwoord'];
  /* Words that honest shops use too. They add up slowly. */
  var BAIT_MILD = ['account', 'secure', 'security', 'update', 'wallet', 'banking', 'free', 'gift', 'voucher', 'delivery', 'parcel',
    'customs', 'payment', 'pay', 'blackfriday', 'clearance', 'promo', 'discount', 'survey', 'bonus', 'airtime', 'grant',
    'status', 'reschedule', 'anniversary', 'billing', 'loan', 'betaal', 'boete', 'pakkie'];

  /* Words that turn an ordinary word into a copy of a company: apple plus
     support, checkers plus specials. Also what gets glued onto a brand. */
  var DRESSING = ['za', 'sa', 'rsa', 'bank', 'online', 'store', 'shop', 'sale', 'deal', 'special', 'outlet', 'support', 'help',
    'helpdesk', 'official', 'gov', 'app', 'portal', 'service', 'center', 'centre', 'customer', 'career', 'job', 'hiring', 'apply',
    'now', 'my', 'your', 'co', 'form', 'efiling'];

  var RUNS_ON_DEVICE = /\.(apk|exe|scr|msi|bat|cmd|vbs|jar|hta|ps1)$/i;
  var ARCHIVES = /\.(iso|dmg|zip|rar|7z)$/i;
  var BAD_FILES = /\.(apk|exe|scr|msi|bat|cmd|vbs|jar|hta|ps1|iso|dmg|zip|rar|7z)$/i;

  /* Real words and real companies one letter away from a brand. Without this
     list telekom.de would be called a fake Telkom. */
  var NOT_TYPOS = ['apply', 'apples', 'ample', 'goggle', 'goggles', 'googly', 'googol', 'macro', 'maker', 'marko', 'bike', 'like',
    'hike', 'mike', 'nikes', 'pike', 'cargo', 'largo', 'fargo', 'checker', 'checked', 'amazone', 'postnat', 'telecom', 'telekom',
    'discover', 'instagrams', 'factbook', 'showman', 'newbank', 'timebank', 'sportify', 'papal', 'shopsite', 'woolworth',
    'woollies', 'africabank'];

  var FREE_MAIL = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'icloud.com', 'aol.com',
    'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'webmail.co.za', 'mweb.co.za', 'vodamail.co.za', 'telkomsa.net'];

  /* What the message says. Each cue counts once, whatever number of times it
     matches. Points from 12 up are shown as a strong sign. */
  var CUES = [
    { pts: 12, re: /\b(within|in)\s+(the next\s+)?\d+\s*(hours?|hrs?|minutes?|mins?)\b|\bact now\b|\bbefore midnight\b|\burgent(ly)?\b|\bimmediately\b|\bfinal (notice|warning|reminder)\b|\b(expires?|deactivated|closed|blocked) (today|tonight)\b|\byour [\w ]{1,30} will (stop working|be (closed|blocked|deactivated|disconnected|terminated))\b|\bor (it|they|you) will (stop working|be (closed|blocked|deactivated|disconnected|arrested))\b/i,
      title: 'It rushes you', detail: 'Countdowns and "act now" stop you from thinking it through. That is the whole point.' },
    { pts: 6, re: /\btoday only\b|\blast chance\b|\bonly \d+ left\b/i,
      title: 'It says the offer is about to end', detail: 'Honest shops do this too. It matters when there are other signs.' },
    { pts: 14, re: /\byou(['\u2019]ve| have)? (been )?(won|selected|chosen)\b|\b(number|name|email) (has|was) (won|drawn|selected)\b|\bcongratulations\b[\s\S]{0,80}\b(won|winner|prize|selected|voucher|claim)\b|\blucky (winner|draw)\b|\bfree (\w+ )?(iphone|samsung|airtime|data|voucher|gift)/i,
      title: 'You "won" something you never entered', detail: 'Real competitions don\'t pick strangers out of the blue.' },
    { pts: 14, unlessTold: true, re: /\b(send|share|enter|entering|load|confirm|provide|give|reply with|verify|update|submit|fill in|sign in with|log in with)\b[^.!?]{0,40}\b(otp|one[- ]time pin|pin|password|id number|bank(ing)? (details|login|pin)|card details|card number|cvv|identity)\b|\b(verify|confirm|update|validate)\b[^.!?]{0,20}\b(account|device|profile)\b/i,
      title: 'It wants your PIN, OTP, password or card details', detail: 'Banks and shops never ask for these by message. Never share an OTP with anyone.' },
    { pts: 24, unlessTold: true, re: /\b(send|give|forward|share|tell)\b[^.!?]{0,30}\b(code|\d[ -]?digits?)\b[\s\S]{0,80}\b(mistake|accident|wrong number)\b|\b(code|\d[ -]?digits?)\b[\s\S]{0,40}\b(by mistake|by accident|wrong number)\b|\b(accidentally|mistakenly)\b[^.!?]{0,40}\bcode\b[\s\S]{0,60}\b(send|forward|give|share|tell)\b/i,
      title: 'It asks for a code that was sent to you', detail: 'That code opens your WhatsApp or your bank. Whoever has it can lock you out. Give it to nobody, friends included.' },
    { pts: 12, re: /\b(parcel|package|delivery|shipment)\b[\s\S]{0,60}\b(on hold|held|failed|customs|unpaid|could ?n[o']t be delivered|could not be delivered|undeliverable)\b|\b(unpaid|customs|release|clearance|redelivery) (fee|duty|charge)\b|\bredeliver|\b(parcel|package|shipment)\b[\s\S]{0,60}\b(confirm|settle|make|complete) (the |a |your )?payment\b/i,
      title: 'A parcel "needs" a small payment', detail: 'Fake parcel fees are a common SMS scam. Check on the courier\'s own site with your real tracking number.' },
    { pts: 8, re: /\b(wrong|incorrect|incomplete|invalid) (delivery |street )?address\b|\b(update|confirm|correct) your (delivery |street )?address\b/i,
      title: 'It says your address is wrong', detail: 'A real courier phones you. This line is there to get you onto their page.' },
    { pts: 12, re: /\b(points|rewards|cash ?back|ebucks|ucount)\b[^.!?]{0,40}\b(expire|expires|expiring|lapse)\b/i,
      title: 'Your points are "about to expire"', detail: 'Open the loyalty app yourself. If the points are there, they will be there without this link.' },
    { pts: 12, re: /\brefund\b[^!?]{0,60}\b(claim|pending|approved|ready|due|submit|eligible)\b|\b(due|owed|eligible for|entitled to|claim your|receive)\b[^.!?]{0,20}\brefund\b/i,
      title: 'It promises you a refund', detail: 'SARS and shops pay refunds into the account they already have. Log in on their own site to see if it is true.' },
    { pts: 8, re: /\b(r\s?350|srd|sassa|nsfas|grant|bursar(y|ies)|allowance)\b[\s\S]{0,60}\b(approved|on hold|claim|apply now|confirm|verify|fill in)\b/i,
      title: 'It is about grant or bursary money', detail: 'SASSA and NSFAS never charge a fee and never need your PIN. Use their own sites only.' },
    { pts: 12, re: /\b(traffic|speeding|aarto|e-?toll|licen[cs]e)\b[\s\S]{0,40}\b(fine|penalty|arrears|outstanding|overdue|violation)\b[\s\S]{0,80}\b(pay|warrant|avoid|arrest)\b/i,
      title: 'It threatens you over a fine', detail: 'Look a fine up yourself with your ID or notice number on the official site. Never pay from a link in a message.' },
    { pts: 10, re: /\b(9\d|8\d|7[5-9])\s?%\s?off\b|\bR\s?1(\.00)?\b(?![\d,. ]*\d)|\bR\s?(9|19|29|49|99)(\.\d\d)?\b[\s\S]{0,40}\b(iphone|samsung|ps5|playstation|airpods|tv|laptop|macbook)\b/i,
      title: 'The price is too good to be real', detail: '75 to 90% off big names, or a flagship phone for a few rand, is the hook fake stores use.' },
    { pts: 14, re: /\b(pay|paid|send|deposit|buy|transfer|invest)\b[\s\S]{0,40}\b(bitcoin|btc|usdt|crypto|gift ?cards?|google play card|itunes card|1voucher|ott voucher|cash ?send|e-?wallet)\b|\be-?wallet (it )?to this (number|nr)\b/i,
      title: 'It asks for an odd way to pay', detail: 'Crypto, gift cards and cash vouchers are close to impossible to get back once sent.' },
    { pts: 4, re: /\beft only\b/i,
      title: 'It takes EFT only', detail: 'Plenty of small businesses do. With a stranger, remember that an EFT is very hard to reverse.' },
    { pts: 10, re: /\b(share|forward|send)\b[\s\S]{0,30}\b(\d+|five|ten)\s+(whatsapp )?(groups?|friends|contacts|people)\b/i,
      title: 'It asks you to forward it', detail: '"Share with 5 groups to claim" is how these spread. No brand runs a promotion that way.' },
    { pts: 10, re: /\b(account|card|profile|app|sim|service|mailbox|access|banking|wallet|number)\b[^.!?]{0,40}\b(suspended|locked|blocked|deactivated|restricted|disabled|limited)\b|\bunusual (activity|sign ?in|[\w ]{0,14}payment)|\bunauthori[sz]ed (transaction|payment|debit|access|login)/i,
      title: 'It says your account is in trouble', detail: 'Scare messages push you to log in through their link. Open your banking app yourself instead.' },
    { pts: 10, re: /\bif (this|it) was ?n[o']t you\b|\bif this was not you\b|\bif you did ?n[o']t (make|authori[sz]e|request)\b|\bnot you\? (click|tap|cancel|call)\b/i,
      title: 'It reports a payment to make you panic', detail: 'Banks do send alerts, but you never need their link. Phone the number on the back of your card.' },
    { pts: 16, re: /\b(earn|make|get paid)\s+(up to\s+)?R?\s?\d[\d\s,.]*(\s*(-|to)\s*R?\s?\d[\d\s,.]*)?\s*(per|a|each|every)\s*(day|hour|task|week)\b|\b(like|liking) (youtube |tiktok )?(videos|posts)\b|\bpay (you )?R\s?\d[\d ,.]*( ?(-|to) ?R?\s?\d[\d ,.]*)? (a|per) day\b|\btasks? and earn\b|\bdouble your (money|investment)\b|\bguaranteed (returns?|profits?|income)\b|\binvest R\s?\d[\d\s,.]*[\s\S]{0,20}\b(get|earn|receive)\b/i,
      title: 'Easy money offer', detail: 'Paid "tasks" and quick returns end with you paying them.' },
    { pts: 8, re: /\bno experience (is )?(needed|required|necessary)\b|\bwork from home\b[\s\S]{0,60}\bearn\b/i,
      title: 'A job that asks for nothing', detail: 'Look the vacancy up on the company\'s own careers page before you send an ID or a CV.' },
    { pts: 14, re: /\b(registration|admin(istration)?|training|uniform|processing|activation|release|clearance)\s+fee\b[\s\S]{0,60}\b(job|hiring|vacanc|loan|funds|prize|release|first|apply|register|https?)|\b(job|hiring|vacanc|loan|prize)[\s\S]{0,80}\b(registration|admin(istration)?|training|uniform|processing|activation|release)\s+fee\b|\bpay\b[^.!?]{0,40}\b(reactivation|unblocking|unlock(ing)?|release|cancellation) fee\b/i,
      title: 'You must pay before you get paid', detail: 'Real employers and registered lenders never want money up front.' },
    { pts: 12, re: /\bloans?\b[\s\S]{0,60}\b(no credit check|blacklisted|without (a )?credit check|guaranteed)\b|\bblacklisted (is |are )?welcome\b/i,
      title: 'A loan that skips the checks', detail: 'Registered lenders must check what you can afford. One that doesn\'t is after your details or a fee.' },
    { pts: 12, re: /\b(my|this is my|i have a) (new|other) ((phone|cell|cellphone|whatsapp) )?number\b|\bphone (broke|fell|is broken)\b[\s\S]{0,80}\b(money|pay|send)\b/i,
      title: 'Someone "you know" on a new number', detail: 'Phone the person on their old number before you do anything. Voice, not text.' },
    { pts: 26, re: /\b(new|changed|updated|different) bank(ing)?( account)? details\b|\b(bank|banking|account)( account)? details (have|has) (been )?(changed|updated)\b|\bbank account\b[^.!?]{0,60}\bhas (been )?changed\b|\b(have |we )changed banks\b|\bdo not use the old (bank )?account\b/i,
      title: 'The banking details have changed', detail: 'This is how invoice fraud works. Phone the business on a number you already had and ask, before you pay a cent.' },
    { pts: 24, re: /\b(recorded|filmed|footage|video of) you\b|\byour (webcam|camera)\b[\s\S]{0,80}\b(pay|send|contacts)\b/i,
      title: 'It is blackmail, and usually a bluff', detail: 'These are sent to thousands of people with no recording behind them. Don\'t pay and don\'t reply.' },
    /* Requests no honest sender makes. One of these is enough for amber. */
    { pts: 26, unlessTold: true, re: /\b(reply|respond|text|sms|whatsapp|send|forward)\b[^.!?]{0,30}\b(the otp|your otp|an otp|one[- ]time pin|your pin|your (banking )?password|cvv|(the|your) (verification|sms|whatsapp|\d[ -]?digit) code)\b|\b(enter|type|key in|punch in)\b[^.!?]{0,20}\bbanking pin\b/i,
      title: 'It wants you to send a PIN or OTP back', detail: 'Whoever has that number can move your money. No bank, not even its fraud desk, will ever ask you to send it.' },
    { pts: 26, unlessTold: true, re: /\b(move|transfer|shift|send)\b[^.!?]{0,40}\b(safe|secure|holding) account\b/i,
      title: 'It tells you to move money to a "safe" account', detail: 'Banks never do this. The safe account belongs to the scammer. Phone the number on the back of your card.' },
    { pts: 24, unlessTold: true, re: /\b(install|download)\b[^.!?]{0,60}\b(anydesk|teamviewer|remote (support|access|help|control))\b|\b(install|download)\b[^.!?]{0,120}\bremove (the |a )?(malware|virus)\b/i,
      title: 'It wants to get into your phone or computer', detail: 'Remote support apps let a stranger see your screen and use your banking app. Install apps only from the app store, when you chose to.' },
    { pts: 24, re: /\b(buy|get|purchase)\b[^.!?]{0,40}\b(gift ?cards?|vouchers?)\b[\s\S]{0,60}\b(send|photos?|pictures?|scratch)\b[^.!?]{0,40}\bcodes?\b/i,
      title: 'It asks you to buy vouchers and send the codes', detail: 'The codes are as good as cash and cannot be reversed. Phone the person it claims to be before you buy anything.' },
    { pts: 24, re: /\b(accidentally|mistakenly|by mistake|by accident)\b[^.!?]{0,30}\b(paid|sent|transferred)\b[^.!?]{0,20}R\s?\d[\s\S]{0,80}\b(send|pay|transfer|refund)\b|\b(paid|sent|transferred) (you )?R\s?\d[\d ,.]* (instead of|too much|by mistake)[\s\S]{0,80}\b(send|pay|transfer|refund)\b|\breceived R\s?\d[\s\S]{0,40}\bwrong (number|person|account)\b[\s\S]{0,120}\bsend it back\b/i,
      title: 'It says you were paid too much', detail: 'The proof of payment is often fake. Look in your own banking app, and let the bank reverse a real mistake.' },
    { pts: 24, re: /\b(paid|proof of payment)\b[\s\S]{0,120}\b(driver|courier|agent)\b[\s\S]{0,60}\b(release|hand)\b|\b(escrow|courier)\b[\s\S]{0,60}\b(click|link)\b[^.!?]{0,30}\breceive (your )?(funds|money|payment)\b|\bpaid\b[\s\S]{0,160}\b\d+ hours to (reflect|clear|show)\b/i,
      title: 'The buyer has "paid" but you can\'t see the money', detail: 'Hand nothing over until the money shows in your own banking app. A proof of payment is only a picture.' },
    { pts: 24, unlessTold: true, re: /\b(viewing|view it|see it|keys)\b[^.!?]{0,40}\b(only )?(after|once)\b[^.!?]{0,20}\b(payment|paying|deposit|paid)\b|\b(deposit|pay)\b[^.!?]{0,40}\bbefore (the |a )?viewing\b/i,
      title: 'You must pay for a place you haven\'t seen', detail: 'Fake rentals work this way. See the inside with the agent or owner first, and check that they may rent it out.' },
    { pts: 14, re: /\bdeposit\b[\s\S]{0,140}\b(out of the country|overseas|abroad)\b|\b(out of the country|overseas|abroad)\b[\s\S]{0,140}\bdeposit\b/i,
      title: 'The owner is away and wants a deposit', detail: 'It happens, and it is also the usual story in fake rentals. See the inside with an agent you looked up yourself.' },
    { pts: 24, re: /\b(withdraw|release|unlock)\b[^.!?]{0,40}\b(commission|earnings|winnings|profits?|funds)\b[^.!?]{0,40}\b(top ?up|deposit|pay|recharge)\b/i,
      title: 'You must pay in before you can draw out', detail: 'The balance on the screen is made up. Every payment leads to another one.' },
    { pts: 14, re: /\b(warrant|arrest(ed)?|legal action|sheriff)\b[\s\S]{0,60}\b(unless|pay|settle)\b|\b(pay|settle)\b[\s\S]{0,60}\b(warrant|arrest(ed)?|sheriff)\b/i,
      title: 'It threatens you with arrest', detail: 'SARS, the police and the courts don\'t collect money by message. Phone the office on a number from its own website.' },
    { pts: 14, re: /\b(don['\u2019]?t|do not|can['\u2019]?t|cannot) (phone|call|tell anyone|talk)\b[\s\S]{0,80}\b(pay(ment)?|send|money|reply)\b|\b(pay(ment)?|send|money)\b[\s\S]{0,140}\b(don['\u2019]?t|do not) (phone|call|tell anyone)\b/i,
      title: 'It asks for money and tells you not to phone', detail: 'A call would end the trick in a minute. That is exactly why you should make one.' },
    { pts: 12, re: /\b(zero|no) risk\b|\brisk[- ]free\b[^.!?]{0,30}\b(profits?|returns?|invest\w*|income)\b|\bbefore the banks\b|\bbanks don['\u2019]?t want you to\b|\bpays? (locals|members|south africans) R\s?\d/i,
      title: 'It promises profit without risk', detail: 'Nobody can. Check that a company may give investment advice on the FSCA\'s own website.' },

    { pts: 24, re: /\b(shortlisted|interview|vacanc(y|ies)|hired|hiring|learnership)\b[\s\S]{0,140}(\bfees? (must|has to|have to|needs? to|should) be paid\b|\bpay\b[^.!?]{0,40}\bfee\b|\bpay R\s?\d[^.!?]{0,30}\b(medical|ppe|uniform|induction)\b)/i,
      title: 'A job that wants a fee from you', detail: 'Real employers never charge for an interview, a medical, training or a uniform before you start.' },
    { pts: 24, re: /\b(skip|jump) the (queue|line)\b[\s\S]{0,80}\b(passport|smart id|licen[cs]e|home affairs)\b|\bslaan die tou oor\b[\s\S]{0,80}\b(paspoort|id|lisensie)\b/i,
      title: 'It offers to jump a government queue', detail: 'Nobody can sell you a place. IDs, passports and licences are only handled at the office or on its own site.' },
    { pts: 24, re: /\b(liking|rating|reviewing)\b[^.!?]{0,30}\b(videos|posts|products|hotels|apps)\b[\s\S]{0,60}\b(home|day|reply)\b|\bpay\b[^.!?]{0,60}\bliking\b/i,
      title: 'Paid to like or rate things', detail: 'The first small payment is bait. After that you are asked to pay in to unlock more tasks.' },

    { pts: 24, re: /\b(send|put in|pay|invest|deposit|give)\b[^.!?]{0,20}\bR\s?\d[\d ,.]*k?\b[^.!?]{0,40}\b(flips?|turns?|becomes?|receive|returns?)\b[^.!?]{0,20}\bR\s?\d|\bturned R\s?\d[\d ,.]* into R\s?\d/i,
      title: 'Put in a little, get back a lot', detail: 'Money that multiplies in days comes from the next person who joins, until it stops. Most people lose what they put in.' },
    { pts: 24, unlessTold: true, re: /\b(code|pin|otp)\b[^!?]{0,40}\b(read|send|forward|give) it (back )?to me\b|\b(code|number)\b[^!?]{0,40}\bsms\b[^!?]{0,40}\bsend it back\b/i,
      title: 'It asks for a code that was sent to you', detail: 'That code opens your WhatsApp or your bank. Whoever has it can lock you out. Give it to nobody, friends included.' },
    { pts: 24, re: /\bno viewings?\b(?! (today|tomorrow|this|on)\b)[\s\S]{0,80}\b(deposit|pay|send)\b|\b(deposit|pay|send)\b[\s\S]{0,80}\bno viewings?\b(?! (today|tomorrow|this|on)\b)|\bviewing fee\b|\bpay the courier( fee)?\b[^.!?]{0,20}\bfirst\b/i,
      title: 'You must pay for something you haven\'t seen', detail: 'Meet, look at it and only then pay. A seller, buyer or landlord who can never meet is the warning.' },
    { pts: 24, re: /\b(stuck|stranded|held)\b[^.!?]{0,40}\b(airport|customs|border|hospital)\b[\s\S]{0,100}\b(send|pay|money)\b|\b(sit vas|vasgekeer)\b[^.!?]{0,40}\b(lughawe|doeane|grens|hospitaal)\b[\s\S]{0,100}\b(stuur|betaal|geld)\b/i,
      title: 'Someone is stranded and needs money', detail: 'A common story from people you only know online, or from a hacked account. Speak to them on a video call before you send anything.' },
    { pts: 14, re: /\b(accident|operate|operation|hospital)\b[\s\S]{0,80}\bpay\b[^.!?]{0,30}\b(immediately|now|urgently)\b/i,
      title: 'A medical emergency that needs your money now', detail: 'Phone the hospital, the school or the person yourself first. Hospitals treat emergencies before they talk about money.' },
    { pts: 14, re: /\b(sweetheart|my love|my dear|darling|inheritance|gift box)\b[\s\S]{0,160}\b(fee|western union|customs)\b/i,
      title: 'A gift or inheritance with a fee attached', detail: 'There is no parcel. Each fee you pay is followed by another one.' },

    { pts: 24, re: /\bis this (really )?you\b[^.!?]{0,30}\b(video|photo|picture|pic|clip)\b/i,
      title: '"Is this you in this video?"', detail: 'It comes from hacked accounts and leads to a fake login page. Ask the person another way whether they sent it.' },
    { pts: 24, re: /\b(late|deceased) (relative|client|uncle|husband|father)\b[\s\S]{0,100}\b(funds?|million|estate|inheritance)\b|\bnext of kin\b[\s\S]{0,100}\b(funds?|million)\b/i,
      title: 'A fortune from someone you never knew', detail: 'There is no money. Real estates are handled by a named attorney, with a file at the Master of the High Court.' },
    { pts: 14, re: /\bun-?blacklist|\b(clear|wipe|erase|remove) (all )?your (debts?|blacklisting|bad credit)\b/i,
      title: 'It offers to wipe your debt or blacklisting', detail: 'Nobody can delete a true record for a fee. Debt counsellors are registered with the National Credit Regulator, so ask for the number and check it.' },

    /* Afrikaans */
    { pts: 24, re: /\b(werk|pos|verdien)\b[\s\S]{0,120}\bbetaal\b[^.!?]{0,40}(registrasie|opleidings|uniform|mediese|admin)\s?fooi\b/i,
      title: 'A job that wants a fee from you', detail: 'Real employers never charge for an interview, a medical, training or a uniform before you start.' },
    { pts: 24, re: /\bstuur eers die geld\b|\beers na betaling\b|\bbewys\b[\s\S]{0,80}\bdrywer\b[^.!?]{0,20}\bgee\b/i,
      title: 'You must pay or hand over before you can check', detail: 'Look at the place or the goods, and see the money in your own banking app, before anything changes hands.' },
    { pts: 10, re: /\bstuur (dit )?(aan )?(na|vir) (\d+|vyf|tien) (vriende|groepe|kontakte|mense)\b/i,
      title: 'It asks you to forward it', detail: '"Share with 5 groups to claim" is how these spread. No brand runs a promotion that way.' },
    { pts: 12, re: /\b(dringend|onmiddellik)\b|\bbinne \d+ (uur|ure|minute)\b|\b(verval|sluit) vandag\b|\bfinale (kennisgewing|waarskuwing)\b|\bword (\w+ )?(geblokkeer|opgeskort|afgesny|gesny|gedeaktiveer)\b|\bas jy vandag\b[^.!?]{0,30}\bbetaal\b/i,
      title: 'It rushes you', detail: 'Countdowns and "dringend" stop you from thinking it through. That is the whole point.' },
    { pts: 10, re: /\b(rekening|kaart|profiel|sim|toegang)\b[^.!?]{0,40}\b(opgeskort|geblokkeer|gesluit|beperk)\b|\bverdagte (aktiwiteit|transaksie)\b/i,
      title: 'It says your account is in trouble', detail: 'Scare messages push you to log in through their link. Open your banking app yourself instead.' },
    { pts: 14, unlessTold: true, re: /\b(stuur|gee|bevestig|verskaf|deel|vul|tik|opdateer)\b[^.!?]{0,60}\b(otp|pin|wagwoord|cvv|bankbesonderhede|kaartnommer|id[- ]?nommer|(u|jou) besonderhede)\b/i,
      title: 'It wants your PIN, password, ID or bank details', detail: 'Banks and shops never ask for these by message. Never share an OTP with anyone.' },
    { pts: 26, unlessTold: true, re: /\b(stuur|gee|antwoord met)\b[^.!?]{0,60}\b(otp|(jou|u) (banking ?)?pin|wagwoord|cvv|bankkaart)\b|\bmy\b[^.!?]{0,60}\b(otp|pin|wagwoord|cvv|bankkaart)\b[^.!?]{0,20}\bstuur\b/i,
      title: 'It wants you to send a PIN, OTP or card', detail: 'Whoever has it can move your money. No bank or government office will ever ask you to send it.' },
    { pts: 24, unlessTold: true, re: /\bkode\b[^!?]{0,40}\b(op jou (foon|selfoon)|per ongeluk|verkeerde nommer)\b[^!?]{0,40}\bstuur\b|\bstuur\b[^!?]{0,60}\bkode\b[^!?]{0,40}\b(op jou (foon|selfoon)|per ongeluk|verkeerde nommer)\b|\bper ongeluk\b[^!?]{0,40}\bkode\b[^!?]{0,60}\bstuur\b/i,
      title: 'It asks for a code that was sent to you', detail: 'That code opens your WhatsApp or your bank. Whoever has it can lock you out. Give it to nobody, friends included.' },
    { pts: 26, unlessTold: true, re: /\b(skuif|stuur|betaal)\b[^.!?]{0,60}\bveilige rekening\b/i,
      title: 'It tells you to move money to a "safe" account', detail: 'Banks never do this. The safe account belongs to the scammer. Phone the number on the back of your card.' },
    { pts: 26, re: /\b(nuwe|veranderde) bank(besonderhede|rekening)\b|\bbank(rekening)?besonderhede\b[^.!?]{0,20}\b(verander|gewysig|nuut)\b/i,
      title: 'The banking details have changed', detail: 'This is how invoice fraud works. Phone the business on a number you already had and ask, before you pay a cent.' },
    { pts: 24, re: /\b(koop|kry)\b[\s\S]{0,60}\b(geskenk(bewyse?|kaarte?)|koopbewyse?|gift ?cards?|vouchers?)\b[\s\S]{0,60}\bkodes?\b/i,
      title: 'It asks you to buy vouchers and send the codes', detail: 'The codes are as good as cash and cannot be reversed. Phone the person it claims to be before you buy anything.' },
    { pts: 12, re: /\b(belasting)?terugbetaling\b[^!?]{0,60}\b(goedgekeur|gereed|eis|bevestig|klik)\b/i,
      title: 'It promises you a refund', detail: 'SARS and shops pay refunds into the account they already have. Log in on their own site to see if it is true.' },
    { pts: 12, re: /\b(pakkie|pakket|aflewering)\b[\s\S]{0,80}\b(doeane|invoerbelasting|afleweringsfooi)\b|\b(pakkie|pakket)\b[\s\S]{0,60}\bbetaal\b/i,
      title: 'A parcel "needs" a small payment', detail: 'Fake parcel fees are a common SMS scam. Check on the courier\'s own site with your real tracking number.' },
    { pts: 12, re: /\b(verkeers|spoed)?boetes?\b[\s\S]{0,80}\b(betaal|lasbrief|geblokkeer)\b/i,
      title: 'It threatens you over a fine', detail: 'Look a fine up yourself with your ID or notice number on the official site. Never pay from a link in a message.' },
    { pts: 14, re: /\b(baie geluk|veels geluk)\b[\s\S]{0,80}\b(gewen|wenner|prys|gekies)\b|\bjy (het|is) (\w+ ){0,3}(gewen|gekies)\b|\bgratis (R\s?[\d ]+ ?)?(data|lugtyd|koopbewyse?|geskenkbewyse?)\b/i,
      title: 'You "won" something you never entered', detail: 'Real competitions don\'t pick strangers out of the blue.' },
    { pts: 16, re: /\bverdien\b[^.!?]{0,20}R\s?\d[\d ,.]* (per|elke|'n) (dag|uur|week)\b|\bwaarborg(de)?\b[^.!?]{0,20}\b(\d+ ?%|wins?|opbrengs|winste)|\bverdubbel jou geld\b/i,
      title: 'Easy money offer', detail: 'Paid "tasks" and quick returns end with you paying them.' },
    { pts: 14, re: /\b(betaal|deponeer|stuur)\b[^.!?]{0,20}\b(eers|net|vooruit)\b[^.!?]{0,80}\b(lening|fooi|oop ?te ?sluit|versekeringsfooi)|\bbetaal\b[^.!?]{0,40}fooi\b[^.!?]{0,30}\b(eers|vooruit|om te begin)\b|\bbetaal eers\b/i,
      title: 'You must pay before you get paid', detail: 'Real employers and registered lenders never want money up front.' },
    { pts: 12, re: /\blening\b[\s\S]{0,60}\b(ongeag|geen kredietkontrole|sonder krediet\w*|swartlys|gewaarborg)\b/i,
      title: 'A loan that skips the checks', detail: 'Registered lenders must check what you can afford. One that doesn\'t is after your details or a fee.' },
    { pts: 14, re: /\b(betaal|stuur)\b[\s\S]{0,40}\b(bitcoin|kripto|geskenkkaart|e-?wallet|cash ?send)\b|\bstuur\b[^.!?]{0,40}\bR\s?\d+ per\b/i,
      title: 'It asks for an odd way to pay', detail: 'Crypto, gift cards and cash vouchers are close to impossible to get back once sent.' },
    { pts: 24, re: /\bdeposito\b[\s\S]{0,140}\b(kan nie|nie eers)\b[^.!?]{0,20}\bkyk\b|\bdeposito\b[\s\S]{0,140}\b(oorsee|buiteland)\b|\bkan nie (self )?kom kyk nie\b[\s\S]{0,140}\b(agent|koerier\w*)\b/i,
      title: 'Money first, and nobody may see the place or the goods', detail: 'Fake rentals and fake buyers both work this way. Meet, look and check your own banking app before anything changes hands.' },
    { pts: 12, re: /\b(dis|dit is|hier is) my nuwe (\w+ )?nommer\b|\bfoon\b[^.!?]{0,30}\b(gebreek|geval|gesteel)\b[\s\S]{0,80}\b(geld|betaal|stuur|e-?wallet)\b/i,
      title: 'Someone "you know" on a new number', detail: 'Phone the person on their old number before you do anything. Voice, not text.' },
    { pts: 6, re: /\bdear (customer|client|user|valued|beneficiary|winner|taxpayer|tax payer|applicant|account holder)\b/i,
      title: 'It doesn\'t know your name', detail: 'A company you deal with normally does. "Dear customer" goes out in bulk.' }
  ];

  return { REVIEWED: REVIEWED, MULTI_SUFFIX: MULTI_SUFFIX, CHECKED_ENDINGS: CHECKED_ENDINGS, BRANDS: BRANDS, COUNTRIES: COUNTRIES,
    BORROWED: BORROWED, BORROWED_COST: BORROWED_COST, SHORTENERS: SHORTENERS, NOT_SHORT: NOT_SHORT, FREE_HOSTS: FREE_HOSTS,
    PLATFORMS: PLATFORMS, THROWAWAY_TLDS: THROWAWAY_TLDS, OPEN_TLDS: OPEN_TLDS, KNOWN_TLDS: KNOWN_TLDS,
    BAIT_STRONG: BAIT_STRONG, BAIT_MILD: BAIT_MILD, DRESSING: DRESSING, RUNS_ON_DEVICE: RUNS_ON_DEVICE, ARCHIVES: ARCHIVES,
    BAD_FILES: BAD_FILES, NOT_TYPOS: NOT_TYPOS, FREE_MAIL: FREE_MAIL, CUES: CUES };
})();

if (typeof module !== 'undefined') module.exports = Rules;
