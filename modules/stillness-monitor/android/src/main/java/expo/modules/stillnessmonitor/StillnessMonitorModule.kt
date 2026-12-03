package expo.modules.stillnessmonitor

import android.Manifest
import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.roundToInt

class StillnessMonitorModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("StillnessMonitor")

    AsyncFunction("getPermissionStatus") {
      mapOf(
        "usageAccess" to hasUsageAccessPermission(),
        "overlayPermission" to hasOverlayPermission(),
        "notifications" to hasNotificationPermission(),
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
        list.add(
          mapOf(
            "packageName" to pkg,
            "appName" to label,
            "categoryHint" to hint
          )
        )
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
}
