# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).


## [1.4.0] 2026-12-08

### Added
- **New onboarding (1.4):** questions and a personal plan before the paywall, then a first real meal scan against your own budget
  - Flow: welcome, age (under 18 blocked), "Why do you want to lose weight?", sex, main goal, height, weight, goal weight (BMI under 18.5 blocked), realistic-goal check, target date, "What have you tried before?" + "What made you stop?" with a mirror screen ("Nothing yet" skips ahead), obstacles, current steps, where you heard about Kudoo, points explainer, confidence 1–5 and hold-to-commit, plan-building checklist (the account is created meanwhile) and "Your plan is ready" with points/day, steps/day and the estimated goal date
  - Goal view: an animated journey to the goal (drawn line, milestones, goal sign, count-up numbers) and how it works. Pace is about 1 kg (2 lb) a week. "Estimate. Results vary."
  - After the plan: "Try it on your first meal" (scan, sample photo or **Skip**), the meal against today's budget, "Here's your day 1", Apple Health in context and the reminder screen, then the RevenueCat paywall
  - Reminder screen ("We'll check in with you"): animated bell and a timeline that fills with haptics; Today (Free), a check-in two days before the trial ends, the day the trial ends. Without a trial in the offering it offers daily nudges instead. This is the only place the notification prompt is shown
  - Check-in notification two days before the trial ends: "How's it going so far? 💚 / Open Kudoo and snap today's meal. Every day you log brings you closer to your goal." Scheduled when a trial starts, only if notifications are allowed
  - RevenueCat custom variables (`plan_headline` and others) are sent to the paywall; the dashboard is unchanged
  - App Store review prompt on "Your plan is ready" (Apple's own sheet, 2.5 s after the screen opens), like the old paywall's prompt after the spin. It doesn't count towards the in-app prompts (second meal, step goal). Mixpanel: `store_review_requested` with `trigger: "onboarding"`
  - One layout system for every onboarding screen (`onboardingUI`): same padding, 56 pt button, text link, footer, card and hero
- **Personal step goal:** the step answer in onboarding sets `stepGoal` (4,000 / 6,000 / 8,000 / 10,000, default 6,000). The home ring, status text ("Almost there", "Over halfway"), week checks and Progress all use it. The friends streak stays at 5,000
- **Double and triple goal rewards:** the reward screen now also opens at 2× (green, "Double goal reached", "2×") and 3× (gold, "Triple goal reached", "3×") your goal, once per level per day. Bonus laps on the ring are relative to your goal
- Mixpanel: `onboarding_step_viewed` (`step`, `step_index`) on every onboarding screen, `first_day_guide_skipped`, `steps_double_goal_reached`, `steps_triple_goal_reached`. `steps_goal_completed` gets `step_goal`

### Changed
- ATT is asked from the second session after onboarding, not at the splash screen
- The sample photo no longer asks for camera access. Camera permission text: "Kudoo uses your camera to photograph your meals and give you their points."
- The 10,000-step ring pulse is removed (the double-goal reward replaces it); `steps_10k_reached` is still sent once a day
- Weight wheel shows kg labels after switching from lb

### Removed
- Old onboarding slides 2–4, social proof on "Setting things up", the post-paywall profile step for new accounts, the old paywalls (Default, Reminder, spin wheel) and unused paywall copy
- `TRIPLE_STEP_GOAL` (bonus laps now follow the personal goal)

## [1.3.5] 2026-12-04

### Added
- *Build 97:* **"Why 6 points?"** on the first result card in points mode (photo, Describe or barcode). Short one-time explainer: "Points are calories, adjusted for how full a food keeps you. Protein and fiber keep you full, so they cost less. Sugar and fat cost more." plus, when the macros make it clear, one line about this meal (packed with protein / plenty of fiber / big filling portion / low in protein and fiber). "Got it" closes it. Saved on the device when shown (`points_explainer_seen`), so it only comes once. Never shown in kcal mode. Reason logic: `getFoodPointsReason` in `services/dietPoints.tsx`, same satiety scores as `calculateFoodPoints`
- *Build 97:* Onboarding plan summary: "Prefer calories? Switch anytime in Settings." as a small line under the points note
- *Build 97:* Mixpanel: `points_explainer_shown` (`source`: `photo`/`text`/`barcode`, `points`, `has_reason`), `points_explainer_dismissed` (`source`, `points`)
- **Describe**: log a meal by writing what you ate ("2 eggs on toast and a latte"), no calories needed. The scan screen has a switch with the three ways to log, **Photo · Describe · Barcode** (also on the barcode scanner). The AI reads the text and the meal lands on the same result card as a photo scan: portion size, points or kcal, "left today" and "Not quite? Tell Kudoo what it is". If the text isn't food it says so kindly and you can rewrite it. Back on the result card brings the text back for editing
  - Manual entry with calories stays as a small link under Describe: "Know the calories? Enter manually"
  - "Describe it instead" on "Camera shy?" (camera denied) and on "No meal found"
  - The barcode button in the camera's top bar is replaced by the switch
  - Saved meals get `type: "described"`
- Mixpanel: `meal_logged` with `method: "text"` (and `corrected`), `describe_started`, `describe_succeeded` (`text`, `name`, `points`, `calories`, `confidence`, `duration_ms`), `describe_failed` (`reason`: `not_food`/`error`), `log_method_switched` (`from`, `to`). `scan_corrected` gets `method` (`scan`/`text`)

### Changed
- Food AI moved from `gpt-5-nano` to `gpt-5-mini` with `reasoning: { effort: "low" }`, for both photo and text. Better at mixed dishes and portion sizes, and faster. Prompt and call live in `services/foodAnalysis.ts`, shared by photo, text and corrections
- Step ring with bonus laps. 5,000 is still the daily goal: wins, streaks and `completion.steps` are unchanged (`BONUS_STEP_GOAL = 10000`, `TRIPLE_STEP_GOAL = 15000` in `utils/goals.ts`)
  - 0 → 5,000: indigo → lavender. At 5,000 the ring is full, gets a check and says "Goal reached · bonus lap on"
  - 5,000 → 10,000: a second lap in emerald → mint on top, with a soft shadow at the tip so you see it go over itself. The ring shows "7,240 / 10,000"
  - 10,000 → 15,000: the ring is fully green and a third lap in metallic gold starts ("13,500 / 15,000"), with a gold "Double goal" badge
  - 15,000+: the whole ring is gold and the badge says "Triple goal"
- At 10,000 steps: a success haptic and a short pulse of the ring, at most once a day (waits until Home is in focus so it doesn't clash with the 5,000 reward)
- Premium look for the step ring: every lap is an angular gradient, darkest at the start and lightest at the tip (`colors.goals.moveLap`/`bonusLap`/`goldLap`), thicker ring, tinted track, a coloured glow once the goal is reached, gradient check badge and a gradient gold pill. The Eat ring and the friend rings are unchanged
- Mixpanel: `steps_10k_reached` (`steps`, once a day)
- Preferences: "Show food as" with two modes, saved on the device like height/weight units. You pick one or the other, never both:
  - **Points** (default): points only, as before. No kcal text under the points
  - **Calories**: calories only, never points (0 kcal shows as "0 kcal", a meal saved without kcal as "– kcal"; the scanning texts say "calories"). The daily budget is shown in kcal (points budget × 100, which is the target kcal the points are built from): the Eat smart ring ("1,240 left of 1,800 kcal"), "left today" on the results, the Next up card, the "Added" toast and the meal rows.
  - The row says "Points or calories. Prefer calories? Switch here."
  - Build 94 had a third mode, **Both** (points with "≈ 640 kcal" under them). It is removed; anyone who had it saved gets **Points**
- Scanned meals now save `calories` (scaled by the Small/Regular/Large portion) like barcode, manual and recipe entries already did
- Mixpanel: `food_display_mode_changed` with `mode` and `previous_mode` (`points` or `kcal`), people property `food_display_mode`

## [1.3.4] 2026-12-01

### Added
- Give a friend a free month 🎁 (replaces the separate gift view from #15): the Friends screen opens with a green offer card, "Give a friend a free month", your code and "Share invite & free month". The message carries both the friend code and the KUDOOFRIEND link (1 month free on the annual plan for new users). Settings → Friends → "Give a friend a free month 🎁". The home invite card says "Give your friend one month free"; "Invite a friend" opens Friends and "Later" hides the card for three days (like "Save your progress")
- Notification the day after a trial starts, 18:30: "Losing weight is more fun together 💚 / Give a friend their first month free and follow each other's steps 🎁". Sent once; opens Friends (never past the hard paywall)
- Friends: every user can create a friend code (e.g. `EMMA-7K3`) with the name friends see. Share it from the home screen or Settings → Friends (the message includes the KUDOOFRIEND free-month link for people without Kudoo). Entering a code sends a request; the friend taps Accept or Decline. Friends can be removed
- Home screen: a Friends row under the goals with each friend's initial, 👟 steps today (✅ when 5,000 is reached) and 🔥 step streak, plus "You and Sara have both hit 5,000 steps 6 days in a row 🔥". Without friends it shows an invite card ("Invite a friend" / "I have a friend code")
- Friends only see name, today's steps and the step streak, never weight, food or points (enforced by the Firestore rules). Streak = days in a row with at least 5,000 steps, read from Apple Health (so days the app wasn't opened count too). Friends' steps are as of the last time they opened Kudoo ("Updated 14:05")
- Mixpanel: `friend_code_shared`, `friend_request_sent`, `friend_added`, `friends_row_tapped`, `friend_removed`, `friends_card_dismissed`; people properties `friends_count`, `has_friend`, `first_friend_at`; super property `has_friend`. RevenueCat attributes `has_friend`, `friends_count`
- Paywall nudges: the first time the paywall is shown (and notifications are allowed), two local notifications are scheduled: day 1 a reminder that mentions the scanned meal ("Your pasta salad was 6 points 🍽️"), day 4 an offer "Your first month is on us 🎁" that opens Apple's offer code page (code `COMEBACK`, can be changed in `config/app.comebackOfferCode`). Same time of day as the visit, never before 09:00 or after 20:30. Both are removed when the user gets past the paywall (trial or Premium). Scheduled once per install
- Preferences: "Tips & offers" switch. Off removes a scheduled offer right away
- Mixpanel: `paywall_nudges_scheduled`, `notification_opened`, `offer_code_opened`, `notification_settings_changed`, people property `offers_opt_in`
- Send feedback: Settings > Support > "Send feedback" opens a form where you pick Bug, Idea or Other, write a message (10–2000 characters), and can attach a screenshot and an email for a reply. Everything is saved in Firestore `feedback` with app version, build, OS, device model, locale and premium status, `status: "new"`. Screenshots go to Storage `feedback/{id}.jpg`; if the upload fails the message is still sent
- Mixpanel: `feedback_viewed`, `feedback_submitted`

### Changed
- Today's date key is now the local date (was UTC), so meals logged in the evening in the US or after midnight in Europe land on the right day
- Accounts get an owner before the Firestore rules are closed: at startup the app makes sure there is a Firebase session (anonymous if missing) and writes `ownerUid` on accounts whose id is not the uid (old e-mail accounts, Apple-restored accounts). New accounts get `ownerUid` from the start. Mixpanel: `account_owner_claimed`, super properties `account_key` and `account_owner`
- Firestore and Storage rules live in `firebase/` (`firestore.rules`, `storage.rules`), including `feedback` (create only, no read) and friends, with emulator tests (`npm run test:rules`). Not deployed yet
- Daily reminders (12:00, 16:00, 20:00) are only scheduled for users who get past the hard paywall (trial, Premium, grandfathered or paywall off). Users stuck on the paywall no longer get them, and already scheduled ones are removed. Starting a trial schedules them right away; losing Premium removes them
- Removed the unused "Your trial is still free" reminder
- Photo library permission text now covers attaching screenshots

## [1.3.3]

### Added
- Correct a scan: under the meal name on the scan result, "Not quite? Tell Kudoo what it is" opens a text field where you describe what it really is (e.g. "it's garlic sauce, not béarnaise"). The same photo is analysed again with your note and the name, points and "left today" update in place; the portion choice stays. When the AI is unsure (confidence below 0.7) the line reads "Is this right?" instead. If the update fails, the original result stays
- Mixpanel: `scan_correction_opened`, `scan_corrected` (with the note, points before/after and confidence), `scan_correction_failed`, `confidence` on `scan_succeeded`, and `corrected` on `meal_logged` for scans

### Changed
- Dev builds (Metro / `expo run:ios`) never show the hard paywall. Set `EXPO_PUBLIC_DEV_PAYWALL=1` to test it in dev. Release builds are unchanged

## [1.3.2]

### Added
- Barcode scanner: scan a product's barcode (EAN-13, EAN-8, UPC-A, UPC-E) and log it as a meal. Opened from the barcode icon in the food camera and next to the camera icon in the food list. Products are looked up in Open Food Facts and points are calculated with the same formula as scanned meals, for the chosen amount (one serving, 100 g, the whole pack or your own grams). "Type the number" works when the camera can't read the code, and unknown products lead to the photo scanner or manual entry
- Mixpanel: `barcode_scan_started`, `barcode_scan_succeeded`, `barcode_product_not_found`, `barcode_scan_failed`, and `meal_logged` with `method: "barcode"` and `portion`
- `steps_first_detected` and `steps_goal_completed` now carry `steps` (the step count at that moment), so Mixpanel can show how many steps users have taken. `steps_ring_viewed` already did
- `app_opened` now carries `steps` (today's step count when the app opens). On a cold start it waits up to 1.5 s for HealthKit to answer, so the event can arrive slightly later; users with no steps or no permission send `steps: 0`
- TikTok now gets a `PURCHASE` event (value, currency and product id) for paid purchases without a free trial, from both the RevenueCat paywall and the custom purchase flow. Trial purchases still only send `StartTrial`, so a purchase is never counted twice. Nothing is sent if the price or currency is missing
- TikTok now gets a `CHECK_OUT` event the first time a user reaches the paywall (once per install), so campaigns can optimise on paywall reach before there are enough purchases. Meta already got `ViewContent` at the same moment

## [1.3.0]

### Changed
- New onboarding order (`flow_version` `onb_v5_scan_first`): the whole profile form (age, gender, height, weight, goal weight, where you heard about Kudoo) now comes after the paywall. The anonymous account is created straight after the intro slides, then the day 1 guide (steps, scan a meal) and the paywall, then the profile questions and the plan summary. The under-18 block is therefore also after the paywall
- Accounts created in the new order have `profilePending: true` until the profile is answered, with default values for age, gender, height and weight in the meantime. If the app is closed before that, the questions are shown on next start
- "Already have an account? Sign in" moved to the intro slides (the Start screen no longer exists in the new order)

### Removed
- "Skip for now" on the day 1 guide. It sent most new users straight to the paywall without scanning

### Added
- Social proof on the account setup screen (the loading view after the intro slides): 4.9 rating, "Trusted by people like you", a testimonial card, and "Setting things up…" underneath. Shown for at least 4.5 s even if the account is created faster. Testimonial lives in `constants/socialProof.ts`
- "Where did you hear about Kudoo?" moved from the last profile step to its own screen (`AcquisitionSourceScreen`) between the day 1 dashboard and the paywall, so non-buyers answer too. The profile is now five steps (the last button reads "Build my plan"); `profile_details_completed` no longer carries `acquisition_source`. Source ids moved to `constants/acquisition.ts`
- Age question now has an "Under 18" option instead of the "I'm under 18" block link, so under-18 users continue into the app (age group `under-18`, birth year set to 16 years ago). For them the daily points budget is calculated at maintenance, with no calorie deficit (`calculatePoints`). The stop screen only remains for devices that were already blocked
- Profile steps no longer require interaction: Continue is active on height and weight too (defaults 175 cm / 100 kg are accepted as they are), matching gender and goal weight
- Day 1 dashboard (`FirstDayDashboardScreen`) between the first logged meal and the paywall: confirmation, the meal and its points, steps ring if step counting is on, and a "Start my journey" button that continues to the paywall. Confetti, a success haptic and the App Store review prompt (`day1_dashboard` trigger, after 2.8 s) on arrival. A note that height, weight and age come next so the points fit, and the meal points are labelled "estimate". Sent as `day1_dashboard_viewed` and `day1_dashboard_cta_tapped`. The guide-finish logic moved to `services/finishFirstDayGuide.ts`
- Steps ring on the day 1 guide: after "Turn on step counting" the mascot is replaced in place by a ring showing today's steps toward 5,000, then Continue to the scan. Sent as `steps_ring_viewed` with `steps`
- "No food nearby? Pick a sample photo" on the day 1 guide and its camera screen. Opens a picker with four photos (pizza, chocolate, donut, salad, stock photos from Pexels in `assets/samples/`) and runs the normal scan on the one you pick. Sent as `scan_sample_used` with `sample`
- `phase` (`post_paywall`) on `profile_details_step_viewed`

## [1.2.1]

### Added
- Last profile step asks "Where did you hear about Kudoo?" (TikTok, App Store search, Instagram, A friend, Other, or Skip). One tap moves on; the answer is saved on the account as `acquisitionSource` and sent to Mixpanel as `acquisition_source_answered` and the people property `acquisition_source`

### Changed
- The goal weight step now says "Continue"; the progress bar is spread over six steps

### Fixed
- Logged-in users no longer see the onboarding when they open the app. The splash screen now stays until the account check is done, instead of closing after a fixed 2 seconds, so they can't create a new empty account by tapping Start
- Faster startup: RevenueCat no longer runs before the account check, its calls have time limits, and the user document and today's meals are read in parallel

## [1.2.0]

### Added
- Hard paywall built in RevenueCat ("Kudoo Premium v1"), shown after the first scanned meal or when "Skip for now" is tapped on the day 1 guide, and when a non-premium user opens the app
- Remote switch in Firestore `config/app`: `hardPaywall: true` turns the paywall on, `hardPaywallGrandfatherBefore` (a date) lets accounts created before it keep free access. Without them the app stays free
- Premium status from the RevenueCat entitlement `Kudoo Premium` (`usePremiumStore`, `services/premiumSync.ts`); RevenueCat is linked to the Firebase account at sign-up and when an account is restored
- Paywall gate logic in `services/paywallGate.ts` with unit tests (`npm test`)
- Tracking: `paywall_viewed`, `paywall_cta_tapped`, `paywall_purchase_succeeded`/`paywall_purchase_cancelled`/`paywall_purchase_failed` and `paywall_restore_tapped` now carry `placement` (`after_first_scan`, `after_skip`, `app_open`, `expired`) and `variant`

### Changed
- `PaywallScreen` shows the RevenueCat paywall (`RevenueCatUI.Paywall`) instead of the hand-built one, and has no way to dismiss it without a subscription
- RevenueCat is initialised at startup on iOS
- `flow_version` is `onb_v4_hard_paywall`
- `docs/tracking-plan.md` describes the paywall switch, placements and events

## [1.1.5]

### Added
- Accounts start anonymously: "Start" creates an anonymous Firebase account, so the app no longer requires Apple sign-in to get going. Sessions persist in AsyncStorage
- "Save your progress" card on Home (after the first meal or on day 2) links Apple to the anonymous account without moving any data; "Later" hides it for three days. "Already have an account? Sign in" restores an existing account after a reinstall
- New day 1 guide after sign-up: turn on step counting (Apple Health), then try logging a meal. "Not now" and "Skip for now" are always available
- Manual food entry screen (name, calories, optional protein/fiber/weight, portion size), reachable from the scan result screen
- Scan demo on the first onboarding slide
- Progress bar with endowed progress (starts at 25 %) on the profile steps
- Plan summary and account creation on one screen, with a larger mascot
- Offline screen with "Try again" when the user document can't be read at startup
- Tracking: `meal_logged` (with `method`, `points`, `meal_slot`, `is_first_meal`), `first_meal_logged`, `scan_started`/`scan_succeeded`/`scan_failed`, `camera_permission_result`, `notification_permission_result`, `health_permission_prompted`, `steps_first_detected`, `returned_after_signup`, `start_tapped`, `save_progress_viewed`/`save_progress_dismissed`, `account_linked` and `account_deleted`
- Super properties on every event: `platform`, `app_version`, `flow_version`, `account_type`, `device_region`, `is_internal`, `signup_date`, `days_since_signup`
- `trackMilestone` sends first meal, day 2 return and Apple link to Mixpanel, TikTok and Meta from one place; TikTok users are identified with their uid
- `docs/tracking-plan.md` documents definitions, events, properties and the TikTok/Meta mapping
- App Store review prompt from day 1, after the second logged meal or the first time the steps goal is reached (`services/storeReview.ts`). At most 3 asks, at least 60 days apart; logged as `store_review_requested` with `trigger` and `ask_count`

### Changed
- The app is free: the paywall and RevenueCat initialisation are gone
- Onboarding shortened: removed "How it works", the social proof screen and the separate plan screen
- Profile details: age is chosen from four groups (18-29, 30-44, 45-59, 60+) and `age_group` is stored in Mixpanel; age, gender and height use the same card design; the age and gender steps move on with one tap, without Continue
- Wheel pickers use the green selection band from the app
- Settings: the Profile row is removed and the section is called "Preferences"
- One green everywhere (`#16B97B`)
- Mixpanel is initialised before the first events are sent, and dev builds no longer send to the production project (set `EXPO_PUBLIC_MIXPANEL_DEV_TOKEN` to test)
- Mixpanel people properties and `profile_details_completed` use `goal_type` and `weight_goal_band` instead of exact weight and height
- `profile_details_step_viewed` includes `step_index`, `total_steps` and `ms_since_previous_step`
- Camera, step and notification prompts now log their results
- The camera view no longer has an "Add manually" button; manual entry is still offered after a failed scan

### Fixed
- The primary button keeps its size while loading
- "Delete account" now removes the Firestore data for older accounts without a saved session and only reports success if it worked
- A network error at startup no longer logs the user out and sends them back to onboarding
- Signing in after a failed restore no longer reuses the Apple session for a new anonymous account

### Removed
- Paywall, "How it works" and social proof routes and their analytics events from the active flow (paywall screens remain in the code but are unused)

## [1.1.4]

### Added
- Units follow the device region: US devices default to ft/lb, everyone else to cm/kg (a saved choice still wins)
- Local StoreKit configuration (`Kudoo.storekit`) for testing purchases in the simulator

### Fixed
- Cancelling Apple's purchase dialog is no longer logged as a failed purchase and no longer shows a "Purchase failed" alert
- Double taps on the paywall button can no longer start several purchase attempts; the button is disabled while a purchase is in progress
- The paywall reloads products if they failed to load at app start and shows a clear error if the subscription is unavailable
- `paywall_purchase_succeeded` is now only logged when the premium entitlement is active, and includes `is_trial`; TikTok `START_TRIAL` is only sent for real trials
- Startup no longer skips Mixpanel initialisation if RevenueCat offerings fail to load

### Changed
- Restored the annual paywall design from 1.1.3 (the monthly/weekly paywall from 1.1.2 is removed)
- Purchase analytics: new `paywall_purchase_cancelled` event; failed events now include `error_code`, `error_message`, `product_id`, `offering_id` and `cancelled`
- Users are now identified with the same ID (email) in Mixpanel and RevenueCat (`identify` / `logIn`) after registration and on app start
- New app icon
- Redesigned the social proof screen: "Real results" badge, highlighted key phrases in testimonials and staggered card animations; testimonial weights are shown in kg outside the US
- Profile details: the Continue button is enabled only after the user has interacted with the step (gender and goal weight excepted), start weight defaults to 100 and goal weight follows it at 10 kg less until changed

### Removed
- Debug logging of paywall products

[1.1.2]

Added

* Added two daily goals: Eat Smart and Move Daily
* Added a celebration screen when users reach their daily step goal
* Added daily goal indicators to track food points and step progress
* Added weekly check-ins to encourage consistent weight tracking
* Added two subscription options to the paywall: Monthly Premium with a 7-day free trial and Weekly Premium without a trial
* Added support for multiple monthly subscription prices for RevenueCat experiments

Changed

* Redesigned the home screen to focus on two simple daily goals
* Improved food scanning results with clearer points and remaining daily budget
* Updated step progress to display actual steps taken instead of steps remaining
* Redesigned the Progress screen with clearer goal statistics and weight tracking
* Improved the weight logging button and moved it to the Weekly Check-in section
* Updated onboarding to introduce the new two-goal system
* Updated onboarding illustrations and text to focus on food and movement
* Updated daily notification content to focus on meal logging and walking
* Improved overall UI consistency, spacing, and navigation

Removed

* Removed water tracking as a daily goal
* Removed water-related instructions and references from onboarding

## [1.1.1]

### Added
- Blocked account creation for users under 18 and lock the app after they confirm their age
- Added more analytics events during onboarding
- Added spinning wheel to paywall
- Added social proof to paywall
- First-day guide after the paywall: scan a meal, connect Apple Health, log a glass, then start the day
- Mixpanel events for the first-day guide: viewed, slide viewed, and completed

### Changed
- Updated event names to mixpanel
- Changed tiktok-event from TikTokEventName.SUBSCRIBE to TikTokEventName.START_TRAIL
- Changed Kudoos design
- Removed the home-screen first-time guide, including the 9/10 water shortcut and the review prompt on the first glass

## [1.1.0] 2026-09-03

### Added
- Tracking to mixpanel when scanning food
- Added dynamic prices at paywall
- You can now use cm, m, pounds, and kg when entering measurements

### Changed
- Enhanced the UI/UX for the AI-based food scanning feature
- Renamed the app as displayed in the App Store
- Updated the app subtitle
- Improved the design and flow of the paywall
- Made scanned meals use shorter, more casual names instead of listing every ingredient
- Changed paywall
- Enchanced the UI/UX on onboarding
- Changed meta-project

# Fixed
- Fixed bug with opacity att scanview

## [1.0.11] - 2026-08-17

### Added
- Introduced an AI-powered feature that lets you scan food to identify meals and calculate points

### Changed
- Reworked the paywall

## [1.0.10] - 2026-07-20

### Changed
- Reworked the paywall and changed price for annual

## [1.0.10] - 2026-06-17

### Changed

- Changed price in paywall

## [1.0.9] - 2026-06-15

### Added
- Track registration to tiktok-sdk


## [1.0.8] - 2026-06-08

### Added
- Integrated tiktok-sdk

### Changed
- Subscription period switched from yearly to monthly
- Updated the weekly subscription price

### Fixed
- Resolved an issue where users were not redirected to the paywall when restarting the app

## [1.0.7] - 2026-05-30

### Added
• Improved onboarding experience to better explain how Kudoo works
• Added a guided first-day experience to help you get started and build momentum
• Improved habit setup and activation flow
• Added App Tracking Transparency support for a better advertising and attribution experience
• Various UX improvements and bug fixes

## [1.0.6] - 2026-05-24

### Added
- First-time users now start with 9/10 water glasses completed to create an instant win experience
- Added App Store review prompt after first completed goal to capture positive early experiences
- Added app_opened-event to mixpanel

### Changed
- Reduced default daily step goal from 10,000 to 5,000 steps to create more achievable daily goals
- Changed to AsyncStorage.clear() in settings instead of removeItem("user")
- Updated onboarding copy to better explain how recipes and points work


## [1.0.5] - 2026-05-20

### Changed
- Improved onboarding flow for US users by switching weight and height inputs to imperial units (lb/ft)
- Moved HealthKit permission request until after premium purchase to reduce onboarding friction

## [1.0.4] - 2026-05-18

### Fixed
Annual now signals meta Subscribe

## [1.0.3] - 2026-05-14

### Added
Log event "app_installed" to Mixpanel upon app installation

### Fixed
RevenueCat user data is now updated each time the app is opened

### Changed
Notifications are now scheduled for the next 3 days only when the app becomes active
Gender selection options have been updated to remove "other"



