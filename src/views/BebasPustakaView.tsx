import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Download,
  UserCheck,
  GraduationCap,
  X,
  FileSpreadsheet,
  FileText,
  CheckSquare,
  Square,
  Save,
  Users,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import QRCode from 'qrcode';
import { DatabaseState, db } from '../services/db';
import { Anggota, PejabatPenandatangan } from '../types';
import { KopSurat } from '../components/KopSurat';
import { normalizeKelasUnitOption, matchesKelasUnitOption } from '../utils/kelasUnitOption';
import {
  InteractiveSignatureBlock,
  SignatoryTransformPatch,
  buildSignatorySettingsPatch,
  buildResetAllSignatoriesPatch,
} from '../components/InteractiveSignatureBlock';
import { QrCodeRenderer } from '../components/QrCodeRenderer';
import {
  downloadBebasPustakaPng,
  downloadBebasPustakaPdfIdentical,
  printBebasPustakaIdentical,
} from '../utils/documentParityPrint';
import { exportToExcel } from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';

interface BebasPustakaViewProps {
  dbState: DatabaseState;
  onNavigateToSirkulasi?: () => void;
}

const STORAGE_KEY_SAVED_BEBAS_PUSTAKA = 'siperpus_bebas_pustaka_selected_ids_v1';

interface ResolvedSignatory {
  key: string;
  roleLabel: string;
  prefixLine: string;
  jabatan: string;
  nama: string;
  nip: string;
  ttdUrl?: string;
  stempelUrl?: string;
  showTtd: boolean;
  showStempel: boolean;
  ttdUkuran: number;
  ttdOffsetX: number;
  ttdOffsetY: number;
  stempelUkuran: number;
  stempelOffsetX: number;
  stempelOffsetY: number;
  blockOffsetX: number;
  blockOffsetY: number;
}

export const BebasPustakaView: React.FC<BebasPustakaViewProps> = ({
  dbState,
  onNavigateToSirkulasi,
}) => {
  const { anggota, peminjaman, denda, settings } = dbState;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [filterStatusTangggungan, setFilterStatusTanggungan] = useState<'ALL' | 'BEBAS' | 'ADA_TANGGUNGAN'>('ALL');
  const [selectedMember, setSelectedMember] = useState<Anggota | null>(null);
  const [checkedMemberIds, setCheckedMemberIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SAVED_BEBAS_PUSTAKA);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [keperluanSurat, setKeperluanSurat] = useState('Persyaratan Kelulusan / Pengambilan Ijazah & Rapor');
  const [nomorSuratPrefix, setNomorSuratPrefix] = useState('421.3 / BP-PERPUS');
  const [previewMode, setPreviewMode] = useState<'SINGLE' | 'BATCH'>('SINGLE');
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false);
  const [allowOverrideIneligible, setAllowOverrideIneligible] = useState(false);
  const [isMemberPanelCollapsed, setIsMemberPanelCollapsed] = useState(false);
  const [isToolbarPanelCollapsed, setIsToolbarPanelCollapsed] = useState(false);
  const [isSignatoryPanelCollapsed, setIsSignatoryPanelCollapsed] = useState(false);
  const [isLetterMetaCollapsed, setIsLetterMetaCollapsed] = useState(false);

  // Sync signatory toggles with settings
  const defaultPetugasList: PejabatPenandatangan[] = useMemo(() => {
    if (Array.isArray(settings.petugasPenandatangan) && settings.petugasPenandatangan.length > 0) {
      return settings.petugasPenandatangan;
    }
    return [
      {
        id: 'petugas_1',
        jabatan: 'Pustakawan / Petugas Sirkulasi 1',
        nama: settings.pustakawan || 'Nurul Hidayati, S.I.Pust.',
        nip: settings.nipPustakawan || '19851120 201101 2 015',
        ttdUrl: '',
        stempelUrl: '',
        aktifDiSurat: false,
        tampilkanTtd: true,
        tampilkanStempel: false,
      },
      {
        id: 'petugas_2',
        jabatan: 'Petugas Layanan Koleksi & Referensi 2',
        nama: 'Ahmad Fauzi, A.Md.',
        nip: '19900412 201903 1 007',
        ttdUrl: '',
        stempelUrl: '',
        aktifDiSurat: false,
        tampilkanTtd: true,
        tampilkanStempel: false,
      },
      {
        id: 'petugas_3',
        jabatan: 'Petugas Administrasi & Bebas Pustaka 3',
        nama: 'Rina Kusuma Wardhani, S.Hum.',
        nip: '19930824 202221 2 011',
        ttdUrl: '',
        stempelUrl: '',
        aktifDiSurat: false,
        tampilkanTtd: true,
        tampilkanStempel: false,
      },
    ];
  }, [settings]);

  const handleToggleSignatorySetting = (
    target: 'kepsek' | 'kepala_perpus' | 'petugas_0' | 'petugas_1' | 'petugas_2' | 'ttd_global' | 'stempel_global',
    checked: boolean
  ) => {
    if (target === 'kepsek') {
      db.updateSettings({ ...settings, kepsekAktifDiSurat: checked });
    } else if (target === 'kepala_perpus') {
      db.updateSettings({ ...settings, kepalaPerpusAktifDiSurat: checked });
    } else if (target === 'ttd_global') {
      db.updateSettings({ ...settings, suratTampilkanTtdDigital: checked });
    } else if (target === 'stempel_global') {
      db.updateSettings({ ...settings, suratTampilkanStempelDigital: checked });
    } else if (target.startsWith('petugas_')) {
      const idx = Number(target.replace('petugas_', ''));
      const nextList = defaultPetugasList.map((p, i) =>
        i === idx ? { ...p, aktifDiSurat: checked } : p
      );
      db.updateSettings({ ...settings, petugasPenandatangan: nextList });
    }
  };

  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const currentYear = new Date().getFullYear();

  // Resolve all Kop Surat & Signatory fields strictly from Pengaturan Perpustakaan (`settings`)
  const kopInstansiAtas = settings.kopInstansiAtas ?? 'PEMERINTAH PROVINSI JAWA TENGAH';
  const kopDinas = settings.kopDinas ?? 'DINAS PENDIDIKAN';
  const kopNamaSekolah = settings.kopNamaSekolah || settings.namaSekolah || 'PERPUSTAKAAN SMA NEGERI 1 KUDUS';
  const bodyNamaSekolah = (() => {
    const direct = String(settings.namaSekolah || '').trim();
    if (direct && !/^perpustakaan\s+/i.test(direct)) return direct;
    const stripped = (direct || kopNamaSekolah || 'SMA Negeri 1 Kudus')
      .replace(/^\s*(unit\s+)?perpustakaan\s+/i, '')
      .trim();
    if (!stripped) return 'SMA Negeri 1 Kudus';
    if (stripped === stripped.toUpperCase()) {
      return stripped
        .split(/\s+/)
        .map((w) =>
          /^(SMA|SMK|SMAN|SMKN|MA|MAN|SMP|SMPN|SD|SDN|II|III|IV)$/i.test(w)
            ? w.toUpperCase()
            : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        )
        .join(' ');
    }
    return stripped;
  })();
  const kopSubUnit = settings.kopSubUnit ?? 'UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR';
  const kopTampilkanSubUnit = settings.kopTampilkanSubUnit !== false;
  const kopAlamat = (settings.kopAlamat || settings.alamat || 'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah').replace(/,\s*$/, '');
  const kopKontak = (settings.kopKontak || 'Kode Pos 59319 Telepon 0291-431368, Faksimile 0291-431368').replace(/,\s*$/, '');
  const kopWebsite = settings.kopWebsite || settings.website || 'http://sma1kudus.sch.id';
  const kopEmail = settings.kopEmail || settings.email || 'sma1kds@yahoo.co.id';
  const kotaTitimangsa = settings.ktaKotaTitimangsa || 'Kudus';

  const globalShowTtd = settings.suratTampilkanTtdDigital !== false;
  const globalShowStempel = settings.suratTampilkanStempelDigital !== false;

  const [showSizePositionPanel, setShowSizePositionPanel] = useState(false);

  const handleUpdateSignatoryTransform = (
    sigKey: string,
    field: 'ttdUkuran' | 'ttdOffsetX' | 'ttdOffsetY' | 'stempelUkuran' | 'stempelOffsetX' | 'stempelOffsetY',
    value: number
  ) => {
    if (sigKey === 'kepsek') {
      const mapField: Record<typeof field, keyof typeof settings> = {
        ttdUkuran: 'kepsekTtdUkuran',
        ttdOffsetX: 'kepsekTtdOffsetX',
        ttdOffsetY: 'kepsekTtdOffsetY',
        stempelUkuran: 'kepsekStempelUkuran',
        stempelOffsetX: 'kepsekStempelOffsetX',
        stempelOffsetY: 'kepsekStempelOffsetY',
      };
      db.updateSettings({ ...settings, [mapField[field]]: value });
    } else if (sigKey === 'kepala_perpus' || sigKey === 'kepala_perpus_default') {
      const mapField: Record<typeof field, keyof typeof settings> = {
        ttdUkuran: 'kepalaPerpusTtdUkuran',
        ttdOffsetX: 'kepalaPerpusTtdOffsetX',
        ttdOffsetY: 'kepalaPerpusTtdOffsetY',
        stempelUkuran: 'kepalaPerpusStempelUkuran',
        stempelOffsetX: 'kepalaPerpusStempelOffsetX',
        stempelOffsetY: 'kepalaPerpusStempelOffsetY',
      };
      db.updateSettings({ ...settings, [mapField[field]]: value });
    } else if (sigKey.startsWith('petugas_')) {
      const idx = Number(sigKey.replace('petugas_', ''));
      const nextList = defaultPetugasList.map((p, i) =>
        i === idx ? { ...p, [field]: value } : p
      );
      db.updateSettings({ ...settings, petugasPenandatangan: nextList });
    }
  };

  const handleUpdateSignatoryPatch = (
    sigKey: string,
    patch: Partial<SignatoryTransformPatch>
  ) => {
    const nextPatch = buildSignatorySettingsPatch(settings, defaultPetugasList, sigKey, patch);
    if (Object.keys(nextPatch).length > 0) {
      db.updateSettings({ ...settings, ...nextPatch });
    }
  };

  // Build active signatories list based on settings checkboxes
  const activeSignatories: ResolvedSignatory[] = useMemo(() => {
    const list: ResolvedSignatory[] = [];

    if (settings.kepsekAktifDiSurat) {
      list.push({
        key: 'kepsek',
        roleLabel: 'Kepala Sekolah',
        prefixLine: 'Mengetahui,',
        jabatan: settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
        nama: settings.kepalaSekolah || 'Nur Afifuddin, S.Pd.,M.Pd.',
        nip: settings.nipKepalaSekolah || '19691119 199512 1 003',
        ttdUrl: settings.ttdKepalaSekolahUrl,
        stempelUrl: settings.stempelKepalaSekolahUrl,
        showTtd: globalShowTtd && settings.kepsekTampilkanTtd !== false,
        showStempel: globalShowStempel && settings.kepsekTampilkanStempel !== false,
        ttdUkuran: settings.kepsekTtdUkuran ?? 64,
        ttdOffsetX: settings.kepsekTtdOffsetX ?? 0,
        ttdOffsetY: settings.kepsekTtdOffsetY ?? 0,
        stempelUkuran: settings.kepsekStempelUkuran ?? 72,
        stempelOffsetX: settings.kepsekStempelOffsetX ?? -28,
        stempelOffsetY: settings.kepsekStempelOffsetY ?? 0,
        blockOffsetX: settings.kepsekBlockOffsetX ?? 0,
        blockOffsetY: settings.kepsekBlockOffsetY ?? 0,
      });
    }

    if (settings.kepalaPerpusAktifDiSurat !== false) {
      list.push({
        key: 'kepala_perpus',
        roleLabel: 'Kepala Perpustakaan',
        prefixLine: `${kotaTitimangsa}, ${todayFormatted}`,
        jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
        nama: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
        nip: settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
        ttdUrl: settings.ttdKepalaPerpustakaanUrl,
        stempelUrl: settings.stempelKepalaPerpustakaanUrl,
        showTtd: globalShowTtd && settings.kepalaPerpusTampilkanTtd !== false,
        showStempel: globalShowStempel && settings.kepalaPerpusTampilkanStempel !== false,
        ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
        ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
        ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
        stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
        stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
        stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
        blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
        blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
      });
    }

    defaultPetugasList.forEach((ptg, idx) => {
      if (ptg.aktifDiSurat) {
        list.push({
          key: `petugas_${idx}`,
          roleLabel: `Petugas ${idx + 1}`,
          prefixLine:
            list.length === 0
              ? `${kotaTitimangsa}, ${todayFormatted}`
              : 'Petugas Verifikasi,',
          jabatan: ptg.jabatan || `Petugas Perpustakaan ${idx + 1}`,
          nama: ptg.nama || '-',
          nip: ptg.nip || '-',
          ttdUrl: ptg.ttdUrl,
          stempelUrl: ptg.stempelUrl,
          showTtd: globalShowTtd && ptg.tampilkanTtd !== false,
          showStempel: globalShowStempel && Boolean(ptg.tampilkanStempel),
          ttdUkuran: ptg.ttdUkuran ?? 64,
          ttdOffsetX: ptg.ttdOffsetX ?? 0,
          ttdOffsetY: ptg.ttdOffsetY ?? 0,
          stempelUkuran: ptg.stempelUkuran ?? 72,
          stempelOffsetX: ptg.stempelOffsetX ?? -28,
          stempelOffsetY: ptg.stempelOffsetY ?? 0,
          blockOffsetX: ptg.blockOffsetX ?? 0,
          blockOffsetY: ptg.blockOffsetY ?? 0,
        });
      }
    });

    // Fallback if user unchecked everything: show Kepala Perpustakaan
    if (list.length === 0) {
      list.push({
        key: 'kepala_perpus_default',
        roleLabel: 'Kepala Perpustakaan',
        prefixLine: `${kotaTitimangsa}, ${todayFormatted}`,
        jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
        nama: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
        nip: settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
        ttdUrl: settings.ttdKepalaPerpustakaanUrl,
        stempelUrl: settings.stempelKepalaPerpustakaanUrl,
        showTtd: globalShowTtd && settings.kepalaPerpusTampilkanTtd !== false,
        showStempel: globalShowStempel && settings.kepalaPerpusTampilkanStempel !== false,
        ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
        ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
        ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
        stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
        stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
        stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
        blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
        blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
      });
    }

    return list;
  }, [settings, defaultPetugasList, globalShowTtd, globalShowStempel, kotaTitimangsa, todayFormatted]);

  // Unique classes for filter
  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    anggota.forEach((a) => {
      const normalized = normalizeKelasUnitOption(a.kelas, a.jenisAnggota);
      if (normalized) set.add(normalized);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID', { numeric: true, sensitivity: 'base' }));
  }, [anggota]);

  // Calculate clearance status for every member
  const memberClearanceList = useMemo(() => {
    return anggota.map((m) => {
      const activeLoans = peminjaman.filter(
        (p) =>
          p.status === 'AKTIF' &&
          (p.anggotaId === m.id || p.nomorAnggota === m.nomorAnggota || (m.nisNip && p.nisNip === m.nisNip))
      );
      const borrowedBooksCount = activeLoans.reduce(
        (sum, p) => sum + p.items.filter((it) => it.status === 'DIPINJAM').length,
        0
      );
      const unpaidFines = denda.filter(
        (d) => d.anggotaId === m.id && d.status !== 'LUNAS' && d.sisaDenda > 0
      );
      const totalUnpaidFine = unpaidFines.reduce((sum, d) => sum + d.sisaDenda, 0);

      const isEligible = borrowedBooksCount === 0 && totalUnpaidFine === 0;
      return {
        member: m,
        activeLoans,
        borrowedBooksCount,
        unpaidFines,
        totalUnpaidFine,
        isEligible,
      };
    });
  }, [anggota, peminjaman, denda]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memberClearanceList.filter((item) => {
      const m = item.member;
      if (filterKelas !== 'ALL' && !matchesKelasUnitOption(filterKelas, m.kelas, m.jenisAnggota)) return false;
      if (filterStatusTangggungan === 'BEBAS' && !item.isEligible) return false;
      if (filterStatusTangggungan === 'ADA_TANGGUNGAN' && item.isEligible) return false;
      if (!q) return true;
      return (
        m.nama.toLowerCase().includes(q) ||
        m.nomorAnggota.toLowerCase().includes(q) ||
        (m.nisNip && m.nisNip.toLowerCase().includes(q)) ||
        (m.kelas && m.kelas.toLowerCase().includes(q))
      );
    });
  }, [memberClearanceList, searchQuery, filterKelas, filterStatusTangggungan]);

  const selectedStatus = useMemo(() => {
    if (!selectedMember) return memberClearanceList[0] || null;
    return memberClearanceList.find((c) => c.member.id === selectedMember.id) || null;
  }, [selectedMember, memberClearanceList]);

  // Target list for printing / downloading (either checked members or single active member)
  const targetClearanceItems = useMemo(() => {
    if (checkedMemberIds.length > 0) {
      const idSet = new Set(checkedMemberIds);
      return memberClearanceList.filter((c) => idSet.has(c.member.id));
    }
    return selectedStatus ? [selectedStatus] : [];
  }, [checkedMemberIds, memberClearanceList, selectedStatus]);

  useEffect(() => {
    setAllowOverrideIneligible(false);
    if (checkedMemberIds.length > 1) {
      setPreviewMode('BATCH');
    } else if (checkedMemberIds.length === 1) {
      const found = memberClearanceList.find((c) => c.member.id === checkedMemberIds[0]);
      if (found) setSelectedMember(found.member);
    }
  }, [checkedMemberIds.length, selectedMember?.id]);

  const ineligibleTargetItems = useMemo(
    () => targetClearanceItems.filter((it) => !it.isEligible),
    [targetClearanceItems]
  );
  const hasIneligibleTarget = ineligibleTargetItems.length > 0;
  const isOutputLocked = hasIneligibleTarget && !allowOverrideIneligible;

  const handleToggleCheckMember = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCheckedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllFiltered = () => {
    const visibleIds = filteredList.slice(0, 150).map((item) => item.member.id);
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checkedMemberIds.includes(id));
    if (allChecked) {
      setCheckedMemberIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setCheckedMemberIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleSelectAllEligibleInFilter = () => {
    const eligibleIds = filteredList.filter((item) => item.isEligible).map((item) => item.member.id);
    setCheckedMemberIds((prev) => Array.from(new Set([...prev, ...eligibleIds])));
  };

  const handleSaveCheckedSelection = () => {
    try {
      localStorage.setItem(STORAGE_KEY_SAVED_BEBAS_PUSTAKA, JSON.stringify(checkedMemberIds));
      const msg = `${checkedMemberIds.length} siswa/pemustaka terpilih berhasil disimpan untuk Cetak / Unduh kolektif.`;
      setSavedNotice(msg);
      setTimeout(() => setSavedNotice(null), 4000);
      voiceNotifier.notify({
        type: 'success',
        title: 'Pilihan Siswa Disimpan',
        message: msg,
        voiceText: `${checkedMemberIds.length} data siswa bebas pustaka berhasil disimpan.`,
      });
    } catch {}
  };

  const handleClearCheckedSelection = () => {
    setCheckedMemberIds([]);
    try {
      localStorage.removeItem(STORAGE_KEY_SAVED_BEBAS_PUSTAKA);
    } catch {}
    setPreviewMode('SINGLE');
  };

  const handleExportRekap = () => {
    const sourceList = targetClearanceItems.length > 1 ? targetClearanceItems : filteredList;
    const headers = [
      'Nomor Anggota',
      'NIS / NIP',
      'Nama Lengkap',
      'Jenis Anggota',
      'Kelas / Unit',
      'Pinjaman Aktif (Buku)',
      'Tunggakan Denda (Rp)',
      'Status Bebas Pustaka',
    ];
    const rows = sourceList.map((c) => [
      c.member.nomorAnggota,
      c.member.nisNip || '-',
      c.member.nama,
      c.member.jenisAnggota,
      c.member.kelas || '-',
      c.borrowedBooksCount,
      c.totalUnpaidFine,
      c.isEligible ? 'BEBAS PUSTAKA (MEMENUHI SYARAT)' : 'MASIH ADA TANGGUNGAN',
    ]);
    exportToExcel(`Rekap_Bebas_Pustaka_SMASA_${new Date().toISOString().split('T')[0]}`, [
      { sheetName: 'Bebas Pustaka', headers, data: rows },
    ]);
  };

  // Download as Microsoft Word (.doc) with full Kop Surat from Settings, TTD & Stempel images, & Page Breaks
  const handleDownloadWord = async () => {
    if (targetClearanceItems.length === 0) return;
    setIsGeneratingDoc(true);
    try {
      const pagesHtml: string[] = [];

      for (let i = 0; i < targetClearanceItems.length; i++) {
        const item = targetClearanceItems[i];
        const m = item.member;
        const nomorSurat = `${nomorSuratPrefix} / ${m.nomorAnggota.replace('AGT-', '')} / ${currentYear}`;
        const qrText = `SMASA-BEBAS-PUSTAKA|${m.nomorAnggota}|${m.nisNip}|${
          item.isEligible ? 'VALID' : 'PENDING'
        }|${new Date().toISOString().split('T')[0]}`;

        let qrDataUrl = '';
        try {
          qrDataUrl = await QRCode.toDataURL(qrText, { width: 95, margin: 1 });
        } catch {}

        const leftLogoImg =
          settings.kopTampilkanLogoKiri !== false && settings.kopLogoKiriUrl
            ? `<img src="${settings.kopLogoKiriUrl}" width="72" height="72" style="object-fit:contain;" />`
            : '';
        const rightLogoImg =
          settings.kopTampilkanLogoKanan !== false && settings.kopLogoKananUrl
            ? `<img src="${settings.kopLogoKananUrl}" width="72" height="72" style="object-fit:contain;" />`
            : '';

        const pageBreakStyle =
          i < targetClearanceItems.length - 1 ? 'page-break-after: always;' : '';

        // Render composite canvas image for each signatory so Word (.doc) preserves exact TTD & Stempel size and X/Y position
        const renderCompositeSignatoryImage = async (sig: ResolvedSignatory): Promise<string | null> => {
          const hasTtd = sig.showTtd && Boolean(sig.ttdUrl);
          const hasStempel = sig.showStempel && Boolean(sig.stempelUrl);
          if (!hasTtd && !hasStempel) return null;

          const loadImageObj = (src?: string): Promise<HTMLImageElement | null> =>
            new Promise((resolve) => {
              if (!src) return resolve(null);
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => resolve(img);
              img.onerror = () => resolve(null);
              img.src = src;
            });

          const [stempelImg, ttdImg] = await Promise.all([
            hasStempel ? loadImageObj(sig.stempelUrl) : Promise.resolve(null),
            hasTtd ? loadImageObj(sig.ttdUrl) : Promise.resolve(null),
          ]);

          if (!stempelImg && !ttdImg) return null;

          const canvas = document.createElement('canvas');
          const cw = 260;
          const ch = 120;
          canvas.width = cw * 2;
          canvas.height = ch * 2;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.scale(2, 2);

          if (stempelImg) {
            const sH = sig.stempelUkuran;
            const sRatio = (stempelImg.width || sH) / (stempelImg.height || sH);
            const sW = sH * sRatio;
            const sx = cw / 2 - sW / 2 + sig.stempelOffsetX;
            const sy = ch / 2 - sH / 2 + sig.stempelOffsetY;
            ctx.save();
            ctx.globalAlpha = 0.88;
            ctx.drawImage(stempelImg, sx, sy, sW, sH);
            ctx.restore();
          }

          if (ttdImg) {
            const tH = sig.ttdUkuran;
            const tRatio = (ttdImg.width || tH * 1.5) / (ttdImg.height || tH);
            const tW = tH * tRatio;
            const tx = cw / 2 - tW / 2 + sig.ttdOffsetX;
            const ty = ch / 2 - tH / 2 + sig.ttdOffsetY;
            ctx.drawImage(ttdImg, tx, ty, tW, tH);
          }

          return canvas.toDataURL('image/png');
        };

        const compositeSigUrls = await Promise.all(
          activeSignatories.map((sig) => renderCompositeSignatoryImage(sig))
        );

        // Build Signatories HTML table cells
        const sigCellsHtml = activeSignatories
          .map((sig, sIdx) => {
            const compositeImg = compositeSigUrls[sIdx];
            const middleSignArea = compositeImg
              ? `<div style="height: 86px; text-align: center;"><img src="${compositeImg}" width="195" height="90" style="object-fit:contain;" /></div>`
              : `<br/><br/><br/>`;

            return `
              <td width="${Math.floor(100 / activeSignatories.length)}%" valign="top" align="center" style="padding: 6px 8px;">
                <div style="font-size: 10.5pt;">${sig.prefixLine || '&nbsp;'}</div>
                <div style="font-weight: bold; font-size: 10.5pt; margin-top: 2px;">${sig.jabatan},</div>
                ${middleSignArea}
                <div style="font-weight: bold; text-decoration: underline; font-size: 10.5pt;">${sig.nama}</div>
                <div style="font-size: 9.5pt;">NIP. ${sig.nip}</div>
              </td>
            `;
          })
          .join('');

        pagesHtml.push(`
          <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; line-height: 1.5; ${pageBreakStyle}">
            <!-- KOP SURAT RESMI MENGIKUTI PENGATURAN PERPUSTAKAAN -->
            <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin-bottom: 4px;">
              <tr>
                <td width="15%" align="center" valign="middle">${leftLogoImg}</td>
                <td width="70%" align="center" valign="middle" style="font-family: Arial, Helvetica, sans-serif; line-height: 1.25;">
                  ${kopInstansiAtas ? `<div style="font-size: 11pt; font-weight: bold; text-transform: uppercase;">${kopInstansiAtas}</div>` : ''}
                  ${kopDinas ? `<div style="font-size: 12pt; font-weight: bold; text-transform: uppercase;">${kopDinas}</div>` : ''}
                  <div style="font-size: 13.5pt; font-weight: bold; text-transform: uppercase;">${kopNamaSekolah}</div>
                  ${
                    kopTampilkanSubUnit && kopSubUnit
                      ? `<div style="font-size: 10pt; font-weight: bold; color: #1e3a8a; text-transform: uppercase; margin-top: 2px;">${kopSubUnit}</div>`
                      : ''
                  }
                  <div style="font-size: 8.5pt; font-weight: normal; color: #1e293b; margin-top: 3px;">
                    ${kopAlamat}<br/>
                    ${kopKontak}<br/>
                    Laman: ${kopWebsite} &bull; Pos-el: ${kopEmail}
                  </div>
                </td>
                <td width="15%" align="center" valign="middle">${rightLogoImg}</td>
              </tr>
            </table>
            <hr style="border: 0; border-top: 2.5px solid #0f172a; border-bottom: 1px solid #0f172a; height: 2px; margin-top: 4px; margin-bottom: 22px;" />

            <!-- JUDUL SURAT -->
            <div style="text-align: center; margin-bottom: 22px;">
              <div style="font-size: 13.5pt; font-weight: bold; text-decoration: underline; text-transform: uppercase;">
                SURAT KETERANGAN BEBAS PUSTAKA
              </div>
              <div style="font-size: 10.5pt; color: #1e293b; margin-top: 4px;">
                Nomor: ${nomorSurat}
              </div>
            </div>

            <!-- ISI SURAT -->
            <p style="font-size: 11pt; text-align: justify; margin-bottom: 12px; line-height: 1.55;">
              Yang bertanda tangan di bawah ini, Pengelola Perpustakaan ${bodyNamaSekolah}, menerangkan dengan sesungguhnya bahwa:
            </p>

            <table width="100%" cellpadding="3" cellspacing="0" style="font-size: 11pt; margin-left: 18px; margin-bottom: 14px; line-height: 1.45;">
              <tr>
                <td width="165">Nama Lengkap</td>
                <td width="14">:</td>
                <td style="font-weight: bold; text-transform: uppercase;">${m.nama}</td>
              </tr>
              <tr>
                <td>Nomor Anggota</td>
                <td>:</td>
                <td>${m.nomorAnggota}</td>
              </tr>
              <tr>
                <td>NIS / NIP</td>
                <td>:</td>
                <td>${m.nisNip || '-'}</td>
              </tr>
              <tr>
                <td>Kategori / Kelas</td>
                <td>:</td>
                <td>${m.jenisAnggota} &mdash; ${m.kelas || '-'}</td>
              </tr>
              <tr>
                <td>Keperluan</td>
                <td>:</td>
                <td style="font-weight: bold;">${keperluanSurat}</td>
              </tr>
            </table>

            <p style="font-size: 11pt; text-align: justify; margin-bottom: 10px; line-height: 1.55;">
              Berdasarkan data sirkulasi pada Sistem Informasi Perpustakaan ${bodyNamaSekolah}, nama tersebut di atas dinyatakan:
            </p>

            <div style="text-align: center; font-size: 10.5pt; font-weight: bold; padding: 10px 14px; margin: 10px 0 14px 0; border: 1px solid ${item.isEligible ? '#059669' : '#e11d48'}; background-color: ${item.isEligible ? '#ecfdf5' : '#fff1f2'}; color: ${item.isEligible ? '#065f46' : '#9f1239'};">
              ${
                item.isEligible
                  ? 'BEBAS DARI TANGGUNGAN PINJAMAN BUKU DAN DENDA PERPUSTAKAAN'
                  : `MASIH MEMILIKI TANGGUNGAN (${item.borrowedBooksCount} BUKU / DENDA Rp${item.totalUnpaidFine.toLocaleString('id-ID')})`
              }
            </div>

            <p style="font-size: 11pt; text-align: justify; margin-bottom: 24px; line-height: 1.55;">
              Demikian Surat Keterangan Bebas Pustaka ini diterbitkan dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.
            </p>

            <!-- KOLOM TANDA TANGAN & STEMPEL PEJABAT / PETUGAS TERPILIH -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 24px; font-size: 10.5pt;">
              <tr>
                ${sigCellsHtml}
              </tr>
            </table>

            <!-- FOOTER QR VALIDASI DIGITAL -->
            <div style="margin-top: 38px; padding-top: 10px; border-top: 1px solid #cbd5e1;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  ${qrDataUrl ? `<td width="60" valign="middle"><img src="${qrDataUrl}" width="52" height="52" /></td>` : ''}
                  <td valign="middle" style="font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #334155; line-height: 1.45;">
                    <strong style="color: #0f172a;">TERVERIFIKASI DIGITAL</strong><br/>
                    ID: ${m.nomorAnggota} &bull; NIS/NIP: ${m.nisNip || '-'} &bull; Status: <strong style="color: ${item.isEligible ? '#047857' : '#be123c'};">${item.isEligible ? 'BEBAS PUSTAKA' : 'BELUM BEBAS'}</strong><br/>
                    <span style="color: #64748b; font-style: italic; font-size: 8pt;">${settings.namaPerpustakaan || `Perpustakaan ${bodyNamaSekolah}`}</span>
                  </td>
                  <td align="right" valign="bottom" style="font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #64748b; white-space: nowrap;">
                    Diterbitkan: ${todayFormatted}<br/>
                    <em>Pindai QR untuk validasi keaslian</em>
                  </td>
                </tr>
              </table>
            </div>
          </div>
        `);
      }

      const fullWordHtml = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
          <head>
            <meta charset="utf-8" />
            <title>Surat Keterangan Bebas Pustaka</title>
            <style>
              @page {
                size: 21cm 29.7cm;
                margin: 1.8cm 2cm 1.8cm 2cm;
              }
              body {
                font-family: Arial, Helvetica, sans-serif;
              }
            </style>
          </head>
          <body>
            ${pagesHtml.join('\n')}
          </body>
        </html>
      `;

      const blob = new Blob(['\ufeff', fullWordHtml], {
        type: 'application/msword;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const fileSuffix =
        targetClearanceItems.length === 1
          ? targetClearanceItems[0].member.nama.replace(/\s+/g, '_')
          : `${targetClearanceItems.length}_Siswa_Kolektif`;
      a.download = `Surat_Bebas_Pustaka_${fileSuffix}_${new Date().toISOString().split('T')[0]}.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  const buildParityRenderParams = () => ({
    items: targetClearanceItems.map((it) => ({
      member: it.member,
      borrowedBooksCount: it.borrowedBooksCount,
      totalUnpaidFine: it.totalUnpaidFine,
      isEligible: it.isEligible,
    })),
    settings,
    activeSignatories,
    nomorSuratPrefix,
    keperluanSurat,
    todayFormatted,
  });

  const handlePrintIdentical = async () => {
    if (targetClearanceItems.length === 0 || isOutputLocked) return;
    setIsGeneratingDoc(true);
    try {
      await printBebasPustakaIdentical(buildParityRenderParams());
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (targetClearanceItems.length === 0 || isOutputLocked) return;
    setIsGeneratingDoc(true);
    try {
      await downloadBebasPustakaPdfIdentical(buildParityRenderParams());
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  const handleDownloadPng = async () => {
    if (targetClearanceItems.length === 0 || isOutputLocked) return;
    setIsGeneratingDoc(true);
    try {
      await downloadBebasPustakaPng(buildParityRenderParams());
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase">Total Anggota Terdaftar</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{memberClearanceList.length}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Siswa, Guru & Tenaga Kependidikan</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <GraduationCap className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-emerald-700 uppercase">Memenuhi Syarat Bebas Pustaka</p>
            <p className="text-2xl font-black text-emerald-700 mt-1">
              {memberClearanceList.filter((c) => c.isEligible).length}
            </p>
            <p className="text-[11px] text-emerald-600 mt-0.5">0 Pinjaman Aktif & 0 Tunggakan Denda</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-rose-700 uppercase">Siswa Terpilih (Centang Kolektif)</p>
            <p className="text-2xl font-black text-blue-700 mt-1">
              {checkedMemberIds.length > 0 ? checkedMemberIds.length : 1}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {checkedMemberIds.length > 0
                ? 'Siap Cetak / Unduh Word & PDF Kolektif'
                : 'Mode 1 Pemustaka Aktif'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{savedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 px-2"
          >
            ×
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Member List & Multi-Select Checkboxes (Collapsible) */}
        <div className={`${isMemberPanelCollapsed ? 'lg:col-span-12' : 'lg:col-span-5'} space-y-4`}>
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsMemberPanelCollapsed((prev) => !prev)}
                className="font-bold text-sm text-slate-900 flex items-center gap-2 text-left cursor-pointer hover:text-blue-700 transition-colors min-w-0 flex-1"
                title={isMemberPanelCollapsed ? 'Buka daftar pilih siswa' : 'Ciutkan daftar pilih siswa'}
              >
                <UserCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="truncate">Pilih Siswa / Pemustaka (Bisa Lebih dari Satu)</span>
                {isMemberPanelCollapsed && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold shrink-0">
                    {checkedMemberIds.length > 0
                      ? `${checkedMemberIds.length} Tercentang`
                      : selectedStatus?.member.nama || `${filteredList.length} Data`}
                  </span>
                )}
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleExportRekap}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsMemberPanelCollapsed((prev) => !prev)}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  title={isMemberPanelCollapsed ? 'Buka panel pilih siswa' : 'Ciutkan panel agar pratinjau surat lebih luas'}
                >
                  {isMemberPanelCollapsed ? (
                    <>
                      <PanelLeftOpen className="w-3.5 h-3.5" />
                      <span>Buka</span>
                    </>
                  ) : (
                    <>
                      <PanelLeftClose className="w-3.5 h-3.5" />
                      <span>Ciutkan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {!isMemberPanelCollapsed && (
              <>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik Nama Siswa/Guru, NIS/NIP, atau Kelas..."
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterKelas}
                onChange={(e) => setFilterKelas(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
              >
                <option value="ALL">Semua Kelas / Unit</option>
                {uniqueClasses.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>

              <select
                value={filterStatusTangggungan}
                onChange={(e) => setFilterStatusTanggungan(e.target.value as any)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
              >
                <option value="ALL">Semua Status</option>
                <option value="BEBAS">Bebas Pustaka</option>
                <option value="ADA_TANGGUNGAN">Ada Tanggungan</option>
              </select>
            </div>

            {/* Multi-select Checkbox Toolbar + Simpan Pilihan */}
            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSelectAllFiltered}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-800 hover:text-blue-950 cursor-pointer"
                  >
                    {filteredList.slice(0, 150).length > 0 &&
                    filteredList.slice(0, 150).every((it) => checkedMemberIds.includes(it.member.id)) ? (
                      <>
                        <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                        <span>Batal Centang Semua</span>
                      </>
                    ) : (
                      <>
                        <Square className="w-3.5 h-3.5 text-blue-600" />
                        <span>Centang Semua ({Math.min(filteredList.length, 150)})</span>
                      </>
                    )}
                  </button>

                  <span className="text-slate-300">|</span>

                  <button
                    type="button"
                    onClick={handleSelectAllEligibleInFilter}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    + Centang yang Bebas
                  </button>
                </div>

                {checkedMemberIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCheckedSelection}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Reset ({checkedMemberIds.length})
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-blue-200/60">
                <span className="text-[11px] text-slate-700 font-medium">
                  Tercentang: <strong className="text-blue-900">{checkedMemberIds.length} Siswa</strong>
                </span>
                <button
                  type="button"
                  onClick={handleSaveCheckedSelection}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Pilihan Centang ({checkedMemberIds.length})</span>
                </button>
              </div>
            </div>

            {/* Member List with Checkboxes */}
            <div className="max-h-[430px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {filteredList.slice(0, 150).map((item) => {
                const m = item.member;
                const isSelected = selectedStatus?.member.id === m.id;
                const isChecked = checkedMemberIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      setSelectedMember(m);
                      if (checkedMemberIds.length <= 1) setPreviewMode('SINGLE');
                    }}
                    className={`w-full p-2.5 text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                      isChecked
                        ? 'bg-blue-50/90 border-l-4 border-l-blue-600'
                        : isSelected
                        ? 'bg-slate-100/90 border-l-4 border-l-slate-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        onClick={(e) => handleToggleCheckMember(m.id, e)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                        title="Centang untuk memilih siswa ini"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 truncate">{m.nama}</div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                          {m.nomorAnggota} • NIS/NIP: {m.nisNip || '-'} • {m.kelas || m.jenisAnggota}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {item.isEligible ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Bebas</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{item.borrowedBooksCount} Buku</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredList.length === 0 && (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Tidak ada anggota yang sesuai dengan filter pencarian.
                </div>
              )}
            </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column: Official Certificate Preview, Print, Word (.doc), & PDF (.pdf) */}
        <div className={`${isMemberPanelCollapsed ? 'lg:col-span-12' : 'lg:col-span-7'} space-y-4`}>
          {targetClearanceItems.length > 0 ? (
            <>
              {/* Options & Action Toolbar (Cetak, Unduh Word, Unduh PDF — Collapsible) */}
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsToolbarPanelCollapsed((prev) => !prev)}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                    title={isToolbarPanelCollapsed ? 'Buka panel pengaturan & unduh surat' : 'Ciutkan panel pengaturan & unduh surat'}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-sm text-slate-900 group-hover:text-blue-700 transition-colors">
                        Pratinjau & Unduh Surat Keterangan Bebas Pustaka
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-black">
                        {targetClearanceItems.length} Dokumen
                      </span>
                      {isToolbarPanelCollapsed && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            hasIneligibleTarget
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {hasIneligibleTarget ? 'TERTAHAN' : 'LAYAK'}
                        </span>
                      )}
                    </div>
                    {!isToolbarPanelCollapsed && (
                      <p className="text-xs text-slate-500">
                        Kop Surat, TTD & Stempel Digital otomatis mengikuti <strong>Pengaturan Perpustakaan</strong>
                      </p>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isToolbarPanelCollapsed && (
                      <>
                        <button
                          type="button"
                          disabled={isGeneratingDoc || isOutputLocked}
                          onClick={handlePrintIdentical}
                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Cetak</span>
                        </button>
                        <button
                          type="button"
                          disabled={isGeneratingDoc || isOutputLocked}
                          onClick={handleDownloadPdf}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </>
                    )}

                    {!isToolbarPanelCollapsed && checkedMemberIds.length > 1 && (
                      <div className="flex items-center bg-slate-100 p-1 rounded-lg text-[11px] font-bold shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('BATCH')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer ${
                            previewMode === 'BATCH' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                          }`}
                        >
                          Semua Tercentang ({checkedMemberIds.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('SINGLE')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer ${
                            previewMode === 'SINGLE' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                          }`}
                        >
                          1 Siswa Aktif
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsToolbarPanelCollapsed((prev) => !prev)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      title={isToolbarPanelCollapsed ? 'Buka panel pengaturan surat' : 'Ciutkan panel pengaturan surat'}
                    >
                      {isToolbarPanelCollapsed ? (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Buka</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Ciutkan</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {!isToolbarPanelCollapsed && (
                  <>

                {/* Automatic Validation Status Banner: LAYAK vs TERTAHAN */}
                {!hasIneligibleTarget ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 text-emerald-900">
                      <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-extrabold text-emerald-800 uppercase tracking-wide">
                          STATUS VALIDASI OTOMATIS: LAYAK CETAK (BEBAS PUSTAKA)
                        </div>
                        <p className="text-[11px] text-emerald-700">
                          {targetClearanceItems.length} pemustaka terpilih tidak memiliki pinjaman buku aktif maupun tunggakan denda. Hasil Cetak, Unduh PDF &amp; PNG 100% identik.
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase shrink-0">
                      LAYAK
                    </span>
                  </div>
                ) : (
                  <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 font-extrabold text-rose-800">
                        <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                        <span>
                          STATUS VALIDASI OTOMATIS: TERTAHAN ({ineligibleTargetItems.length} Pemustaka Masih Memiliki Tanggungan)
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase shrink-0">
                        TERTAHAN
                      </span>
                    </div>

                    <div className="bg-white/90 border border-rose-200 rounded-lg p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                      {ineligibleTargetItems.map((it) => {
                        const openTitles = it.activeLoans
                          .flatMap((loan) =>
                            (loan.items || [])
                              .filter((bi) => bi.status === 'DIPINJAM' || bi.status === 'TERLAMBAT')
                              .map((bi) => `${bi.judul} (${bi.barcode})`)
                          )
                          .slice(0, 3);
                        return (
                          <div
                            key={it.member.id}
                            className="text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-rose-100 last:border-b-0 pb-1 last:pb-0"
                          >
                            <div>
                              <strong className="text-rose-950">{it.member.nama}</strong>{' '}
                              <span className="text-rose-600">({it.member.kelas || it.member.nomorAnggota})</span>
                              {openTitles.length > 0 && (
                                <div className="text-[10px] text-slate-600">
                                  Buku belum kembali: {openTitles.join(', ')}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 font-bold">
                              {it.borrowedBooksCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px]">
                                  {it.borrowedBooksCount} Buku
                                </span>
                              )}
                              {it.totalUnpaidFine > 0 && (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                                  Denda Rp{it.totalUnpaidFine.toLocaleString('id-ID')}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-[11px] font-bold text-rose-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowOverrideIneligible}
                          onChange={(e) => setAllowOverrideIneligible(e.target.checked)}
                          className="w-4 h-4 rounded accent-rose-600 cursor-pointer"
                        />
                        <span>
                          Izinkan cetak/unduh surat keterangan berstatus &quot;MASIH MEMILIKI TANGGUNGAN&quot; (Override Petugas)
                        </span>
                      </label>
                      {onNavigateToSirkulasi && (
                        <button
                          type="button"
                          onClick={onNavigateToSirkulasi}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Selesaikan di Menu Sirkulasi &rarr;
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Action Buttons: Cetak (Identik), Unduh PDF (Identik), Unduh PNG (Identik), Unduh Word */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isGeneratingDoc || isOutputLocked}
                    onClick={handlePrintIdentical}
                    className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>
                      Cetak ({targetClearanceItems.length > 1 ? `${targetClearanceItems.length}` : 'A4'})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingDoc || isOutputLocked}
                    onClick={handleDownloadPdf}
                    className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Unduh PDF</span>
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingDoc || isOutputLocked}
                    onClick={handleDownloadPng}
                    className="py-2.5 px-3 bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <ImageIcon className="w-4 h-4 shrink-0" />
                    <span>Unduh PNG</span>
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingDoc || isOutputLocked}
                    onClick={handleDownloadWord}
                    className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span>Word (.DOC)</span>
                  </button>
                </div>

                {/* PILIHAN PENANDATANGAN, TTD & STEMPEL DALAM SURAT (Collapsible) */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
                  <div className={`flex flex-wrap items-center justify-between gap-2 ${isSignatoryPanelCollapsed ? '' : 'border-b border-slate-200 pb-2'}`}>
                    <button
                      type="button"
                      onClick={() => setIsSignatoryPanelCollapsed((prev) => !prev)}
                      className="font-bold text-slate-800 hover:text-blue-700 flex items-center gap-1.5 text-[11px] uppercase tracking-wider cursor-pointer text-left"
                    >
                      <Sliders className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>Pilih Pejabat &amp; Petugas yang Dimasukkan dalam Surat</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-extrabold normal-case">
                        {activeSignatories.length} Aktif
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center gap-3">
                      {!isSignatoryPanelCollapsed && (
                        <>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={globalShowTtd}
                              onChange={(e) => handleToggleSignatorySetting('ttd_global', e.target.checked)}
                              className="rounded text-blue-600 cursor-pointer"
                            />
                            <span>Tampilkan TTD Digital</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={globalShowStempel}
                              onChange={(e) => handleToggleSignatorySetting('stempel_global', e.target.checked)}
                              className="rounded text-indigo-600 cursor-pointer"
                            />
                            <span>Tampilkan Stempel</span>
                          </label>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsSignatoryPanelCollapsed((prev) => !prev)}
                        className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isSignatoryPanelCollapsed ? (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Buka</span>
                          </>
                        ) : (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Ciutkan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {!isSignatoryPanelCollapsed && (
                  <>

                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                        settings.kepsekAktifDiSurat
                          ? 'bg-amber-50 border-amber-400 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(settings.kepsekAktifDiSurat)}
                        onChange={(e) => handleToggleSignatorySetting('kepsek', e.target.checked)}
                        className="rounded text-amber-600"
                      />
                      <span>Kepala Sekolah ({settings.kepalaSekolah || 'Kepsek'})</span>
                    </label>

                    <label
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                        settings.kepalaPerpusAktifDiSurat !== false
                          ? 'bg-blue-50 border-blue-400 text-blue-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={settings.kepalaPerpusAktifDiSurat !== false}
                        onChange={(e) => handleToggleSignatorySetting('kepala_perpus', e.target.checked)}
                        className="rounded text-blue-600"
                      />
                      <span>Kepala Perpus ({settings.kepalaPerpustakaan || 'Ka. Perpus'})</span>
                    </label>

                    {defaultPetugasList.map((ptg, idx) => (
                      <label
                        key={ptg.id || idx}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                          ptg.aktifDiSurat
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(ptg.aktifDiSurat)}
                          onChange={(e) =>
                            handleToggleSignatorySetting(`petugas_${idx}` as any, e.target.checked)
                          }
                          className="rounded text-emerald-600"
                        />
                        <span>
                          Petugas {idx + 1} ({ptg.nama || `Petugas ${idx + 1}`})
                        </span>
                      </label>
                    ))}

                    <button
                      type="button"
                      onClick={() => setShowSizePositionPanel((prev) => !prev)}
                      className={`ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                        showSizePositionPanel
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-blue-300 text-blue-700 hover:bg-blue-50'
                      }`}
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{showSizePositionPanel ? 'Tutup Pengatur Ukuran & Posisi' : 'Atur Ukuran & Posisi TTD / Stempel'}</span>
                    </button>
                  </div>

                  {/* PANEL CEPAT ATUR UKURAN & POSISI TTD + STEMPEL LANGSUNG DI ATAS SURAT */}
                  {showSizePositionPanel && (
                    <div className="pt-2.5 mt-2 border-t border-slate-200 space-y-2">
                      <div className="text-[11px] font-bold text-slate-700">
                        Pengaturan Cepat Besar/Kecil &amp; Posisi Geser (X/Y) TTD dan Stempel pada Surat:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeSignatories.map((sig) => (
                          <div
                            key={sig.key}
                            className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-2 text-[10px]"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                              <span className="font-bold text-slate-900">
                                {sig.roleLabel} — {sig.nama}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              {/* Kolom TTD */}
                              <div className="space-y-1 bg-blue-50/40 p-2 rounded-lg border border-blue-100">
                                <div className="flex items-center justify-between font-bold text-blue-900">
                                  <span>Tanda Tangan (TTD)</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleUpdateSignatoryTransform(sig.key, 'ttdUkuran', 64);
                                      handleUpdateSignatoryTransform(sig.key, 'ttdOffsetX', 0);
                                      handleUpdateSignatoryTransform(sig.key, 'ttdOffsetY', 0);
                                    }}
                                    className="text-[9px] text-blue-600 hover:underline cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <div>
                                  <div className="flex justify-between text-slate-600">
                                    <span>Ukuran:</span>
                                    <span className="font-mono font-bold">{sig.ttdUkuran}px</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={24}
                                    max={240}
                                    value={sig.ttdUkuran}
                                    onChange={(e) =>
                                      handleUpdateSignatoryTransform(sig.key, 'ttdUkuran', Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-blue-600 cursor-pointer"
                                  />
                                </div>
                                <div>
                                  <div className="flex justify-between text-slate-600">
                                    <span>Posisi Kiri/Kanan (X):</span>
                                    <span className="font-mono font-bold">{sig.ttdOffsetX}px</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-280}
                                    max={280}
                                    value={sig.ttdOffsetX}
                                    onChange={(e) =>
                                      handleUpdateSignatoryTransform(sig.key, 'ttdOffsetX', Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-blue-600 cursor-pointer"
                                  />
                                </div>
                                <div>
                                  <div className="flex justify-between text-slate-600">
                                    <span>Posisi Atas/Bawah (Y):</span>
                                    <span className="font-mono font-bold">{sig.ttdOffsetY}px</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-160}
                                    max={160}
                                    value={sig.ttdOffsetY}
                                    onChange={(e) =>
                                      handleUpdateSignatoryTransform(sig.key, 'ttdOffsetY', Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-blue-600 cursor-pointer"
                                  />
                                </div>
                              </div>

                              {/* Kolom Stempel */}
                              <div className="space-y-1 bg-indigo-50/40 p-2 rounded-lg border border-indigo-100">
                                <div className="flex items-center justify-between font-bold text-indigo-900">
                                  <span>Stempel</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleUpdateSignatoryTransform(sig.key, 'stempelUkuran', 72);
                                      handleUpdateSignatoryTransform(sig.key, 'stempelOffsetX', -28);
                                      handleUpdateSignatoryTransform(sig.key, 'stempelOffsetY', 0);
                                    }}
                                    className="text-[9px] text-indigo-600 hover:underline cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <div>
                                  <div className="flex justify-between text-slate-600">
                                    <span>Ukuran:</span>
                                    <span className="font-mono font-bold">{sig.stempelUkuran}px</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={24}
                                    max={360}
                                    value={sig.stempelUkuran}
                                    onChange={(e) =>
                                      handleUpdateSignatoryTransform(sig.key, 'stempelUkuran', Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                                  />
                                </div>
                                <div>
                                  <div className="flex justify-between text-slate-600">
                                    <span>Posisi Kiri/Kanan (X):</span>
                                    <span className="font-mono font-bold">{sig.stempelOffsetX}px</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-280}
                                    max={280}
                                    value={sig.stempelOffsetX}
                                    onChange={(e) =>
                                      handleUpdateSignatoryTransform(sig.key, 'stempelOffsetX', Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                                  />
                                </div>
                                <div>
                                  <div className="flex justify-between text-slate-600">
                                    <span>Posisi Atas/Bawah (Y):</span>
                                    <span className="font-mono font-bold">{sig.stempelOffsetY}px</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-160}
                                    max={160}
                                    value={sig.stempelOffsetY}
                                    onChange={(e) =>
                                      handleUpdateSignatoryTransform(sig.key, 'stempelOffsetY', Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  </>
                  )}
                </div>

                {/* KODE NOMOR SURAT & KEPERLUAN SURAT (Collapsible) */}
                <div className="pt-2 border-t border-slate-100 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setIsLetterMetaCollapsed((prev) => !prev)}
                      className="font-bold text-slate-700 hover:text-blue-700 flex items-center gap-1.5 text-[11px] uppercase tracking-wider cursor-pointer text-left min-w-0"
                    >
                      <span>Nomor &amp; Keperluan Surat</span>
                      {isLetterMetaCollapsed && (
                        <span className="font-mono text-[10px] font-semibold text-slate-500 normal-case truncate max-w-[240px]">
                          ({nomorSuratPrefix} • {keperluanSurat})
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLetterMetaCollapsed((prev) => !prev)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {isLetterMetaCollapsed ? (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Buka</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Ciutkan</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!isLetterMetaCollapsed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Kode Nomor Surat</label>
                        <input
                          type="text"
                          value={nomorSuratPrefix}
                          onChange={(e) => setNomorSuratPrefix(e.target.value)}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Keperluan Surat</label>
                        <select
                          value={keperluanSurat}
                          onChange={(e) => setKeperluanSurat(e.target.value)}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-medium"
                        >
                          <option value="Persyaratan Kelulusan / Pengambilan Ijazah & Rapor">
                            Persyaratan Kelulusan / Pengambilan Ijazah
                          </option>
                          <option value="Persyaratan Kenaikan Kelas / Akhir Tahun Ajaran">
                            Persyaratan Kenaikan Kelas / Akhir Tahun Ajaran
                          </option>
                          <option value="Persyaratan Mutasi / Pindah Sekolah">
                            Persyaratan Mutasi / Pindah Sekolah
                          </option>
                          <option value="Persyaratan Purna Tugas / Mutasi Pegawai">
                            Persyaratan Purna Tugas / Mutasi Pegawai
                          </option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
                  </>
                )}
              </div>

              {/* Official Letter Document Sheet(s) */}
              <div
                data-print-paper="true"
                className="bg-white p-6 sm:p-10 rounded-xl border border-slate-300 shadow-sm overflow-x-auto max-h-[820px] overflow-y-auto print-paper-preserve"
              >
                <div
                  id="bebas-pustaka-print-area"
                  data-print-paper="true"
                  style={{
                    fontFamily: 'Arial, Helvetica, sans-serif',
                    fontVariantNumeric: 'lining-nums tabular-nums',
                  }}
                  className="bg-white text-slate-900 max-w-[210mm] mx-auto leading-relaxed space-y-12"
                >
                  {(previewMode === 'SINGLE' && selectedStatus ? [selectedStatus] : targetClearanceItems).map(
                    (statusItem, index, arr) => (
                      <div
                        key={statusItem.member.id}
                        style={{
                          pageBreakAfter: index < arr.length - 1 ? 'always' : 'auto',
                        }}
                        className={`min-h-[255mm] flex flex-col ${
                          index < arr.length - 1 ? 'pb-10 border-b-2 border-dashed border-slate-300 print:border-none' : ''
                        }`}
                      >
                        <div>
                          {/* KOP SURAT RESMI MENGIKUTI PENGATURAN PERPUSTAKAAN (settings) */}
                          <KopSurat settings={settings} formalSerif={true} />

                          <div className="text-center mt-7 mb-7">
                            <h2 className="text-[17px] sm:text-[18px] font-bold underline underline-offset-4 uppercase tracking-normal text-slate-900">
                              SURAT KETERANGAN BEBAS PUSTAKA
                            </h2>
                            <p className="text-[13px] sm:text-[13.5px] text-slate-800 mt-1.5">
                              Nomor: {nomorSuratPrefix} / {statusItem.member.nomorAnggota.replace('AGT-', '')} / {currentYear}
                            </p>
                          </div>

                          <div className="text-[13.5px] sm:text-[14.5px] leading-[1.6] space-y-4 text-justify text-slate-900">
                            <p>
                              Yang bertanda tangan di bawah ini, Pengelola Perpustakaan {bodyNamaSekolah}, menerangkan dengan sesungguhnya bahwa:
                            </p>

                            <table className="w-full text-[13.5px] sm:text-[14.5px] my-3 border-collapse">
                              <tbody>
                                <tr>
                                  <td className="py-1 pl-6 w-44">Nama Lengkap</td>
                                  <td className="py-1 w-4">:</td>
                                  <td className="py-1 font-bold uppercase">{statusItem.member.nama}</td>
                                </tr>
                                <tr>
                                  <td className="py-1 pl-6">Nomor Anggota</td>
                                  <td className="py-1">:</td>
                                  <td className="py-1">{statusItem.member.nomorAnggota}</td>
                                </tr>
                                <tr>
                                  <td className="py-1 pl-6">NIS / NIP</td>
                                  <td className="py-1">:</td>
                                  <td className="py-1">{statusItem.member.nisNip || '-'}</td>
                                </tr>
                                <tr>
                                  <td className="py-1 pl-6">Kategori / Kelas</td>
                                  <td className="py-1">:</td>
                                  <td className="py-1">
                                    {statusItem.member.jenisAnggota} — {statusItem.member.kelas || '-'}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="py-1 pl-6">Keperluan</td>
                                  <td className="py-1">:</td>
                                  <td className="py-1 font-bold">{keperluanSurat}</td>
                                </tr>
                              </tbody>
                            </table>

                            <p>
                              Berdasarkan data sirkulasi pada Sistem Informasi Perpustakaan {bodyNamaSekolah}, nama tersebut di atas dinyatakan:
                            </p>

                            <div
                              className={`rounded-lg border px-4 py-3 text-center font-bold text-[13px] sm:text-[13.5px] leading-snug tracking-normal ${
                                statusItem.isEligible
                                  ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                                  : 'bg-rose-50 border-rose-600 text-rose-900'
                              }`}
                            >
                              {statusItem.isEligible
                                ? 'BEBAS DARI TANGGUNGAN PINJAMAN BUKU DAN DENDA PERPUSTAKAAN'
                                : `MASIH MEMILIKI TANGGUNGAN (${statusItem.borrowedBooksCount} BUKU / DENDA Rp${statusItem.totalUnpaidFine.toLocaleString('id-ID')})`}
                            </div>

                            <p>
                              Demikian Surat Keterangan Bebas Pustaka ini diterbitkan dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.
                            </p>
                          </div>

                          {/* Dynamic Interactive Signatories Block (Left/Center/Right/Justify, Geser Bebas, Tarik Besar-Kecilkan TTD & Stempel) */}
                          <InteractiveSignatureBlock
                            settings={settings}
                            signatories={activeSignatories}
                            onUpdateTransform={handleUpdateSignatoryPatch}
                            onUpdateLayout={(layoutPatch) =>
                              db.updateSettings({ ...settings, ...layoutPatch })
                            }
                            onResetAll={() =>
                              db.updateSettings({
                                ...settings,
                                ...buildResetAllSignatoriesPatch(defaultPetugasList),
                              })
                            }
                            interactive={true}
                            showToolbar={true}
                            className="mt-10 pt-2"
                            textSizeClass="text-[13px] sm:text-[13.5px]"
                            jabatanSuffix=","
                            formalSerif={true}
                          />
                        </div>

                        {/* Footer QR Verification Badge */}
                        <footer className="mt-auto pt-8">
                          <div className="pt-3 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3">
                            <div className="inline-flex items-center gap-3">
                              <div className="p-1 bg-white border border-slate-300 rounded-md shrink-0">
                                <QrCodeRenderer
                                  value={`SMASA-BEBAS-PUSTAKA|${statusItem.member.nomorAnggota}|${statusItem.member.nisNip}|${
                                    statusItem.isEligible ? 'VALID' : 'PENDING'
                                  }|${new Date().toISOString().split('T')[0]}`}
                                  size={52}
                                />
                              </div>
                              <div className="text-[10.5px] text-slate-700 leading-snug space-y-0.5">
                                <div className="font-bold text-slate-900 uppercase tracking-wide">
                                  Terverifikasi Digital
                                </div>
                                <div>
                                  ID: {statusItem.member.nomorAnggota} • NIS/NIP: {statusItem.member.nisNip || '-'} • Status:{' '}
                                  <strong className={statusItem.isEligible ? 'text-emerald-700' : 'text-rose-700'}>
                                    {statusItem.isEligible ? 'BEBAS PUSTAKA' : 'BELUM BEBAS'}
                                  </strong>
                                </div>
                                <div className="text-[10px] italic text-slate-500">
                                  {settings.namaPerpustakaan || `Perpustakaan ${bodyNamaSekolah}`}
                                </div>
                              </div>
                            </div>

                            <div className="text-[10px] text-slate-500 text-right leading-snug ml-auto">
                              <div>Diterbitkan: {todayFormatted}</div>
                              <div className="italic">Pindai QR untuk validasi keaslian</div>
                            </div>
                          </div>
                        </footer>
                      </div>
                    )
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
