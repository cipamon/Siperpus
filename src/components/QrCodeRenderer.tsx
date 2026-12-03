import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface QrCodeRendererProps {
  value: string;
  size?: number;
  className?: string;
  darkColor?: string;
  lightColor?: string;
  label?: string;
}

/**
 * Extracts a clean member identifier from any scanned QR code or barcode string.
 * Supports plain IDs (AGT-000001, 12345) as well as structured QR payloads (SMASA-KTA|AGT-000001|12345 or JSON).
 */
export function parseScannedMemberCode(rawInput: string): {
  raw: string;
  anggotaId: string;
  nomorAnggota?: string;
  nisNip?: string;
} {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { raw: '', anggotaId: '' };
  }

  // Check if structured pipe format: SMASA-KTA|<id>|<nomorAnggota>|<nisNip>
  if (trimmed.startsWith('SMASA-KTA|')) {
    const parts = trimmed.split('|');
    return {
      raw: trimmed,
      anggotaId: parts[1] || trimmed,
      nomorAnggota: parts[2] || parts[1],
      nisNip: parts[3] || parts[2],
    };
  }

  // Check if JSON format
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      const id = parsed.anggotaId || parsed.id || parsed.nomorAnggota || parsed.nisNip || trimmed;
      return {
        raw: trimmed,
        anggotaId: String(id),
        nomorAnggota: parsed.nomorAnggota ? String(parsed.nomorAnggota) : undefined,
        nisNip: parsed.nisNip ? String(parsed.nisNip) : undefined,
      };
    } catch {
      // Fallback to plain string
    }
  }

  return {
    raw: trimmed,
    anggotaId: trimmed,
    nomorAnggota: trimmed,
    nisNip: trimmed,
  };
}

export const QrCodeRenderer: React.FC<QrCodeRendererProps> = ({
  value,
  size = 64,
  className = '',
  darkColor = '#0f172a',
  lightColor = '#ffffff',
  label,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    const cleanValue = (value || '').trim();
    if (!cleanValue) {
      setDataUrl('');
      return;
    }

    QRCode.toDataURL(cleanValue, {
      width: Math.max(120, size * 2),
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: darkColor,
        light: lightColor,
      },
    })
      .then((url) => {
        if (isMounted) setDataUrl(url);
      })
      .catch((err) => {
        console.warn('QRCode generation fallback:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [value, size, darkColor, lightColor]);

  if (!value) return null;

  return (
    <div className={`inline-flex flex-col items-center justify-center ${className}`}>
      <div
        style={{ width: `${size}px`, height: `${size}px` }}
        className="bg-white rounded flex items-center justify-center overflow-hidden shrink-0"
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR ${value}`}
            className="w-full h-full object-contain block"
          />
        ) : (
          <div className="w-full h-full bg-slate-100 animate-pulse" />
        )}
      </div>
      {label && (
        <span className="text-[6px] font-mono font-bold text-slate-700 leading-none mt-0.5 truncate max-w-full">
          {label}
        </span>
      )}
    </div>
  );
};
