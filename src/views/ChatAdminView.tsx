import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  User,
  Users,
  Clock,
  CheckCheck,
  Sparkles,
  Bot,
  Filter,
  RefreshCw,
  Info,
  Shield,
  BookOpen,
  Zap,
  Sliders,
  Check,
  ChevronRight,
  HelpCircle,
  Laptop,
  X
} from 'lucide-react';
import { db } from '../services/db';
import { Anggota, ChatPesan, ChatSession, User as UserType } from '../types';
import { MemberPhoto } from '../components/MemberPhoto';
import { normalizeKelasUnitOption, matchesKelasUnitOption } from '../utils/kelasUnitOption';

interface ChatAdminViewProps {
  currentUser?: UserType | null;
}

const CANNED_REPLIES = [
  'Halo! Terima kasih telah menghubungi Perpustakaan SMA Negeri 1 Kudus. Ada yang bisa kami bantu?',
  'Buku yang Anda tanyakan tersedia di perpustakaan. Anda dapat meminjamnya langsung di bagian sirkulasi.',
  'Mohon maaf, saat ini buku tersebut sedang dipinjam oleh pemustaka lain. Anda dapat melakukan reservasi.',
  'Surat Keterangan Bebas Pustaka dapat Anda unduh langsung di menu "Layanan Mandiri" jika tidak ada tanggungan denda/buku.',
  'Ruang Baca Virtual Kurikulum Merdeka (SIBI) dan koleksi e-book dapat diakses langsung secara gratis 24 jam.',
];

const AI_TOPIC_TEMPLATES = [
  {
    label: '🔍 Cari Koleksi Buku',
    prompt: 'Apakah buku yang ditanyakan pemustaka ini ada di katalog fisik perpustakaan? Jelaskan pengarang, klasifikasi DDC, dan lokasi raknya.',
  },
  {
    label: '⏰ Info Jam Buka & Layanan',
    prompt: 'Jelaskan jadwal resmi jam operasional Perpustakaan SMA Negeri 1 Kudus untuk hari Senin-Kamis dan Jumat.',
  },
  {
    label: '💻 Panduan Ruang Baca Virtual',
    prompt: 'Jelaskan cara mengakses Ruang Baca Virtual untuk membaca e-book Kurikulum Merdeka Kemendikdasmen (SIBI) dan fitur flipbook/PDF reader.',
  },
  {
    label: '📋 Syarat Peminjaman & Bebas Pustaka',
    prompt: 'Jelaskan batas kuota pinjam buku, durasi hari peminjaman, serta alur pengunduhan Surat Bebas Pustaka di SMASA Kudus.',
  },
];

export const ChatAdminView: React.FC<ChatAdminViewProps> = ({ currentUser }) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [members, setMembers] = useState<Anggota[]>(() => db.getState().anggota || []);
  const [users, setUsers] = useState<UserType[]>(() => db.getState().users || []);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [draftSession, setDraftSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatPesan[]>([]);
  const [replyInput, setReplyInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [kelasFilter, setKelasFilter] = useState<string>('ALL');
  const [memberLimit, setMemberLimit] = useState<number>(60);

  // Gemini AI Auto-Reply State
  const [isAutoReplyEnabled, setIsAutoReplyEnabled] = useState<boolean>(() => {
    return localStorage.getItem('siperpus_gemini_auto_reply') === 'true';
  });
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(false);
  const [aiTestPrompt, setAiTestPrompt] = useState('');
  const [aiTestResult, setAiTestResult] = useState('');
  const [isTestLoading, setIsTestLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isAutoReplyInFlight = useRef<Record<string, boolean>>({});

  const loadData = () => {
    const state = db.getState();
    const list = db.getChatSessions();
    setSessions(list);
    setMembers(state.anggota || []);
    setUsers(state.users || []);
    setSelectedSessionId((prev) => {
      if (!prev && list.length > 0) return list[0].sessionId;
      return prev;
    });
  };

  useEffect(() => {
    loadData();
    const unsubscribe = db.subscribe(() => {
      loadData();
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      const msgs = db.getChatMessages(selectedSessionId);
      setMessages(msgs);
      db.markChatAsRead(selectedSessionId, 'ADMIN');
    } else {
      setMessages([]);
    }
  }, [selectedSessionId, sessions]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Toggle Auto-Reply AI Setting
  const handleToggleAutoReply = () => {
    const nextVal = !isAutoReplyEnabled;
    setIsAutoReplyEnabled(nextVal);
    localStorage.setItem('siperpus_gemini_auto_reply', String(nextVal));
    setAiStatusMsg(
      nextVal
        ? '🤖 Auto-Reply AI (Gemini 3.8 Flash) DIAKTIFKAN untuk pesan baru pemustaka.'
        : 'Auto-Reply AI dinonaktifkan. Anda melayani secara manual.'
    );
    setTimeout(() => setAiStatusMsg(null), 4000);
  };

  // Background Auto-Reply processor when Auto-Reply is enabled
  useEffect(() => {
    if (!isAutoReplyEnabled) return;

    let rateLimitUntil = 0;
    const checkAndAutoReply = async () => {
      if (document.visibilityState !== 'visible' || Date.now() < rateLimitUntil) return;
      const allSessions = db.getChatSessions();
      for (const sess of allSessions) {
        if (isAutoReplyInFlight.current[sess.sessionId]) continue;

        const msgs = db.getChatMessages(sess.sessionId);
        if (msgs.length === 0) continue;
        const lastMsg = msgs[msgs.length - 1];

        // Check if last message is from user waiting for response
        if (lastMsg.recipient === 'ADMIN' && !lastMsg.isReadByAdmin) {
          isAutoReplyInFlight.current[sess.sessionId] = true;
          try {
            // Build recent message history
            const history = msgs.slice(-5).map((m) => ({
              role: m.senderRole === 'ADMIN' ? 'model' : 'user',
              text: m.text,
            }));

            const res = await fetch('/api/ai-chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: lastMsg.text,
                history,
                userRole: sess.senderRole,
                userName: sess.senderName,
              }),
            });

            if (res.status === 429) {
              rateLimitUntil = Date.now() + 60_000;
              break;
            }
            if (res.ok) {
              const data = await res.json();
              if (data && data.reply) {
                db.replyChatAsAdmin(
                  sess.sessionId,
                  data.reply,
                  currentUser,
                  true,
                  'gemini-3.8-flash'
                );
                db.markChatAsRead(sess.sessionId, 'ADMIN');
                loadData();
                if (sess.sessionId === selectedSessionId) {
                  setMessages(db.getChatMessages(sess.sessionId));
                }
              }
            }
          } catch (err) {
            console.warn('[Gemini Auto-Reply Error]:', err);
          } finally {
            delete isAutoReplyInFlight.current[sess.sessionId];
          }
        }
      }
    };

    const autoTimer = setInterval(checkAndAutoReply, 15000);
    return () => clearInterval(autoTimer);
  }, [isAutoReplyEnabled, selectedSessionId, currentUser]);

  // Generate AI Draft / Answer for the current session
  const handleGenerateAiResponse = async (customPrompt?: string, sendImmediately: boolean = false) => {
    if (!selectedSessionId || isAiGenerating) return;

    const msgs = db.getChatMessages(selectedSessionId);
    const userMsgs = msgs.filter((m) => m.recipient === 'ADMIN');
    const lastUserMsg = userMsgs.length > 0 ? userMsgs[userMsgs.length - 1].text : '';

    const effectivePrompt =
      customPrompt ||
      lastUserMsg ||
      'Tolong berikan informasi lengkap mengenai perpustakaan SMA Negeri 1 Kudus, koleksi buku, dan ruang baca virtual.';

    setIsAiGenerating(true);
    setAiStatusMsg('✨ Gemini 3.8 Flash sedang menganalisis data perpustakaan...');

    try {
      const history = msgs.slice(-6).map((m) => ({
        role: m.senderRole === 'ADMIN' ? 'model' : 'user',
        text: m.text,
      }));

      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: effectivePrompt,
          history,
          userRole: selectedSession?.senderRole || 'UMUM',
          userName: selectedSession?.senderName || 'Pemustaka',
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const replyText = json.reply || '';
        if (replyText) {
          if (sendImmediately) {
            db.replyChatAsAdmin(
              selectedSessionId,
              replyText,
              currentUser,
              true,
              'gemini-3.8-flash'
            );
            setMessages(db.getChatMessages(selectedSessionId));
            loadData();
            setAiStatusMsg('✅ Pesan berhasil dijawab secara otomatis menggunakan Gemini API!');
          } else {
            setReplyInput(replyText);
            setAiStatusMsg('💡 Draf jawaban Gemini berhasil dimasukkan ke input teks.');
          }
        }
      } else {
        throw new Error('Gagal menghubungi Gemini API');
      }
    } catch {
      setAiStatusMsg('Gagal menghasilkan jawaban dari model AI.');
    } finally {
      setIsAiGenerating(false);
      setTimeout(() => setAiStatusMsg(null), 4000);
    }
  };

  // Test Assistant in Sidebar Drawer
  const handleRunAiTest = async (promptOverride?: string) => {
    const text = (promptOverride || aiTestPrompt).trim();
    if (!text || isTestLoading) return;

    setIsTestLoading(true);
    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          userRole: 'ADMIN',
          userName: currentUser?.nama || 'Petugas',
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setAiTestResult(json.reply || 'Tidak ada respon dari model AI.');
      }
    } catch {
      setAiTestResult('Gagal menghubungi Gemini API.');
    } finally {
      setIsTestLoading(false);
    }
  };

  const handleSendReply = (textToSend?: string) => {
    const text = (textToSend || replyInput).trim();
    if (!text || !selectedSessionId) return;

    db.replyChatAsAdmin(
      selectedSessionId,
      text,
      currentUser,
      false
    );

    setReplyInput('');
    setDraftSession(null);
    const msgs = db.getChatMessages(selectedSessionId);
    setMessages(msgs);
    loadData();
  };

  const mapJenisToRole = (jenis?: string): 'SISWA' | 'GURU' | 'TENDIK' | 'UMUM' => {
    if (jenis === 'Siswa') return 'SISWA';
    if (jenis === 'Guru') return 'GURU';
    if (jenis === 'Tenaga Kependidikan') return 'TENDIK';
    return 'UMUM';
  };

  const userLookup = useMemo(() => {
    const byAnggotaId = new Map<string, UserType>();
    const byNis = new Map<string, UserType>();
    for (const u of users) {
      if (u.anggotaId) byAnggotaId.set(u.anggotaId, u);
      if (u.nisNip) byNis.set(u.nisNip.trim().toLowerCase(), u);
      if (u.username) byNis.set(u.username.trim().toLowerCase(), u);
    }
    return { byAnggotaId, byNis };
  }, [users]);

  const memberBySessionId = useMemo(() => {
    const map = new Map<string, Anggota>();
    for (const m of members) {
      const matchedUser =
        userLookup.byAnggotaId.get(m.id) ||
        (m.nisNip ? userLookup.byNis.get(m.nisNip.trim().toLowerCase()) : undefined);
      if (matchedUser?.id) map.set(`USER-${matchedUser.id}`, m);
      map.set(`MEMBER-${m.id}`, m);
    }
    return map;
  }, [members, userLookup]);

  const getMemberSessionId = (m: Anggota): string => {
    const matchedUser =
      userLookup.byAnggotaId.get(m.id) ||
      (m.nisNip ? userLookup.byNis.get(m.nisNip.trim().toLowerCase()) : undefined);
    return matchedUser?.id ? `USER-${matchedUser.id}` : `MEMBER-${m.id}`;
  };

  const sessionMapById = useMemo(() => {
    const map = new Map<string, ChatSession>();
    for (const s of sessions) map.set(s.sessionId, s);
    return map;
  }, [sessions]);

  // Dynamic Kelas / Unit options based on selected Kategori
  const availableKelasOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) {
      const role = mapJenisToRole(m.jenisAnggota);
      if (roleFilter !== 'ALL' && role !== roleFilter) continue;
      const k = normalizeKelasUnitOption(m.kelas, m.jenisAnggota);
      if (k) set.add(k);
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, 'id-ID', { numeric: true, sensitivity: 'base' })
    );
  }, [members, roleFilter]);

  useEffect(() => {
    if (kelasFilter !== 'ALL' && !availableKelasOptions.includes(kelasFilter)) {
      setKelasFilter('ALL');
    }
  }, [availableKelasOptions, kelasFilter]);

  useEffect(() => {
    setMemberLimit(60);
  }, [searchQuery, roleFilter, kelasFilter]);

  const handleSelectMemberForChat = (m: Anggota) => {
    const targetSessionId = getMemberSessionId(m);
    const existing = sessionMapById.get(targetSessionId);
    if (existing) {
      setDraftSession(null);
      setSelectedSessionId(existing.sessionId);
      return;
    }
    const identityStr = [m.kelas, m.nisNip || m.nomorAnggota].filter(Boolean).join(' • ');
    const newDraft: ChatSession = {
      sessionId: targetSessionId,
      senderId: m.id,
      senderName: m.nama,
      senderRole: mapJenisToRole(m.jenisAnggota),
      senderIdentity: identityStr || m.nomorAnggota,
      lastMessage: 'Belum ada pesan. Kirim pesan untuk memulai percakapan.',
      lastMessageAt: new Date().toISOString(),
      unreadAdminCount: 0,
      status: 'OPEN',
    };
    setDraftSession(newDraft);
    setSelectedSessionId(targetSessionId);
  };

  const mapRoleToJenis = (role?: string): string => {
    if (role === 'SISWA') return 'Siswa';
    if (role === 'GURU') return 'Guru';
    if (role === 'TENDIK') return 'Tenaga Kependidikan';
    return 'Umum';
  };

  const resolveSessionMember = (s?: ChatSession): Anggota | undefined => {
    if (!s) return undefined;
    const direct = memberBySessionId.get(s.sessionId);
    if (direct) return direct;
    const cleanName = (s.senderName || '').trim().toLowerCase();
    return members.find(
      (m) =>
        (s.senderId && m.id === s.senderId) ||
        (cleanName && (m.nama || '').trim().toLowerCase() === cleanName)
    );
  };

  const selectedSession =
    sessions.find((s) => s.sessionId === selectedSessionId) ||
    (draftSession && draftSession.sessionId === selectedSessionId ? draftSession : undefined);

  const selectedMember = resolveSessionMember(selectedSession);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (roleFilter !== 'ALL' && s.senderRole !== roleFilter) return false;
      const linkedMember = memberBySessionId.get(s.sessionId);
      if (kelasFilter !== 'ALL') {
        const identityText = (s.senderIdentity || '').toLowerCase();
        const isExactMatch = matchesKelasUnitOption(
          kelasFilter,
          linkedMember?.kelas,
          linkedMember?.jenisAnggota || mapRoleToJenis(s.senderRole)
        );
        const isIdentityMatch =
          kelasFilter !== 'Guru' &&
          kelasFilter !== 'Staff' &&
          identityText.includes(kelasFilter.toLowerCase());
        if (!isExactMatch && !isIdentityMatch) {
          return false;
        }
      }
      if (!normalizedQuery) return true;
      return (
        s.senderName.toLowerCase().includes(normalizedQuery) ||
        (s.senderIdentity && s.senderIdentity.toLowerCase().includes(normalizedQuery)) ||
        (linkedMember?.kelas && linkedMember.kelas.toLowerCase().includes(normalizedQuery)) ||
        (linkedMember?.nisNip && linkedMember.nisNip.toLowerCase().includes(normalizedQuery)) ||
        s.lastMessage.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [sessions, roleFilter, kelasFilter, normalizedQuery, memberBySessionId]);

  const { filteredMembers, isClassSearchActive } = useMemo(() => {
    const qCompact = normalizedQuery.replace(/[\s\-_./]+/g, '');
    let hasClassMatch = kelasFilter !== 'ALL';
    const list = members
      .filter((m) => {
        const classFields = [m.kelas, m.rombel, m.rombelSaatIni]
          .filter((v): v is string => Boolean(v && v.trim() && v.trim() !== '-'))
          .map((v) => v.trim().toLowerCase());
        const role = mapJenisToRole(m.jenisAnggota);
        if (roleFilter !== 'ALL' && role !== roleFilter) return false;
        if (
          kelasFilter !== 'ALL' &&
          !matchesKelasUnitOption(kelasFilter, m.kelas, m.jenisAnggota, [m.rombel, m.rombelSaatIni])
        ) {
          return false;
        }
        if (!normalizedQuery) return true;
        const byClass = classFields.some(
          (c) => c.includes(normalizedQuery) || (qCompact.length >= 2 && c.replace(/[\s\-_./]+/g, '').includes(qCompact))
        );
        if (byClass) hasClassMatch = true;
        return (
          (m.nama || '').toLowerCase().includes(normalizedQuery) ||
          (m.nisNip || '').toLowerCase().includes(normalizedQuery) ||
          (m.nomorAnggota || '').toLowerCase().includes(normalizedQuery) ||
          byClass ||
          (m.jenisAnggota || '').toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id-ID'));
    return { filteredMembers: list, isClassSearchActive: hasClassMatch };
  }, [members, roleFilter, kelasFilter, normalizedQuery]);

  const hasActiveFilters = Boolean(normalizedQuery) || roleFilter !== 'ALL' || kelasFilter !== 'ALL';

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'SISWA':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">Siswa</span>;
      case 'GURU':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">Guru</span>;
      case 'TENDIK':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800">Tendik</span>;
      case 'ADMIN':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">Admin</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">Umum / Tamu</span>;
    }
  };

  return (
    <div className="h-[calc(100vh-5rem)] flex flex-col p-4 md:p-6 bg-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white flex items-center justify-center shadow-md">
              <Bot className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-bold text-slate-900">Pusat Layanan Chat & AI Perpustakaan</h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
                  <Sparkles className="w-3 h-3 mr-1 text-blue-600" />
                  Gemini 3.8 Flash Active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Pesan langsung pemustaka SMA Negeri 1 Kudus dengan asisten otomatis cerdas
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls Header */}
        <div className="flex items-center space-x-2.5 flex-wrap">
          {/* Auto-Reply AI Toggle Button */}
          <button
            onClick={handleToggleAutoReply}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 shadow-xs border cursor-pointer ${
              isAutoReplyEnabled
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-500 shadow-emerald-500/20'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
            title="Aktifkan agar model Gemini otomatis merespons pesan pemustaka mengenai buku, ruang baca virtual & jam buka"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isAutoReplyEnabled ? 'bg-white animate-ping' : 'bg-slate-400'
              }`}
            ></span>
            <span>Auto-Reply AI: {isAutoReplyEnabled ? 'AKTIF' : 'NONAKTIF'}</span>
          </button>

          {/* Test Assistant AI Panel Button */}
          <button
            onClick={() => setIsAiPanelOpen(!isAiPanelOpen)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 border cursor-pointer ${
              isAiPanelOpen
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Asisten Gemini</span>
          </button>

          <div className="bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-xs text-xs text-slate-600 flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            <span>Total {sessions.length} Sesi</span>
          </div>
        </div>
      </div>

      {/* AI Status notification bar */}
      {aiStatusMsg && (
        <div className="mb-3 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-medium flex items-center justify-between shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-blue-600 animate-spin" />
            <span>{aiStatusMsg}</span>
          </div>
          <button
            onClick={() => setAiStatusMsg(null)}
            className="text-xs text-blue-500 hover:text-blue-800 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main chat layout */}
      <div className="flex-1 min-h-0 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col md:flex-row">
        {/* Left column: Session List */}
        <div className="w-full md:w-80 lg:w-96 border-r border-slate-200 flex flex-col h-full bg-slate-50/50">
          {/* Pencarian Cepat + Dropdown Kategori & Dropdown Kelas */}
          <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white">
            {/* Pencarian Cepat */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Pencarian cepat: nama siswa, NIS/NIP, kelas, atau pesan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                  title="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dropdown Kategori & Dropdown Kelas */}
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Kategori
                </label>
                <select
                  aria-label="Filter Kategori Anggota"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white cursor-pointer"
                >
                  <option value="ALL">Semua Kategori</option>
                  <option value="SISWA">Siswa</option>
                  <option value="GURU">Guru</option>
                  <option value="TENDIK">Tenaga Kependidikan</option>
                  <option value="UMUM">Umum / Tamu</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Kelas / Unit
                </label>
                <select
                  aria-label="Filter Kelas Anggota"
                  value={kelasFilter}
                  onChange={(e) => setKelasFilter(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white cursor-pointer"
                >
                  <option value="ALL">Semua Kelas ({availableKelasOptions.length})</option>
                  {availableKelasOptions.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ringkasan Hasil & Reset */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
              <span className="truncate">
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {filteredMembers.length}
                </span>{' '}
                anggota
                <span className="mx-1 text-slate-300">·</span>
                <span className="font-mono tabular-nums font-semibold text-blue-700">
                  {filteredSessions.length}
                </span>{' '}
                sesi chat
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setRoleFilter('ALL');
                    setKelasFilter('ALL');
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {/* Daftar Sesi Aktif & Nama Siswa / Anggota */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {/* 1. Sesi Percakapan Aktif */}
            {filteredSessions.length > 0 && (
              <div>
                <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200/70 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Percakapan Aktif
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500">
                    {filteredSessions.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {filteredSessions.map((s) => {
                    const isSelected = s.sessionId === selectedSessionId;
                    const linkedMember = resolveSessionMember(s);
                    return (
                      <button
                        key={s.sessionId}
                        type="button"
                        onClick={() => {
                          setDraftSession(null);
                          setSelectedSessionId(s.sessionId);
                        }}
                        className={`w-full text-left p-3 flex items-start space-x-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-950'
                            : 'hover:bg-slate-100/70 bg-white'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl overflow-hidden border shrink-0 bg-slate-100 ${
                            isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-slate-200'
                          }`}
                        >
                          <MemberPhoto
                            foto={linkedMember?.foto}
                            jenisAnggota={linkedMember?.jenisAnggota || mapRoleToJenis(s.senderRole)}
                            jenisKelamin={linkedMember?.jenisKelamin}
                            alt={s.senderName}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5 gap-1">
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {s.senderName}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                              {new Date(s.lastMessageAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mb-0.5 truncate">
                            <span className="font-semibold text-blue-700">{s.senderRole}</span>
                            {(linkedMember?.kelas || s.senderIdentity) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">
                                  {linkedMember?.kelas || s.senderIdentity}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">{s.lastMessage}</p>
                        </div>

                        {s.unreadAdminCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-bold bg-red-600 text-white shrink-0">
                            {s.unreadAdminCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. Daftar Nama Siswa / Anggota (Muncul Langsung & Bisa Diklik Mulai Chat) */}
            <div>
              <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200/70 flex items-center justify-between sticky top-0 z-10">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-blue-600" />
                  <span>
                    Daftar Nama{' '}
                    {roleFilter === 'SISWA'
                      ? 'Siswa'
                      : roleFilter === 'GURU'
                      ? 'Guru'
                      : roleFilter === 'TENDIK'
                      ? 'Tenaga Kependidikan'
                      : roleFilter === 'UMUM'
                      ? 'Umum'
                      : 'Siswa & Anggota'}
                    {kelasFilter !== 'ALL' ? ` — ${kelasFilter}` : ''}
                  </span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-500">
                  {filteredMembers.length}
                </span>
              </div>

              {filteredMembers.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">
                  Tidak ada nama siswa/anggota yang cocok dengan filter.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(isClassSearchActive ? filteredMembers : filteredMembers.slice(0, memberLimit)).map((m) => {
                    const mSessionId = getMemberSessionId(m);
                    const hasSession = sessionMapById.has(mSessionId);
                    const isSelected = selectedSessionId === mSessionId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectMemberForChat(m)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-950'
                            : 'hover:bg-slate-100/70 bg-white'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-lg overflow-hidden border shrink-0 bg-slate-100 ${
                            isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-slate-200'
                          }`}
                        >
                          <MemberPhoto
                            foto={m.foto}
                            jenisAnggota={m.jenisAnggota}
                            jenisKelamin={m.jenisKelamin}
                            alt={m.nama}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {m.nama}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 truncate">
                            <span>{m.kelas || m.jenisAnggota}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {m.nisNip || m.nomorAnggota}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                            hasSession ? 'text-emerald-700' : 'text-blue-600'
                          }`}
                        >
                          {hasSession ? 'Buka Chat' : 'Mulai Chat'}
                        </span>
                      </button>
                    );
                  })}

                  {!isClassSearchActive && filteredMembers.length > memberLimit && (
                    <div className="p-2.5 bg-slate-50 text-center">
                      <button
                        type="button"
                        onClick={() => setMemberLimit((prev) => prev + 60)}
                        className="w-full py-2 px-3 text-xs font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-xl transition-colors cursor-pointer"
                      >
                        Muat {Math.min(60, filteredMembers.length - memberLimit)} nama lagi (dari{' '}
                        {filteredMembers.length})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right column: Active Chat Thread */}
        <div className="flex-1 flex flex-col h-full bg-white relative">
          {selectedSession ? (
            <>
              {/* Active User Header */}
              <div className="px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 shadow-xs">
                    <MemberPhoto
                      foto={selectedMember?.foto}
                      jenisAnggota={selectedMember?.jenisAnggota || mapRoleToJenis(selectedSession.senderRole)}
                      jenisKelamin={selectedMember?.jenisKelamin}
                      alt={selectedSession.senderName}
                      className="w-full h-full object-cover object-top"
                      loading="eager"
                    />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h2 className="font-bold text-sm text-slate-900">
                        {selectedSession.senderName}
                      </h2>
                      {getRoleBadge(selectedSession.senderRole)}
                    </div>
                    <p className="text-xs text-slate-500">
                      {selectedSession.senderIdentity || 'Pengunjung Perpustakaan'} • Sesi ID:{' '}
                      <span className="font-mono text-[11px] text-slate-400">{selectedSession.sessionId}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {/* One-click Auto Answer via Gemini */}
                  <button
                    onClick={() => handleGenerateAiResponse(undefined, true)}
                    disabled={isAiGenerating}
                    className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
                    title="Jawab pertanyaan terakhir pemustaka secara otomatis menggunakan Gemini API"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>Auto-Jawab AI Gemini</span>
                  </button>

                  <button
                    onClick={() => {
                      db.markChatAsRead(selectedSession.sessionId, 'ADMIN');
                      loadData();
                    }}
                    className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-blue-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                  >
                    Tandai Dibaca
                  </button>
                </div>
              </div>

              {/* Messages area */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/30">
                {messages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mb-3">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      Mulai Percakapan dengan {selectedSession.senderName}
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mt-1">
                      Belum ada riwayat pesan. Ketik pesan di kolom bawah atau pilih Template Cepat untuk langsung mengirim pesan ke pemustaka ini.
                    </p>
                  </div>
                )}
                {messages.map((m) => {
                  const isAdmin = m.senderRole === 'ADMIN' || m.recipient === 'USER';
                  return (
                    <div
                      key={m.id}
                      className={`flex gap-3 ${isAdmin ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isAdmin && (
                        <div className="w-8 h-8 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex-shrink-0 mt-0.5">
                          <MemberPhoto
                            foto={selectedMember?.foto}
                            jenisAnggota={selectedMember?.jenisAnggota || mapRoleToJenis(m.senderRole)}
                            jenisKelamin={selectedMember?.jenisKelamin}
                            alt={m.senderName}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                      )}
                      <div
                        className={`max-w-[78%] rounded-2xl p-4 text-sm shadow-sm ${
                          isAdmin
                            ? 'bg-blue-600 text-white rounded-br-none'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold ${
                                isAdmin ? 'text-blue-200' : 'text-slate-500'
                              }`}
                            >
                              {m.senderName} {isAdmin && !m.isAiGenerated && ' (Staf Pustakawan)'}
                            </span>
                            {m.isAiGenerated && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-white/20 text-white text-[9px] font-extrabold border border-white/30 backdrop-blur-xs">
                                <Sparkles className="w-2.5 h-2.5 text-cyan-200" />
                                Gemini 3.8 Flash
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[9px] ${
                              isAdmin ? 'text-blue-200' : 'text-slate-400'
                            }`}
                          >
                            {new Date(m.timestamp).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                      </div>
                      {isAdmin && (
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5 shadow-sm ${
                            m.isAiGenerated
                              ? 'bg-gradient-to-tr from-cyan-600 to-blue-700 text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {m.isAiGenerated ? <Bot className="w-4 h-4 text-cyan-200" /> : 'A'}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Gemini AI Knowledge Query Shortcuts */}
              <div className="px-4 py-2 bg-indigo-50/60 border-t border-indigo-100 flex items-center gap-1.5 overflow-x-auto text-xs">
                <span className="text-[10px] font-bold text-indigo-900 flex items-center gap-1 shrink-0 mr-1">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Gemini Smart Topics:
                </span>
                {AI_TOPIC_TEMPLATES.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleGenerateAiResponse(item.prompt, false)}
                    disabled={isAiGenerating}
                    className="px-2.5 py-1 rounded-full text-xs bg-white hover:bg-indigo-600 hover:text-white border border-indigo-200 text-indigo-800 transition-colors shrink-0 font-medium cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Canned reply shortcuts */}
              <div className="px-4 py-1.5 bg-slate-50 border-t border-slate-200 overflow-x-auto flex items-center space-x-1.5">
                <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap mr-1">
                  Template Cepat:
                </span>
                {CANNED_REPLIES.map((rep, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendReply(rep)}
                    className="px-2.5 py-1 text-xs bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 rounded-full text-slate-600 whitespace-nowrap transition shrink-0 cursor-pointer"
                  >
                    {rep.length > 30 ? rep.slice(0, 30) + '...' : rep}
                  </button>
                ))}
              </div>

              {/* Reply input bar with Gemini Drafting */}
              <div className="p-3 bg-white border-t border-slate-200 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <textarea
                    rows={2}
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendReply();
                      }
                    }}
                    placeholder="Ketik tanggapan balasan atau buat draf menggunakan Gemini AI..."
                    className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white text-slate-800 transition resize-none"
                  />
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleGenerateAiResponse(undefined, false)}
                      disabled={isAiGenerating}
                      className="px-3.5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center space-x-1 cursor-pointer"
                      title="Analisis pertanyaan pemustaka dan buat draf jawaban otomatis via Gemini 3.8 Flash"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>{isAiGenerating ? 'Membuat Draf...' : 'Draf AI Gemini'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSendReply()}
                      disabled={!replyInput.trim()}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center space-x-1 cursor-pointer"
                    >
                      <span>Kirim Balasan</span>
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <MessageSquare className="w-12 h-12 mb-3 text-slate-300" />
              <p className="font-semibold text-sm text-slate-600">Pilih Percakapan</p>
              <p className="text-xs text-slate-400 max-w-xs mt-1">
                Pilih salah satu sesi di sebelah kiri untuk melihat percakapan dan membalas pertanyaan pemustaka.
              </p>
            </div>
          )}

          {/* AI ASSISTANT SIDEBAR DRAWER (TANYA GEMINI LANGSUNG) */}
          {isAiPanelOpen && (
            <div className="absolute inset-y-0 right-0 w-full sm:w-96 bg-white border-l border-slate-200 shadow-2xl z-30 flex flex-col animate-in slide-in-from-right duration-200">
              <div className="bg-gradient-to-r from-indigo-700 to-blue-800 text-white p-4 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-cyan-300" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm">Asisten Gemini Pustakawan</h3>
                    <p className="text-[10px] text-blue-200">Model: gemini-3.8-flash</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsAiPanelOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 flex-1 overflow-y-auto space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ajukan Pertanyaan / Cari Info Perpustakaan:
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={aiTestPrompt}
                      onChange={(e) => setAiTestPrompt(e.target.value)}
                      placeholder="Misal: Buku Biologi kelas 10 ada di rak mana?"
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRunAiTest();
                      }}
                    />
                    <button
                      onClick={() => handleRunAiTest()}
                      disabled={!aiTestPrompt.trim() || isTestLoading}
                      className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold"
                    >
                      {isTestLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Tanya'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-slate-500">Pertanyaan Populer:</p>
                  <div className="flex flex-col gap-1">
                    {[
                      'Buku apa saja yang tersedia untuk Kurikulum Merdeka di Ruang Baca Virtual?',
                      'Berapa batas waktu peminjaman dan denda buku siswa?',
                      'Kapan jam buka dan tutup perpustakaan di hari Jumat?',
                      'Bagaimana cara siswa kelas 12 mengurus surat bebas pustaka?',
                    ].map((sample, sIdx) => (
                      <button
                        key={sIdx}
                        onClick={() => {
                          setAiTestPrompt(sample);
                          handleRunAiTest(sample);
                        }}
                        className="text-left p-2 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] text-slate-700 border border-slate-200 transition"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                {aiTestResult && (
                  <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-indigo-700 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Respon Gemini:
                      </span>
                      {selectedSessionId && (
                        <button
                          onClick={() => {
                            setReplyInput(aiTestResult);
                            setIsAiPanelOpen(false);
                          }}
                          className="px-2 py-1 text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs"
                        >
                          Salin ke Chat Sesi
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                      {aiTestResult}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
