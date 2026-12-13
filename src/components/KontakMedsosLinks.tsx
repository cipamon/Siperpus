import React, { useState, useEffect } from 'react';
import { Plus, Trash2, X, Check, Loader2, ArrowUp, ArrowDown, Edit3 } from 'lucide-react';
import { Settings, SocialMediaPlatform, PublikSocialMediaItem, PublikInfoItem } from '../types';
import { db } from '../services/db';

export interface SocialPlatformMeta {
  id: SocialMediaPlatform;
  name: string;
  placeholder: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const SOCIAL_PLATFORM_LIST: SocialPlatformMeta[] = [
  {
    id: 'telepon',
    name: 'Telepon',
    placeholder: '(0291) 431368',
    bgClass: 'bg-blue-50 hover:bg-blue-100',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200/80',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    placeholder: '0895712539010',
    bgClass: 'bg-emerald-50 hover:bg-emerald-100',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200/80',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    placeholder: '@perpus_smasakudus',
    bgClass: 'bg-pink-50 hover:bg-pink-100',
    textClass: 'text-pink-700',
    borderClass: 'border-pink-200/80',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    placeholder: 'Perpustakaan SMAN 1 Kudus',
    bgClass: 'bg-blue-50 hover:bg-blue-100',
    textClass: 'text-[#1877F2]',
    borderClass: 'border-blue-200/80',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    placeholder: '@smasakudus',
    bgClass: 'bg-red-50 hover:bg-red-100',
    textClass: 'text-[#FF0000]',
    borderClass: 'border-red-200/80',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    placeholder: '@perpus_smasakudus',
    bgClass: 'bg-slate-100 hover:bg-slate-200',
    textClass: 'text-slate-900',
    borderClass: 'border-slate-300/80',
  },
  {
    id: 'twitter',
    name: 'X (Twitter)',
    placeholder: '@smasakudus',
    bgClass: 'bg-slate-100 hover:bg-slate-200',
    textClass: 'text-slate-900',
    borderClass: 'border-slate-300/80',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    placeholder: '@perpus_smasakudus',
    bgClass: 'bg-sky-50 hover:bg-sky-100',
    textClass: 'text-sky-700',
    borderClass: 'border-sky-200/80',
  },
  {
    id: 'threads',
    name: 'Threads',
    placeholder: '@perpus_smasakudus',
    bgClass: 'bg-slate-100 hover:bg-slate-200',
    textClass: 'text-slate-900',
    borderClass: 'border-slate-300/80',
  },
  {
    id: 'website',
    name: 'Website',
    placeholder: 'https://sman1kudus.sch.id',
    bgClass: 'bg-indigo-50 hover:bg-indigo-100',
    textClass: 'text-indigo-700',
    borderClass: 'border-indigo-200/80',
  },
  {
    id: 'email',
    name: 'Email',
    placeholder: 'perpus@sman1kudus.sch.id',
    bgClass: 'bg-violet-50 hover:bg-violet-100',
    textClass: 'text-violet-700',
    borderClass: 'border-violet-200/80',
  },
];

export const SOCIAL_PLATFORM_MAP: Record<SocialMediaPlatform, SocialPlatformMeta> = SOCIAL_PLATFORM_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SocialMediaPlatform, SocialPlatformMeta>
);

export const SocialBrandLogo: React.FC<{ platform: SocialMediaPlatform; className?: string }> = ({
  platform,
  className = 'w-4 h-4',
}) => {
  switch (platform) {
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            fill="#25D366"
            d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2Zm5.75 13.99c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.14.11-1.84-.11-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.23-5.01-4.43-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37.2 0 .39.01.56.01.18.01.42-.07.66.5.24.59.83 2.04.9 2.19.07.15.12.32.02.52-.1.2-.15.32-.29.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.15.2-.3.39-.25.66-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.07.12.07.72-.17 1.4Z"
          />
        </svg>
      );
    case 'telepon':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            fill="#2563EB"
            d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="ig-grad-smasa" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F58529" />
              <stop offset="50%" stopColor="#DD2A7B" />
              <stop offset="100%" stopColor="#8134AF" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#ig-grad-smasa)" />
          <circle cx="12" cy="12" r="4.3" stroke="#FFFFFF" strokeWidth="1.9" />
          <circle cx="17.2" cy="6.8" r="1.25" fill="#FFFFFF" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1877F2" />
          <path
            fill="#FFFFFF"
            d="M15.4 12.7h-2.1v7.2h-2.9v-7.2H8.9V10.1h1.5V8.5c0-2 1.1-3.3 3.3-3.3h2v2.5h-1.3c-.9 0-1.1.4-1.1 1.1v1.3h2.4l-.3 2.6Z"
          />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="4.5" width="20" height="15" rx="4.2" fill="#FF0000" />
          <path fill="#FFFFFF" d="M10 9.1v5.8l5.2-2.9L10 9.1Z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#111827" />
          <path
            fill="#FFFFFF"
            d="M15.7 6.2c.6 1.1 1.6 1.8 2.8 2v2.4a5.4 5.4 0 0 1-2.8-.9v4.5a4.5 4.5 0 1 1-4.5-4.5c.3 0 .6 0 .9.1v2.5a2 2 0 1 0 1.2 1.9V6.2h2.4Z"
          />
        </svg>
      );
    case 'twitter':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0F172A" />
          <path
            fill="#FFFFFF"
            d="M16.9 6.5h2.1l-4.6 5.3 5.4 7.2h-4.2l-3.3-4.3-3.8 4.3H6.4l4.9-5.6-5.2-6.9h4.3l3 4 3.5-4Zm-.7 11.2h1.2L9.8 7.7H8.5l7.7 10Z"
          />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#229ED9" />
          <path
            fill="#FFFFFF"
            d="M16.9 7.6 15.1 16c-.14.6-.5.75-1.01.47l-2.79-2.06-1.35 1.3c-.15.15-.27.27-.56.27l.2-2.85 5.18-4.68c.23-.2-.05-.31-.35-.11L8.02 12.37l-2.75-.86c-.6-.19-.61-.6.12-.89l10.74-4.14c.5-.18.94.12.77 1.12Z"
          />
        </svg>
      );
    case 'threads':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#111827" />
          <path
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
            d="M15.4 11.6c-.1-2-1.4-3.3-3.4-3.3-2.3 0-4 1.7-4 4.1 0 2.6 1.7 4.3 4.3 4.3 1.7 0 3.1-.7 3.8-1.9M15.4 11.6c0 1.9-1 3.1-2.5 3.1-1.1 0-1.9-.7-1.9-1.7 0-1.1.9-1.8 2.2-1.8.9 0 1.7.2 2.2.4Z"
          />
        </svg>
      );
    case 'website':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" stroke="#2563EB" strokeWidth="1.9" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9.5" stroke="#2563EB" strokeWidth="1.6" />
          <path stroke="#2563EB" strokeWidth="1.6" d="M3 9h18M3 15h18" />
        </svg>
      );
    case 'email':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2.5" y="5" width="19" height="14" rx="3" fill="#4F46E5" />
          <path
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m4.5 7.5 7.5 5.3 7.5-5.3"
          />
        </svg>
      );
  }
};

export function normalizeWaNumber(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export function buildSocialUrl(platform: SocialMediaPlatform, label: string, explicitUrl?: string): string {
  const custom = (explicitUrl || '').trim();
  if (custom) {
    if (/^(https?:|mailto:|tel:)/i.test(custom)) return custom;
    return `https://${custom}`;
  }
  const clean = (label || '').trim();
  if (!clean) return '#';
  if (/^(https?:|mailto:|tel:)/i.test(clean)) return clean;

  const handle = clean.replace(/^@+/, '');
  switch (platform) {
    case 'telepon':
      return `tel:${clean.replace(/[^0-9+]/g, '')}`;
    case 'whatsapp': {
      const wa = normalizeWaNumber(clean);
      return wa ? `https://wa.me/${wa}` : '#';
    }
    case 'instagram':
      return `https://instagram.com/${handle}`;
    case 'facebook':
      return `https://facebook.com/${handle.replace(/\s+/g, '')}`;
    case 'youtube':
      return `https://youtube.com/${clean.startsWith('@') ? clean : `@${handle}`}`;
    case 'tiktok':
      return `https://tiktok.com/@${handle}`;
    case 'twitter':
      return `https://x.com/${handle}`;
    case 'telegram':
      return `https://t.me/${handle}`;
    case 'threads':
      return `https://threads.net/@${handle}`;
    case 'email':
      return `mailto:${clean}`;
    case 'website':
      return `https://${clean}`;
  }
}

export interface ResolvedContactItem {
  id: string;
  platform: SocialMediaPlatform;
  label: string;
  href: string;
  platformName: string;
}

export function resolveContactAndSocials(settings: Settings): {
  phones: ResolvedContactItem[];
  socials: ResolvedContactItem[];
} {
  const phones: ResolvedContactItem[] = [];
  const socials: ResolvedContactItem[] = [];
  const seenKey = new Set<string>();

  const pushItem = (platform: SocialMediaPlatform, labelRaw?: string, urlRaw?: string, customId?: string) => {
    const label = String(labelRaw || '').trim();
    if (!label || label === '-') return;
    const key = `${platform}:${label.toLowerCase()}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);

    const item: ResolvedContactItem = {
      id: customId || key,
      platform,
      label,
      href: buildSocialUrl(platform, label, urlRaw),
      platformName: SOCIAL_PLATFORM_MAP[platform]?.name || platform,
    };
    if (platform === 'telepon' || platform === 'whatsapp') {
      phones.push(item);
    } else {
      socials.push(item);
    }
  };

  // Primary phone & WhatsApp
  pushItem('telepon', settings.publikTelepon || settings.telepon);
  pushItem('whatsapp', settings.publikWhatsappHelpdesk);

  // Primary built-in social media fields
  pushItem('instagram', settings.publikInstagram);
  pushItem('facebook', settings.publikFacebook);
  pushItem('youtube', settings.publikYoutube);
  pushItem('tiktok', settings.publikTiktok);
  pushItem('twitter', settings.publikTwitter);
  pushItem('telegram', settings.publikTelegram);
  pushItem('email', settings.email);
  pushItem('website', settings.website);

  // Additional custom social media entries
  if (Array.isArray(settings.publikMedsosList)) {
    for (const m of settings.publikMedsosList) {
      if (m && m.platform && m.label) {
        pushItem(m.platform, m.label, m.url, m.id);
      }
    }
  }

  return { phones, socials };
}

export const DEFAULT_TATA_TERTIB_ITEMS: PublikInfoItem[] = [
  {
    id: 'rule-1',
    judul: 'Keanggotaan & Akses',
    isi: 'Semua siswa, guru, dan tenaga kependidikan SMASA Kudus secara otomatis memiliki hak akses peminjaman koleksi.',
  },
  {
    id: 'rule-2',
    judul: 'Ketentuan Peminjaman',
    isi: 'Peminjaman mandiri maksimal 3 eksemplar buku selama 7 hari kalender dan dapat diperpanjang 1 kali secara mandiri.',
  },
  {
    id: 'rule-3',
    judul: 'Ketertiban & Kebersihan',
    isi: 'Wajib menjaga ketertiban, kebersihan, dan kesopanan saat berkunjung ke ruangan perpustakaan.',
  },
  {
    id: 'rule-4',
    judul: 'Keterlambatan & Penggantian',
    isi: 'Keterlambatan pengembalian buku dikenakan denda sesuai ketentuan sekolah. Buku rusak atau hilang wajib diperbaiki atau diganti judul yang sama.',
  },
];

export function resolveTataTertibItems(settings: Settings): PublikInfoItem[] {
  if (Array.isArray(settings.publikTataTertibItems)) {
    return settings.publikTataTertibItems.filter((item) => item && (item.judul.trim() || item.isi.trim()));
  }
  if (Array.isArray(settings.publikTataTertib) && settings.publikTataTertib.length > 0) {
    return settings.publikTataTertib
      .filter((r) => String(r || '').trim().length > 0)
      .map((isi, idx) => ({
        id: `legacy-rule-${idx + 1}`,
        judul: DEFAULT_TATA_TERTIB_ITEMS[idx]?.judul || `Ketentuan Layanan ${idx + 1}`,
        isi,
      }));
  }
  return DEFAULT_TATA_TERTIB_ITEMS;
}

export const KontakMedsosDisplay: React.FC<{
  settings: Settings;
  variant: 'beranda' | 'profil' | 'profil-bar';
}> = ({ settings, variant }) => {
  const { phones, socials } = resolveContactAndSocials(settings);

  if (variant === 'beranda') {
    return (
      <div className="space-y-2 min-w-0 flex-1">
        <div className="text-[11px] font-bold text-[#7C3AED]">Helpdesk, Telepon &amp; Media Sosial</div>

        {/* Telepon & WhatsApp row */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          {phones.length > 0 ? (
            phones.map((item) => (
              <a
                key={item.id}
                href={item.href}
                target={item.platform === 'whatsapp' ? '_blank' : undefined}
                rel={item.platform === 'whatsapp' ? 'noreferrer' : undefined}
                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-extrabold text-slate-900 hover:text-[#2563EB] transition-colors"
                title={`${item.platformName}: ${item.label}`}
              >
                <SocialBrandLogo platform={item.platform} className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">{item.label}</span>
              </a>
            ))
          ) : (
            <span className="text-xs text-slate-500">Kontak belum diatur</span>
          )}
        </div>

        {/* Social Media Logos & Handles */}
        {socials.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {socials.map((item) => (
              <a
                key={item.id}
                href={item.href}
                target={item.platform === 'email' ? undefined : '_blank'}
                rel={item.platform === 'email' ? undefined : 'noreferrer'}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/90 hover:bg-white border border-violet-200/70 hover:border-violet-300 text-[11px] font-semibold text-slate-700 hover:text-slate-950 transition-all shadow-2xs max-w-full"
                title={`${item.platformName}: ${item.label}`}
              >
                <SocialBrandLogo platform={item.platform} className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[140px]">{item.label}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'profil-bar') {
    return (
      <div className="flex flex-wrap items-center gap-2 mt-2">
        {phones.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target={item.platform === 'whatsapp' ? '_blank' : undefined}
            rel={item.platform === 'whatsapp' ? 'noreferrer' : undefined}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-xs font-bold text-slate-800 hover:text-blue-700 transition-colors"
            title={`${item.platformName}: ${item.label}`}
          >
            <SocialBrandLogo platform={item.platform} className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums">{item.label}</span>
          </a>
        ))}

        {socials.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target={item.platform === 'email' ? undefined : '_blank'}
            rel={item.platform === 'email' ? undefined : 'noreferrer'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-xs font-medium text-slate-700 hover:text-slate-950 transition-colors"
            title={`${item.platformName}: ${item.label}`}
          >
            <SocialBrandLogo platform={item.platform} className="w-3.5 h-3.5 shrink-0" />
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    );
  }

  // variant === 'profil' (Informasi & Profil Perpustakaan card)
  return (
    <div className="space-y-2.5 mt-1.5">
      {/* Telepon & WhatsApp */}
      <div className="space-y-1.5">
        {phones.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target={item.platform === 'whatsapp' ? '_blank' : undefined}
            rel={item.platform === 'whatsapp' ? 'noreferrer' : undefined}
            className="flex items-center gap-2 text-xs font-extrabold text-slate-900 hover:text-blue-700 transition-colors"
          >
            <SocialBrandLogo platform={item.platform} className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold text-slate-500 shrink-0">{item.platformName}:</span>
            <span className="tabular-nums truncate">{item.label}</span>
          </a>
        ))}
      </div>

      {/* Social Media Chips with Official Logos */}
      {socials.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/70">
          {socials.map((item) => (
            <a
              key={item.id}
              href={item.href}
              target={item.platform === 'email' ? undefined : '_blank'}
              rel={item.platform === 'email' ? undefined : 'noreferrer'}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-[11px] font-semibold text-slate-700 hover:text-slate-950 transition-all max-w-full"
              title={`${item.platformName}: ${item.label}`}
            >
              <SocialBrandLogo platform={item.platform} className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[150px]">{item.label}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

interface InformasiKontakEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: Settings;
}

export const InformasiKontakEditorModal: React.FC<InformasiKontakEditorModalProps> = ({
  isOpen,
  onClose,
  settings,
}) => {
  const [activeTab, setActiveTab] = useState<'kontak' | 'tatatertib' | 'tambahan'>('kontak');
  const [saving, setSaving] = useState(false);

  // Contacts & Social Media state
  const [telepon, setTelepon] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [instagram, setInstagram] = useState('');
  const [facebook, setFacebook] = useState('');
  const [youtube, setYoutube] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [extraSocials, setExtraSocials] = useState<PublikSocialMediaItem[]>([]);
  const [sambutan, setSambutan] = useState('');
  const [jamLayanan, setJamLayanan] = useState('');
  const [jamDetail, setJamDetail] = useState('');

  // Dynamic Rules & Additional Information state
  const [rules, setRules] = useState<PublikInfoItem[]>([]);
  const [extraInfos, setExtraInfos] = useState<PublikInfoItem[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setTelepon(settings.publikTelepon || settings.telepon || '');
    setWhatsapp(settings.publikWhatsappHelpdesk || '');
    setInstagram(settings.publikInstagram || '');
    setFacebook(settings.publikFacebook || '');
    setYoutube(settings.publikYoutube || '');
    setTiktok(settings.publikTiktok || '');
    setTwitter(settings.publikTwitter || '');
    setTelegram(settings.publikTelegram || '');
    setEmail(settings.email || '');
    setWebsite(settings.website || '');
    setExtraSocials(Array.isArray(settings.publikMedsosList) ? [...settings.publikMedsosList] : []);
    setSambutan(settings.publikSambutan || '');
    setJamLayanan(settings.publikJamLayanan || '');
    setJamDetail(settings.publikJamLayananDetail || '');
    setRules(resolveTataTertibItems(settings).map((r) => ({ ...r })));
    setExtraInfos(
      Array.isArray(settings.publikInformasiTambahan)
        ? settings.publikInformasiTambahan.map((i) => ({ ...i }))
        : []
    );
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanedRules = rules.filter((r) => r.judul.trim() || r.isi.trim());
      const cleanedExtras = extraInfos.filter((i) => i.judul.trim() || i.isi.trim());
      const cleanedMedsos = extraSocials.filter((m) => m.label.trim());

      await db.updateSettings({
        telepon: telepon.trim(),
        publikTelepon: telepon.trim(),
        publikWhatsappHelpdesk: whatsapp.trim(),
        publikInstagram: instagram.trim(),
        publikFacebook: facebook.trim(),
        publikYoutube: youtube.trim(),
        publikTiktok: tiktok.trim(),
        publikTwitter: twitter.trim(),
        publikTelegram: telegram.trim(),
        email: email.trim(),
        website: website.trim(),
        publikMedsosList: cleanedMedsos,
        publikSambutan: sambutan.trim(),
        publikJamLayanan: jamLayanan.trim(),
        publikJamLayananDetail: jamDetail.trim(),
        publikTataTertibItems: cleanedRules,
        publikTataTertib: cleanedRules.map((r) => r.isi),
        publikInformasiTambahan: cleanedExtras,
        _settingsUpdatedAt: Date.now(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const moveItem = <T,>(list: T[], idx: number, dir: -1 | 1): T[] => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return list;
    const copy = [...list];
    const [picked] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, picked);
    return copy;
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-3xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0F172A] px-5 sm:px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-300 flex items-center justify-center shrink-0">
              <Edit3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-white truncate">
                Kelola Informasi, Kontak &amp; Media Sosial
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Tambah, ubah, atau kurangi kontak, logo medsos, tata tertib, dan informasi perpustakaan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 sm:px-6 pt-3 pb-2 border-b border-slate-200 bg-slate-50/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('kontak')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'kontak'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Telepon &amp; Media Sosial
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tatatertib')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tatatertib'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Tata Tertib ({rules.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tambahan')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tambahan'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Informasi Tambahan ({extraInfos.length})
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {activeTab === 'kontak' && (
            <div className="space-y-5">
              {/* Jam & Sambutan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jam Operasional</label>
                  <input
                    type="text"
                    value={jamLayanan}
                    onChange={(e) => setJamLayanan(e.target.value)}
                    placeholder="Senin - Kamis (07.00 - 15.30 WIB)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Keterangan Hari Libur / Detail</label>
                  <input
                    type="text"
                    value={jamDetail}
                    onChange={(e) => setJamDetail(e.target.value)}
                    placeholder="Sabtu, Minggu & Hari Libur Nasional: Tutup"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Sambutan Kepala Perpustakaan</label>
                  <textarea
                    rows={2}
                    value={sambutan}
                    onChange={(e) => setSambutan(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 resize-none"
                  />
                </div>
              </div>

              {/* Telepon & Medsos Utama */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="font-bold text-slate-900 text-xs">Telepon, WhatsApp &amp; Media Sosial Resmi</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { platform: 'telepon' as SocialMediaPlatform, label: 'Nomor Telepon', value: telepon, set: setTelepon, placeholder: '(0291) 431368' },
                    { platform: 'whatsapp' as SocialMediaPlatform, label: 'WhatsApp Helpdesk', value: whatsapp, set: setWhatsapp, placeholder: '0895712539010' },
                    { platform: 'instagram' as SocialMediaPlatform, label: 'Instagram', value: instagram, set: setInstagram, placeholder: '@perpus_smasakudus' },
                    { platform: 'facebook' as SocialMediaPlatform, label: 'Facebook', value: facebook, set: setFacebook, placeholder: 'Perpustakaan SMAN 1 Kudus' },
                    { platform: 'youtube' as SocialMediaPlatform, label: 'YouTube', value: youtube, set: setYoutube, placeholder: '@smasakudus' },
                    { platform: 'tiktok' as SocialMediaPlatform, label: 'TikTok', value: tiktok, set: setTiktok, placeholder: '@perpus_smasakudus' },
                    { platform: 'twitter' as SocialMediaPlatform, label: 'X (Twitter)', value: twitter, set: setTwitter, placeholder: '@smasakudus' },
                    { platform: 'telegram' as SocialMediaPlatform, label: 'Telegram', value: telegram, set: setTelegram, placeholder: '@perpus_smasakudus' },
                    { platform: 'email' as SocialMediaPlatform, label: 'Email', value: email, set: setEmail, placeholder: 'perpus@sman1kudus.sch.id' },
                    { platform: 'website' as SocialMediaPlatform, label: 'Website', value: website, set: setWebsite, placeholder: 'https://sman1kudus.sch.id' },
                  ].map((field) => (
                    <div key={field.platform}>
                      <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                        <SocialBrandLogo platform={field.platform} className="w-4 h-4 shrink-0" />
                        <span>{field.label}</span>
                      </label>
                      <input
                        type="text"
                        value={field.value}
                        onChange={(e) => field.set(e.target.value)}
                        placeholder={field.placeholder}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Dynamic Extra Social Media List */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">Akun Medsos / Kontak Lainnya</div>
                    <p className="text-[11px] text-slate-500">Tambahkan akun tambahan (misal Threads, saluran YouTube lain, atau kontak petugas)</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setExtraSocials((prev) => [
                        ...prev,
                        { id: `medsos-${Date.now()}`, platform: 'instagram', label: '', url: '' },
                      ])
                    }
                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Akun</span>
                  </button>
                </div>

                {extraSocials.map((item, idx) => (
                  <div key={item.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <SocialBrandLogo platform={item.platform} className="w-4 h-4 shrink-0" />
                      <select
                        value={item.platform}
                        onChange={(e) =>
                          setExtraSocials((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, platform: e.target.value as SocialMediaPlatform } : m
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      >
                        {SOCIAL_PLATFORM_LIST.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) =>
                          setExtraSocials((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, label: e.target.value } : m))
                          )
                        }
                        placeholder="Nama akun / nomor"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={item.url || ''}
                        onChange={(e) =>
                          setExtraSocials((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, url: e.target.value } : m))
                          )
                        }
                        placeholder="Tautan URL (opsional)"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setExtraSocials((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Hapus akun"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'tatatertib' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">Daftar Tata Tertib &amp; Peraturan</div>
                  <p className="text-[11px] text-slate-500">
                    Anda bebas menambah poin baru, mengubah judul/isi, atau mengurangi poin yang tidak diperlukan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRules((prev) => [
                      ...prev,
                      {
                        id: `rule-${Date.now()}`,
                        judul: `Ketentuan Layanan ${prev.length + 1}`,
                        isi: '',
                      },
                    ])
                  }
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Poin</span>
                </button>
              </div>

              {rules.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 text-slate-500">
                  Belum ada poin tata tertib. Klik <strong>Tambah Poin</strong> untuk menambahkan.
                </div>
              ) : (
                <div className="space-y-3">
                  {rules.map((rule, idx) => (
                    <div key={rule.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-blue-700">Poin #{idx + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => setRules((prev) => moveItem(prev, idx, -1))}
                            className="p-1 rounded-lg hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                            title="Geser ke atas"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === rules.length - 1}
                            onClick={() => setRules((prev) => moveItem(prev, idx, 1))}
                            className="p-1 rounded-lg hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                            title="Geser ke bawah"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                            className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Hapus poin ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={rule.judul}
                        onChange={(e) =>
                          setRules((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, judul: e.target.value } : r))
                          )
                        }
                        placeholder="Judul poin (misal: Ketentuan Peminjaman)"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                      />
                      <textarea
                        rows={2}
                        value={rule.isi}
                        onChange={(e) =>
                          setRules((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, isi: e.target.value } : r))
                          )
                        }
                        placeholder="Isi ketentuan atau aturan perpustakaan..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 resize-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'tambahan' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">Informasi Tambahan Perpustakaan</div>
                  <p className="text-[11px] text-slate-500">
                    Tambahkan blok informasi lain (misal: Visi &amp; Misi, Alur Bebas Pustaka, Layanan Referensi, Lokasi Ruang) atau hapus kapan saja.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setExtraInfos((prev) => [
                      ...prev,
                      { id: `info-${Date.now()}`, judul: '', isi: '' },
                    ])
                  }
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Informasi</span>
                </button>
              </div>

              {extraInfos.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 text-slate-500">
                  Belum ada informasi tambahan. Klik <strong>Tambah Informasi</strong> untuk menambahkan kartu informasi baru.
                </div>
              ) : (
                <div className="space-y-3">
                  {extraInfos.map((info, idx) => (
                    <div key={info.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-blue-700">Informasi #{idx + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => setExtraInfos((prev) => moveItem(prev, idx, -1))}
                            className="p-1 rounded-lg hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === extraInfos.length - 1}
                            onClick={() => setExtraInfos((prev) => moveItem(prev, idx, 1))}
                            className="p-1 rounded-lg hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtraInfos((prev) => prev.filter((_, i) => i !== idx))}
                            className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={info.judul}
                        onChange={(e) =>
                          setExtraInfos((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, judul: e.target.value } : item))
                          )
                        }
                        placeholder="Judul informasi (misal: Layanan Surat Bebas Pustaka)"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                      />
                      <textarea
                        rows={2}
                        value={info.isi}
                        onChange={(e) =>
                          setExtraInfos((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, isi: e.target.value } : item))
                          )
                        }
                        placeholder="Tulis uraian informasi di sini..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 resize-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
