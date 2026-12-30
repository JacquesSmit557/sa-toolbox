/* Three invented businesses. Each fills in a month and a campaign. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CostSamples = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return [
    { id: 'salon', kind: 'Hair salon', name: 'The Purple Comb',
      raw: { replies: '640', utility: '420', marketing: '300', sent: '300', delivered: '95', replyRate: '12' } },
    { id: 'courier', kind: 'Courier desk', name: 'Tortoise Express',
      raw: { replies: '5200', utility: '18000', numbers: '3', inWindow: '10', sent: '2500', delivered: '96', replyRate: '4' } },
    { id: 'shop', kind: 'Online shop', name: 'Padkos Pantry',
      raw: { replies: '3800', utility: '2600', marketing: '6000', authentication: '900', adReplies: '30',
        spread: '2.5', feeMessage: '5', feeMonth: '450', vatProvider: true, sent: '6000', delivered: '94', replyRate: '6' } }
  ];
});
