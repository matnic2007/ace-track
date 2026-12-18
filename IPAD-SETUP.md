# Ace Track — iPad setup guide

App address: **https://matnic2007.github.io/ace-track/**

The iPad needs internet only during this setup. After Part 2 it can stay in airplane mode for good.
Patron names and payouts are stored only on the iPad and erased every day at 5:00 AM. Nothing is ever sent anywhere.

---

## Part 1 — Fresh iPad with no Apple ID

**If the iPad has been used before:**

1. **Settings → [your name at the top] → Sign Out.** This removes the old Apple ID and turns off Find My / Activation Lock. If you skip this, the iPad stays tied to that Apple ID even after it's erased.
2. **Settings → General → Transfer or Reset iPad → Erase All Content and Settings.**

**Setting it up (the "Hello" screens):**

1. Pick language and region (Canada).
2. Connect to Wi-Fi. This is needed once to activate the iPad.
3. **Apps & Data:** choose **Don't Transfer Apps & Data** (set up as new).
4. **Apple Account screen:** tap **"Forgot password or don't have an Apple Account?"** → **Set Up Later in Settings** → **Don't Use**. The wording changes a little between iPadOS versions; the goal is to skip signing in.
5. **Passcode:** set a 6-digit iPad passcode and give it only to managers.
6. **Location Services:** Disable. **Siri:** Set Up Later. **Screen Time:** Set Up Later. **Analytics:** Don't Share.

**Before going offline:**

1. **Settings → General → Software Update:** install any update now.
2. **Settings → General → Date & Time:** turn on *Set Automatically* and check the time zone is **Edmonton (Mountain)**. The time matters: the app erases at 5:00 AM and refuses payout times in the future.
3. **Settings → Display & Brightness → Auto-Lock:** set to **Never** if the iPad stays plugged in at the cage.

**What "no Apple ID" means:**

- There's no App Store, so Chrome can't be installed. **Use Safari**; it does the same job.
- There's no iCloud, so nothing is backed up off the iPad. That's good for privacy.
- There's no Find My, so a lost iPad can't be tracked. Keep the passcode on.
- iPadOS updates still work whenever the iPad is online.

---

## Part 2 — Install Ace Track

1. Open **Safari** and go to **https://matnic2007.github.io/ace-track/**
2. Wait until the badge in the top-right corner says **Ready for offline ✓**.
3. Tap the **Share** button (square with an arrow) → **Add to Home Screen** → **Add**.
4. Open **Ace Track from the home screen**, not from Safari. Wait for **Ready for offline ✓** again, because the home-screen app keeps its own copy.
5. **Test it offline:**
   - Turn on **Airplane Mode**, and make sure Wi-Fi and Bluetooth are off.
   - Swipe up to close Ace Track completely, then open it again from the home screen.
   - The badge should say **Offline ✓**. Add a test patron, then remove it (tap the name → Remove patron).

> Records only live inside the home-screen app. Anything typed into Safari's copy is separate, so always use the home-screen icon.

---

## Part 3 — Lock the iPad to Ace Track (Guided Access)

**Turn it on (one time):**

1. **Settings → Accessibility → Guided Access → On.**
2. **Passcode Settings → Set Guided Access Passcode.** Use a different code from the iPad passcode, for managers only. Turn **Face ID / Touch ID** off here if staff shouldn't be able to exit with their face or finger.
3. **Display Auto-Lock** (on the same screen): **Never** if the iPad stays plugged in.

**Start it (each shift, or after a restart):**

1. Open **Ace Track**.
2. **Triple-click the top button** (or the Home button on older iPads).
3. Tap **Options**. Keep **Touch** and **Keyboards** ON (staff need the keyboard to type names). Turn **Volume Buttons** off if you like.
4. Tap **Start**. The iPad now stays in Ace Track and can't leave it.

**To exit:** triple-click the top button → enter the Guided Access passcode → **End**.

> If the iPad restarts or the battery dies, Guided Access turns off. Keep it plugged in, and start Guided Access again at the beginning of each shift.

**Extra lock-down (optional): Screen Time**

**Settings → Screen Time → turn on → Lock Screen Time Settings** (set a manager-only code), then **Content & Privacy Restrictions → On**:

- **App Store, Media & Purchases → Installing Apps:** Don't Allow
- **Allowed Apps:** turn off Camera, FaceTime, Mail and anything else not needed. **Leave Safari on**, because Ace Track runs on it.
- **Passcode Changes** and **Account Changes:** Don't Allow

---

## Part 4 — Updating the app later

1. End Guided Access, turn off Airplane Mode and connect to Wi-Fi.
2. Open Ace Track from the home screen and wait for **Ready for offline ✓**.
3. Close it completely and open it once more, so it runs on the new version.
4. Turn Airplane Mode back on and start Guided Access again.

Today's patrons are not lost during an update. They're only erased at 5:00 AM as usual.

---

## Practice / training — the Ace Practice app

A separate practice app always has 50 made-up patrons to play with:
**https://matnic2007.github.io/ace-track/practice/**

- Open it in Safari on any phone or iPad, then Share → **Add to Home Screen**. It gets its own green **Ace Practice** icon.
- A green **Practice** banner shows across the top, so it can't be mistaken for the real log.
- Its patrons are kept completely apart from the real Ace Track app.
- **Start over** in the banner brings back a fresh set of 50 practice patrons. A fresh set also loads every day after 5:00 AM.
- Don't install Ace Practice on the cage iPad.
