import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  MessageSquare,
  Send,
  User,
  Sparkles,
  RefreshCw,
  X,
  BookOpen,
  Clock,
  CheckCheck,
  ChevronRight,
  Info,
  Laptop,
  GraduationCap
} from 'lucide-react';
import { db } from '../services/db';
import { ChatPesan, User as UserType } from '../types';

interface ChatPustakaHubProps {
  currentUser?: UserType | null;
  isPublic?: boolean;
  onClose?: () => void;
  isModal?: boolean;
  defaultTab?: 'ai' | 'admin';
}

interface AIMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  time: string;
}

const QUICK_PROMPTS = [
  'Buku Kurikulum Merdeka apa saja yang tersedia di Ruang Baca Virtual?',
  'Bagaimana cara meminjam buku fisik dan berapa lama batas waktunya?',
  'Bagaimana alur mengurus Surat Bebas Pustaka untuk kelulusan?',
  'Apa saja jam layanan buka Perpustakaan SMA Negeri 1 Kudus?',
  'Buku fisika atau matematika kelas 10 ada di rak mana?',
];

export const ChatPustakaHub: React.FC<ChatPustakaHubProps> = ({
  currentUser,
  isPublic = false,
  onClose,
  isModal = false,
  defaultTab = 'ai',
}) => {
  const [activeTab, setActiveTab] = useState<'ai' | 'admin'>(defaultTab);

  // Session ID determination
  const sessionId = currentUser
    ? `USER-${currentUser.id}`
    : (() => {
        let stored = localStorage.getItem('siperpus_guest_chat_session');
        if (!stored) {
          stored = `GUEST-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          localStorage.setItem('siperpus_guest_chat_session', stored);
        }
        return stored;
      })();

  // Guest details state if not logged in
  const [guestName, setGuestName] = useState(() => {
    return localStorage.getItem('siperpus_guest_name') || '';
  });
  const [guestIdentity, setGuestIdentity] = useState(() => {
    return localStorage.getItem('siperpus_guest_identity') || '';
  });
  const [isGuestConfigured, setIsGuestConfigured] = useState(() => {
    return !!currentUser || !!localStorage.getItem('siperpus_guest_name');
  });

  // AI Chat State
  const [aiMessages, setAiMessages] = useState<AIMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: `Halo ${currentUser ? currentUser.nama : 'Sobat Literasi'}! 👋\n\nSaya **AI Pustakawan SMA Negeri 1 Kudus**. Saya siap membantu Anda mencari koleksi buku perpustakaan, panduan Ruang Baca Virtual (e-book SIBI Kemendikdasmen), jam operasional, atau aturan peminjaman.\n\nSilakan ajukan pertanyaan Anda atau klik saran topik di bawah!`,
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [aiInput, setAiInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Admin Live Chat State
  const [adminMessages, setAdminMessages] = useState<ChatPesan[]>([]);
  const [adminInput, setAdminInput] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  const aiEndRef = useRef<HTMLDivElement>(null);
  const adminEndRef = useRef<HTMLDivElement>(null);

  // Load Admin Messages
  const refreshAdminMessages = () => {
    const msgs = db.getChatMessages(sessionId);
    setAdminMessages(msgs);
    db.markChatAsRead(sessionId, 'USER');
    setUnreadCount(0);
  };

  useEffect(() => {
    refreshAdminMessages();
    const timer = setInterval(() => {
      refreshAdminMessages();
    }, 4000);
    return () => clearInterval(timer);
  }, [sessionId]);

  useEffect(() => {
    if (activeTab === 'ai') {
      aiEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      adminEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiMessages, adminMessages, activeTab, isAiLoading]);

  // AI Message Handler
  const handleSendAi = async (textToSend?: string) => {
    const text = (textToSend || aiInput).trim();
    if (!text || isAiLoading) return;

    const userMsg: AIMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };

    setAiMessages((prev) => [...prev, userMsg]);
    setAiInput('');
    setIsAiLoading(true);

    try {
      // Build history for context
      const history = aiMessages.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text,
      }));

      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          history,
          userRole: currentUser?.role || 'UMUM',
          userName: currentUser?.nama || guestName || 'Tamu',
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const aiReply = json.reply || 'Maaf, saya tidak dapat merespons pertanyaan saat ini.';
        setAiMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: 'ai',
            text: aiReply,
            time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } else {
        throw new Error('Gagal menghubungi AI Pustakawan');
      }
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          sender: 'ai',
          text: 'Maaf, sistem AI sedang offline atau mengalami kendala koneksi. Namun Anda dapat beralih ke tab **"Hubungi Admin Perpustakaan"** untuk mengirimkan pertanyaan langsung ke pustakawan kami.',
          time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Admin Message Handler
  const handleSendAdmin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = adminInput.trim();
    if (!text) return;

    const senderName = currentUser ? currentUser.nama : guestName || 'Pemustaka Tamu';
    const senderRole = currentUser ? currentUser.role : 'UMUM';
    const senderIdentityVal = currentUser
      ? currentUser.nisNip || currentUser.nip || currentUser.username
      : guestIdentity || 'Pengunjung Portal';

    db.sendChatMessage({
      sessionId,
      senderId: currentUser ? currentUser.id : sessionId,
      senderName,
      senderRole,
      senderIdentity: senderIdentityVal,
      text,
      recipient: 'ADMIN',
    });

    setAdminInput('');
    refreshAdminMessages();
  };

  const handleSaveGuestInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    localStorage.setItem('siperpus_guest_name', guestName.trim());
    localStorage.setItem('siperpus_guest_identity', guestIdentity.trim());
    setIsGuestConfigured(true);
  };

  const renderFormattedText = (content: string) => {
    const lines = content.split('\n');
    return lines.map((line, idx) => {
      // Bold rendering
      const parts = line.split(/(\*\*.*?\*\*)/g);
      const renderedLine = parts.map((part, pIdx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={pIdx} className="font-semibold text-slate-900">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return part;
      });

      if (line.trim().startsWith('- ') || line.trim().startsWith('• ')) {
        return (
          <li key={idx} className="ml-4 list-disc text-sm text-slate-700 leading-relaxed my-0.5">
            {renderedLine}
          </li>
        );
      }
      if (line.trim().match(/^\d+\.\s/)) {
        return (
          <div key={idx} className="text-sm text-slate-700 leading-relaxed my-0.5">
            {renderedLine}
          </div>
        );
      }
      if (!line.trim()) {
        return <div key={idx} className="h-2" />;
      }
      return (
        <p key={idx} className="text-sm text-slate-700 leading-relaxed my-0.5">
          {renderedLine}
        </p>
      );
    });
  };

  return (
    <div
      className={`flex flex-col bg-white shadow-2xl border border-slate-200 overflow-hidden ${
        isModal
          ? 'w-full sm:max-w-xl h-[82dvh] sm:h-[620px] max-h-[88dvh] rounded-t-3xl sm:rounded-2xl pb-safe'
          : 'w-full h-[650px] rounded-2xl'
      }`}
    >
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2 shadow-md">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center border border-white/20 shadow-inner shrink-0">
            {activeTab === 'ai' ? (
              <Bot className="w-5 h-5 sm:w-6 sm:h-6 text-cyan-300" />
            ) : (
              <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm sm:text-base tracking-wide text-white truncate">
                {activeTab === 'ai' ? 'AI Pustakawan SMASA' : 'Live Chat Admin'}
              </h3>
            </div>
            <p className="text-[11px] sm:text-xs text-blue-100/85 truncate">
              Perpustakaan SMA Negeri 1 Kudus · SIPERPUS
            </p>
          </div>
        </div>

        <div className="flex items-center shrink-0">
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-blue-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              title="Tutup Jendela"
              aria-label="Tutup jendela chat"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-slate-50/80 p-1.5 gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('ai')}
          className={`flex-1 min-h-[40px] py-2 px-2.5 sm:px-3 rounded-xl font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'ai'
              ? 'bg-white text-blue-700 shadow-sm border border-slate-200/80 font-bold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Sparkles className={`w-4 h-4 shrink-0 ${activeTab === 'ai' ? 'text-blue-600' : 'text-slate-400'}`} />
          <span>AI Pustakawan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('admin')}
          className={`flex-1 min-h-[40px] py-2 px-2.5 sm:px-3 rounded-xl font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-all relative cursor-pointer ${
            activeTab === 'admin'
              ? 'bg-white text-blue-700 shadow-sm border border-slate-200/80 font-bold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <MessageSquare className={`w-4 h-4 shrink-0 ${activeTab === 'admin' ? 'text-blue-600' : 'text-slate-400'}`} />
          <span>Admin Staf</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* BODY CONTENT */}
      {activeTab === 'ai' ? (
        /* TAB 1: AI PUSTAKAWAN */
        <div className="flex-1 flex flex-col min-h-0 bg-slate-50/50">
          {/* Messages list */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {aiMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.sender === 'ai' && (
                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md flex-shrink-0 mt-0.5">
                    <Bot className="w-4 h-4 text-cyan-200" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl p-4 shadow-sm text-sm ${
                    msg.sender === 'user'
                      ? 'bg-blue-600 text-white rounded-br-none'
                      : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-none shadow'
                  }`}
                >
                  {msg.sender === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                  ) : (
                    <div>{renderFormattedText(msg.text)}</div>
                  )}
                  <div
                    className={`text-[10px] mt-1 text-right ${
                      msg.sender === 'user' ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {msg.time}
                  </div>
                </div>
                {msg.sender === 'user' && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0 mt-0.5 font-bold text-xs">
                    {currentUser?.nama?.charAt(0) || 'U'}
                  </div>
                )}
              </div>
            ))}

            {isAiLoading && (
              <div className="flex gap-3 justify-start items-center">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md flex-shrink-0 animate-spin">
                  <RefreshCw className="w-4 h-4 text-cyan-200" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-none p-3 shadow-sm flex items-center space-x-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce"></div>
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce delay-100"></div>
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce delay-200"></div>
                  <span className="text-xs text-slate-500 font-medium ml-1">AI Pustakawan sedang mencari data...</span>
                </div>
              </div>
            )}
            <div ref={aiEndRef} />
          </div>

          {/* Quick suggestions chips */}
          <div className="px-4 py-2 border-t border-slate-200 bg-white/70 overflow-x-auto">
            <p className="text-[11px] font-semibold text-slate-500 mb-1.5 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-500" /> Saran Topik Pertanyaan:
            </p>
            <div className="flex gap-1.5 flex-nowrap pb-1">
              {QUICK_PROMPTS.map((promptText, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendAi(promptText)}
                  disabled={isAiLoading}
                  className="whitespace-nowrap px-2.5 py-1 text-xs bg-slate-100 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 rounded-full text-slate-700 transition-colors flex-shrink-0"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>

          {/* AI Input bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendAi();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder="Tanyakan buku, e-book virtual, atau aturan perpus..."
              className="flex-1 px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white text-slate-800 transition"
              disabled={isAiLoading}
            />
            <button
              type="submit"
              disabled={!aiInput.trim() || isAiLoading}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-medium text-sm transition shadow flex items-center gap-1.5"
            >
              <span>Kirim</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        /* TAB 2: LIVE CHAT ADMIN */
        <div className="flex-1 flex flex-col min-h-0 bg-slate-50/50">
          {!isGuestConfigured && !currentUser ? (
            /* Form identify guest user */
            <div className="flex-1 flex flex-col justify-center items-center p-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-4">
                <User className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-slate-800 mb-1">
                Kenalkan Diri Anda ke Admin Perpustakaan
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mb-5">
                Agar staf pustakawan SMA Negeri 1 Kudus dapat mengenali dan menindaklanjuti pertanyaan Anda.
              </p>

              <form onSubmit={handleSaveGuestInfo} className="w-full max-w-sm space-y-3">
                <div className="text-left">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="text-left">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor WhatsApp / NIS / Keterangan
                  </label>
                  <input
                    type="text"
                    value={guestIdentity}
                    onChange={(e) => setGuestIdentity(e.target.value)}
                    placeholder="0812xxxx atau Alumni/Tamu"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow transition"
                >
                  Mulai Chat dengan Admin
                </button>
              </form>
            </div>
          ) : (
            /* Admin Message List & Thread */
            <>
              {/* Info banner */}
              <div className="bg-amber-50 border-b border-amber-200/80 px-4 py-2 flex items-center justify-between text-xs text-amber-800">
                <div className="flex items-center space-x-2">
                  <Clock className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                  <span>
                    Staf pustakawan merespons pada jam kerja (Senin-Jumat 07.00-15.30 WIB).
                  </span>
                </div>
                <span className="text-[10px] font-bold text-amber-700 bg-amber-200/60 px-2 py-0.5 rounded">
                  SMASA KUDUS
                </span>
              </div>

              {/* Messages list */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {adminMessages.length === 0 ? (
                  <div className="text-center py-10">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-3">
                      <MessageSquare className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-slate-700">Belum Ada Percakapan</p>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto mt-1">
                      Kirim pesan pertanyaan mengenai reservasi buku, pengurusan denda, atau konsultasi literasi.
                    </p>
                  </div>
                ) : (
                  adminMessages.map((msg) => {
                    const isFromAdmin = msg.senderRole === 'ADMIN' || msg.recipient === 'USER';
                    return (
                      <div
                        key={msg.id}
                        className={`flex gap-3 ${isFromAdmin ? 'justify-start' : 'justify-end'}`}
                      >
                        {isFromAdmin && (
                          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-md flex-shrink-0 mt-0.5 font-bold text-xs">
                            P
                          </div>
                        )}
                        <div
                          className={`max-w-[80%] rounded-2xl p-3.5 shadow-sm text-sm ${
                            isFromAdmin
                              ? 'bg-white text-slate-800 border border-slate-200 rounded-bl-none shadow'
                              : 'bg-blue-600 text-white rounded-br-none'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-bold ${
                                  isFromAdmin ? 'text-amber-700' : 'text-blue-100'
                                }`}
                              >
                                {msg.senderName} {isFromAdmin && !msg.isAiGenerated && '• Pustakawan SMASA'}
                              </span>
                              {msg.isAiGenerated && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-blue-100 text-blue-800 text-[9px] font-extrabold border border-blue-200">
                                  <Sparkles className="w-2.5 h-2.5 text-blue-600" />
                                  Gemini AI
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-[9px] ${
                                isFromAdmin ? 'text-slate-400' : 'text-blue-200'
                              }`}
                            >
                              {new Date(msg.timestamp).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                          <div className="flex items-center justify-end mt-1">
                            {!isFromAdmin && (
                              <CheckCheck
                                className={`w-3.5 h-3.5 ${
                                  msg.isReadByAdmin ? 'text-cyan-200' : 'text-blue-300'
                                }`}
                              />
                            )}
                          </div>
                        </div>
                        {!isFromAdmin && (
                          <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0 mt-0.5 font-bold text-xs">
                            {currentUser?.nama?.charAt(0) || guestName.charAt(0) || 'U'}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={adminEndRef} />
              </div>

              {/* Admin Input Bar */}
              <form
                onSubmit={handleSendAdmin}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={adminInput}
                  onChange={(e) => setAdminInput(e.target.value)}
                  placeholder="Ketik pesan untuk staf perpustakaan..."
                  className="flex-1 px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white text-slate-800 transition"
                />
                <button
                  type="submit"
                  disabled={!adminInput.trim()}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-medium text-sm transition shadow flex items-center gap-1.5"
                >
                  <span>Kirim</span>
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
};
