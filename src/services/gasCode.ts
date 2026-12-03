export interface GasFile {
  name: string;
  type: 'server' | 'html';
  description: string;
  code: string;
}

export const GAS_FILES: GasFile[] = [
  {
    name: 'Config.gs',
    type: 'server',
    description: 'Konfigurasi perpustakaan, nama sheet, header tabel, dan konstanta sistem',
    code: `/**
 * SIPERPUS SMASA KUDUS - Sistem Informasi Perpustakaan SMA Negeri 1 Kudus
 * Config.gs - Konfigurasi Utama & Skema Tabel Google Sheets
 */

const CONFIG = {
  APP_NAME: "SIPERPUS SMASA KUDUS",
  SCHOOL_NAME: "SMA Negeri 1 Kudus",
  LIBRARY_NAME: "Perpustakaan SMA Negeri 1 Kudus",
  TAGLINE: "Bersinergi • Berinovasi • Berprestasi",
  
  SHEET_NAMES: {
    SETTINGS: "SETTINGS",
    USERS: "USERS",
    ANGGOTA: "ANGGOTA",
    KELAS: "KELAS",
    BUKU: "BUKU",
    EKSEMPLAR: "EKSEMPLAR",
    PENGARANG: "PENGARANG",
    PENERBIT: "PENERBIT",
    SUBJEK: "SUBJEK",
    KATEGORI: "KATEGORI",
    RAK: "RAK",
    PEMINJAMAN: "PEMINJAMAN",
    DETAIL_PEMINJAMAN: "DETAIL_PEMINJAMAN",
    PENGEMBALIAN: "PENGEMBALIAN",
    DENDA: "DENDA",
    KUNJUNGAN: "KUNJUNGAN",
    REQUEST_BUKU: "REQUEST_BUKU",
    LOG_AKTIVITAS: "LOG_AKTIVITAS"
  },

  HEADERS: {
    SETTINGS: ["KEY", "VALUE", "DESCRIPTION", "UPDATED_AT"],
    USERS: ["ID_USER", "USERNAME", "PASSWORD_HASH", "NAMA", "ROLE", "EMAIL", "STATUS", "LAST_LOGIN", "CREATED_AT"],
    ANGGOTA: ["ID_ANGGOTA", "NOMOR_ANGGOTA", "NIS_NIP", "NAMA", "JENIS_ANGGOTA", "KELAS", "ROMBEL", "JENIS_KELAMIN", "TANGGAL_LAHIR", "ALAMAT", "NO_HP", "EMAIL", "FOTO", "TANGGAL_DAFTAR", "MASA_BERLAKU", "STATUS", "KETERANGAN", "CREATED_AT", "UPDATED_AT"],
    KELAS: ["ID_KELAS", "NAMA_KELAS", "TINGKAT", "JURUSAN", "WALI_KELAS"],
    BUKU: ["ID_BUKU", "ISBN", "JUDUL", "SUBJUDUL", "PENGARANG_ID", "PENERBIT_ID", "TAHUN_TERBIT", "EDISI", "BAHASA", "KATEGORI_ID", "SUBJEK_ID", "KLASIFIKASI_DDC", "DESKRIPSI_FISIK", "JUMLAH_HALAMAN", "COVER_URL", "SUMBER", "HARGA", "KETERANGAN", "CREATED_AT", "UPDATED_AT", "STATUS"],
    EKSEMPLAR: ["ID_EKSEMPLAR", "ID_BUKU", "NOMOR_INDUK", "BARCODE", "RAK_ID", "TAHUN_PENGADAAN", "SUMBER_PENGADAAN", "HARGA", "KONDISI", "STATUS", "KETERANGAN", "CREATED_AT", "UPDATED_AT"],
    PENGARANG: ["ID_PENGARANG", "NAMA_PENGARANG", "ASAL", "KETERANGAN"],
    PENERBIT: ["ID_PENERBIT", "NAMA_PENERBIT", "KOTA", "KETERANGAN"],
    SUBJEK: ["ID_SUBJEK", "NAMA_SUBJEK", "KODE_DDC"],
    KATEGORI: ["ID_KATEGORI", "NAMA_KATEGORI", "KODE"],
    RAK: ["ID_RAK", "KODE_RAK", "NAMA_RAK", "LOKASI", "KETERANGAN"],
    PEMINJAMAN: ["ID_PEMINJAMAN", "NOMOR_PEMINJAMAN", "ID_ANGGOTA", "TANGGAL_PINJAM", "TANGGAL_JATUH_TEMPO", "JUMLAH_BUKU", "STATUS", "PETUGAS_ID", "CATATAN", "CREATED_AT"],
    DETAIL_PEMINJAMAN: ["ID_DETAIL", "ID_PEMINJAMAN", "ID_EKSEMPLAR", "ID_BUKU", "TANGGAL_PINJAM", "TANGGAL_JATUH_TEMPO", "TANGGAL_KEMBALI", "STATUS", "STATUS_PERPANJANGAN", "JUMLAH_PERPANJANGAN", "DENDA", "CATATAN"],
    PENGEMBALIAN: ["ID_PENGEMBALIAN", "NOMOR_PENGEMBALIAN", "ID_PEMINJAMAN", "ID_DETAIL_PEMINJAMAN", "ID_EKSEMPLAR", "TANGGAL_KEMBALI", "KETERLAMBATAN_HARI", "DENDA_TERLAMBAT", "DENDA_KERUSAKAN", "TOTAL_DENDA", "STATUS_DENDA", "PETUGAS_ID", "KONDISI_BUKU", "CATATAN", "CREATED_AT"],
    DENDA: ["ID_DENDA", "NOMOR_DENDA", "ID_PEMINJAMAN", "ID_ANGGOTA", "JENIS_DENDA", "JUMLAH_HARI", "BESAR_DENDA", "DENDA_DIBAYAR", "SISA_DENDA", "STATUS", "TANGGAL_DENDA", "TANGGAL_BAYAR", "PETUGAS_ID", "KETERANGAN"],
    KUNJUNGAN: ["ID_KUNJUNGAN", "NOMOR_KUNJUNGAN", "TANGGAL", "WAKTU_MASUK", "ID_ANGGOTA", "NOMOR_ANGGOTA", "NAMA", "KELAS", "JENIS_PENGUNJUNG", "KEPERLUAN", "CREATED_AT"],
    REQUEST_BUKU: ["ID_REQUEST", "NOMOR_REQUEST", "TANGGAL", "NAMA_PENGUSUL", "NOMOR_IDENTITAS", "JENIS_PEMUSTAKA", "KELAS_JABATAN", "JUDUL_BUKU", "PENGARANG", "PENERBIT", "TAHUN_TERBIT", "ISBN", "KATEGORI_USULAN", "ALASAN_USULAN", "SUMBER_REQUEST", "STATUS", "CATATAN_PETUGAS", "DIPROSES_OLEH", "CREATED_AT", "UPDATED_AT"],
    LOG_AKTIVITAS: ["ID_LOG", "TIMESTAMP", "USER_ID", "USER_NAME", "ROLE", "AKTIVITAS", "MODUL", "ID_DATA", "KETERANGAN"]
  }
};
`
  },
  {
    name: 'Database.gs',
    type: 'server',
    description: 'Setup seluruh sheet, batch read & batch write, LockService handling',
    code: `/**
 * Database.gs - Manajemen Koneksi & Inisialisasi Google Sheets
 */

function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * TAHAP 3: Setup Database Otomatis
 * Membuat seluruh sheet dan header tabel bila belum tersedia
 */
function setupDatabase() {
  const ss = getSpreadsheet();
  const sheets = CONFIG.SHEET_NAMES;
  const headers = CONFIG.HEADERS;

  Object.keys(sheets).forEach(key => {
    const sheetName = sheets[key];
    let sheet = ss.getSheetByName(sheetName);
    
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      const headerRow = headers[key];
      if (headerRow && headerRow.length > 0) {
        sheet.appendRow(headerRow);
        // Format header
        const range = sheet.getRange(1, 1, 1, headerRow.length);
        range.setBackground("#1e3a8a");
        range.setFontColor("#ffffff");
        range.setFontWeight("bold");
        sheet.setFrozenRows(1);
      }
    }
  });

  // Isi default SETTINGS jika kosong
  initDefaultSettings();
  // Isi default USERS jika kosong
  initDefaultUsers();

  logActivity("SYSTEM", "Administrator", "ADMIN", "SETUP_DATABASE", "DATABASE", "INIT", "Inisialisasi tabel Google Sheets SIPERPUS SMASA berhasil.");
  return { success: true, message: "Database SIPERPUS SMASA KUDUS berhasil disiapkan!" };
}

function initDefaultSettings() {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.SETTINGS);
  if (sheet.getLastRow() <= 1) {
    const defaultSettings = [
      ["namaSekolah", "SMA Negeri 1 Kudus", "Nama Resmi Sekolah", new Date()],
      ["namaPerpustakaan", "Perpustakaan SMA Negeri 1 Kudus", "Nama Unit Perpustakaan", new Date()],
      ["tagline", "Bersinergi • Berinovasi • Berprestasi", "Motto Perpustakaan", new Date()],
      ["alamat", "Jl. Pramuka No.41, Mlati Kidul, Kudus, Jawa Tengah", "Alamat Lengkap", new Date()],
      ["lamaPeminjamanHari", "7", "Durasi standar peminjaman (hari)", new Date()],
      ["maksimalBukuPinjam", "3", "Maksimal buku per transaksi", new Date()],
      ["tarifDendaPerHari", "1000", "Tarif denda keterlambatan per hari (Rp)", new Date()],
      ["maksimalPerpanjangan", "1", "Batas maksimal kali perpanjangan", new Date()]
    ];
    sheet.getRange(2, 1, defaultSettings.length, 4).setValues(defaultSettings);
  }
}

function initDefaultUsers() {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.USERS);
  if (sheet.getLastRow() <= 1) {
    const defaultUsers = [
      ["USR-001", "admin", "admin123", "Administrator SMASA", "ADMIN", "admin.perpus@sman1kudus.sch.id", "AKTIF", "", new Date()],
      ["USR-002", "pustakawan", "pustaka123", "Moch. Solikhin, A.Md", "PETUGAS", "solikhin.perpus@sman1kudus.sch.id", "AKTIF", "", new Date()],
      ["USR-003", "kepsek", "kepsek123", "Nur Afifuddin, S.Pd., M.Pd.", "PIMPINAN", "kepala.sekolah@sman1kudus.sch.id", "AKTIF", "", new Date()]
    ];
    sheet.getRange(2, 1, defaultUsers.length, 9).setValues(defaultUsers);
  }
}

function getSheetData(sheetName) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  
  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0];
  const rows = values.slice(1);

  return rows.map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}
`
  },
  {
    name: 'Code.gs',
    type: 'server',
    description: 'Entry point doGet, doPost, router API internal untuk frontend',
    code: `/**
 * Code.gs - Google Apps Script Entry Point & Web App Router
 */

function doGet(e) {
  if (e && e.parameter && e.parameter.action === "ping") {
    return ContentService.createTextOutput(
      JSON.stringify({ success: true, message: "SIPERPUS SMASA Apps Script Active" })
    ).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createTemplateFromFile("Index")
    .evaluate()
    .setTitle("SIPERPUS SMASA KUDUS")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Menerima sinkronisasi otomatis seluruh data dari Server Web App SIPERPUS SMASA
 * dan menuliskannya langsung ke 17 Sheet Google Spreadsheet.
 */
function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(rawBody);

    if (body.action === "syncAllDatabase" && body.sheets) {
      const result = syncAllDatabaseToSheets(body.sheets);
      return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
        ContentService.MimeType.JSON
      );
    }

    const res = apiHandler(body.action, body.payload || body);
    return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, message: err.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function syncAllDatabaseToSheets(sheetsMap) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    setupDatabase();
    const ss = getSpreadsheet();
    const headersMap = CONFIG.HEADERS;
    let totalRowsWritten = 0;

    Object.keys(sheetsMap).forEach(sheetKey => {
      const sheetName = CONFIG.SHEET_NAMES[sheetKey] || sheetKey;
      const rows = sheetsMap[sheetKey];
      const headers = headersMap[sheetKey];
      if (!Array.isArray(rows) || !headers) return;

      let sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
        sheet.appendRow(headers);
      }

      // Bersihkan isi baris lama (kecuali baris header 1)
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
      }

      if (rows.length > 0) {
        const matrix = rows.map(item => headers.map(h => (item[h] !== undefined && item[h] !== null ? item[h] : "")));
        sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
        totalRowsWritten += matrix.length;
      }
    });

    return {
      success: true,
      message: "Sinkronisasi otomatis 17 Sheet berhasil (" + totalRowsWritten + " baris ditulis).",
      timestamp: new Date().toISOString()
    };
  } finally {
    lock.releaseLock();
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Endpoint API RPC untuk interaksi client ke server
 */
function apiHandler(action, payload) {
  try {
    switch (action) {
      case "setupDatabase":
        return setupDatabase();
      case "login":
        return loginUser(payload.username, payload.password);
      case "getDashboard":
        return getDashboardStats();
      case "getBooks":
        return getBooksData();
      case "saveBook":
        return saveBookRecord(payload);
      case "addExemplars":
        return addExemplarsRecord(payload);
      case "getMembers":
        return getMembersData();
      case "saveMember":
        return saveMemberRecord(payload);
      case "createLoan":
        return createLoanTransaction(payload);
      case "returnBook":
        return returnBookTransaction(payload);
      case "renewLoan":
        return renewLoanTransaction(payload);
      case "payFine":
        return payFineTransaction(payload);
      case "recordVisit":
        return recordVisitData(payload);
      case "getReports":
        return getReportsData(payload);
      case "getSettings":
        return getSettingsData();
      case "getInitialState":
        return {
          success: true,
          books: getSheetData(CONFIG.SHEET_NAMES.BUKU),
          exemplars: getSheetData(CONFIG.SHEET_NAMES.EKSEMPLAR),
          members: getSheetData(CONFIG.SHEET_NAMES.ANGGOTA),
          loans: getSheetData(CONFIG.SHEET_NAMES.PEMINJAMAN),
          returns: getSheetData(CONFIG.SHEET_NAMES.PENGEMBALIAN),
          visits: getSheetData(CONFIG.SHEET_NAMES.KUNJUNGAN),
          fines: getSheetData(CONFIG.SHEET_NAMES.DENDA)
        };
      default:
        return { success: false, message: "Aksi tidak dikenali: " + action };
    }
  } catch (err) {
    return { success: false, message: err.toString() };
  }
}

function getDashboardStats() {
  const books = getSheetData(CONFIG.SHEET_NAMES.BUKU);
  const exemplars = getSheetData(CONFIG.SHEET_NAMES.EKSEMPLAR);
  const members = getSheetData(CONFIG.SHEET_NAMES.ANGGOTA);
  const loans = getSheetData(CONFIG.SHEET_NAMES.PEMINJAMAN);
  const visits = getSheetData(CONFIG.SHEET_NAMES.KUNJUNGAN);
  return {
    success: true,
    stats: {
      totalBooks: books.length,
      totalExemplars: exemplars.length,
      availableExemplars: exemplars.filter(e => e.STATUS === "TERSEDIA").length,
      totalMembers: members.length,
      activeLoans: loans.filter(l => l.STATUS === "AKTIF" || l.STATUS === "TERLAMBAT").length,
      totalVisits: visits.length
    }
  };
}
`
  },
  {
    name: 'Circulation.gs',
    type: 'server',
    description: 'Transaksi peminjaman dengan LockService untuk mencegah race condition',
    code: `/**
 * Circulation.gs - Transaksi Peminjaman Koleksi
 */

function createLoanTransaction(payload) {
  const lock = LockService.getScriptLock();
  try {
    // Kunci selama 10 detik agar tidak ada 2 transaksi meminjam eksemplar sama secara bersamaan
    lock.waitLock(10000);

    const ss = getSpreadsheet();
    const sheetLoan = ss.getSheetByName(CONFIG.SHEET_NAMES.PEMINJAMAN);
    const sheetDetail = ss.getSheetByName(CONFIG.SHEET_NAMES.DETAIL_PEMINJAMAN);
    const sheetEx = ss.getSheetByName(CONFIG.SHEET_NAMES.EKSEMPLAR);

    const barcodes = payload.barcodes || [];
    if (barcodes.length === 0) throw new Error("Pilih minimal satu buku.");

    // Validasi status eksemplar di sheet
    const exData = sheetEx.getDataRange().getValues();
    const exHeaders = exData[0];
    const barcodeCol = exHeaders.indexOf("BARCODE");
    const statusCol = exHeaders.indexOf("STATUS");

    barcodes.forEach(b => {
      let found = false;
      for (let r = 1; r < exData.length; r++) {
        if (exData[r][barcodeCol] == b) {
          found = true;
          if (exData[r][statusCol] !== "TERSEDIA") {
            throw new Error("Eksemplar " + b + " sedang " + exData[r][statusCol]);
          }
          // Update status ke DIPINJAM
          sheetEx.getRange(r + 1, statusCol + 1).setValue("DIPINJAM");
          break;
        }
      }
      if (!found) throw new Error("Barcode eksemplar " + b + " tidak ditemukan.");
    });

    const now = new Date();
    const ymd = Utilities.formatDate(now, "GMT+7", "yyyyMMdd");
    const pId = "PJ-" + ymd + "-" + Utilities.formatString("%04d", sheetLoan.getLastRow());

    // Tulis ke sheet PEMINJAMAN
    sheetLoan.appendRow([
      pId,
      pId,
      payload.anggotaId,
      payload.tanggalPinjam,
      payload.tanggalJatuhTempo,
      barcodes.length,
      "AKTIF",
      payload.petugasId,
      payload.catatan || "",
      now
    ]);

    logActivity(payload.petugasId, payload.petugasNama, "PETUGAS", "PINJAM_BUKU", "SIRKULASI", pId, "Peminjaman " + barcodes.length + " buku");
    return { success: true, nomorPeminjaman: pId };
  } finally {
    lock.releaseLock();
  }
}
`
  },
  {
    name: 'Returns.gs',
    type: 'server',
    description: 'Transaksi pengembalian, kalkulasi denda, update status eksemplar otomatis',
    code: `/**
 * Returns.gs - Pengembalian Buku & Perhitungan Denda
 */

function returnBookTransaction(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const ss = getSpreadsheet();
    const sheetReturn = ss.getSheetByName(CONFIG.SHEET_NAMES.PENGEMBALIAN);
    const sheetEx = ss.getSheetByName(CONFIG.SHEET_NAMES.EKSEMPLAR);
    const sheetFine = ss.getSheetByName(CONFIG.SHEET_NAMES.DENDA);

    const barcode = payload.barcode;
    const now = new Date();
    const ymd = Utilities.formatDate(now, "GMT+7", "yyyyMMdd");
    const retId = "KB-" + ymd + "-" + Utilities.formatString("%04d", sheetReturn.getLastRow());

    // Update status eksemplar kembali TERSEDIA
    const exData = sheetEx.getDataRange().getValues();
    const exHeaders = exData[0];
    const barcodeCol = exHeaders.indexOf("BARCODE");
    const statusCol = exHeaders.indexOf("STATUS");
    const kondisiCol = exHeaders.indexOf("KONDISI");

    for (let r = 1; r < exData.length; r++) {
      if (exData[r][barcodeCol] == barcode) {
        sheetEx.getRange(r + 1, statusCol + 1).setValue("TERSEDIA");
        if (payload.kondisiBuku) {
          sheetEx.getRange(r + 1, kondisiCol + 1).setValue(payload.kondisiBuku);
        }
        break;
      }
    }

    sheetReturn.appendRow([
      retId,
      retId,
      payload.peminjamanId,
      payload.detailId || "",
      payload.eksemplarId || "",
      Utilities.formatDate(now, "GMT+7", "yyyy-MM-dd"),
      payload.keterlambatanHari || 0,
      payload.dendaTerlambat || 0,
      payload.dendaKerusakan || 0,
      payload.totalDenda || 0,
      payload.totalDenda > 0 ? "BELUM LUNAS" : "TIDAK ADA",
      payload.petugasId,
      payload.kondisiBuku || "BAIK",
      payload.catatan || "",
      now
    ]);

    if (payload.totalDenda > 0) {
      const fineId = "DND-" + ymd + "-" + Utilities.formatString("%04d", sheetFine.getLastRow());
      sheetFine.appendRow([
        fineId,
        fineId,
        payload.peminjamanId,
        payload.anggotaId,
        payload.dendaKerusakan > 0 ? "KERUSAKAN" : "KETERLAMBATAN",
        payload.keterlambatanHari || 0,
        payload.totalDenda,
        0,
        payload.totalDenda,
        "BELUM LUNAS",
        Utilities.formatDate(now, "GMT+7", "yyyy-MM-dd"),
        "",
        payload.petugasId,
        "Denda keterlambatan / kondisi"
      ]);
    }

    return { success: true, nomorPengembalian: retId };
  } finally {
    lock.releaseLock();
  }
}
`
  },
  {
    name: 'Utils.gs',
    type: 'server',
    description: 'Logging audit trail, hash helper, date formatting',
    code: `/**
 * Utils.gs - Utilitas Sistem & Audit Trail Logging
 */

function logActivity(userId, userName, role, aktivitas, modul, idData, keterangan) {
  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.LOG_AKTIVITAS);
    if (!sheet) return;

    const idLog = "LOG-" + new Date().getTime();
    sheet.appendRow([
      idLog,
      new Date(),
      userId,
      userName,
      role,
      aktivitas,
      modul,
      idData || "",
      keterangan || ""
    ]);
  } catch (e) {
    Logger.log("Gagal mencatat log: " + e.message);
  }
}
`
  },
  {
    name: 'Index.html',
    type: 'html',
    description: 'File Frontend Utama (HTML Template) untuk antarmuka Web App SIPERPUS SMASA Kudus',
    code: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SIPERPUS SMASA KUDUS — Perpustakaan SMA Negeri 1 Kudus</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <?!= include('Stylesheet'); ?>
</head>
<body class="bg-slate-50 text-slate-800 antialiased min-h-screen flex flex-col">

  <!-- TOPBAR HEADER -->
  <header class="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center font-black text-lg shadow-inner">
          S
        </div>
        <div>
          <h1 class="font-extrabold text-sm sm:text-base tracking-tight uppercase">
            SIPERPUS SMASA KUDUS
          </h1>
          <p class="text-[11px] text-blue-300 font-medium">
            Perpustakaan SMA Negeri 1 Kudus • Bersinergi • Berinovasi • Berprestasi
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button onclick="switchTab('dashboard')" id="nav-dashboard" class="nav-btn active-nav px-3 py-1.5 rounded-lg text-xs font-bold transition-all">
          Dashboard
        </button>
        <button onclick="switchTab('katalog')" id="nav-katalog" class="nav-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-all">
          Katalog & Eksemplar
        </button>
        <button onclick="switchTab('anggota')" id="nav-anggota" class="nav-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-all">
          Anggota
        </button>
        <button onclick="switchTab('sirkulasi')" id="nav-sirkulasi" class="nav-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-all">
          Sirkulasi
        </button>
        <button onclick="switchTab('kunjungan')" id="nav-kunjungan" class="nav-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-all">
          Buku Tamu
        </button>
        <button onclick="runSetupDatabase()" class="ml-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-xs transition-all">
          Setup Sheet
        </button>
      </div>
    </div>
  </header>

  <!-- STATUS BANNER -->
  <div id="alert-box" class="hidden max-w-7xl w-full mx-auto px-4 sm:px-6 mt-4">
    <div id="alert-content" class="p-3 rounded-xl text-xs font-semibold flex items-center justify-between border"></div>
  </div>

  <!-- MAIN CONTENT CONTAINER -->
  <main class="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-6">

    <!-- TAB 1: DASHBOARD -->
    <section id="tab-dashboard" class="space-y-6">
      <div class="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 rounded-2xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 bg-blue-500/20 text-blue-200 rounded-full border border-blue-400/30">
            Google Apps Script Web App
          </span>
          <h2 class="text-xl font-black mt-2">Sistem Informasi Perpustakaan SMA Negeri 1 Kudus</h2>
          <p class="text-xs text-slate-300 mt-1">
            Terhubung langsung dengan 17 Sheet Google Spreadsheet secara Real-Time.
          </p>
        </div>
        <button onclick="loadAllData()" class="px-4 py-2.5 bg-white text-slate-900 hover:bg-blue-50 font-bold rounded-xl text-xs shadow-sm transition-all shrink-0">
          Muat Ulang Data
        </button>
      </div>

      <!-- KPI CARDS -->
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="text-[11px] font-bold text-slate-400 uppercase">Judul Buku</div>
          <div id="stat-books" class="text-2xl font-black text-slate-900 mt-1">0</div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="text-[11px] font-bold text-slate-400 uppercase">Total Eksemplar</div>
          <div id="stat-exemplars" class="text-2xl font-black text-indigo-600 mt-1">0</div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="text-[11px] font-bold text-slate-400 uppercase">Eksemplar Tersedia</div>
          <div id="stat-available" class="text-2xl font-black text-emerald-600 mt-1">0</div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="text-[11px] font-bold text-slate-400 uppercase">Total Anggota</div>
          <div id="stat-members" class="text-2xl font-black text-blue-600 mt-1">0</div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="text-[11px] font-bold text-slate-400 uppercase">Pinjaman Aktif</div>
          <div id="stat-loans" class="text-2xl font-black text-amber-600 mt-1">0</div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="text-[11px] font-bold text-slate-400 uppercase">Total Kunjungan</div>
          <div id="stat-visits" class="text-2xl font-black text-purple-600 mt-1">0</div>
        </div>
      </div>
    </section>

    <!-- TAB 2: KATALOG & EKSEMPLAR -->
    <section id="tab-katalog" class="hidden space-y-4">
      <div class="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-bold text-sm text-slate-900">Daftar Katalog Buku & Inventaris Eksemplar</h3>
          <p class="text-xs text-slate-500">Data diambil langsung dari sheet BUKU dan EKSEMPLAR</p>
        </div>
        <input
          type="text"
          id="search-katalog"
          oninput="renderKatalogTable()"
          placeholder="Cari judul buku, ISBN, atau DDC..."
          class="px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs w-full sm:w-72 focus:outline-blue-600"
        />
      </div>

      <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
              <tr>
                <th class="py-3 px-4">ID Buku</th>
                <th class="py-3 px-4">Judul Buku</th>
                <th class="py-3 px-4">ISBN</th>
                <th class="py-3 px-4">Klasifikasi DDC</th>
                <th class="py-3 px-4">Tahun</th>
                <th class="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody id="tbody-katalog" class="divide-y divide-slate-100"></tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- TAB 3: ANGGOTA -->
    <section id="tab-anggota" class="hidden space-y-4">
      <div class="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-bold text-sm text-slate-900">Direktori Anggota Perpustakaan (Siswa, Guru & Tendik)</h3>
          <p class="text-xs text-slate-500">Data diambil langsung dari sheet ANGGOTA</p>
        </div>
        <input
          type="text"
          id="search-anggota"
          oninput="renderAnggotaTable()"
          placeholder="Cari nama, NIS/NIP, No. Anggota, atau kelas..."
          class="px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs w-full sm:w-72 focus:outline-blue-600"
        />
      </div>

      <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
              <tr>
                <th class="py-3 px-4">No. Anggota</th>
                <th class="py-3 px-4">NIS / NIP</th>
                <th class="py-3 px-4">Nama Lengkap</th>
                <th class="py-3 px-4">Jenis</th>
                <th class="py-3 px-4">Kelas / Jabatan</th>
                <th class="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody id="tbody-anggota" class="divide-y divide-slate-100"></tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- TAB 4: SIRKULASI PEMINJAMAN & PENGEMBALIAN -->
    <section id="tab-sirkulasi" class="hidden space-y-6">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Form Peminjaman -->
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <h3 class="font-bold text-sm text-slate-900 border-b pb-2">Transaksi Peminjaman Baru</h3>
          <div class="space-y-3 text-xs">
            <div>
              <label class="block font-bold text-slate-700 mb-1">ID / Nomor Anggota</label>
              <input id="loan-anggota" type="text" placeholder="Contoh: AGT-000001" class="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">Barcode Eksemplar Buku</label>
              <input id="loan-barcode" type="text" placeholder="Scan atau ketik Barcode Eksemplar" class="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Tanggal Pinjam</label>
                <input id="loan-date" type="date" class="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Jatuh Tempo</label>
                <input id="loan-due" type="date" class="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <button onclick="submitLoan()" class="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs">
              Proses Peminjaman
            </button>
          </div>
        </div>

        <!-- Form Pengembalian -->
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <h3 class="font-bold text-sm text-slate-900 border-b pb-2">Transaksi Pengembalian Buku</h3>
          <div class="space-y-3 text-xs">
            <div>
              <label class="block font-bold text-slate-700 mb-1">Nomor Peminjaman</label>
              <input id="return-loan-id" type="text" placeholder="Contoh: PJ-20261007-0001" class="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">Barcode Eksemplar</label>
              <input id="return-barcode" type="text" placeholder="Scan Barcode Eksemplar yang dikembalikan" class="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">Kondisi Buku Saat Kembali</label>
              <select id="return-condition" class="w-full px-3 py-2 border border-slate-300 rounded-lg">
                <option value="BAIK">BAIK</option>
                <option value="RUSAK RINGAN">RUSAK RINGAN</option>
                <option value="RUSAK BERAT">RUSAK BERAT</option>
              </select>
            </div>
            <button onclick="submitReturn()" class="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs">
              Proses Pengembalian
            </button>
          </div>
        </div>
      </div>

      <!-- Tabel Pinjaman Aktif -->
      <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div class="p-4 border-b border-slate-200 font-bold text-sm text-slate-900">
          Daftar Transaksi Peminjaman
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
              <tr>
                <th class="py-3 px-4">No. Peminjaman</th>
                <th class="py-3 px-4">ID Anggota</th>
                <th class="py-3 px-4">Tgl Pinjam</th>
                <th class="py-3 px-4">Jatuh Tempo</th>
                <th class="py-3 px-4">Jml Buku</th>
                <th class="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody id="tbody-sirkulasi" class="divide-y divide-slate-100"></tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- TAB 5: BUKU TAMU KUNJUNGAN DIGITAL -->
    <section id="tab-kunjungan" class="hidden space-y-6">
      <!-- Header Biru Buku Tamu Digital -->
      <div class="bg-gradient-to-r from-blue-900 via-blue-700 to-blue-600 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <div class="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-2xl shadow-inner">
            📖
          </div>
          <div>
            <h2 class="text-xl sm:text-2xl font-extrabold tracking-tight">Buku Tamu Perpustakaan Digital</h2>
            <p class="text-sm font-bold text-blue-100">SMA Negeri 1 Kudus</p>
            <p class="text-xs text-blue-200 italic">"Membaca adalah Jendela Dunia"</p>
          </div>
        </div>
        <div class="bg-slate-950/35 border border-white/15 rounded-2xl px-4 py-2.5 text-right">
          <div id="visit-live-date" class="text-xs text-blue-100 font-semibold">Memuat tanggal...</div>
          <div id="visit-live-clock" class="text-lg font-black font-mono text-amber-300 mt-0.5">--.--.-- WIB</div>
        </div>
      </div>

      <!-- 4 Kartu Statistik Kunjungan -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold">👥</div>
          <div>
            <div class="text-[11px] font-bold text-slate-500 uppercase">HARI INI</div>
            <div id="stat-visit-today" class="text-2xl font-black text-slate-900">0</div>
          </div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">🎓</div>
          <div>
            <div class="text-[11px] font-bold text-slate-500 uppercase">TOTAL KUNJUNGAN</div>
            <div id="stat-visit-total" class="text-2xl font-black text-slate-900">0</div>
          </div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center font-bold">🧑‍🎓</div>
          <div>
            <div class="text-[11px] font-bold text-slate-500 uppercase">SISWA</div>
            <div id="stat-visit-siswa" class="text-2xl font-black text-slate-900">0</div>
          </div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center font-bold">💼</div>
          <div>
            <div class="text-[11px] font-bold text-slate-500 uppercase">GURU / STAFF</div>
            <div id="stat-visit-guru" class="text-2xl font-black text-slate-900">0</div>
          </div>
        </div>
      </div>

      <!-- Layout 2 Kolom: Form Input Kunjungan (3 Mode) & Data Kunjungan Terkini -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Kolom Kiri: 3 Pilihan Presensi (Mandiri, Rombel Kelas, Umum) -->
        <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-2xs p-5 space-y-4 text-xs">
          <!-- 3 Tab Selector -->
          <div class="grid grid-cols-3 gap-2 p-2 bg-slate-100 rounded-2xl">
            <button type="button" id="btn-mode-mandiri" onclick="switchVisitMode('mandiri')" class="py-3 px-2 rounded-xl font-extrabold bg-[#232b76] text-white shadow-sm">
              🪪 Mandiri
            </button>
            <button type="button" id="btn-mode-rombel" onclick="switchVisitMode('rombel')" class="py-3 px-2 rounded-xl font-extrabold text-slate-600">
              👥 Rombel Kelas
            </button>
            <button type="button" id="btn-mode-umum" onclick="switchVisitMode('umum')" class="py-3 px-2 rounded-xl font-extrabold text-slate-600">
              🏢 Umum
            </button>
          </div>

          <!-- Form 1: Mandiri -->
          <div id="form-visit-mandiri" class="space-y-3">
            <div class="flex items-center justify-between border-b pb-2">
              <span class="font-extrabold text-slate-800">⌗ Scan / Input NIS/NIP</span>
            </div>
            <div>
              <label class="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">NOMOR ANGGOTA / NIS / NISN / NIP</label>
              <div class="flex gap-1.5">
                <input id="visit-nis" type="text" oninput="lookupVisitMember()" placeholder="Scan KTA atau ketik NIS/NIP..." class="flex-1 px-3.5 py-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl font-bold" />
                <button type="button" onclick="lookupVisitMember()" class="px-4 py-2 bg-[#233899] text-white font-bold rounded-xl">Cari</button>
              </div>
            </div>
            <div>
              <label class="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">NAMA LENGKAP</label>
              <input id="visit-nama" type="text" placeholder="Otomatis terisi saat NIS/NIP dicari..." class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold" />
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">KATEGORI</label>
                <input id="visit-kategori" type="text" placeholder="Siswa / Guru" class="w-full px-3.5 py-2.5 bg-indigo-50/50 border border-indigo-100 rounded-xl font-bold text-[#232b76]" />
              </div>
              <div>
                <label class="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">KELAS / UNIT</label>
                <input id="visit-kelas" type="text" placeholder="Kelas / Unit" class="w-full px-3.5 py-2.5 bg-indigo-50/50 border border-indigo-100 rounded-xl font-bold text-[#232b76]" />
              </div>
            </div>
            <div>
              <label class="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">AKTIVITAS DI PERPUSTAKAAN <span class="text-rose-500">*</span></label>
              <select id="visit-keperluan" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold">
                <option value="Membaca Buku / Referensi">Membaca Buku / Referensi</option>
                <option value="Meminjam Buku">Meminjam Buku</option>
                <option value="Mengembalikan Buku">Mengembalikan Buku</option>
                <option value="Pelajaran Agama">Pelajaran Agama</option>
                <option value="Konsultasi">Konsultasi</option>
                <option value="Bimbingan Kelompok">Bimbingan Kelompok</option>
                <option value="Bimbingan Karya Ilmiah">Bimbingan Karya Ilmiah</option>
                <option value="Perwalian">Perwalian</option>
                <option value="Diskusi Organisasi">Diskusi Organisasi</option>
                <option value="Mengerjakan Tugas / PR">Mengerjakan Tugas / PR</option>
                <option value="Diskusi Kelompok Belajar">Diskusi Kelompok Belajar</option>
                <option value="Mengakses Internet / Komputer">Mengakses Internet / Komputer</option>
                <option value="Pendampingan Pembelajaran (PPL/Staff)">Pendampingan Pembelajaran (PPL/Staff)</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
            <button onclick="submitVisitMandiri()" class="w-full py-3.5 bg-[#232b76] hover:bg-[#1a205c] text-white font-extrabold rounded-2xl shadow-md">
              ✔ Simpan Presensi Mandiri
            </button>
          </div>
        </div>

        <!-- Kolom Kanan: Filter Statistik, Grafik, Peringkat Teraktif & Data Kunjungan Terbaru -->
        <div class="lg:col-span-7 space-y-6">
          <!-- Card 1: Filter Statistik & Log Kunjungan -->
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="font-extrabold text-sm text-slate-800">📊 Filter Statistik & Log Kunjungan</h3>
              <button type="button" onclick="resetVisitFilters()" class="text-xs font-extrabold text-[#232b76]">↻ Reset Filter</button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">TANGGAL SPESIFIK</label>
                <input id="filter-visit-date" type="date" onchange="renderKunjunganTable()" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold" />
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">BULAN</label>
                <select id="filter-visit-month" onchange="renderKunjunganTable()" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold">
                  <option value="ALL">Semua Bulan</option>
                  <option value="1">Januari</option><option value="2">Februari</option><option value="3">Maret</option>
                  <option value="4">April</option><option value="5">Mei</option><option value="6">Juni</option>
                  <option value="7">Juli</option><option value="8">Agustus</option><option value="9">September</option>
                  <option value="10">Oktober</option><option value="11">November</option><option value="12">Desember</option>
                </select>
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">TAHUN</label>
                <select id="filter-visit-year" onchange="renderKunjunganTable()" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold">
                  <option value="ALL">Semua Tahun</option>
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                </select>
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">KATEGORI</label>
                <select id="filter-visit-cat" onchange="renderKunjunganTable()" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold">
                  <option value="ALL">Semua Kategori</option>
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                  <option value="Tendik">Tendik</option>
                  <option value="Umum">Umum</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Card 2: Peringkat Kunjungan Teraktif -->
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="font-extrabold text-sm text-slate-800">🏆 Peringkat Kunjungan Teraktif</h3>
              <span class="text-[11px] text-slate-400">Berdasarkan filter periode aktif</span>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div class="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                <div class="font-extrabold text-[11px] text-[#232b76] uppercase mb-2">🎓 TOP 5 SISWA TERAKTIF</div>
                <div id="top-siswa-box" class="space-y-1.5 text-slate-500 italic">Belum ada data siswa</div>
              </div>
              <div class="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
                <div class="font-extrabold text-[11px] text-emerald-900 uppercase mb-2">💼 TOP 5 GURU & STAFF TERAKTIF</div>
                <div id="top-guru-box" class="space-y-1.5 text-slate-500 italic">Belum ada data guru/staff</div>
              </div>
              <div class="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/70">
                <div class="font-extrabold text-[11px] text-amber-900 uppercase mb-2">👥 TOP 5 KELAS / ROMBEL TERAKTIF</div>
                <div id="top-kelas-box" class="space-y-1.5 text-slate-500 italic">Belum ada data kelas</div>
              </div>
            </div>
          </div>

          <!-- Card 3: Data Kunjungan Terbaru -->
          <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <h3 class="font-extrabold text-base text-slate-800">🕒 Data Kunjungan Terbaru</h3>
              <input id="search-kunjungan" type="text" oninput="renderKunjunganTable()" placeholder="Cari nama, NIS, kelas..." class="px-3 py-1.5 border border-slate-200 rounded-xl text-xs w-52" />
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th class="py-3 px-4">WAKTU</th>
                    <th class="py-3 px-4">PENGUNJUNG</th>
                    <th class="py-3 px-4">KATEGORI</th>
                    <th class="py-3 px-4">KELAS / UNIT</th>
                    <th class="py-3 px-4">AKTIVITAS / KEPERLUAN</th>
                  </tr>
                </thead>
                <tbody id="tbody-kunjungan" class="divide-y divide-slate-100"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>

  </main>

  <footer class="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
    Perpustakaan SMA Negeri 1 Kudus • SIPERPUS Web App (Google Apps Script Edition)
  </footer>

  <?!= include('JavaScript'); ?>
</body>
</html>
`
  },
  {
    name: 'Stylesheet.html',
    type: 'html',
    description: 'File CSS kustom & utilitas styling yang di-include ke dalam Index.html',
    code: `<style>
  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  }
  .nav-btn {
    color: #cbd5e1;
    background: transparent;
  }
  .nav-btn:hover {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.08);
  }
  .nav-btn.active-nav {
    background: #2563eb;
    color: #ffffff;
  }
  @media print {
    header, footer, .no-print {
      display: none !important;
    }
  }
</style>
`
  },
  {
    name: 'JavaScript.html',
    type: 'html',
    description: 'File JavaScript client-side (google.script.run) untuk komunikasi antara Index.html dan Code.gs',
    code: `<script>
  let APP_STATE = {
    books: [],
    exemplars: [],
    members: [],
    loans: [],
    returns: [],
    visits: [],
    fines: []
  };

  window.addEventListener('DOMContentLoaded', () => {
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    const loanDateEl = document.getElementById('loan-date');
    const loanDueEl = document.getElementById('loan-due');
    if (loanDateEl) loanDateEl.value = today;
    if (loanDueEl) loanDueEl.value = nextWeek;

    loadAllData();
  });

  function showAlert(message, isError = false) {
    const box = document.getElementById('alert-box');
    const content = document.getElementById('alert-content');
    box.classList.remove('hidden');
    content.className = isError
      ? 'p-3 rounded-xl text-xs font-semibold flex items-center justify-between border bg-rose-50 border-rose-300 text-rose-800'
      : 'p-3 rounded-xl text-xs font-semibold flex items-center justify-between border bg-emerald-50 border-emerald-300 text-emerald-800';
    content.innerHTML = '<span>' + message + '</span><button onclick="document.getElementById(\\'alert-box\\').classList.add(\\'hidden\\')" class="font-bold px-2">×</button>';
  }

  function switchTab(tabName) {
    ['dashboard', 'katalog', 'anggota', 'sirkulasi', 'kunjungan'].forEach(t => {
      const sec = document.getElementById('tab-' + t);
      const btn = document.getElementById('nav-' + t);
      if (sec) sec.classList.toggle('hidden', t !== tabName);
      if (btn) btn.classList.toggle('active-nav', t === tabName);
    });
  }

  function runApi(action, payload, onSuccess) {
    if (typeof google !== 'undefined' && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(res => {
          if (res && res.success === false) {
            showAlert(res.message || 'Terjadi kesalahan pada server.', true);
          } else if (onSuccess) {
            onSuccess(res);
          }
        })
        .withFailureHandler(err => {
          showAlert('Error RPC: ' + err.message, true);
        })
        .apiHandler(action, payload || {});
    }
  }

  function runSetupDatabase() {
    showAlert('Menyiapkan 17 Sheet Google Spreadsheet...');
    runApi('setupDatabase', {}, res => {
      showAlert(res.message || 'Setup Database berhasil!');
      loadAllData();
    });
  }

  function loadAllData() {
    runApi('getInitialState', {}, res => {
      APP_STATE.books = res.books || [];
      APP_STATE.exemplars = res.exemplars || [];
      APP_STATE.members = res.members || [];
      APP_STATE.loans = res.loans || [];
      APP_STATE.returns = res.returns || [];
      APP_STATE.visits = res.visits || [];
      APP_STATE.fines = res.fines || [];

      updateDashboardCounters();
      renderKatalogTable();
      renderAnggotaTable();
      renderSirkulasiTable();
      renderKunjunganTable();
    });
  }

  function updateDashboardCounters() {
    document.getElementById('stat-books').textContent = APP_STATE.books.length;
    document.getElementById('stat-exemplars').textContent = APP_STATE.exemplars.length;
    document.getElementById('stat-available').textContent = APP_STATE.exemplars.filter(e => e.STATUS === 'TERSEDIA').length;
    document.getElementById('stat-members').textContent = APP_STATE.members.length;
    document.getElementById('stat-loans').textContent = APP_STATE.loans.filter(l => l.STATUS === 'AKTIF' || l.STATUS === 'TERLAMBAT').length;
    document.getElementById('stat-visits').textContent = APP_STATE.visits.length;
  }

  function renderKatalogTable() {
    const q = (document.getElementById('search-katalog')?.value || '').toLowerCase();
    const tbody = document.getElementById('tbody-katalog');
    if (!tbody) return;

    const filtered = APP_STATE.books.filter(b =>
      String(b.JUDUL || '').toLowerCase().includes(q) ||
      String(b.ISBN || '').toLowerCase().includes(q) ||
      String(b.KLASIFIKASI_DDC || '').toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada data buku yang sesuai.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.slice(0, 150).map(b => \`
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-mono font-bold text-blue-900">\${b.ID_BUKU || '-'}</td>
        <td class="py-2.5 px-4 font-semibold text-slate-900">\${b.JUDUL || '-'}</td>
        <td class="py-2.5 px-4 font-mono text-slate-600">\${b.ISBN || '-'}</td>
        <td class="py-2.5 px-4 font-mono text-indigo-700">\${b.KLASIFIKASI_DDC || '-'}</td>
        <td class="py-2.5 px-4">\${b.TAHUN_TERBIT || '-'}</td>
        <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">\${b.STATUS || 'AKTIF'}</span></td>
      </tr>
    \`).join('');
  }

  function renderAnggotaTable() {
    const q = (document.getElementById('search-anggota')?.value || '').toLowerCase();
    const tbody = document.getElementById('tbody-anggota');
    if (!tbody) return;

    const filtered = APP_STATE.members.filter(m =>
      String(m.NAMA || '').toLowerCase().includes(q) ||
      String(m.NIS_NIP || '').toLowerCase().includes(q) ||
      String(m.NOMOR_ANGGOTA || '').toLowerCase().includes(q) ||
      String(m.KELAS || '').toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada data anggota yang sesuai.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.slice(0, 150).map(m => \`
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-mono font-bold text-blue-900">\${m.NOMOR_ANGGOTA || '-'}</td>
        <td class="py-2.5 px-4 font-mono text-slate-600">\${m.NIS_NIP || '-'}</td>
        <td class="py-2.5 px-4 font-semibold text-slate-900">\${m.NAMA || '-'}</td>
        <td class="py-2.5 px-4">\${m.JENIS_ANGGOTA || '-'}</td>
        <td class="py-2.5 px-4">\${m.KELAS || '-'}</td>
        <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">\${m.STATUS || 'AKTIF'}</span></td>
      </tr>
    \`).join('');
  }

  function renderSirkulasiTable() {
    const tbody = document.getElementById('tbody-sirkulasi');
    if (!tbody) return;

    if (APP_STATE.loans.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada transaksi peminjaman.</td></tr>';
      return;
    }

    tbody.innerHTML = APP_STATE.loans.slice(0, 150).map(l => \`
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-mono font-bold text-blue-900">\${l.NOMOR_PEMINJAMAN || '-'}</td>
        <td class="py-2.5 px-4 font-mono">\${l.ID_ANGGOTA || '-'}</td>
        <td class="py-2.5 px-4">\${l.TANGGAL_PINJAM || '-'}</td>
        <td class="py-2.5 px-4">\${l.TANGGAL_JATUH_TEMPO || '-'}</td>
        <td class="py-2.5 px-4 font-bold">\${l.JUMLAH_BUKU || 1}</td>
        <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">\${l.STATUS || 'AKTIF'}</span></td>
      </tr>
    \`).join('');
  }

  function renderKunjunganTable() {
    const tbody = document.getElementById('tbody-kunjungan');
    if (!tbody) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const todayVisits = APP_STATE.visits.filter(v => String(v.TANGGAL || '').slice(0, 10) === todayStr);
    const siswaVisits = APP_STATE.visits.filter(v => String(v.JENIS_PENGUNJUNG || 'Siswa') === 'Siswa');
    const guruVisits = APP_STATE.visits.filter(v => String(v.JENIS_PENGUNJUNG || '') !== 'Siswa');

    const elToday = document.getElementById('stat-visit-today');
    const elTotal = document.getElementById('stat-visit-total');
    const elSiswa = document.getElementById('stat-visit-siswa');
    const elGuru = document.getElementById('stat-visit-guru');
    if (elToday) elToday.textContent = todayVisits.length;
    if (elTotal) elTotal.textContent = APP_STATE.visits.length;
    if (elSiswa) elSiswa.textContent = siswaVisits.length;
    if (elGuru) elGuru.textContent = guruVisits.length;

    const q = (document.getElementById('search-kunjungan')?.value || '').toLowerCase();
    const filtered = APP_STATE.visits.filter(v =>
      !q ||
      String(v.NAMA || '').toLowerCase().includes(q) ||
      String(v.KELAS || '').toLowerCase().includes(q) ||
      String(v.KEPERLUAN || '').toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="py-10 text-center text-slate-400">Belum ada data kunjungan hari ini.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.slice(0, 150).map(v => \`
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-mono"><div>\${v.WAKTU_MASUK || '-'}</div><div class="text-[10px] text-slate-400">\${v.TANGGAL || '-'}</div></td>
        <td class="py-2.5 px-4 font-semibold">\${v.NAMA || '-'}</td>
        <td class="py-2.5 px-4">\${v.KELAS || '-'}</td>
        <td class="py-2.5 px-4">\${v.KEPERLUAN || '-'}</td>
      </tr>
    \`).join('');
  }

  function submitLoan() {
    const anggotaId = document.getElementById('loan-anggota').value.trim();
    const barcode = document.getElementById('loan-barcode').value.trim();
    const tanggalPinjam = document.getElementById('loan-date').value;
    const tanggalJatuhTempo = document.getElementById('loan-due').value;

    if (!anggotaId || !barcode) {
      showAlert('Harap isi ID Anggota dan Barcode Eksemplar.', true);
      return;
    }

    runApi('createLoan', {
      anggotaId,
      barcodes: [barcode],
      tanggalPinjam,
      tanggalJatuhTempo,
      petugasId: 'USR-001',
      petugasNama: 'Petugas Perpustakaan'
    }, res => {
      showAlert('Peminjaman berhasil disimpan! Nomor: ' + res.nomorPeminjaman);
      document.getElementById('loan-barcode').value = '';
      loadAllData();
    });
  }

  function submitReturn() {
    const peminjamanId = document.getElementById('return-loan-id').value.trim();
    const barcode = document.getElementById('return-barcode').value.trim();
    const kondisiBuku = document.getElementById('return-condition').value;

    if (!peminjamanId || !barcode) {
      showAlert('Harap isi Nomor Peminjaman dan Barcode Eksemplar.', true);
      return;
    }

    runApi('returnBook', {
      peminjamanId,
      barcode,
      kondisiBuku,
      totalDenda: 0,
      petugasId: 'USR-001'
    }, res => {
      showAlert('Pengembalian berhasil diproses! Nomor: ' + res.nomorPengembalian);
      document.getElementById('return-barcode').value = '';
      loadAllData();
    });
  }
</script>
`
  }
];
