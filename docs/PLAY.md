# BulkSift on Google Play

Started 2026-11-29, when the owner said to prepare the Android version. **There
is no Play app record yet.** Creating one, generating an upload key and starting
a closed test are the owner's yes, not a build step - see "What is not done".

Why Play, and why now, is in the studio's private notes (`RLDGames-Ops/CLAUDE.md`), not here.

## What Play asks of this account

The developer account is a personal one, so a new app cannot go to production
until a **closed test has had 12 testers opted in for 14 days in a row**
([Google's page](https://support.google.com/googleplay/android-developer/answer/14151465)).
Internal testing does not count and open testing does not count. Updating the
build inside the closed test does not restart the clock, so the first closed
release should go up as soon as the app is honest, not when it is finished. The
closed track itself stays locked until the app's setup is complete: privacy
policy, ads, app access, content rating, target audience, data safety, and the
store listing. Drafts of all of those are below.

New apps must target **Android 16 (API 36)**
([Google's page](https://support.google.com/googleplay/android-developer/answer/11926878)).
Expo SDK 56 already does: target 36, compile 36, minimum 24 (Android 7).

Every 64-bit native library must be aligned for **16 KB pages**. The CI job
opens the built bundle and reads each library's ELF headers; it fails if one is
not.

**The bundle as CI built it** (run 46250940378, 2026-11-29, version code 147,
upload off): 46 64-bit libraries, all 46 aligned for 16 KB; seven permissions,
the ones in the table below; 150.5 MB for all four ABIs together, which is not
what a phone downloads. Debug-signed, so not uploadable - there is no upload
key yet. The build takes about 26 minutes on a free Linux runner.

## What differs on Android, and where it lives

| | iOS | Android | Where |
|---|---|---|---|
| Recognition core | C++ through a Swift module | the same C++ files through Kotlin + JNI | `apps/mobile/modules/bulksift-detect/android/` |
| Rewarded video | AdMob | **off** - no Android app in AdMob | `src/ads.ts`, `package.json` (`expo.autolinking.android.exclude`) |
| Purchases | RevenueCat + App Store | **off** - no Play app behind RevenueCat | `src/store.ts` |
| Sign-in | Apple, email | email | `src/SettingsScreen.tsx` |
| Terms link | Apple's standard licence | none | `src/Paywall.tsx` |
| "Cancel in..." | App Store settings | Google Play | `src/plans.ts` (`termsLine`) |
| Tracking prompt | ATT | none (no ads) | `src/ads.ts` |

So the Android build today is the scanner, the collection, the sorter, the
daily price refresh and the email sync - with 30 scans a day and **no way past
them**. That is enough for a closed test. It is not a product to launch: the
two "off" rows are its whole income.

### Turning ads on (needs an AdMob Android app)

Three changes that only work together - the comment on `REWARDED_UNIT_ANDROID`
in `src/ads.ts` says why:

1. the rewarded unit id in `src/ads.ts`;
2. `androidAppId` beside `iosAppId` in `app.json`;
3. delete the exclude in `package.json`;
4. take `com.google.android.gms.permission.AD_ID` out of `blockedPermissions`
   in `app.json`, and change the Ads and Data safety answers below.

And one nobody would guess: **the ads library does not compile on Android
as installed.** `react-native-google-mobile-ads` 16.4.0 pulls
`play-services-ads` 25.4.0, which was built with a newer Kotlin than React
Native 0.85's compiler reads ("Module was compiled with an incompatible version
of Kotlin", 19 errors, first build of 2026-11-29). It needs an older
`play-services-ads` pinned or a newer library before step 3 can build.

### Turning purchases on (needs the Play app record first)

Play only lets products be created after a bundle carrying the billing
permission has been uploaded, so the order is forced:

1. app record, first bundle on the internal track;
2. the five products in Play Console - a subscription with a monthly and a
   yearly base plan, and three one-time products - with the **same ids** as
   `CREDIT_PACKS` in `src/store.ts`;
3. a Google Cloud service account with access to the Play app, and its JSON
   key given to RevenueCat (a secret: the owner does this step, it should not
   pass through an agent);
4. a Google Play app in the RevenueCat project, the products attached to the
   `pro` entitlement and the `default` offering as on iOS;
5. its public key in `REVENUECAT_ANDROID_KEY`.

One thing to check when 5 is done, on a device: RevenueCat names a Play
subscription `productId:basePlanId`. `plans.ts` and `subscribe()` match on the
identifier the store returns, and `CREDIT_PACKS` is keyed by plain product ids -
the packs should be fine, the subscription ids have not been seen.

## Permissions

Read out of the merged manifest of a built app, not out of `app.json` - four of
the first build's thirteen were asked for by nobody in this repository:

| Permission | From | Kept? |
|---|---|---|
| CAMERA | the app | yes |
| INTERNET, ACCESS_NETWORK_STATE | React Native | yes |
| VIBRATE | expo-haptics | yes |
| WAKE_LOCK, MODIFY_AUDIO_SETTINGS | expo-audio | yes - normal permissions |
| com.android.vending.BILLING | RevenueCat | yes - Play will not let products be created without it |
| RECORD_AUDIO | expo-audio's default | **removed** (`recordAudioAndroid: false`). The app never records. |
| FOREGROUND_SERVICE, FOREGROUND_SERVICE_MEDIA_PLAYBACK | expo-audio's default | **removed** (`enableBackgroundPlayback: false`). Play asks for a declaration and a demo video for each foreground-service type. |
| SYSTEM_ALERT_WINDOW | the Expo template (dev menu) | **removed** (`blockedPermissions`) |
| com.google.android.gms.permission.AD_ID | RevenueCat's SDK | **removed** (`blockedPermissions`) - while it is there, Play wants an advertising-ID declaration and the Data safety form has to say device IDs are collected. **Unblock it in the release that turns AdMob on**: the ads SDK needs it. |

`app.json` cannot hold a comment, so this table is where the reasons live. The
CI job prints the built bundle's list on every run; read it when a dependency
is added or upgraded.

## Store listing

`tools/play_listing.py` holds the text and checks it: lengths, no price or
promotion words in the short description (Play quietly drops a listing from its
promotional surfaces for "free", "best", or "ads" in either direction), and no
App Store wording. Its "what it costs" paragraph describes the app with ads and
purchases connected - **do not publish it to production before that is true.**

Graphics Play needs that do not exist yet: a 512x512 icon (the 1024 one scales),
a 1024x500 feature graphic, and at least two phone screenshots. The same rule
as the App Store applies: no card art in them.

## Declarations (drafts - answers follow from what the build does)

**Privacy policy:** <https://kaanipek.github.io/bulksift/privacy.html>

**Ads:** the app contains ads - **No** for the build as it is. Change it to Yes
in the same release that turns AdMob on; Play checks the declaration against
the SDKs in the bundle.

**App access:** all functionality is available without special access. The
account is optional and only syncs.

**Content rating:** utility / reference; no user-to-user communication, no
user-generated content shared with others, no violence, no gambling. (Buying
scan credits is not gambling - there is no chance in it.)

**Target audience:** 13 and over. Not designed for children; the privacy policy
says the same.

**Data safety**

| Data | Collected | Shared | Optional | Why |
|---|---|---|---|---|
| Email address | Yes, only with an account | No | Yes | Account management |
| User ID | Yes, only with an account | No | Yes | Account management |
| Other user content (the collection) | Yes, only with an account | No | Yes | App functionality (sync) |
| Photos / camera | **No** - frames are processed in memory on the device | | | |
| Purchase history | No today. **Yes** once RevenueCat is on | No | | App functionality |
| Device or other IDs | No today. **Yes, shared** once AdMob is on (advertising ID) | | | Advertising |

Encrypted in transit: yes. Users can ask for deletion: yes - in the app
(Settings > Account > Delete account), and by email as the privacy policy
says. Play wants the deletion route as a URL that works without the app; the
privacy policy's "Your rights" section is that URL.

**Financial features, health, government, news:** none.

## What is not done

- **No app record, no upload key, no upload.** All three wait for the owner.
  The CI bundle is debug-signed until `ANDROID_KEYSTORE_B64` and the three
  passwords exist as repository secrets; Play refuses a debug-signed bundle.
- **Nobody has held an Android phone running this.** Everything measured so far
  is an emulator: no real lens, no real card, no motor for the haptics, no
  speaker. The camera path in particular has only been seen binding and
  delivering frames.
- **Twelve testers.** LUMEN's closed test drew them from a tester-exchange
  group; the same route is the obvious one.
- **Version name.** The build says 0.1.0 on both platforms; the App Store draft
  says 1.0. Decide once, before either store sees a production release.
