import type { TagColorToken } from '@/utils/tagStorage';

export interface TagColorStyle {
  readonly label: string;
  readonly pill: string;
  readonly dot: string;
  readonly activeRing: string;
}

/**
 * Static Tailwind v4 class lookups for all 8 tag colors.
 * Contrast calibrated for WCAG AA (>= 4.5:1) in both light and dark themes.
 */
export const TAG_COLOR_STYLES: Record<TagColorToken, TagColorStyle> = {
  blue: {
    label: 'Blue',
    pill: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-200',
    dot: 'bg-blue-600 dark:bg-blue-400',
    activeRing: 'ring-blue-500',
  },
  emerald: {
    label: 'Emerald',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/70 dark:text-emerald-200',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    activeRing: 'ring-emerald-500',
  },
  amber: {
    label: 'Amber',
    pill: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/70 dark:text-amber-200',
    dot: 'bg-amber-600 dark:bg-amber-400',
    activeRing: 'ring-amber-500',
  },
  rose: {
    label: 'Rose',
    pill: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/70 dark:text-rose-200',
    dot: 'bg-rose-600 dark:bg-rose-400',
    activeRing: 'ring-rose-500',
  },
  violet: {
    label: 'Violet',
    pill: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/80 dark:bg-violet-950/70 dark:text-violet-200',
    dot: 'bg-violet-600 dark:bg-violet-400',
    activeRing: 'ring-violet-500',
  },
  cyan: {
    label: 'Cyan',
    pill: 'border-cyan-200 bg-cyan-50 text-cyan-900 dark:border-cyan-800/80 dark:bg-cyan-950/70 dark:text-cyan-200',
    dot: 'bg-cyan-600 dark:bg-cyan-400',
    activeRing: 'ring-cyan-500',
  },
  teal: {
    label: 'Teal',
    pill: 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800/80 dark:bg-teal-950/70 dark:text-teal-200',
    dot: 'bg-teal-600 dark:bg-teal-400',
    activeRing: 'ring-teal-500',
  },
  slate: {
    label: 'Slate',
    pill: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200',
    dot: 'bg-slate-500 dark:bg-slate-400',
    activeRing: 'ring-slate-500',
  },
};
