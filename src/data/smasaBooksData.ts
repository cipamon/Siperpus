export interface RawSmasaBook {
  timestamp?: string;
  judul: string;
  pengarang: string;
  tahunTerbit: number;
  penerbit: string;
  ddc: string;
  isbn: string;
  jumlah: number;
  lokasiRak: string;
  kategori: string;
  coverUrl?: string;
}

export const RAW_SMASA_BOOKS_CSV = `Timestamp,JUDUL BUKU,PENGARANG,TAHUN TERBIT,PENERBIT,DDC (DESIMAL DEWEY CLASIFIKATION),ISBN,JUMLAH BUKU,LOKASI RAK,KALSIFIKASI BUKU,COVER BUKU
18/09/2026 13:13:51,Marmut Merah Jambu,Raditya Dika,2010,Bukunē,C.3,602-8066-64-8,1,Rak fiksi kayu selatan dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=13kwKk-yLz8lmA-qCdqOwOd_uqooLVokf
18/09/2026 13:15:21,PERANAN GENERASI MUDA DALAM MENJUNJUNG NAMA BANGSA,Aang Athorida,2011,Direktorat Jenderal Manajemen Pendidikan Dasar dan Menengah Kementrian Pendidikan Nasional,ilmu-ilmu sosial,978-602-8823-18-0,15,Rak Kayu Selatan,300 – Ilmu Sosial,https://drive.google.com/open?id=1m2KgNxtmxfoUx9W6vYddZmknJy2eCbWM
18/09/2026 13:17:45,jangan bilang cinta,O. Solihin,2008,GEMA INSANI,-,978-979-077-0,1,rak selatan dekat jendela,200 – Agama,https://drive.google.com/open?id=1wecsOwyoJl_xQcY4j5iE6en1kW6dKNgV
18/09/2026 13:18:09,Siapa Pembunuh Peggy Sue,Eileen Goudge,1994,PT. Gramedia Pustaka Utama,S. IV,979-511-800-5,1,Rak kayu fiksi selatan dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1mAvRGGBB9EuNpPwkO6_n_XDxVBJgzre1
18/09/2026 13:19:14,Manusia Setengah Salmon,Raditya Dika,2011,GagasMedia,c.2,979-780-531-X,1,FIKSI,BUKU TEKS,https://drive.google.com/open?id=1mqSJ6LgBWDQsBWm23hRyk_k3ATKmHgZe
18/09/2026 13:20:57,Pelarian Romantis,Sarah Monk,2008,Penerbit Erlangga,C.1,978-979-075-8,1,Rak kayu fiksi selatan dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1E7jpWki6k7a4Jm8nOmAuJUiCNN3muzs9
18/09/2026 13:21:06,The Fountains of Silence,Ruta Sepetys,2019,PT Elex Media Komputindo,Fiksi,978-623-00-1109-2,1,rak kayu fiksi selatan dekat jendela lantai bawah,BUKU TEKS,https://drive.google.com/open?id=1_rPNngCK68reT4cmDi5RZktkhgHUDIpv
18/09/2026 13:21:31,Tenggelamnya Kapal Van Der Wicjk,HAMKA,2002,Bulan Bintang,F HAM T.4,979-418-055-6,1,Selatan,400 – Bahasa,https://drive.google.com/open?id=1DvFeWmw-MVzt3qYo0PfbGbDrDqSgGVOX
18/09/2026 13:21:52,Pasangan Detektif ,agatha christie ,1991,Gramedia ,F.CHRP.3,979-511-053-5,3,rak selatan besi ,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Xyf4A2s1AnmYHZpX3b3kdUWXaU9NUBqr
18/09/2026 13:22:13,Tentara Langit: long road to love,Feryanto Hadi,2010,Pyramedia Yogyakarta,c.1,978-979-3655-,1,FIKSI,BUKU TEKS,https://drive.google.com/open?id=1hC-hxIO-rB6908b8YKVQ4m_m1W3POGDH
18/09/2026 13:23:43,Sembuh dari Patah Hati,Burhan Sodiq Dkk,2015,Gazzamedia,-,978-602-8735-,1,Selatan dekat jendela ,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1LQIPjGvQ9QS6kDzlvGXip1_S27Ylep-5
18/09/2026 13:24:00,Sang Penyair ,Mustafa Lutfi Al Manfaluthi,2002,Navila,F - LUT s,979-9503-00-0,6,rak selatan,800 – Kesusastraan / Satra,https://drive.google.com/open?id=128Tw6Bs6-k3yMZt-TP7VqVePmfoCoM0a
18/09/2026 13:24:05,NEGERI 5 MENARA,A. Fuadi,2009,PT GRAMEDIA PUSTAKA UTAMA,8.992.213,978-979-22-4861-6,1,rak besi belakang dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1NT4xo_kCEmHkX4NybpTjLo3AzCDWxgmc
18/09/2026 13:24:09,Parama Sastra,"Dr. Aryo Vino Setiyanto, S.H.",2010,Panji Pustaka Yogyakarta ,419,979252732X,2,Lt 1,400 – Bahasa,https://drive.google.com/open?id=1qkfQqhozkJhUKRfzErjCGowoXRuFpGCG
18/09/2026 13:25:00,Air Mata Ayah,M. IHSAN,2009,PT. Lithopica,c.2,978-602-96538,1,FIKSI,BUKU TEKS,https://drive.google.com/open?id=1mflrmMYJLs0SksiVFlFVD-iifZVA-WP7
18/09/2026 13:25:32,A Painted House,John Grisham,-,-,-,0-440-29591-2,1,Rak kayu fiksi selatan dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=16vv7yzpPNnRGXkwcXOQWu9w6k8emz7zI
18/09/2026 13:26:41,twivortiare 2,ika natassa,2021,Penerbit Gramedia pustaka utama ,.,9786020311364,1,di loker abu,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Ml1Rqegi116NJcjpt9m5dH_wS0ATMnpH
18/09/2026 13:26:49,Yang Menari dalam Bayangan Inang Mati,Ni Made Purnama Sari,2022,Kepustakaan Populer Gramedia,c.1,978-602-481-921-7,1,rak kayu fiksi selatan lantai bawah,BUKU TEKS,https://drive.google.com/open?id=18uIJIkrYLJkBPJ2cIcZc_Sn-PLM1zLjH
18/09/2026 13:26:54,Hafalan Shalat Delisa,Tere Liye,2005,PT Gramedia Jakarta,c.1,978-979-32106,1,FIKSI,BUKU TEKS,https://drive.google.com/open?id=1anN7cL_Kw0KhlT9wIXYJ4FhXcLEu_kFJ
18/09/2026 13:27:05,belajar dengan hati nurani ,Akh. Muwafik Saleh ,2012,Erlangga ,158.1 SAL bc.1,978-979-009-1,1,rak selatan besi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1gesjkhDLl48JvaVDNn893mVPHx1RE2EF
18/09/2026 13:27:10,Sepagi Itu Kita Berpisah,Marga T.,1992,PT Gramedia Pustaka Utama,-,979-511-976-1,1,Rak Besi Selatan,800 – Kesusastraan / Satra,https://drive.google.com/open?id=13TkNAyj4fMAVf1OTGmXS4ztIdGhyZg_k
18/09/2026 13:27:25,Pengantar Fiqih Mu'amalah,TEUNGKU MUHAMMAD HASBI ASH SHIDDIEQY,1999,"PT. PUSTAKA RIZKI PUTRA, Semarang",-,979-95220-1-3,1,Rak selatan,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1II0LScKVMVMD9gi7NsO0ZBUukNhDs0DA
18/09/2026 13:27:34,Time to Show Off,Laura Khalida,2008,Gema Insani ,KHA t c.1,978-979-077-0,1,Selatan rak 4,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Vah5n8p4LFkAdx8J57XfGb0grMAnWorI
18/09/2026 13:28:36,Senopati Pamungkas,Arswendo Atmowiloto,1988,PT. Gramedia,-,979-403-294-8,1,Rak kayu fiksi selatan dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1wEGWulIZ3JN_HXiBapmX9qmVk-8d-YnJ
18/09/2026 13:29:11,Milea,Pidi Baiq,2016,Pastel Books,-,978-602-0851-56-3,1,selatan,400 – Bahasa,https://drive.google.com/open?id=1Dyaup0fVnPxzGP8Ya8rpPIT1mXCGrC2x
18/09/2026 13:29:50,Lelaki Tua dan Laut,Ernest Hemingway ,2002,Pustaka Jaya,F HEM 1.8.,979-419-173-6,5,rak selatan besi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1tdur4VfB-Sp73r-ZmXG-FaTGfyJV49J1
18/09/2026 13:32:12,Kuasa Dalam Sinema,Krishna Sen,2009,Ombak,c.1,978-602-8335-,1,FIKSI,BUKU TEKS,https://drive.google.com/open?id=1xeH4xNunx-VC2bqPU6l1yUp50vWuqqhf
18/09/2026 13:32:17,Ke Ujung Dunia,Titie Said,1981,SANJAYA Jakarta,F SAI K.1,-,1,Selatan,300 – Ilmu Sosial,https://drive.google.com/open?id=1RmYhe6Bn_m2VDwDk5Uot8_17k5F3qP9T
18/09/2026 13:32:23,Secangkir Kopi & Pencakar Langit,Aqessa Anida,2016,PT Elex Media Komputindo,-,978-602-02-8759,1,Rak besi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1sRg40w-Ktwkr-kO152XV6k8Y9nhs0cwO
18/09/2026 13:32:37,The Principles of Power,Dion Yulianto,2023,Jendela Penerbit,-,978-623-88484-2-6,1,Rak kayu fiksi selatan dekat jendela,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1UfrMwrR7I5AzYS1ggBHKs6jLgLdgPvE0
18/09/2026 13:33:15,laskar pelangi,andrea hirata,2023,penerbit bintang ,.,978-602-291-662-8,2,di loker abu ,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1dd5HiUH3E4ZaHjPAbR4sWl67O03yHiID
18/09/2026 13:33:15,wangsit snbt 2025,tim tentor master,2024,grasindo,-,572480005,1,lantai satu pojok,ENSIKLOPEDI,https://drive.google.com/open?id=1y20OWomO4zzeq6p6zsbu6BIvxpprwTpC
18/09/2026 13:34:46,The Last Lecture,Randy Pausch and jeffrey Zaslow,2021,PT Gramedia Pustaka Umum,-,978-602-06-4170-6,1,rak kayu,"000 – Karya Umum, Komputer, dan Informasi",https://drive.google.com/open?id=1mviwmscPfWsaJB6Lb-_fgVvtDw3BjNlT
18/09/2026 13:36:37,laut bercerita,leila s.chudori,2017,KPG,.,978-602-424-694-5,1,di loker abu,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1avFZoen4C8PxsIDKedZRbddEBpuvVPU4
18/09/2026 13:37:06,Sebuah Episode,Dra. Hanum Safnas,2000,Adicita Karya Nusa,-,979-9246-23-7,1,Rak besi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1tlll-0-Tu97mTkNN6ezJUPuUbz-20idN
18/09/2026 13:38:40,Rintihan Burung Kedasih ,Pandit Kelana,1992,PT Gramedia Pustaka Utama ,-,979-511-407-7,4,fiksi rak ke 4,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1h-haGvq5F6CnktEQmIaRBRQo1ltQgGHj
18/09/2026 13:41:02,Bye Bye Bete,Shafira,2007,Gema Insani,SHA b c.1,978-979-077-0,1,Selatan ,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1jcdXfx_tawbFvuyHj4Jnvgg0tRUCu-ja
21/09/2026 8:09:59,MAJALAH SMASAKU KARMUKA EDISI XLVII,Tim Redaksi Karmuka/ Pagasus Gandifa,2023,SMAN 1 Kudus,-,-,4,Majalah,"000 – Karya Umum, Komputer, dan Informasi",https://drive.google.com/open?id=1Ke3F20P02daPeeQvgFzMZyc-shIRD7zW
21/09/2026 8:12:22,ATHEIS,Achdiat K. Miharja,2010,Pusat Bahasa Kementerian Pendidikan Nasional ,-,979-407-185-4,2,800 - Kesusastraan / Satra,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1K5dcyrJNJsB7spH1M0Pi5M21M9veITxj
21/09/2026 8:14:34,LOLOS Beasiswa Unggulan ke Amerika,Ivana Rachmawati,2017,B First,-,978-602-426-0,1,Ilmu Sosial,300 – Ilmu Sosial,https://drive.google.com/open?id=1lUHgbTVdMLhXYeFWsZ6kXlGU9w_VTvdU
21/09/2026 8:15:15,Buku Siswa Fisika kelas XI ,"Indarti, Aris Prasetyo Nugroho, Naila Hilmiyana Syifa",2016,CV Mediatama,-,978-602-3449-94-1,1,Ilmu Ilmu Murni,500 – Ilmu Murni (Sains dan Matematika),https://drive.google.com/open?id=1UTuHBk7PrGe8IyJjKOHXrfp-tntrQn2H
21/09/2026 8:16:11,"Budi Daya Bawang Putih, Merah, dan Bombay",Singgih Wibowo,2005,Penebar Swadaya ,-,979-8031-77-6,1,Rak 600:Ilmu-Ilmu Terapan,600 – Ilmu Terapan dan Teknologi,https://drive.google.com/open?id=1-jjQT27hmjYcuRBsIqRDcOx3VjEUlm_m
21/09/2026 8:16:43,SOSIOLOGI 2,Elisanti Tintin Rostini,2009,CV. Indradjaja,-,978-979-068-7,1,Ilmu Sosial,300 – Ilmu Sosial,https://drive.google.com/open?id=1E4-MovY28nwakcv6KCxWCJtqPhp92uyk
21/09/2026 8:18:05,Sociology,Drs. Titi Priyono,2011,Yudhistira,-,978-979-092-350-8,1,300 - Ilmu Sosial,300 – Ilmu Sosial,https://drive.google.com/open?id=1HoAUhUdAc9sV2PBpPQ-cJ4X7o5tmFRkw
21/09/2026 8:18:14,Kenangan Kematian,Agatha Christie,1988,PT Gramedia,823,979-403-021-X,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1mQoXFNd9CQXWRptuM04SLV9PuLcVq51E
21/09/2026 8:18:28,Ensiklopedia Fisika Listrik dan Magnet,Agus Salam,2007,Ganeca Exact,-,978-979-571-3,1,Ilmu Pengetahuan,ENSIKLOPEDI,https://drive.google.com/open?id=13BemNIFRDfsiljeVf1ry01jBwsIKLFhZ
21/09/2026 8:19:00,ENGLISH GRAMMAR COMPLETED EDITION ,A. Faidlal Rahman Ali,2009,PUSTAKA WIDYATAMA ,-,979-610-393-1,1,Bahasa,400 – Bahasa,https://drive.google.com/open?id=1Nv00JzZsSRE8ah9fcfJWqf5bkFlPJLD0
21/09/2026 8:19:01,"PEREKAT BANGSA, Pengakuan Sejaraj Kepemudaan Indonesia",Dr. Abdul Syukur,2009,PT INTIMEDIA CIPTANUSANTARA,900,978-979-3432-,1,900 : Sejarah dan Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1pWkJELoBebNnoczgH9atZcTbXzqFbfEd
21/09/2026 8:19:31,TUNJUKKAN DIRIMU!,Nilam Permata,2010,Direktorat Jenderal Manajemen Pendidikan Dasar dan Menengah Kementrian Pendidikan Nasional,-,978-602-8691,1,Ilmu Filsafat,100 – Filsafat dan Psikologi,https://drive.google.com/open?id=168ti7pJ0c-RSFa1YioxeifUp5pnxYjId
21/09/2026 8:20:04,Yogyakarta ibukota perjuangan ,R. Eddy Soekamto,2009,Penerbit NARASI,900,978-979-168-174-2,1,900,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1og2jS3RJ_RHC83fmGQdev1WUSCWlsA1y
21/09/2026 8:20:30,MISTERI SEBUTIR SAFIR,S. Mara Gd,1989,PT Gramedia,899.221,979-403-657-9,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Wep6oFvwKqMk25nefBhH2-WsxgwahOfQ
21/09/2026 8:21:21,TOEFL,Otong Setiawan Djuharie,2010,YRAMA WIDYA,-,978-979-077-1,1,Bahasa ,400 – Bahasa,https://drive.google.com/open?id=1EalWwmYcUnU2vDUtJ9MW482PmubzvNki
21/09/2026 8:21:27,Anakku Curhat Orang Lain?,Muhammad Ahwad Abdul Jawwad,2010,Rahma Media Pustaka,-,979-739-7165,1,Ilmu Filsafat,100 – Filsafat dan Psikologi,https://drive.google.com/open?id=1r74Z1cxoUkLhZif5QezEhiuEgsWrrn5R
21/09/2026 8:21:51,KISAH LAINNYA Catatan 2010-2012,"ARIEL, UKI, LUKMAN, REZA, DAVID",2012,"PT Gramedia, Jakarta",900,978-979-91-04,1,Sejarah dan Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1GIeuO9cLj5b9Vy3KAJCsEZ53SGHAfY1l
21/09/2026 8:23:12,MUSLIHAT DENGAN CERMIN,Agatha Christie,1994,PT Gramedia,823,979-605-106-0,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1ZwI2LKDT1KVnYzooCe0q2ZxLsFwG8Hoc
21/09/2026 8:23:21,ESQ POWER Sebuah Inner Journey Melalui Al Ihsan,Ary Ginanjar Agustia,2003,Penerbit Arga,-,979-97542-1-6,1,Ilmu Filsafat ,100 – Filsafat dan Psikologi,https://drive.google.com/open?id=1ksE9kEccv3tYkGrTeb-aFq1J9GKDP5oo
21/09/2026 8:24:49,MENCARI SUPRIYADI Kesaksian Pembantu Utama Bung Karno,"Baskara T. Wardaya, Sj",2008,PENERBIT GALANGPRESS,900,978-602-8174-,1,900 : Sejarah dan Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1C7qtelWowuTuo8Um8CphVbBTadg6m7uz
21/09/2026 8:25:00,Team BUILDING Kiat Membangun Tim Handal,Robert B. Maddux,2001,Penerbit Erlangga,-,979-781-534-X,1,600:Ilmu-Ilmu Terapan,600 – Ilmu Terapan dan Teknologi,https://drive.google.com/open?id=1KMRwSzObvJn4wz2hSFPGyZnh52hi2UY4
21/09/2026 8:25:49,JANGAN BIARKAN AKU MELANGKAH SEORANG DIRI,Mira W.,1991,Gramedia Pustaka Utama,8X0.3 ,979-511-212-0,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1epdxogHH8nGZfrBn5hjyHArgCsZdxf-h
21/09/2026 8:26:38,SUPERSEMAR PALSU KESAKSIAN TIGA JENDERAL,A. Pambudi,2006,Penerbit Media Pressindo ,900,979-788-094-X,1,900: Sejarah & Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1r7xJbU3AwC-qQmEM2yc7Slv3kKTrCvah
21/09/2026 8:26:49,The True Power Of Water Hikmah Air Dalam Olahjiwa,Masaru Emoto,2006,MQ Publishing,-,979-26-4400-8,1,100 - Filsafat,100 – Filsafat dan Psikologi,https://drive.google.com/open?id=1nKif4Q64amSaMeDghwtwMDw-IAVuOw9F
21/09/2026 8:27:53,PREDATOR-PREDATOR PASCA ORDE BARU,Fajlurrahman Jurdi,2008,PuKAP - Indonesia,900,979-177-521-4,1,Sejarah dan Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1eTTqYVfavf1jalP_GPLOaRUrF40MqDSy
21/09/2026 8:28:40,Meniti di Atas Kabut,Abu Umar Basyier,2011,Shafa Publika,-,602962814-3,1,Fiksi,BIOGRAFI,https://drive.google.com/open?id=1l-3zazFUad6F483QR2CCGLaHSLSgJ2cO
21/09/2026 8:29:22,Dasar - Dasar Balap Sepeda,Kendra & Rene Wenzel,2010,Human Kinetics,700,978-979-534-716-3,1,700:Kesenian & Olahraga,700 – Kesenian dan Olahraga,https://drive.google.com/open?id=11oJaefbcAWwfLftMu2D7RhkuSQyoD-9B
21/09/2026 8:30:13,MISTERI RUBRIK KONTAK HATI - buku kedua,S. Mara Gd.,1993,Gramedia Pustaka Utama,813,979-511-712-2,1,Rak fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1iAiQ8FAVVfpJ3XEgx5p3_zzVgsBMeOwJ
21/09/2026 8:32:02,MISTERI SHALAT SUBUH,Dr. Raghib As-Sirjani,2004,Mu'assasah IQRA',900,979-3653-08-6,1,Sejarah dan Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1DOxDeG-LN7wRlGGermwgHWmsB6cX30XV
21/09/2026 8:32:28,ALIMIN & TAN MALAKA PAHLAWAN YANG DILUPAKAN,Efantino Febriana,2009,Bio Pustaka,900,978-602-8097-20-8,1,900: Sejarah & Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1YJi6meMwpIRvyJcgT-QcgCZDYWyQgqP-
21/09/2026 8:33:48,Ainun mata cinta habibi,Fachmy casofa ,2016,Tiga serangkai,900,978-602-6328-01-4,1,900,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1CaXM064kxrEZPrvZ4cmwh5xvaoIlTY81
21/09/2026 8:36:30,Habibie makna dibalik lensa,Fachmy casofa,2016,Tiga serangkai,900,978-602-6328-01-4,1,900,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1jHqF-RPNMvM4wLxx-KQv4nQQl7U-3FSW
21/09/2026 8:37:11,MRS. McGINTY SUDAH MATI,Agatha Christie,1991,PT Gramedia,823,979-511-106-x,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=18wmrs2GQg_L1gO5u9z5k89Ipcvf2WrVH
21/09/2026 8:37:54,burlian,tere liye,2009,penerbit republika,-,979-979-11026,1,fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1zbvReBg1ql7FivQtbfSYLuQ5aEPlO4aE
21/09/2026 8:39:08,PASANGAN DETEKTIF,Agatha Christie,1991,Pt Gramedia,823,979-511-053-5,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1SBJnoRnM7FQnWeVhFZ3y-hJ3ea09TKIl
21/09/2026 8:41:29,PEMBUNUHAN ABC,Agatha Christie,1988,PT Gramedia,823,979-403-269-7,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1dF3tQBTDFeuYkXXYvdsixC27kLkdQXtv
21/09/2026 8:43:04,MISTERI DENDAM SEORANG ISTRI,Agatha Christie,1989,PT Gramedia,8X0.3,979-403-487-8,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1WafV0V-8wDuZyc5m2fsdcqLBRk4hEyp7
21/09/2026 8:45:12,OBSESI,V. Lestari,1992,Gramedia Pustaka Utama,813,979-511-546-4,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Bq5Xi2JXLT8gHFajmf4HRGDujYgaHOhX
21/09/2026 8:45:22,MEMBONGKAR SUPERSEMAR! ,"Baskara T. Wardaya, SJ",2007,PENERBIT GALANGPRESS ,-,978-602-8174-16-9,1,900: Sejarah & Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1dowxvKkggBFx7Ua_hwBaG6j5SknwP3bE
21/09/2026 8:47:11,Petir,Dee Lestari,2012,Bentang Pustaka,-,978-602-8811-74-3,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1r470NBJuRIFxLW_HzHb4ddd9OZAWVGz6
21/09/2026 8:48:02,PELURUSAN SEJARAH INDONESIA,Asvi Warman Adam,2009,Penerbit Ombak,-,978-602-8335-15-7,1,900 :Sejarah dan Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1XDDDKHisEa2A2jZsiA8aR5To97BJR4GQ
21/09/2026 8:52:28,Sepatu Dahlan,Khrisna Pabichara,2012,noura books,-,978-602-9498,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=17VPUq3S4UDSipAVGQ0-clGAT3mJs1oDF
21/09/2026 8:53:17,PERISTIWA ANDI AZIS,Patrik Matanasi,2009,MedPress ,-,979-788-034-6,1,900: Sejarah & Geografi,900 – Sejarah dan Geografi,https://drive.google.com/open?id=1sk8WuKxOBeondB2dUEqLeWx25K0cZhhH
21/09/2026 8:55:45,Burung burung Manyar ,y.b mangunwijaya,2004,Djambatan,-,979-428-528-5,1,fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Z1Jji5RPtUKVlpmUVvWrvVxIWnGQ_d1t
21/09/2026 8:57:43,Bukan Binatang Biasa,Raditya Dika,2007,Gagas Media,-,979-780-166-7,1,Rak fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=16RzOsc88oqOhtV4mno0r5CTKk8NGfM1z
21/09/2026 9:00:31,Si Kabayan,Yeni Mulyani Supriatin,2004,"Pusat Bahasa, Kementerian Pendidikan Nasional",-,979-685-430-9,1,Rak fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1OxGAy01rUpZat9OaoHC3Uq9YBI048LNe
21/09/2026 9:03:10,nyanyian cinta,kh. A. Mustofa Bisri,2006,Penerbit republika ,-,979-3210-67-2,1,fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1AN7EAc-2Q0CoNcn4W-vf5JmNaQtLgZko
21/09/2026 14:51:44,The 7 Habits of Highly Effective People,Stephen R. Covey,2025,PT Dunamis Intra Sarana,-,978-602-72289-5-5,1,FIKSI,100 – Filsafat dan Psikologi,https://drive.google.com/open?id=1igeHZbokw8qpTV2-iuShDIz_GvMlxiIw
21/09/2026 14:51:57,MUSASHII: Buku Pertama,Eiji Yoshikawa,1985,PT Gramedia,-,6931,1,FIKSI,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1Qh2aoktxsvGdFF2AoJWWsFyFil_6FtgR
21/09/2026 14:56:34,Sang Pemimpi ,Andrea Hirata,2020,Penerbit Bentang (PT Bentang Pustaka),-,978-602-291-663-5,1,Novel,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1FzTBjq71O0jkNujF14dhy4YkExjDqmfM
21/09/2026 14:56:59,START WITH WHY (Cara Pemimpin Besae Menginspirasi Orang untuk Bertindak),SIMON SINEK,2025,"PT Gramedia, Jakarta",-,9786020628837,1,FIKSI,100 – Filsafat dan Psikologi,https://drive.google.com/open?id=1bWv0rkb4fhEir8TTVDdU9Pnx1rouxiVE
21/09/2026 14:59:39,Ancika: Dia yang Bersamaku di Tahun  1995,Pidi Baiq,2021,Pastel Books,-,9786026716897,1,Fiksi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1xI6uEhxBjL9aBQeENETrCc4jmLdVucJT
21/09/2026 15:04:29,HARIMAU! HARIMAU!,Mochtar Lubis,1992,Yayasan Obor Indonesia,-,979-461-109-3,2,FIKSI,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1f8iZa01saTZ4DOFW5n1q_V23MSS_-Zw5
21/09/2026 15:06:20,5 CM,Donny Dhirgantoro,2005,Gramedia,_sastra,978-979-081-6,1,Fiksi,BUKU TEKS,
21/09/2026 15:17:29,Perahu Kertas,Dewi Lestari,2010,Bentang Pustaka,-,978-979-1227-78-0,2,Novel,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1aaFj12klYzQIVfvm-wz1F2VbOG7arswR
21/09/2026 15:20:37,Filosofi teras,Henry manampiring,2018,Penerbit Buku Kompas,-,9786024125189,1,Fiksi,100 – Filsafat dan Psikologi,
23/09/2026 7:50:14,Tenggelamnya Kapal Van Der Wijck,Abdul Malik Karim Amrullah/ Hamka,1939,Bulan Bintang,400 Fiksi,979-418-055-6,1,Rak ke 2,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1rgt1Z58UtLr3uTkOU2yGyh1BMtX2NSZZ
23/09/2026 7:54:34,Siti Nurbaya (Kasih Tak Sampai) ,Marah Rusli,2002,Balai Pustaka Jakarta,-,979-407-167-6,7,FIKSI,BIOGRAFI,https://drive.google.com/open?id=1SPfNXFnDpqiltk9IEICb_2xK78LfdCKh
23/09/2026 7:58:01,ronggeng dukuh paruk,ahmad tohari,2009,gramedi pustaka utama,-,978-979-22-01,1,fiksi,800 – Kesusastraan / Satra,
23/09/2026 7:59:35,Habibie&Ainun,Bacharuddin Jusuf Habibie,2010,PT. THC MANDIRI,-,978-979-1255-13-4,2,200:Sejarah&Geografi,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1K_n_b5q-dIg5JvZdqsZmh411OpVvxZnl
23/09/2026 8:02:41,Sengsara Membawa Nikmat,Tulis Sutan Sati,2000,Balai Pustaka Jakarta,-,979-407-360-1,8,FIKSI,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1HZ-aTC9_iPErDNFTDAfrGoAP8-0qdSiR
23/09/2026 8:06:12,AKAR,DEE LESTARI,2012,PT BENTANG PUSAKA,-,978-602-8811-71-2,4,FIKSI,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1zk7As7vGyKKGzopdzyyh9WrCPH5iAYrd
23/09/2026 8:12:53,Pukat: Serial Anak-Anak Mamak,TERE-LIYE,2010,Republika,-,978-979-11027,1,Fiksi ,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1KErs7S2_S5_xGVhYAwTofTqpsKoPL-M1
23/09/2026 8:18:32,Intelegensi Embun Pagi,Dee Lestari,2016,PT Bentang Pustaka,-,978-602-291-131-9,5,FIKSI,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1E3dvZaCjGkY5b_XYg_KTFwWc0Fry8OEU
23/09/2026 8:31:44,"Ksatria, Putri, & Bintang Jatuh",Dee lestari ,2012,PT BENTANG PUSTAKA ,-,978-602-8811-72-9,5,FIKSI,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1YXNVE-SdRzlYK5eO6l3-BsejQl-dHwut
23/09/2026 15:13:49,Di atas Sajadah Cinta,Habiburrahman El shirazy,2007,penerbit republika,8.992.213,979-321-071-0,1,rak novel atau rak kesusastraan ,800 – Kesusastraan / Satra,https://drive.google.com/open?id=1T2cam5T18PnW9fHfZ_K3SHy-cWBnzhhd`;

/**
 * Helper to parse DDC string from CSV, e.g. "800 – Kesusastraan / Satra" -> "800", "530.12" -> "530"
 */
export function extractDdcCode(ddcStr: string, klasifikasiStr: string): string {
  if (ddcStr && ddcStr !== '-' && ddcStr.trim()) {
    const numMatch = ddcStr.match(/\b\d{3}(\.\d+)?\b/);
    if (numMatch) return numMatch[0];
  }
  if (klasifikasiStr) {
    const numMatch = klasifikasiStr.match(/\b\d{3}\b/);
    if (numMatch) return numMatch[0];
  }
  return '000';
}

/**
 * Clean Google Drive link to thumbnail/preview
 */
export function formatCoverUrl(driveUrl?: string): string {
  if (!driveUrl) return '';
  const match = driveUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w400`;
  }
  return driveUrl;
}
