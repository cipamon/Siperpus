import React, { useState, useEffect, useMemo } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Check,
  Loader2,
  ShieldCheck,
  Search,
  Download,
  Upload,
  RotateCcw,
  Users,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { KaryaSiswaGuruGallery } from '../components/KaryaSiswaGuruGallery';
import pixarKaryaIcon from '../assets/images/pixar_karya_siswa_guru_1798150862870.jpg';

interface KaryaSiswaGuruAdminViewProps {
  dbState: DatabaseState;
}

export const KaryaSiswaGuruAdminView: React.FC<KaryaSiswaGuruAdminViewProps> = ({ dbState }) => {
  const { settings, currentUser, users = [] } = dbState;
  const isAdmin = currentUser?.role === 'ADMIN';

  const [showSettings, setShowSettings] = useState(false);
  const [karyaAktif, setKaryaAktif] = useState<boolean>(settings?.karyaAktif !== false);
  const [karyaAllowAllSubmit, setKaryaAllowAllSubmit] = useState<boolean>(
    Boolean(settings?.karyaAllowAllSubmit)
  );
  const [karyaAutoPublish, setKaryaAutoPublish] = useState<boolean>(
    Boolean(settings?.karyaAutoPublish)
  );
  const [allowSubmitIds, setAllowSubmitIds] = useState<string[]>(
    Array.isArray(settings?.karyaAllowSubmitUserIds) ? settings.karyaAllowSubmitUserIds : []
  );
  const [allowDownloadIds, setAllowDownloadIds] = useState<string[]>(
    Array.isArray(settings?.karyaAllowDownloadUserIds) ? settings.karyaAllowDownloadUserIds : []
  );
  const [karyaJudul, setKaryaJudul] = useState<string>(settings?.karyaJudul || 'Karya Siswa & Guru');
  const [karyaSubjudul, setKaryaSubjudul] = useState<string>(
    settings?.karyaSubjudul ||
      'Ruang publikasi buku digital, karya tulis, antologi, modul ajar, serta video pembelajaran dan film pendek karya siswa dan guru.'
  );

  // User permission search & filter
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('ALL');

  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setKaryaAktif(settings?.karyaAktif !== false);
    setKaryaAllowAllSubmit(Boolean(settings?.karyaAllowAllSubmit));
    setKaryaAutoPublish(Boolean(settings?.karyaAutoPublish));
    setAllowSubmitIds(
      Array.isArray(settings?.karyaAllowSubmitUserIds) ? settings.karyaAllowSubmitUserIds : []
    );
    setAllowDownloadIds(
      Array.isArray(settings?.karyaAllowDownloadUserIds) ? settings.karyaAllowDownloadUserIds : []
    );
    setKaryaJudul(settings?.karyaJudul || 'Karya Siswa & Guru');
    setKaryaSubjudul(
      settings?.karyaSubjudul ||
        'Ruang publikasi buku digital, karya tulis, antologi, modul ajar, serta video pembelajaran dan film pendek karya siswa dan guru.'
    );
  }, [settings?._settingsUpdatedAt]);

  const manageableUsers = useMemo(() => {
    return (users || [])
      .filter((u) => u && u.role !== 'ADMIN' && u.role !== 'TAMU')
      .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));
  }, [users]);

  const submitSet = useMemo(() => new Set(allowSubmitIds), [allowSubmitIds]);
  const downloadSet = useMemo(() => new Set(allowDownloadIds), [allowDownloadIds]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return manageableUsers.filter((u) => {
      if (userRoleFilter === 'PERMITTED') {
        if (!submitSet.has(u.id) && !downloadSet.has(u.id)) return false;
      } else if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (u.nama || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.kelas || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [manageableUsers, userSearch, userRoleFilter, submitSet, downloadSet]);

  const toggleSubmitUser = (userId: string) => {
    setAllowSubmitIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const toggleDownloadUser = (userId: string) => {
    setAllowDownloadIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleAllowAllGuruSubmit = () => {
    const guruIds = manageableUsers.filter((u) => u.role === 'GURU').map((u) => u.id);
    setAllowSubmitIds((prev) => Array.from(new Set([...prev, ...guruIds])));
  };

  const handleResetPermissions = () => {
    setKaryaAllowAllSubmit(false);
    setAllowSubmitIds([]);
    setAllowDownloadIds([]);
  };

  const importFileRef = React.useRef<HTMLInputElement | null>(null);

  const handleExportKaryaJson = () => {
    const items = Array.isArray(settings?.karyaSiswaGuru) ? settings.karyaSiswaGuru : [];
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      karyaSiswaGuru: items,
      karyaAllowSubmitUserIds: Array.isArray(settings?.karyaAllowSubmitUserIds)
        ? settings.karyaAllowSubmitUserIds
        : [],
      karyaAllowDownloadUserIds: Array.isArray(settings?.karyaAllowDownloadUserIds)
        ? settings.karyaAllowDownloadUserIds
        : [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadangan-karya-siswa-guru-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSavedNotice(`Cadangan JSON berhasil diunduh (${items.length} karya).`);
    setTimeout(() => setSavedNotice(''), 4000);
  };

  const handleImportKaryaJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const importedItems = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.karyaSiswaGuru)
        ? parsed.karyaSiswaGuru
        : null;
      if (!importedItems) {
        setSavedNotice('Format file JSON tidak sesuai.');
        setTimeout(() => setSavedNotice(''), 4000);
        return;
      }
      const existingItems = Array.isArray(settings?.karyaSiswaGuru) ? settings.karyaSiswaGuru : [];
      const byId = new Map<string, any>();
      for (const it of existingItems) if (it?.id) byId.set(it.id, it);
      for (const it of importedItems) if (it?.id) byId.set(it.id, it);
      const merged = Array.from(byId.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      await db.updateSettings(
        {
          karyaSiswaGuru: merged,
          ...(Array.isArray(parsed?.karyaAllowSubmitUserIds)
            ? { karyaAllowSubmitUserIds: parsed.karyaAllowSubmitUserIds }
            : {}),
          ...(Array.isArray(parsed?.karyaAllowDownloadUserIds)
            ? { karyaAllowDownloadUserIds: parsed.karyaAllowDownloadUserIds }
            : {}),
          _settingsUpdatedAt: Date.now(),
        },
        { explicitKaryaUpdate: true }
      );
      await db.pushToServer(true).catch(() => {});
      setSavedNotice(`Berhasil memulihkan ${importedItems.length} karya (total sekarang: ${merged.length}).`);
      setTimeout(() => setSavedNotice(''), 5000);
    } catch {
      setSavedNotice('Gagal membaca file cadangan JSON.');
      setTimeout(() => setSavedNotice(''), 4000);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setIsSaving(true);
    try {
      await db.updateSettings({
        karyaAktif,
        karyaAllowAllSubmit,
        karyaAutoPublish,
        karyaAllowSubmitUserIds: allowSubmitIds,
        karyaAllowDownloadUserIds: allowDownloadIds,
        karyaJudul: karyaJudul.trim() || 'Karya Siswa & Guru',
        karyaSubjudul: karyaSubjudul.trim(),
        _settingsUpdatedAt: Date.now(),
      });
      await db.pushToServer(true).catch(() => {});
      setSavedNotice('Pengaturan & izin akses Karya Siswa & Guru berhasil disimpan.');
      setTimeout(() => setSavedNotice(''), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const getRoleBadgeClass = (role: string) => {
    if (role === 'GURU') return 'bg-indigo-100 text-indigo-800';
    if (role === 'SISWA') return 'bg-emerald-100 text-emerald-800';
    if (role === 'PETUGAS') return 'bg-blue-100 text-blue-800';
    if (role === 'PIMPINAN') return 'bg-amber-100 text-amber-800';
    return 'bg-slate-200 text-slate-700';
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#DFF2FE] border border-sky-200/80 flex items-center justify-center shrink-0 shadow-sm">
            <img
              src={pixarKaryaIcon}
              alt="Karya Siswa & Guru"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              {isAdmin ? 'Kelola Karya Siswa & Guru' : 'Galeri Karya Siswa & Guru'}
            </h2>
            <p className="text-[11px] text-slate-500">
              Link sumber asli &amp; unduhan disembunyikan kecuali untuk Admin dan user yang diizinkan. Admin juga mengatur izin input karya per user.
            </p>
          </div>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportKaryaJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleExportKaryaJson}
              className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 flex items-center gap-1.5 cursor-pointer"
              title="Unduh file cadangan Karya Siswa & Guru (.json)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Cadangkan JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-800 flex items-center gap-1.5 cursor-pointer"
              title="Pulihkan karya dari file cadangan (.json)"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Impor JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              <span>{showSettings ? 'Tutup Pengaturan' : 'Pengaturan & Izin User'}</span>
            </button>
          </div>
        )}
      </div>

      {savedNotice && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      {isAdmin && showSettings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5 text-xs"
        >
          {/* Section 1: Basic Display Settings */}
          <div className="space-y-3">
            <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
              <SettingsIcon className="w-4 h-4 text-blue-700" />
              <span>Pengaturan Tampilan &amp; Alur Publikasi</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={karyaAktif}
                  onChange={(e) => setKaryaAktif(e.target.checked)}
                  className="mt-0.5 rounded text-blue-700"
                />
                <div>
                  <div className="font-bold text-slate-900">Tampilkan Menu Galeri</div>
                  <p className="text-[11px] text-slate-500">
                    Menayangkan menu di Portal &amp; Layanan Mandiri (isi tetap khusus anggota terdaftar).
                  </p>
                </div>
              </label>

              <label className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={karyaAllowAllSubmit}
                  onChange={(e) => setKaryaAllowAllSubmit(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600"
                />
                <div>
                  <div className="font-bold text-slate-900">Izinkan Semua Anggota Input</div>
                  <p className="text-[11px] text-slate-500">
                    Jika nonaktif, hanya Admin dan user yang Anda centang di bawah yang bisa input karya.
                  </p>
                </div>
              </label>

              <label className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={karyaAutoPublish}
                  onChange={(e) => setKaryaAutoPublish(e.target.checked)}
                  className="mt-0.5 rounded text-blue-600"
                />
                <div>
                  <div className="font-bold text-slate-900">Langsung Tayang Tanpa Tinjauan</div>
                  <p className="text-[11px] text-slate-500">
                    Jika nonaktif (disarankan), karya dari user masuk status <strong>Menunggu</strong> persetujuan Admin.
                  </p>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Judul Banner Galeri</label>
                <input
                  type="text"
                  value={karyaJudul}
                  onChange={(e) => setKaryaJudul(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Subjudul / Deskripsi Singkat</label>
                <input
                  type="text"
                  value={karyaSubjudul}
                  onChange={(e) => setKaryaSubjudul(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Per-User Access Control Allowlist */}
          <div className="space-y-3 pt-4 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Izin Akses per User (Input Karya &amp; Download / Link Sumber Asli)</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Admin selalu memiliki semua izin. Secara bawaan, user lain <strong>tidak bisa melihat link sumber asli</strong> maupun <strong>mengunduh</strong> file karya.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" />
                  {karyaAllowAllSubmit ? 'Semua Anggota' : `${allowSubmitIds.length} User`} Input
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 inline-flex items-center gap-1">
                  <Download className="w-3 h-3" />
                  {allowDownloadIds.length} User Unduh/Link
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Cari nama, username, kelas..."
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                >
                  <option value="ALL">Semua Peran ({manageableUsers.length})</option>
                  <option value="PERMITTED">Sudah Diizinkan</option>
                  <option value="GURU">Guru</option>
                  <option value="SISWA">Siswa</option>
                  <option value="TENDIK">Tendik</option>
                  <option value="PETUGAS">Petugas</option>
                  <option value="PIMPINAN">Pimpinan</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAllowAllGuruSubmit}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Users className="w-3 h-3" />
                  <span>Izinkan Semua Guru Input</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetPermissions}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Izin</span>
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 text-xs">
                    Tidak ada user terdaftar yang cocok dengan pencarian Anda.
                  </div>
                ) : (
                  filteredUsers.slice(0, 120).map((u) => {
                    const canSub = submitSet.has(u.id);
                    const canDl = downloadSet.has(u.id);
                    return (
                      <div
                        key={u.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900 truncate">{u.nama}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${getRoleBadgeClass(
                                u.role
                              )}`}
                            >
                              {u.role}
                            </span>
                            {u.kelas && (
                              <span className="text-[10px] text-slate-500 font-semibold">
                                ({u.kelas})
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            @{u.username}
                            {u.email ? ` • ${u.email}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleSubmitUser(u.id)}
                            disabled={karyaAllowAllSubmit}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60 ${
                              canSub || karyaAllowAllSubmit
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            <Upload className="w-3 h-3" />
                            <span>
                              {karyaAllowAllSubmit ? 'Input (Semua)' : canSub ? 'Boleh Input' : 'Input'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleDownloadUser(u.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              canDl
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            <Download className="w-3 h-3" />
                            <span>{canDl ? 'Boleh Unduh & Link' : 'Unduh & Link'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {filteredUsers.length > 120 && (
                <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500 text-center">
                  Menampilkan 120 dari {filteredUsers.length} user. Gunakan kotak pencarian untuk menemukan user spesifik.
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Simpan Pengaturan &amp; Izin</span>
            </button>
          </div>
        </form>
      )}

      <KaryaSiswaGuruGallery
        settings={settings}
        mode={isAdmin ? 'admin' : 'member'}
        currentUser={currentUser || undefined}
        memberDefaultRole="GURU"
      />
    </div>
  );
};
