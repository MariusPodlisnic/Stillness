import ExpoModulesCore

/**
 * iOS interface stub matching Android's StillnessMonitorModule.
 *
 * When enabling iOS Screen Time support:
 * 1. Request the `com.apple.developer.family-controls` entitlement in Apple Developer Portal.
 * 2. Import FamilyControls, DeviceActivity, and ManagedSettings here.
 * 3. Add DeviceActivityMonitor + ShieldConfiguration + ShieldAction App Extensions.
 */
public class StillnessMonitorModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StillnessMonitor")

    AsyncFunction("getPermissionStatus") { () -> [String: Any] in
      return [
        "usageAccess": false,
        "overlayPermission": false,
        "notifications": false,
        "batteryUnrestricted": true,
        "deviceManufacturer": "Apple",
        "platformSupported": false
      ]
    }

    AsyncFunction("openUsageAccessSettings") { () in
      // Future: AuthorizationCenter.shared.requestAuthorization(for: .individual)
    }

    AsyncFunction("openOverlaySettings") { () in
      // Handled via ShieldConfiguration extension on iOS
    }

    AsyncFunction("openBatteryOptimizationSettings") { () in
      // Not required on iOS
    }

    AsyncFunction("openAppDetailsSettings") { () in
      // Future: open UIApplication.openSettingsURLString
    }

    AsyncFunction("updateWidgetSnapshot") { (_ reclaimedMinutes: Int, _ trackedMinutes: Int, _ activeMode: String, _ guardActive: Bool) -> Bool in
      return false
    }

    AsyncFunction("requestNotificationPermission") { () -> Bool in
      return false
    }

    AsyncFunction("getInstalledApps") { () -> [[String: Any]] in
      // On iOS, apps are chosen via FamilyActivityPicker (opaque ApplicationTokens)
      return []
    }

    AsyncFunction("getTodayUsageStats") { () -> [[String: Any]] in
      return []
    }

    AsyncFunction("getWeeklyUsageStats") { () -> [String: Any] in
      return [
        "daily": [],
        "hourly": []
      ]
    }

    AsyncFunction("syncMonitorConfig") { (_ configJson: String) -> Bool in
      return true
    }

    AsyncFunction("startMonitoringService") { () -> Bool in
      return false
    }

    AsyncFunction("stopMonitoringService") { () -> Bool in
      return true
    }

    AsyncFunction("isMonitoringRunning") { () -> Bool in
      return false
    }

    AsyncFunction("getTodayUrgesResisted") { () -> Int in
      return 0
    }

    AsyncFunction("previewIntervention") { (_ difficulty: String, _ appName: String, _ quote: String, _ swapIdea: String) in
      // In-app React Native preview handles iOS simulation
    }
  }
}
