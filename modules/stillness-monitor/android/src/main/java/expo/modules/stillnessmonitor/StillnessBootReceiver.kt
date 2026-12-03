package expo.modules.stillnessmonitor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class StillnessBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action != Intent.ACTION_BOOT_COMPLETED) return
    if (!StillnessUsageTracker.isServiceEnabled(context)) return

    val serviceIntent = Intent(context, StillnessMonitorService::class.java).apply {
      action = StillnessMonitorService.ACTION_START
    }
    ContextCompat.startForegroundService(context, serviceIntent)
  }
}
