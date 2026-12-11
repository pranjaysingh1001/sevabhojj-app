import { useEffect, useState } from 'react';

interface CountdownTextProps {
  expiresAt: string;
  className?: string;
}

export function formatRemainingTime(expiresAt: string, nowMs: number): {
  label: string;
  state: 'normal' | 'urgent' | 'expired';
} {
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return { label: 'Expired', state: 'expired' };
  }
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const label = hours > 0 ? `${hours}h ${String(mins).padStart(2, '0')}m left` : `${mins}m left`;
  return {
    label,
    state: totalMinutes < 90 ? 'urgent' : 'normal',
  };
}

export function CountdownText({ expiresAt, className = '' }: CountdownTextProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const { label, state } = formatRemainingTime(expiresAt, nowMs);
  const toneClass =
    state === 'expired'
      ? 'text-[#B91C1C] font-semibold'
      : state === 'urgent'
        ? 'text-[#B45309] font-semibold'
        : 'text-[#3A2E22]';

  return <span className={`font-mono-tabular ${toneClass} ${className}`}>{label}</span>;
}
