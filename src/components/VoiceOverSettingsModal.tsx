import React, { useState, useEffect } from 'react';
import {
  X,
  Volume2,
  VolumeX,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  User,
  Sliders,
  Check,
  Music,
  MessageSquare,
  Bot,
  GraduationCap,
  Heart,
  Briefcase,
  Zap,
  Activity,
} from 'lucide-react';
import {
  BukuTamuVoiceConfig,
  VoicePersonaPreset,
  GreetingTemplateKey,
  ChimeSoundKey,
} from '../types';
import {
  voiceNotifier,
  VOICE_PERSONA_PRESETS,
  GREETING_TEMPLATES,
  CHIME_OPTIONS,
} from '../utils/voiceNotifier';

interface VoiceOverSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolName?: string;
  onSave?: (config: BukuTamuVoiceConfig) => void;
}

export const VoiceOverSettingsModal: React.FC<VoiceOverSettingsModalProps> = ({
  isOpen,
  onClose,
  schoolName = 'SMA Negeri 1 Kudus',
  onSave,
}) => {
  const [config, setConfig] = useState<BukuTamuVoiceConfig>(() => voiceNotifier.getConfig());
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testSampleName, setTestSampleName] = useState('Muhammad Arya Pratama');
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfig(voiceNotifier.getConfig());

    const loadVoices = () => {
      const v = voiceNotifier.getAvailableVoices();
      setAvailableVoices(v);
    };

    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectPersona = (pKey: VoicePersonaPreset) => {
    const preset = VOICE_PERSONA_PRESETS[pKey];
    setConfig((prev) => ({
      ...prev,
      persona: pKey,
      pitch: preset.pitch,
      rate: preset.rate,
    }));
  };

  const handleSelectTemplate = (tKey: GreetingTemplateKey) => {
    setConfig((prev) => ({
      ...prev,
      templateKey: tKey,
    }));
  };

  const handleTestAudio = () => {
    setIsPlayingTest(true);
    voiceNotifier.testVoice(testSampleName, schoolName, config);
    setTimeout(() => {
      setIsPlayingTest(false);
    }, 2800);
  };

  const handleSave = () => {
    const updated = voiceNotifier.updateConfig(config);
    if (onSave) {
      onSave(updated);
    }
    setSaveSuccessNotice(true);
    setTimeout(() => {
      setSaveSuccessNotice(false);
      onClose();
    }, 900);
  };

  const handleResetDefault = () => {
    const defPreset = VOICE_PERSONA_PRESETS.wanita_ramah;
    const def: BukuTamuVoiceConfig = {
      enabled: true,
      persona: 'wanita_ramah',
      voiceURI: '',
      rate: defPreset.rate,
      pitch: defPreset.pitch,
      volume: 1.0,
      templateKey: 'standar',
      customTemplate: GREETING_TEMPLATES.standar.template,
      chimeSound: 'modern',
    };
    setConfig(def);
  };

  const insertVariable = (variable: '{nama}' | '{sekolah}') => {
    setConfig((prev) => ({
      ...prev,
      customTemplate: (prev.customTemplate || '') + variable,
    }));
  };

  const indonesianVoices = availableVoices.filter(
    (v) => v.lang.toLowerCase().includes('id-id') || v.lang.toLowerCase().includes('ind')
  );
  const otherVoices = availableVoices.filter(
    (v) => !v.lang.toLowerCase().includes('id-id') && !v.lang.toLowerCase().includes('ind')
  );

  const previewSpeech = voiceNotifier.formatGreeting(
    testSampleName,
    schoolName,
    config.templateKey,
    config.customTemplate
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full border border-slate-200/90 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 text-white p-5 sm:p-6 shrink-0 relative flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20 flex items-center justify-center text-amber-300 shadow-inner shrink-0">
              <Mic className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  Pilihan Suara Voice Over Buku Tamu
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-blue-950 uppercase">
                  Multi-Voice
                </span>
              </div>
              <p className="text-xs text-blue-100 font-medium mt-0.5">
                Kustomisasi karakter sapaan suara ramah otomatis saat pemustaka mengisi buku tamu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0 ml-2"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1 text-slate-800 text-sm">
          {/* Section 1: Master Audio Toggle */}
          <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-2xl">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  config.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {config.enabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </div>
              <div>
                <div className="font-bold text-slate-900 text-sm">
                  Aktifkan Voice Over &amp; Suara Notifikasi Sapaan
                </div>
                <div className="text-xs text-slate-500">
                  {config.enabled
                    ? 'Suara sapaan akan otomatis menyapa pemustaka saat presensi dicatat'
                    : 'Suara sapaan disenyapkan (silent mode)'}
                </div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          {/* Section 2: Karakter Persona Voice Over */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="font-extrabold text-slate-800 flex items-center gap-2 text-sm">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>1. Pilih Karakter Persona Voice Over:</span>
              </label>
              <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                {VOICE_PERSONA_PRESETS[config.persona]?.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {/* Option 1: Wanita Ramah */}
              <button
                type="button"
                onClick={() => handleSelectPersona('wanita_ramah')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  config.persona === 'wanita_ramah'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg">👩</span>
                    {config.persona === 'wanita_ramah' && (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-black text-slate-900 text-xs">Wanita Ramah &amp; Santun</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                    Hangat, santun, dan menenangkan (khas pustakawati).
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded w-fit">
                  Rekomendasi
                </div>
              </button>

              {/* Option 2: Pria Berwibawa */}
              <button
                type="button"
                onClick={() => handleSelectPersona('pria_wibawa')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  config.persona === 'pria_wibawa'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg">👨</span>
                    {config.persona === 'pria_wibawa' && (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-black text-slate-900 text-xs">Pria Berwibawa &amp; Hangat</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                    Ramah, tegas, berwibawa, dan meneduhkan.
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-indigo-700 bg-indigo-100/60 px-2 py-0.5 rounded w-fit">
                  Resmi Pria
                </div>
              </button>

              {/* Option 3: Remaja Ceria */}
              <button
                type="button"
                onClick={() => handleSelectPersona('ceria_enerjik')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  config.persona === 'ceria_enerjik'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg">🌟</span>
                    {config.persona === 'ceria_enerjik' && (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-black text-slate-900 text-xs">Remaja Ceria &amp; Semangat</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                    Intonasi gembira, cocok untuk atmosfer siswa sekolah.
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-amber-700 bg-amber-100/60 px-2 py-0.5 rounded w-fit">
                  Semangat Muda
                </div>
              </button>

              {/* Option 4: Pustakawan Formal */}
              <button
                type="button"
                onClick={() => handleSelectPersona('formal_pustakawan')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  config.persona === 'formal_pustakawan'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg">🏛️</span>
                    {config.persona === 'formal_pustakawan' && (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-black text-slate-900 text-xs">Pustakawan Formal &amp; Baku</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                    Artikulatif, standar formal kelembagaan sekolah.
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-blue-700 bg-blue-100/60 px-2 py-0.5 rounded w-fit">
                  Standar Perpustakaan
                </div>
              </button>

              {/* Option 5: Robot Futuristik */}
              <button
                type="button"
                onClick={() => handleSelectPersona('robot_futuristik')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  config.persona === 'robot_futuristik'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg">🤖</span>
                    {config.persona === 'robot_futuristik' && (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-black text-slate-900 text-xs">Asisten AI Modern</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                    Karakter asisten digital perpustakaan pintar modern.
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-purple-700 bg-purple-100/60 px-2 py-0.5 rounded w-fit">
                  Smart Digital
                </div>
              </button>

              {/* Option 6: Kustom Manual */}
              <button
                type="button"
                onClick={() => handleSelectPersona('custom')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  config.persona === 'custom'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg">⚙️</span>
                    {config.persona === 'custom' && (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-black text-slate-900 text-xs">Kustom Manual</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                    Sesuaikan slider nada dan kecepatan sesuai selera.
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded w-fit">
                  Bebas Atur
                </div>
              </button>
            </div>
          </div>

          {/* Section 3: Pilihan Suara Perangkat / Browser (SpeechSynthesisVoice) */}
          {availableVoices.length > 0 && (
            <div className="p-3.5 bg-slate-50/90 border border-slate-200 rounded-2xl">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Pilih Mesin Suara TTS Browser / Perangkat (Opsional):
              </label>
              <select
                value={config.voiceURI || ''}
                onChange={(e) => setConfig({ ...config, voiceURI: e.target.value })}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium"
              >
                <option value="">-- Otomatis Sesuai Karakter Persona (Default Bahasa Indonesia) --</option>
                {indonesianVoices.length > 0 && (
                  <optgroup label="Bahasa Indonesia (Direkomendasikan)">
                    {indonesianVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherVoices.length > 0 && (
                  <optgroup label="Suara Lainnya di Perangkat">
                    {otherVoices.slice(0, 15).map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          )}

          {/* Section 4: Gaya Kalimat Sapaan (Greeting Speech Template) */}
          <div>
            <label className="font-extrabold text-slate-800 flex items-center gap-2 text-sm mb-2.5">
              <MessageSquare className="w-4 h-4 text-indigo-500" />
              <span>2. Pilih Format &amp; Gaya Kalimat Sapaan:</span>
            </label>

            <div className="space-y-2">
              {(['standar', 'hangat', 'motivasi', 'singkat', 'custom'] as GreetingTemplateKey[]).map((tKey) => {
                const item = GREETING_TEMPLATES[tKey];
                const isSelected = config.templateKey === tKey;
                return (
                  <div
                    key={tKey}
                    onClick={() => handleSelectTemplate(tKey)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{item.label}</span>
                      {isSelected && (
                        <span className="text-[10px] font-black text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                          Aktif
                        </span>
                      )}
                    </div>
                    {tKey !== 'custom' ? (
                      <p className="text-xs text-slate-600 mt-1 italic font-serif">
                        &ldquo;{item.template}&rdquo;
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={config.customTemplate || ''}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setConfig({ ...config, customTemplate: e.target.value })}
                          placeholder="Ketik kalimat sapaan kustom. Gunakan {nama} untuk nama pemustaka dan {sekolah} untuk nama sekolah."
                          className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
                        />
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-slate-500">Sisipkan variabel:</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              insertVariable('{nama}');
                            }}
                            className="px-2 py-0.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded font-bold cursor-pointer"
                          >
                            + {'{nama}'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              insertVariable('{sekolah}');
                            }}
                            className="px-2 py-0.5 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded font-bold cursor-pointer"
                          >
                            + {'{sekolah}'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 5: Efek Nada Bel / Chime Notifikasi */}
          <div>
            <label className="font-extrabold text-slate-800 flex items-center gap-2 text-sm mb-2.5">
              <Music className="w-4 h-4 text-emerald-500" />
              <span>3. Pilihan Efek Bell / Chime Presensi:</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(['modern', 'klasik', 'digital', 'soft', 'none'] as ChimeSoundKey[]).map((cKey) => {
                const isSelected = config.chimeSound === cKey;
                const opt = CHIME_OPTIONS[cKey];
                return (
                  <button
                    key={cKey}
                    type="button"
                    onClick={() => {
                      setConfig({ ...config, chimeSound: cKey });
                      voiceNotifier.playChime('welcome', cKey);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-slate-900">{opt.label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">{opt.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 6: Sliders Speed & Pitch */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-indigo-600" />
                <span>Pengaturan Kecepatan &amp; Nada Suara</span>
              </span>
              <button
                type="button"
                onClick={handleResetDefault}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Standar</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1 text-slate-700">
                  <span>Kecepatan Bicara (Speed):</span>
                  <span className="font-mono text-indigo-700 font-bold">{config.rate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.75"
                  max="1.35"
                  step="0.05"
                  value={config.rate}
                  onChange={(e) => setConfig({ ...config, rate: parseFloat(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>Lambat</span>
                  <span>Normal (1.0x)</span>
                  <span>Cepat</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1 text-slate-700">
                  <span>Nada Suara (Pitch):</span>
                  <span className="font-mono text-indigo-700 font-bold">{config.pitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.65"
                  max="1.45"
                  step="0.05"
                  value={config.pitch}
                  onChange={(e) => setConfig({ ...config, pitch: parseFloat(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>Berat / Rendah</span>
                  <span>Sedang</span>
                  <span>Tinggi / Ceria</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 7: Live Preview & Test Box */}
          <div className="p-4 bg-gradient-to-r from-indigo-900 via-blue-900 to-indigo-950 text-white rounded-2xl space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5 uppercase tracking-wide">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Uji Coba Suara (Live Audio Test)</span>
              </span>
              <span className="text-[11px] text-blue-200">
                Persona: <strong>{VOICE_PERSONA_PRESETS[config.persona]?.label}</strong>
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1">
                <label className="text-[10px] font-bold text-blue-200 block mb-1">
                  Nama Contoh Pemustaka:
                </label>
                <input
                  type="text"
                  value={testSampleName}
                  onChange={(e) => setTestSampleName(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white placeholder-blue-300 focus:bg-white/20 font-medium"
                  placeholder="Ketik nama contoh..."
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={isPlayingTest}
                  onClick={handleTestAudio}
                  className="w-full sm:w-auto px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-blue-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-60"
                >
                  <Play className={`w-4 h-4 fill-current ${isPlayingTest ? 'animate-pulse' : ''}`} />
                  <span>{isPlayingTest ? 'Memutar Suara...' : 'Dengarkan Suara'}</span>
                </button>
              </div>
            </div>

            <div className="p-2.5 bg-white/10 rounded-xl border border-white/10 text-xs text-blue-100 font-mono">
              <span className="text-amber-300 font-bold">Teks sapaan: </span>
              &ldquo;{previewSpeech}&rdquo;
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 text-center sm:text-left">
            {saveSuccessNotice ? (
              <span className="text-emerald-600 font-bold flex items-center gap-1">
                <Check className="w-4 h-4" /> Pengaturan Voice Over berhasil disimpan!
              </span>
            ) : (
              <span>Pilihan suara disimpan di peramban dan tersinkronisasi otomatis.</span>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs cursor-pointer transition-colors"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-md shadow-indigo-600/30 flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
