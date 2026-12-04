import {
  CategoryRule,
  InstalledAppInfo,
  QuoteItem,
  SwapActivity,
  TimeSchedule,
  UserPreferences,
} from '@/types/stillness';

export const DEFAULT_PREFERENCES: UserPreferences = {
  onboardingCompleted: false,
  globalDifficulty: 'medium',
  themeId: 'system',
  quoteTone: 'warm',
  hardModeLockUntilMs: null,
  hardModeCooldownMinutes: 30,
  monitorEnabled: true,
  devProOverride: false,
  coachInterests: ['reading', 'walking', 'cooking', 'music'],
  coachWorkerUrl: '',
  dailyBaselineMinutes: 150,
  focusSessionUntilMs: null,
  focusSessionDurationMinutes: 25,
  focusSessionLabel: 'Deep Focus',
  completedFocusSessions: 0,
};

export const STARTER_CATEGORIES: CategoryRule[] = [
  {
    id: 'cat-social',
    name: 'Social & Feeds',
    icon: 'sparkles',
    color: '#C67658',
    dailyLimitMinutes: 45,
    difficultyOverride: null,
    sessionCapMinutes: 10,
    sessionCooldownMinutes: 15,
    mindfulLaunchPause: true,
    enabled: true,
    sortOrder: 0,
  },
  {
    id: 'cat-games',
    name: 'Games',
    icon: 'gamepad',
    color: '#567461',
    dailyLimitMinutes: 30,
    difficultyOverride: null,
    sessionCapMinutes: 20,
    sessionCooldownMinutes: 15,
    mindfulLaunchPause: false,
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'cat-video',
    name: 'Short Video',
    icon: 'play',
    color: '#C88D48',
    dailyLimitMinutes: 30,
    difficultyOverride: null,
    sessionCapMinutes: 10,
    sessionCooldownMinutes: 15,
    mindfulLaunchPause: true,
    enabled: true,
    sortOrder: 2,
  },
];

export const STARTER_SCHEDULES: TimeSchedule[] = [
  {
    id: 'sched-winddown',
    name: 'Evening Wind-Down',
    startMinute: 22 * 60,
    endMinute: 7 * 60 + 30,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    categoryIds: [],
    difficulty: 'medium',
    enabled: true,
  },
];

export const SEED_QUOTES: QuoteItem[] = [
  {
    id: 'q-warm-1',
    text: 'Your attention is your warmest gift. Save a little of it for the life happening right in front of you.',
    author: 'Stillness',
    tone: 'warm',
    isCustom: false,
  },
  {
    id: 'q-warm-2',
    text: 'You do not need to catch up on everything. Rest your eyes, breathe slowly, and come back to your day.',
    author: 'Stillness',
    tone: 'warm',
    isCustom: false,
  },
  {
    id: 'q-warm-3',
    text: 'A calm evening is worth more than a hundred forgotten posts.',
    author: 'Stillness',
    tone: 'warm',
    isCustom: false,
  },
  {
    id: 'q-warm-4',
    text: 'Notice how your shoulders feel right now. Drop them, take one deep breath, and choose what actually feels good.',
    author: 'Stillness',
    tone: 'warm',
    isCustom: false,
  },
  {
    id: 'q-stoic-1',
    text: 'You have power over your mind—not outside feeds. Realize this, and you will find strength.',
    author: 'Inspired by Marcus Aurelius',
    tone: 'stoic',
    isCustom: false,
  },
  {
    id: 'q-stoic-2',
    text: 'How long are you going to wait before you demand the best for yourself?',
    author: 'Epictetus',
    tone: 'stoic',
    isCustom: false,
  },
  {
    id: 'q-stoic-3',
    text: 'It is not that we have a short time to live, but that we waste much of it.',
    author: 'Seneca',
    tone: 'stoic',
    isCustom: false,
  },
  {
    id: 'q-playful-1',
    text: 'Plot twist: the bottom of the feed does not exist. Go stretch your legs instead!',
    author: 'Stillness',
    tone: 'playful',
    isCustom: false,
  },
  {
    id: 'q-playful-2',
    text: 'Your thumb has walked a marathon today. Let it retire and grab a glass of water.',
    author: 'Stillness',
    tone: 'playful',
    isCustom: false,
  },
  {
    id: 'q-playful-3',
    text: 'Achievement unlocked: Catching yourself mid-scroll. Bonus XP for putting the phone face-down.',
    author: 'Stillness',
    tone: 'playful',
    isCustom: false,
  },
];

export const SEED_SWAP_ACTIVITIES: SwapActivity[] = [
  {
    id: 'swap-1',
    title: 'Brew a cup of tea or pour cold water and sip it slowly',
    durationMinutes: 5,
    moods: ['tired', 'stressed', 'bored'],
    isCustom: false,
  },
  {
    id: 'swap-2',
    title: 'Step outside or by an open window for 10 slow breaths',
    durationMinutes: 5,
    moods: ['stressed', 'restless', 'tired'],
    isCustom: false,
  },
  {
    id: 'swap-3',
    title: 'Read 5 pages of a physical book or saved essay',
    durationMinutes: 15,
    moods: ['bored', 'curious', 'tired'],
    isCustom: false,
  },
  {
    id: 'swap-4',
    title: 'Take a phone-free 15-minute walk around the block',
    durationMinutes: 15,
    moods: ['restless', 'stressed', 'bored'],
    isCustom: false,
  },
  {
    id: 'swap-5',
    title: 'Do a 10-minute neck, shoulder, and back stretch',
    durationMinutes: 10,
    moods: ['tired', 'stressed', 'restless'],
    isCustom: false,
  },
  {
    id: 'swap-6',
    title: 'Put on one favorite album track and tidy just one surface',
    durationMinutes: 10,
    moods: ['restless', 'bored'],
    isCustom: false,
  },
  {
    id: 'swap-7',
    title: 'Sketch, doodle, or write 5 unfiltered lines on paper',
    durationMinutes: 15,
    moods: ['curious', 'bored', 'stressed'],
    isCustom: false,
  },
  {
    id: 'swap-8',
    title: 'Cook or prep a simple, comforting snack from scratch',
    durationMinutes: 30,
    moods: ['bored', 'curious', 'restless'],
    isCustom: false,
  },
  {
    id: 'swap-9',
    title: 'Message or call one friend you have been meaning to catch up with',
    durationMinutes: 15,
    moods: ['bored', 'tired', 'curious'],
    isCustom: false,
  },
  {
    id: 'swap-10',
    title: 'Lie down with eyes closed for a 20-minute non-sleep deep rest',
    durationMinutes: 20,
    moods: ['tired', 'stressed'],
    isCustom: false,
  },
];

/**
 * Fallback catalog used only when running on Web / Simulator where native
 * Android installed-app scanning is unavailable.
 */
export const MOCK_POPULAR_APPS: InstalledAppInfo[] = [
  { packageName: 'com.instagram.android', appName: 'Instagram', categoryHint: 'social' },
  { packageName: 'com.zhiliaoapp.musically', appName: 'TikTok', categoryHint: 'video' },
  { packageName: 'com.google.android.youtube', appName: 'YouTube', categoryHint: 'video' },
  { packageName: 'com.reddit.frontpage', appName: 'Reddit', categoryHint: 'social' },
  { packageName: 'com.twitter.android', appName: 'X (Twitter)', categoryHint: 'social' },
  { packageName: 'com.supercell.clashroyale', appName: 'Clash Royale', categoryHint: 'games' },
  { packageName: 'com.supercell.brawlstars', appName: 'Brawl Stars', categoryHint: 'games' },
  { packageName: 'com.roblox.client', appName: 'Roblox', categoryHint: 'games' },
  { packageName: 'com.snapchat.android', appName: 'Snapchat', categoryHint: 'social' },
  { packageName: 'com.facebook.katana', appName: 'Facebook', categoryHint: 'social' },
];
