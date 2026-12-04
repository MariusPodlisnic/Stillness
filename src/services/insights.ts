import { DailyPackageUsage, DailyStat, HourlyPackageUsage } from '@/types/stillness';

export interface PeakWindowInsight {
  startHour: number;
  endHour: number;
  minutesInWindow: number;
  label: string;
  suggestion: string;
}

export interface ReclaimedMilestone {
  id: string;
  title: string;
  minutesRequired: number;
  subtitle: string;
}

export interface MilestoneProgress {
  totalReclaimedMinutes: number;
  unlockedCount: number;
  latestUnlocked: ReclaimedMilestone | null;
  nextMilestone: ReclaimedMilestone;
  progressToNext: number;
}

export const RECLAIMED_MILESTONES: ReclaimedMilestone[] = [
  {
    id: 'm-tea',
    title: 'Quiet Tea Ritual',
    minutesRequired: 30,
    subtitle: '30 quiet minutes returned to your day',
  },
  {
    id: 'm-walk',
    title: 'Unhurried Walk',
    minutesRequired: 60,
    subtitle: '1 full hour away from the infinite feed',
  },
  {
    id: 'm-movie',
    title: 'A Full Movie Night',
    minutesRequired: 150,
    subtitle: '2.5 hours reclaimed — enough for a real film',
  },
  {
    id: 'm-creative',
    title: 'Deep Creative Afternoon',
    minutesRequired: 360,
    subtitle: '6 hours back for hobbies, cooking, or rest',
  },
  {
    id: 'm-book',
    title: 'Finished a Whole Book',
    minutesRequired: 720,
    subtitle: '12 hours reclaimed — the length of a full novel',
  },
  {
    id: 'm-skill',
    title: 'Weekend Skill Unlocked',
    minutesRequired: 1500,
    subtitle: '25 hours of focused presence saved',
  },
  {
    id: 'm-master',
    title: 'Calm Rhythm Master',
    minutesRequired: 3000,
    subtitle: '50 hours reclaimed from mindless scrolling',
  },
];

function formatHourShort(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${suffix}`;
}

export function computePeakWindow(
  hourly: HourlyPackageUsage[],
  trackedPackages: Set<string>
): PeakWindowInsight | null {
  if (trackedPackages.size === 0 || hourly.length === 0) return null;

  const totals = new Array<number>(24).fill(0);
  let totalMinutes = 0;
  for (const item of hourly) {
    if (!trackedPackages.has(item.packageName)) continue;
    const h = ((item.hour % 24) + 24) % 24;
    totals[h] += item.usedMinutes;
    totalMinutes += item.usedMinutes;
  }

  if (totalMinutes < 10) return null;

  // Find busiest 2-hour rolling window across the day
  let bestStart = 0;
  let bestSum = -1;
  for (let h = 0; h < 24; h++) {
    const sum = totals[h] + totals[(h + 1) % 24];
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = h;
    }
  }

  const endHour = (bestStart + 2) % 24;
  const label = `${formatHourShort(bestStart)} – ${formatHourShort(endHour)}`;

  let suggestion = 'Try adding a gentle focus schedule during this window.';
  if (bestStart >= 21 || bestStart <= 1) {
    suggestion = 'Your Evening Wind-Down schedule can protect your sleep during these hours.';
  } else if (bestStart >= 6 && bestStart <= 9) {
    suggestion = 'A Morning Calm schedule can help you start the day without grabbing the feed.';
  } else if (bestStart >= 12 && bestStart <= 15) {
    suggestion = 'Try taking a 5-minute walk or tea break right after lunch instead of scrolling.';
  }

  return {
    startHour: bestStart,
    endHour,
    minutesInWindow: bestSum,
    label,
    suggestion,
  };
}

export function computeCategoryWeekMinutes(
  daily: DailyPackageUsage[],
  categoryPackages: Set<string>,
  todayDateKey: string,
  todayMinutes: number
): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of daily) {
    if (!categoryPackages.has(entry.packageName)) continue;
    map.set(entry.dateKey, (map.get(entry.dateKey) ?? 0) + entry.usedMinutes);
  }
  map.set(todayDateKey, todayMinutes);
  return map;
}

export function computeAutoBaselineMinutes(
  daily: DailyPackageUsage[],
  trackedPackages: Set<string>,
  todayDateKey: string,
  fallbackMinutes: number
): number {
  if (trackedPackages.size === 0 || daily.length === 0) return fallbackMinutes;

  const perDay = new Map<string, number>();
  for (const entry of daily) {
    if (entry.dateKey === todayDateKey) continue;
    if (!trackedPackages.has(entry.packageName)) continue;
    perDay.set(entry.dateKey, (perDay.get(entry.dateKey) ?? 0) + entry.usedMinutes);
  }

  const pastDays = Array.from(perDay.values()).filter((m) => m > 0);
  if (pastDays.length === 0) return fallbackMinutes;

  const avg = Math.round(pastDays.reduce((sum, m) => sum + m, 0) / pastDays.length);
  // Clamp to sensible bounds (30m..480m)
  return Math.max(30, Math.min(480, avg));
}

export function computeMilestoneProgress(
  dailyStats: DailyStat[],
  reclaimedToday: number,
  todayDateKey: string
): MilestoneProgress {
  let cumulative = reclaimedToday;
  for (const stat of dailyStats) {
    if (stat.dateKey !== todayDateKey) {
      cumulative += Math.max(0, stat.reclaimedMinutes);
    }
  }

  let latestUnlocked: ReclaimedMilestone | null = null;
  let unlockedCount = 0;
  let nextMilestone = RECLAIMED_MILESTONES[RECLAIMED_MILESTONES.length - 1];

  for (const m of RECLAIMED_MILESTONES) {
    if (cumulative >= m.minutesRequired) {
      latestUnlocked = m;
      unlockedCount += 1;
    } else {
      nextMilestone = m;
      break;
    }
  }

  const floor = latestUnlocked ? latestUnlocked.minutesRequired : 0;
  const span = Math.max(1, nextMilestone.minutesRequired - floor);
  const progressToNext =
    cumulative >= nextMilestone.minutesRequired
      ? 1
      : Math.max(0, Math.min(1, (cumulative - floor) / span));

  return {
    totalReclaimedMinutes: cumulative,
    unlockedCount,
    latestUnlocked,
    nextMilestone,
    progressToNext,
  };
}
