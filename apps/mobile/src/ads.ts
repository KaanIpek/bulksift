/**
 * Rewarded video, and nothing else.
 *
 * There are no banners and no interstitials in this app, and that is a
 * measurement rather than a preference. The scan screen is a phone propped over
 * a table looking at a glossy card, and glare is the single most damaging thing
 * that can happen to a read - worth 210 bits of match quality against 86 for
 * motion blur and 82 for a warm white balance. A bright advert beside the
 * viewfinder would make the product measurably worse at its one job.
 *
 * A rewarded video is different in kind: the user asks for it, it plays full
 * screen while nothing is being scanned, and it is the free way past a limit.
 * It is only ever offered from the paywall.
 *
 * THE ONE THING THAT MUST NOT BE GOT WRONG
 *
 * `EARNED_REWARD` is the only event that means the video was watched. `CLOSED`
 * fires when someone dismisses it after two seconds, and `LOADED` only means it
 * is ready to play. Crediting on either of those turns a limited free tier into
 * an unlimited one, silently, and nobody reports it as a bug.
 */

import { Platform } from 'react-native';

import { adsSdk, trackingSdk } from './native';

/**
 * The AdMob rewarded unit, one per platform - AdMob counts an iOS app and an
 * Android app as two apps, and a unit belongs to exactly one of them.
 *
 * Null until a real unit exists in an AdMob account. Test units are not shipped
 * as a fallback: a build that quietly serves Google's test creative to real
 * users earns nothing and looks broken, and a build that serves nothing at all
 * can at least say so on the paywall.
 *
 * ANDROID IS NULL, AND THREE THINGS HAVE TO CHANGE TOGETHER TO FILL IT IN.
 * The Android half of the SDK reads its app id from the manifest in a content
 * provider, before any JavaScript runs, and throws if it is not there: the app
 * dies on the splash screen. So while there is no Android app in AdMob the
 * library is left out of the Android build altogether
 * (`expo.autolinking.android.exclude` in package.json), and this constant is
 * what stops the code below from reaching for it. To turn ads on for Android:
 * put the unit here, put `androidAppId` beside `iosAppId` in app.json, and
 * delete that exclude. Any one without the other two is either a crash at
 * launch or a button that does nothing.
 *
 * The exclude is in package.json and not in a react-native.config.js because
 * the latter does not work for this library: Expo's autolinking merges
 * `platforms: { android: null }` into the library's own config with a deep
 * merge that treats null as "no keys to copy", so the library stays linked and
 * nothing says so. Measured on SDK 56 - the Gradle log still configured
 * `:react-native-google-mobile-ads`.
 */
const REWARDED_UNIT_IOS: string | null = 'ca-app-pub-8253427588583765/6328673968';
const REWARDED_UNIT_ANDROID: string | null = null;

export const REWARDED_UNIT_ID: string | null =
  Platform.OS === 'android' ? REWARDED_UNIT_ANDROID : REWARDED_UNIT_IOS;

/** How long to wait for a video before giving up and telling the user. */
const LOAD_TIMEOUT_MS = 12_000;

type AdsModule = typeof import('react-native-google-mobile-ads');

let mod: AdsModule | null = null;
let started = false;

/*
 * Required lazily, like the store. A static import pulls a native module into
 * the web bundle and into every Node test that touches this file, and both fail
 * at import time - before any code could decide it was not needed.
 */
function sdk(): AdsModule | null {
  if (mod) return mod;
  if (Platform.OS === 'web' || !REWARDED_UNIT_ID) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
    mod = adsSdk<AdsModule>();
    if (!mod) return null;
    return mod;
  } catch {
    return null;
  }
}

/**
 * Ask for tracking permission, once, before anything can request an ad.
 *
 * Apple requires this of any app that touches the advertising identifier, and
 * the ad SDK touches it during initialisation - so the order matters: prompt
 * first, initialise second. Initialising first collects the identifier before
 * consent, which is the version that gets rejected.
 *
 * The answer is deliberately not checked. Declining is allowed and changes
 * nothing about what the app does: the same ten scans are granted for the same
 * watched video, and the ads are simply less relevant. Rewards that depend on
 * the answer would turn a consent prompt into a paywall, which is both against
 * the rules and a bad trade for a user who just wanted to scan some cards.
 */
async function askTracking(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const tt = trackingSdk<{
    getTrackingPermissionsAsync: () => Promise<{ status: string; canAskAgain: boolean }>;
    requestTrackingPermissionsAsync: () => Promise<{ status: string }>;
  }>();
  if (!tt) return;
  try {
    // Asking again after a decision shows nothing and returns the stored
    // answer, but checking first keeps the prompt out of the launch path for
    // everyone who has already answered.
    const current = await tt.getTrackingPermissionsAsync();
    if (current.status === 'undetermined' && current.canAskAgain) {
      await tt.requestTrackingPermissionsAsync();
    }
  } catch { /* a refused prompt is not a reason to withhold the reward */ }
}

/** Start the ad SDK. Safe to call more than once. */
export async function configure(): Promise<void> {
  const m = sdk();
  if (!m || started) return;
  try {
    await askTracking();
    await m.default().initialize();
    started = true;
  } catch {
    started = false;
  }
}

export function adsAvailable(): boolean {
  return sdk() != null && started;
}

/**
 * Show a rewarded video, and resolve true only if it was genuinely watched.
 *
 * Loads and shows in one call rather than pre-loading: a video is asked for at
 * most five times a day, from a sheet the user opened deliberately, so holding a
 * loaded ad in memory for hours to save two seconds is the wrong trade in an app
 * whose other thread is doing image recognition.
 */
export async function showRewardedAd(): Promise<boolean> {
  const m = sdk();
  if (!m || !started || !REWARDED_UNIT_ID) return false;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (earned: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe.forEach((off) => { try { off(); } catch { /* already gone */ } });
      resolve(earned);
    };

    const timer = setTimeout(() => done(false), LOAD_TIMEOUT_MS);
    const unsubscribe: Array<() => void> = [];

    try {
      const ad = m.RewardedAd.createForAdRequest(REWARDED_UNIT_ID, {
        // Nothing about a collection is used to target an advert.
        requestNonPersonalizedAdsOnly: true,
      });

      unsubscribe.push(
        ad.addAdEventListener(m.RewardedAdEventType.LOADED, () => {
          try { ad.show(); } catch { done(false); }
        }),
      );

      /*
       * The only event that means it was watched. Resolving here rather than on
       * close is the whole point of this file: CLOSED fires just as reliably
       * when a video is dismissed after two seconds.
       */
      unsubscribe.push(
        ad.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => done(true)),
      );

      unsubscribe.push(
        ad.addAdEventListener(m.AdEventType.ERROR, () => done(false)),
      );
      /*
       * Closing without having earned resolves false. It is registered after
       * EARNED_REWARD so that when both fire - which is the normal ending for a
       * video watched to the end - the earned one has already settled it.
       */
      unsubscribe.push(
        ad.addAdEventListener(m.AdEventType.CLOSED, () => done(false)),
      );

      ad.load();
    } catch {
      done(false);
    }
  });
}
