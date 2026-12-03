import type { PaletteMode } from '@mui/material';
import type { LucideIcon } from 'lucide-react';
import { Flame, Hourglass, Pause, Replace, ShieldCheck, Trash2, TriangleAlert, Unplug } from 'lucide-react';
import type { WarmerAdminNumberState } from './types';

/** Quatro tons; dentro do mesmo tom quem distingue é o ícone (estado nunca só por cor). */
export type WarmerStateTone = 'good' | 'attention' | 'critical' | 'neutral';

export const WARMER_STATE_ICON: Record<WarmerAdminNumberState, LucideIcon> = {
  WARMING: Flame,
  WAITING: Hourglass,
  PROTECTED: ShieldCheck,
  DISCONNECTED: Unplug,
  PHONE_CHANGED: Replace,
  RESTRICTED: TriangleAlert,
  PAUSED: Pause,
  REMOVED: Trash2,
};

export const WARMER_STATE_TONE: Record<WarmerAdminNumberState, WarmerStateTone> = {
  WARMING: 'good',
  WAITING: 'neutral',
  PROTECTED: 'attention',
  DISCONNECTED: 'attention',
  PHONE_CHANGED: 'attention',
  RESTRICTED: 'critical',
  PAUSED: 'neutral',
  REMOVED: 'neutral',
};

/** Passam de 4,5:1 contra o `background.paper` do modo (#ffffff / #1a1d27), como texto e como ponto. */
const TONE_COLOR: Record<PaletteMode, Record<WarmerStateTone, string>> = {
  light: { good: '#15803d', attention: '#b45309', critical: '#c81e1e', neutral: '#5a6478' },
  dark: { good: '#4ade80', attention: '#fbbf24', critical: '#f98080', neutral: '#a3a9ba' },
};

export function warmerStateColor(state: WarmerAdminNumberState, mode: PaletteMode): string {
  return TONE_COLOR[mode][WARMER_STATE_TONE[state]];
}
