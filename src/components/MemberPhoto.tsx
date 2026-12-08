import React, { useEffect, useMemo, useState } from 'react';
import { getMemberPhotoCandidates } from '../utils/memberPhotoHelper';

interface MemberPhotoProps {
  foto?: string | null;
  jenisAnggota?: string | null;
  jenisKelamin?: string | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: 'eager' | 'lazy';
}

/**
 * Renders a member's official photo (supporting Google Drive share/thumbnail links
 * with multi-stage fallback) and automatically falls back to the appropriate
 * Siswa/Siswi, Guru Putra/Putri, or TU Putra/Putri dummy portrait when no official
 * photo exists or if the remote photo cannot be loaded.
 */
export const MemberPhoto: React.FC<MemberPhotoProps> = ({
  foto,
  jenisAnggota,
  jenisKelamin,
  alt,
  className = 'w-full h-full object-cover object-top',
  style,
  loading = 'lazy',
}) => {
  const candidates = useMemo(
    () => getMemberPhotoCandidates(foto, jenisAnggota, jenisKelamin),
    [foto, jenisAnggota, jenisKelamin]
  );

  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [foto, jenisAnggota, jenisKelamin]);

  const activeSrc = candidates[Math.min(candidateIndex, candidates.length - 1)];

  const handleError = () => {
    setCandidateIndex((prev) => (prev < candidates.length - 1 ? prev + 1 : prev));
  };

  return (
    <img
      key={activeSrc}
      src={activeSrc}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={handleError}
    />
  );
};
