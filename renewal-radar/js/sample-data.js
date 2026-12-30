/* sample-data.js
   A starter set, used by the Try a sample button. Every item, amount and
   provider is invented. Opening index.html straight from disk blocks fetch(),
   so it ships as a script. data/sample-data.json holds the same content for
   manual import. */

const SampleData = {
  "version": 1,
  "items": [
    {"id": "s01", "name": "Extended warranty, delivery bakkie", "category": "Warranty", "expires": "2026-08-12", "cycle": "none", "cost": 0, "owner": "Example Motors", "url": "", "notes": "lapsed, decide whether to extend or go pay as you go"},
    {"id": "s02", "name": "Vehicle licence disc, bakkie", "category": "Vehicle", "expires": "2026-09-11", "cycle": "annual", "cost": 624, "owner": "Licensing department", "url": "", "notes": "renew online, allow two weeks for delivery"},
    {"id": "s03", "name": "myshop.example domain", "category": "Domains and hosting", "expires": "2026-09-24", "cycle": "annual", "cost": 189, "owner": "Example Registrar", "url": "", "notes": "auto renew is on, card on file expires soon"},
    {"id": "s04", "name": "Antivirus licence, 3 devices", "category": "Subscriptions", "expires": "2026-09-30", "cycle": "annual", "cost": 899, "owner": "", "url": "", "notes": "renewal price is double the new customer price, phone them"},
    {"id": "s05", "name": "Car insurance policy", "category": "Insurance", "expires": "2026-10-01", "cycle": "annual", "cost": 15414, "owner": "Example Mutual", "url": "", "notes": "get two competing quotes before the review date"},
    {"id": "s06", "name": "Gym contract", "category": "Subscriptions", "expires": "2026-10-20", "cycle": "annual", "cost": 7188, "owner": "Example Gym", "url": "", "notes": "cancellation needs 30 days written notice"},
    {"id": "s07", "name": "Home contents insurance", "category": "Insurance", "expires": "2026-11-15", "cycle": "annual", "cost": 6240, "owner": "Example Mutual", "url": "", "notes": ""},
    {"id": "s08", "name": "SSL certificate, main site", "category": "Certificates and licences", "expires": "2026-11-20", "cycle": "annual", "cost": 0, "owner": "Example Hosting", "url": "", "notes": "renews automatically, check it actually did"},
    {"id": "s09", "name": "Fire extinguisher service", "category": "Property", "expires": "2026-12-01", "cycle": "annual", "cost": 450, "owner": "", "url": "", "notes": "required for the office lease"},
    {"id": "s10", "name": "Professional indemnity cover", "category": "Professional", "expires": "2026-12-15", "cycle": "annual", "cost": 8400, "owner": "Example Underwriters", "url": "", "notes": ""},
    {"id": "s11", "name": "TV licence", "category": "Property", "expires": "2027-03-31", "cycle": "annual", "cost": 265, "owner": "", "url": "", "notes": ""},
    {"id": "s12", "name": "Laptop warranty", "category": "Warranty", "expires": "2027-03-08", "cycle": "none", "cost": 0, "owner": "", "url": "", "notes": "keep the invoice, warranty claims need it"},
    {"id": "s13", "name": "Company annual return", "category": "Professional", "expires": "2027-04-01", "cycle": "annual", "cost": 100, "owner": "Companies office", "url": "", "notes": "opens on the company anniversary"},
    {"id": "s14", "name": "Driving licence card", "category": "Identity documents", "expires": "2027-04-30", "cycle": "fiveYears", "cost": 250, "owner": "Licensing department", "url": "", "notes": "book the eye test slot early, the queues are long"},
    {"id": "s15", "name": "Passport", "category": "Identity documents", "expires": "2029-11-02", "cycle": "tenYears", "cost": 600, "owner": "Home Affairs", "url": "", "notes": "many countries need six months validity left on entry"},
    {"id": "s16", "name": "Office alarm monitoring", "category": "Property", "expires": "2026-09-05", "cycle": "monthly", "cost": 389.5, "owner": "Example Security", "url": "", "notes": "month to month, one month's notice"}
  ]
};

if (typeof module !== 'undefined' && module.exports) { module.exports = SampleData; }
