import React from 'react';
import { Denda, Peminjaman, Pengembalian, Settings } from '../types';
import { BarcodeRenderer } from './BarcodeRenderer';

interface BuktiPinjamProps {
  peminjaman: Peminjaman;
  settings: Settings;
}

export const BuktiPeminjamanSlip: React.FC<BuktiPinjamProps> = ({ peminjaman, settings }) => {
  return (
    <div
      className="w-[80mm] max-w-full p-4 bg-white text-slate-900 border border-slate-300 text-[11px] leading-tight mx-auto shadow print:border-none print:shadow-none print:p-0"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      <div className="text-center pb-2 border-b border-dashed border-slate-400">
        <h3 className="font-extrabold text-[13px] uppercase tracking-wide">{settings.namaSekolah}</h3>
        <h4 className="font-bold text-[11px] text-blue-900">{settings.namaPerpustakaan}</h4>
        <p className="text-[9px] text-slate-600 mt-0.5">{settings.alamat}</p>
        <p className="text-[9px] text-slate-600">Telp: {settings.telepon}</p>
      </div>

      <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-0.5">
        <div className="flex justify-between">
          <span className="text-slate-600">No. Transaksi</span>
          <span className="font-bold">{peminjaman.nomorPeminjaman}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Tanggal Pinjam</span>
          <span>{peminjaman.tanggalPinjam}</span>
        </div>
        <div className="flex justify-between text-rose-700 font-bold">
          <span>Jatuh Tempo</span>
          <span>{peminjaman.tanggalJatuhTempo}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Peminjam</span>
          <span className="font-bold">{peminjaman.namaAnggota}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">No. Anggota / NIS</span>
          <span>{peminjaman.nomorAnggota} ({peminjaman.nisNip})</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Kelas</span>
          <span>{peminjaman.kelas || '-'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Petugas</span>
          <span>{peminjaman.petugasNama}</span>
        </div>
      </div>

      <div className="py-2 border-b border-dashed border-slate-400">
        <div className="font-bold text-[10px] mb-1.5 uppercase tracking-wide">Daftar Buku Dipinjam ({peminjaman.items.length})</div>
        <div className="space-y-2">
          {peminjaman.items.map((item, idx) => (
            <div key={item.idDetail || idx} className="text-[10px]">
              <div className="font-semibold leading-snug">{idx + 1}. {item.judul}</div>
              <div className="flex justify-between text-[9px] text-slate-600 mt-0.5">
                <span>Barcode: {item.barcode}</span>
                <span className="text-emerald-700 font-medium">[{item.status}]</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="my-2 flex justify-center">
        <BarcodeRenderer value={peminjaman.nomorPeminjaman} width={1.2} height={24} fontSize={9} />
      </div>

      <div className="pt-2 text-center text-[9px] text-slate-500 leading-snug border-t border-dashed border-slate-400">
        <p>Harap kembalikan buku tepat waktu sebelum tanggal jatuh tempo.</p>
        <p className="mt-1 font-semibold text-slate-800">Denda Rp{settings.tarifDendaPerHari.toLocaleString('id-ID')} / hari / buku</p>
        <p className="mt-2 text-[8px] text-slate-400">Dicetak: {new Date().toLocaleString('id-ID')}</p>
      </div>
    </div>
  );
};

interface BuktiPengembalianProps {
  pengembalian: Pengembalian;
  settings: Settings;
}

export const BuktiPengembalianSlip: React.FC<BuktiPengembalianProps> = ({ pengembalian, settings }) => {
  return (
    <div
      className="w-[80mm] max-w-full p-4 bg-white text-slate-900 border border-slate-300 text-[11px] leading-tight mx-auto shadow print:border-none print:shadow-none print:p-0"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      <div className="text-center pb-2 border-b border-dashed border-slate-400">
        <h3 className="font-extrabold text-[13px] uppercase">{settings.namaSekolah}</h3>
        <h4 className="font-bold text-[11px] text-emerald-800">BUKTI PENGEMBALIAN BUKU</h4>
        <p className="text-[9px] text-slate-600 mt-0.5">{settings.namaPerpustakaan}</p>
      </div>

      <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-1">
        <div className="flex justify-between">
          <span className="text-slate-600">No. Pengembalian</span>
          <span className="font-bold">{pengembalian.nomorPengembalian}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Tanggal Kembali</span>
          <span>{pengembalian.tanggalKembali}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Peminjam</span>
          <span className="font-bold">{pengembalian.namaAnggota}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Buku</span>
          <span className="font-bold truncate max-w-[150px]">{pengembalian.judulBuku}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Barcode</span>
          <span>{pengembalian.barcode}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Kondisi Buku</span>
          <span className="font-bold">{pengembalian.kondisiBuku}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Keterlambatan</span>
          <span className={pengembalian.keterlambatanHari > 0 ? 'text-rose-600 font-bold' : ''}>
            {pengembalian.keterlambatanHari} hari
          </span>
        </div>
        {pengembalian.totalDenda > 0 && (
          <div className="flex justify-between font-bold text-rose-700 bg-rose-50 p-1 rounded">
            <span>Total Denda</span>
            <span>Rp{pengembalian.totalDenda.toLocaleString('id-ID')}</span>
          </div>
        )}
      </div>

      <div className="my-2 flex justify-center">
        <BarcodeRenderer value={pengembalian.nomorPengembalian} width={1.2} height={24} fontSize={9} />
      </div>

      <div className="pt-2 text-center text-[9px] text-slate-500 leading-snug border-t border-dashed border-slate-400">
        <p>Terima kasih telah membaca dan mengembalikan buku perpustakaan.</p>
        <p className="mt-1">Petugas: {pengembalian.petugasNama}</p>
      </div>
    </div>
  );
};

interface BuktiBayarDendaProps {
  denda: Denda;
  settings: Settings;
}

export const BuktiPembayaranDendaSlip: React.FC<BuktiBayarDendaProps> = ({ denda, settings }) => {
  return (
    <div
      className="w-[90mm] max-w-full p-5 bg-white text-slate-900 border-2 border-slate-800 text-xs leading-normal mx-auto shadow-md print:border-black print:shadow-none"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      <div className="text-center pb-2 border-b-2 border-slate-800">
        <h3 className="font-extrabold text-sm uppercase text-slate-900">{settings.namaSekolah}</h3>
        <h4 className="font-bold text-xs text-blue-900">{settings.namaPerpustakaan}</h4>
        <p className="text-[10px] text-slate-600">KUDUS - JAWA TENGAH</p>
        <div className="mt-1.5 py-0.5 px-3 bg-slate-900 text-white font-bold text-[11px] inline-block rounded print:bg-black">
          KUITANSI PEMBAYARAN DENDA
        </div>
      </div>

      <div className="py-3 space-y-1.5 text-[11px]">
        <div className="flex justify-between">
          <span className="text-slate-600">No. Kuitansi :</span>
          <span className="font-bold">{denda.nomorDenda}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Telah Terima Dari :</span>
          <span className="font-bold">{denda.namaAnggota}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Jenis Denda :</span>
          <span className="font-semibold">{denda.jenisDenda} {denda.jumlahHari > 0 ? `(${denda.jumlahHari} hari)` : ''}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Tanggal Bayar :</span>
          <span>{denda.tanggalBayar || new Date().toLocaleDateString('id-ID')}</span>
        </div>
        <div className="flex justify-between items-center py-2 px-3 bg-slate-100 rounded border border-slate-300 my-2 print:border-black">
          <span className="font-bold text-slate-800">JUMLAH DIBAYAR :</span>
          <span className="font-extrabold text-sm text-emerald-800">Rp{denda.dendaDibayar.toLocaleString('id-ID')}</span>
        </div>
        <div className="flex justify-between text-[10px]">
          <span className="text-slate-600">Sisa Tanggungan :</span>
          <span className="font-bold text-rose-700">Rp{denda.sisaDenda.toLocaleString('id-ID')} ({denda.status})</span>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-300 flex justify-between items-end text-[10px]">
        <div className="text-center">
          <p>Pembayar,</p>
          <div className="h-10 flex items-end justify-center font-semibold">
            ( {denda.namaAnggota} )
          </div>
        </div>
        <div className="text-center">
          <p>Kudus, {new Date().toLocaleDateString('id-ID')}</p>
          <p>Petugas Perpustakaan,</p>
          <div className="h-8 flex items-end justify-center font-bold text-blue-950">
            ( {denda.petugasNama || settings.pustakawan} )
          </div>
        </div>
      </div>
    </div>
  );
};
