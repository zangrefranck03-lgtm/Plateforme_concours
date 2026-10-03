const test = require('node:test');
const assert = require('node:assert/strict');

const { initierPaiement } = require('../src/services/mobile-money.service');

test('initie un paiement Orange Money avec token OAuth et requête fournisseur', async () => {
  process.env.PAYMENT_PROVIDER = 'orange_money';
  process.env.ORANGE_MONEY_BASE_URL = 'https://api.orange.bf';
  process.env.ORANGE_MONEY_CLIENT_ID = 'client-id';
  process.env.ORANGE_MONEY_CLIENT_SECRET = 'client-secret';
  process.env.ORANGE_MONEY_PARTNER_CODE = 'PARTNER-123';

  const calls = [];
  global.fetch = async (url, options = {}) => {
    calls.push({ url, options });

    if (url === 'https://api.orange.bf/oauth/token') {
      return {
        ok: true,
        json: async () => ({ access_token: 'token-abc' }),
      };
    }

    if (url === 'https://api.orange.bf/api/payments') {
      return {
        ok: true,
        json: async () => ({
          status: 'accepted',
          transactionId: 'tx-123',
        }),
      };
    }

    throw new Error(`URL non attendue : ${url}`);
  };

  const resultat = await initierPaiement({
    moyen: 'orange_money',
    telephone: '+22670000000',
    montant: 2000,
    reference: 'REF-1',
  });

  assert.deepEqual(resultat, {
    reference_transaction: 'tx-123',
    status: 'accepted',
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.orange.bf/oauth/token');
  assert.equal(calls[1].url, 'https://api.orange.bf/api/payments');
  assert.match(calls[1].options.body, /"telephone":"\+22670000000"/);
  assert.match(calls[1].options.body, /"montant":2000/);
});
