import {
  BukuTamuVoiceConfig,
  VoicePersonaPreset,
  GreetingTemplateKey,
  ChimeSoundKey,
} from '../types';

export type NotificationType = 'success' | 'warning' | 'error' | 'welcome' | 'info';

export interface VoiceNotificationPayload {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  voiceText?: string;
  timestamp: number;
}

type NotificationListener = (notif: VoiceNotificationPayload) => void;

export interface SpokenWordToken {
  id: number;
  word: string; // Clean pronounceable word text without punctuation
  raw: string; // Original token including trailing punctuation
  charStart: number;
  charEnd: number;
}

export interface WordByWordProgress {
  sessionId: string;
  title: string;
  fullText: string;
  words: SpokenWordToken[];
  currentWordIndex: number;
  currentWord: SpokenWordToken | null;
  totalWords: number;
  percent: number;
  isPlaying: boolean;
  isPaused: boolean;
  isFinished: boolean;
  pacingMs: number;
}

export type WordByWordListener = (progress: WordByWordProgress | null) => void;

export interface WordByWordOptions {
  title?: string;
  pacingMs?: number; // interval between words in milliseconds (default: 220ms)
  rate?: number; // speech rate (default: 0.95)
  pitch?: number; // speech pitch (default: 1.05)
  volume?: number; // volume (default: 1.0)
  voiceURI?: string;
  startIndex?: number; // start from specific word index (default: 0)
  onWord?: (token: SpokenWordToken, index: number, progress: WordByWordProgress) => void;
  onEnd?: () => void;
}

export const VOICE_PERSONA_PRESETS: Record<
  VoicePersonaPreset,
  { label: string; description: string; pitch: number; rate: number; genderTag?: 'female' | 'male' }
> = {
  wanita_ramah: {
    label: 'Wanita Ramah & Santun',
    description: 'Suara ramah, santun, hangat, dan menenangkan (khas pustakawati Indonesia)',
    pitch: 1.05,
    rate: 0.95,
    genderTag: 'female',
  },
  pria_wibawa: {
    label: 'Pria Berwibawa & Hangat',
    description: 'Suara pria yang ramah, berwibawa, tegas, dan meneduhkan',
    pitch: 0.85,
    rate: 0.95,
    genderTag: 'male',
  },
  ceria_enerjik: {
    label: 'Remaja Ceria & Semangat',
    description: 'Intonasi ceria, menyenangkan, dan membangkitkan semangat literasi siswa',
    pitch: 1.25,
    rate: 1.05,
  },
  formal_pustakawan: {
    label: 'Pustakawan Resmi & Formal',
    description: 'Intonasi resmi, teratur, dan artikulatif sesuai standar perpustakaan sekolah',
    pitch: 1.0,
    rate: 1.0,
  },
  robot_futuristik: {
    label: 'Asisten AI Futuristik',
    description: 'Karakter suara digital AI perpustakaan modern yang cerdas dan canggih',
    pitch: 0.65,
    rate: 1.15,
  },
  custom: {
    label: 'Kustom Manual',
    description: 'Sesuaikan sendiri kecepatan bicara, nada suara, dan perangkat TTS browser',
    pitch: 1.0,
    rate: 1.0,
  },
};

export const GREETING_TEMPLATES: Record<
  GreetingTemplateKey,
  { label: string; template: string }
> = {
  standar: {
    label: 'Resmi & Santun (Standar)',
    template: 'Selamat Datang {nama} Di Perpustakaan {sekolah}. Selamat membaca dan belajar!',
  },
  hangat: {
    label: 'Hangat & Sahabat Literasi',
    template: 'Halo {nama}, senang sekali Anda berkunjung ke Perpustakaan {sekolah}. Semoga harimu menyenangkan!',
  },
  motivasi: {
    label: 'Semangat Literasi & Inspiratif',
    template: 'Selamat datang {nama}! Mari tingkatkan literasi dan raih prestasi gemilang di Perpustakaan {sekolah}!',
  },
  singkat: {
    label: 'Singkat & Cepat',
    template: 'Presensi berhasil dicatat. Selamat datang {nama} di {sekolah}.',
  },
  custom: {
    label: 'Kustom Sendiri',
    template: 'Selamat Datang {nama} di Perpustakaan {sekolah}!',
  },
};

export const CHIME_OPTIONS: Record<
  ChimeSoundKey,
  { label: string; description: string }
> = {
  modern: {
    label: 'Melodi Modern (D5-A5)',
    description: 'Dua nada harmonik cerah khas sistem perpustakaan modern',
  },
  klasik: {
    label: 'Genta / Bell Hangat',
    description: 'Denting lonceng lembut dengan gaung santai',
  },
  digital: {
    label: 'Digital Pop & Beep',
    description: 'Denting elektronik cepat dan responsif',
  },
  soft: {
    label: 'Harmonik Lembut',
    description: 'Nada sinus tunggal yang menenangkan',
  },
  none: {
    label: 'Tanpa Bell (Suara Saja)',
    description: 'Hanya ucapan kata tanpa efek suara bel',
  },
};

const DEFAULT_CONFIG: BukuTamuVoiceConfig = {
  enabled: true,
  persona: 'wanita_ramah',
  voiceURI: '',
  rate: 0.95,
  pitch: 1.05,
  volume: 1.0,
  templateKey: 'standar',
  customTemplate: 'Selamat Datang {nama} Di Perpustakaan {sekolah}. Selamat membaca dan belajar!',
  chimeSound: 'modern',
};

/**
 * Parses any long text into an array of SpokenWordToken with character offsets
 * and clean words for precise speech synthesis and visual highlight.
 */
export function parseWordsForSpeech(text: string): SpokenWordToken[] {
  if (!text) return [];
  const tokens: SpokenWordToken[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let id = 0;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const charStart = match.index;
    const charEnd = charStart + raw.length;
    // Clean word for TTS pronunciation: strip leading/trailing symbols, quotes, brackets
    const cleanWord = raw
      .replace(/^[^\w\u00C0-\u024F\u1E00-\u1EFF]+|[^\w\u00C0-\u024F\u1E00-\u1EFF]+$/g, '')
      .replace(/[•*#_~`"']/g, '')
      .trim();

    tokens.push({
      id: id++,
      word: cleanWord || raw,
      raw,
      charStart,
      charEnd,
    });
  }

  return tokens;
}

interface ActiveWordSession {
  id: string;
  title: string;
  fullText: string;
  words: SpokenWordToken[];
  currentIndex: number;
  isPlaying: boolean;
  isPaused: boolean;
  isFinished: boolean;
  pacingMs: number;
  options?: WordByWordOptions;
  timeoutId: any;
  utterance: SpeechSynthesisUtterance | null;
}

class VoiceNotifierService {
  private listeners: NotificationListener[] = [];
  private wordListeners: WordByWordListener[] = [];
  private config: BukuTamuVoiceConfig = { ...DEFAULT_CONFIG };
  private hasPlayedWebWelcome: boolean = false;
  private audioCtx: AudioContext | null = null;
  private lastSpokenText: string = '';
  private lastSpokenTime: number = 0;

  // Active word-by-word reading session
  private activeWordSession: ActiveWordSession | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('siperpus_voice_enabled');
        if (saved !== null) {
          this.config.enabled = saved === 'true';
        }
        const savedConfigRaw = localStorage.getItem('siperpus_voice_config_v2');
        if (savedConfigRaw) {
          const parsed = JSON.parse(savedConfigRaw);
          this.config = { ...this.config, ...parsed };
        }
      } catch {}
    }
  }

  public getConfig(): BukuTamuVoiceConfig {
    return { ...this.config };
  }

  public getAudioEnabled(): boolean {
    return this.config.enabled;
  }

  public setAudioEnabled(enabled: boolean): void {
    this.config.enabled = enabled;
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('siperpus_voice_enabled', String(enabled));
        localStorage.setItem('siperpus_voice_config_v2', JSON.stringify(this.config));
        if (!enabled && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          if (this.activeWordSession) {
            this.stopWordByWord();
          }
        }
      }
    } catch {}
  }

  public updateConfig(newConfig: Partial<BukuTamuVoiceConfig>): BukuTamuVoiceConfig {
    this.config = {
      ...this.config,
      ...newConfig,
    };
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('siperpus_voice_enabled', String(this.config.enabled));
        localStorage.setItem('siperpus_voice_config_v2', JSON.stringify(this.config));
      }
    } catch {}
    return { ...this.config };
  }

  public subscribe(listener: NotificationListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Subscribe to real-time word-by-word reading progress and visual highlighting
   */
  public subscribeWordProgress(listener: WordByWordListener): () => void {
    this.wordListeners.push(listener);
    // Emit immediate current progress if session exists
    if (this.activeWordSession) {
      listener(this.buildProgress(this.activeWordSession));
    }
    return () => {
      this.wordListeners = this.wordListeners.filter((l) => l !== listener);
    };
  }

  public getActiveWordProgress(): WordByWordProgress | null {
    if (!this.activeWordSession) return null;
    return this.buildProgress(this.activeWordSession);
  }

  public isReadingWordByWord(): boolean {
    return Boolean(this.activeWordSession && this.activeWordSession.isPlaying);
  }

  private notifyWordListeners(progress: WordByWordProgress | null): void {
    this.wordListeners.forEach((fn) => {
      try {
        fn(progress ? { ...progress } : null);
      } catch (err) {
        console.error('Error notifying word-by-word listener:', err);
      }
    });
  }

  private buildProgress(session: ActiveWordSession): WordByWordProgress {
    const totalWords = session.words.length;
    const currentWord = session.words[session.currentIndex] || null;
    const percent =
      totalWords > 0 ? Math.round(((session.currentIndex + 1) / totalWords) * 100) : 0;

    return {
      sessionId: session.id,
      title: session.title,
      fullText: session.fullText,
      words: session.words,
      currentWordIndex: session.currentIndex,
      currentWord,
      totalWords,
      percent,
      isPlaying: session.isPlaying,
      isPaused: session.isPaused,
      isFinished: session.isFinished,
      pacingMs: session.pacingMs,
    };
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return [];
    }
    return window.speechSynthesis.getVoices();
  }

  /**
   * Resolve best Indonesian or fallback TTS voice
   */
  private resolveSpeechVoice(targetURI?: string): SpeechSynthesisVoice | undefined {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return undefined;

    const chosenURI = targetURI || this.config.voiceURI;
    if (chosenURI) {
      const match = voices.find((v) => v.voiceURI === chosenURI || v.name === chosenURI);
      if (match) return match;
    }

    const idVoices = voices.filter(
      (v) => v.lang.toLowerCase().includes('id-id') || v.lang.toLowerCase().includes('ind')
    );

    if (this.config.persona === 'wanita_ramah' || this.config.persona === 'ceria_enerjik') {
      const female = idVoices.find(
        (v) =>
          v.name.toLowerCase().includes('female') ||
          v.name.toLowerCase().includes('wanita') ||
          v.name.toLowerCase().includes('gadis') ||
          v.name.toLowerCase().includes('damayanti') ||
          v.name.toLowerCase().includes('siti')
      );
      if (female) return female;
    } else if (this.config.persona === 'pria_wibawa') {
      const male = idVoices.find(
        (v) =>
          v.name.toLowerCase().includes('male') ||
          v.name.toLowerCase().includes('pria') ||
          v.name.toLowerCase().includes('budi') ||
          v.name.toLowerCase().includes('joko')
      );
      if (male) return male;
    }

    return idVoices[0] || voices[0];
  }

  public playChime(type: NotificationType, chimeStyle?: ChimeSoundKey) {
    if (!this.config.enabled || typeof window === 'undefined') return;
    const soundKey = chimeStyle || this.config.chimeSound || 'modern';
    if (soundKey === 'none') return;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      const now = this.audioCtx.currentTime;

      if (soundKey === 'klasik') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now); // C5
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
        osc.start(now);
        osc.stop(now + 0.6);
      } else if (soundKey === 'digital') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.setValueAtTime(1200, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (soundKey === 'soft') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554.37, now + 0.1);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else {
        // Modern (Default)
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        if (type === 'success' || type === 'welcome') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, now); // D5
          osc.frequency.setValueAtTime(880, now + 0.12); // A5
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.35);
        } else if (type === 'warning' || type === 'error') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(440, now); // A4
          osc.frequency.setValueAtTime(349.23, now + 0.15); // F4
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
          osc.start(now);
          osc.stop(now + 0.4);
        } else {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(659.25, now); // E5
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
          osc.start(now);
          osc.stop(now + 0.25);
        }
      }
    } catch {}
  }

  public speak(
    text: string,
    options?: {
      rate?: number;
      pitch?: number;
      volume?: number;
      voiceURI?: string;
    }
  ): void {
    if (!this.config.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    const cleanText = text
      .replace(/[•*#_~`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return;

    // Prevent duplicate rapid speech of identical message within 1.8s
    const now = Date.now();
    if (cleanText === this.lastSpokenText && now - this.lastSpokenTime < 1800) {
      return;
    }
    this.lastSpokenText = cleanText;
    this.lastSpokenTime = now;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'id-ID';

      const activeRate = options?.rate ?? this.config.rate ?? 0.95;
      const activePitch = options?.pitch ?? this.config.pitch ?? 1.05;
      const activeVolume = options?.volume ?? this.config.volume ?? 1.0;

      utterance.rate = Math.max(0.6, Math.min(1.6, activeRate));
      utterance.pitch = Math.max(0.5, Math.min(1.8, activePitch));
      utterance.volume = Math.max(0, Math.min(1.0, activeVolume));

      const matchedVoice = this.resolveSpeechVoice(options?.voiceURI);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      window.speechSynthesis.speak(utterance);
    } catch {}
  }

  // =========================================================================
  // WORD-BY-WORD SPEECH SYNTHESIS ENGINE (FOR LONG TEXT & LITERACY PRACTICE)
  // =========================================================================

  /**
   * Starts reading long text in word-by-word mode with visual highlight tracking.
   * Pronounces each word distinctly, broadcasts progress to listeners, and pauses
   * between words according to `pacingMs`.
   */
  public readWordByWord(
    text: string,
    options?: WordByWordOptions
  ): {
    tokens: SpokenWordToken[];
    stop: () => void;
    pause: () => void;
    resume: () => void;
    jumpToWord: (index: number) => void;
  } {
    // 1. Cancel previous word session or speech if running
    this.stopWordByWord();

    const cleanText = (text || '').trim();
    const tokens = parseWordsForSpeech(cleanText);

    if (tokens.length === 0) {
      return {
        tokens: [],
        stop: () => {},
        pause: () => {},
        resume: () => {},
        jumpToWord: () => {},
      };
    }

    const sessionId = `WBW-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const pacing = Math.max(60, Math.min(1000, options?.pacingMs ?? 220));
    const startIdx = Math.max(0, Math.min(options?.startIndex ?? 0, tokens.length - 1));

    this.activeWordSession = {
      id: sessionId,
      title: options?.title || 'Pembaca Teks Kata per Kata',
      fullText: cleanText,
      words: tokens,
      currentIndex: startIdx,
      isPlaying: true,
      isPaused: false,
      isFinished: false,
      pacingMs: pacing,
      options,
      timeoutId: null,
      utterance: null,
    };

    // Begin speaking from start index
    this.speakWordAtIndex(startIdx);

    return {
      tokens,
      stop: () => this.stopWordByWord(),
      pause: () => this.pauseWordByWord(),
      resume: () => this.resumeWordByWord(),
      jumpToWord: (index: number) => this.jumpToWord(index),
    };
  }

  private speakWordAtIndex(index: number): void {
    if (!this.activeWordSession) return;
    const session = this.activeWordSession;

    if (session.timeoutId) {
      clearTimeout(session.timeoutId);
      session.timeoutId = null;
    }

    if (index >= session.words.length) {
      // Completed all words!
      session.isPlaying = false;
      session.isPaused = false;
      session.isFinished = true;
      session.currentIndex = Math.max(0, session.words.length - 1);
      const finishedProgress = this.buildProgress(session);
      this.notifyWordListeners(finishedProgress);
      session.options?.onEnd?.();
      return;
    }

    const boundedIndex = Math.max(0, index);
    session.currentIndex = boundedIndex;
    session.isPlaying = true;
    session.isPaused = false;
    session.isFinished = false;

    const currentToken = session.words[boundedIndex];
    const currentProgress = this.buildProgress(session);

    // Notify listeners so UI updates real-time visual highlight of active word
    this.notifyWordListeners(currentProgress);
    session.options?.onWord?.(currentToken, boundedIndex, currentProgress);

    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      !this.config.enabled
    ) {
      // Advance by timer if speech synthesis is disabled/unsupported
      session.timeoutId = setTimeout(() => {
        if (this.activeWordSession === session && session.isPlaying) {
          this.speakWordAtIndex(boundedIndex + 1);
        }
      }, session.pacingMs);
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {}

    const utterance = new SpeechSynthesisUtterance(currentToken.word);
    utterance.lang = 'id-ID';

    const activeRate = session.options?.rate ?? this.config.rate ?? 0.95;
    const activePitch = session.options?.pitch ?? this.config.pitch ?? 1.05;
    const activeVolume = session.options?.volume ?? this.config.volume ?? 1.0;

    utterance.rate = Math.max(0.6, Math.min(1.6, activeRate));
    utterance.pitch = Math.max(0.5, Math.min(1.8, activePitch));
    utterance.volume = Math.max(0, Math.min(1.0, activeVolume));

    const matchedVoice = this.resolveSpeechVoice(session.options?.voiceURI);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    session.utterance = utterance;

    utterance.onend = () => {
      if (this.activeWordSession !== session || !session.isPlaying) return;
      session.timeoutId = setTimeout(() => {
        if (this.activeWordSession === session && session.isPlaying) {
          this.speakWordAtIndex(boundedIndex + 1);
        }
      }, session.pacingMs);
    };

    utterance.onerror = (e) => {
      if (e.error === 'canceled' || e.error === 'interrupted') return;
      console.warn('Word utterance warning, continuing to next word:', e);
      if (this.activeWordSession === session && session.isPlaying) {
        session.timeoutId = setTimeout(() => {
          this.speakWordAtIndex(boundedIndex + 1);
        }, session.pacingMs);
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('SpeechSynthesis speak failed:', err);
      session.timeoutId = setTimeout(() => {
        if (this.activeWordSession === session && session.isPlaying) {
          this.speakWordAtIndex(boundedIndex + 1);
        }
      }, session.pacingMs);
    }
  }

  public pauseWordByWord(): void {
    if (!this.activeWordSession) return;
    const session = this.activeWordSession;
    if (session.timeoutId) {
      clearTimeout(session.timeoutId);
      session.timeoutId = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    session.isPlaying = false;
    session.isPaused = true;
    this.notifyWordListeners(this.buildProgress(session));
  }

  public resumeWordByWord(): void {
    if (!this.activeWordSession) return;
    const session = this.activeWordSession;
    session.isPlaying = true;
    session.isPaused = false;
    this.speakWordAtIndex(session.currentIndex);
  }

  public stopWordByWord(): void {
    if (this.activeWordSession) {
      const session = this.activeWordSession;
      if (session.timeoutId) {
        clearTimeout(session.timeoutId);
        session.timeoutId = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      this.activeWordSession = null;
      this.notifyWordListeners(null);
    }
  }

  public jumpToWord(index: number): void {
    if (!this.activeWordSession) return;
    const session = this.activeWordSession;
    const bounded = Math.max(0, Math.min(index, session.words.length - 1));
    this.speakWordAtIndex(bounded);
  }

  public setWordPacing(pacingMs: number): void {
    if (!this.activeWordSession) return;
    this.activeWordSession.pacingMs = Math.max(60, Math.min(1000, pacingMs));
    this.notifyWordListeners(this.buildProgress(this.activeWordSession));
  }

  // =========================================================================
  // GREETINGS, VISITORS & STANDARD NOTIFICATIONS
  // =========================================================================

  public formatGreeting(
    userName: string,
    schoolName = 'SMA Negeri 1 Kudus',
    overrideTemplateKey?: GreetingTemplateKey,
    overrideCustomTemplate?: string
  ): string {
    const cleanedUser = userName.trim() || 'Pemustaka';
    const cleanedSchool = schoolName.trim() || 'SMA Negeri 1 Kudus';

    const tplKey = overrideTemplateKey || this.config.templateKey || 'standar';
    let tplStr = GREETING_TEMPLATES[tplKey]?.template || GREETING_TEMPLATES.standar.template;

    if (tplKey === 'custom') {
      tplStr = overrideCustomTemplate || this.config.customTemplate || tplStr;
    }

    return tplStr
      .replace(/\{nama\}/gi, cleanedUser)
      .replace(/\{sekolah\}/gi, cleanedSchool);
  }

  public welcomeVisitor(userName: string, schoolName = 'SMA Negeri 1 Kudus'): void {
    if (!this.config.enabled) return;
    this.playChime('welcome', this.config.chimeSound);
    const speech = this.formatGreeting(userName, schoolName);
    this.speak(speech);
  }

  public testVoice(
    sampleName = 'Muhammad Arya Pratama',
    sampleSchool = 'SMA Negeri 1 Kudus',
    overrideConfig?: Partial<BukuTamuVoiceConfig>
  ): void {
    const testCfg = {
      ...this.config,
      ...overrideConfig,
    };
    this.playChime('welcome', testCfg.chimeSound);
    const speech = this.formatGreeting(
      sampleName,
      sampleSchool,
      testCfg.templateKey,
      testCfg.customTemplate
    );
    this.speak(speech, {
      rate: testCfg.rate,
      pitch: testCfg.pitch,
      volume: testCfg.volume,
      voiceURI: testCfg.voiceURI,
    });
  }

  public notify(params: {
    type: NotificationType;
    title: string;
    message: string;
    voiceText?: string;
  }): void {
    const payload: VoiceNotificationPayload = {
      id: `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: params.type,
      title: params.title,
      message: params.message,
      voiceText: params.voiceText,
      timestamp: Date.now(),
    };

    setTimeout(() => {
      this.listeners.forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error('Error invoking voice notification listener:', err);
        }
      });
    }, 0);

    this.playChime(params.type);
    this.speak(params.voiceText || `${params.title}. ${params.message}`);
  }

  public greetWebVisitorOnce(libraryName = 'Perpustakaan SMA Negeri 1 Kudus'): void {
    if (this.hasPlayedWebWelcome) return;
    this.hasPlayedWebWelcome = true;

    const welcomeTitle = `Selamat Datang di ${libraryName}`;
    const welcomeMsg =
      'Selamat datang di Portal Perpustakaan Digital SMA Negeri 1 Kudus. Silakan telusuri katalog buku, isi buku tamu, atau gunakan layanan peminjaman dan pengembalian mandiri.';
    const voiceSpeech =
      'Selamat datang di Perpustakaan Digital SMA Negeri 1 Kudus. Silakan telusuri katalog buku, mengisi presensi kunjungan, atau menggunakan layanan peminjaman dan pengembalian mandiri.';

    const payload: VoiceNotificationPayload = {
      id: `WELCOME-${Date.now()}`,
      type: 'welcome',
      title: welcomeTitle,
      message: welcomeMsg,
      voiceText: voiceSpeech,
      timestamp: Date.now(),
    };

    setTimeout(() => {
      this.listeners.forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error('Error invoking voice notification listener:', err);
        }
      });
    }, 0);

    this.playChime('welcome');

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.speak(voiceSpeech);

      const unlockAudioOnFirstInteraction = () => {
        window.removeEventListener('click', unlockAudioOnFirstInteraction);
        window.removeEventListener('keydown', unlockAudioOnFirstInteraction);
        if (this.config.enabled && !window.speechSynthesis.speaking) {
          this.lastSpokenTime = 0;
          this.speak(voiceSpeech);
        }
      };
      window.addEventListener('click', unlockAudioOnFirstInteraction, { once: true });
      window.addEventListener('keydown', unlockAudioOnFirstInteraction, { once: true });
    }
  }
}

export const voiceNotifier = new VoiceNotifierService();
