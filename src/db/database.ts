import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';

import {
  AppRule,
  CategoryRule,
  CoachMessage,
  DailyStat,
  DifficultyLevel,
  MoodOption,
  QuoteItem,
  QuoteTone,
  SwapActivity,
  TimeSchedule,
  UserPreferences,
} from '@/types/stillness';

import {
  DEFAULT_PREFERENCES,
  SEED_QUOTES,
  SEED_SWAP_ACTIVITIES,
  STARTER_CATEGORIES,
  STARTER_SCHEDULES,
} from './seed';

const DB_NAME = 'stillness_local_v1.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

// In-memory web fallback so UI previewing on web never crashes
interface MemoryStore {
  preferences: UserPreferences;
  categories: CategoryRule[];
  apps: AppRule[];
  schedules: TimeSchedule[];
  quotes: QuoteItem[];
  swaps: SwapActivity[];
  dailyStats: DailyStat[];
  coachMessages: CoachMessage[];
}

let memoryStore: MemoryStore | null = null;

function getMemoryStore(): MemoryStore {
  if (!memoryStore) {
    memoryStore = {
      preferences: { ...DEFAULT_PREFERENCES },
      categories: STARTER_CATEGORIES.map((c) => ({ ...c })),
      apps: [],
      schedules: STARTER_SCHEDULES.map((s) => ({ ...s })),
      quotes: SEED_QUOTES.map((q) => ({ ...q })),
      swaps: SEED_SWAP_ACTIVITIES.map((s) => ({ ...s })),
      dailyStats: [buildTodayStat(0, DEFAULT_PREFERENCES.dailyBaselineMinutes)],
      coachMessages: [],
    };
  }
  return memoryStore;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildTodayStat(trackedMinutes: number, baselineMinutes: number): DailyStat {
  return {
    dateKey: getTodayDateKey(),
    trackedMinutes,
    reclaimedMinutes: Math.max(0, baselineMinutes - trackedMinutes),
    stayedWithinLimits: true,
    interventionsHeeded: 0,
  };
}

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await migrateAndSeed(db);
      return db;
    })();
  }
  return dbPromise;
}

async function migrateAndSeed(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS kv_preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      daily_limit_minutes INTEGER NOT NULL,
      difficulty_override TEXT,
      session_cap_minutes INTEGER,
      session_cooldown_minutes INTEGER NOT NULL DEFAULT 15,
      mindful_launch_pause INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_rules (
      id TEXT PRIMARY KEY NOT NULL,
      package_name TEXT UNIQUE NOT NULL,
      app_name TEXT NOT NULL,
      category_id TEXT,
      daily_limit_minutes INTEGER,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      start_minute INTEGER NOT NULL,
      end_minute INTEGER NOT NULL,
      days_of_week TEXT NOT NULL,
      category_ids TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY NOT NULL,
      text TEXT NOT NULL,
      author TEXT NOT NULL,
      tone TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS swap_activities (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      moods TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS daily_stats (
      date_key TEXT PRIMARY KEY NOT NULL,
      tracked_minutes INTEGER NOT NULL DEFAULT 0,
      reclaimed_minutes INTEGER NOT NULL DEFAULT 0,
      stayed_within_limits INTEGER NOT NULL DEFAULT 1,
      interventions_heeded INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      source TEXT NOT NULL
    );
  `);

  // Safe incremental column migrations for existing installs
  const catCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(categories)');
  const colNames = new Set(catCols.map((c) => c.name));
  if (!colNames.has('session_cap_minutes')) {
    await db.execAsync('ALTER TABLE categories ADD COLUMN session_cap_minutes INTEGER;');
  }
  if (!colNames.has('session_cooldown_minutes')) {
    await db.execAsync(
      'ALTER TABLE categories ADD COLUMN session_cooldown_minutes INTEGER NOT NULL DEFAULT 15;'
    );
  }
  if (!colNames.has('mindful_launch_pause')) {
    await db.execAsync(
      'ALTER TABLE categories ADD COLUMN mindful_launch_pause INTEGER NOT NULL DEFAULT 0;'
    );
  }

  const prefRow = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM kv_preferences WHERE key = ?',
    ['user_preferences']
  );

  if (!prefRow) {
    await db.runAsync(
      'INSERT INTO kv_preferences (key, value) VALUES (?, ?)',
      ['user_preferences', JSON.stringify(DEFAULT_PREFERENCES)]
    );

    for (const cat of STARTER_CATEGORIES) {
      await db.runAsync(
        `INSERT OR IGNORE INTO categories
         (id, name, icon, color, daily_limit_minutes, difficulty_override, session_cap_minutes, session_cooldown_minutes, mindful_launch_pause, enabled, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cat.id,
          cat.name,
          cat.icon,
          cat.color,
          cat.dailyLimitMinutes,
          cat.difficultyOverride,
          cat.sessionCapMinutes,
          cat.sessionCooldownMinutes,
          cat.mindfulLaunchPause ? 1 : 0,
          cat.enabled ? 1 : 0,
          cat.sortOrder,
        ]
      );
    }

    for (const sched of STARTER_SCHEDULES) {
      await db.runAsync(
        `INSERT OR IGNORE INTO schedules
         (id, name, start_minute, end_minute, days_of_week, category_ids, difficulty, enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sched.id,
          sched.name,
          sched.startMinute,
          sched.endMinute,
          JSON.stringify(sched.daysOfWeek),
          JSON.stringify(sched.categoryIds),
          sched.difficulty,
          sched.enabled ? 1 : 0,
        ]
      );
    }

    for (const quote of SEED_QUOTES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO quotes (id, text, author, tone, is_custom) VALUES (?, ?, ?, ?, ?)',
        [quote.id, quote.text, quote.author, quote.tone, quote.isCustom ? 1 : 0]
      );
    }

    for (const swap of SEED_SWAP_ACTIVITIES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO swap_activities (id, title, duration_minutes, moods, is_custom) VALUES (?, ?, ?, ?, ?)',
        [swap.id, swap.title, swap.durationMinutes, JSON.stringify(swap.moods), swap.isCustom ? 1 : 0]
      );
    }
  }
}

export interface HydratedState {
  preferences: UserPreferences;
  categories: CategoryRule[];
  apps: AppRule[];
  schedules: TimeSchedule[];
  quotes: QuoteItem[];
  swaps: SwapActivity[];
  dailyStats: DailyStat[];
  coachMessages: CoachMessage[];
}

export async function loadAllLocalData(): Promise<HydratedState> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    return {
      preferences: { ...store.preferences },
      categories: [...store.categories],
      apps: [...store.apps],
      schedules: [...store.schedules],
      quotes: [...store.quotes],
      swaps: [...store.swaps],
      dailyStats: [...store.dailyStats],
      coachMessages: [...store.coachMessages],
    };
  }

  const db = await getDb();

  const prefRow = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM kv_preferences WHERE key = ?',
    ['user_preferences']
  );
  const preferences: UserPreferences = prefRow
    ? { ...DEFAULT_PREFERENCES, ...JSON.parse(prefRow.value) }
    : { ...DEFAULT_PREFERENCES };

  const catRows = await db.getAllAsync<{
    id: string;
    name: string;
    icon: string;
    color: string;
    daily_limit_minutes: number;
    difficulty_override: string | null;
    session_cap_minutes: number | null;
    session_cooldown_minutes: number | null;
    mindful_launch_pause: number | null;
    enabled: number;
    sort_order: number;
  }>('SELECT * FROM categories ORDER BY sort_order ASC, name ASC');

  const categories: CategoryRule[] = catRows.map((r) => ({
    id: r.id,
    name: r.name,
    icon: r.icon,
    color: r.color,
    dailyLimitMinutes: r.daily_limit_minutes,
    difficultyOverride: (r.difficulty_override as DifficultyLevel | null) ?? null,
    sessionCapMinutes: r.session_cap_minutes ?? null,
    sessionCooldownMinutes: r.session_cooldown_minutes ?? 15,
    mindfulLaunchPause: r.mindful_launch_pause === 1,
    enabled: r.enabled === 1,
    sortOrder: r.sort_order,
  }));

  const appRows = await db.getAllAsync<{
    id: string;
    package_name: string;
    app_name: string;
    category_id: string | null;
    daily_limit_minutes: number | null;
    enabled: number;
  }>('SELECT * FROM app_rules ORDER BY app_name ASC');

  const apps: AppRule[] = appRows.map((r) => ({
    id: r.id,
    packageName: r.package_name,
    appName: r.app_name,
    categoryId: r.category_id,
    dailyLimitMinutes: r.daily_limit_minutes,
    enabled: r.enabled === 1,
  }));

  const schedRows = await db.getAllAsync<{
    id: string;
    name: string;
    start_minute: number;
    end_minute: number;
    days_of_week: string;
    category_ids: string;
    difficulty: string;
    enabled: number;
  }>('SELECT * FROM schedules ORDER BY start_minute ASC');

  const schedules: TimeSchedule[] = schedRows.map((r) => ({
    id: r.id,
    name: r.name,
    startMinute: r.start_minute,
    endMinute: r.end_minute,
    daysOfWeek: JSON.parse(r.days_of_week) as number[],
    categoryIds: JSON.parse(r.category_ids) as string[],
    difficulty: r.difficulty as DifficultyLevel,
    enabled: r.enabled === 1,
  }));

  const quoteRows = await db.getAllAsync<{
    id: string;
    text: string;
    author: string;
    tone: string;
    is_custom: number;
  }>('SELECT * FROM quotes');

  const quotes: QuoteItem[] = quoteRows.map((r) => ({
    id: r.id,
    text: r.text,
    author: r.author,
    tone: r.tone as QuoteTone,
    isCustom: r.is_custom === 1,
  }));

  const swapRows = await db.getAllAsync<{
    id: string;
    title: string;
    duration_minutes: number;
    moods: string;
    is_custom: number;
  }>('SELECT * FROM swap_activities');

  const swaps: SwapActivity[] = swapRows.map((r) => ({
    id: r.id,
    title: r.title,
    durationMinutes: r.duration_minutes,
    moods: JSON.parse(r.moods) as MoodOption[],
    isCustom: r.is_custom === 1,
  }));

  const statRows = await db.getAllAsync<{
    date_key: string;
    tracked_minutes: number;
    reclaimed_minutes: number;
    stayed_within_limits: number;
    interventions_heeded: number;
  }>('SELECT * FROM daily_stats ORDER BY date_key DESC LIMIT 30');

  const dailyStats: DailyStat[] = statRows.map((r) => ({
    dateKey: r.date_key,
    trackedMinutes: r.tracked_minutes,
    reclaimedMinutes: r.reclaimed_minutes,
    stayedWithinLimits: r.stayed_within_limits === 1,
    interventionsHeeded: r.interventions_heeded,
  }));

  const msgRows = await db.getAllAsync<{
    id: string;
    role: string;
    content: string;
    created_at: number;
    source: string;
  }>('SELECT * FROM coach_messages ORDER BY created_at ASC LIMIT 60');

  const coachMessages: CoachMessage[] = msgRows.map((r) => ({
    id: r.id,
    role: r.role as 'user' | 'assistant',
    content: r.content,
    createdAt: r.created_at,
    source: r.source as 'ai' | 'offline',
  }));

  return {
    preferences,
    categories,
    apps,
    schedules,
    quotes,
    swaps,
    dailyStats,
    coachMessages,
  };
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  if (Platform.OS === 'web') {
    getMemoryStore().preferences = { ...prefs };
    return;
  }
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO kv_preferences (key, value) VALUES (?, ?)',
    ['user_preferences', JSON.stringify(prefs)]
  );
}

export async function upsertCategory(cat: CategoryRule): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    const idx = store.categories.findIndex((c) => c.id === cat.id);
    if (idx >= 0) store.categories[idx] = { ...cat };
    else store.categories.push({ ...cat });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO categories
     (id, name, icon, color, daily_limit_minutes, difficulty_override, session_cap_minutes, session_cooldown_minutes, mindful_launch_pause, enabled, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      cat.id,
      cat.name,
      cat.icon,
      cat.color,
      cat.dailyLimitMinutes,
      cat.difficultyOverride,
      cat.sessionCapMinutes,
      cat.sessionCooldownMinutes,
      cat.mindfulLaunchPause ? 1 : 0,
      cat.enabled ? 1 : 0,
      cat.sortOrder,
    ]
  );
}

export async function deleteCategory(id: string): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    store.categories = store.categories.filter((c) => c.id !== id);
    store.apps = store.apps.map((a) => (a.categoryId === id ? { ...a, categoryId: null } : a));
    return;
  }
  const db = await getDb();
  await db.runAsync('UPDATE app_rules SET category_id = NULL WHERE category_id = ?', [id]);
  await db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
}

export async function upsertAppRule(rule: AppRule): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    const idx = store.apps.findIndex((a) => a.id === rule.id || a.packageName === rule.packageName);
    if (idx >= 0) store.apps[idx] = { ...rule };
    else store.apps.push({ ...rule });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO app_rules
     (id, package_name, app_name, category_id, daily_limit_minutes, enabled)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      rule.id,
      rule.packageName,
      rule.appName,
      rule.categoryId,
      rule.dailyLimitMinutes,
      rule.enabled ? 1 : 0,
    ]
  );
}

export async function deleteAppRule(id: string): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    store.apps = store.apps.filter((a) => a.id !== id);
    return;
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM app_rules WHERE id = ?', [id]);
}

export async function upsertSchedule(sched: TimeSchedule): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    const idx = store.schedules.findIndex((s) => s.id === sched.id);
    if (idx >= 0) store.schedules[idx] = { ...sched };
    else store.schedules.push({ ...sched });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO schedules
     (id, name, start_minute, end_minute, days_of_week, category_ids, difficulty, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sched.id,
      sched.name,
      sched.startMinute,
      sched.endMinute,
      JSON.stringify(sched.daysOfWeek),
      JSON.stringify(sched.categoryIds),
      sched.difficulty,
      sched.enabled ? 1 : 0,
    ]
  );
}

export async function deleteSchedule(id: string): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    store.schedules = store.schedules.filter((s) => s.id !== id);
    return;
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM schedules WHERE id = ?', [id]);
}

export async function addCustomQuote(quote: QuoteItem): Promise<void> {
  if (Platform.OS === 'web') {
    getMemoryStore().quotes.push({ ...quote });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO quotes (id, text, author, tone, is_custom) VALUES (?, ?, ?, ?, ?)',
    [quote.id, quote.text, quote.author, quote.tone, quote.isCustom ? 1 : 0]
  );
}

export async function deleteQuote(id: string): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    store.quotes = store.quotes.filter((q) => q.id !== id);
    return;
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM quotes WHERE id = ?', [id]);
}

export async function addSwapActivity(swap: SwapActivity): Promise<void> {
  if (Platform.OS === 'web') {
    getMemoryStore().swaps.push({ ...swap });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO swap_activities (id, title, duration_minutes, moods, is_custom) VALUES (?, ?, ?, ?, ?)',
    [swap.id, swap.title, swap.durationMinutes, JSON.stringify(swap.moods), swap.isCustom ? 1 : 0]
  );
}

export async function deleteSwapActivity(id: string): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    store.swaps = store.swaps.filter((s) => s.id !== id);
    return;
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM swap_activities WHERE id = ?', [id]);
}

export async function upsertDailyStat(stat: DailyStat): Promise<void> {
  if (Platform.OS === 'web') {
    const store = getMemoryStore();
    const idx = store.dailyStats.findIndex((s) => s.dateKey === stat.dateKey);
    if (idx >= 0) store.dailyStats[idx] = { ...stat };
    else store.dailyStats.unshift({ ...stat });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO daily_stats
     (date_key, tracked_minutes, reclaimed_minutes, stayed_within_limits, interventions_heeded)
     VALUES (?, ?, ?, ?, ?)`,
    [
      stat.dateKey,
      stat.trackedMinutes,
      stat.reclaimedMinutes,
      stat.stayedWithinLimits ? 1 : 0,
      stat.interventionsHeeded,
    ]
  );
}

export async function appendCoachMessage(msg: CoachMessage): Promise<void> {
  if (Platform.OS === 'web') {
    getMemoryStore().coachMessages.push({ ...msg });
    return;
  }
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO coach_messages (id, role, content, created_at, source) VALUES (?, ?, ?, ?, ?)',
    [msg.id, msg.role, msg.content, msg.createdAt, msg.source]
  );
}

export async function clearCoachMessages(): Promise<void> {
  if (Platform.OS === 'web') {
    getMemoryStore().coachMessages = [];
    return;
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM coach_messages');
}

export async function wipeAllLocalData(): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore = null;
    return;
  }
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM kv_preferences;
    DELETE FROM categories;
    DELETE FROM app_rules;
    DELETE FROM schedules;
    DELETE FROM quotes;
    DELETE FROM swap_activities;
    DELETE FROM daily_stats;
    DELETE FROM coach_messages;
  `);
  await migrateAndSeed(db);
}
