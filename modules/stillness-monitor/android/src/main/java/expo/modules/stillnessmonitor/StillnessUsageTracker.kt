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

  // In-memory snooze expirations (packageName -> epochMs)
  private val snoozeUntilMap = ConcurrentHashMap<String, Long>()
  // Last notification/shield timestamp per package to avoid spamming every poll
  private val lastTriggerMap = ConcurrentHashMap<String, Long>()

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
