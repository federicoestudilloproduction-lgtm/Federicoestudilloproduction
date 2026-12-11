# Flexxo Casino

A casino site with seven original games, a wallet in dollars and six
cryptocurrencies, rewards, a five-level Club and provably fair results. It
shares its logo and green with the Flexxo sports and trading site.

**It runs on play money.** Deposits add demo funds instantly and nothing is
charged. See "Taking real money" below for what a real-money version needs.

## Run it

The site is plain HTML, CSS and JavaScript modules with no build step. It has
to be served over `http://localhost` or `https://`, because the fairness code
uses the browser's Web Crypto API, which isn't available from a `file://` page.

```bash
cd flexxo
python3 -m http.server 8765
```

Then open http://localhost:8765.

Everything is saved in the browser's local storage under `flexxo-casino-v1`.
Preferences, then "Reset demo data", clears it.

## What's in it

| Game | What it is |
| --- | --- |
| Surge | A comet climbs and the multiplier with it; cash out before it bursts |
| Pivot | Roll 0 to 100, over or under your number |
| Strike | Pick a target multiplier; win if the result reaches it |
| Vault | 5 × 5 tiles with 1 to 24 traps; open safe tiles, cash out any time |
| Cascade | A ball drops through 8 to 16 rows of pegs into a payout bucket |
| Orbit | A ring of 10 to 50 segments; the pin picks the payout |
| Twenty-One | Blackjack: 3 to 2 blackjack, dealer stands on 17, double, no split |

Every game returns 99% over time (Cascade about 98.8%).

Pages: the lobby (featured carousel, search, favorites, recently played, best
hits), Rewards (daily reward, rakeback, weekly challenges), Club (five levels,
level-up bonuses), Fairness (seeds, rotation, a result checker), and the
account area (profile, wallet, bet history, preferences, safer play: deposit
and loss limits, time reminders and breaks).

## Fairness

Each bet's numbers are `HMAC-SHA256(serverSeed, "clientSeed:nonce:round")`,
four bytes per number in [0, 1). The SHA-256 hash of the server seed is shown
before play; rotating seeds reveals the old seed so every bet can be checked
on the Fairness page with the same code the games use (`js/fair.js`).

## Files

```
index.html            page shell, header, footer
css/app.css           the whole design system
js/main.js            router, header, search, background
js/store.js           saved state
js/wallet.js          balances, bets, rewards, limits; the payment `provider` seam
js/fair.js            seeds and the result of every game
js/currency.js        currencies, amounts, prices
js/games/*.js         one file per game, plus the shared bet ticket
js/pages/*.js         lobby, rewards, club, fairness, account
tools/cascade-tables.js  regenerates Cascade's payout tables
```

Regenerate the Cascade tables with `node tools/cascade-tables.js`.

## Prices

Coin prices come from CoinGecko, then Coinbase if CoinGecko can't be reached.
If neither can (for example inside a sandboxed preview), the site shows fixed
estimates and says so.

## Taking real money

Real-money gambling is licensed and regulated, and the browser can't be trusted
with balances or seeds. A real-money version needs:

1. A gambling licence for every place it accepts players, or a sweepstakes
   model with free entry, reviewed by a lawyer.
2. A server that owns balances, bets and server seeds. The browser only shows
   results.
3. Identity and age checks (KYC), geolocation, and anti-money-laundering checks.
4. A payment processor that accepts gambling merchants, and a crypto custody or
   payments provider. Plug them into the `provider` object in `js/wallet.js`.
5. Responsible-gambling tools enforced on the server, including self-exclusion.
