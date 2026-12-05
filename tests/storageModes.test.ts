import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEYS,
  EXPORT_SCHEMA_VERSION,
  DEMO_OPENING_BALANCE,
  DEMO_PROFILE,
  DEMO_TRANSACTIONS,
  DEFAULT_PROFILE,
  loadAndMigrateWorkspaces,
  saveModeWorkspaceData,
  createDefaultIsiWorkspaceData,
  createDefaultDemoWorkspaceData,
  buildExportBackupData,
  parseImportedJson,
  resolveBackupMode,
  extractWorkspaceFromBackup,
  saveToStorage,
} from '../src/utils/storage';

function setupMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    get length() {
      return store.size;
    },
  };
  (globalThis as any).window = {};
  (globalThis as any).localStorage = mockStorage;
  return mockStorage;
}

test('A. Mode Isi data stays 100% intact when switching to Mode Demo and back', () => {
  setupMockLocalStorage();

  // First boot
  const boot1 = loadAndMigrateWorkspaces();
  assert.equal(boot1.activeMode, 'demo');

  // Switch to Mode Isi, set opening balance + transactions
  const isiWorkspace = createDefaultIsiWorkspaceData();
  isiWorkspace.openingBalance = { amount: 2500000, effectiveDate: '2026-11-18' };
  isiWorkspace.transactions = [
    {
      id: 'isi-tx-1',
      type: 'expense',
      amount: 75000,
      category: 'Makanan',
      description: 'Beli beras',
      date: '2026-11-18',
      isDemo: false,
    },
    {
      id: 'isi-tx-2',
      type: 'income',
      amount: 4500000,
      category: 'Gaji',
      description: 'Gaji bulanan',
      date: '2026-11-18',
      isDemo: false,
    },
  ];
  saveModeWorkspaceData('isi', isiWorkspace);
  saveToStorage(STORAGE_KEYS.IS_DEMO_ACTIVE, false);

  // Switch to Mode Demo and verify Demo works independently
  saveToStorage(STORAGE_KEYS.IS_DEMO_ACTIVE, true);
  const bootDemo = loadAndMigrateWorkspaces();
  assert.equal(bootDemo.activeMode, 'demo');
  assert.equal(bootDemo.demoData.openingBalance.amount, DEMO_OPENING_BALANCE.amount);

  // Switch back to Mode Isi
  saveToStorage(STORAGE_KEYS.IS_DEMO_ACTIVE, false);
  const bootBackIsi = loadAndMigrateWorkspaces();
  assert.equal(bootBackIsi.activeMode, 'isi');
  assert.equal(bootBackIsi.isiData.openingBalance.amount, 2500000);
  assert.equal(bootBackIsi.isiData.transactions.length, 2);
  assert.equal(bootBackIsi.isiData.transactions[0].description, 'Beli beras');
});

test('B. Edits in Mode Demo never alter Mode Isi and persist across mode switches', () => {
  setupMockLocalStorage();
  loadAndMigrateWorkspaces();

  // Save real Mode Isi data
  const isiWorkspace = createDefaultIsiWorkspaceData();
  isiWorkspace.openingBalance = { amount: 1750000, effectiveDate: '2026-11-18' };
  isiWorkspace.transactions = [
    {
      id: 'isi-only-1',
      type: 'expense',
      amount: 50000,
      category: 'Transportasi',
      description: 'Bensin kerja',
      date: '2026-11-18',
      isDemo: false,
    },
  ];
  saveModeWorkspaceData('isi', isiWorkspace);

  // Edit Mode Demo simulation
  const demoWorkspace = createDefaultDemoWorkspaceData();
  demoWorkspace.transactions = [
    ...demoWorkspace.transactions,
    {
      id: 'demo-custom-tx',
      type: 'expense',
      amount: 99000,
      category: 'Makanan',
      description: 'Simulasi makan malam',
      date: '2026-10-12',
      isDemo: true,
    },
  ];
  saveModeWorkspaceData('demo', demoWorkspace);

  // Switch to Mode Isi -> verify untouched
  saveToStorage(STORAGE_KEYS.IS_DEMO_ACTIVE, false);
  const afterIsi = loadAndMigrateWorkspaces();
  assert.equal(afterIsi.isiData.openingBalance.amount, 1750000);
  assert.equal(afterIsi.isiData.transactions.length, 1);
  assert.equal(afterIsi.isiData.transactions[0].id, 'isi-only-1');

  // Switch back to Mode Demo -> verify Demo edit preserved
  saveToStorage(STORAGE_KEYS.IS_DEMO_ACTIVE, true);
  const afterDemo = loadAndMigrateWorkspaces();
  assert.ok(afterDemo.demoData.transactions.some((tx) => tx.id === 'demo-custom-tx'));
});

test('C. Backup & Restore preserves mode identity, schema version, v1 compatibility, and isolates modes', () => {
  setupMockLocalStorage();

  const isiWorkspace = createDefaultIsiWorkspaceData();
  isiWorkspace.openingBalance = { amount: 3000000, effectiveDate: '2026-11-18' };
  isiWorkspace.transactions = [
    {
      id: 'tx-real-1',
      type: 'income',
      amount: 3000000,
      category: 'Usaha',
      description: 'Omzet mingguan',
      date: '2026-11-18',
      isDemo: false,
    },
  ];

  const demoWorkspace = createDefaultDemoWorkspaceData();

  // Export Mode Isi & Mode Demo JSON
  const isiBackup = buildExportBackupData('isi', isiWorkspace, 'id');
  const demoBackup = buildExportBackupData('demo', demoWorkspace, 'id');

  assert.equal(isiBackup.version, EXPORT_SCHEMA_VERSION);
  assert.equal(isiBackup.mode, 'isi');
  assert.equal(isiBackup.isDemoActive, false);

  assert.equal(demoBackup.version, EXPORT_SCHEMA_VERSION);
  assert.equal(demoBackup.mode, 'demo');
  assert.equal(demoBackup.isDemoActive, true);

  // Parse & resolve targets
  const parsedIsi = parseImportedJson(JSON.stringify(isiBackup))!;
  const parsedDemo = parseImportedJson(JSON.stringify(demoBackup))!;
  assert.ok(parsedIsi);
  assert.ok(parsedDemo);
  assert.equal(resolveBackupMode(parsedIsi), 'isi');
  assert.equal(resolveBackupMode(parsedDemo), 'demo');

  // Restore Mode Demo backup strictly to 'demo' target -> Mode Isi remains untouched
  saveModeWorkspaceData('isi', isiWorkspace);
  const restoredDemo = extractWorkspaceFromBackup(parsedDemo, resolveBackupMode(parsedDemo));
  saveModeWorkspaceData('demo', restoredDemo);
  const verifyAfterDemoRestore = loadAndMigrateWorkspaces();
  assert.equal(verifyAfterDemoRestore.isiData.openingBalance.amount, 3000000);
  assert.equal(verifyAfterDemoRestore.isiData.transactions[0].id, 'tx-real-1');

  // Restore Mode Isi backup strictly to 'isi' target
  const restoredIsi = extractWorkspaceFromBackup(parsedIsi, resolveBackupMode(parsedIsi));
  saveModeWorkspaceData('isi', restoredIsi);
  const verifyAfterIsiRestore = loadAndMigrateWorkspaces();
  assert.equal(verifyAfterIsiRestore.isiData.transactions[0].isDemo, false);
  assert.equal(verifyAfterIsiRestore.isiData.openingBalance.amount, 3000000);

  // Legacy v1 backup without `mode` field still routes cleanly via `isDemoActive`
  const legacyV1Isi = parseImportedJson(
    JSON.stringify({
      version: 1,
      exportedAt: '2026-10-15T00:00:00.000Z',
      profile: DEFAULT_PROFILE,
      transactions: [{ id: 'old-1', type: 'expense', amount: 25000, category: 'Makanan', description: 'Bakso', date: '2026-10-15' }],
      upcomingExpenses: [],
      opportunities: [],
      isDemoActive: false,
    })
  )!;
  assert.equal(resolveBackupMode(legacyV1Isi), 'isi');
});

test('D. Safe migration preserves existing legacy v1 localStorage user data in Mode Isi', () => {
  const store = setupMockLocalStorage();

  // Simulate pre-fix browser state with user data in Mode Isi (v1 keys only)
  store.setItem(STORAGE_KEYS.INITIALIZED, JSON.stringify(true));
  store.setItem(STORAGE_KEYS.IS_DEMO_ACTIVE, JSON.stringify(false));
  store.setItem(
    STORAGE_KEYS.OPENING_BALANCE,
    JSON.stringify({ amount: 5250000, effectiveDate: '2026-11-01' })
  );
  store.setItem(
    STORAGE_KEYS.TRANSACTIONS,
    JSON.stringify([
      {
        id: 'legacy-user-tx-1',
        type: 'expense',
        amount: 120000,
        category: 'Listrik',
        description: 'Token listrik rumah',
        date: '2026-11-10',
        isDemo: false,
      },
    ])
  );
  store.setItem(STORAGE_KEYS.PROFILE, JSON.stringify({ ...DEFAULT_PROFILE, name: 'Keluarga Ahmad' }));
  store.setItem(STORAGE_KEYS.UPCOMING, JSON.stringify([]));
  store.setItem(STORAGE_KEYS.OPPORTUNITIES, JSON.stringify([]));
  store.setItem(STORAGE_KEYS.SALES_RECORDS, JSON.stringify([]));

  const migrated = loadAndMigrateWorkspaces();
  assert.equal(migrated.activeMode, 'isi');
  assert.equal(migrated.isiData.openingBalance.amount, 5250000);
  assert.equal(migrated.isiData.profile.name, 'Keluarga Ahmad');
  assert.equal(migrated.isiData.transactions.length, 1);
  assert.equal(migrated.isiData.transactions[0].id, 'legacy-user-tx-1');

  // Demo workspace initialized separately without overwriting Mode Isi
  assert.equal(migrated.demoData.profile.name, DEMO_PROFILE.name);
  assert.equal(migrated.demoData.transactions.length, DEMO_TRANSACTIONS.length);
});
