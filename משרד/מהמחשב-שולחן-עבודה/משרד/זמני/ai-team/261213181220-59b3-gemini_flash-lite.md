1. `site/src/js/24-credits.js:146`
- **Scenario:** `state.credits` is undefined (e.g., loaded without credit initialization), leading to a TypeError `Cannot read properties of undefined (setting 'state.me')` or a crash when performing `balance() - c.credits` inside `settle`.
- **Fix:** Initialize `state.credits = state.credits || {}` before assignment: `state.credits = state.credits || {}; state.credits[state.me] = balance() - c.credits;`.

2. `site/src/js/24-credits.js:160`
- **Scenario:** When `serverAI()` receives a response, it updates `state.credits[state.me] = r.balance;`. If `state.credits` is uninitialized, this crashes the application with a TypeError.
- **Fix:** Ensure `state.credits = state.credits || {}` before setting `state.credits[state.me] = r.balance;`.

3. `site/src/js/24-credits.js:283`
- **Scenario:** In `creditsModal`, `state.credits[state.me] = balance() + c[0];` or package purchase fallback runs when `state.credits` is missing, causing a runtime crash.
- **Fix:** Ensure `state.credits = state.credits || {}` prior to modifying balances in the non-live purchase fallback block.