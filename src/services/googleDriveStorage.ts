import {
  clearGoogleDriveAccessToken,
  getGoogleDriveAccessToken,
} from './firebaseClient';

export const DEFAULT_GOOGLE_DRIVE_FOLDER_ID = '1nTBUeScfV969tCkI_nb8Aru4lviVKDxL';
export const DEFAULT_GOOGLE_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1nTBUeScfV969tCkI_nb8Aru4lviVKDxL?usp=sharing';

export type DriveFolderCategory =
  | 'Foto'
  | 'Buku'
  | 'PDF'
  | 'Spreadsheet'
  | 'Doc'
  | 'HTML'
  | 'Backup'
  | 'Lainnya';

export const ALL_DRIVE_SUBFOLDERS: DriveFolderCategory[] = [
  'Foto',
  'Buku',
  'PDF',
  'Spreadsheet',
  'Doc',
  'HTML',
  'Backup',
  'Lainnya',
];

export interface DriveUploadedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  category: DriveFolderCategory;
  folderId: string;
  webViewLink: string;
  directViewUrl: string;
  embedPreviewUrl: string;
  thumbnailUrl: string;
  htmlRunnerUrl?: string;
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
  category?: DriveFolderCategory;
}

export interface DriveFolderOverview {
  rootFolderId: string;
  rootFolderName: string;
  subfolders: Array<{
    name: string;
    id: string;
    fileCount: number;
    webViewLink?: string;
  }>;
  recentFiles: DriveFileSummary[];
  needsReauth?: boolean;
  error?: string;
}

export interface DriveUploadOptions {
  file: Blob | File;
  fileName: string;
  mimeType?: string;
  category?: DriveFolderCategory;
  rootFolderId?: string;
  makePublicReadable?: boolean;
  autoOrganize?: boolean;
}

// In-memory cache of subfolder IDs per root folder so uploads never duplicate folders
const subfolderIdCache = new Map<string, string>();
let autoBackupTimer: ReturnType<typeof setTimeout> | null = null;
let isAutoBackupRunning = false;
let lastAutoBackupHash = '';

const uploadHistoryListeners = new Set<(items: DriveUploadedFile[]) => void>();
const sessionUploadHistory: DriveUploadedFile[] = [];

export function getSessionDriveUploadHistory(): DriveUploadedFile[] {
  return [...sessionUploadHistory];
}

export function subscribeDriveUploadHistory(
  listener: (items: DriveUploadedFile[]) => void
): () => void {
  uploadHistoryListeners.add(listener);
  return () => {
    uploadHistoryListeners.delete(listener);
  };
}

function recordUploadHistory(item: DriveUploadedFile): void {
  sessionUploadHistory.unshift(item);
  if (sessionUploadHistory.length > 30) {
    sessionUploadHistory.length = 30;
  }
  const snapshot = [...sessionUploadHistory];
  uploadHistoryListeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {}
  });
}

export function parseDriveFolderId(rawInput?: string | null): string {
  const val = String(rawInput || '').trim();
  if (!val) return DEFAULT_GOOGLE_DRIVE_FOLDER_ID;
  const folderMatch = val.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idParamMatch = val.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/);
  if (idParamMatch?.[1]) return idParamMatch[1];
  if (/^[a-zA-Z0-9_-]{10,120}$/.test(val)) return val;
  return DEFAULT_GOOGLE_DRIVE_FOLDER_ID;
}

export function classifyDriveCategory(
  fileName: string,
  mimeType?: string,
  preferredCategory?: DriveFolderCategory
): DriveFolderCategory {
  if (preferredCategory) return preferredCategory;
  const lowerName = String(fileName || '').toLowerCase();
  const lowerMime = String(mimeType || '').toLowerCase();

  if (lowerMime.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|svg|avif)$/.test(lowerName)) {
    return 'Foto';
  }
  if (lowerMime.includes('text/html') || /\.(html|htm)$/.test(lowerName)) {
    return 'HTML';
  }
  if (
    lowerMime.includes('spreadsheet') ||
    lowerMime.includes('excel') ||
    lowerMime === 'text/csv' ||
    /\.(xlsx|xls|csv|ods|tsv)$/.test(lowerName)
  ) {
    return 'Spreadsheet';
  }
  if (
    lowerMime.includes('wordprocessing') ||
    lowerMime.includes('msword') ||
    lowerMime === 'application/rtf' ||
    lowerMime === 'text/plain' ||
    /\.(docx?|odt|rtf|txt|md)$/.test(lowerName)
  ) {
    return 'Doc';
  }
  if (/\.(epub|mobi|azw3?)$/.test(lowerName)) {
    return 'Buku';
  }
  if (lowerMime === 'application/pdf' || /\.pdf$/.test(lowerName)) {
    return 'PDF';
  }
  if (lowerMime === 'application/json' || /\.json$/.test(lowerName)) {
    return 'Backup';
  }
  return 'Lainnya';
}

function escapeDriveQueryValue(val: string): string {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function getSafeAuthHeaders(): HeadersInit {
  const token = getGoogleDriveAccessToken();
  if (!token) {
    throw new Error('NEEDS_REAUTH');
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

function handleDriveResponseStatus(res: Response): void {
  if (res.status === 401) {
    clearGoogleDriveAccessToken();
    throw new Error('NEEDS_REAUTH');
  }
}

export async function ensureDriveSubfolder(
  rootFolderId: string,
  category: DriveFolderCategory
): Promise<string> {
  const cleanRoot = parseDriveFolderId(rootFolderId);
  const cacheKey = `${cleanRoot}::${category}`;
  const cached = subfolderIdCache.get(cacheKey);
  if (cached) return cached;

  const headers = getSafeAuthHeaders();
  const q = `'${escapeDriveQueryValue(cleanRoot)}' in parents and name = '${escapeDriveQueryValue(
    category
  )}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      q
    )}&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers }
  );
  handleDriveResponseStatus(searchRes);
  if (!searchRes.ok) {
    const errText = await searchRes.text().catch(() => '');
    throw new Error(`Gagal memeriksa subfolder "${category}" di Google Drive (${searchRes.status}): ${errText.slice(0, 120)}`);
  }

  const searchJson = await searchRes.json();
  const existing = Array.isArray(searchJson?.files) ? searchJson.files[0] : null;
  if (existing?.id) {
    subfolderIdCache.set(cacheKey, String(existing.id));
    return String(existing.id);
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: category,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [cleanRoot],
      }),
    }
  );
  handleDriveResponseStatus(createRes);
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Gagal membuat subfolder "${category}" di Google Drive (${createRes.status}): ${errText.slice(0, 120)}`);
  }
  const created = await createRes.json();
  const id = String(created.id);
  subfolderIdCache.set(cacheKey, id);
  return id;
}

export async function ensureAllDriveSubfolders(
  rootFolderId?: string
): Promise<Record<DriveFolderCategory, string>> {
  const cleanRoot = parseDriveFolderId(rootFolderId);
  const result = {} as Record<DriveFolderCategory, string>;
  for (const cat of ALL_DRIVE_SUBFOLDERS) {
    result[cat] = await ensureDriveSubfolder(cleanRoot, cat);
  }
  return result;
}

async function grantPublicReadPermission(fileId: string): Promise<void> {
  try {
    const headers = getSafeAuthHeaders();
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        fileId
      )}/permissions?supportsAllDrives=true`,
      {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
        }),
      }
    );
  } catch {
    // Non-blocking: some Workspace domains restrict anyone-with-link sharing
  }
}

export async function uploadFileToGoogleDrive(
  options: DriveUploadOptions
): Promise<DriveUploadedFile> {
  const cleanRoot = parseDriveFolderId(options.rootFolderId);
  const fileName = String(options.fileName || 'file').trim().slice(0, 180) || 'file';
  const resolvedMime =
    options.mimeType ||
    (options.file instanceof File ? options.file.type : options.file.type) ||
    'application/octet-stream';
  const category = classifyDriveCategory(fileName, resolvedMime, options.category);
  const autoOrganize = options.autoOrganize !== false;
  const targetFolderId = autoOrganize
    ? await ensureDriveSubfolder(cleanRoot, category)
    : cleanRoot;

  const headers = getSafeAuthHeaders();
  const metadata = {
    name: fileName,
    parents: [targetFolderId],
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=utf-8' })
  );
  form.append('file', options.file, fileName);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,parents&supportsAllDrives=true',
    {
      method: 'POST',
      headers,
      body: form,
    }
  );
  handleDriveResponseStatus(uploadRes);
  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`Gagal mengunggah "${fileName}" ke Google Drive (${uploadRes.status}): ${errText.slice(0, 150)}`);
  }

  const uploaded = await uploadRes.json();
  const fileId = String(uploaded.id || '');
  if (!fileId) {
    throw new Error('Google Drive tidak mengembalikan ID file.');
  }

  if (options.makePublicReadable !== false && category !== 'Backup') {
    await grantPublicReadPermission(fileId);
  }

  const record: DriveUploadedFile = {
    id: fileId,
    name: String(uploaded.name || fileName),
    mimeType: String(uploaded.mimeType || resolvedMime),
    size: Number(uploaded.size || options.file.size || 0),
    category,
    folderId: targetFolderId,
    webViewLink: String(uploaded.webViewLink || `https://drive.google.com/file/d/${fileId}/view`),
    directViewUrl: `https://drive.google.com/file/d/${fileId}/view`,
    embedPreviewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`,
    ...(category === 'HTML' ? { htmlRunnerUrl: `/api/karya/gdrive-html/${fileId}` } : {}),
  };

  recordUploadHistory(record);
  return record;
}

/**
 * Best-effort auto-upload to Google Drive when an active Drive access token is present in memory.
 * Returns null gracefully when Drive is not connected in the current session so local fallback continues.
 */
export async function tryAutoUploadToDrive(options: DriveUploadOptions): Promise<DriveUploadedFile | null> {
  if (!getGoogleDriveAccessToken()) {
    return null;
  }
  try {
    return await uploadFileToGoogleDrive(options);
  } catch (err: any) {
    if (err?.message === 'NEEDS_REAUTH') {
      return null;
    }
    console.warn('[Google Drive Auto-Upload]', err?.message || err);
    return null;
  }
}

export async function backupDatabaseJsonToDrive(
  jsonString: string,
  rootFolderId?: string,
  customFileName?: string
): Promise<DriveUploadedFile> {
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-')
    .slice(0, 16);
  const fileName = customFileName || `SIPERPUS_SMASA_Backup_${stamp}.json`;
  const blob = new Blob([jsonString], { type: 'application/json; charset=utf-8' });
  return uploadFileToGoogleDrive({
    file: blob,
    fileName,
    mimeType: 'application/json',
    category: 'Backup',
    rootFolderId,
    makePublicReadable: false,
    autoOrganize: true,
  });
}

export function scheduleDriveDatabaseAutoBackup(
  getPayloadJson: () => string,
  options: {
    enabled: boolean;
    rootFolderId?: string;
    onSuccess?: (uploaded: DriveUploadedFile) => void;
  }
): void {
  if (!options.enabled || !getGoogleDriveAccessToken()) {
    return;
  }
  if (autoBackupTimer) {
    clearTimeout(autoBackupTimer);
  }
  autoBackupTimer = setTimeout(async () => {
    autoBackupTimer = null;
    if (isAutoBackupRunning || !getGoogleDriveAccessToken()) return;
    let jsonStr = '';
    try {
      jsonStr = getPayloadJson();
    } catch {
      return;
    }
    if (!jsonStr || jsonStr.length < 10) return;
    const quickHash = `${jsonStr.length}:${jsonStr.slice(0, 120)}:${jsonStr.slice(-120)}`;
    if (quickHash === lastAutoBackupHash) return;

    isAutoBackupRunning = true;
    try {
      const uploaded = await backupDatabaseJsonToDrive(jsonStr, options.rootFolderId);
      lastAutoBackupHash = quickHash;
      options.onSuccess?.(uploaded);
    } catch (err: any) {
      if (err?.message !== 'NEEDS_REAUTH') {
        console.warn('[Google Drive Auto-Backup]', err?.message || err);
      }
    } finally {
      isAutoBackupRunning = false;
    }
  }, 20_000);
}

export async function listDriveRootOverview(
  rootFolderId?: string
): Promise<DriveFolderOverview> {
  const cleanRoot = parseDriveFolderId(rootFolderId);
  if (!getGoogleDriveAccessToken()) {
    return {
      rootFolderId: cleanRoot,
      rootFolderName: '',
      subfolders: [],
      recentFiles: [],
      needsReauth: true,
    };
  }

  try {
    const headers = getSafeAuthHeaders();
    // 1. Fetch root folder metadata
    const rootMetaRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        cleanRoot
      )}?fields=id,name,mimeType&supportsAllDrives=true`,
      { headers }
    );
    handleDriveResponseStatus(rootMetaRes);
    if (!rootMetaRes.ok) {
      return {
        rootFolderId: cleanRoot,
        rootFolderName: '',
        subfolders: [],
        recentFiles: [],
        error:
          rootMetaRes.status === 404
            ? 'Folder utama Google Drive tidak ditemukan atau belum dibagikan ke akun Google ini.'
            : `Gagal mengakses folder Google Drive (status ${rootMetaRes.status}).`,
      };
    }
    const rootMeta = await rootMetaRes.json();

    // 2. List direct subfolders inside root folder
    const subQuery = `'${escapeDriveQueryValue(
      cleanRoot
    )}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const subRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        subQuery
      )}&fields=files(id,name,webViewLink)&pageSize=50&orderBy=name&supportsAllDrives=true&includeItemsFromAllDrives=true`,
      { headers }
    );
    handleDriveResponseStatus(subRes);
    const subJson = subRes.ok ? await subRes.json() : { files: [] };
    const rawSubs: Array<{ id: string; name: string; webViewLink?: string }> = Array.isArray(subJson?.files)
      ? subJson.files
      : [];

    // Update subfolder cache from live Drive data
    const folderIdToName = new Map<string, DriveFolderCategory>();
    for (const sf of rawSubs) {
      if ((ALL_DRIVE_SUBFOLDERS as string[]).includes(sf.name)) {
        subfolderIdCache.set(`${cleanRoot}::${sf.name}`, sf.id);
        folderIdToName.set(sf.id, sf.name as DriveFolderCategory);
      }
    }

    // 3. Fetch recent files across root + subfolders in a single query
    const parentIds = [cleanRoot, ...rawSubs.map((sf) => sf.id)].slice(0, 20);
    const parentsExpr = parentIds.map((pid) => `'${escapeDriveQueryValue(pid)}' in parents`).join(' or ');
    const filesQuery = `(${parentsExpr}) and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
    const filesRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        filesQuery
      )}&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,parents)&pageSize=100&orderBy=modifiedTime%20desc&supportsAllDrives=true&includeItemsFromAllDrives=true`,
      { headers }
    );
    handleDriveResponseStatus(filesRes);
    const filesJson = filesRes.ok ? await filesRes.json() : { files: [] };
    const allFiles: DriveFileSummary[] = (Array.isArray(filesJson?.files) ? filesJson.files : []).map(
      (f: any) => {
        const pId = Array.isArray(f.parents) ? f.parents[0] : '';
        const cat = folderIdToName.get(pId) || classifyDriveCategory(f.name, f.mimeType);
        return {
          id: String(f.id),
          name: String(f.name || 'Tanpa Nama'),
          mimeType: String(f.mimeType || ''),
          size: f.size ? String(f.size) : undefined,
          modifiedTime: f.modifiedTime ? String(f.modifiedTime) : undefined,
          webViewLink: f.webViewLink ? String(f.webViewLink) : `https://drive.google.com/file/d/${f.id}/view`,
          parents: Array.isArray(f.parents) ? f.parents : [],
          category: cat,
        };
      }
    );

    const countByParent = new Map<string, number>();
    for (const f of allFiles) {
      for (const pid of f.parents || []) {
        countByParent.set(pid, (countByParent.get(pid) || 0) + 1);
      }
    }

    return {
      rootFolderId: cleanRoot,
      rootFolderName: String(rootMeta?.name || 'Folder Utama Drive'),
      subfolders: rawSubs.map((sf) => ({
        id: sf.id,
        name: sf.name,
        fileCount: countByParent.get(sf.id) || 0,
        webViewLink: sf.webViewLink || `https://drive.google.com/drive/folders/${sf.id}`,
      })),
      recentFiles: allFiles.slice(0, 25),
    };
  } catch (err: any) {
    if (err?.message === 'NEEDS_REAUTH') {
      return {
        rootFolderId: cleanRoot,
        rootFolderName: '',
        subfolders: [],
        recentFiles: [],
        needsReauth: true,
      };
    }
    return {
      rootFolderId: cleanRoot,
      rootFolderName: '',
      subfolders: [],
      recentFiles: [],
      error: err?.message || 'Gagal memuat isi Google Drive.',
    };
  }
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const cleanId = String(fileId || '').trim();
  if (!/^[a-zA-Z0-9_-]{10,120}$/.test(cleanId)) {
    throw new Error('ID file Google Drive tidak valid.');
  }
  const headers = getSafeAuthHeaders();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cleanId)}?supportsAllDrives=true`,
    {
      method: 'DELETE',
      headers,
    }
  );
  handleDriveResponseStatus(res);
  if (!res.ok && res.status !== 204) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal menghapus file di Google Drive (${res.status}): ${errText.slice(0, 120)}`);
  }
}

export function formatDriveFileSize(bytesInput?: string | number): string {
  const n = Number(bytesInput || 0);
  if (!Number.isFinite(n) || n <= 0) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round((n / 1024) * 10) / 10} KB`;
  return `${Math.round((n / (1024 * 1024)) * 10) / 10} MB`;
}
