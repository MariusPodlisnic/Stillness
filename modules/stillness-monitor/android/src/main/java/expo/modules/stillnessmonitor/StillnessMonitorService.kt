package expo.modules.stillnessmonitor

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.util.Calendar
import kotlin.random.Random

class StillnessMonitorService : Service() {

  companion object {
    const val ACTION_START = "expo.modules.stillnessmonitor.ACTION_START"
    const val ACTION_RELOAD_CONFIG = "expo.modules.stillnessmonitor.ACTION_RELOAD_CONFIG"

    private const val CHANNEL_GUARD = "stillness_guard_channel"
    private const val CHANNEL_REMINDER = "stillness_reminder_channel"
    private const val FOREGROUND_NOTIFICATION_ID = 4401
    private const val REMINDER_NOTIFICATION_ID = 4402
    private const val POLL_INTERVAL_MS = 3_000L

    @Volatile
    var isRunning: Boolean = false

    fun postGentleReminderNotification(
      context: Context,
      appName: String,
      quote: String,
      swapIdea: String
    ) {
      ensureChannels(context)
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val notification = NotificationCompat.Builder(context, CHANNEL_REMINDER)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle("Stillness · Gentle Pause ($appName)")
        .setContentText(quote)
        .setStyle(
          NotificationCompat.BigTextStyle()
            .bigText("“$quote”\n\nTry instead: $swapIdea")
        )
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .build()
      nm.notify(REMINDER_NOTIFICATION_ID, notification)
    }

    private fun ensureChannels(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

      val guardChannel = NotificationChannel(
        CHANNEL_GUARD,
        "Stillness Background Guard",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Keeps local app limits active without sending any data off your phone."
      }
      nm.createNotificationChannel(guardChannel)

      val reminderChannel = NotificationChannel(
        CHANNEL_REMINDER,
        "Stillness Gentle Reminders",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Motivational quotes and pause nudges when an app reaches its limit."
      }
      nm.createNotificationChannel(reminderChannel)
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private var screenInteractive = true
  private var parsedConfig: JSONObject? = null

  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(ctx: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_OFF -> {
          screenInteractive = false
          handler.removeCallbacks(pollRunnable)
        }
        Intent.ACTION_SCREEN_ON -> {
          screenInteractive = true
          scheduleNextPoll(500L)
        }
      }
    }
  }

  private val pollRunnable = Runnable {
    if (screenInteractive) {
      try {
        evaluateForegroundApp()
      } catch (_: Throwable) {
        // Never crash the foreground service on malformed config or OEM quirk
      }
      scheduleNextPoll(POLL_INTERVAL_MS)
    }
  }

  override fun onCreate() {
    super.onCreate()
    isRunning = true
    ensureChannels(this)
    startForeground(FOREGROUND_NOTIFICATION_ID, buildGuardNotification())
    reloadConfig()

    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_SCREEN_ON)
    }
    registerReceiver(screenReceiver, filter)
    scheduleNextPoll(1_000L)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_RELOAD_CONFIG) {
      reloadConfig()
    }
    return START_STICKY
  }

  override fun onDestroy() {
    isRunning = false
    handler.removeCallbacks(pollRunnable)
    try {
      unregisterReceiver(screenReceiver)
    } catch (_: IllegalArgumentException) {
      // Already unregistered
    }
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun reloadConfig() {
    val json = StillnessUsageTracker.loadConfigJson(this)
    parsedConfig = if (!json.isNullOrBlank()) {
      try {
        JSONObject(json)
      } catch (_: Throwable) {
        null
      }
    } else {
      null
    }
  }

  private fun scheduleNextPoll(delayMs: Long) {
    handler.removeCallbacks(pollRunnable)
    handler.postDelayed(pollRunnable, delayMs)
  }

  private fun buildGuardNotification(): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val pendingIntent = if (launchIntent != null) {
      PendingIntent.getActivity(
        this,
        0,
        launchIntent,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
      )
    } else {
      null
    }

    return NotificationCompat.Builder(this, CHANNEL_GUARD)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("Stillness is protecting your focus")
      .setContentText("Running privately on-device · zero data collected")
      .setOngoing(true)
      .setSilent(true)
      .setContentIntent(pendingIntent)
      .build()
  }

  private fun evaluateForegroundApp() {
    val config = parsedConfig ?: return
    if (!config.optBoolean("enabled", true)) return

    val fgPackage = StillnessUsageTracker.detectCurrentForegroundPackage(this) ?: return
    if (fgPackage == packageName) return
    if (StillnessUsageTracker.isSnoozed(fgPackage)) return

    val appsArray = config.optJSONArray("apps") ?: return
    var matchedApp: JSONObject? = null
    for (i in 0 until appsArray.length()) {
      val appObj = appsArray.optJSONObject(i) ?: continue
      if (appObj.optBoolean("enabled", true) && appObj.optString("packageName") == fgPackage) {
        matchedApp = appObj
        break
      }
    }
    if (matchedApp == null) return

    val appName = matchedApp.optString("appName", fgPackage)
    val categoryId = if (matchedApp.isNull("categoryId")) null else matchedApp.optString("categoryId")
    val appLimitMinutes = if (matchedApp.isNull("dailyLimitMinutes")) -1 else matchedApp.optInt("dailyLimitMinutes", -1)
    val nowMs = System.currentTimeMillis()
    val usageMap = StillnessUsageTracker.queryTodayUsage(this)
    val appUsedMinutes = ((usageMap[fgPackage]?.totalForegroundMs ?: 0L) / 60_000L).toInt()

    // 0. Check 1-Tap Focus Session first (shields all tracked apps calmly)
    val focusUntilMs = if (config.isNull("focusSessionUntilMs")) 0L else config.optLong("focusSessionUntilMs", 0L)
    if (focusUntilMs > nowMs) {
      if (!StillnessUsageTracker.canTriggerNow(fgPackage, 4_000L, nowMs)) return
      StillnessUsageTracker.markTriggered(fgPackage, nowMs)
      val remainingMins = (((focusUntilMs - nowMs) + 59_999L) / 60_000L).toInt()
      val focusLabel = config.optString("focusSessionLabel", "Focus Session")
      val (quoteText, swapIdea) = pickQuoteAndSwap(config)
      triggerIntervention(
        difficulty = "hard",
        targetPackage = fgPackage,
        appName = appName,
        quote = quoteText,
        swapIdea = swapIdea,
        mode = "focus",
        subtitleOverride = "$focusLabel active · ${remainingMins}m remaining",
        usedMinutesToday = appUsedMinutes
      )
      return
    }

    // Resolve matched category rules (budget, session cap, mindful launch pause)
    var effectiveDifficulty = config.optString("globalDifficulty", "medium")
    var categoryLimit = 0
    var sessionCapMinutes = -1
    var sessionCooldownMinutes = 15
    var mindfulLaunchPause = false

    if (categoryId != null) {
      val categoriesArray = config.optJSONArray("categories")
      if (categoriesArray != null) {
        for (i in 0 until categoriesArray.length()) {
          val cat = categoriesArray.optJSONObject(i) ?: continue
          if (cat.optString("id") == categoryId && cat.optBoolean("enabled", true)) {
            effectiveDifficulty = cat.optString("effectiveDifficulty", effectiveDifficulty)
            categoryLimit = cat.optInt("dailyLimitMinutes", 0)
            if (!cat.isNull("sessionCapMinutes")) {
              sessionCapMinutes = cat.optInt("sessionCapMinutes", -1)
            }
            sessionCooldownMinutes = cat.optInt("sessionCooldownMinutes", 15)
            mindfulLaunchPause = cat.optBoolean("mindfulLaunchPause", false)
            break
          }
        }
      }
    }

    // 1. Check active time-of-day schedules
    val scheduleDifficulty = findActiveScheduleDifficulty(config, categoryId)

    // 2. Check usage limits (per-app budget & category daily pool)
    var limitExceeded = false
    var shieldSubtitle: String? = null

    if (appLimitMinutes > 0 && appUsedMinutes >= appLimitMinutes) {
      limitExceeded = true
    }

    if (categoryId != null && categoryLimit > 0) {
      var catUsedMs = 0L
      for (j in 0 until appsArray.length()) {
        val a = appsArray.optJSONObject(j) ?: continue
        if (a.optBoolean("enabled", true) && a.optString("categoryId") == categoryId) {
          catUsedMs += usageMap[a.optString("packageName")]?.totalForegroundMs ?: 0L
        }
      }
      if ((catUsedMs / 60_000L).toInt() >= categoryLimit) {
        limitExceeded = true
      }
    }

    if (scheduleDifficulty != null) {
      limitExceeded = true
      effectiveDifficulty = scheduleDifficulty
    }

    // 3. Check Session / Binge Cap & Cooldown Breather
    val sessionBucket = categoryId ?: fgPackage
    if (!limitExceeded && sessionCapMinutes > 0) {
      val cooldownLeft = StillnessUsageTracker.getSessionCooldownRemainingMinutes(sessionBucket, nowMs)
      if (cooldownLeft > 0) {
        limitExceeded = true
        shieldSubtitle = "Session breather · ${cooldownLeft}m cooldown remaining"
      } else {
        val sittingMins = StillnessUsageTracker.recordSittingHeartbeat(sessionBucket, nowMs)
        if (sittingMins >= sessionCapMinutes) {
          StillnessUsageTracker.startSessionCooldown(sessionBucket, sessionCooldownMinutes)
          limitExceeded = true
          shieldSubtitle = "${sessionCapMinutes}m sitting cap reached · Take a ${sessionCooldownMinutes}m breather"
        }
      }
    }

    if (limitExceeded) {
      val cooldownMs = when (effectiveDifficulty) {
        "easy" -> 5 * 60_000L
        "medium" -> 15_000L
        else -> 4_000L
      }
      if (!StillnessUsageTracker.canTriggerNow(fgPackage, cooldownMs, nowMs)) return
      StillnessUsageTracker.markTriggered(fgPackage, nowMs)

      val (quoteText, swapIdea) = pickQuoteAndSwap(config)
      triggerIntervention(
        difficulty = effectiveDifficulty,
        targetPackage = fgPackage,
        appName = appName,
        quote = quoteText,
        swapIdea = swapIdea,
        mode = "limit",
        subtitleOverride = shieldSubtitle,
        usedMinutesToday = appUsedMinutes
      )
      return
    }

    // 4. Optional Mindful 5-Second Launch Pause (before unconscious scrolling begins)
    if (mindfulLaunchPause && !StillnessUsageTracker.hasMindfulPass(fgPackage, nowMs)) {
      if (!StillnessUsageTracker.canTriggerNow(fgPackage, 12_000L, nowMs)) return
      StillnessUsageTracker.markTriggered(fgPackage, nowMs)
      val (quoteText, swapIdea) = pickQuoteAndSwap(config)
      triggerIntervention(
        difficulty = "medium",
        targetPackage = fgPackage,
        appName = appName,
        quote = quoteText,
        swapIdea = swapIdea,
        mode = "launch_pause",
        subtitleOverride = "Are you opening $appName on purpose?",
        usedMinutesToday = appUsedMinutes
      )
    }
  }

  private fun findActiveScheduleDifficulty(config: JSONObject, categoryId: String?): String? {
    val schedules = config.optJSONArray("schedules") ?: return null
    val cal = Calendar.getInstance()
    val dayJs = cal.get(Calendar.DAY_OF_WEEK) - 1 // Calendar.SUNDAY = 1 -> JS 0
    val prevDayJs = (dayJs + 6) % 7
    val minuteOfDay = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)

    for (i in 0 until schedules.length()) {
      val s = schedules.optJSONObject(i) ?: continue
      if (!s.optBoolean("enabled", true)) continue

      val catIds = s.optJSONArray("categoryIds")
      if (catIds != null && catIds.length() > 0) {
        var matchesCat = false
        for (k in 0 until catIds.length()) {
          if (catIds.optString(k) == categoryId) {
            matchesCat = true
            break
          }
        }
        if (!matchesCat) continue
      }

      val days = s.optJSONArray("daysOfWeek") ?: continue
      val daySet = HashSet<Int>()
      for (k in 0 until days.length()) daySet.add(days.optInt(k))

      val start = s.optInt("startMinute", 0)
      val end = s.optInt("endMinute", 0)

      val active = if (start <= end) {
        daySet.contains(dayJs) && minuteOfDay in start until end
      } else {
        (minuteOfDay >= start && daySet.contains(dayJs)) ||
          (minuteOfDay < end && daySet.contains(prevDayJs))
      }

      if (active) {
        return s.optString("difficulty", "medium")
      }
    }
    return null
  }

  private fun pickQuoteAndSwap(config: JSONObject): Pair<String, String> {
    var quoteText = "Take a quiet breath—your attention belongs to you."
    val quotes = config.optJSONArray("quotes")
    if (quotes != null && quotes.length() > 0) {
      val picked = quotes.optJSONObject(Random.nextInt(quotes.length()))
      if (picked != null) {
        quoteText = picked.optString("text", quoteText)
      }
    }

    var swapIdea = "Step away for a glass of water and 5 slow breaths."
    val swaps = config.optJSONArray("swapIdeas")
    if (swaps != null && swaps.length() > 0) {
      swapIdea = swaps.optString(Random.nextInt(swaps.length()), swapIdea)
    }
    return quoteText to swapIdea
  }

  private fun triggerIntervention(
    difficulty: String,
    targetPackage: String,
    appName: String,
    quote: String,
    swapIdea: String,
    mode: String = "limit",
    subtitleOverride: String? = null,
    usedMinutesToday: Int = -1
  ) {
    if ((difficulty == "easy" && mode == "limit") || !Settings.canDrawOverlays(this)) {
      postGentleReminderNotification(this, appName, quote, swapIdea)
      return
    }

    val intent = Intent(this, StillnessShieldActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      putExtra(StillnessShieldActivity.EXTRA_DIFFICULTY, difficulty)
      putExtra(StillnessShieldActivity.EXTRA_APP_NAME, appName)
      putExtra(StillnessShieldActivity.EXTRA_PACKAGE_NAME, targetPackage)
      putExtra(StillnessShieldActivity.EXTRA_QUOTE, quote)
      putExtra(StillnessShieldActivity.EXTRA_SWAP, swapIdea)
      putExtra(StillnessShieldActivity.EXTRA_MODE, mode)
      putExtra(StillnessShieldActivity.EXTRA_USED_MINUTES, usedMinutesToday)
      if (subtitleOverride != null) {
        putExtra(StillnessShieldActivity.EXTRA_SUBTITLE, subtitleOverride)
      }
      putExtra(StillnessShieldActivity.EXTRA_IS_PREVIEW, false)
    }
    startActivity(intent)
  }
}
