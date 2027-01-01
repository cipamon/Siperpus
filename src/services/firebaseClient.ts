import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  increment,
  onSnapshot,
  serverTimestamp,
  setLogLevel,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserRole } from '../types';

// Silence internal @firebase/firestore SDK console error spam on free-tier quota limits
try {
  setLogLevel('silent');
} catch {}

const app = initializeApp(firebaseConfig);
function createFirestoreDb() {
  try {
    return initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const firestoreDb = createFirestoreDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/drive');
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache for Google Drive (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
const driveTokenListeners = new Set<(hasToken: boolean) => void>();

function setCachedDriveAccessToken(token: string | null): void {
  cachedDriveAccessToken = token;
  driveTokenListeners.forEach((fn) => {
    try {
      fn(Boolean(token));
    } catch {}
  });
}

export function getGoogleDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function hasGoogleDriveAccessToken(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function clearGoogleDriveAccessToken(): void {
  setCachedDriveAccessToken(null);
}

export function subscribeGoogleDriveToken(listener: (hasToken: boolean) => void): () => void {
  driveTokenListeners.add(listener);
  return () => {
    driveTokenListeners.delete(listener);
  };
}

const QUOTA_COOLDOWN_STORAGE_KEY = 'siperpus_firestore_quota_until';
const QUOTA_COOLDOWN_MS = 15 * 60 * 1000;

function readPersistedQuotaExhausted(): boolean {
  try {
    if (typeof sessionStorage === 'undefined') return false;
    const until = Number(sessionStorage.getItem(QUOTA_COOLDOWN_STORAGE_KEY) || '0');
    return Number.isFinite(until) && Date.now() < until;
  } catch {
    return false;
  }
}

// Circuit breaker when Firestore free daily read/write quota is exhausted
export let isFirestoreQuotaExhausted = readPersistedQuotaExhausted();

export function markFirestoreQuotaExhausted(): void {
  isFirestoreQuotaExhausted = true;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(QUOTA_COOLDOWN_STORAGE_KEY, String(Date.now() + QUOTA_COOLDOWN_MS));
    }
  } catch {}
}

export function resetFirestoreQuotaCircuitBreaker(): void {
  isFirestoreQuotaExhausted = false;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
    }
  } catch {}
}

function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as any)?.code || '';
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('Quota exceeded') ||
    msg.includes('FIRESTORE_QUOTA_EXHAUSTED')
  );
}

export const FIREBASE_PROJECT_INFO = {
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
};

export const GOOGLE_FIRESTORE_CONSOLE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data`;
export const GOOGLE_FIRESTORE_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
export const GOOGLE_FIREBASE_AUTH_CONSOLE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;
export const GOOGLE_SHEETS_NEW_URL = 'https://sheets.new';
export const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  if (isQuotaExceededError(error)) {
    markFirestoreQuotaExhausted();
    return;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Notice: ', JSON.stringify(errInfo));
}

async function probeFirestoreEndpointStatus(): Promise<'ok' | 'quota' | 'config_error' | 'offline'> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(6000) : undefined,
    });
    if (res.status === 429) {
      return 'quota';
    }
    if (res.status === 403 || res.status === 200) {
      return 'ok';
    }
    const bodyText = await res.text().catch(() => '');
    if (bodyText.includes('RESOURCE_EXHAUSTED') || bodyText.includes('Quota')) {
      return 'quota';
    }
    if (res.status === 404 && bodyText.includes('does not exist')) {
      return 'config_error';
    }
    if (res.status === 400) {
      return 'config_error';
    }
    return 'ok';
  } catch {
    return 'offline';
  }
}

// Validate connection to Firestore on boot (non-blocking)
async function testConnection() {
  if (isFirestoreQuotaExhausted) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (isQuotaExceededError(error)) {
      markFirestoreQuotaExhausted();
    } else if (error instanceof Error && error.message.includes('the client is offline')) {
      // Distinguish genuine misconfiguration from HTTP 429 daily free-tier quota exhaustion
      const status = await probeFirestoreEndpointStatus();
      if (status === 'quota') {
        markFirestoreQuotaExhausted();
        console.warn(
          `[Firestore] Kuota harian gratis Firestore sementara tercapai (reset tengah malam waktu Pasifik). Aplikasi tetap berjalan normal menggunakan database server lokal.`
        );
      } else if (status === 'config_error') {
        console.error('Please check your Firebase configuration.');
      }
      // If status === 'ok' or transient 'offline', Firebase config is valid (transient transport hiccup)
    }
  }
}
testConnection();

function sanitizeId(raw: string, maxLen = 128): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned || 'default_id';
}

function truncateStr(val: string | undefined | null, maxLen: number, fallback = '-'): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

let activeGoogleSignInPromise: Promise<FirebaseUser> | null = null;
let googleSignInCooldownUntil = 0;

if (typeof window !== 'undefined' && !(window as any).__siperpusAuthAssertionGuarded) {
  (window as any).__siperpusAuthAssertionGuarded = true;
  window.addEventListener('unhandledrejection', (event) => {
    const msg =
      event?.reason instanceof Error
        ? event.reason.message
        : String(event?.reason || '');
    if (
      msg.includes('INTERNAL ASSERTION FAILED: Pending promise was never set') &&
      (event?.reason?.stack?.includes('onAuthEvent') || msg.includes('Pending promise'))
    ) {
      event.preventDefault();
    }
  });
}

function normalizeGoogleAuthError(err: unknown): Error {
  const code = String((err as any)?.code || '');
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  if (code === 'auth/popup-closed-by-user') {
    return new Error('Jendela login Google ditutup sebelum selesai.');
  }
  if (code === 'auth/cancelled-popup-request') {
    return new Error('Permintaan login Google dibatalkan karena ada proses login lain yang sedang aktif.');
  }
  if (code === 'auth/popup-blocked') {
    return new Error('Popup login Google diblokir oleh browser. Izinkan popup lalu coba lagi.');
  }
  if (rawMsg.includes('INTERNAL ASSERTION FAILED: Pending promise was never set')) {
    return new Error('Koneksi jendela login Google terputus. Tutup popup lama lalu klik Hubungkan Cloud sekali lagi.');
  }
  return err instanceof Error ? err : new Error(rawMsg || 'Gagal masuk dengan Google.');
}

export async function signInWithGoogle(): Promise<FirebaseUser> {
  if (activeGoogleSignInPromise) {
    return activeGoogleSignInPromise;
  }
  if (Date.now() < googleSignInCooldownUntil) {
    throw new Error('Harap tunggu sebentar sebelum membuka jendela login Google kembali.');
  }

  activeGoogleSignInPromise = (async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setCachedDriveAccessToken(credential.accessToken);
      }
      return result.user;
    } catch (err) {
      googleSignInCooldownUntil = Date.now() + 800;
      throw normalizeGoogleAuthError(err);
    } finally {
      activeGoogleSignInPromise = null;
    }
  })();

  return activeGoogleSignInPromise;
}

export async function connectGoogleDriveAccount(): Promise<{
  user: FirebaseUser;
  accessToken: string;
}> {
  if (activeGoogleSignInPromise) {
    await activeGoogleSignInPromise.catch(() => null);
  }
  if (Date.now() < googleSignInCooldownUntil) {
    throw new Error('Harap tunggu sebentar sebelum membuka jendela login Google kembali.');
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Izin akses Google Drive tidak diterima. Silakan coba lagi dan centang izin Google Drive.');
    }
    setCachedDriveAccessToken(credential.accessToken);
    return { user: result.user, accessToken: credential.accessToken };
  } catch (err) {
    googleSignInCooldownUntil = Date.now() + 800;
    throw normalizeGoogleAuthError(err);
  }
}

export async function signOutGoogle(): Promise<void> {
  activeGoogleSignInPromise = null;
  setCachedDriveAccessToken(null);
  await firebaseSignOut(auth);
}

export function subscribeFirebaseAuth(callback: (user: FirebaseUser | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      setCachedDriveAccessToken(null);
    }
    callback(user);
  });
}

/**
 * Syncs authenticated Google user's public profile & isolated PII to Firestore
 */
export async function syncUserProfileToFirestore(params: {
  firebaseUser: FirebaseUser;
  role: UserRole;
  nomorAnggota: string;
  kelas: string;
  nisNip?: string;
  telepon?: string;
  alamat?: string;
}): Promise<void> {
  const { firebaseUser } = params;
  if (!firebaseUser.emailVerified || isFirestoreQuotaExhausted) return;

  const uid = sanitizeId(firebaseUser.uid, 128);
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  const isBootstrappedAdmin = firebaseUser.email === 'cipamon@gmail.com';
  const safeRole: UserRole = isBootstrappedAdmin
    ? params.role
    : params.role === 'ADMIN' || params.role === 'PETUGAS'
    ? 'SISWA'
    : params.role;

  const displayName = truncateStr(firebaseUser.displayName || firebaseUser.email?.split('@')[0], 120, 'Pemustaka SMASA');
  const nomorAnggota = truncateStr(params.nomorAnggota, 40, 'AGT-GOOGLE');
  const kelas = truncateStr(params.kelas, 60, 'Umum / Digital');

  const email = truncateStr(firebaseUser.email, 120, 'user@smasa.sch.id');
  const nisNip = truncateStr(params.nisNip, 40, '-');
  const telepon = truncateStr(params.telepon || firebaseUser.phoneNumber, 30, '-');
  const alamat = truncateStr(params.alamat, 250, 'Kudus, Jawa Tengah');

  await Promise.all([
    (async () => {
      try {
        const userRef = doc(firestoreDb, 'users', uid);
        const existingSnap = await getDoc(userRef);

        if (!existingSnap.exists()) {
          await setDoc(userRef, {
            uid,
            displayName,
            role: safeRole,
            nomorAnggota,
            kelas,
            status: 'AKTIF',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(userRef, {
            displayName,
            nomorAnggota,
            kelas,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }
    })(),
    (async () => {
      try {
        const privateRef = doc(firestoreDb, 'users', uid, 'private', 'info');
        const existingPriv = await getDoc(privateRef);

        if (!existingPriv.exists()) {
          await setDoc(privateRef, {
            uid,
            email,
            nisNip,
            telepon,
            alamat,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(privateRef, {
            email,
            nisNip,
            telepon,
            alamat,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, privatePath);
      }
    })(),
  ]);
}

/**
 * Recursively strips undefined values from objects and arrays so Firestore setDoc/updateDoc never receives unsupported undefined field values.
 */
function sanitizeFirestorePayload<T>(value: T): T {
  if (value === undefined) {
    return null as unknown as T;
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeFirestorePayload(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined) {
      result[key] = sanitizeFirestorePayload(val);
    }
  }
  return result as T;
}

export type LibraryShardId =
  | 'catalog'
  | 'exemplars'
  | 'members'
  | 'users_data'
  | 'circulation'
  | 'visits'
  | 'settings'
  | 'settings_assets'
  | 'karya_data'
  | 'portal_content';

export const ALL_LIBRARY_SHARD_IDS: LibraryShardId[] = [
  'catalog',
  'exemplars',
  'members',
  'users_data',
  'circulation',
  'visits',
  'settings',
  'settings_assets',
  'karya_data',
  'portal_content',
];

const MAX_FIRESTORE_SHARD_BYTES = 920_000;

/**
 * Syncs a library operational shard to Firestore (/library_shards/{shardId})
 */
export async function saveLibraryShardToFirestore(
  shardId: LibraryShardId,
  recordCount: number,
  payload: Record<string, unknown>
): Promise<{ success: boolean; error?: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return { success: false, error: 'User belum terhubung dengan akun Google terverifikasi.' };
  }
  if (isFirestoreQuotaExhausted) {
    return { success: false, error: 'Kuota harian Google Cloud Firestore tercapai.' };
  }

  const cleanShardId = sanitizeId(shardId, 64);
  const path = `library_shards/${cleanShardId}`;
  const uid = sanitizeId(currentUser.uid, 128);
  const safeCount = Math.max(0, Math.min(100000, Math.floor(recordCount)));
  const cleanPayload = sanitizeFirestorePayload(payload);

  try {
    const payloadSize = new Blob([JSON.stringify(cleanPayload)]).size;
    if (payloadSize > MAX_FIRESTORE_SHARD_BYTES) {
      return {
        success: false,
        error: `Ukuran shard ${cleanShardId} (${Math.round(payloadSize / 1024)} KB) melebihi batas aman Firestore.`,
      };
    }
  } catch {
    // Fallback size check if Blob is unavailable
  }

  try {
    const shardRef = doc(firestoreDb, 'library_shards', cleanShardId);
    try {
      // Fast path: 1 roundtrip update with atomic increment (0 extra getDoc reads)
      await updateDoc(shardRef, {
        updatedByUid: uid,
        version: increment(1),
        recordCount: safeCount,
        payload: cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } catch (updateErr: any) {
      const code = String(updateErr?.code || '');
      const msg = String(updateErr?.message || '');
      if (code === 'not-found' || msg.includes('No document to update')) {
        await setDoc(shardRef, {
          shardId: cleanShardId,
          updatedByUid: uid,
          version: 1,
          recordCount: safeCount,
          payload: cleanPayload,
          status: 'ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        throw updateErr;
      }
    }
    return { success: true };
  } catch (error: any) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return { success: false, error: error?.message || 'Gagal menyimpan data ke Firestore' };
  }
}

/**
 * Backs up an uploaded HTML karya file (<= 700 KB) to Cloud Firestore so it survives container restarts.
 */
export async function saveKaryaHtmlBackupToFirestore(
  htmlId: string,
  fileName: string,
  htmlContent: string
): Promise<{ success: boolean; error?: string }> {
  const cleanId = sanitizeId(htmlId, 48);
  if (!cleanId) return { success: false, error: 'ID file HTML tidak valid.' };
  const byteSize = new Blob([htmlContent]).size;
  if (byteSize > 700_000) {
    return { success: false, error: 'File HTML di atas 700 KB hanya disimpan di server lokal.' };
  }
  const shardId = sanitizeId(`karya_html_${cleanId}`, 64) as LibraryShardId;
  return saveLibraryShardToFirestore(shardId, 1, {
    htmlId: cleanId,
    fileName: String(fileName || 'index.html').slice(0, 120),
    htmlContent,
  });
}

/**
 * Checks whether an uploaded HTML karya file already has a backup shard in Cloud Firestore (metadata-only).
 */
export async function doesKaryaHtmlBackupExist(htmlId: string): Promise<boolean> {
  if (isFirestoreQuotaExhausted) return true;
  const cleanId = sanitizeId(htmlId, 48);
  if (!cleanId) return true;
  const shardId = sanitizeId(`karya_html_${cleanId}`, 64);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/library_shards/${encodeURIComponent(
      shardId
    )}?mask.fieldPaths=version&key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url);
    if (res.status === 404) return false;
    return res.ok;
  } catch {
    return true;
  }
}

/**
 * Reads a library operational shard from Firestore
 */
export async function loadLibraryShardFromFirestore(
  shardId: LibraryShardId
): Promise<{ version: number; recordCount: number; payload: Record<string, unknown>; updatedAtMs: number } | null> {
  if (isFirestoreQuotaExhausted) return null;
  const cleanShardId = sanitizeId(shardId, 64);
  const path = `library_shards/${cleanShardId}`;

  try {
    const shardRef = doc(firestoreDb, 'library_shards', cleanShardId);
    const snap = await getDoc(shardRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    const updatedAtMs =
      typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : 0;
    return {
      version: Number(data.version || 1),
      recordCount: Number(data.recordCount || 0),
      payload: (data.payload as Record<string, unknown>) || {},
      updatedAtMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

/**
 * Subscribes to a library shard in Firestore for real-time updates
 */
export function subscribeLibraryShard(
  shardId: LibraryShardId,
  onUpdate: (data: {
    version: number;
    recordCount: number;
    payload: Record<string, unknown>;
    updatedAtMs: number;
    fromCache: boolean;
  }) => void
): Unsubscribe | null {
  if (isFirestoreQuotaExhausted) return null;
  const cleanShardId = sanitizeId(shardId, 64);
  const path = `library_shards/${cleanShardId}`;
  const shardRef = doc(firestoreDb, 'library_shards', cleanShardId);

  return onSnapshot(
    shardRef,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        const updatedAtMs =
          typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : 0;
        onUpdate({
          version: Number(d.version || 1),
          recordCount: Number(d.recordCount || 0),
          payload: (d.payload as Record<string, unknown>) || {},
          updatedAtMs,
          fromCache: Boolean(snap.metadata?.fromCache),
        });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

/**
 * Saves an AI Librarian chat session to Firestore (/users/{uid}/chats/{chatId})
 */
export async function saveChatSessionToFirestore(params: {
  chatId: string;
  title: string;
  model: 'gemini-3.8-flash' | 'gemini-3.1-flash-lite';
  messages: { role: 'user' | 'model'; text: string; timestamp: string }[];
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || isFirestoreQuotaExhausted) return;

  const uid = sanitizeId(currentUser.uid, 128);
  const chatId = sanitizeId(params.chatId, 128);
  const path = `users/${uid}/chats/${chatId}`;

  const serializedMessages = params.messages
    .slice(-50)
    .map((m) => `[${m.role.toUpperCase()}] ${m.text}`.slice(0, 3900));
  if (serializedMessages.length === 0) {
    serializedMessages.push('[MODEL] Halo, selamat datang di Asisten Pustakawan Digital SMASA.');
  }

  const lastPreview = truncateStr(
    params.messages[params.messages.length - 1]?.text || 'Percakapan Pustakawan AI',
    500,
    'Percakapan Pustakawan AI'
  );
  const safeTitle = truncateStr(params.title, 120, 'Diskusi Pustakawan SMASA');
  const safeModel =
    params.model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-3.8-flash';

  try {
    const chatRef = doc(firestoreDb, 'users', uid, 'chats', chatId);
    const snap = await getDoc(chatRef);
    if (!snap.exists()) {
      await setDoc(chatRef, {
        chatId,
        uid,
        title: safeTitle,
        model: safeModel,
        lastMessagePreview: lastPreview,
        messages: serializedMessages,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(chatRef, {
        title: safeTitle,
        model: safeModel,
        lastMessagePreview: lastPreview,
        messages: serializedMessages,
        status: 'ACTIVE',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface FirestoreShardInspection {
  shardId: string;
  label: string;
  exists: boolean;
  version: number;
  recordCount: number;
  status: string;
  updatedByUid: string;
}

/**
 * Inspects all library shards in Google Cloud Firestore for the Database Checker UI
 */
export async function inspectFirestoreShards(): Promise<FirestoreShardInspection[]> {
  const shardMeta: { id: LibraryShardId; label: string }[] = [
    { id: 'catalog', label: 'Katalog Buku, Pengarang, Penerbit, Kategori & Rak' },
    { id: 'exemplars', label: 'Inventaris Eksemplar & Barcode Fisik' },
    { id: 'members', label: 'Data Anggota & Kelas' },
    { id: 'users_data', label: 'Akun Pengguna & Petugas' },
    { id: 'circulation', label: 'Transaksi Peminjaman, Pengembalian & Denda' },
    { id: 'visits', label: 'Presensi Kunjungan & Log Aktivitas' },
    { id: 'settings', label: 'Pengaturan Sistem & Portal Publik' },
    { id: 'settings_assets', label: 'Aset Logo, Stempel & Gambar Pengaturan' },
    { id: 'karya_data', label: 'Galeri Karya Siswa & Guru' },
    { id: 'portal_content', label: 'Konten Portal Publik & Draft (2 Arah)' },
  ];

  return Promise.all(
    shardMeta.map(async (s): Promise<FirestoreShardInspection> => {
      if (isFirestoreQuotaExhausted) {
        return {
          shardId: s.id,
          label: s.label,
          exists: false,
          version: 0,
          recordCount: 0,
          status: 'TERSIMPAN_DI_SERVER_LOKAL',
          updatedByUid: '-',
        };
      }
      const path = `library_shards/${s.id}`;
      try {
        const snap = await getDoc(doc(firestoreDb, 'library_shards', s.id));
        if (snap.exists()) {
          const d = snap.data();
          return {
            shardId: s.id,
            label: s.label,
            exists: true,
            version: Number(d.version || 1),
            recordCount: Number(d.recordCount || 0),
            status: String(d.status || 'ACTIVE'),
            updatedByUid: String(d.updatedByUid || '-'),
          };
        }
        return {
          shardId: s.id,
          label: s.label,
          exists: false,
          version: 0,
          recordCount: 0,
          status: 'BELUM_DISINKRONKAN',
          updatedByUid: '-',
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        return {
          shardId: s.id,
          label: s.label,
          exists: false,
          version: 0,
          recordCount: 0,
          status: isFirestoreQuotaExhausted ? 'TERSIMPAN_DI_SERVER_LOKAL' : 'BELUM_DISINKRONKAN',
          updatedByUid: '-',
        };
      }
    })
  );
}
