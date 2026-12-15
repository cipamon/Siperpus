import React, { useState, useEffect } from 'react';
import {
  Lock,
  User as UserIcon,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  LogIn,
  BookOpen,
  UserPlus,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { signInWithGoogle, syncUserProfileToFirestore } from '../services/firebaseClient';
import { User } from '../types';
import { LogoPerpustakaanSmasa } from '../components/KopSurat';
import { DaftarMandiriModal } from '../components/DaftarMandiriModal';

interface LoginViewProps {
  dbState: DatabaseState;
  onLoginSuccess: (user: User) => void;
  onBackToPublic: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ dbState, onLoginSuccess, onBackToPublic }) => {
  const { settings, users } = dbState;

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDaftarModalOpen, setIsDaftarModalOpen] = useState(false);

  // Hydrate full user & member records immediately when user opens Login page
  useEffect(() => {
    db.ensureFullDatabaseLoaded().catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const inputVal = identifier.trim();
    if (!inputVal) {
      setErrorMessage('Silakan masukkan NIS (Siswa), NIP (Guru/Karyawan), atau Username Anda.');
      return;
    }

    if (!password.trim()) {
      setErrorMessage('Kata sandi / NISN tidak boleh kosong.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: inputVal,
          password: password.trim(),
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.success || !payload?.user) {
        setErrorMessage(
          payload?.error ||
            'Login gagal. Pastikan untuk Siswa menggunakan NIS sebagai Username dan NISN sebagai Kata Sandi.'
        );
        setIsLoading(false);
        return;
      }

      const authenticatedUser: User = payload.user;
      setSuccessMessage(
        `Login Berhasil! Selamat datang, ${authenticatedUser.nama} (${authenticatedUser.role}). Menyelaraskan data...`
      );
      db.setCurrentUser(authenticatedUser);
      await Promise.race([
        db.ensureFullDatabaseLoaded().then(() => db.pullFromServer(true)).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);

      const syncedUser = db.getCurrentUser() || authenticatedUser;
      setIsLoading(false);
      onLoginSuccess(syncedUser);
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server autentikasi. Silakan coba beberapa saat lagi.');
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    setIsLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      const emailLower = (fbUser.email || '').toLowerCase();
      let matchedUser = users.find((u) => u.email.toLowerCase() === emailLower);

      if (!matchedUser) {
        const isBootstrappedAdmin = emailLower === 'cipamon@gmail.com';
        matchedUser = isBootstrappedAdmin
          ? users[0]
          : {
              id: `USR-${fbUser.uid.slice(0, 6)}`,
              username: emailLower.split('@')[0] || 'googleuser',
              password: '',
              nama: fbUser.displayName || 'Pemustaka SMASA',
              role: 'SISWA',
              email: fbUser.email || '',
              status: 'AKTIF',
              createdAt: new Date().toISOString(),
              lastLogin: new Date().toISOString(),
            };
      }

      await syncUserProfileToFirestore({
        firebaseUser: fbUser,
        role: matchedUser.role,
        nomorAnggota: matchedUser.anggotaId || 'AGT-GOOGLE',
        kelas: matchedUser.kelas || 'Civitas SMASA',
        nisNip: matchedUser.nisNip || '-',
      });

      await db.pushToFirestore();
      db.setCurrentUser(matchedUser);
      setSuccessMessage(`Login Google Cloud Berhasil! Selamat datang, ${matchedUser.nama}.`);
      setTimeout(() => {
        setIsLoading(false);
        onLoginSuccess(matchedUser!);
      }, 400);
    } catch (err: any) {
      setErrorMessage('Login Google dibatalkan atau gagal: ' + (err.message || String(err)));
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Bar: Kembali ke Portal Publik */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between">
        <button
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold backdrop-blur-md border border-white/10 transition-all cursor-pointer shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Portal Publik</span>
        </button>

        <div className="text-right hidden sm:block">
          <span className="text-xs text-blue-300 font-bold uppercase tracking-wider">SIPERPUS SMASA KUDUS</span>
          <p className="text-[11px] text-slate-400">Sistem Informasi Perpustakaan & Layanan Mandiri</p>
        </div>
      </div>

      {/* Main Login Card */}
      <div className="max-w-md w-full mx-auto my-6 sm:my-8">
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-md space-y-6">
          {/* Logo & School Header */}
          <div className="text-center space-y-2">
            <div className="flex items-center justify-center py-1">
              {settings.webLogoUrl ? (
                <img
                  src={settings.webLogoUrl}
                  alt="Logo Sekolah"
                  className="w-16 h-16 sm:w-20 sm:h-20 object-contain mx-auto rounded-2xl bg-white p-1.5 shadow-lg border border-slate-700"
                />
              ) : (
                <LogoPerpustakaanSmasa size="lg" variant="dark" className="shadow-2xl ring-1 ring-slate-700/80" />
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white mt-1">
              {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
            </h2>
            <p className="text-xs text-blue-300 font-bold tracking-wide">
              {settings.namaSekolah || 'SMA Negeri 1 Kudus'}
            </p>
            <p className="text-[11px] text-slate-400 italic">
              "{settings.tagline || 'Bersinergi • Berinovasi • Berprestasi'}"
            </p>
          </div>

          {/* Info Login Siswa (NIS & NISN) */}
          <div className="px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-xs text-emerald-100 flex items-start gap-2.5">
            <BookOpen className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-bold text-emerald-300">Login Khusus Siswa:</span> Gunakan{' '}
              <span className="font-bold text-white">NIS</span> sebagai Username dan{' '}
              <span className="font-bold text-white">NISN</span> sebagai Kata Sandi.
            </div>
          </div>

          {/* Self-Registration Banner (Pembuatan Akun Mandiri) */}
          <div className="p-4 bg-gradient-to-r from-blue-900/80 to-indigo-900/80 border border-blue-500/40 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div>
              <div className="flex items-center gap-1.5 text-blue-300 font-bold text-xs">
                <UserPlus className="w-4 h-4 text-blue-400" />
                <span>Pemustaka Baru?</span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Siswa, guru, tendik, dan masyarakat umum dapat mendaftar mandiri.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsDaftarModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold shadow-md transition-all shrink-0 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Daftar Akun Mandiri</span>
            </button>
          </div>

          {/* Feedback Alerts */}
          {errorMessage && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-2xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 rounded-2xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Username / NIS (Siswa) / NIP
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Siswa: masukkan NIS • Guru/Staf: NIP atau Username"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-blue-500 focus:border-blue-500 shadow-2xs font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Kata Sandi / NISN (Siswa)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Siswa: masukkan NISN • Lainnya: Kata Sandi"
                  className="w-full pl-9 pr-10 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-blue-500 focus:border-blue-500 shadow-2xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-md transition-all text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoading ? 'Memverifikasi...' : 'Masuk ke Sistem'}</span>
            </button>

            <div className="relative py-2 flex items-center justify-center">
              <div className="border-t border-slate-800 w-full"></div>
              <span className="bg-slate-900 px-3 text-[10px] text-slate-400 font-semibold uppercase tracking-wider shrink-0">
                Atau Akun Cloud
              </span>
              <div className="border-t border-slate-800 w-full"></div>
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-bold shadow-sm transition-all text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Masuk & Sinkronkan dengan Google</span>
            </button>
          </form>

          {/* Clean guidance footnote */}
          <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-400 text-center leading-relaxed">
            Siswa login dengan NIS & NISN • Guru/Karyawan login dengan NIP • Jika mengalami kendala, hubungi Pustakawan di meja sirkulasi.
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="max-w-6xl w-full mx-auto text-center text-xs text-slate-500">
        Unit Perpustakaan • SMA Negeri 1 Kudus • SIPERPUS Web App
      </div>

      {/* Modal Pendaftaran Akun Mandiri */}
      {isDaftarModalOpen && (
        <DaftarMandiriModal
          isOpen={isDaftarModalOpen}
          onClose={() => setIsDaftarModalOpen(false)}
          dbState={dbState}
          onRegisteredSuccess={(newUser) => {
            setIsDaftarModalOpen(false);
            setSuccessMessage(`Pendaftaran berhasil! Selamat datang, ${newUser.nama}. Anda langsung dialihkan ke sistem.`);
            setTimeout(() => {
              onLoginSuccess(newUser);
            }, 800);
          }}
        />
      )}
    </div>
  );
};
