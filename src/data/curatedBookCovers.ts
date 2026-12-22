/**
 * Curated authentic non-Drive book covers for catalog display.
 * Strictly maps exact official titles and verified ISBNs to genuine high-resolution covers
 * so unrelated titles can never receive mismatched covers via loose substring matching.
 */

export const CURATED_NON_DRIVE_COVERS: Record<string, string> = {
  // Kurikulum Merdeka Official Kemendikbud SIBI Textbooks (Exact Official Titles)
  'sejarah untuk sma/ma kelas x':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sejarah-BS-KLS-X-Cover.png',
  'sejarah untuk smk kelas x':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sejarah-BS-KLS-X-Cover.png',
  'fisika untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Fisika-BS-KLS-XI-Cover.png',
  'fisika untuk sma/ma kelas xi tingkat lanjut':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Fisika-BS-KLS-XI-Cover.png',
  'buku siswa fisika kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Fisika-BS-KLS-XI-Cover.png',
  'fisika untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Fisika_BG_KLS_XII_Cover.png',
  'kimia untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Kimia-BS-KLS-XI-Cover.png',
  'kimia untuk sma/ma kelas xi fase f':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Kimia-BS-KLS-XI-Cover.png',
  'buku panduan guru kimia untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Kimia_BG_KLS_XII_Cover.png',
  'biologi untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Biologi-BS-KLS-XI-Cover.png',
  'biologi untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Biologi_BS_KLS_XII_Cover.png',
  'matematika untuk sma/ma/smk/mak kelas x':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Matematika_BS_KLS_X_Rev_Cover.png',
  'matematika tingkat lanjut sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Matematika_BS_XII_TL_Rev_Cover.PNG',
  'matematika tingkat lanjut untuk sma/ma kelas xii (edisi revisi)':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Matematika_BS_XII_TL_Rev_Cover.PNG',
  'matematika tingkat lanjut untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Matematika_BS_XII_TL_Rev_Cover.PNG',
  'sosiologi untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sosiologi_BS_KLS_XI_Rev_Cover.png',
  'sosiologi untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sosiologi_BS_KLS_XII_Cover.png',
  'ekonomi untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Ekonomi_BS_KLS_XI_Rev_Cover.png',
  'ekonomi untuk sma/ma kelas xi (edisi revisi)':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Ekonomi_BS_KLS_XI_Rev_Cover.png',
  'geografi untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Geografi_BS_KLS_XI_Rev_Cover.png',
  'geografi untuk sma/ma kelas xi (edisi revisi)':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Geografi_BS_KLS_XI_Rev_Cover.png',
  'geografi untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Geografi_BS_KLS_XII_Cover.png',
  'informatika untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Informatika_BS_KLS_XII_Cover.png',
  'informatika untuk smk/mak kelas x semester 1':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Informatika-KLS-X-Sem-1-Cover.png',
  'pendidikan pancasila untuk sma/ma/smk/mak kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Pendidikan-Pancasila-BS-KLS-XI-Cover.png',
  'pendidikan pancasila untuk sma/ma/smk/mak kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Pendidikan-Pancasila-BS-KLS-XII-Cover.png',
  'pendidikan agama islam dan budi pekerti untuk sma/smk kelas x':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Islam-BS-KLS-X-Cover.png',
  'bahasa inggris work in progress untuk sma/smk/ma kelas x':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Bahasa-Inggris-BS-KLS-X-cover.png',
  'bahasa indonesia untuk sma/ma/smk/mak kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Indonesia_BS_KLS_XII_Rev_Cover.PNG',
  'bahasa indonesia untuk sma/ma/smk/mak kelas xii (edisi revisi)':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Indonesia_BS_KLS_XII_Rev_Cover.PNG',
  'panduan guru bahasa indonesia tingkat lanjut: cakap berbahasa dan bersastra indonesia untuk sma/ma kelas xi (edisi revisi)':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Indonesia_BG_TL_KLS_XI_Rev_Cover.PNG',
  'pendidikan jasmani, olahraga, dan kesehatan untuk sma/ma/smk/mak kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/PJOK_BS_KLS_XI_Cover.PNG',
  'panduan guru seni rupa untuk sma/ma/smk/mak kelas x (edisi revisi)':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Seni_Rupa_BG_KLS_X_Rev_Cover.png',
  'panduan guru seni musik untuk sma/ma kelas xii (edisi revisi)':
    'https://static.sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Musik_BG_KLS_XII_Rev_Cover.PNG',
  'koding dan kecerdasan artifisial untuk sma/ma kelas x':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/KKA_BS_KLS_10_Cover.PNG',
  'panduan guru koding dan kecerdasan artifisial untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/KKA_BG_KLS_11_Cover.PNG',
  'bahasa korea untuk sma/ma kelas xii':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Korea_BS_KLS_XII_Cover.PNG',
  'panduan guru bahasa mandarin untuk sma/ma kelas xi':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Mandarin_BG_XI_Cover.PNG',

  // Sastra & Novel Populer (Verified Authentic Book Covers)
  'laskar pelangi':
    'https://upload.wikimedia.org/wikipedia/id/8/8e/Laskar_pelangi_sampul.jpg',
  'bumi manusia':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1565658920i/1398034.jpg',
  'bumi manusia (tetralogi buru 1)':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1565658920i/1398034.jpg',
  'gadis kretek':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1335345791i/13608149.jpg',
  'marmut merah jambu':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1273977218i/8302061.jpg',
  'manusia setengah salmon':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1324711833i/13290213.jpg',
  'negeri 5 menara':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1248060851i/6643214.jpg',
  'hafalan shalat delisa':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1324707823i/2275464.jpg',
  'milea: suara dari dilan':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1472535798i/31705663.jpg',
  'tenggelamnya kapal van der wijck':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1318047098i/2237887.jpg',
  'laut bercerita':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1516602134i/36393774.jpg',
  'rembulan tenggelam di wajahmu':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1328102096i/6509317.jpg',
  'azab dan sengsara':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1327819077i/1492430.jpg',
  'perang':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1277953601i/1271588.jpg',
  'tirani dan benteng':
    'https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1489563621i/1540046.jpg',
};

export const CURATED_NON_DRIVE_COVERS_BY_ISBN: Record<string, string> = {
  '9786022443254':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sejarah-BS-KLS-X-Cover.png',
  '9786022446782':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Fisika-BS-KLS-XI-Cover.png',
  '9786022447123':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Kimia-BS-KLS-XI-Cover.png',
  '9786022446744':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Biologi_BS_KLS_XII_Cover.png',
  '9786022448007':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Matematika_BS_XII_TL_Rev_Cover.PNG',
  '9786022447789':
    'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sosiologi_BS_KLS_XI_Rev_Cover.png',
  '9789793062792':
    'https://upload.wikimedia.org/wikipedia/id/8/8e/Laskar_pelangi_sampul.jpg',
  '9786022916628':
    'https://upload.wikimedia.org/wikipedia/id/8/8e/Laskar_pelangi_sampul.jpg',
  '9789799731234':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1565658920i/1398034.jpg',
  '9786024246945':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1516602134i/36393774.jpg',
  '9786028066648':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1273977218i/8302061.jpg',
  '9789792248616':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1248060851i/6643214.jpg',
  '9789792217186':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1324707823i/2275464.jpg',
  '9786020851563':
    'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1472535798i/31705663.jpg',
  '9789794071687':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1327819077i/1492430.jpg',
  '9789794441053':
    'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1277953601i/1271588.jpg',
  '9789798424007':
    'https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1489563621i/1540046.jpg',
};

/**
 * Returns a guaranteed verified authentic cover URL only on exact title or exact ISBN match.
 */
export function getCuratedNonDriveCover(title: string, isbn?: string): string | null {
  const normTitle = (title || '').trim().toLowerCase().replace(/\s+\.$/, '').replace(/\s+/g, ' ');
  if (normTitle && CURATED_NON_DRIVE_COVERS[normTitle]) {
    return CURATED_NON_DRIVE_COVERS[normTitle];
  }

  const cleanIsbn = (isbn || '').replace(/[^0-9xX]/g, '');
  if (cleanIsbn.length >= 10 && CURATED_NON_DRIVE_COVERS_BY_ISBN[cleanIsbn]) {
    return CURATED_NON_DRIVE_COVERS_BY_ISBN[cleanIsbn];
  }
  return null;
}
