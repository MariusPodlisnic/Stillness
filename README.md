# Stillness

A privacy-first, warm & cozy minimalist mobile app built with **React Native + Expo** to help you step away from endless scrolling, gaming loops, and phone overuse.

## Core Principles

* **Zero Data Collection:** No user accounts, no cloud usage logs, no tracking SDKs. All app limits, streaks, quotes, and schedules stay 100% on-device in local SQLite (`expo-sqlite`).
* **Graduated Difficulty (Easy / Medium / Hard):**
  * **Easy:** Gentle motivational notification + offline swap idea when a limit is hit.
  * **Medium:** Cozy full-screen breathing shield with a 10-second calm pause before a 5-minute snooze unlocks.
  * **Hard (Pro):** Strict full-screen shield returning you to your home screen + rule-edit commitment cooldown.
* **Flexible Customization:** Categories with shared daily pools, per-app budgets, per-category difficulty overrides, time-of-day schedules (e.g., *Evening Wind-Down*), customizable quote tones, and personal offline swap ideas.
* **Zero-Log AI Coach:** Suggests offline leisure activities based on your current mood, free minutes, and local interests—never sees your app list or usage logs. Includes a built-in offline fallback plus a stateless Gemini Cloudflare Worker in `worker/`.

## Architecture

* `src/app/` — Expo Router screens (`onboarding`, `Today`, `Limits`, `Coach`, `Settings`)
* `src/theme/` — Warm & Cozy Minimalist theme system (`Warm Linen`, `Hearth Charcoal`, Pro `Sage Mist` & `Amber Dusk`)
* `src/db/` — Local SQLite schema, migrations, and repositories
* `src/services/` — Rule engine, native bridge, zero-log AI Coach client, Free/Pro entitlement helpers
* `modules/stillness-monitor/` — Custom Expo Native Module:
  * **Android (Kotlin):** `UsageStatsManager` (`queryEvents`), screen-aware Foreground Service, Boot receiver, Easy notifications, and Medium/Hard `StillnessShieldActivity`.
  * **iOS (Swift Stub):** Ready for Apple Screen Time (`FamilyControls`, `DeviceActivity`, `ManagedSettings`).
* `worker/` — Optional stateless Cloudflare Worker proxy for Gemini API.

## Local Development (Android)

```bash
npm install
npx tsc --noEmit
npx expo lint
npx expo run:android
```
