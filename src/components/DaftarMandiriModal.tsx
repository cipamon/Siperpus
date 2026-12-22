import React, { useState } from 'react';
import {
  X,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  GraduationCap,
  Briefcase,
  Users,
  ShieldCheck,
  Printer,
  LogIn,
  BookOpen,
  ArrowRight,
  Info,
} from 'lucide-react';
import { db, DatabaseState, formatMasaBerlakuDisplay } from '../services/db';
import { User, Anggota } from '../types';
import { ExactMemberCardPreview } from './ExactMemberCardPreview';

interface DaftarMandiriModalProps {
  isOpen: boolean;
  onClose: () => void;
  dbState: DatabaseState;
  onRegisteredSuccess?: (user: User) => void;
}

type JenisAnggotaType = 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum';

export const DaftarMandiriModal: React.FC<DaftarMandiriModalProps> = ({
  isOpen,
  onClose,
  dbState,
  onRegisteredSuccess,
}) => {
  if (!isOpen) return null;

  const [jenisAnggota, setJenisAnggota] = useState<JenisAnggotaType>('Siswa');
  const [nama, setNama] = useState('');
  const [nisNip, setNisNip] = useState('');
  const [nisn, setNisn] = useState('');
  const [kelas, setKelas] = useState('');
  const [jurusan, setJurusan] = useState('MIPA');
  const [bagian, setBagian] = useState('Tata Usaha');
  const [instansi, setInstansi] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<'L' | 'P'>('L');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [alamat, setAlamat] = useState('');
  const [noHp, setNoHp] = useState('');
  const [email, setEmail] = useState('');

  // Akun login
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // States
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registeredResult, setRegisteredResult] = useState<{
    member: Anggota;
    user: User;
    isExistingMemberLinked: boolean;
  } | null>(null);

  const [showKtaPreview, setShowKtaPreview] = useState(false);

  const handleJenisAnggotaChange = (jenis: JenisAnggotaType) => {
    setJenisAnggota(jenis);
    setErrorMsg(null);
  };

  const handleNisNipChange = (val: string) => {
    setNisNip(val);
    // If username is empty or matches previous NIS, auto update
    if (!username || username === nisNip) {
      setUsername(val.replace(/\s+/g, ''));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Validasi
    if (!nama.trim()) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }

    if (jenisAnggota === 'Siswa' && !nisNip.trim()) {
      setErrorMsg('Nomor Induk Siswa (NIS) wajib diisi.');
      return;
    }

    if ((jenisAnggota === 'Guru' || jenisAnggota === 'Tenaga Kependidikan') && !nisNip.trim()) {
      setErrorMsg('NIP atau No. Pegawai wajib diisi.');
      return;
    }

    if (jenisAnggota === 'Umum' && !nisNip.trim()) {
      setErrorMsg('Nomor KTP / NIK wajib diisi.');
      return;
    }

    if (!username.trim()) {
      setErrorMsg('Username untuk login wajib diisi.');
      return;
    }

    if (!password || password.length < 5) {
      setErrorMsg('Kata sandi (password) minimal 5 karakter.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok dengan password yang dimasukkan.');
      return;
    }

    setIsSubmitting(true);

    try {
      let resolvedKelas = '-';
      let resolvedRombel = '-';

      if (jenisAnggota === 'Siswa') {
        resolvedKelas = kelas || 'X-A';
        resolvedRombel = resolvedKelas;
      } else if (jenisAnggota === 'Guru') {
        resolvedKelas = jurusan || 'Guru Mapel';
        resolvedRombel = 'Pendidik';
      } else if (jenisAnggota === 'Tenaga Kependidikan') {
        resolvedKelas = bagian || 'Tenaga Kependidikan';
        resolvedRombel = 'Tendik';
      } else {
        resolvedKelas = instansi || 'Masyarakat Umum';
        resolvedRombel = 'Umum';
      }

      const res = db.registerSelfMember({
        nama: nama.trim(),
        jenisAnggota,
        nisNip: nisNip.trim(),
        nisn: nisn.trim() || undefined,
        kelas: resolvedKelas,
        rombel: resolvedRombel,
        jenisKelamin,
        tanggalLahir,
        alamat: alamat.trim(),
        noHp: noHp.trim(),
        email: email.trim(),
        username: username.trim(),
        password: password.trim(),
      });

      setRegisteredResult(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat mendaftarkan akun mandiri.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginImmediately = () => {
    if (registeredResult && onRegisteredSuccess) {
      onRegisteredSuccess(registeredResult.user);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Header Modal */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-5 sm:p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <UserPlus className="w-6 h-6 text-blue-300" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Pendaftaran Akun Mandiri Pemustaka
              </h2>
              <p className="text-xs text-blue-200 mt-0.5">
                {dbState.settings?.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'} • Sistem Online
              </p>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-7 max-h-[75vh] overflow-y-auto">
          {registeredResult ? (
            /* SUCCESS VIEW */
            <div className="space-y-6 text-center py-2">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <h3 className="text-xl font-black text-slate-900">Pendaftaran Berhasil!</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {registeredResult.isExistingMemberLinked
                    ? 'Data pemustaka Anda telah berhasil dihubungkan dan akun login mandiri aktif seketika.'
                    : 'Selamat! Akun pemustaka dan kartu anggota perpustakaan Anda telah berhasil didaftarkan dan langsung aktif.'}
                </p>
              </div>

              {/* Account Summary Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left max-w-md mx-auto text-xs space-y-2.5">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Nama Lengkap</span>
                  <span className="font-bold text-slate-900">{registeredResult.member.nama}</span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Nomor Anggota</span>
                  <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                    {registeredResult.member.nomorAnggota}
                  </span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Username Login</span>
                  <span className="font-mono font-bold text-slate-900">{registeredResult.user.username}</span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Peran / Kategori</span>
                  <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                    {registeredResult.user.role} ({registeredResult.member.jenisAnggota})
                  </span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Masa Berlaku Keanggotaan</span>
                  <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    {formatMasaBerlakuDisplay(
                      registeredResult.member.masaBerlaku,
                      registeredResult.member.kelas,
                      registeredResult.member.jenisAnggota,
                      registeredResult.member.rombel
                    )}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Status Akun</span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    AKTIF & TERHUBUNG
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  onClick={handleLoginImmediately}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk ke Layanan Mandiri Sekarang</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setShowKtaPreview(!showKtaPreview)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-600" />
                  <span>{showKtaPreview ? 'Sembunyikan KTA' : 'Lihat Kartu Anggota (KTA)'}</span>
                </button>
              </div>

              {/* KTA Preview Card */}
              {showKtaPreview && (
                <div className="pt-4 border-t border-slate-200">
                  <p className="text-[11px] text-slate-500 mb-3 font-semibold">
                    Kartu Tanda Anggota (KTA) Digital Perpustakaan:
                  </p>
                  <div className="flex justify-center overflow-x-auto p-2 bg-slate-100 rounded-2xl">
                    <ExactMemberCardPreview
                      anggota={registeredResult.member}
                      settings={{
                        ...dbState.settings,
                        ktaTemplate: 'klasik',
                        ktaUkuranKartu: 'cr80',
                        ktaSusunanCetak: 'perpus_depan_belakang',
                      }}
                      showBack={false}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* REGISTRATION FORM */
            <form onSubmit={handleSubmit} className="space-y-5 text-xs">
              {/* Alert Feedback */}
              {errorMsg && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Role Type Selector Pills */}
              <div>
                <label className="block font-bold text-slate-800 mb-2">
                  Pilih Kategori Pemustaka:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Siswa', 'Guru', 'Tenaga Kependidikan', 'Umum'] as JenisAnggotaType[]).map((jenis) => {
                    const isSelected = jenisAnggota === jenis;
                    return (
                      <button
                        key={jenis}
                        type="button"
                        onClick={() => handleJenisAnggotaChange(jenis)}
                        className={`p-3 rounded-2xl border text-center transition-all cursor-pointer font-bold flex flex-col items-center gap-1.5 ${
                          isSelected
                            ? 'bg-blue-50 border-blue-600 text-blue-800 ring-2 ring-blue-500/20 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {jenis === 'Siswa' && <GraduationCap className="w-5 h-5 text-blue-600" />}
                        {jenis === 'Guru' && <Briefcase className="w-5 h-5 text-indigo-600" />}
                        {jenis === 'Tenaga Kependidikan' && <Users className="w-5 h-5 text-teal-600" />}
                        {jenis === 'Umum' && <BookOpen className="w-5 h-5 text-amber-600" />}
                        <span className="text-[11px] leading-tight">{jenis}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Smart Note */}
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl text-[11px] text-blue-800 leading-relaxed flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  Pendaftaran ini langsung tersimpan ke database server terpusat SIPERPUS dan dapat langsung digunakan di seluruh perangkat (komputer sirkulasi, laptop, tablet presensi, dan smartphone).
                </div>
              </div>

              {/* Identity Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Muhammad Bintang / Dra. Hj. Sri Wahyuni, M.Pd."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {jenisAnggota === 'Siswa'
                      ? 'Nomor Induk Siswa (NIS)'
                      : jenisAnggota === 'Guru'
                      ? 'NIP / NUPTK'
                      : jenisAnggota === 'Tenaga Kependidikan'
                      ? 'NIP / No. Pegawai'
                      : 'NIK / No. KTP'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nisNip}
                    onChange={(e) => handleNisNipChange(e.target.value)}
                    placeholder={
                      jenisAnggota === 'Siswa'
                        ? 'Contoh: 12355'
                        : jenisAnggota === 'Guru'
                        ? 'Contoh: 198005122005011003'
                        : 'Nomor identitas resmi'
                    }
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono transition-all"
                  />
                </div>

                {jenisAnggota === 'Siswa' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      NISN (Nomor Induk Siswa Nasional)
                    </label>
                    <input
                      type="text"
                      value={nisn}
                      onChange={(e) => setNisn(e.target.value)}
                      placeholder="Contoh: 0071234567"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500/20 font-mono"
                    />
                  </div>
                )}

                {jenisAnggota === 'Siswa' ? (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Kelas <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={kelas}
                      onChange={(e) => setKelas(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500/20 font-medium"
                    >
                      <option value="">-- Pilih Kelas --</option>
                      {dbState.kelas && dbState.kelas.length > 0 ? (
                        dbState.kelas.map((k) => (
                          <option key={k.id} value={k.namaKelas}>
                            {k.namaKelas} (Wali: {k.waliKelas || '-'})
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="X-A">X-A</option>
                          <option value="X-B">X-B</option>
                          <option value="XI MIPA 1">XI MIPA 1</option>
                          <option value="XI IPS 1">XI IPS 1</option>
                          <option value="XII MIPA 1">XII MIPA 1</option>
                          <option value="XII IPS 1">XII IPS 1</option>
                        </>
                      )}
                    </select>
                  </div>
                ) : jenisAnggota === 'Guru' ? (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Mata Pelajaran / Bidang Studi
                    </label>
                    <input
                      type="text"
                      value={jurusan}
                      onChange={(e) => setJurusan(e.target.value)}
                      placeholder="Contoh: Matematika / Fisika / Bahasa Indonesia"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                    />
                  </div>
                ) : jenisAnggota === 'Tenaga Kependidikan' ? (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Bagian / Unit Kerja
                    </label>
                    <input
                      type="text"
                      value={bagian}
                      onChange={(e) => setBagian(e.target.value)}
                      placeholder="Contoh: Tata Usaha / Kepegawaian / Perpustakaan"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Instansi / Pekerjaan
                    </label>
                    <input
                      type="text"
                      value={instansi}
                      onChange={(e) => setInstansi(e.target.value)}
                      placeholder="Contoh: Peneliti / Alumni / Instansi"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jenis Kelamin</label>
                  <div className="flex items-center gap-4 py-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="radio"
                        name="gender"
                        checked={jenisKelamin === 'L'}
                        onChange={() => setJenisKelamin('L')}
                        className="text-blue-600 focus:ring-0"
                      />
                      <span>Laki-laki (L)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="radio"
                        name="gender"
                        checked={jenisKelamin === 'P'}
                        onChange={() => setJenisKelamin('P')}
                        className="text-blue-600 focus:ring-0"
                      />
                      <span>Perempuan (P)</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    No. WhatsApp / HP Aktif
                  </label>
                  <input
                    type="tel"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Email Aktif
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Alamat Lengkap</label>
                  <input
                    type="text"
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                    placeholder="Alamat domisili pemustaka"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                  />
                </div>
              </div>

              {/* Login Account Details Header */}
              <div className="pt-3 border-t border-slate-200">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-3">
                  Informasi Akun Login Mandiri:
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      Username Login <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Username untuk masuk sistem (bisa menggunakan NIS/NIP)"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white font-mono font-medium"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Bisa diisi NIS, NIP, atau nama pengguna unik tanpa spasi.
                    </p>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Kata Sandi (Password) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 5 karakter"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Ulangi Password <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang password"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold shadow-md transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isSubmitting ? 'Mendaftarkan...' : 'Daftar Akun Sekarang'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
