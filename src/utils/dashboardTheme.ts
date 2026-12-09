export type DashboardThemeId =
  | 'cobalt-flow'
  | 'emerald-mint'
  | 'royal-violet'
  | 'sunset-coral'
  | 'ocean-teal'
  | 'midnight-3d';

export interface DashboardThemePreset {
  id: DashboardThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatches: [string, string, string, string];
  primary: string;
  primaryHover: string;
  primarySoftBg: string;
  primarySoftText: string;
  primaryBorder: string;
  gradientHero: string;
  canvasStyle: string;
  sidebarBg: string;
  sidebarBorder: string;
  sidebarText: string;
  sidebarMuted: string;
  sidebarHoverBg: string;
  sidebarActiveBg: string;
  sidebarActiveText: string;
  sidebarActiveShadow: string;
  topbarBg: string;
  topbarBorder: string;
  cardBg: string;
  cardBorder: string;
  cardLip: string;
  cardShadow: string;
  cardHoverShadow: string;
  surfaceSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  gridStroke: string;
  chartPalette: [string, string, string, string, string, string];
  kpiOrbs: [
    { bg: string; shadow: string },
    { bg: string; shadow: string },
    { bg: string; shadow: string },
    { bg: string; shadow: string }
  ];
  kanbanTints: [string, string, string, string];
}

export const DASHBOARD_THEMES: DashboardThemePreset[] = [
  {
    id: 'cobalt-flow',
    name: 'Cobalt Flow 3D',
    subtitle: 'Biru modern cerah dengan kartu 3D lembut',
    isDark: false,
    swatches: ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6'],
    primary: '#2563EB',
    primaryHover: '#1D4ED8',
    primarySoftBg: '#EFF6FF',
    primarySoftText: '#1D4ED8',
    primaryBorder: '#BFDBFE',
    gradientHero: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 55%, #3B82F6 100%)',
    canvasStyle:
      'radial-gradient(circle at 6% 4%, rgba(59, 130, 246, 0.14), transparent 36%), radial-gradient(circle at 96% 12%, rgba(99, 102, 241, 0.12), transparent 34%), radial-gradient(circle at 92% 96%, rgba(16, 185, 129, 0.10), transparent 36%), #F3F7FE',
    sidebarBg: 'rgba(255, 255, 255, 0.92)',
    sidebarBorder: '#E2EAF8',
    sidebarText: '#334155',
    sidebarMuted: '#64748B',
    sidebarHoverBg: '#F1F5FE',
    sidebarActiveBg: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
    sidebarActiveText: '#1D4ED8',
    sidebarActiveShadow: '0 6px 14px -6px rgba(37, 99, 235, 0.35), inset 0 1px 0 rgba(255,255,255,0.9)',
    topbarBg: 'rgba(255, 255, 255, 0.88)',
    topbarBorder: '#E2EAF8',
    cardBg: '#FFFFFF',
    cardBorder: '#E4ECF8',
    cardLip: '#D6E2F5',
    cardShadow: '0 10px 26px -10px rgba(37, 99, 235, 0.14), 0 3px 0 0 #DCE6F7, inset 0 1px 0 rgba(255,255,255,0.95)',
    cardHoverShadow: '0 16px 32px -12px rgba(37, 99, 235, 0.22), 0 4px 0 0 #CAD9F4, inset 0 1px 0 rgba(255,255,255,1)',
    surfaceSubtle: '#F6F9FF',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridStroke: '#E6EEF9',
    chartPalette: ['#2563EB', '#60A5FA', '#10B981', '#F59E0B', '#8B5CF6', '#94A3B8'],
    kpiOrbs: [
      { bg: 'linear-gradient(145deg, #60A5FA 0%, #2563EB 58%, #1D4ED8 100%)', shadow: '0 10px 20px -6px rgba(37, 99, 235, 0.55)' },
      { bg: 'linear-gradient(145deg, #34D399 0%, #10B981 58%, #059669 100%)', shadow: '0 10px 20px -6px rgba(16, 185, 129, 0.55)' },
      { bg: 'linear-gradient(145deg, #FBBF24 0%, #F59E0B 58%, #D97706 100%)', shadow: '0 10px 20px -6px rgba(245, 158, 11, 0.55)' },
      { bg: 'linear-gradient(145deg, #A78BFA 0%, #8B5CF6 58%, #7C3AED 100%)', shadow: '0 10px 20px -6px rgba(139, 92, 246, 0.55)' },
    ],
    kanbanTints: ['#F4F7FC', '#EFF6FF', '#FEF9EC', '#ECFDF5'],
  },
  {
    id: 'emerald-mint',
    name: 'Emerald Mint 3D',
    subtitle: 'Hijau zamrud segar, bersih & menenangkan',
    isDark: false,
    swatches: ['#059669', '#0EA5E9', '#F59E0B', '#6366F1'],
    primary: '#059669',
    primaryHover: '#047857',
    primarySoftBg: '#ECFDF5',
    primarySoftText: '#047857',
    primaryBorder: '#A7F3D0',
    gradientHero: 'linear-gradient(135deg, #059669 0%, #0D9488 55%, #10B981 100%)',
    canvasStyle:
      'radial-gradient(circle at 8% 6%, rgba(16, 185, 129, 0.14), transparent 36%), radial-gradient(circle at 95% 10%, rgba(14, 165, 233, 0.11), transparent 34%), radial-gradient(circle at 90% 96%, rgba(245, 158, 11, 0.09), transparent 34%), #F0FBF6',
    sidebarBg: 'rgba(255, 255, 255, 0.93)',
    sidebarBorder: '#D8F1E6',
    sidebarText: '#334155',
    sidebarMuted: '#64748B',
    sidebarHoverBg: '#ECFDF5',
    sidebarActiveBg: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)',
    sidebarActiveText: '#047857',
    sidebarActiveShadow: '0 6px 14px -6px rgba(5, 150, 105, 0.32), inset 0 1px 0 rgba(255,255,255,0.9)',
    topbarBg: 'rgba(255, 255, 255, 0.88)',
    topbarBorder: '#D8F1E6',
    cardBg: '#FFFFFF',
    cardBorder: '#DDF3E9',
    cardLip: '#C7EBD9',
    cardShadow: '0 10px 26px -10px rgba(5, 150, 105, 0.14), 0 3px 0 0 #CBEBD9, inset 0 1px 0 rgba(255,255,255,0.95)',
    cardHoverShadow: '0 16px 32px -12px rgba(5, 150, 105, 0.22), 0 4px 0 0 #B3E4CA, inset 0 1px 0 rgba(255,255,255,1)',
    surfaceSubtle: '#F3FCF7',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridStroke: '#E0F2EA',
    chartPalette: ['#059669', '#34D399', '#0EA5E9', '#F59E0B', '#6366F1', '#94A3B8'],
    kpiOrbs: [
      { bg: 'linear-gradient(145deg, #34D399 0%, #059669 58%, #047857 100%)', shadow: '0 10px 20px -6px rgba(5, 150, 105, 0.55)' },
      { bg: 'linear-gradient(145deg, #38BDF8 0%, #0284C7 58%, #0369A1 100%)', shadow: '0 10px 20px -6px rgba(2, 132, 199, 0.52)' },
      { bg: 'linear-gradient(145deg, #FBBF24 0%, #F59E0B 58%, #D97706 100%)', shadow: '0 10px 20px -6px rgba(245, 158, 11, 0.52)' },
      { bg: 'linear-gradient(145deg, #818CF8 0%, #6366F1 58%, #4F46E5 100%)', shadow: '0 10px 20px -6px rgba(99, 102, 241, 0.52)' },
    ],
    kanbanTints: ['#F3F8F6', '#ECFEFF', '#FEF9EC', '#ECFDF5'],
  },
  {
    id: 'royal-violet',
    name: 'Royal Violet 3D',
    subtitle: 'Ungu studio kreatif dengan aksen pastel tajam',
    isDark: false,
    swatches: ['#7C3AED', '#06B6D4', '#F43F5E', '#10B981'],
    primary: '#7C3AED',
    primaryHover: '#6D28D9',
    primarySoftBg: '#F5F3FF',
    primarySoftText: '#6D28D9',
    primaryBorder: '#DDD6FE',
    gradientHero: 'linear-gradient(135deg, #7C3AED 0%, #6366F1 55%, #9333EA 100%)',
    canvasStyle:
      'radial-gradient(circle at 6% 4%, rgba(124, 58, 237, 0.14), transparent 36%), radial-gradient(circle at 96% 12%, rgba(236, 72, 153, 0.10), transparent 34%), radial-gradient(circle at 90% 96%, rgba(6, 182, 212, 0.10), transparent 35%), #F7F4FF',
    sidebarBg: 'rgba(255, 255, 255, 0.93)',
    sidebarBorder: '#E9E2FA',
    sidebarText: '#334155',
    sidebarMuted: '#64748B',
    sidebarHoverBg: '#F5F3FF',
    sidebarActiveBg: 'linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)',
    sidebarActiveText: '#6D28D9',
    sidebarActiveShadow: '0 6px 14px -6px rgba(124, 58, 237, 0.34), inset 0 1px 0 rgba(255,255,255,0.9)',
    topbarBg: 'rgba(255, 255, 255, 0.88)',
    topbarBorder: '#E9E2FA',
    cardBg: '#FFFFFF',
    cardBorder: '#EAE3FA',
    cardLip: '#DDD2F7',
    cardShadow: '0 10px 26px -10px rgba(124, 58, 237, 0.14), 0 3px 0 0 #E0D5F8, inset 0 1px 0 rgba(255,255,255,0.95)',
    cardHoverShadow: '0 16px 32px -12px rgba(124, 58, 237, 0.22), 0 4px 0 0 #CFC0F5, inset 0 1px 0 rgba(255,255,255,1)',
    surfaceSubtle: '#FAF7FF',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridStroke: '#EDE8FA',
    chartPalette: ['#7C3AED', '#A78BFA', '#06B6D4', '#F43F5E', '#10B981', '#94A3B8'],
    kpiOrbs: [
      { bg: 'linear-gradient(145deg, #A78BFA 0%, #7C3AED 58%, #6D28D9 100%)', shadow: '0 10px 20px -6px rgba(124, 58, 237, 0.55)' },
      { bg: 'linear-gradient(145deg, #22D3EE 0%, #06B6D4 58%, #0891B2 100%)', shadow: '0 10px 20px -6px rgba(6, 182, 212, 0.52)' },
      { bg: 'linear-gradient(145deg, #FB7185 0%, #F43F5E 58%, #E11D48 100%)', shadow: '0 10px 20px -6px rgba(244, 63, 94, 0.52)' },
      { bg: 'linear-gradient(145deg, #34D399 0%, #10B981 58%, #059669 100%)', shadow: '0 10px 20px -6px rgba(16, 185, 129, 0.52)' },
    ],
    kanbanTints: ['#F6F4FB', '#F0F9FF', '#FFF1F2', '#ECFDF5'],
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral 3D',
    subtitle: 'Oranye koral hangat, enerjik & berkarakter',
    isDark: false,
    swatches: ['#EA580C', '#EC4899', '#0D9488', '#2563EB'],
    primary: '#EA580C',
    primaryHover: '#C2410C',
    primarySoftBg: '#FFF7ED',
    primarySoftText: '#C2410C',
    primaryBorder: '#FED7AA',
    gradientHero: 'linear-gradient(135deg, #EA580C 0%, #F97316 50%, #EC4899 100%)',
    canvasStyle:
      'radial-gradient(circle at 8% 4%, rgba(249, 115, 22, 0.14), transparent 36%), radial-gradient(circle at 95% 12%, rgba(236, 72, 153, 0.11), transparent 35%), radial-gradient(circle at 90% 96%, rgba(13, 148, 136, 0.10), transparent 36%), #FFF8F4',
    sidebarBg: 'rgba(255, 255, 255, 0.94)',
    sidebarBorder: '#F7E3D7',
    sidebarText: '#334155',
    sidebarMuted: '#64748B',
    sidebarHoverBg: '#FFF7ED',
    sidebarActiveBg: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)',
    sidebarActiveText: '#C2410C',
    sidebarActiveShadow: '0 6px 14px -6px rgba(234, 88, 12, 0.32), inset 0 1px 0 rgba(255,255,255,0.9)',
    topbarBg: 'rgba(255, 255, 255, 0.89)',
    topbarBorder: '#F7E3D7',
    cardBg: '#FFFFFF',
    cardBorder: '#F6E5DA',
    cardLip: '#F0D5C4',
    cardShadow: '0 10px 26px -10px rgba(234, 88, 12, 0.14), 0 3px 0 0 #F1D8C8, inset 0 1px 0 rgba(255,255,255,0.95)',
    cardHoverShadow: '0 16px 32px -12px rgba(234, 88, 12, 0.22), 0 4px 0 0 #EBC6AE, inset 0 1px 0 rgba(255,255,255,1)',
    surfaceSubtle: '#FFF9F5',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridStroke: '#F7EAE1',
    chartPalette: ['#EA580C', '#FB923C', '#EC4899', '#0D9488', '#2563EB', '#94A3B8'],
    kpiOrbs: [
      { bg: 'linear-gradient(145deg, #FB923C 0%, #EA580C 58%, #C2410C 100%)', shadow: '0 10px 20px -6px rgba(234, 88, 12, 0.55)' },
      { bg: 'linear-gradient(145deg, #2DD4BF 0%, #0D9488 58%, #0F766E 100%)', shadow: '0 10px 20px -6px rgba(13, 148, 136, 0.52)' },
      { bg: 'linear-gradient(145deg, #F472B6 0%, #EC4899 58%, #DB2777 100%)', shadow: '0 10px 20px -6px rgba(236, 72, 153, 0.52)' },
      { bg: 'linear-gradient(145deg, #60A5FA 0%, #2563EB 58%, #1D4ED8 100%)', shadow: '0 10px 20px -6px rgba(37, 99, 235, 0.52)' },
    ],
    kanbanTints: ['#FAF5F2', '#FFF7ED', '#FDF2F8', '#F0FDFA'],
  },
  {
    id: 'ocean-teal',
    name: 'Ocean Teal 3D',
    subtitle: 'Biru laut & sian jernih bergaya modern',
    isDark: false,
    swatches: ['#0284C7', '#0D9488', '#8B5CF6', '#F59E0B'],
    primary: '#0284C7',
    primaryHover: '#0369A1',
    primarySoftBg: '#F0F9FF',
    primarySoftText: '#0369A1',
    primaryBorder: '#BAE6FD',
    gradientHero: 'linear-gradient(135deg, #0284C7 0%, #06B6D4 55%, #0D9488 100%)',
    canvasStyle:
      'radial-gradient(circle at 6% 4%, rgba(2, 132, 199, 0.14), transparent 36%), radial-gradient(circle at 96% 10%, rgba(13, 148, 136, 0.12), transparent 34%), radial-gradient(circle at 90% 96%, rgba(139, 92, 246, 0.10), transparent 36%), #F0F9FC',
    sidebarBg: 'rgba(255, 255, 255, 0.93)',
    sidebarBorder: '#D8EDF7',
    sidebarText: '#334155',
    sidebarMuted: '#64748B',
    sidebarHoverBg: '#F0F9FF',
    sidebarActiveBg: 'linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 100%)',
    sidebarActiveText: '#0369A1',
    sidebarActiveShadow: '0 6px 14px -6px rgba(2, 132, 199, 0.34), inset 0 1px 0 rgba(255,255,255,0.9)',
    topbarBg: 'rgba(255, 255, 255, 0.88)',
    topbarBorder: '#D8EDF7',
    cardBg: '#FFFFFF',
    cardBorder: '#DCEFF7',
    cardLip: '#C7E4F2',
    cardShadow: '0 10px 26px -10px rgba(2, 132, 199, 0.14), 0 3px 0 0 #CBE6F3, inset 0 1px 0 rgba(255,255,255,0.95)',
    cardHoverShadow: '0 16px 32px -12px rgba(2, 132, 199, 0.22), 0 4px 0 0 #B3DAEE, inset 0 1px 0 rgba(255,255,255,1)',
    surfaceSubtle: '#F3FAFD',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridStroke: '#E1F0F7',
    chartPalette: ['#0284C7', '#22D3EE', '#0D9488', '#F59E0B', '#8B5CF6', '#94A3B8'],
    kpiOrbs: [
      { bg: 'linear-gradient(145deg, #38BDF8 0%, #0284C7 58%, #0369A1 100%)', shadow: '0 10px 20px -6px rgba(2, 132, 199, 0.55)' },
      { bg: 'linear-gradient(145deg, #2DD4BF 0%, #0D9488 58%, #0F766E 100%)', shadow: '0 10px 20px -6px rgba(13, 148, 136, 0.52)' },
      { bg: 'linear-gradient(145deg, #FBBF24 0%, #F59E0B 58%, #D97706 100%)', shadow: '0 10px 20px -6px rgba(245, 158, 11, 0.52)' },
      { bg: 'linear-gradient(145deg, #A78BFA 0%, #8B5CF6 58%, #7C3AED 100%)', shadow: '0 10px 20px -6px rgba(139, 92, 246, 0.52)' },
    ],
    kanbanTints: ['#F3F8FB', '#F0F9FF', '#FEF9EC', '#F0FDFA'],
  },
  {
    id: 'midnight-3d',
    name: 'Midnight Glass 3D',
    subtitle: 'Mode gelap elegan dengan elevasi 3D bercahaya',
    isDark: true,
    swatches: ['#6366F1', '#38BDF8', '#10B981', '#F59E0B'],
    primary: '#6366F1',
    primaryHover: '#4F46E5',
    primarySoftBg: 'rgba(99, 102, 241, 0.18)',
    primarySoftText: '#A5B4FC',
    primaryBorder: 'rgba(129, 140, 248, 0.35)',
    gradientHero: 'linear-gradient(135deg, #4F46E5 0%, #2563EB 55%, #0EA5E9 100%)',
    canvasStyle:
      'radial-gradient(circle at 8% 4%, rgba(99, 102, 241, 0.22), transparent 36%), radial-gradient(circle at 96% 14%, rgba(14, 165, 233, 0.16), transparent 36%), radial-gradient(circle at 90% 96%, rgba(16, 185, 129, 0.14), transparent 36%), #0B1120',
    sidebarBg: 'rgba(15, 23, 42, 0.94)',
    sidebarBorder: '#1E293B',
    sidebarText: '#CBD5E1',
    sidebarMuted: '#94A3B8',
    sidebarHoverBg: 'rgba(30, 41, 59, 0.85)',
    sidebarActiveBg: 'linear-gradient(135deg, rgba(99, 102, 241, 0.28) 0%, rgba(56, 189, 248, 0.18) 100%)',
    sidebarActiveText: '#E0E7FF',
    sidebarActiveShadow: '0 8px 18px -6px rgba(99, 102, 241, 0.45), inset 0 1px 0 rgba(255,255,255,0.14)',
    topbarBg: 'rgba(15, 23, 42, 0.88)',
    topbarBorder: '#1E293B',
    cardBg: '#131C31',
    cardBorder: '#24324D',
    cardLip: '#090F1D',
    cardShadow: '0 14px 30px -10px rgba(2, 6, 23, 0.72), 0 3px 0 0 #090F1D, inset 0 1px 0 rgba(255,255,255,0.08)',
    cardHoverShadow: '0 20px 38px -10px rgba(2, 6, 23, 0.85), 0 4px 0 0 #060A14, inset 0 1px 0 rgba(255,255,255,0.14)',
    surfaceSubtle: '#1A2540',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    gridStroke: '#24324D',
    chartPalette: ['#6366F1', '#38BDF8', '#10B981', '#F59E0B', '#A855F7', '#64748B'],
    kpiOrbs: [
      { bg: 'linear-gradient(145deg, #818CF8 0%, #6366F1 58%, #4F46E5 100%)', shadow: '0 10px 22px -6px rgba(99, 102, 241, 0.65)' },
      { bg: 'linear-gradient(145deg, #34D399 0%, #10B981 58%, #059669 100%)', shadow: '0 10px 22px -6px rgba(16, 185, 129, 0.60)' },
      { bg: 'linear-gradient(145deg, #FBBF24 0%, #F59E0B 58%, #D97706 100%)', shadow: '0 10px 22px -6px rgba(245, 158, 11, 0.60)' },
      { bg: 'linear-gradient(145deg, #38BDF8 0%, #0EA5E9 58%, #0284C7 100%)', shadow: '0 10px 22px -6px rgba(14, 165, 233, 0.60)' },
    ],
    kanbanTints: ['rgba(30, 41, 59, 0.65)', 'rgba(30, 58, 138, 0.24)', 'rgba(120, 53, 15, 0.24)', 'rgba(6, 78, 59, 0.24)'],
  },
];

const THEME_STORAGE_KEY = 'siperpus_dashboard_3d_theme';

export function getSavedDashboardThemeId(): DashboardThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && DASHBOARD_THEMES.some((t) => t.id === saved)) {
      return saved as DashboardThemeId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'cobalt-flow';
}

export function saveDashboardThemeId(id: DashboardThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // Ignore storage access errors
  }
}

export function getDashboardThemeById(id: DashboardThemeId): DashboardThemePreset {
  return DASHBOARD_THEMES.find((t) => t.id === id) || DASHBOARD_THEMES[0];
}
