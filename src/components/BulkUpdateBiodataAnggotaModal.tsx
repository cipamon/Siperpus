import React, { useState, useMemo } from 'react';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Users,
  Search,
  Filter,
  Save,
  Check,
  RefreshCw,
  Edit3,
  Copy,
  ClipboardCheck,
  Calendar,
  MapPin,
  Phone,
  Mail,
  Fingerprint,
  Info,
} from 'lucide-react';
import { Anggota, JenisAnggota } from '../types';
import { db, normalizeDateInput } from '../services/db';
import {
  exportToExcel,
  exportToCSV,
  parseUploadedFile,
  downloadMemberTemplateExcel,
  downloadMemberTemplateCSV,
  findMemberColumnIndexes,
  normalizeJenisAnggota,
  normalizeStatusAnggota,
  normalizeJenisKelamin,
} from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';

interface BulkUpdateBiodataAnggotaModalProps {
  isOpen: boolean;
  onClose: () => void;
  allMembers: Anggota[];
  initialSelectedMemberIds?: string[];
  onSuccess: (message: string) => void;
}

interface EditableBiodataRow {
  id: string;
  nomorAnggota: string;
  nisNip: string;
  nisn: string;
  nama: string;
  kelas: string;
  jenisAnggota: JenisAnggota;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  noHp: string;
  email: string;
  isModified?: boolean;
}

export const BulkUpdateBiodataAnggotaModal: React.FC<BulkUpdateBiodataAnggotaModalProps> = ({
  isOpen,
  onClose,
  allMembers,
  initialSelectedMemberIds = [],
  onSuccess,
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'excel' | 'grid' | 'batch_fill'>('excel');

  // --- TAB 1: EXCEL / CSV UPLOAD STATE ---
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [parsingError, setParsingError] = useState('');
  const [matchMode, setMatchMode] = useState<'AUTO' | 'NIS' | 'NISN' | 'NAMA'>('AUTO');
  const [unmatchedAction, setUnmatchedAction] = useState<'SKIP' | 'CREATE'>('CREATE');
  const [filterPreviewMode, setFilterPreviewMode] = useState<'ALL' | 'MATCHED' | 'NEW'>('ALL');
  const [selectedFileRowIndices, setSelectedFileRowIndices] = useState<number[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // --- TAB 2: GRID / SPREADSHEET EDITOR STATE ---
  const [gridClassFilter, setGridClassFilter] = useState<string>('ALL');
  const [gridSearchQuery, setGridSearchQuery] = useState('');
  const [gridRows, setGridRows] = useState<EditableBiodataRow[]>(() => {
    return allMembers.map((m) => ({
      id: m.id,
      nomorAnggota: m.nomorAnggota || '',
      nisNip: m.nisNip || '',
      nisn: m.nisn || '',
      nama: m.nama,
      kelas: m.kelas || '-',
      jenisAnggota: m.jenisAnggota,
      tempatLahir: m.tempatLahir || '',
      tanggalLahir: m.tanggalLahir || '',
      alamat: m.alamat || '',
      noHp: m.noHp || '',
      email: m.email || '',
      isModified: false,
    }));
  });
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [rawPastedText, setRawPastedText] = useState('');

  // --- TAB 3: BATCH FILL TOGGLES & INPUTS ---
  const [batchTarget, setBatchTarget] = useState<'SELECTED' | 'CLASS' | 'ALL_EMPTY'>(
    initialSelectedMemberIds.length > 0 ? 'SELECTED' : 'CLASS'
  );
  const [batchClassTarget, setBatchClassTarget] = useState<string>('X-A');
  const [batchAlamatEnabled, setBatchAlamatEnabled] = useState(true);
  const [batchAlamatValue, setBatchAlamatValue] = useState('Kudus, Jawa Tengah');
  const [batchTempatLahirEnabled, setBatchTempatLahirEnabled] = useState(true);
  const [batchTempatLahirValue, setBatchTempatLahirValue] = useState('Kudus');
  const [batchTglLahirEnabled, setBatchTglLahirEnabled] = useState(false);
  const [batchTglLahirValue, setBatchTglLahirValue] = useState('2008-01-01');
  const [batchEmailDomainEnabled, setBatchEmailDomainEnabled] = useState(true);
  const [batchEmailDomainPattern, setBatchEmailDomainPattern] = useState<'nis' | 'nisn' | 'nama'>('nis');
  const [batchEmailDomainSuffix, setBatchEmailDomainSuffix] = useState('@sman1kudus.sch.id');
  const [batchOverwriteExisting, setBatchOverwriteExisting] = useState(false);

  // Available classes for filters
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    allMembers.forEach((m) => {
      if (m.kelas && m.kelas !== '-') set.add(m.kelas);
    });
    return Array.from(set).sort();
  }, [allMembers]);

  // --- PARSE FILE HANDLER (TAB 1) ---
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setParsingError('');

    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0 && parsed.headers.length === 0) {
        throw new Error('File kosong atau tidak memiliki data tabel.');
      }

      const {
        nomorAnggotaCol,
        nisCol,
        nisnCol,
        namaCol: nameCol,
        jenisCol,
        kelasCol,
        noAbsenCol,
        tempatLahirCol: tempatCol,
        tanggalLahirCol: tglLahirCol,
        emailCol,
        fotoCol,
        alamatCol,
        noHpCol: hpCol,
        jkCol,
        statusCol,
        waliKelasCol,
        guruBkCol,
        tanggalDaftarCol,
        masaBerlakuCol,
        tahunAjaranCol,
      } = findMemberColumnIndexes(parsed.headers);

      const getVal = (cols: any[], colIdx: number) =>
        colIdx !== -1 && cols[colIdx] !== undefined && cols[colIdx] !== null
          ? String(cols[colIdx]).trim()
          : '';

      const normalizeName = (s: string) =>
        String(s || '')
          .toUpperCase()
          .replace(/[`'’‘"]/g, '')
          .replace(/[^A-Z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const mapped = parsed.rows
        .map((cols, idx) => {
          if (!cols || cols.every((c) => !c || !String(c).trim())) return null;

          const rawNomorAnggota = getVal(cols, nomorAnggotaCol);
          const rawNama = getVal(cols, nameCol);
          const rawNis = getVal(cols, nisCol);
          const rawNisn = getVal(cols, nisnCol);
          const rawJenis = getVal(cols, jenisCol);
          const rawKelas = getVal(cols, kelasCol);
          const rawNoAbsen = getVal(cols, noAbsenCol);
          const rawTempat = getVal(cols, tempatCol);
          const rawTglLahir = getVal(cols, tglLahirCol);
          const rawEmail = getVal(cols, emailCol);
          const rawFoto = getVal(cols, fotoCol);
          const rawAlamat = getVal(cols, alamatCol);
          const rawHp = getVal(cols, hpCol);
          const rawJk = getVal(cols, jkCol);
          const rawStatus = getVal(cols, statusCol);
          const rawWaliKelas = getVal(cols, waliKelasCol);
          const rawGuruBk = getVal(cols, guruBkCol);
          const rawTglDaftar = getVal(cols, tanggalDaftarCol);
          const rawMasaBerlaku = getVal(cols, masaBerlakuCol);
          const rawTahunAjaran = getVal(cols, tahunAjaranCol);

          // Try matching against existing members
          let matchedMember: Anggota | undefined = undefined;
          const cleanNoAgt = rawNomorAnggota.toLowerCase();
          const cleanNis = rawNis.toLowerCase();
          const cleanNisn = rawNisn.toLowerCase();
          const normName = normalizeName(rawNama);

          if (matchMode === 'AUTO' && cleanNoAgt) {
            matchedMember = allMembers.find(
              (m) => m.nomorAnggota && m.nomorAnggota.trim().toLowerCase() === cleanNoAgt
            );
          }
          if (!matchedMember && (matchMode === 'AUTO' || matchMode === 'NIS')) {
            if (cleanNis) {
              matchedMember = allMembers.find((m) => m.nisNip && m.nisNip.trim().toLowerCase() === cleanNis);
            }
          }
          if (!matchedMember && (matchMode === 'AUTO' || matchMode === 'NISN')) {
            if (cleanNisn) {
              matchedMember = allMembers.find((m) => m.nisn && m.nisn.trim().toLowerCase() === cleanNisn);
            }
          }
          if (!matchedMember && (matchMode === 'AUTO' || matchMode === 'NAMA')) {
            if (normName) {
              matchedMember = allMembers.find((m) => normalizeName(m.nama) === normName);
            }
          }

          const hasUsefulData = Boolean(
            rawNomorAnggota || rawNama || rawNis || rawNisn || rawAlamat || rawTempat || rawTglLahir || rawHp || rawEmail
          );

          return {
            rowNum: idx + 2,
            nomorAnggota: rawNomorAnggota || matchedMember?.nomorAnggota || '',
            nama: rawNama || matchedMember?.nama || '',
            nisNip: rawNis || matchedMember?.nisNip || '',
            nisn: rawNisn || matchedMember?.nisn || '',
            jenisAnggota: rawJenis ? normalizeJenisAnggota(rawJenis) : (matchedMember?.jenisAnggota || 'Siswa'),
            kelas: rawKelas || matchedMember?.kelas || '-',
            noAbsen: rawNoAbsen || matchedMember?.noAbsen || '',
            tempatLahir: rawTempat || matchedMember?.tempatLahir || '',
            tanggalLahir: (rawTglLahir ? normalizeDateInput(rawTglLahir) : '') || matchedMember?.tanggalLahir || '',
            email: rawEmail || matchedMember?.email || '',
            foto: rawFoto || matchedMember?.foto || '',
            alamat: rawAlamat || matchedMember?.alamat || '',
            noHp: rawHp || matchedMember?.noHp || '',
            jenisKelamin: rawJk ? normalizeJenisKelamin(rawJk) : (matchedMember?.jenisKelamin || 'L'),
            status: rawStatus ? normalizeStatusAnggota(rawStatus) : (matchedMember?.status || 'AKTIF'),
            waliKelas: rawWaliKelas || matchedMember?.waliKelas || '',
            guruBk: rawGuruBk || matchedMember?.guruBk || '',
            tanggalDaftar: (rawTglDaftar ? normalizeDateInput(rawTglDaftar) : '') || matchedMember?.tanggalDaftar || '',
            masaBerlaku: (rawMasaBerlaku ? normalizeDateInput(rawMasaBerlaku) : '') || matchedMember?.masaBerlaku || '',
            tahunAjaran: rawTahunAjaran || matchedMember?.tahunAjaran || '',
            matchedMember,
            statusMatch: matchedMember ? 'MATCHED' : 'NEW',
            isValid: hasUsefulData,
          };
        })
        .filter(Boolean) as any[];

      setParsedRows(mapped);
      setSelectedFileRowIndices(mapped.map((_, i) => i));
    } catch (err: any) {
      setParsingError(err.message || 'Gagal memproses file.');
      setParsedRows([]);
    }
  };

  // Execute Excel/CSV Import & Update
  const handleExecuteFileImport = () => {
    setIsProcessing(true);
    try {
      const selectedRows = parsedRows.filter((_, idx) => selectedFileRowIndices.includes(idx));
      if (selectedRows.length === 0) {
        setParsingError('Pilih minimal satu baris anggota.');
        setIsProcessing(false);
        return;
      }

      // 1. Separate into update targets and new member creates
      const toUpdate = selectedRows.filter((r) => r.matchedMember);
      const toCreate = selectedRows.filter((r) => !r.matchedMember && r.nama && r.nama.trim().length > 0);

      let updatedCount = 0;
      let createdCount = 0;

      // Update existing
      if (toUpdate.length > 0) {
        const updatePayload = toUpdate.map((r) => ({
          id: r.matchedMember.id,
          nomorAnggota: r.nomorAnggota || r.matchedMember.nomorAnggota,
          nisNip: r.nisNip || r.matchedMember.nisNip,
          nisn: r.nisn || r.matchedMember.nisn,
          nama: r.nama || r.matchedMember.nama,
          jenisAnggota: r.jenisAnggota || r.matchedMember.jenisAnggota,
          kelas: r.kelas !== '-' ? r.kelas : r.matchedMember.kelas,
          noAbsen: r.noAbsen || undefined,
          tempatLahir: r.tempatLahir || undefined,
          tanggalLahir: r.tanggalLahir || undefined,
          alamat: r.alamat || undefined,
          noHp: r.noHp || undefined,
          email: r.email || undefined,
          foto: r.foto || undefined,
          jenisKelamin: r.jenisKelamin,
          status: r.status || undefined,
          waliKelas: r.waliKelas || undefined,
          guruBk: r.guruBk || undefined,
          tanggalDaftar: r.tanggalDaftar || undefined,
          masaBerlaku: r.masaBerlaku || undefined,
          tahunAjaran: r.tahunAjaran || undefined,
        }));
        const res = db.batchUpdateMemberBiodata(updatePayload);
        updatedCount = res.matchedCount;
      }

      // Create new members if allowed
      if (unmatchedAction === 'CREATE' && toCreate.length > 0) {
        const createPayload = toCreate.map((r) => ({
          nomorAnggota: r.nomorAnggota || '',
          nisNip: r.nisNip || '',
          nisn: r.nisn || '',
          nama: r.nama,
          jenisAnggota: (r.jenisAnggota || 'Siswa') as JenisAnggota,
          kelas: r.kelas === '-' ? (r.jenisAnggota === 'Siswa' ? 'X-A' : '-') : r.kelas,
          noAbsen: r.noAbsen || '',
          rombel: '1',
          jenisKelamin: r.jenisKelamin,
          tempatLahir: r.tempatLahir || 'Kudus',
          tanggalLahir: r.tanggalLahir || '2008-01-01',
          alamat: r.alamat || 'Kudus, Jawa Tengah',
          noHp: r.noHp || '',
          email: r.email || '',
          foto: r.foto || '',
          waliKelas: r.waliKelas || '',
          guruBk: r.guruBk || '',
          tanggalDaftar: r.tanggalDaftar || new Date().toISOString().split('T')[0],
          masaBerlaku: r.masaBerlaku || '',
          tahunAjaran: r.tahunAjaran || '',
          status: (r.status || 'AKTIF') as any,
          keterangan: 'Impor Biodata Massal ' + uploadedFileName,
        }));
        const createRes = db.importMembers(createPayload, { createAccounts: true });
        createdCount = createRes.success;
      }

      const msg = `Berhasil! Biodata ${updatedCount} anggota berhasil diperbarui${
        createdCount > 0 ? `, dan ${createdCount} anggota baru berhasil ditambahkan` : ''
      }.`;

      voiceNotifier.notify({
        type: 'success',
        title: 'Pembaruan Biodata Massal Selesai',
        message: msg,
      });

      onSuccess(msg);
      onClose();
    } catch (err: any) {
      setParsingError(err.message || 'Gagal menyimpan pembaruan massal.');
    } finally {
      setIsProcessing(false);
    }
  };

  // --- TAB 2: GRID / SPREADSHEET EDITOR HANDLERS ---
  const filteredGridRows = useMemo(() => {
    return gridRows.filter((r) => {
      const matchClass = gridClassFilter === 'ALL' || r.kelas === gridClassFilter;
      const matchQuery =
        !gridSearchQuery ||
        r.nama.toLowerCase().includes(gridSearchQuery.toLowerCase()) ||
        r.nisNip.includes(gridSearchQuery) ||
        r.nisn.includes(gridSearchQuery) ||
        r.alamat.toLowerCase().includes(gridSearchQuery.toLowerCase());
      return matchClass && matchQuery;
    });
  }, [gridRows, gridClassFilter, gridSearchQuery]);

  const handleGridCellChange = (id: string, field: keyof EditableBiodataRow, val: string) => {
    setGridRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        return {
          ...row,
          [field]: val,
          isModified: true,
        };
      })
    );
  };

  const handleSaveGridChanges = () => {
    const modifiedRows = gridRows.filter((r) => r.isModified);
    if (modifiedRows.length === 0) {
      alert('Tidak ada perubahan biodata yang perlu disimpan.');
      return;
    }

    const payload = modifiedRows.map((r) => ({
      id: r.id,
      nisNip: r.nisNip,
      nisn: r.nisn,
      nama: r.nama,
      kelas: r.kelas,
      tempatLahir: r.tempatLahir,
      tanggalLahir: normalizeDateInput(r.tanggalLahir),
      alamat: r.alamat,
      noHp: r.noHp,
      email: r.email,
    }));

    const res = db.batchUpdateMemberBiodata(payload);
    const msg = `Berhasil menyimpan perubahan biodata untuk ${res.matchedCount} anggota (${res.updatedFieldsCount} field diperbarui).`;
    voiceNotifier.notify({
      type: 'success',
      title: 'Biodata Berhasil Disimpan',
      message: msg,
    });
    onSuccess(msg);
    onClose();
  };

  // Paste handler: parse TSV copied from Excel/Spreadsheets
  const handleExecutePastedData = () => {
    if (!rawPastedText.trim()) return;
    const lines = rawPastedText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) return;

    // Detect if first line is a header
    let startIndex = 0;
    const firstLineLower = lines[0].toLowerCase();
    if (
      firstLineLower.includes('nama') ||
      firstLineLower.includes('nis') ||
      firstLineLower.includes('alamat') ||
      firstLineLower.includes('lahir')
    ) {
      startIndex = 1;
    }

    const linesToProcess = lines.slice(startIndex);
    let matchedInGridCount = 0;

    setGridRows((prev) => {
      const next = [...prev];
      linesToProcess.forEach((line, idx) => {
        const cols = line.split('\t').map((c) => c.trim());
        if (cols.length < 2) return;

        // Try to match row by NIS or Name in current grid
        let targetIdx = -1;
        const candidateKey = cols[0].toLowerCase();

        // Check if cols[0] is NIS/NIP or NISN
        targetIdx = next.findIndex(
          (r) =>
            r.nisNip.toLowerCase() === candidateKey ||
            r.nisn.toLowerCase() === candidateKey ||
            r.nomorAnggota.toLowerCase() === candidateKey
        );

        // If not matched by first col, check by second col
        if (targetIdx === -1 && cols.length > 1) {
          const secondKey = cols[1].toLowerCase();
          targetIdx = next.findIndex(
            (r) =>
              r.nisNip.toLowerCase() === secondKey ||
              r.nisn.toLowerCase() === secondKey ||
              r.nama.toLowerCase() === secondKey
          );
        }

        // If still not matched, fallback to positional matching with filtered rows!
        if (targetIdx === -1 && idx < filteredGridRows.length) {
          const positionalId = filteredGridRows[idx]?.id;
          targetIdx = next.findIndex((r) => r.id === positionalId);
        }

        if (targetIdx !== -1) {
          matchedInGridCount++;
          // Intelligent column assignment based on formats
          cols.forEach((colVal) => {
            if (!colVal) return;
            // NISN (10 digits)
            if (/^\d{10}$/.test(colVal)) {
              next[targetIdx].nisn = colVal;
              next[targetIdx].isModified = true;
            }
            // Phone number
            else if (/^(08|\+628)\d{8,12}$/.test(colVal.replace(/[-\s]/g, ''))) {
              next[targetIdx].noHp = colVal;
              next[targetIdx].isModified = true;
            }
            // Email
            else if (/^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/.test(colVal)) {
              next[targetIdx].email = colVal;
              next[targetIdx].isModified = true;
            }
            // Date of birth
            else if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(colVal) || /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(colVal)) {
              next[targetIdx].tanggalLahir = normalizeDateInput(colVal);
              next[targetIdx].isModified = true;
            }
            // Address if contains typical address keywords
            else if (/(jl\.|jalan|rt|rw|desa|kel|kec|kab|perum|blok|gang)/i.test(colVal) || colVal.length > 15) {
              next[targetIdx].alamat = colVal;
              next[targetIdx].isModified = true;
            }
            // Place of birth (single/double capitalized word, not address)
            else if (/^[A-Za-z\s]{3,20}$/.test(colVal) && !/^(siswa|guru|aktif|laki|perempuan)/i.test(colVal)) {
              if (!next[targetIdx].tempatLahir) {
                next[targetIdx].tempatLahir = colVal;
                next[targetIdx].isModified = true;
              }
            }
          });
        }
      });
      return next;
    });

    setShowPasteModal(false);
    setRawPastedText('');
    alert(`Berhasil memetakan data paste ke ${matchedInGridCount} baris anggota.`);
  };

  // --- TAB 3: BATCH FILL EXECUTION ---
  const handleExecuteBatchFill = () => {
    let targets: Anggota[] = [];
    if (batchTarget === 'SELECTED') {
      targets = allMembers.filter((m) => initialSelectedMemberIds.includes(m.id));
      if (targets.length === 0) {
        alert('Tidak ada anggota yang dipilih dari tabel utama.');
        return;
      }
    } else if (batchTarget === 'CLASS') {
      targets = allMembers.filter((m) => m.kelas === batchClassTarget);
      if (targets.length === 0) {
        alert(`Tidak ada anggota di kelas ${batchClassTarget}.`);
        return;
      }
    } else {
      // ALL_EMPTY: all members who lack address or contact
      targets = allMembers.filter(
        (m) =>
          !m.alamat ||
          m.alamat.trim() === 'Kudus' ||
          !m.tempatLahir ||
          !m.nisn ||
          !m.email
      );
    }

    if (targets.length === 0) {
      alert('Tidak ada data anggota yang cocok dengan target ini.');
      return;
    }

    const payload = targets.map((m) => {
      let alamat: string | undefined = undefined;
      let tempatLahir: string | undefined = undefined;
      let tanggalLahir: string | undefined = undefined;
      let email: string | undefined = undefined;

      if (batchAlamatEnabled && batchAlamatValue.trim()) {
        if (batchOverwriteExisting || !m.alamat || m.alamat === 'Kudus') {
          alamat = batchAlamatValue.trim();
        }
      }

      if (batchTempatLahirEnabled && batchTempatLahirValue.trim()) {
        if (batchOverwriteExisting || !m.tempatLahir) {
          tempatLahir = batchTempatLahirValue.trim();
        }
      }

      if (batchTglLahirEnabled && batchTglLahirValue.trim()) {
        if (batchOverwriteExisting || !m.tanggalLahir || m.tanggalLahir === '2008-01-01') {
          tanggalLahir = normalizeDateInput(batchTglLahirValue.trim());
        }
      }

      if (batchEmailDomainEnabled) {
        if (batchOverwriteExisting || !m.email) {
          const suffix = batchEmailDomainSuffix.startsWith('@')
            ? batchEmailDomainSuffix
            : `@${batchEmailDomainSuffix}`;
          if (batchEmailDomainPattern === 'nis' && m.nisNip) {
            email = `${m.nisNip.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}${suffix}`;
          } else if (batchEmailDomainPattern === 'nisn' && m.nisn) {
            email = `${m.nisn.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}${suffix}`;
          } else {
            const cleanName = m.nama
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '')
              .slice(0, 15);
            email = `${cleanName}${suffix}`;
          }
        }
      }

      return {
        id: m.id,
        alamat,
        tempatLahir,
        tanggalLahir,
        email,
      };
    });

    const res = db.batchUpdateMemberBiodata(payload);
    const msg = `Pengisian massal selesai! Berhasil memperbarui biodata ${res.matchedCount} anggota (${res.updatedFieldsCount} field terisi).`;
    voiceNotifier.notify({
      type: 'success',
      title: 'Pengisian Biodata Massal Berhasil',
      message: msg,
    });
    onSuccess(msg);
    onClose();
  };

  // --- DOWNLOAD TEMPLATES ---
  const handleDownloadTemplateExcel = () => {
    downloadMemberTemplateExcel();
    voiceNotifier.notify({
      type: 'success',
      title: 'Template Excel Diunduh',
      message: 'Format template Excel biodata anggota (NISN, Alamat, TTL, No HP, Email) berhasil diunduh.',
    });
  };

  const handleDownloadTemplateCSV = () => {
    downloadMemberTemplateCSV();
    voiceNotifier.notify({
      type: 'success',
      title: 'Template CSV Diunduh',
      message: 'Format template CSV biodata anggota SMASA berhasil diunduh.',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg flex items-center gap-2">
                <span>Input & Update Biodata Anggota Massal</span>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Dapodik & Siswa
                </span>
              </h3>
              <p className="text-xs text-blue-200 mt-0.5">
                Perbarui alamat, NISN, tempat & tanggal lahir, no. HP, dan email ratusan siswa/guru secara serentak.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 flex-wrap shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('excel')}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'excel'
                  ? 'border-blue-600 text-blue-600 bg-white rounded-t-lg shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              <span>Impor Excel / CSV (Dapodik)</span>
            </button>

            <button
              onClick={() => setActiveTab('grid')}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'grid'
                  ? 'border-blue-600 text-blue-600 bg-white rounded-t-lg shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Spreadsheet Editor & Paste Massal</span>
            </button>

            <button
              onClick={() => setActiveTab('batch_fill')}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'batch_fill'
                  ? 'border-blue-600 text-blue-600 bg-white rounded-t-lg shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Pengisian Nilai Serentak (Batch Fill)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pb-2 sm:pb-0">
            <a
              href="/api/templates/download?type=member_excel&format=xlsx"
              download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleDownloadTemplateExcel()}
              className="text-xs text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-colors no-underline cursor-pointer"
              title="Unduh Format Template Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Template Excel</span>
            </a>
            <a
              href="/api/templates/download?type=member_csv&format=csv"
              download="Template_Biodata_Massal_Anggota_SMASA.csv"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleDownloadTemplateCSV()}
              className="text-xs text-blue-700 hover:text-blue-800 font-bold flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors no-underline cursor-pointer"
              title="Unduh Format Template CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template CSV</span>
            </a>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* ===================== TAB 1: EXCEL / CSV ===================== */}
          {activeTab === 'excel' && (
            <div className="space-y-4">
              {/* Dropzone */}
              <div className="border-2 border-dashed border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50/70 transition-all rounded-2xl p-6 text-center cursor-pointer relative">
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <UploadCloud className="w-10 h-10 text-indigo-600 mx-auto mb-2 animate-bounce duration-1000" />
                <h4 className="font-extrabold text-sm sm:text-base text-slate-800">
                  {uploadedFileName ? uploadedFileName : 'Klik atau Tarik File Excel / CSV Dapodik ke Sini'}
                </h4>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl mx-auto">
                  Mendukung file ekspor dari Dapodik, EMIS, Excel atau Google Sheets. Kolom yang dikenali (20 kolom):
                  <strong> Nomor Anggota, NIS, NISN, Nama, Jenis Anggota, Kelas, No Absen, Tempat Lahir, Tanggal Lahir, Email, Foto, ALAMAT, NO_HP, JENIS_KELAMIN, Status, Wali Kelas, Guru BK, Tanggal Daftar, Masa Berlaku, Tahun Ajaran</strong>.
                </p>
              </div>

              {/* Quick Template Download Banner */}
              <div className="p-3 bg-gradient-to-r from-emerald-50 to-blue-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 flex-wrap shadow-2xs">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-slate-800 font-bold text-xs">
                    Unduh format template resmi untuk input/update massal NISN, Alamat, TTL, No HP, dan Email:
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/api/templates/download?type=member_excel&format=xlsx"
                    download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDownloadTemplateExcel()}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer no-underline"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Template Excel (.xlsx)</span>
                  </a>
                  <a
                    href="/api/templates/download?type=member_csv&format=csv"
                    download="Template_Biodata_Massal_Anggota_SMASA.csv"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDownloadTemplateCSV()}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer no-underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Template CSV (.csv)</span>
                  </a>
                </div>
              </div>

              {parsingError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{parsingError}</span>
                </div>
              )}

              {/* Parsing Options & Summary */}
              {parsedRows.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-700">Metode Pencocokan Anggota:</span>
                      <select
                        value={matchMode}
                        onChange={(e) => setMatchMode(e.target.value as any)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold"
                      >
                        <option value="AUTO">Otomatis (NISN $\rightarrow$ NIS $\rightarrow$ Nama)</option>
                        <option value="NISN">Hanya Berdasarkan NISN</option>
                        <option value="NIS">Hanya Berdasarkan NIS / NIP</option>
                        <option value="NAMA">Hanya Berdasarkan Nama Lengkap</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-700">Jika Belum Terdaftar:</span>
                      <select
                        value={unmatchedAction}
                        onChange={(e) => setUnmatchedAction(e.target.value as any)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold"
                      >
                        <option value="CREATE">Tambahkan Sebagai Anggota Baru</option>
                        <option value="SKIP">Lewati (Hanya Perbarui yang Ada)</option>
                      </select>
                    </div>
                  </div>

                  {/* Summary badges */}
                  <div className="flex items-center gap-3 pt-2 border-t border-slate-200 text-xs">
                    <span className="text-slate-600">Total Baris: <strong>{parsedRows.length}</strong></span>
                    <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full font-bold">
                      Cocok di Database: {parsedRows.filter((r) => r.matchedMember).length}
                    </span>
                    <span className="text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full font-bold">
                      Calon Anggota Baru: {parsedRows.filter((r) => !r.matchedMember).length}
                    </span>
                  </div>

                  {/* Preview Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 text-[11px] font-bold sticky top-0 z-10">
                        <tr>
                          <th className="py-2 px-2.5 text-center w-8">
                            <input
                              type="checkbox"
                              checked={selectedFileRowIndices.length === parsedRows.length}
                              onChange={() => {
                                if (selectedFileRowIndices.length === parsedRows.length) {
                                  setSelectedFileRowIndices([]);
                                } else {
                                  setSelectedFileRowIndices(parsedRows.map((_, i) => i));
                                }
                              }}
                              className="rounded text-blue-600 cursor-pointer"
                            />
                          </th>
                          <th className="py-2 px-2.5">Status</th>
                          <th className="py-2 px-2.5">Nama & Kelas</th>
                          <th className="py-2 px-2.5">NISN / NIS</th>
                          <th className="py-2 px-2.5">Tempat & Tanggal Lahir</th>
                          <th className="py-2 px-2.5">Alamat Tempat Tinggal</th>
                          <th className="py-2 px-2.5">No HP / WhatsApp</th>
                          <th className="py-2 px-2.5">Email</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {parsedRows.map((r, idx) => {
                          const isChecked = selectedFileRowIndices.includes(idx);
                          return (
                            <tr key={idx} className={isChecked ? 'hover:bg-blue-50/30' : 'bg-slate-50 opacity-60'}>
                              <td className="py-2 px-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setSelectedFileRowIndices((prev) =>
                                      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                                    );
                                  }}
                                  className="rounded text-blue-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-2 px-2.5">
                                {r.matchedMember ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    Update
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                    Baru
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2.5 font-bold text-slate-900">
                                <div>{r.nama}</div>
                                <div className="text-[10px] text-slate-500 font-normal">{r.kelas}</div>
                              </td>
                              <td className="py-2 px-2.5 font-mono text-[10px]">
                                <div className="text-blue-900 font-bold">NISN: {r.nisn || '-'}</div>
                                <div className="text-slate-500">NIS: {r.nisNip || '-'}</div>
                              </td>
                              <td className="py-2 px-2.5">
                                <div className="font-semibold text-slate-800">{r.tempatLahir || '-'}</div>
                                <div className="text-[10px] text-slate-500">{r.tanggalLahir || '-'}</div>
                              </td>
                              <td className="py-2 px-2.5 max-w-[180px] truncate text-slate-700" title={r.alamat}>
                                {r.alamat || '-'}
                              </td>
                              <td className="py-2 px-2.5 font-mono text-slate-700">{r.noHp || '-'}</td>
                              <td className="py-2 px-2.5 text-slate-700 max-w-[140px] truncate" title={r.email}>
                                {r.email || '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      onClick={handleExecuteFileImport}
                      disabled={isProcessing || selectedFileRowIndices.length === 0}
                      className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>Terapkan Pembaruan ke {selectedFileRowIndices.length} Anggota</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 2: GRID / SPREADSHEET EDITOR ===================== */}
          {activeTab === 'grid' && (
            <div className="space-y-4">
              {/* Filter & Action Toolbar */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 flex-wrap flex-1">
                  <div className="flex items-center gap-1.5">
                    <Filter className="w-4 h-4 text-slate-400" />
                    <span className="font-bold text-slate-700">Filter Kelas:</span>
                    <select
                      value={gridClassFilter}
                      onChange={(e) => setGridClassFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold"
                    >
                      <option value="ALL">Semua Kelas ({allMembers.length} anggota)</option>
                      {availableClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          Kelas {cls} ({allMembers.filter((m) => m.kelas === cls).length})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari nama, NIS, atau alamat..."
                      value={gridSearchQuery}
                      onChange={(e) => setGridSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowPasteModal(true)}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Paste data kolom dari Microsoft Excel atau Google Sheets langsung"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Paste dari Excel</span>
                  </button>

                  <button
                    onClick={handleSaveGridChanges}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      Simpan Perubahan (
                      {gridRows.filter((r) => r.isModified).length})
                    </span>
                  </button>
                </div>
              </div>

              {/* Paste helper modal */}
              {showPasteModal && (
                <div className="p-4 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold text-xs text-indigo-950 flex items-center gap-1.5">
                      <Copy className="w-4 h-4 text-indigo-600" />
                      <span>Paste Kolom Excel ke Sini (Ctrl+V)</span>
                    </h5>
                    <button
                      onClick={() => setShowPasteModal(false)}
                      className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                    >
                      Batal
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Buka file Excel/Google Sheets Anda, blok baris/kolom (misal kolom NISN, Tempat Lahir, Tgl Lahir, Alamat, HP, Email), lalu tekan <strong>Ctrl+C</strong> dan paste di kotak bawah:
                  </p>
                  <textarea
                    rows={4}
                    value={rawPastedText}
                    onChange={(e) => setRawPastedText(e.target.value)}
                    placeholder="Contoh format yang di-paste dari Excel:&#10;12410	0081234561	Kudus	2008-05-15	Jl. Kauman 12	081234567890	ahmad@sman1kudus.sch.id&#10;12411	0081234562	Semarang	2007-08-20	Jl. Demaan 45	081234567891	bunga@sman1kudus.sch.id"
                    className="w-full p-2.5 bg-white border border-indigo-300 rounded-lg text-xs font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={handleExecutePastedData}
                      disabled={!rawPastedText.trim()}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Terapkan Data Paste ke Baris Tabel
                    </button>
                  </div>
                </div>
              )}

              {/* Spreadsheet Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] font-bold sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-2.5 w-10 text-center">#</th>
                      <th className="py-2 px-2.5 min-w-[150px]">Nama & Kelas</th>
                      <th className="py-2 px-2.5 min-w-[110px]">NISN</th>
                      <th className="py-2 px-2.5 min-w-[120px]">Tempat Lahir</th>
                      <th className="py-2 px-2.5 min-w-[130px]">Tanggal Lahir</th>
                      <th className="py-2 px-2.5 min-w-[200px]">Alamat Lengkap</th>
                      <th className="py-2 px-2.5 min-w-[130px]">No. WhatsApp / HP</th>
                      <th className="py-2 px-2.5 min-w-[170px]">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {filteredGridRows.map((r, idx) => {
                      return (
                        <tr
                          key={r.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            r.isModified ? 'bg-amber-50/50' : ''
                          }`}
                        >
                          <td className="py-1.5 px-2.5 text-center text-slate-400 font-mono text-[10px]">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-2.5">
                            <div className="font-bold text-slate-900 leading-tight">{r.nama}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {r.kelas} • NIS: {r.nisNip || '-'}
                            </div>
                          </td>
                          {/* NISN */}
                          <td className="py-1 px-1.5">
                            <input
                              type="text"
                              value={r.nisn}
                              onChange={(e) => handleGridCellChange(r.id, 'nisn', e.target.value)}
                              placeholder="00xxxxxxxx"
                              className="w-full px-2 py-1 border border-slate-200 focus:border-blue-500 rounded text-xs font-mono bg-white"
                            />
                          </td>
                          {/* Tempat Lahir */}
                          <td className="py-1 px-1.5">
                            <input
                              type="text"
                              value={r.tempatLahir}
                              onChange={(e) => handleGridCellChange(r.id, 'tempatLahir', e.target.value)}
                              placeholder="Kudus"
                              className="w-full px-2 py-1 border border-slate-200 focus:border-blue-500 rounded text-xs bg-white"
                            />
                          </td>
                          {/* Tanggal Lahir */}
                          <td className="py-1 px-1.5">
                            <input
                              type="text"
                              value={r.tanggalLahir}
                              onChange={(e) => handleGridCellChange(r.id, 'tanggalLahir', e.target.value)}
                              placeholder="YYYY-MM-DD"
                              className="w-full px-2 py-1 border border-slate-200 focus:border-blue-500 rounded text-xs font-mono bg-white"
                            />
                          </td>
                          {/* Alamat */}
                          <td className="py-1 px-1.5">
                            <input
                              type="text"
                              value={r.alamat}
                              onChange={(e) => handleGridCellChange(r.id, 'alamat', e.target.value)}
                              placeholder="Alamat domisili..."
                              className="w-full px-2 py-1 border border-slate-200 focus:border-blue-500 rounded text-xs bg-white"
                            />
                          </td>
                          {/* No HP */}
                          <td className="py-1 px-1.5">
                            <input
                              type="text"
                              value={r.noHp}
                              onChange={(e) => handleGridCellChange(r.id, 'noHp', e.target.value)}
                              placeholder="08xxxxxxxxxx"
                              className="w-full px-2 py-1 border border-slate-200 focus:border-blue-500 rounded text-xs font-mono bg-white"
                            />
                          </td>
                          {/* Email */}
                          <td className="py-1 px-1.5">
                            <input
                              type="email"
                              value={r.email}
                              onChange={(e) => handleGridCellChange(r.id, 'email', e.target.value)}
                              placeholder="siswa@sman1kudus.sch.id"
                              className="w-full px-2 py-1 border border-slate-200 focus:border-blue-500 rounded text-xs bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================== TAB 3: BATCH FILL ===================== */}
          {activeTab === 'batch_fill' && (
            <div className="max-w-2xl mx-auto space-y-5 py-2">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-xs text-blue-900 leading-relaxed">
                  <strong>Pengisian Nilai Serentak (Batch Fill)</strong> sangat memudahkan pengisian data yang seragam untuk banyak siswa sekaligus, seperti mengisi kota tempat lahir ('Kudus'), alamat domisili bersama, atau menghasilkan email sekolah resmi otomatis.
                </div>
              </div>

              {/* Target Selector */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h5 className="font-bold text-xs text-slate-800">1. Tentukan Kelompok Anggota Target:</h5>
                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="batchTarget"
                      checked={batchTarget === 'SELECTED'}
                      onChange={() => setBatchTarget('SELECTED')}
                      className="text-blue-600"
                    />
                    <span>
                      Hanya untuk <strong>{initialSelectedMemberIds.length} Anggota yang Sedang Dicentang</strong> di tabel utama
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="batchTarget"
                      checked={batchTarget === 'CLASS'}
                      onChange={() => setBatchTarget('CLASS')}
                      className="text-blue-600"
                    />
                    <span>Seluruh Siswa di Kelas Tertentu:</span>
                    <select
                      value={batchClassTarget}
                      onChange={(e) => {
                        setBatchClassTarget(e.target.value);
                        setBatchTarget('CLASS');
                      }}
                      className="px-2 py-1 bg-white border border-slate-300 rounded font-bold text-xs"
                    >
                      {availableClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          Kelas {cls} ({allMembers.filter((m) => m.kelas === cls).length} anggota)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="batchTarget"
                      checked={batchTarget === 'ALL_EMPTY'}
                      onChange={() => setBatchTarget('ALL_EMPTY')}
                      className="text-blue-600"
                    />
                    <span>Semua Anggota yang Datanya Masih Kosong / Default</span>
                  </label>
                </div>
              </div>

              {/* Fields to Fill */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h5 className="font-bold text-xs text-slate-800">2. Pilih Nilai yang Ingin Diisi Serentak:</h5>

                <div className="space-y-3 pt-1 text-xs">
                  {/* Set Alamat */}
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="checkAlamat"
                      checked={batchAlamatEnabled}
                      onChange={(e) => setBatchAlamatEnabled(e.target.checked)}
                      className="mt-1 rounded text-blue-600"
                    />
                    <div className="flex-1">
                      <label htmlFor="checkAlamat" className="font-bold text-slate-800 block cursor-pointer">
                        Set Alamat Domisili Bersama
                      </label>
                      <input
                        type="text"
                        disabled={!batchAlamatEnabled}
                        value={batchAlamatValue}
                        onChange={(e) => setBatchAlamatValue(e.target.value)}
                        placeholder="Contoh: Kudus, Jawa Tengah"
                        className="mt-1 w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Set Tempat Lahir */}
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="checkTempat"
                      checked={batchTempatLahirEnabled}
                      onChange={(e) => setBatchTempatLahirEnabled(e.target.checked)}
                      className="mt-1 rounded text-blue-600"
                    />
                    <div className="flex-1">
                      <label htmlFor="checkTempat" className="font-bold text-slate-800 block cursor-pointer">
                        Set Tempat Lahir Bersama
                      </label>
                      <input
                        type="text"
                        disabled={!batchTempatLahirEnabled}
                        value={batchTempatLahirValue}
                        onChange={(e) => setBatchTempatLahirValue(e.target.value)}
                        placeholder="Contoh: Kudus"
                        className="mt-1 w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Set Tanggal Lahir Default */}
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="checkTgl"
                      checked={batchTglLahirEnabled}
                      onChange={(e) => setBatchTglLahirEnabled(e.target.checked)}
                      className="mt-1 rounded text-blue-600"
                    />
                    <div className="flex-1">
                      <label htmlFor="checkTgl" className="font-bold text-slate-800 block cursor-pointer">
                        Set Tanggal Lahir Default
                      </label>
                      <input
                        type="date"
                        disabled={!batchTglLahirEnabled}
                        value={batchTglLahirValue}
                        onChange={(e) => setBatchTglLahirValue(e.target.value)}
                        className="mt-1 w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Generate Email Otomatis */}
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="checkEmail"
                      checked={batchEmailDomainEnabled}
                      onChange={(e) => setBatchEmailDomainEnabled(e.target.checked)}
                      className="mt-1 rounded text-blue-600"
                    />
                    <div className="flex-1">
                      <label htmlFor="checkEmail" className="font-bold text-slate-800 block cursor-pointer">
                        Generate Email Sekolah Otomatis
                      </label>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <select
                          disabled={!batchEmailDomainEnabled}
                          value={batchEmailDomainPattern}
                          onChange={(e) => setBatchEmailDomainPattern(e.target.value as any)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold disabled:opacity-50"
                        >
                          <option value="nis">&#123;NIS&#125;@domain</option>
                          <option value="nisn">&#123;NISN&#125;@domain</option>
                          <option value="nama">&#123;NamaSiswa&#125;@domain</option>
                        </select>
                        <input
                          type="text"
                          disabled={!batchEmailDomainEnabled}
                          value={batchEmailDomainSuffix}
                          onChange={(e) => setBatchEmailDomainSuffix(e.target.value)}
                          placeholder="@sman1kudus.sch.id"
                          className="flex-1 min-w-[180px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Overwrite existing toggle */}
                  <div className="pt-2 border-t border-slate-200">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={batchOverwriteExisting}
                        onChange={(e) => setBatchOverwriteExisting(e.target.checked)}
                        className="rounded text-blue-600"
                      />
                      <span>
                        Timpa data yang sudah ada (jika tidak dicentang, hanya mengisi field yang masih kosong)
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={handleExecuteBatchFill}
                  className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Jalankan Pengisian Nilai Serentak</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            Total Anggota Terdaftar: <strong className="text-slate-800">{allMembers.length}</strong> orang
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
