package expo.modules.stillnessmonitor

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews

class StillnessWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    for (widgetId in appWidgetIds) {
      updateSingleWidget(context, appWidgetManager, widgetId)
    }
  }

  companion object {
    private const val KEY_RECLAIMED = "widget_reclaimed_text"
    private const val KEY_SUBTITLE = "widget_subtitle_text"
    private const val KEY_STATUS = "widget_status_text"

    fun saveSnapshotAndRefresh(
      context: Context,
      reclaimedMinutes: Int,
      trackedMinutes: Int,
      activeMode: String,
      guardActive: Boolean
    ) {
      val reclaimedText = formatCompact(reclaimedMinutes)
      val trackedText = formatCompact(trackedMinutes)
      val modeLabel = activeMode.replaceFirstChar { it.uppercase() }
      val subtitle = "reclaimed · $trackedText tracked · $modeLabel"
      val status = if (guardActive) "Guard Active" else "Paused"

      StillnessUsageTracker.prefs(context)
        .edit()
        .putString(KEY_RECLAIMED, reclaimedText)
        .putString(KEY_SUBTITLE, subtitle)
        .putString(KEY_STATUS, status)
        .apply()

      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, StillnessWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      for (id in ids) {
        updateSingleWidget(context, manager, id)
      }
    }

    private fun updateSingleWidget(
      context: Context,
      manager: AppWidgetManager,
      widgetId: Int
    ) {
      val prefs = StillnessUsageTracker.prefs(context)
      val reclaimed = prefs.getString(KEY_RECLAIMED, "2h 30m") ?: "2h 30m"
      val subtitle = prefs.getString(KEY_SUBTITLE, "reclaimed today · Medium")
        ?: "reclaimed today · Medium"
      val status = prefs.getString(KEY_STATUS, "Guard Active") ?: "Guard Active"

      val views = RemoteViews(context.packageName, R.layout.stillness_widget)
      views.setTextViewText(R.id.widget_reclaimed, reclaimed)
      views.setTextViewText(R.id.widget_subtitle, subtitle)
      views.setTextViewText(R.id.widget_status_pill, status)

      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
      if (launchIntent != null) {
        val pendingIntent = PendingIntent.getActivity(
          context,
          4409,
          launchIntent,
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)
      }

      manager.updateAppWidget(widgetId, views)
    }

    private fun formatCompact(minutes: Int): String {
      val safe = maxOf(0, minutes)
      if (safe < 60) return "${safe}m"
      val h = safe / 60
      val m = safe % 60
      return if (m == 0) "${h}h" else "${h}h ${m}m"
    }
  }
}
