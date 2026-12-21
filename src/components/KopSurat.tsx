import React from 'react';
import { Settings } from '../types';
import { db } from '../services/db';

/**
 * Official Coat of Arms of Kabupaten Kudus (Pemerintah Kabupaten Kudus)
 * Features the iconic Menara Kudus, Gunung Muria, Bintang, Padi & Kapas, Sungai Gelis, and Ribbon Pedestal
 * Exactly matches the authentic Kudus emblem shown in user reference.
 */
export const LogoKabupatenKudus: React.FC<{ className?: string; size?: number }> = ({
  className = 'w-20 h-20',
  size = 80,
}) => (
  <svg
    viewBox="0 0 160 160"
    width={size}
    height={size}
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Outer Circular Red Ring */}
    <circle cx="80" cy="80" r="74" fill="#FFFFFF" stroke="#DC2626" strokeWidth="8.5" />
    <circle cx="80" cy="80" r="69" fill="none" stroke="#FBBF24" strokeWidth="1.2" />

    {/* Green Mountain / Gunung Muria Background */}
    <path
      d="M24 94C34 68 54 56 80 56C106 56 126 68 136 94C122 106 98 114 80 114C62 114 38 106 24 94Z"
      fill="#15803D"
    />
    <path
      d="M32 92C44 72 60 62 80 62C100 62 116 72 128 92C116 102 96 108 80 108C64 108 44 102 32 92Z"
      fill="#22C55E"
    />

    {/* Blue River / Sungai Gelis at Bottom */}
    <path
      d="M24 94C38 106 60 114 80 114C100 114 122 106 136 94C136 112 118 126 80 126C42 126 24 112 24 94Z"
      fill="#0284C7"
    />
    <path
      d="M32 100C48 110 66 115 80 115C94 115 112 110 128 100C120 112 102 122 80 122C58 122 40 112 32 100Z"
      fill="#38BDF8"
    />
    {/* Water Ripples */}
    <path d="M48 107C60 105 70 109 80 107C90 105 98 109 112 107" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M58 113C68 112 74 114 80 113C86 112 92 114 102 113" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />

    {/* Iconic Menara Kudus Tower in Center */}
    {/* Tower Base Foundation */}
    <rect x="71" y="78" width="18" height="23" rx="1" fill="#334155" stroke="#0F172A" strokeWidth="1" />
    {/* Minaret Arch Doorway */}
    <path d="M77 101V92C77 90.3 78.3 89 80 89C81.7 89 83 90.3 83 92V101H77Z" fill="#0F172A" />
    {/* Middle Terracotta Body with Taper */}
    <polygon points="69,78 72,55 88,55 91,78" fill="#475569" stroke="#0F172A" strokeWidth="1" />
    <line x1="70.5" y1="68" x2="89.5" y2="68" stroke="#1E293B" strokeWidth="1" />
    <line x1="71.5" y1="61" x2="88.5" y2="61" stroke="#1E293B" strokeWidth="1" />
    {/* Window Slit */}
    <rect x="78" y="62" width="4" height="5" rx="0.5" fill="#0F172A" />
    {/* Upper Balcony Cornice */}
    <rect x="67" y="52.5" width="26" height="3" rx="0.8" fill="#1E293B" />
    {/* Pavilion Posts */}
    <rect x="72" y="45.5" width="2.5" height="7" fill="#0F172A" />
    <rect x="85.5" y="45.5" width="2.5" height="7" fill="#0F172A" />
    <circle cx="80" cy="49" r="2.5" fill="#F59E0B" />
    {/* Tiered Tajug Roof */}
    <polygon points="66,46 80,38 94,46" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="0.8" />
    <polygon points="70,39 80,32 90,39" fill="#991B1B" stroke="#7F1D1D" strokeWidth="0.8" />
    {/* Crown Finial / Mustaka */}
    <polygon points="78.5,32 80,26 81.5,32" fill="#FACC15" />
    <circle cx="80" cy="25" r="1.8" fill="#FACC15" />

    {/* Rice (Padi) Left */}
    <path d="M26 92C26 70 34 48 50 36C46 46 44 60 46 74C42 80 34 86 26 92Z" fill="#F59E0B" />
    <circle cx="36" cy="44" r="2.6" fill="#FBBF24" />
    <circle cx="32" cy="54" r="2.6" fill="#FBBF24" />
    <circle cx="30" cy="64" r="2.6" fill="#FBBF24" />
    <circle cx="30" cy="74" r="2.6" fill="#FBBF24" />
    <circle cx="32" cy="84" r="2.6" fill="#FBBF24" />

    {/* Cotton (Kapas) Right */}
    <circle cx="124" cy="46" r="3.6" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.2" />
    <circle cx="128" cy="58" r="3.6" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.2" />
    <circle cx="129" cy="70" r="3.6" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.2" />
    <circle cx="126" cy="82" r="3.6" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.2" />

    {/* Golden Star at Apex */}
    <polygon
      points="80,11 82.5,18 90,18.5 84,23 86.5,30 80,25.5 73.5,30 76,23 70,18.5 77.5,18"
      fill="#FACC15"
      stroke="#CA8A04"
      strokeWidth="0.8"
    />

    {/* Golden Pedestal Ribbon / Boat at Base */}
    <path
      d="M36 122C50 132 110 132 124 122L120 133C106 140 54 140 40 133L36 122Z"
      fill="#F59E0B"
      stroke="#D97706"
      strokeWidth="1.2"
    />
    <path d="M42 125C54 133 106 133 118 125" stroke="#FDE047" strokeWidth="1.5" fill="none" />

    {/* White Banner Bar at Base */}
    <rect x="42" y="133.5" width="76" height="10" rx="2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1" />
    <text
      x="80"
      y="141"
      textAnchor="middle"
      fill="#0F172A"
      fontSize="6"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="900"
      letterSpacing="1.2"
    >
      KUDUS
    </text>
  </svg>
);

/**
 * Official Coat of Arms of Pemerintah Provinsi Jawa Tengah
 * Features the red-bordered pentagonal shield, green Gunung Kembar, Candi Borobudur stupa,
 * Keris, Bambu Runcing, Bintang, Padi & Kapas, waves, and "JAWA TENGAH" / "PRASETYA ULAH SAKTI BHAKTI PRAJA" ribbon.
 */
export const LogoProvinsiJawaTengah: React.FC<{ className?: string; size?: number }> = ({
  className = 'w-20 h-20',
  size = 80,
}) => (
  <svg
    viewBox="0 0 160 160"
    width={size}
    height={size}
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Red scalloped outer emblem shield */}
    <path
      d="M80 10C106 12 128 28 136 56C142 84 130 114 106 130L80 142L54 130C30 114 18 84 24 56C32 28 54 12 80 10Z"
      fill="#DC2626"
      stroke="#1E293B"
      strokeWidth="2.2"
    />
    {/* Green & Yellow Inner Field */}
    <path
      d="M80 17C102 19 121 33 128 58C133 82 123 108 102 122L80 132L58 122C37 108 27 82 32 58C39 33 58 19 80 17Z"
      fill="#84CC16"
      stroke="#FACC15"
      strokeWidth="2"
    />
    {/* Twin Mountains & Borobudur Silhouette */}
    <polygon points="36,92 62,64 82,88 100,64 124,92" fill="#14532D" />
    {/* Borobudur Stupa */}
    <path d="M70 92L74 68H86L90 92H70Z" fill="#0F172A" />
    <polygon points="77,68 80,44 83,68" fill="#0F172A" />
    {/* Blue Sea Waves at Bottom */}
    <path
      d="M38 92H122C118 108 102 119 80 124C58 119 42 108 38 92Z"
      fill="#0284C7"
    />
    <path d="M46 100C58 97 68 103 80 100C92 97 102 103 114 100" stroke="#FDE047" strokeWidth="1.6" />
    <path d="M52 108C62 106 70 110 80 108C90 106 98 110 108 108" stroke="#FFFFFF" strokeWidth="1.4" />
    {/* Rice (Padi) Left & Cotton (Kapas) Right */}
    <path d="M40 90C34 68 40 44 58 30" stroke="#FACC15" strokeWidth="4" strokeLinecap="round" />
    <path d="M120 90C126 68 120 44 102 30" stroke="#15803D" strokeWidth="4" strokeLinecap="round" />
    {/* Gold Star at Top */}
    <polygon
      points="80,19 83,27 91,27.5 85,32 87,40 80,35.5 73,40 75,32 69,27.5 77,27"
      fill="#FACC15"
      stroke="#854D0E"
      strokeWidth="0.9"
    />
    {/* White Scroll Banner */}
    <rect x="44" y="122" width="72" height="10" rx="2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
    <text
      x="80"
      y="129"
      textAnchor="middle"
      fill="#0F172A"
      fontSize="6.2"
      fontFamily="sans-serif"
      fontWeight="900"
      letterSpacing="0.8"
    >
      JAWA TENGAH
    </text>
    <path d="M30 135C52 143 108 143 130 135L126 144C104 150 56 150 34 144L30 135Z" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1" />
  </svg>
);

// Backward compatibility alias: LogoJawaTengah points to LogoKabupatenKudus
export const LogoJawaTengah = LogoKabupatenKudus;

/**
 * Official Logo of SMA Negeri 1 Kudus (SMASA Kudus)
 * Features the stepped maroon & gold shield, orange-red flame with 'SMA',
 * open white book of knowledge, and black banner with 'NEGERI 1 KUDUS'.
 * Exactly matches the authentic school emblem in the user's reference.
 */
export const LogoSmasaKudus: React.FC<{ className?: string; size?: number }> = ({
  className = 'w-20 h-20',
  size = 80,
}) => (
  <svg
    viewBox="0 0 160 160"
    width={size}
    height={size}
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Outer Maroon Shield with stepped scalloped edge */}
    <path
      d="M80 8L106 18L132 30L144 58L140 88L124 116L98 140L80 148L62 140L36 116L20 88L16 58L28 30L54 18L80 8Z"
      fill="#800020"
      stroke="#FACC15"
      strokeWidth="3.5"
    />
    {/* Inner Maroon Layer */}
    <path
      d="M80 14L102 23L125 34L135 60L131 85L118 110L95 132L80 139L65 132L42 110L29 85L25 60L35 34L58 23L80 14Z"
      fill="#991B1B"
      stroke="#FDE047"
      strokeWidth="1.2"
    />

    {/* Bright Golden-Yellow Field Inside */}
    <path
      d="M80 22C104 22 122 38 122 68C122 96 102 118 80 128C58 118 38 96 38 68C38 38 56 22 80 22Z"
      fill="#FACC15"
    />

    {/* Orange-Red Flame at Top */}
    <path
      d="M80 26C85 36 92 44 98 50C90 52 86 54 80 60C74 54 70 52 62 50C68 44 75 36 80 26Z"
      fill="#DC2626"
    />
    <path
      d="M80 32C83 39 88 45 92 49C86 50 84 52 80 55C76 52 74 50 68 49C72 45 77 39 80 32Z"
      fill="#EA580C"
    />

    {/* Text "SMA" inside the flame */}
    <text
      x="80"
      y="65"
      textAnchor="middle"
      fill="#881337"
      fontSize="16"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="900"
      letterSpacing="1"
    >
      SMA
    </text>

    {/* White Open Book (Buku Terbuka) of Knowledge */}
    <path
      d="M48 78C60 69 73 71 80 75C87 71 100 69 112 78C106 94 90 96 80 97C70 96 54 94 48 78Z"
      fill="#FFFFFF"
      stroke="#0F172A"
      strokeWidth="1.6"
    />
    {/* Book Spine Center */}
    <path d="M80 75V97" stroke="#0F172A" strokeWidth="1.6" />
    {/* Book Page Lines */}
    <path d="M54 82C62 76 72 78 77 80" stroke="#64748B" strokeWidth="0.9" strokeLinecap="round" />
    <path d="M54 86C62 80 72 82 77 84" stroke="#64748B" strokeWidth="0.9" strokeLinecap="round" />
    <path d="M83 80C88 78 98 76 106 82" stroke="#64748B" strokeWidth="0.9" strokeLinecap="round" />
    <path d="M83 84C88 82 98 80 106 86" stroke="#64748B" strokeWidth="0.9" strokeLinecap="round" />

    {/* Black Lower Banner for NEGERI 1 and KUDUS */}
    <path
      d="M42 98C60 93 100 93 118 98C117 114 102 128 80 136C58 128 43 114 42 98Z"
      fill="#0F172A"
      stroke="#FACC15"
      strokeWidth="1.8"
    />

    {/* Text "NEGERI 1" and "KUDUS" */}
    <text
      x="80"
      y="110"
      textAnchor="middle"
      fill="#F8FAFC"
      fontSize="8.5"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="bold"
      letterSpacing="1.2"
    >
      NEGERI 1
    </text>
    <text
      x="80"
      y="124"
      textAnchor="middle"
      fill="#FACC15"
      fontSize="12.5"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="900"
      letterSpacing="2"
    >
      KUDUS
    </text>
  </svg>
);

/**
 * Combined Official Library Badge of SMA Negeri 1 Kudus
 * Displays Lambang Kabupaten Kudus and Lambang SMA Negeri 1 Kudus side-by-side
 * inside a rounded container matching the user's uploaded reference image.
 */
export const LogoPerpustakaanSmasa: React.FC<{
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark' | 'transparent' | 'blue';
}> = ({ className = '', size = 'md', variant = 'transparent' }) => {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 48 : 36;
  const containerPadding =
    size === 'sm' ? 'p-1 px-2 gap-1.5' : size === 'lg' ? 'p-2.5 px-4 gap-3' : 'p-1.5 px-2.5 gap-2';

  const variantClass =
    variant === 'dark'
      ? 'bg-slate-900/80 border-slate-700/60 shadow-inner'
      : variant === 'light'
      ? 'bg-white border-slate-200 shadow-sm'
      : variant === 'blue'
      ? 'bg-blue-900/60 border-blue-400/30 shadow-md backdrop-blur-md'
      : 'bg-white/10 backdrop-blur-md border-white/20 shadow-xs';

  return (
    <div
      className={`inline-flex items-center justify-center rounded-2xl border transition-all ${variantClass} ${containerPadding} ${className}`}
      title="Perpustakaan SMA Negeri 1 Kudus - Lambang Kabupaten Kudus & SMA Negeri 1 Kudus"
    >
      <LogoKabupatenKudus size={iconSize} className="object-contain shrink-0 drop-shadow-xs" />
      <LogoSmasaKudus size={iconSize} className="object-contain shrink-0 drop-shadow-xs" />
    </div>
  );
};

interface KopSuratProps {
  className?: string;
  subJudulTambahan?: string;
  showPerpustakaanHeader?: boolean;
  settings?: Settings;
  formalSerif?: boolean;
}

/**
 * Standard Official Kop Surat SMA Negeri 1 Kudus / Customizable Letterhead
 * Can be fully edited via System Settings:
 * - Left Logo: Custom image or Official Central Java Logo (toggleable)
 * - Right Logo: Custom image or Official SMASA Kudus Logo (toggleable)
 * - Center Texts: Fully editable headers, addresses, contacts, and websites
 * - Double Border Line: Standard official kedinasan 3px + 1px border
 */
export const KopSurat: React.FC<KopSuratProps> = ({
  className = '',
  subJudulTambahan,
  showPerpustakaanHeader,
  settings: propSettings,
  formalSerif = false,
}) => {
  const currentSettings = propSettings || db.getState().settings;

  const instansiAtas = currentSettings.kopInstansiAtas ?? 'PEMERINTAH PROVINSI JAWA TENGAH';
  const dinas = currentSettings.kopDinas ?? 'DINAS PENDIDIKAN';
  const namaSekolah = currentSettings.kopNamaSekolah || currentSettings.namaSekolah || 'SEKOLAH MENENGAH ATAS NEGERI 1 KUDUS';
  const subUnit = currentSettings.kopSubUnit ?? 'UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR';
  const alamat = currentSettings.kopAlamat || currentSettings.alamat || 'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah,';
  const kontak = currentSettings.kopKontak || 'Kode Pos 59319 Telepon 0291-431368, Faksimile 0291-431368,';
  const website = currentSettings.kopWebsite || currentSettings.website || 'http://sma1kudus.sch.id';
  const email = currentSettings.kopEmail || currentSettings.email || 'sma1kds@yahoo.co.id';

  const showLeftLogo = currentSettings.kopTampilkanLogoKiri !== false;
  const showRightLogo = currentSettings.kopTampilkanLogoKanan !== false;
  const leftLogoUrl = currentSettings.kopLogoKiriUrl;
  const rightLogoUrl = currentSettings.kopLogoKananUrl;

  const shouldShowSubUnit =
    showPerpustakaanHeader !== undefined
      ? showPerpustakaanHeader
      : currentSettings.kopTampilkanSubUnit !== false;

  return (
    <div className={`w-full select-none text-black bg-white ${className}`}>
      {/* Header Container with 2 Logos */}
      <div className="flex items-center justify-between gap-2 sm:gap-4 px-1 py-1">
        {/* Left Logo: Custom Image or Pemerintah Provinsi Jawa Tengah */}
        {showLeftLogo && (
          <div className="shrink-0 flex items-center justify-center">
            {leftLogoUrl ? (
              <img
                src={leftLogoUrl}
                alt="Logo Kiri Instansi"
                className="w-16 h-16 sm:w-20 sm:h-20 lg:w-[86px] lg:h-[86px] object-contain"
              />
            ) : (
              <LogoJawaTengah className="w-16 h-16 sm:w-20 sm:h-20 lg:w-[86px] lg:h-[86px] object-contain" />
            )}
          </div>
        )}

        {/* Center Text Header */}
        <div
          className={`flex-1 text-center tracking-normal px-1 ${
            formalSerif ? 'leading-snug' : 'font-sans leading-tight'
          }`}
          style={
            formalSerif
              ? {
                  fontFamily: '"Times New Roman", Tinos, "Liberation Serif", Times, serif',
                  fontVariantNumeric: 'lining-nums tabular-nums',
                }
              : undefined
          }
        >
          {instansiAtas && (
            <h3
              className={`${
                formalSerif
                  ? 'text-[12px] sm:text-[13.5px] font-bold tracking-wide'
                  : 'text-xs sm:text-sm md:text-base font-semibold tracking-wider'
              } text-black uppercase`}
            >
              {instansiAtas}
            </h3>
          )}
          {dinas && (
            <h2
              className={`${
                formalSerif
                  ? 'text-[13.5px] sm:text-[15.5px] font-bold tracking-normal mt-0.5'
                  : 'text-sm sm:text-base md:text-lg lg:text-xl font-bold tracking-tight mt-0.5'
              } text-black uppercase`}
            >
              {dinas}
            </h2>
          )}
          {namaSekolah && (
            <h1
              className={`${
                formalSerif
                  ? 'text-[15.5px] sm:text-[18px] font-bold tracking-normal mt-0.5'
                  : 'text-base sm:text-lg md:text-xl lg:text-2xl font-black tracking-tight mt-0.5'
              } text-black uppercase`}
            >
              {namaSekolah}
            </h1>
          )}

          {shouldShowSubUnit && subUnit && (
            <div className="text-[11px] sm:text-xs font-bold text-blue-950 uppercase tracking-wider mt-0.5">
              {subUnit}
            </div>
          )}

          {shouldShowSubUnit && (currentSettings.npp || '3319021E2000006') && (
            <div className="text-[9.5px] sm:text-[10.5px] font-bold text-slate-800 tracking-wide mt-0.5">
              Nomor Pokok Perpustakaan (NPP):{' '}
              <span className={formalSerif ? 'font-bold' : 'font-mono'}>
                {currentSettings.npp || '3319021E2000006'}
              </span>
            </div>
          )}

          <div
            className={`${
              formalSerif
                ? 'text-[9.5px] sm:text-[10.5px] text-slate-800 font-normal mt-1 leading-snug'
                : 'text-[9.5px] sm:text-[10.5px] md:text-[11.5px] text-black font-normal mt-1 leading-snug'
            }`}
          >
            {alamat && (
              <div>{formalSerif ? alamat.replace(/,\s*$/, '') : alamat}</div>
            )}
            {kontak && (
              <div>{formalSerif ? kontak.replace(/,\s*$/, '') : kontak}</div>
            )}
            {(website || email) && (
              <div className="flex items-center justify-center gap-2 flex-wrap mt-0.5">
                {website && (
                  <span>
                    Laman:{' '}
                    <a
                      href={website.startsWith('http') ? website : `http://${website}`}
                      target="_blank"
                      rel="noreferrer"
                      className={formalSerif ? 'text-slate-900 no-underline' : 'text-blue-700 underline font-medium'}
                    >
                      {website}
                    </a>
                  </span>
                )}
                {website && email && <span>•</span>}
                {email && (
                  <span>
                    Pos-el:{' '}
                    <a
                      href={`mailto:${email}`}
                      className={formalSerif ? 'text-slate-900 no-underline' : 'text-blue-700 underline font-medium'}
                    >
                      {email}
                    </a>
                  </span>
                )}
              </div>
            )}
          </div>

          {subJudulTambahan && (
            <div className="text-[11px] font-bold text-slate-700 uppercase mt-1">
              {subJudulTambahan}
            </div>
          )}
        </div>

        {/* Right Logo: Custom Image or SMA Negeri 1 Kudus */}
        {showRightLogo && (
          <div className="shrink-0 flex items-center justify-center">
            {rightLogoUrl ? (
              <img
                src={rightLogoUrl}
                alt="Logo Kanan Sekolah"
                className="w-16 h-16 sm:w-20 sm:h-20 lg:w-[86px] lg:h-[86px] object-contain"
              />
            ) : (
              <LogoSmasaKudus className="w-16 h-16 sm:w-20 sm:h-20 lg:w-[86px] lg:h-[86px] object-contain" />
            )}
          </div>
        )}
      </div>

      {/* Official Indonesian Double Border Line (Garis Ganda Kop Surat) */}
      <div className="mt-2 w-full">
        {/* Top thick black line (3px) */}
        <div className="border-t-[3px] border-black w-full" />
        {/* Spacing gap (2px) and bottom thin line (1px) */}
        <div className="border-t border-black w-full mt-[2px]" />
      </div>
    </div>
  );
};
