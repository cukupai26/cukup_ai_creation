import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_TRANSACTION_PARSE_TIMEOUT_MS,
  getTransactionParseErrorMessage,
  parseAndValidateAiTransaction,
  parseNaturalTransactionWithTimeout,
} from '../src/utils/transactionParser';

test('1. Transaction Parser constant & Indonesian error message match specification', () => {
  assert.equal(AI_TRANSACTION_PARSE_TIMEOUT_MS, 12000);
  assert.equal(
    getTransactionParseErrorMessage('id'),
    'Maaf, analisis gagal atau terlalu lama. Silakan ketik satu transaksi per kalimat atau isi lewat Form Manual.'
  );
});

test('2. Valid JSON object and stringified JSON parse into expected transaction shape', () => {
  const objResult = parseAndValidateAiTransaction(
    {
      type: 'expense',
      amount: 75000,
      category: 'Makanan',
      description: 'Beli beras',
      date: '2026-11-18',
      confidence: 0.95,
    },
    '2026-11-18',
    'Saya beli beras Rp75.000'
  );
  assert.equal(objResult.type, 'expense');
  assert.equal(objResult.amount, 75000);
  assert.equal(objResult.category, 'Makanan');
  assert.equal(objResult.description, 'Beli beras');
  assert.equal(objResult.date, '2026-11-18');
  assert.equal(objResult.confidence, 0.95);

  const jsonStrResult = parseAndValidateAiTransaction(
    JSON.stringify({
      type: 'income',
      amount: 4500000,
      category: 'Gaji',
      description: 'Gaji masuk bulan ini',
      date: 'invalid-date',
      confidence: 1.5,
    }),
    '2026-11-18',
    'Gaji masuk 4.5jt'
  );
  assert.equal(jsonStrResult.type, 'income');
  assert.equal(jsonStrResult.amount, 4500000);
  assert.equal(jsonStrResult.category, 'Gaji');
  assert.equal(jsonStrResult.date, '2026-11-18'); // falls back cleanly
  assert.equal(jsonStrResult.confidence, 0.9); // out-of-range confidence normalized
});

test('3. Empty responses, invalid JSON, and malformed structures are rejected cleanly', () => {
  assert.throws(() => parseAndValidateAiTransaction('', '2026-11-18', 'tes'), /EMPTY_AI_RESPONSE/);
  assert.throws(() => parseAndValidateAiTransaction(null, '2026-11-18', 'tes'), /INVALID_AI_STRUCTURE/);
  assert.throws(() => parseAndValidateAiTransaction({}, '2026-11-18', 'tes'), /EMPTY_AI_OBJECT/);
  assert.throws(() => parseAndValidateAiTransaction('{not-json', '2026-11-18', 'tes'), /INVALID_AI_JSON/);
  assert.throws(
    () =>
      parseAndValidateAiTransaction(
        { type: 'transfer', amount: 50000, category: 'Makanan' },
        '2026-11-18',
        'tes'
      ),
    /INVALID_TRANSACTION_TYPE/
  );
  assert.throws(
    () =>
      parseAndValidateAiTransaction(
        { type: 'expense', amount: 0, category: 'Makanan' },
        '2026-11-18',
        'tes'
      ),
    /INVALID_TRANSACTION_AMOUNT/
  );
  assert.throws(
    () =>
      parseAndValidateAiTransaction(
        { type: 'expense', amount: 50000, category: '' },
        '2026-11-18',
        'tes'
      ),
    /MISSING_TRANSACTION_CATEGORY/
  );
});

test('4. Timeout aborts AbortController cleanly and surfaces required Indonesian warning', async () => {
  const controller = new AbortController();
  let signalAbortedInsideFetch = false;

  await assert.rejects(
    () =>
      parseNaturalTransactionWithTimeout({
        text: 'Beli beras 75rb',
        currentDate: '2026-11-18',
        language: 'id',
        controller,
        timeoutMs: 35,
        fetcher: (_url, options) =>
          new Promise((_resolve, reject) => {
            options.signal?.addEventListener('abort', () => {
              signalAbortedInsideFetch = true;
              reject(new Error('Aborted'));
            });
          }),
      }),
    (err: Error) => {
      assert.equal(
        err.message,
        'Maaf, analisis gagal atau terlalu lama. Silakan ketik satu transaksi per kalimat atau isi lewat Form Manual.'
      );
      return true;
    }
  );

  assert.equal(controller.signal.aborted, true);
  assert.equal(signalAbortedInsideFetch, true);
});

test('5. Fast valid response resolves without triggering AbortController', async () => {
  const controller = new AbortController();

  const result = await parseNaturalTransactionWithTimeout({
    text: 'Bayar listrik 250rb',
    currentDate: '2026-11-18',
    language: 'id',
    controller,
    timeoutMs: 500,
    fetcher: async () => ({
      type: 'expense',
      amount: 250000,
      category: 'Listrik',
      description: 'Bayar listrik',
      date: '2026-11-18',
      confidence: 0.92,
    }),
  });

  assert.equal(controller.signal.aborted, false);
  assert.equal(result.amount, 250000);
  assert.equal(result.category, 'Listrik');
});
