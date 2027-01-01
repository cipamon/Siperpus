import React, { useMemo, useState } from 'react';
import {
  Star,
  Send,
  CheckCircle2,
  AlertCircle,
  MessageSquareHeart,
  ThumbsUp,
  Lightbulb,
  AlertTriangle,
  ShieldCheck,
  Clock,
  UserCheck,
  Lock,
} from 'lucide-react';
import {
  Anggota,
  FeedbackLayanan,
  JenisAnggota,
  JenisFeedbackLayanan,
  StatusFeedbackLayanan,
  User,
} from '../types';
import { db } from '../services/db';
import { voiceNotifier } from '../utils/voiceNotifier';
import { resolveLoggedInIdentity } from '../utils/loggedInIdentity';

interface RatingKritikSaranSectionProps {
  feedbackList: FeedbackLayanan[];
  currentUser: User | null;
  anggotaList?: Anggota[];
  namaPerpustakaan?: string;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang',
  3: 'Cukup Baik',
  4: 'Memuaskan',
  5: 'Sangat Memuaskan',
};

const ASPEK_OPTIONS = [
  'Pelayanan Petugas',
  'Koleksi Buku & E-Book',
  'Ruang Baca & Kenyamanan',
  'Fasilitas Digital & Portal',
  'Kecepatan Sirkulasi',
  'Kebersihan & Tata Ruang',
  'Pelayanan Umum',
];

const JENIS_OPTIONS: {
  value: JenisFeedbackLayanan;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}[] = [
  {
    value: 'RATING',
    label: 'Rating Layanan',
    desc: 'Nilai pengalaman Anda',
    icon: Star,
    activeClass: 'bg-amber-50 border-amber-400 text-amber-800 ring-2 ring-amber-200',
  },
  {
    value: 'APRESIASI',
    label: 'Apresiasi',
    desc: 'Pujian & hal baik',
    icon: ThumbsUp,
    activeClass: 'bg-emerald-50 border-emerald-400 text-emerald-800 ring-2 ring-emerald-200',
  },
  {
    value: 'SARAN',
    label: 'Saran',
    desc: 'Ide perbaikan layanan',
    icon: Lightbulb,
    activeClass: 'bg-blue-50 border-blue-400 text-blue-800 ring-2 ring-blue-200',
  },
  {
    value: 'KRITIK',
    label: 'Kritik',
    desc: 'Keluhan / kendala layanan',
    icon: AlertTriangle,
    activeClass: 'bg-rose-50 border-rose-400 text-rose-800 ring-2 ring-rose-200',
  },
];

function getJenisBadge(jenis: JenisFeedbackLayanan): { label: string; cls: string } {
  switch (jenis) {
    case 'KRITIK':
      return { label: 'Kritik', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'SARAN':
      return { label: 'Saran', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'APRESIASI':
      return { label: 'Apresiasi', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    default:
      return { label: 'Rating', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
}

function getStatusBadge(status: StatusFeedbackLayanan): { label: string; cls: string } {
  switch (status) {
    case 'SELESAI':
      return { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'DITINDAKLANJUTI':
      return { label: 'Ditindaklanjuti', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    default:
      return { label: 'Baru', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
}

function inferKategoriFromUser(user: User | null): JenisAnggota {
  if (!user) return 'Siswa';
  if (user.role === 'GURU') return 'Guru';
  if (user.role === 'TENDIK' || user.role === 'ADMIN' || user.role === 'PETUGAS') {
    return 'Tenaga Kependidikan';
  }
  if (user.role === 'TAMU') return 'Umum';
  return 'Siswa';
}

export const RatingKritikSaranSection: React.FC<RatingKritikSaranSectionProps> = ({
  feedbackList,
  currentUser,
  anggotaList = [],
  namaPerpustakaan = 'Perpustakaan SMA Negeri 1 Kudus',
}) => {
  const lockedIdentity = useMemo(
    () => resolveLoggedInIdentity(currentUser, anggotaList),
    [currentUser, anggotaList]
  );
  const isIdentityLocked = Boolean(lockedIdentity);

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [jenis, setJenis] = useState<JenisFeedbackLayanan>('RATING');
  const [aspek, setAspek] = useState<string>('Pelayanan Petugas');
  const [anonim, setAnonim] = useState<boolean>(false);
  const [nama, setNama] = useState<string>(lockedIdentity?.nama || currentUser?.nama || '');
  const [kategoriPemustaka, setKategoriPemustaka] = useState<JenisAnggota>(
    lockedIdentity?.jenisAnggota || inferKategoriFromUser(currentUser)
  );
  const [kelasUnit, setKelasUnit] = useState<string>(
    lockedIdentity?.kelasUnit ||
      (currentUser?.role === 'GURU'
        ? 'Guru'
        : currentUser?.role === 'TENDIK'
        ? 'Staff'
        : '')
  );
  const [pesan, setPesan] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successItem, setSuccessItem] = useState<FeedbackLayanan | null>(null);
  const [filterJenis, setFilterJenis] = useState<'ALL' | JenisFeedbackLayanan>('ALL');

  React.useEffect(() => {
    if (!lockedIdentity) return;
    setNama(lockedIdentity.nama);
    setKategoriPemustaka(lockedIdentity.jenisAnggota);
    setKelasUnit(lockedIdentity.kelasUnit === '-' ? '' : lockedIdentity.kelasUnit);
  }, [lockedIdentity]);

  const stats = useMemo(() => {
    const total = feedbackList.length;
    const sum = feedbackList.reduce((acc, item) => acc + (Number(item.rating) || 0), 0);
    const avg = total > 0 ? sum / total : 0;
    const satisfied = feedbackList.filter((item) => (Number(item.rating) || 0) >= 4).length;
    const satisfactionPct = total > 0 ? Math.round((satisfied / total) * 100) : 0;
    const kritikCount = feedbackList.filter((item) => item.jenis === 'KRITIK').length;
    const saranCount = feedbackList.filter((item) => item.jenis === 'SARAN').length;
    const distribution = [5, 4, 3, 2, 1].map((star) => {
      const count = feedbackList.filter((item) => Math.round(Number(item.rating)) === star).length;
      return {
        star,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });
    return { total, avg, satisfactionPct, kritikCount, saranCount, distribution };
  }, [feedbackList]);

  const recentFiltered = useMemo(() => {
    const sorted = [...feedbackList].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    if (filterJenis === 'ALL') return sorted.slice(0, 20);
    return sorted.filter((item) => item.jenis === filterJenis).slice(0, 20);
  }, [feedbackList, filterJenis]);

  const activeStarDisplay = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessItem(null);

    const effectiveRealNama = lockedIdentity?.nama || nama.trim();
    const effectiveKategori = lockedIdentity?.jenisAnggota || kategoriPemustaka;
    const effectiveRealKelas =
      lockedIdentity?.kelasUnit && lockedIdentity.kelasUnit !== '-'
        ? lockedIdentity.kelasUnit
        : kelasUnit.trim() ||
          (effectiveKategori === 'Guru'
            ? 'Guru'
            : effectiveKategori === 'Tenaga Kependidikan'
            ? 'Staff'
            : '-');

    if (!anonim && !effectiveRealNama) {
      setErrorMsg('Nama pengirim wajib diisi, atau centang "Kirim sebagai Anonim".');
      return;
    }
    if ((jenis === 'KRITIK' || jenis === 'SARAN') && pesan.trim().length < 3) {
      setErrorMsg('Mohon tuliskan isi kritik atau saran Anda (minimal 3 karakter).');
      return;
    }

    const payload = {
      nama: anonim ? 'Anonim' : effectiveRealNama,
      anonim,
      namaAsli: effectiveRealNama || undefined,
      kelasUnitAsli: effectiveRealKelas !== '-' ? effectiveRealKelas : undefined,
      userIdAsli: lockedIdentity?.userId || currentUser?.id || undefined,
      kategoriPemustaka: effectiveKategori,
      kelasUnit: anonim ? '-' : effectiveRealKelas,
      anggotaId: lockedIdentity?.anggotaId || currentUser?.anggotaId || undefined,
      rating,
      aspek,
      jenis,
      pesan: pesan.trim(),
    };

    setSubmitting(true);
    try {
      let created: FeedbackLayanan | null = null;
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json.feedback) {
          created = json.feedback as FeedbackLayanan;
          db.applyFeedbackLayananFromServer(created);
        }
      } else {
        const errJson = await res.json().catch(() => null);
        if (errJson?.error && res.status >= 400 && res.status < 500) {
          throw new Error(errJson.error);
        }
      }

      if (!created) {
        created = db.createFeedbackLayanan(payload);
      }

      setSuccessItem(created);
      setPesan('');
      setRating(5);
      setJenis('RATING');
      voiceNotifier.notify({
        type: 'success',
        title: 'Terima Kasih atas Masukan Anda!',
        message: `Penilaian ${created.rating} bintang (${created.nomorFeedback}) berhasil dikirim.`,
        voiceText: 'Terima kasih atas rating, kritik, dan saran Anda untuk kemajuan perpustakaan SMA Negeri 1 Kudus.',
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengirim masukan. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B3B84] via-[#1D4ED8] to-[#0284C7] p-6 sm:p-8 text-white shadow-xl shadow-blue-900/15">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 w-56 h-56 rounded-full bg-cyan-300/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200">
              <MessageSquareHeart className="w-4 h-4" />
              <span>Indeks Kepuasan Pemustaka</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Rating Pelayanan, Kritik &amp; Saran
            </h2>
            <p className="text-sm text-blue-100 leading-relaxed">
              Bantu {namaPerpustakaan} terus berkembang. Berikan penilaian bintang serta sampaikan apresiasi, kritik membangun, atau saran Anda secara terbuka maupun anonim.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center">
              <div className="flex items-center justify-center gap-1 text-2xl font-black text-amber-300 tabular-nums">
                <Star className="w-5 h-5 fill-amber-300 text-amber-300" />
                {stats.total > 0 ? stats.avg.toFixed(1) : '0.0'}
              </div>
              <div className="text-[11px] font-semibold text-blue-100 mt-0.5">Rata-rata / 5.0</div>
            </div>
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center">
              <div className="text-2xl font-black text-white tabular-nums">
                {stats.total.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] font-semibold text-blue-100 mt-0.5">Total Responden</div>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center">
              <div className="text-2xl font-black text-emerald-300 tabular-nums">
                {stats.satisfactionPct}%
              </div>
              <div className="text-[11px] font-semibold text-blue-100 mt-0.5">Kepuasan (4–5★)</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-7 space-y-5">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Kirim Penilaian &amp; Masukan</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh masukan terekap otomatis di Dashboard Admin dan dapat dicetak pada Laporan &amp; Statistik.
            </p>
          </div>

          {successItem && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-900 space-y-1">
                <div className="font-extrabold">Terima kasih, {successItem.nama}!</div>
                <p>
                  Masukan <strong>{successItem.jenis}</strong> dengan rating{' '}
                  <strong>{successItem.rating} bintang</strong> ({successItem.nomorFeedback}) telah kami terima dan tercatat dalam sistem.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Star Rating Selector */}
            <div className="rounded-2xl bg-gradient-to-br from-amber-50/80 to-orange-50/50 border border-amber-200/70 p-4 sm:p-5 text-center space-y-2.5">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-900">
                Seberapa puas Anda dengan layanan kami?
              </label>
              <div
                className="flex items-center justify-center gap-2 sm:gap-3"
                onMouseLeave={() => setHoverRating(0)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= activeStarDisplay;
                  return (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Beri ${star} bintang`}
                      onMouseEnter={() => setHoverRating(star)}
                      onClick={() => setRating(star)}
                      className="p-1.5 rounded-xl transition-transform hover:scale-115 active:scale-95 cursor-pointer focus:outline-none"
                    >
                      <Star
                        className={`w-9 h-9 sm:w-11 sm:h-11 transition-colors ${
                          filled
                            ? 'fill-amber-400 text-amber-500 drop-shadow-sm'
                            : 'fill-white text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="text-sm font-extrabold text-amber-800">
                {activeStarDisplay} / 5 — {RATING_LABELS[activeStarDisplay]}
              </div>
            </div>

            {/* Jenis Masukan */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Jenis Masukan</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {JENIS_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = jenis === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setJenis(opt.value)}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? opt.activeClass
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1" />
                      <div className="text-xs font-extrabold leading-tight">{opt.label}</div>
                      <div className="text-[10px] opacity-80 leading-tight mt-0.5">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Aspek Layanan & Kategori */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Aspek yang Dinilai
                </label>
                <select
                  value={aspek}
                  onChange={(e) => setAspek(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                >
                  {ASPEK_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                  <span>Kategori Pemustaka</span>
                  {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                </label>
                <select
                  value={isIdentityLocked ? lockedIdentity!.jenisAnggota : kategoriPemustaka}
                  disabled={isIdentityLocked}
                  onChange={(e) => {
                    if (isIdentityLocked) return;
                    const next = e.target.value as JenisAnggota;
                    setKategoriPemustaka(next);
                    if (next === 'Guru' && !kelasUnit.trim()) setKelasUnit('Guru');
                    if (next === 'Tenaga Kependidikan' && !kelasUnit.trim()) setKelasUnit('Staff');
                  }}
                  className={`w-full h-10 rounded-xl border border-slate-300 px-3 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
                    isIdentityLocked
                      ? 'bg-slate-100 text-slate-700 cursor-not-allowed disabled:opacity-100'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                  <option value="Tenaga Kependidikan">Tenaga Kependidikan (Staff)</option>
                  <option value="Umum">Umum / Tamu</option>
                </select>
              </div>
            </div>

            {isIdentityLocked && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2.5 flex items-center gap-2 text-[11px] font-semibold text-blue-900">
                <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  Identitas terkunci otomatis sesuai akun login Anda: <strong>{lockedIdentity!.nama}</strong> ({lockedIdentity!.jenisAnggota}
                  {lockedIdentity!.kelasUnit && lockedIdentity!.kelasUnit !== '-'
                    ? ` • ${lockedIdentity!.kelasUnit}`
                    : ''}
                  ).
                </span>
              </div>
            )}

            {/* Anonim Toggle */}
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 cursor-pointer">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  <strong className="text-slate-900">Kirim sebagai Anonim</strong> — nama &amp; kelas disembunyikan di halaman publik
                  {isIdentityLocked ? ' (identitas asli tetap tercatat di Admin).' : '.'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={anonim}
                onChange={(e) => setAnonim(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
              />
            </label>

            {/* Nama & Kelas/Unit */}
            {!anonim && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                    <span>Nama Lengkap <span className="text-rose-500">*</span></span>
                    {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    value={isIdentityLocked ? lockedIdentity!.nama : nama}
                    readOnly={isIdentityLocked}
                    onChange={(e) => {
                      if (isIdentityLocked) return;
                      setNama(e.target.value);
                    }}
                    placeholder="Contoh: Nadia Putri"
                    maxLength={120}
                    className={`w-full h-10 rounded-xl border border-slate-300 px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
                      isIdentityLocked
                        ? 'bg-slate-100 font-semibold text-slate-700 cursor-not-allowed'
                        : 'bg-white text-slate-800'
                    }`}
                    required
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                    <span>Kelas / Unit {isIdentityLocked ? '' : '(Opsional)'}</span>
                    {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    value={isIdentityLocked ? (lockedIdentity!.kelasUnit === '-' ? '' : lockedIdentity!.kelasUnit) : kelasUnit}
                    readOnly={isIdentityLocked}
                    onChange={(e) => {
                      if (isIdentityLocked) return;
                      setKelasUnit(e.target.value);
                    }}
                    placeholder={
                      kategoriPemustaka === 'Guru'
                        ? 'Guru'
                        : kategoriPemustaka === 'Tenaga Kependidikan'
                        ? 'Staff'
                        : 'Contoh: XI-2'
                    }
                    maxLength={80}
                    className={`w-full h-10 rounded-xl border border-slate-300 px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
                      isIdentityLocked
                        ? 'bg-slate-100 font-semibold text-slate-700 cursor-not-allowed'
                        : 'bg-white text-slate-800'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Pesan / Kritik / Saran */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {jenis === 'KRITIK'
                  ? 'Isi Kritik / Kendala'
                  : jenis === 'SARAN'
                  ? 'Isi Saran Perbaikan'
                  : jenis === 'APRESIASI'
                  ? 'Pesan Apresiasi'
                  : 'Komentar / Masukan (Opsional)'}{' '}
                {(jenis === 'KRITIK' || jenis === 'SARAN') && (
                  <span className="text-rose-500">*</span>
                )}
              </label>
              <textarea
                rows={4}
                value={pesan}
                onChange={(e) => setPesan(e.target.value)}
                maxLength={1500}
                placeholder={
                  jenis === 'KRITIK'
                    ? 'Jelaskan kendala atau hal yang perlu kami perbaiki...'
                    : jenis === 'SARAN'
                    ? 'Tuliskan ide atau usulan peningkatan layanan perpustakaan...'
                    : 'Ceritakan pengalaman Anda menggunakan layanan perpustakaan...'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
              />
              <div className="text-right text-[10px] text-slate-400 mt-1 tabular-nums">
                {pesan.length} / 1500 karakter
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#0284C7] hover:from-[#1E40AF] hover:to-[#0369A1] text-white text-sm font-extrabold shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Mengirim Masukan...' : 'Kirim Rating & Masukan'}</span>
            </button>
          </form>
        </div>

        {/* Summary & Distribution Sidebar */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">Ringkasan Penilaian</h3>
            <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
              <div className="text-center px-3">
                <div className="text-4xl font-black text-slate-900 tabular-nums">
                  {stats.total > 0 ? stats.avg.toFixed(1) : '0.0'}
                </div>
                <div className="flex items-center justify-center gap-0.5 mt-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= Math.round(stats.avg)
                          ? 'fill-amber-400 text-amber-500'
                          : 'fill-slate-100 text-slate-300'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {stats.total.toLocaleString('id-ID')} penilaian
                </div>
              </div>
              <div className="flex-1 space-y-1.5">
                {stats.distribution.map((row) => (
                  <div key={row.star} className="flex items-center gap-2 text-[11px]">
                    <span className="w-6 font-bold text-slate-700 tabular-nums">{row.star}★</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all duration-300"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-slate-500 tabular-nums">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-2xl bg-blue-50/80 border border-blue-100 p-3">
                <div className="text-lg font-black text-blue-700 tabular-nums">{stats.saranCount}</div>
                <div className="text-[11px] font-semibold text-blue-800/80">Total Saran</div>
              </div>
              <div className="rounded-2xl bg-rose-50/80 border border-rose-100 p-3">
                <div className="text-lg font-black text-rose-700 tabular-nums">{stats.kritikCount}</div>
                <div className="text-[11px] font-semibold text-rose-800/80">Total Kritik</div>
              </div>
            </div>
          </div>

          {/* Recent Feedback List */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900">Masukan Terbaru</h3>
              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value as 'ALL' | JenisFeedbackLayanan)}
                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-bold text-slate-700"
              >
                <option value="ALL">Semua</option>
                <option value="RATING">Rating</option>
                <option value="APRESIASI">Apresiasi</option>
                <option value="SARAN">Saran</option>
                <option value="KRITIK">Kritik</option>
              </select>
            </div>

            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {recentFiltered.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Belum ada rating, kritik, atau saran untuk kategori ini. Jadilah yang pertama memberi penilaian!
                </div>
              ) : (
                recentFiltered.map((item) => {
                  const jBadge = getJenisBadge(item.jenis);
                  const sBadge = getStatusBadge(item.status);
                  const tgl = item.createdAt
                    ? new Date(item.createdAt).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '-';
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{item.anonim ? 'Anonim' : item.nama}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{item.kategoriPemustaka}</span>
                            {!item.anonim && item.kelasUnit && item.kelasUnit !== '-' && (
                              <span>• {item.kelasUnit}</span>
                            )}
                            <span>• {item.aspek}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3 h-3 ${
                                s <= Math.round(Number(item.rating))
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'fill-slate-200 text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      {item.pesan && (
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {item.pesan}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${jBadge.cls}`}>
                            {jBadge.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sBadge.cls}`}>
                            {sBadge.label}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {tgl}
                        </span>
                      </div>

                      {item.tanggapanPetugas && (
                        <div className="rounded-xl bg-blue-50 border border-blue-100 p-2.5 text-[11px] text-blue-900">
                          <strong className="font-bold">Tanggapan Petugas:</strong>{' '}
                          {item.tanggapanPetugas}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
