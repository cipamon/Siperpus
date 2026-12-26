import React, { useEffect, useState, useCallback, useMemo } from 'react';
import JSZip from 'jszip';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  List,
  Loader2,
  Minus,
  Plus,
  AlertCircle,
  BookOpen,
  X,
} from 'lucide-react';

interface EpubChapter {
  id: string;
  title: string;
  href: string;
  blocks: Array<
    | { kind: 'h1' | 'h2' | 'h3'; text: string }
    | { kind: 'p' | 'blockquote'; text: string }
    | { kind: 'hr' }
  >;
}

interface EpubReaderProps {
  epubUrl: string;
  title: string;
  downloadUrl: string;
  originalUrl: string;
  onClose?: () => void;
}

type ReaderTheme = 'dark' | 'sepia' | 'light';

function resolveZipPath(baseDir: string, relativePath: string): string {
  const cleanRel = relativePath.split('#')[0].split('?')[0].trim();
  const decoded = (() => {
    try {
      return decodeURIComponent(cleanRel);
    } catch {
      return cleanRel;
    }
  })();
  const combined = baseDir ? `${baseDir}/${decoded}` : decoded;
  const parts = combined.split('/');
  const resolved: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') resolved.pop();
    else resolved.push(p);
  }
  return resolved.join('/');
}

function getDirname(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(0, idx) : '';
}

function extractSafeBlocksFromHtml(htmlText: string): EpubChapter['blocks'] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'application/xhtml+xml');
  const parseError = doc.querySelector('parsererror');
  const rootDoc = parseError ? parser.parseFromString(htmlText, 'text/html') : doc;

  const body = rootDoc.body || rootDoc.documentElement;
  if (!body) return [];

  const blocks: EpubChapter['blocks'] = [];

  const pushText = (kind: 'h1' | 'h2' | 'h3' | 'p' | 'blockquote', raw: string) => {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    blocks.push({ kind, text: clean });
  };

  const walk = (node: Node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (tag === 'script' || tag === 'style' || tag === 'svg' || tag === 'head') return;
    if (tag === 'hr') {
      blocks.push({ kind: 'hr' });
      return;
    }
    if (tag === 'h1') {
      pushText('h1', el.textContent || '');
      return;
    }
    if (tag === 'h2') {
      pushText('h2', el.textContent || '');
      return;
    }
    if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      pushText('h3', el.textContent || '');
      return;
    }
    if (tag === 'blockquote') {
      pushText('blockquote', el.textContent || '');
      return;
    }
    if (tag === 'p' || tag === 'li' || tag === 'pre') {
      pushText('p', el.textContent || '');
      return;
    }

    // Recurse for structural containers (div, section, article, main, body)
    let hasBlockChild = false;
    el.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const cTag = (child as Element).tagName.toLowerCase();
        if (['p', 'div', 'section', 'article', 'main', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'ul', 'ol', 'li', 'hr', 'table', 'pre'].includes(cTag)) {
          hasBlockChild = true;
        }
      }
    });

    if (hasBlockChild) {
      el.childNodes.forEach((child) => walk(child));
    } else if (tag === 'div' || tag === 'section' || tag === 'article') {
      pushText('p', el.textContent || '');
    }
  };

  walk(body);

  // Fallback if chapter used bare text nodes inside body
  if (blocks.length === 0) {
    const rawText = (body.textContent || '').replace(/\s+/g, ' ').trim();
    if (rawText) pushText('p', rawText);
  }

  return blocks;
}

function findZipEntryCaseInsensitive(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const direct = zip.file(targetPath);
  if (direct) return direct;
  const lower = targetPath.toLowerCase();
  const keys = Object.keys(zip.files);
  const found = keys.find((k) => k.toLowerCase() === lower);
  return found ? zip.files[found] : null;
}

export const EpubReader: React.FC<EpubReaderProps> = ({
  epubUrl,
  title,
  downloadUrl,
  originalUrl,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chapters, setChapters] = useState<EpubChapter[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [bookTitle, setBookTitle] = useState(title);
  const [bookAuthor, setBookAuthor] = useState('');
  const [fontSize, setFontSize] = useState<number>(17);
  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [showToc, setShowToc] = useState(false);

  const loadEpub = useCallback(async () => {
    setLoading(true);
    setError(null);
    setChapters([]);
    setActiveIndex(0);
    setCoverDataUrl(null);

    try {
      const proxyUrl = `/api/sibi/pdf?url=${encodeURIComponent(epubUrl)}&mode=inline&ext=epub&title=${encodeURIComponent(title)}`;
      const res = await fetch(proxyUrl);
      if (!res.ok) {
        throw new Error(`Gagal memuat file EPUB (HTTP ${res.status}).`);
      }
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 100) {
        throw new Error('File EPUB kosong atau tidak valid.');
      }

      const zip = await JSZip.loadAsync(buffer);

      // 1. Locate OPF package file via META-INF/container.xml
      const containerEntry = findZipEntryCaseInsensitive(zip, 'META-INF/container.xml');
      if (!containerEntry) {
        throw new Error('Struktur EPUB tidak memiliki META-INF/container.xml.');
      }
      const containerXml = await containerEntry.async('text');
      const parser = new DOMParser();
      const containerDoc = parser.parseFromString(containerXml, 'application/xml');
      const rootfileEl = containerDoc.querySelector('rootfile');
      const opfPath = rootfileEl?.getAttribute('full-path');
      if (!opfPath) {
        throw new Error('Berkas paket OPF tidak ditemukan di dalam EPUB.');
      }

      const opfEntry = findZipEntryCaseInsensitive(zip, opfPath);
      if (!opfEntry) {
        throw new Error(`Berkas OPF (${opfPath}) tidak ditemukan.`);
      }
      const opfDir = getDirname(opfPath);
      const opfXml = await opfEntry.async('text');
      const opfDoc = parser.parseFromString(opfXml, 'application/xml');

      // Metadata
      const dcTitle = opfDoc.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim();
      const dcCreator = opfDoc.getElementsByTagNameNS('*', 'creator')[0]?.textContent?.trim();
      if (dcTitle) setBookTitle(dcTitle);
      if (dcCreator) setBookAuthor(dcCreator);

      // Manifest map: id -> { href, mediaType, properties }
      const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
      Array.from(opfDoc.getElementsByTagNameNS('*', 'item')).forEach((el) => {
        const id = el.getAttribute('id') || '';
        const href = el.getAttribute('href') || '';
        const mediaType = el.getAttribute('media-type') || '';
        const properties = el.getAttribute('properties') || '';
        if (id && href) {
          manifest.set(id, { href, mediaType, properties });
        }
      });

      // Optional cover extraction
      let coverId = '';
      Array.from(opfDoc.getElementsByTagNameNS('*', 'meta')).forEach((el) => {
        if (el.getAttribute('name') === 'cover' && el.getAttribute('content')) {
          coverId = el.getAttribute('content') || '';
        }
      });
      if (!coverId) {
        for (const [id, item] of manifest.entries()) {
          if (item.properties.includes('cover-image')) {
            coverId = id;
            break;
          }
        }
      }
      if (coverId && manifest.has(coverId)) {
        const coverItem = manifest.get(coverId)!;
        const coverPath = resolveZipPath(opfDir, coverItem.href);
        const coverZip = findZipEntryCaseInsensitive(zip, coverPath);
        if (coverZip) {
          const base64 = await coverZip.async('base64');
          const mime = coverItem.mediaType || 'image/jpeg';
          setCoverDataUrl(`data:${mime};base64,${base64}`);
        }
      }

      // Optional NCX Table of Contents labels
      const tocLabels = new Map<string, string>();
      const ncxItem = Array.from(manifest.values()).find(
        (m) => m.mediaType.includes('dtbncx') || m.href.toLowerCase().endsWith('.ncx')
      );
      if (ncxItem) {
        const ncxPath = resolveZipPath(opfDir, ncxItem.href);
        const ncxEntry = findZipEntryCaseInsensitive(zip, ncxPath);
        if (ncxEntry) {
          const ncxDir = getDirname(ncxPath);
          const ncxXml = await ncxEntry.async('text');
          const ncxDoc = parser.parseFromString(ncxXml, 'application/xml');
          Array.from(ncxDoc.getElementsByTagNameNS('*', 'navPoint')).forEach((np) => {
            const label = np.getElementsByTagNameNS('*', 'text')[0]?.textContent?.trim() || '';
            const src = np.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('src') || '';
            if (label && src) {
              const norm = resolveZipPath(ncxDir, src).toLowerCase();
              if (!tocLabels.has(norm)) tocLabels.set(norm, label);
            }
          });
        }
      }

      // Spine order
      const spineItems = Array.from(opfDoc.getElementsByTagNameNS('*', 'itemref'))
        .map((el) => el.getAttribute('idref') || '')
        .filter(Boolean);

      const loadedChapters: EpubChapter[] = [];
      for (let i = 0; i < spineItems.length; i++) {
        const idref = spineItems[i];
        const item = manifest.get(idref);
        if (!item) continue;
        if (!/html|xml/i.test(item.mediaType) && !/\.(x?html?|xml)$/i.test(item.href)) continue;

        const chapterPath = resolveZipPath(opfDir, item.href);
        const entry = findZipEntryCaseInsensitive(zip, chapterPath);
        if (!entry) continue;

        const html = await entry.async('text');
        const blocks = extractSafeBlocksFromHtml(html);
        if (blocks.length === 0) continue;

        const tocTitle = tocLabels.get(chapterPath.toLowerCase());
        const headingBlock = blocks.find((b) => b.kind === 'h1' || b.kind === 'h2' || b.kind === 'h3');
        const fallbackTitle =
          headingBlock && 'text' in headingBlock
            ? headingBlock.text.slice(0, 65)
            : `Bagian ${loadedChapters.length + 1}`;

        loadedChapters.push({
          id: idref,
          title: tocTitle || fallbackTitle,
          href: chapterPath,
          blocks,
        });
      }

      if (loadedChapters.length === 0) {
        throw new Error('Tidak ditemukan bab teks yang dapat ditampilkan di dalam EPUB ini.');
      }

      setChapters(loadedChapters);
    } catch (err: any) {
      setError(err?.message || 'Gagal membuka file EPUB.');
    } finally {
      setLoading(false);
    }
  }, [epubUrl, title]);

  useEffect(() => {
    loadEpub();
  }, [loadEpub]);

  // Keyboard chapter navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (chapters.length === 0) return;
      if (e.key === 'ArrowRight' && activeIndex < chapters.length - 1) {
        setActiveIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && activeIndex > 0) {
        setActiveIndex((prev) => prev - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapters.length, activeIndex]);

  const activeChapter = chapters[activeIndex] || null;

  const themeClasses = useMemo(() => {
    if (theme === 'dark') {
      return {
        bg: 'bg-[#12161F] text-slate-100',
        paper: 'bg-[#181E2B] border-slate-800 text-slate-100',
        muted: 'text-slate-400',
        bar: 'bg-[#0F172A] border-slate-800 text-slate-200',
        btn: 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700',
      };
    }
    if (theme === 'light') {
      return {
        bg: 'bg-slate-100 text-slate-900',
        paper: 'bg-white border-slate-200 text-slate-900',
        muted: 'text-slate-500',
        bar: 'bg-white border-slate-200 text-slate-800',
        btn: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300',
      };
    }
    return {
      bg: 'bg-[#EAE3D2] text-[#2F2A22]',
      paper: 'bg-[#FAF5EA] border-[#DED3BC] text-[#2B261E]',
      muted: 'text-[#6D6353]',
      bar: 'bg-[#F3ECDC] border-[#DED3BC] text-[#2F2A22]',
      btn: 'bg-[#EAE0CA] hover:bg-[#DFD2B6] text-[#2F2A22] border-[#D3C4A5]',
    };
  }, [theme]);

  if (loading) {
    return (
      <div className="w-full h-full bg-[#12161F] text-white flex flex-col items-center justify-center p-6 text-center gap-3">
        <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
        <p className="text-sm font-bold">Membuka E-Book EPUB…</p>
        <p className="text-xs text-slate-400 max-w-sm">
          Sedang mengunduh dan menyusun bab buku dari Google Drive agar nyaman dibaca langsung di sini.
        </p>
      </div>
    );
  }

  if (error || !activeChapter) {
    return (
      <div className="w-full h-full bg-[#12161F] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[#181D29] border border-slate-800 p-6 sm:p-8 rounded-2xl shadow-2xl space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-white">{title}</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            {error || 'EPUB belum dapat ditampilkan langsung.'} Anda tetap dapat mengunduh file EPUB asli untuk dibaca di aplikasi pembaca (Google Play Books, Moon+ Reader, Apple Books, atau Calibre).
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
            <a
              href={downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Unduh EPUB</span>
            </a>
            <a
              href={originalUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Buka Drive</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full h-full flex flex-col overflow-hidden ${themeClasses.bg}`}>
      {/* Sub Toolbar */}
      <div className={`px-3 sm:px-5 py-2 border-b flex items-center justify-between gap-2 shrink-0 flex-wrap ${themeClasses.bar}`}>
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowToc((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${themeClasses.btn}`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Daftar Bab ({chapters.length})</span>
          </button>
          <span className={`text-xs truncate hidden sm:inline ${themeClasses.muted}`}>
            Bab {activeIndex + 1} / {chapters.length} · {activeChapter.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Font size */}
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.max(13, s - 2))}
            className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center cursor-pointer ${themeClasses.btn}`}
            title="Perkecil huruf"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-bold w-8 text-center tabular-nums">{fontSize}</span>
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.min(26, s + 2))}
            className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center cursor-pointer ${themeClasses.btn}`}
            title="Perbesar huruf"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {/* Theme switcher */}
          <div className="hidden xs:flex items-center gap-1 ml-1">
            {(['sepia', 'light', 'dark'] as ReaderTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`px-2 py-1 rounded-md text-[10px] font-bold capitalize border cursor-pointer ${
                  theme === t ? 'bg-blue-600 text-white border-blue-600' : themeClasses.btn
                }`}
              >
                {t === 'sepia' ? 'Sepia' : t === 'light' ? 'Terang' : 'Gelap'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content + Optional TOC Drawer */}
      <div className="flex-1 flex overflow-hidden relative">
        {showToc && (
          <aside className={`w-72 max-w-[85vw] shrink-0 border-r overflow-y-auto p-3 z-20 ${themeClasses.bar}`}>
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-current/10">
              <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Daftar Isi</span>
              </span>
              <button
                type="button"
                onClick={() => setShowToc(false)}
                className="p-1 rounded hover:bg-black/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {chapters.map((ch, idx) => (
                <button
                  key={ch.id + '-' + idx}
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    setShowToc(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    idx === activeIndex
                      ? 'bg-blue-600 text-white font-bold'
                      : 'hover:bg-black/10'
                  }`}
                >
                  <span className="opacity-60 mr-1.5">{idx + 1}.</span>
                  <span>{ch.title}</span>
                </button>
              ))}
            </div>
          </aside>
        )}

        <div className="flex-1 overflow-y-auto p-3 sm:p-6 md:p-8">
          <article
            className={`max-w-3xl mx-auto rounded-2xl border shadow-sm p-5 sm:p-9 md:p-12 space-y-4 font-serif leading-relaxed ${themeClasses.paper}`}
            style={{ fontSize: `${fontSize}px`, lineHeight: 1.78 }}
          >
            {activeIndex === 0 && coverDataUrl && (
              <div className="flex flex-col items-center text-center pb-4 border-b border-current/10 mb-6">
                <img
                  src={coverDataUrl}
                  alt={bookTitle}
                  className="max-h-72 rounded-lg shadow-md object-contain mb-3"
                />
                <h1 className="text-xl sm:text-2xl font-bold leading-snug">{bookTitle}</h1>
                {bookAuthor && <p className={`text-sm mt-1 ${themeClasses.muted}`}>{bookAuthor}</p>}
              </div>
            )}

            {activeChapter.blocks.map((block, idx) => {
              if (block.kind === 'hr') {
                return <hr key={idx} className="my-6 border-current/15" />;
              }
              if (block.kind === 'h1') {
                return (
                  <h1 key={idx} className="text-[1.45em] font-bold leading-tight pt-2">
                    {block.text}
                  </h1>
                );
              }
              if (block.kind === 'h2') {
                return (
                  <h2 key={idx} className="text-[1.25em] font-bold leading-snug pt-2">
                    {block.text}
                  </h2>
                );
              }
              if (block.kind === 'h3') {
                return (
                  <h3 key={idx} className="text-[1.1em] font-semibold leading-snug pt-1">
                    {block.text}
                  </h3>
                );
              }
              if (block.kind === 'blockquote') {
                return (
                  <blockquote
                    key={idx}
                    className={`border-l-4 border-blue-500/60 pl-4 italic my-3 ${themeClasses.muted}`}
                  >
                    {block.text}
                  </blockquote>
                );
              }
              return (
                <p key={idx} className="text-justify">
                  {block.text}
                </p>
              );
            })}
          </article>

          {/* Bottom Chapter Navigation */}
          <div className="max-w-3xl mx-auto mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              className={`px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${themeClasses.btn}`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Bab Sebelumnya</span>
            </button>

            <span className={`text-xs font-semibold tabular-nums ${themeClasses.muted}`}>
              {activeIndex + 1} / {chapters.length}
            </span>

            <button
              type="button"
              disabled={activeIndex >= chapters.length - 1}
              onClick={() => setActiveIndex((prev) => Math.min(chapters.length - 1, prev + 1))}
              className={`px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${themeClasses.btn}`}
            >
              <span>Bab Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
