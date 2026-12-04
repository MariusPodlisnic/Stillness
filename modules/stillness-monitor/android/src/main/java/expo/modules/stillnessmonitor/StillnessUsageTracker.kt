package expo.modules.stillnessmonitor

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.SharedPreferences
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap

object StillnessUsageTracker {
  private const val PREFS_NAME = "stillness_monitor_prefs"
  private const val KEY_CONFIG_JSON = "monitor_config_json"
  private const val KEY_SERVICE_ENABLED = "service_enabled"
  private const val KEY_URGES_PREFIX = "urges_resisted_"

  // In-memory snooze expirations (packageName -> epochMs)
  private val snoozeUntilMap = ConcurrentHashMap<String, Long>()
  // Last notification/shield timestamp per package to avoid spamming every poll
  private val lastTriggerMap = ConcurrentHashMap<String, Long>()
  // Mindful Launch Pause pass (packageName -> epochMs until next launch check)
  private val mindfulPassUntilMap = ConcurrentHashMap<String, Long>()
  // Continuous sitting tracker per category/app key
  private val sessionStartMap = ConcurrentHashMap<String, Long>()
  private val sessionLastSeenMap = ConcurrentHashMap<String, Long>()
  // Active session-cap cooldown breather per category/app key
  private val sessionCooldownUntilMap = ConcurrentHashMap<String, Long>()

  fun prefs(context: Context): SharedPreferences {
    return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
  }

  fun saveConfigJson(context: Context, json: String) {
    prefs(context).edit().putString(KEY_CONFIG_JSON, json).apply()
  }

  fun loadConfigJson(context: Context): String? {
    return prefs(context).getString(KEY_CONFIG_JSON, null)
  }

  fun setServiceEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_SERVICE_ENABLED, enabled).apply()
  }

  fun isServiceEnabled(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_SERVICE_ENABLED, false)
  }

  fun recordUrgeResisted(context: Context): Int {
    val key = KEY_URGES_PREFIX + formatDateKey(System.currentTimeMillis())
    val next = prefs(context).getInt(key, 0) + 1
    prefs(context).edit().putInt(key, next).apply()
    return next
  }

  fun getTodayUrgesResisted(context: Context): Int {
    val key = KEY_URGES_PREFIX + formatDateKey(System.currentTimeMillis())
    return prefs(context).getInt(key, 0)
  }

  fun grantSnooze(packageName: String, durationMinutes: Int = 5) {
    snoozeUntilMap[packageName] = System.currentTimeMillis() + durationMinutes * 60_000L
  }

  fun isSnoozed(packageName: String, nowMs: Long = System.currentTimeMillis()): Boolean {
    val until = snoozeUntilMap[packageName] ?: return false
    if (nowMs >= until) {
      snoozeUntilMap.remove(packageName)
      return false
    }
    return true
  }

  fun canTriggerNow(packageName: String, cooldownMs: Long, nowMs: Long = System.currentTimeMillis()): Boolean {
    val last = lastTriggerMap[packageName] ?: return true
    return nowMs - last >= cooldownMs
  }

  fun markTriggered(packageName: String, nowMs: Long = System.currentTimeMillis()) {
    lastTriggerMap[packageName] = nowMs
  }

  fun grantMindfulPass(packageName: String, durationMinutes: Int = 10) {
    mindfulPassUntilMap[packageName] = System.currentTimeMillis() + durationMinutes * 60_000L
  }

  fun hasMindfulPass(packageName: String, nowMs: Long = System.currentTimeMillis()): Boolean {
    val until = mindfulPassUntilMap[packageName] ?: return false
    if (nowMs >= until) {
      mindfulPassUntilMap.remove(packageName)
      return false
    }
    return true
  }

  /**
   * Records a continuous foreground heartbeat for a category/app sitting.
   * Resets automatically if the user was away for more than 2 minutes.
   * Returns total continuous sitting duration in minutes.
   */
  fun recordSittingHeartbeat(bucketKey: String, nowMs: Long = System.currentTimeMillis()): Int {
    val lastSeen = sessionLastSeenMap[bucketKey]
    if (lastSeen == null || nowMs - lastSeen > 2 * 60_000L) {
      sessionStartMap[bucketKey] = nowMs
    }
    sessionLastSeenMap[bucketKey] = nowMs
    val started = sessionStartMap[bucketKey] ?: nowMs
    return ((nowMs - started) / 60_000L).toInt()
  }

  fun startSessionCooldown(bucketKey: String, cooldownMinutes: Int) {
    val safeMins = maxOf(1, cooldownMinutes)
    sessionCooldownUntilMap[bucketKey] = System.currentTimeMillis() + safeMins * 60_000L
    sessionStartMap.remove(bucketKey)
    sessionLastSeenMap.remove(bucketKey)
  }

  fun getSessionCooldownRemainingMinutes(bucketKey: String, nowMs: Long = System.currentTimeMillis()): Int {
    val until = sessionCooldownUntilMap[bucketKey] ?: return 0
    if (nowMs >= until) {
      sessionCooldownUntilMap.remove(bucketKey)
      return 0
    }
    return (((until - nowMs) + 59_999L) / 60_000L).toInt()
  }

  fun getLocalMidnightMs(): Long {
    val cal = Calendar.getInstance()
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    return cal.timeInMillis
  }

  data class UsageEntry(
    val packageName: String,
    val totalForegroundMs: Long,
    val lastUsedMs: Long
  )

  data class WeeklyUsageResult(
    val dailyMinutes: Map<String, Map<String, Int>>, // dateKey -> (packageName -> minutes)
    val hourlyMinutes: Map<Int, Map<String, Int>>    // hour 0..23 -> (packageName -> minutes)
  )

  private fun formatDateKey(timeMs: Long): String {
    val cal = Calendar.getInstance()
    cal.timeInMillis = timeMs
    val y = cal.get(Calendar.YEAR)
    val m = cal.get(Calendar.MONTH) + 1
    val d = cal.get(Calendar.DAY_OF_MONTH)
    return "%04d-%02d-%02d".format(y, m, d)
  }

  private fun getHourOfDay(timeMs: Long): Int {
    val cal = Calendar.getInstance()
    cal.timeInMillis = timeMs
    return cal.get(Calendar.HOUR_OF_DAY)
  }

  /**
   * Queries the past 7 local days of foreground intervals directly from Android's
   * UsageStatsManager so 7-day charts and peak-hour insights work on Day 1.
   * All aggregation stays strictly in-memory on-device.
   */
  fun queryWeeklyUsage(context: Context): WeeklyUsageResult {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: return WeeklyUsageResult(emptyMap(), emptyMap())

    val startCal = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      add(Calendar.DAY_OF_YEAR, -6)
    }
    val startMs = startCal.timeInMillis
    val endMs = System.currentTimeMillis()
    val events = usm.queryEvents(startMs, endMs)
      ?: return WeeklyUsageResult(emptyMap(), emptyMap())

    val activeStart = HashMap<String, Long>()
    val dailyMs = HashMap<String, HashMap<String, Long>>()
    val hourlyMs = HashMap<Int, HashMap<String, Long>>()

    fun recordInterval(pkg: String, fromMs: Long, toMs: Long) {
      val clampedFrom = maxOf(fromMs, startMs)
      val clampedTo = minOf(toMs, endMs)
      val delta = clampedTo - clampedFrom
      if (delta <= 0L || delta > 6 * 3_600_000L) return

      val dateKey = formatDateKey(clampedFrom)
      val dayMap = dailyMs.getOrPut(dateKey) { HashMap() }
      dayMap[pkg] = (dayMap[pkg] ?: 0L) + delta

      val hour = getHourOfDay(clampedFrom)
      val hMap = hourlyMs.getOrPut(hour) { HashMap() }
      hMap[pkg] = (hMap[pkg] ?: 0L) + delta
    }

    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val pkg = event.packageName ?: continue
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> {
          activeStart[pkg] = event.timeStamp
        }
        UsageEvents.Event.ACTIVITY_PAUSED,
        UsageEvents.Event.ACTIVITY_STOPPED -> {
          val started = activeStart.remove(pkg)
          if (started != null) {
            recordInterval(pkg, started, event.timeStamp)
          }
        }
      }
    }

    for ((pkg, started) in activeStart) {
      recordInterval(pkg, started, endMs)
    }

    val dailyMinutes = dailyMs.mapValues { (_, pkgMap) ->
      pkgMap.mapValues { (_, ms) -> (ms / 60_000L).toInt() }.filterValues { it > 0 }
    }
    val hourlyMinutes = hourlyMs.mapValues { (_, pkgMap) ->
      pkgMap.mapValues { (_, ms) -> (ms / 60_000L).toInt() }.filterValues { it > 0 }
    }
    return WeeklyUsageResult(dailyMinutes, hourlyMinutes)
  }

  /**
   * Computes accurate local-midnight-to-now foreground duration per package
   * using UsageEvents (avoids UTC bucket drift from queryUsageStats).
   */
  fun queryTodayUsage(context: Context): Map<String, UsageEntry> {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: return emptyMap()

    val startMs = getLocalMidnightMs()
    val endMs = System.currentTimeMillis()
    val events = usm.queryEvents(startMs, endMs) ?: return emptyMap()

    val activeStart = HashMap<String, Long>()
    val totalMs = HashMap<String, Long>()
    val lastUsed = HashMap<String, Long>()

    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val pkg = event.packageName ?: continue
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> {
          activeStart[pkg] = event.timeStamp
          lastUsed[pkg] = event.timeStamp
        }
        UsageEvents.Event.ACTIVITY_PAUSED,
        UsageEvents.Event.ACTIVITY_STOPPED -> {
          val started = activeStart.remove(pkg)
          if (started != null && event.timeStamp >= started) {
            totalMs[pkg] = (totalMs[pkg] ?: 0L) + (event.timeStamp - started)
            lastUsed[pkg] = event.timeStamp
          }
        }
      }
    }

    // Account for currently active foreground app
    for ((pkg, started) in activeStart) {
      if (endMs >= started) {
        totalMs[pkg] = (totalMs[pkg] ?: 0L) + (endMs - started)
        lastUsed[pkg] = endMs
      }
    }

    val result = HashMap<String, UsageEntry>()
    for ((pkg, ms) in totalMs) {
      result[pkg] = UsageEntry(pkg, ms, lastUsed[pkg] ?: endMs)
    }
    return result
  }

  fun detectCurrentForegroundPackage(context: Context): String? {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: return null

    val now = System.currentTimeMillis()
    // Look back 30 minutes to catch long reading/gaming sessions without missing resumed state
    val events = usm.queryEvents(now - 30 * 60_000L, now) ?: return null
    val event = UsageEvents.Event()
    var currentPkg: String? = null
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED) {
        currentPkg = event.packageName
      }
    }
    return currentPkg
  }
}
