/**
 * Security Rules Dirty-Dozen Verification Suite (Phase 0 TDD Specification)
 * Verifies that all 12 adversarial payloads defined in security_spec.md are rejected.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TEST_CASES: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on UserPublicProfile',
    collectionPath: '/users/user_01',
    operation: 'create',
    auth: { uid: 'user_01', email: 'student@smasa.sch.id', email_verified: true },
    payload: {
      uid: 'user_01',
      displayName: 'Budi Santoso',
      role: 'SISWA',
      nomorAnggota: 'AGT-000101',
      kelas: 'XII MIPA 1',
      status: 'AKTIF',
      isSuperAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoof',
    collectionPath: '/library_shards/catalog',
    operation: 'update',
    auth: { uid: 'spoof_uid', email: 'cipamon@gmail.com', email_verified: false },
    payload: { shardId: 'catalog' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Assigned ADMIN Role During Profile Creation',
    collectionPath: '/users/user_02',
    operation: 'create',
    auth: { uid: 'user_02', email: 'student2@smasa.sch.id', email_verified: true },
    payload: {
      uid: 'user_02',
      displayName: 'Attacker',
      role: 'ADMIN',
      nomorAnggota: 'AGT-000102',
      kelas: 'XII MIPA 2',
      status: 'AKTIF',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-User Profile Hijack',
    collectionPath: '/users/user_victim',
    operation: 'create',
    auth: { uid: 'user_attacker', email: 'attacker@smasa.sch.id', email_verified: true },
    payload: {
      uid: 'user_victim',
      displayName: 'Victim',
      role: 'SISWA',
      nomorAnggota: 'AGT-000103',
      kelas: 'X-1',
      status: 'AKTIF',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'PII Lateral Scraping on Private Subcollection',
    collectionPath: '/users/user_victim/private/info',
    operation: 'get',
    auth: { uid: 'user_attacker', email: 'attacker@smasa.sch.id', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID Poisoning via Invalid Characters',
    collectionPath: '/users/user$bad!id',
    operation: 'create',
    auth: { uid: 'user$bad!id', email: 'bad@smasa.sch.id', email_verified: true },
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp Forgery on Create',
    collectionPath: '/users/user_03',
    operation: 'create',
    auth: { uid: 'user_03', email: 's3@smasa.sch.id', email_verified: true },
    payload: {
      uid: 'user_03',
      displayName: 'Forged Time',
      role: 'SISWA',
      nomorAnggota: 'AGT-000104',
      kelas: 'XI-1',
      status: 'AKTIF',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable Field Mutation (uid change on update)',
    collectionPath: '/users/user_01',
    operation: 'update',
    auth: { uid: 'user_01', email: 'student@smasa.sch.id', email_verified: true },
    payload: {
      uid: 'different_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Bypass on Closed ChatSession',
    collectionPath: '/users/user_01/chats/chat_closed',
    operation: 'update',
    auth: { uid: 'user_01', email: 'student@smasa.sch.id', email_verified: true },
    payload: {
      title: 'Reopened illegally',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded Array Exhaustion (> 50 messages)',
    collectionPath: '/users/user_01/chats/chat_01',
    operation: 'create',
    auth: { uid: 'user_01', email: 'student@smasa.sch.id', email_verified: true },
    payload: {
      messages: new Array(60).fill('msg'),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned Subcollection Write Without Parent User',
    collectionPath: '/users/nonexistent_user/chats/chat_01',
    operation: 'create',
    auth: { uid: 'nonexistent_user', email: 'ghost@smasa.sch.id', email_verified: true },
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning on Update (wrong type for displayName)',
    collectionPath: '/users/user_01',
    operation: 'update',
    auth: { uid: 'user_01', email: 'student@smasa.sch.id', email_verified: true },
    payload: {
      displayName: 999999,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
