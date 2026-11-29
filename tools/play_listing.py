"""BulkSift Google Play listing, one place. `py -3 tools/play_listing.py` checks lengths and banned words.

A DRAFT. Nothing here has been entered in Play Console: on 2026-11-29 there is no Play app record for
BulkSift at all. It is the App Store text (tools/store_listing.py) with what differs on Play changed,
and each difference is a rule that was learned the expensive way on another app of this account:

- The SHORT description may not carry price or promotion words - "free", "best", "#1", and "ads" in
  EITHER direction ("no ads" counts). Nothing is rejected; the listing just silently stops being
  eligible for Play's promotional surfaces. The check below fails the script on any of them.
- Play has no keyword field. What the App Store draft carries in KEYWORDS has to be in the sentences.
- No Apple licence link, and no "Sign in with Apple".

WHAT_IT_COSTS IS NOT TRUE OF THE ANDROID BUILD YET. On 2026-11-29 the Android build has neither ads
nor purchases: there is no AdMob Android app and no Play billing behind RevenueCat, so the app offers
its daily scans and nothing else (apps/mobile/src/ads.ts, store.ts). The paragraph describes the app
this listing is meant to launch with. Do not publish the listing to production while it is false -
either connect both first, or cut the paragraph down to the daily scans.
"""
import re
import sys

TITLE = "BulkSift: TCG Card Scanner"
SHORT = "Scan a box of old trading cards and hear which ones are worth pulling out."

WHAT_IT_COSTS = """WHAT IT COSTS
Scanning is included every day up to a daily limit, and a short video adds more. Pro removes the limit and adds extra collections and CSV export. Scan credits can also be bought once, with no subscription, and they never expire."""

FULL = f"""Found a box of old cards? BulkSift scans them as fast as you can pass them under your phone, prices each one, and tells you by sound which are worth pulling out.

Prop the phone over the table. There is no shutter button and no waiting between cards: each one is recognised as it goes by, priced, and added to your list. A box that takes an evening to look up card by card takes a few minutes.

OLD BOXES ARE WHERE THE MONEY IS
A box of this year's commons has very little in it to find. A childhood binder, a collection you bought, a shop's back stock are different: in older sets even plain commons and uncommons are often worth real money, and the older the set, the more of them are. Over 25,000 English-language cards are built in, from the first sets of 1999 to current ones.

SORT BY EAR
Turn on Sort by value and set two price lines. Every card then lands in one of three piles, and each pile has its own sound:
- a low tick: bulk, keep it moving
- a bell: worth keeping
- a rising chime and a buzz in your hand: pull this one out
You never have to look at the screen. The camera cannot tell a foil or a reverse holo from the plain printing, so each card is sorted as its most valuable printing: a holo is not waved through as bulk. The one exception is a 1st Edition stamp: those cards sound like their Unlimited twin and are marked in your list, so you can check them for a stamp afterwards. In an older box more cards clear the line, so set the pull line higher. Your total counts each card at its plain printing until you say otherwise.

RECOGNITION THAT RUNS ON YOUR PHONE
Cards are identified on the device itself. No photo is uploaded and nothing waits on a server, so scanning works with no signal at all: at a card show, in a basement, at the back of a shop.

PRICES YOU CAN CHECK
Every card carries US market prices, refreshed daily. A refresh also re-prices what you scanned last week, so a collection total is a number you can act on.

BUILT FOR PILES, NOT FOR SINGLES
- Every scan lands in a feed you can correct: delete a row, or swap it for the next-closest match in one tap
- Search the full catalogue and add anything by hand
- A want list, and a value history for your collection
- With Pro: several collections, so bulk, keepers and trade stock stay apart, and CSV export

{WHAT_IT_COSTS}

BulkSift is an independent app. It is not affiliated with, endorsed by, or sponsored by Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, or Wizards of the Coast. Card names and trademarks belong to their owners. Prices are estimates gathered from public sources and are not offers to buy or sell.

Privacy Policy: https://kaanipek.github.io/bulksift/privacy.html"""

LIMITS = {'TITLE': 30, 'SHORT': 80, 'FULL': 4000}
# Play's "keywords that indicate price or promotion", as far as this account has met them.
BANNED_IN_SHORT = r"\b(free|sale|discount|best|#1|no\.? ?1|top|download now|ads?|ad-free|cheap|deal|offer|new)\b"
# Things that are only true on the other store.
WRONG_STORE = r"App Store|Apple|iPhone|iOS|TestFlight|itunes"

ok = True
for k, lim in LIMITS.items():
    n = len(globals()[k])
    print(f'{k:<6}{n:>5} / {lim}', '' if n <= lim else '  TOO LONG')
    ok &= n <= lim
hit = re.findall(BANNED_IN_SHORT, SHORT, flags=re.I)
print('price/promotion words in the short description:', hit or 'none')
wrong = re.findall(WRONG_STORE, TITLE + ' ' + SHORT + ' ' + FULL)
print('other-store words anywhere:', wrong or 'none')
sys.exit(0 if ok and not hit and not wrong else 1)
