package expo.modules.stillnessmonitor

import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.CountDownTimer
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

class StillnessShieldActivity : Activity() {

  companion object {
    const val EXTRA_DIFFICULTY = "extra_difficulty"
    const val EXTRA_APP_NAME = "extra_app_name"
    const val EXTRA_PACKAGE_NAME = "extra_package_name"
    const val EXTRA_QUOTE = "extra_quote"
    const val EXTRA_SWAP = "extra_swap"
    const val EXTRA_MODE = "extra_mode"
    const val EXTRA_SUBTITLE = "extra_subtitle"
    const val EXTRA_USED_MINUTES = "extra_used_minutes"
    const val EXTRA_IS_PREVIEW = "extra_is_preview"
  }

  private var snoozeTimer: CountDownTimer? = null
  private var breathAnimator: AnimatorSet? = null
  private var difficulty: String = "medium"
  private var mode: String = "limit"
  private var targetPackage: String = ""
  private var isPreview: Boolean = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    difficulty = intent.getStringExtra(EXTRA_DIFFICULTY) ?: "medium"
    mode = intent.getStringExtra(EXTRA_MODE) ?: "limit"
    val appName = intent.getStringExtra(EXTRA_APP_NAME) ?: "App"
    targetPackage = intent.getStringExtra(EXTRA_PACKAGE_NAME) ?: ""
    val quote = intent.getStringExtra(EXTRA_QUOTE)
      ?: "Your attention is your warmest gift. Save a little for real life."
    val swapIdea = intent.getStringExtra(EXTRA_SWAP)
      ?: "Step away for a glass of water and 5 slow breaths."
    val subtitleOverride = intent.getStringExtra(EXTRA_SUBTITLE)
    val usedMinutesToday = intent.getIntExtra(EXTRA_USED_MINUTES, -1)
    isPreview = intent.getBooleanExtra(EXTRA_IS_PREVIEW, false)

    val themeObj = loadThemeFromConfig()
    val linenBg = parseHex(themeObj?.optString("background"), "#F6F1E9")
    val cardBg = parseHex(themeObj?.optString("surface"), "#FCF9F4")
    val cardBorder = parseHex(themeObj?.optString("border"), "#E5DCCD")
    val inkText = parseHex(themeObj?.optString("text"), "#2F2A25")
    val mutedText = parseHex(themeObj?.optString("textMuted"), "#6E655D")
    val sagePrimary = parseHex(themeObj?.optString("primary"), "#567461")
    val sageSoft = parseHex(themeObj?.optString("primarySoft"), "#E3ECE6")
    val primaryText = parseHex(themeObj?.optString("primaryText"), "#FCF9F4")
    val subtleBg = parseHex(themeObj?.optString("surfaceSubtle"), "#EFE8DC")

    @Suppress("DEPRECATION")
    window.statusBarColor = linenBg
    @Suppress("DEPRECATION")
    window.navigationBarColor = linenBg

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(linenBg)
      setPadding(dp(26), dp(40), dp(26), dp(36))
    }

    val badge = TextView(this).apply {
      text = when {
        mode == "launch_pause" -> "STILLNESS · MINDFUL LAUNCH"
        mode == "focus" -> "STILLNESS · FOCUS SESSION"
        difficulty == "hard" -> "STILLNESS · HARD MODE"
        else -> "STILLNESS · MINDFUL PAUSE"
      }
      setTextColor(sagePrimary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
      typeface = Typeface.DEFAULT_BOLD
      setPadding(dp(14), dp(6), dp(14), dp(6))
      background = roundedRect(sageSoft, dp(99), 0, Color.TRANSPARENT)
    }
    root.addView(badge, wrapCentered(bottomMargin = dp(20)))

    // Gentle native pulsing breathing orb
    val orbContainer = FrameLayout(this).apply {
      layoutParams = LinearLayout.LayoutParams(dp(116), dp(116)).apply {
        gravity = Gravity.CENTER_HORIZONTAL
        bottomMargin = dp(18)
      }
    }
    val haloView = View(this).apply {
      background = ovalDrawable(sageSoft, 0, Color.TRANSPARENT)
    }
    val innerOrb = TextView(this).apply {
      text = "Breathe"
      gravity = Gravity.CENTER
      setTextColor(sagePrimary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.DEFAULT_BOLD
      background = ovalDrawable(cardBg, dp(2), sagePrimary)
    }
    orbContainer.addView(
      haloView,
      FrameLayout.LayoutParams(dp(106), dp(106), Gravity.CENTER)
    )
    orbContainer.addView(
      innerOrb,
      FrameLayout.LayoutParams(dp(82), dp(82), Gravity.CENTER)
    )
    root.addView(orbContainer)
    startBreathingAnimation(haloView)

    val title = TextView(this).apply {
      text = when (mode) {
        "launch_pause" -> "Opening $appName"
        "focus" -> "Stay in your focus"
        else -> "$appName limit reached"
      }
      setTextColor(inkText)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
    }
    root.addView(title, wrapCentered(bottomMargin = dp(6)))

    val contextLine = buildString {
      if (subtitleOverride != null) {
        append(subtitleOverride)
      }
      if (usedMinutesToday > 0) {
        if (isNotEmpty()) append("\n")
        append("You’ve spent ${formatMinutes(usedMinutesToday)} in $appName today")
      }
    }
    if (contextLine.isNotEmpty()) {
      val subView = TextView(this).apply {
        text = contextLine
        setTextColor(mutedText)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
        gravity = Gravity.CENTER
        setLineSpacing(dp(3).toFloat(), 1.0f)
      }
      root.addView(subView, wrapCentered(bottomMargin = dp(18)))
    }

    val quoteView = TextView(this).apply {
      text = "“$quote”"
      setTextColor(inkText)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
      gravity = Gravity.CENTER
      setLineSpacing(dp(5).toFloat(), 1.0f)
    }
    root.addView(quoteView, matchWrap(bottomMargin = dp(22)))

    val swapCard = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = roundedRect(cardBg, dp(18), dp(1), cardBorder)
      setPadding(dp(18), dp(16), dp(18), dp(16))
    }
    val swapHeader = TextView(this).apply {
      text = "INSTEAD OF SCROLLING"
      setTextColor(sagePrimary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
      typeface = Typeface.DEFAULT_BOLD
    }
    val swapBody = TextView(this).apply {
      text = swapIdea
      setTextColor(inkText)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
      setPadding(0, dp(6), 0, 0)
    }
    swapCard.addView(swapHeader)
    swapCard.addView(swapBody)
    root.addView(swapCard, matchWrap(bottomMargin = dp(24)))

    val closeButton = Button(this).apply {
      text = if (isPreview) "Return to Stillness" else "Return to Calm (Home)"
      isAllCaps = false
      setTextColor(primaryText)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f)
      typeface = Typeface.DEFAULT_BOLD
      background = roundedRect(sagePrimary, dp(16), 0, Color.TRANSPARENT)
      setPadding(dp(20), dp(15), dp(20), dp(15))
      setOnClickListener {
        if (isPreview) {
          finish()
        } else {
          StillnessUsageTracker.recordUrgeResisted(this@StillnessShieldActivity)
          goHome()
        }
      }
    }
    root.addView(closeButton, matchWrap(bottomMargin = dp(10)))

    // 1-Tap Deep Link directly into Stillness Coach Offline Swapper
    val coachButton = Button(this).apply {
      text = "Need an Offline Idea? Open Coach"
      isAllCaps = false
      setTextColor(sagePrimary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
      typeface = Typeface.DEFAULT_BOLD
      background = roundedRect(sageSoft, dp(16), 0, Color.TRANSPARENT)
      setPadding(dp(18), dp(12), dp(18), dp(12))
      setOnClickListener {
        if (!isPreview) {
          StillnessUsageTracker.recordUrgeResisted(this@StillnessShieldActivity)
        }
        openStillnessCoach()
      }
    }
    root.addView(coachButton, matchWrap(bottomMargin = dp(10)))

    if (mode == "launch_pause") {
      val continueBtn = Button(this).apply {
        text = "Take one calm breath... (5s)"
        isAllCaps = false
        isEnabled = false
        alpha = 0.55f
        setTextColor(inkText)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
        background = roundedRect(subtleBg, dp(16), 0, Color.TRANSPARENT)
        setPadding(dp(18), dp(13), dp(18), dp(13))
        setOnClickListener {
          if (targetPackage.isNotEmpty()) {
            StillnessUsageTracker.grantMindfulPass(targetPackage, 10)
          }
          finish()
        }
      }
      root.addView(continueBtn, matchWrap(bottomMargin = 0))

      snoozeTimer = object : CountDownTimer(5_000L, 1_000L) {
        override fun onTick(millisUntilFinished: Long) {
          val sec = (millisUntilFinished / 1000L) + 1
          continueBtn.text = "Take one calm breath... (${sec}s)"
          innerOrb.text = "${sec}s"
        }

        override fun onFinish() {
          continueBtn.isEnabled = true
          continueBtn.alpha = 1.0f
          continueBtn.text = "Continue Mindfully (10m pass)"
          innerOrb.text = "Ready"
        }
      }.start()
    } else if (difficulty == "medium" && mode != "focus") {
      val snoozeBtn = Button(this).apply {
        text = "Breathe for 10s to unlock 5m snooze..."
        isAllCaps = false
        isEnabled = false
        alpha = 0.55f
        setTextColor(inkText)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
        background = roundedRect(subtleBg, dp(16), 0, Color.TRANSPARENT)
        setPadding(dp(18), dp(13), dp(18), dp(13))
        setOnClickListener {
          if (targetPackage.isNotEmpty()) {
            StillnessUsageTracker.grantSnooze(targetPackage, 5)
          }
          finish()
        }
      }
      root.addView(snoozeBtn, matchWrap(bottomMargin = 0))

      snoozeTimer = object : CountDownTimer(10_000L, 1_000L) {
        override fun onTick(millisUntilFinished: Long) {
          val sec = (millisUntilFinished / 1000L) + 1
          snoozeBtn.text = "Take a slow breath... (${sec}s)"
          innerOrb.text = "${sec}s"
        }

        override fun onFinish() {
          snoozeBtn.isEnabled = true
          snoozeBtn.alpha = 1.0f
          snoozeBtn.text = "Allow 5 More Minutes"
          innerOrb.text = "Breathe"
        }
      }.start()
    } else {
      val hardNote = TextView(this).apply {
        text = if (mode == "focus") {
          "Your Focus Session is shielding distractions right now."
        } else {
          "Hard Mode is protecting your focus right now."
        }
        setTextColor(mutedText)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
        gravity = Gravity.CENTER
      }
      root.addView(hardNote, matchWrap(bottomMargin = 0))
    }

    setContentView(root)
  }

  private fun startBreathingAnimation(target: View) {
    val scaleX = ObjectAnimator.ofFloat(target, View.SCALE_X, 0.88f, 1.12f).apply {
      duration = 3200L
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
      interpolator = AccelerateDecelerateInterpolator()
    }
    val scaleY = ObjectAnimator.ofFloat(target, View.SCALE_Y, 0.88f, 1.12f).apply {
      duration = 3200L
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
      interpolator = AccelerateDecelerateInterpolator()
    }
    val alpha = ObjectAnimator.ofFloat(target, View.ALPHA, 0.45f, 0.95f).apply {
      duration = 3200L
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
      interpolator = AccelerateDecelerateInterpolator()
    }
    breathAnimator = AnimatorSet().apply {
      playTogether(scaleX, scaleY, alpha)
      start()
    }
  }

  private fun openStillnessCoach() {
    try {
      val deepLink = Intent(Intent.ACTION_VIEW, Uri.parse("stillness://coach")).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      startActivity(deepLink)
    } catch (_: Throwable) {
      val launch = packageManager.getLaunchIntentForPackage(packageName)
      if (launch != null) {
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(launch)
      }
    }
    finish()
  }

  private fun formatMinutes(mins: Int): String {
    if (mins < 60) return "${mins}m"
    val h = mins / 60
    val m = mins % 60
    return if (m == 0) "${h}h" else "${h}h ${m}m"
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    if (isPreview) {
      super.onBackPressed()
    } else {
      StillnessUsageTracker.recordUrgeResisted(this)
      goHome()
    }
  }

  override fun onDestroy() {
    snoozeTimer?.cancel()
    breathAnimator?.cancel()
    super.onDestroy()
  }

  private fun loadThemeFromConfig(): JSONObject? {
    val raw = StillnessUsageTracker.loadConfigJson(this) ?: return null
    return try {
      JSONObject(raw).optJSONObject("theme")
    } catch (_: Throwable) {
      null
    }
  }

  private fun parseHex(value: String?, fallback: String): Int {
    if (value.isNullOrBlank()) return Color.parseColor(fallback)
    return try {
      Color.parseColor(value)
    } catch (_: Throwable) {
      Color.parseColor(fallback)
    }
  }

  private fun goHome() {
    val homeIntent = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    startActivity(homeIntent)
    finish()
  }

  private fun dp(value: Int): Int {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value.toFloat(),
      resources.displayMetrics
    ).toInt()
  }

  private fun roundedRect(fill: Int, radiusPx: Int, strokePx: Int, strokeColor: Int): GradientDrawable {
    return GradientDrawable().apply {
      setColor(fill)
      cornerRadius = radiusPx.toFloat()
      if (strokePx > 0) setStroke(strokePx, strokeColor)
    }
  }

  private fun ovalDrawable(fill: Int, strokePx: Int, strokeColor: Int): GradientDrawable {
    return GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(fill)
      if (strokePx > 0) setStroke(strokePx, strokeColor)
    }
  }

  private fun wrapCentered(bottomMargin: Int): LinearLayout.LayoutParams {
    return LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      gravity = Gravity.CENTER_HORIZONTAL
      this.bottomMargin = bottomMargin
    }
  }

  private fun matchWrap(bottomMargin: Int): LinearLayout.LayoutParams {
    return LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      this.bottomMargin = bottomMargin
    }
  }
}
