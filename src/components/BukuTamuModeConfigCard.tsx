import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Check,
  Code2,
  Copy,
  Database,
  Eye,
  EyeOff,
  Globe,
  Layers,
  Loader2,
  Monitor,
  RefreshCw,
  Save,
  Trophy,
} from 'lucide-react';
import { Settings } from '../types';
import { DEFAULT_BUKU_TAMU_GAS_URL, db } from '../services/db';
import {
  clampEmbedHeight,
  extractAndValidateEmbedUrl,
  validateExternalDataFeedUrl,
} from '../utils/embedUrlHelper';
import { BukuTamuEmbedPanel } from './BukuTamuEmbedPanel';

type BukuTamuMode = 'bawaan' | 'embed' | 'keduanya';

const GAS_BUKU_TAMU_TEMPLATE = `function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('KUNJUNGAN') || ss.getSheets()[0];
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, kunjungan: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[String(headers[j]).trim()] = values[i][j];
    }
    rows.push(obj);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true, kunjungan: rows }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('KUNJUNGAN') || ss.getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['id', 'tanggal', 'waktuMasuk', 'nomorAnggota', 'nama', 'jenisKelamin', 'kelas', 'jenisPengunjung', 'keperluan', 'asalInstansi', 'noHp']);
  }
  var payload = JSON.parse(e.postData.contents || '{}');
  var list = Array.isArray(payload.visits) ? payload.visits : (payload.nama ? [payload] : []);
  var existingIds = {};
  var data = sheet.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    if (data[r][0]) existingIds[String(data[r][0])] = true;
  }
  var added = 0;
  for (var i = 0; i < list.length; i++) {
    var v = list[i];
    if (!v || !v.nama) continue;
    var id = String(v.id || v.nomorKunjungan || ('KJ-' + Date.now() + '-' + i));
    if (existingIds[id]) continue;
    sheet.appendRow([
      id,
      v.tanggal || '',
      v.waktuMasuk || v.jam || '',
      v.nomorAnggota || v.nisNip || '',
      v.nama || '',
      v.jenisKelamin || '',
      v.kelas || '-',
      v.jenisPengunjung || 'Siswa',
      v.keperluan || 'Membaca Buku / Referensi',
      v.asalInstansi || 'SMA Negeri 1 Kudus',
      v.noHp || ''
    ]);
    existingIds[id] = true;
    added++;
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true, added: added }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

interface BukuTamuModeConfigCardProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  /** Optional direct save handler (used when rendered standalone in KunjunganView) */
  onSaveDirect?: () => Promise<void> | void;
  isSaving?: boolean;
  saveMessage?: string;
}

const MODE_OPTIONS: Array<{
  id: BukuTamuMode;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'bawaan',
    title: 'Buku Tamu Bawaan Web',
    subtitle: 'Menampilkan Kiosk presensi mandiri, scan kartu/QR & rombel SIPERPUS.',
    icon: Monitor,
  },
  {
    id: 'embed',
    title: 'Sematkan dari Luar (Embed)',
    subtitle: 'Menampilkan formulir / halaman buku tamu eksternal (Google Forms, Inlislite, SLiMS, dll.).',
    icon: Globe,
  },
  {
    id: 'keduanya',
    title: 'Keduanya (Pilihan Tab)',
    subtitle: 'Pemustaka di halaman publik dapat memilih tab Bawaan Web atau Sematan Eksternal.',
    icon: Layers,
  },
];

export const BukuTamuModeConfigCard: React.FC<BukuTamuModeConfigCardProps> = ({
  settings,
  onChange,
  onSaveDirect,
  isSaving = false,
  saveMessage = '',
}) => {
  const [showPreview, setShowPreview] = useState(false);
  const [isTestingFeed, setIsTestingFeed] = useState(false);
  const [feedTestResult, setFeedTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Two-way Buku Tamu Apps Script Sync UI state
  const [gasSyncBusy, setGasSyncBusy] = useState<'pull' | 'push' | 'sync' | null>(null);
  const [gasSyncResult, setGasSyncResult] = useState<{
    ok: boolean;
    needsPublicAccess?: boolean;
    message: string;
  } | null>(null);
  const [showGasTemplate, setShowGasTemplate] = useState(false);
  const [copiedGasTemplate, setCopiedGasTemplate] = useState(false);

  const mode: BukuTamuMode = settings.bukuTamuMode || 'bawaan';
  const embedUrl = settings.bukuTamuEmbedUrl || '';
  const embedDataUrl = settings.bukuTamuEmbedDataUrl || '';
  const embedTitle = settings.bukuTamuEmbedJudul ?? 'Buku Tamu Digital Perpustakaan';
  const embedDesc =
    settings.bukuTamuEmbedDeskripsi ??
    'Silakan isi formulir buku tamu perpustakaan di bawah ini untuk mencatat kehadiran Anda.';
  const embedHeight = clampEmbedHeight(settings.bukuTamuEmbedTinggi);
  const gasSyncUrl =
    typeof settings.bukuTamuGasUrl === 'string'
      ? settings.bukuTamuGasUrl
      : DEFAULT_BUKU_TAMU_GAS_URL;
  const gasAutoSync = settings.bukuTamuGasAutoSync !== false;

  const parsedUrl = useMemo(() => extractAndValidateEmbedUrl(embedUrl), [embedUrl]);
  const parsedDataUrl = useMemo(() => validateExternalDataFeedUrl(embedDataUrl), [embedDataUrl]);
  const parsedGasUrl = useMemo(() => {
    const trimmed = gasSyncUrl.trim();
    if (!trimmed) return { valid: false, error: '', hostname: '' };
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:') {
        return { valid: false, error: 'Tautan Apps Script harus menggunakan https://', hostname: '' };
      }
      const host = u.hostname.toLowerCase();
      if (host !== 'script.google.com' && host !== 'script.googleusercontent.com' && host !== 'docs.google.com') {
        return {
          valid: false,
          error: 'Gunakan tautan resmi Google Apps Script (script.google.com) atau Google Sheets.',
          hostname: host,
        };
      }
      return { valid: true, error: '', hostname: host };
    } catch {
      return { valid: false, error: 'Format tautan Google Apps Script tidak valid.', hostname: '' };
    }
  }, [gasSyncUrl]);
  const needsEmbedFields = mode === 'embed' || mode === 'keduanya';

  const handleRunBukuTamuGasAction = async (action: 'pull' | 'push' | 'sync') => {
    if (!parsedGasUrl.valid) return;
    setGasSyncBusy(action);
    setGasSyncResult(null);
    try {
      if (action === 'pull') {
        const res = await db.pullVisitsFromBukuTamuGas({ customUrl: gasSyncUrl.trim(), force: true });
        setGasSyncResult({
          ok: res.ok,
          needsPublicAccess: res.needsPublicAccess,
          message: res.message,
        });
      } else if (action === 'push') {
        const res = await db.pushVisitsToBukuTamuGas(undefined, gasSyncUrl.trim());
        setGasSyncResult({
          ok: res.ok,
          needsPublicAccess: res.needsPublicAccess,
          message: res.message,
        });
      } else {
        const res = await db.syncBukuTamuGasBidirectional(gasSyncUrl.trim());
        setGasSyncResult({
          ok: res.ok,
          needsPublicAccess: res.needsPublicAccess,
          message: res.message,
        });
      }
    } finally {
      setGasSyncBusy(null);
    }
  };

  const handleCopyGasTemplate = async () => {
    try {
      await navigator.clipboard.writeText(GAS_BUKU_TAMU_TEMPLATE);
      setCopiedGasTemplate(true);
      setTimeout(() => setCopiedGasTemplate(false), 2500);
    } catch {
      // ignore clipboard error
    }
  };

  const handleTestExternalDataFeed = async () => {
    if (!parsedDataUrl.valid) return;
    setIsTestingFeed(true);
    setFeedTestResult(null);
    try {
      const resp = await fetch(
        `/api/buku-tamu-embed-visits?url=${encodeURIComponent(parsedDataUrl.url)}&refresh=1`
      );
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setFeedTestResult({
          ok: false,
          message: data?.error || 'Gagal membaca data buku tamu eksternal.',
        });
      } else {
        const count = Number(data.count || 0);
        setFeedTestResult({
          ok: true,
          message:
            count > 0
              ? `Terhubung ke ${data.sourceHost}: ${count.toLocaleString('id-ID')} catatan kunjungan siap digabungkan ke Pemustaka Teraktif.`
              : `Terhubung ke ${data.sourceHost}, namun belum ada baris nama pengunjung yang terbaca. Pastikan ada kolom berjudul "Nama".`,
        });
      }
    } catch {
      setFeedTestResult({
        ok: false,
        message: 'Koneksi ke server sinkronisasi gagal. Periksa tautan lalu coba lagi.',
      });
    } finally {
      setIsTestingFeed(false);
    }
  };

  const hasValidationError =
    (Boolean(gasSyncUrl.trim()) && !parsedGasUrl.valid) ||
    (needsEmbedFields &&
      ((Boolean(embedUrl.trim()) && !parsedUrl.valid) ||
        (Boolean(embedDataUrl.trim()) && !parsedDataUrl.valid)));

  return (
    <div className="p-5 bg-blue-50/55 border border-blue-200/90 rounded-2xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-blue-200/70">
        <div>
          <span className="px-2 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-black uppercase">
            Menu Buku Tamu Publik
          </span>
          <h4 className="font-extrabold text-sm sm:text-base text-slate-900 mt-1">
            Pengaturan Tampilan Buku Tamu (Bawaan Web / Sematkan dari Luar)
          </h4>
          <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
            Pilih apakah halaman <strong>Buku Tamu</strong> di portal publik menampilkan Kiosk bawaan SIPERPUS, menyematkan formulir eksternal (Google Forms, Microsoft Forms, SLiMS, Inlislite, dll.), atau menyediakan keduanya.
          </p>
        </div>

        {onSaveDirect && (
          <button
            type="button"
            disabled={isSaving || hasValidationError}
            onClick={onSaveDirect}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        )}
      </div>

      {saveMessage && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* 3 Mode Options */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ bukuTamuMode: opt.id })}
              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                active
                  ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-sm'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-blue-300'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-white/20 text-white' : 'bg-blue-50 text-[#2563EB]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold leading-snug">{opt.title}</div>
                <p
                  className={`text-[11px] mt-1 leading-relaxed ${
                    active ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {opt.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Two-Way Sync for Built-in Web Guestbook (Tarik & Kirim Google Apps Script) */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200/90 space-y-3.5 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
              <ArrowLeftRight className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span>Sinkronisasi 2 Arah Buku Tamu Bawaan Web (Tarik &amp; Kirim Apps Script)</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Hubungkan Buku Tamu bawaan web ke tautan Google Apps Script agar data kunjungan yang tampil di web dan spreadsheet tujuan selalu sama (otomatis menarik isi dan mengirim setiap presensi baru).
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={gasAutoSync}
              onChange={(e) => onChange({ bukuTamuGasAutoSync: e.target.checked })}
              className="w-3.5 h-3.5 rounded accent-[#2563EB]"
            />
            <span className="text-[11px] font-bold text-slate-700">Sinkron Otomatis</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="block font-bold text-slate-800">
            URL Google Apps Script Buku Tamu (Tarik &amp; Kirim Data)
          </label>
          <div className="flex flex-col lg:flex-row gap-2">
            <div className="relative flex-1">
              <Database className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={gasSyncUrl}
                onChange={(e) => {
                  onChange({ bukuTamuGasUrl: e.target.value });
                  setGasSyncResult(null);
                }}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={gasSyncBusy !== null || !parsedGasUrl.valid}
                onClick={() => handleRunBukuTamuGasAction('pull')}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-45 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                title="Tarik data kunjungan dari Apps Script ke Buku Tamu web"
              >
                {gasSyncBusy === 'pull' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowDownToLine className="w-3.5 h-3.5 text-[#2563EB]" />
                )}
                <span>Tarik Isi</span>
              </button>

              <button
                type="button"
                disabled={gasSyncBusy !== null || !parsedGasUrl.valid}
                onClick={() => handleRunBukuTamuGasAction('push')}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-45 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                title="Kirim data kunjungan dari Buku Tamu web ke Apps Script"
              >
                {gasSyncBusy === 'push' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowUpFromLine className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>Kirim Data</span>
              </button>

              <button
                type="button"
                disabled={gasSyncBusy !== null || !parsedGasUrl.valid}
                onClick={() => handleRunBukuTamuGasAction('sync')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-bold transition-colors cursor-pointer"
                title="Tarik data dari Apps Script sekaligus kirim data web agar kedua sisi identik"
              >
                {gasSyncBusy === 'sync' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Samakan 2 Arah</span>
              </button>
            </div>
          </div>

          {gasSyncUrl.trim() && !parsedGasUrl.valid && (
            <div className="flex items-center gap-1.5 text-[11px] text-rose-600 font-semibold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{parsedGasUrl.error}</span>
            </div>
          )}
        </div>

        {gasSyncResult && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-[11px] font-semibold flex items-start gap-2 ${
              gasSyncResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : gasSyncResult.needsPublicAccess
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {gasSyncResult.ok ? (
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  gasSyncResult.needsPublicAccess ? 'text-amber-600' : 'text-rose-600'
                }`}
              />
            )}
            <div className="space-y-1 leading-relaxed">
              <div>{gasSyncResult.message}</div>
              {gasSyncResult.needsPublicAccess && (
                <div className="text-[11px] font-normal text-amber-900">
                  Setelah pengaturan akses Apps Script diubah ke <strong>Siapa saja (Anyone)</strong>, klik tombol <strong>Samakan 2 Arah</strong> di atas dan data akan otomatis menyatu.
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowGasTemplate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>
              {showGasTemplate
                ? 'Sembunyikan Contoh Script doGet & doPost'
                : 'Lihat Contoh Script Apps Script (doGet & doPost) jika perlu'}
            </span>
          </button>
          <span className="text-[11px] text-slate-500">
            Mendukung format JSON array, objek, maupun CSV
          </span>
        </div>

        {showGasTemplate && (
          <div className="p-3 bg-slate-900 text-slate-100 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-blue-300">
                Kode Google Apps Script (doGet untuk Tarik Isi + doPost untuk Kirim Data)
              </span>
              <button
                type="button"
                onClick={handleCopyGasTemplate}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer"
              >
                {copiedGasTemplate ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Salin Kode</span>
                  </>
                )}
              </button>
            </div>
            <pre className="text-[10px] leading-relaxed overflow-x-auto max-h-56 font-mono text-slate-200 whitespace-pre">
              {GAS_BUKU_TAMU_TEMPLATE}
            </pre>
          </div>
        )}
      </div>

      {/* External Embed Fields */}
      {needsEmbedFields && (
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-800">
              URL Formulir / Halaman Buku Tamu Eksternal (atau tempel kode &lt;iframe&gt;)
            </label>
            <input
              type="text"
              value={embedUrl}
              onChange={(e) => onChange({ bukuTamuEmbedUrl: e.target.value })}
              placeholder="Contoh: https://docs.google.com/forms/d/e/.../viewform atau tempel <iframe src=...>"
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            {embedUrl.trim() ? (
              parsedUrl.valid ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-700 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>Tautan valid ({parsedUrl.hostname}) — otomatis dimuat lebih awal agar cepat dibuka.</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPreview((p) => !p)}
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-bold cursor-pointer"
                  >
                    {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPreview ? 'Tutup Pratinjau' : 'Pratinjau Sematan'}</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-[11px] text-rose-600 font-semibold">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{parsedUrl.error}</span>
                </div>
              )
            ) : (
              <p className="text-[11px] text-slate-500">
                Mendukung Google Forms (otomatis diubah ke mode embed), Microsoft Forms, Tally, Jotform, SLiMS, Inlislite, atau web buku tamu sekolah lainnya.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 space-y-1">
              <label className="block font-semibold text-slate-700">
                Judul Header Sematan
              </label>
              <input
                type="text"
                value={embedTitle}
                onChange={(e) => onChange({ bukuTamuEmbedJudul: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-slate-700">
                Tinggi Bingkai (px)
              </label>
              <select
                value={embedHeight}
                onChange={(e) =>
                  onChange({ bukuTamuEmbedTinggi: clampEmbedHeight(Number(e.target.value)) })
                }
                className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
              >
                <option value={560}>Ringkas (560 px)</option>
                <option value={780}>Standar (780 px)</option>
                <option value={980}>Tinggi (980 px)</option>
                <option value={1250}>Ekstra Tinggi (1250 px)</option>
              </select>
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="block font-semibold text-slate-700">
                Keterangan Singkat di Atas Formulir
              </label>
              <input
                type="text"
                value={embedDesc}
                onChange={(e) => onChange({ bukuTamuEmbedDeskripsi: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-xs text-slate-800"
              />
            </div>
          </div>

          {/* Sinkronisasi Data Sematan ke Papan Pemustaka Teraktif */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 font-bold text-slate-800">
                <Trophy className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span>Sinkronisasi ke Pemustaka Teraktif (Link Google Sheets / CSV / JSON)</span>
              </label>
              <span className="text-[11px] font-semibold text-slate-500">Opsional · Rekap Otomatis</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Database className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={embedDataUrl}
                  onChange={(e) => {
                    onChange({ bukuTamuEmbedDataUrl: e.target.value });
                    setFeedTestResult(null);
                  }}
                  placeholder="Contoh: https://docs.google.com/spreadsheets/d/.../edit atau URL CSV / JSON"
                  className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="button"
                disabled={isTestingFeed || !parsedDataUrl.valid}
                onClick={handleTestExternalDataFeed}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isTestingFeed ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{isTestingFeed ? 'Memeriksa...' : 'Uji & Hitung Data'}</span>
              </button>
            </div>

            {embedDataUrl.trim() && !parsedDataUrl.valid ? (
              <div className="flex items-center gap-1.5 text-[11px] text-rose-600 font-semibold">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{parsedDataUrl.error}</span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Tempel tautan <strong>Google Sheets hasil tanggapan Google Forms</strong> (pastikan akses berbagi: <em>Siapa saja yang memiliki link dapat melihat</em>) atau tautan CSV/JSON buku tamu eksternal agar kunjungan dari formulir sematan ikut terhitung otomatis pada papan <strong>Pemustaka Teraktif (Duta Literasi)</strong> di Beranda.
              </p>
            )}

            {feedTestResult && (
              <div
                className={`px-3 py-2 rounded-xl border text-[11px] font-semibold flex items-start gap-2 ${
                  feedTestResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {feedTestResult.ok ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>{feedTestResult.message}</span>
              </div>
            )}
          </div>

          {showPreview && parsedUrl.valid && (
            <div className="pt-2 border-t border-slate-100">
              <BukuTamuEmbedPanel
                embedUrl={embedUrl}
                title={embedTitle}
                description={embedDesc}
                heightPx={Math.min(embedHeight, 560)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
