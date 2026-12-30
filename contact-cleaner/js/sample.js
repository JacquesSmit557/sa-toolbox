/* sample.js
   An invented list with every kind of mess in it. No real people: the addresses use the reserved
   example domains and the numbers are fillers (000 01xx, and the UK block kept free for drama). */

var Sample = {
  name: 'sample-contacts.csv',
  text: [
    'Name,Email Address,Cell,Work Tel,Company,Tags,Date of Birth,Marketing Consent,Country,ID Number,Notes',
    'THABO MOKOENA,Thabo.Mokoena@Example.co.za,082 000 0101,,Mokoena Plumbing,"customer, vip",03/05/1985,yes,,0000000000000,',
    'pieter van der merwe,PIETER@example.com,+27 (0)83 000 0102,011/000 0102,Karoo Bricks,customer,07/11/1972,yes,South Africa,,"Prefers mornings.\nGate code is with reception."',
    'thabo mokoena,thabo.mokoena@example.co.za,0820000101,011 000 0100,,newsletter,,no,,,',
    '"DLAMINI, NOMSA",nomsa@example.con,0027 84 000 0103,,Dlamini Catering,lead; food,1990-02-14,yes,,,',
    'Zo\u00eb Adams,zoe@example.co.za,2.78212E+11,,,lead,,,,,Met at the market',
    'Elm\u00e9 du Toit,Elm\u00e9 du Toit <elme@example.co.za>,712000104,,Du Toit Tuine,customer,12/12/1980,yes,,,',
    'JP DE KLERK,mailto:jp@example.com,27720000105,,,customer,,yes,,,',
    'NOMPUMELELO MCHUNU,nompumelelo@example.co.za,730000106.0,,Mchunu & Daughters,,5 Maart 1988,yes,,,',
    "SEAN O'BRIEN,\"sean@example,co.za\",'0740000107,,,lead,,,,,",
    'Lerato Khumalo,lerato@example.com,076 000 0108 / 011 000 0108,,,customer,,yes,,,',
    'Sipho Khumalo,,076 000 0108,,,,,,,,',
    'Anna-Marie Botha,info@example.co.za,012 000 0109,,Botha Books,supplier,,,,,',
    ',,,,,,,,,,',
    'Name,Email Address,Cell,Work Tel,Company,Tags,Date of Birth,Marketing Consent,Country,ID Number,Notes',
    'Kagiso Molefe,kagiso@example.co.za,0800 000 110,,Molefe Motors,lead,1979-02-31,,,,',
    'Mary Smith,mary@example.com,+44 7700 900123,,,customer,,yes,United Kingdom,,',
    'Naledi Sello,,71 000 111,,,lead,,,Botswana,,',
    'Johan Visser,,8.2E+10,,,,,,,,',
    ',,,,Company only (Pty) Ltd,supplier,,,,,Ask for a contact person',
    "Fatima Patel,fatima@example.co.za,O82 000 0112,,,customer,,,,,Please don't phone. Email only.",
    '"=HYPERLINK(""http://example.com"",""Click me"")",,082 000 0113,,=1+1,,,,,,',
    'Themba Zulu,,082 000 0114 (wife),,,lead,,,,,',
    'Zanele Nkosi,zanele@example.co.za; z.nkosi@example.com,083 000 0115,,,customer,,yes,,,',
    'Zanele Nkosi,zanele.office@example.com,084 000 0116,,Nkosi Attorneys,supplier,,,,,',
    'Riaan Louw,riaan@example.co.za,082 000 0117,,,customer,,unsubscribed,,,',
    'T Mokoena,,+27 82 000 0101,,Mokoena Plumbing & Gas,customer,,,,,'
  ].join('\r\n') + '\r\n'
};
if (typeof module !== 'undefined') module.exports = Sample;
