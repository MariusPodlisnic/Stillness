package expo.modules.stillnessmonitor

import android.Manifest
import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.util.Base64
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

class StillnessMonitorModule : Module() {
  private val iconCache = ConcurrentHashMap<String, String>()

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("StillnessMonitor")

    AsyncFunction("getPermissionStatus") {
      mapOf(
        "usageAccess" to hasUsageAccessPermission(),
        "overlayPermission" to hasOverlayPermission(),
        "notifications" to hasNotificationPermission(),
        "batteryUnrestricted" to isIgnoringBatteryOptimizations(),
        "deviceManufacturer" to (Build.MANUFACTURER ?: ""),
        "platformSupported" to true
      )
    }

    AsyncFunction("openUsageAccessSettings") {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    AsyncFunction("openOverlaySettings") {
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${context.packageName}")
      ).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    AsyncFunction("openBatteryOptimizationSettings") {
      try {
        val intent = Intent(
          Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
          Uri.parse("package:${context.packageName}")
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      } catch (_: Throwable) {
        val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(fallback)
      }
    }

    AsyncFunction("openAppDetailsSettings") {
      val intent = Intent(
        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
        Uri.parse("package:${context.packageName}")
      ).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    AsyncFunction("updateWidgetSnapshot") { reclaimedMinutes: Int, trackedMinutes: Int, activeMode: String, guardActive: Boolean ->
      StillnessWidgetProvider.saveSnapshotAndRefresh(
        context = context,
        reclaimedMinutes = reclaimedMinutes,
        trackedMinutes = trackedMinutes,
        activeMode = activeMode,
        guardActive = guardActive
      )
      true
    }

    AsyncFunction("requestNotificationPermission") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        return@AsyncFunction true
      }
      if (hasNotificationPermission()) {
        return@AsyncFunction true
      }
      val activity = appContext.currentActivity
      if (activity != null) {
        ActivityCompat.requestPermissions(
          activity,
          arrayOf(Manifest.permission.POST_NOTIFICATIONS),
          9041
        )
      }
      hasNotificationPermission()
    }

    AsyncFunction("getInstalledApps") {
      val pm = context.packageManager
      val launchIntent = Intent(Intent.ACTION_MAIN, null).apply {
        addCategory(Intent.CATEGORY_LAUNCHER)
      }
      val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.queryIntentActivities(launchIntent, PackageManager.ResolveInfoFlags.of(0L))
      } else {
        @Suppress("DEPRECATION")
        pm.queryIntentActivities(launchIntent, 0)
      }

      val seen = HashSet<String>()
      val list = ArrayList<Map<String, Any>>()

      for (ri in resolved) {
        val pkg = ri.activityInfo?.packageName ?: continue
        if (pkg == context.packageName || !seen.add(pkg)) continue
        val label = ri.loadLabel(pm)?.toString()?.trim().orEmpty()
        if (label.isEmpty()) continue

        val appInfo = ri.activityInfo.applicationInfo
        val hint = inferCategoryHint(appInfo, pkg)
        val iconUri = iconCache[pkg] ?: run {
          val encoded = encodeDrawableToDataUri(ri.loadIcon(pm))
          if (encoded != null) {
            iconCache[pkg] = encoded
          }
          encoded
        }
        val entry = HashMap<String, Any>()
        entry["packageName"] = pkg
        entry["appName"] = label
        entry["categoryHint"] = hint
        if (iconUri != null) {
          entry["iconUri"] = iconUri
        }
        list.add(entry)
      }

      list.sortBy { (it["appName"] as String).lowercase() }
      list
    }

    AsyncFunction("getTodayUsageStats") {
      if (!hasUsageAccessPermission()) {
        return@AsyncFunction emptyList<Map<String, Any>>()
      }
      val entries = StillnessUsageTracker.queryTodayUsage(context)
      entries.values.map { entry ->
        mapOf(
          "packageName" to entry.packageName,
          "usedMinutesToday" to (entry.totalForegroundMs / 60_000.0).roundToInt(),
          "lastUsedTimestamp" to entry.lastUsedMs
        )
      }
    }

    AsyncFunction("getWeeklyUsageStats") {
      if (!hasUsageAccessPermission()) {
        return@AsyncFunction mapOf(
          "daily" to emptyList<Map<String, Any>>(),
          "hourly" to emptyList<Map<String, Any>>()
        )
      }
      val weekly = StillnessUsageTracker.queryWeeklyUsage(context)
      val dailyList = ArrayList<Map<String, Any>>()
      for ((dateKey, pkgMap) in weekly.dailyMinutes) {
        for ((pkg, mins) in pkgMap) {
          dailyList.add(
            mapOf(
              "dateKey" to dateKey,
              "packageName" to pkg,
              "usedMinutes" to mins
            )
          )
        }
      }

      val hourlyList = ArrayList<Map<String, Any>>()
      for ((hour, pkgMap) in weekly.hourlyMinutes) {
        for ((pkg, mins) in pkgMap) {
          hourlyList.add(
            mapOf(
              "hour" to hour,
              "packageName" to pkg,
              "usedMinutes" to mins
            )
          )
        }
      }

      mapOf(
        "daily" to dailyList,
        "hourly" to hourlyList
      )
    }

    AsyncFunction("syncMonitorConfig") { configJson: String ->
      StillnessUsageTracker.saveConfigJson(context, configJson)
      if (StillnessMonitorService.isRunning) {
        val intent = Intent(context, StillnessMonitorService::class.java).apply {
          action = StillnessMonitorService.ACTION_RELOAD_CONFIG
        }
        ContextCompat.startForegroundService(context, intent)
      }
      true
    }

    AsyncFunction("startMonitoringService") {
      StillnessUsageTracker.setServiceEnabled(context, true)
      val intent = Intent(context, StillnessMonitorService::class.java).apply {
        action = StillnessMonitorService.ACTION_START
      }
      ContextCompat.startForegroundService(context, intent)
      true
    }

    AsyncFunction("stopMonitoringService") {
      StillnessUsageTracker.setServiceEnabled(context, false)
      val intent = Intent(context, StillnessMonitorService::class.java)
      context.stopService(intent)
      true
    }

    AsyncFunction("isMonitoringRunning") {
      StillnessMonitorService.isRunning
    }

    AsyncFunction("getTodayUrgesResisted") {
      StillnessUsageTracker.getTodayUrgesResisted(context)
    }

    AsyncFunction("previewIntervention") { difficulty: String, appName: String, quote: String, swapIdea: String ->
      if (difficulty == "easy") {
        StillnessMonitorService.postGentleReminderNotification(
          context = context,
          appName = appName,
          quote = quote,
          swapIdea = swapIdea
        )
      } else {
        val intent = Intent(context, StillnessShieldActivity::class.java).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
          putExtra(StillnessShieldActivity.EXTRA_DIFFICULTY, difficulty)
          putExtra(StillnessShieldActivity.EXTRA_APP_NAME, appName)
          putExtra(StillnessShieldActivity.EXTRA_PACKAGE_NAME, "")
          putExtra(StillnessShieldActivity.EXTRA_QUOTE, quote)
          putExtra(StillnessShieldActivity.EXTRA_SWAP, swapIdea)
          putExtra(StillnessShieldActivity.EXTRA_USED_MINUTES, 32)
          putExtra(StillnessShieldActivity.EXTRA_IS_PREVIEW, true)
        }
        context.startActivity(intent)
      }
    }
  }

  private fun hasUsageAccessPermission(): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName
      )
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName
      )
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  private fun hasOverlayPermission(): Boolean {
    return Settings.canDrawOverlays(context)
  }

  private fun isIgnoringBatteryOptimizations(): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
    return pm.isIgnoringBatteryOptimizations(context.packageName)
  }

  private fun hasNotificationPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun inferCategoryHint(appInfo: ApplicationInfo, pkg: String): String {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      when (appInfo.category) {
        ApplicationInfo.CATEGORY_GAME -> return "games"
        ApplicationInfo.CATEGORY_SOCIAL -> return "social"
        ApplicationInfo.CATEGORY_VIDEO -> return "video"
        ApplicationInfo.CATEGORY_NEWS -> return "news"
      }
    }
    val lower = pkg.lowercase()
    return when {
      lower.contains("game") || lower.contains("supercell") || lower.contains("roblox") -> "games"
      lower.contains("youtube") || lower.contains("musically") || lower.contains("tiktok") -> "video"
      lower.contains("instagram") || lower.contains("reddit") || lower.contains("twitter") || lower.contains("facebook") -> "social"
      else -> "other"
    }
  }

  private fun encodeDrawableToDataUri(drawable: Drawable?): String? {
    if (drawable == null) return null
    return try {
      val size = 64
      val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      drawable.setBounds(0, 0, size, size)
      drawable.draw(canvas)
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 85, out)
      bitmap.recycle()
      val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
      "data:image/png;base64,$b64"
    } catch (_: Throwable) {
      null
    }
  }
}
