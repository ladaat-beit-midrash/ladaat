1. **site/src/js/24-credits.js:199** – `charge()` uses stale `price(k)` for balance check, but `settle()` charges actual token count. A member with exactly the estimated credits passes the check, then gets charged more (longer answer) and balance goes negative.  
   Fix: remove the pre-check or make it advisory; let `settle()` deduct and allow negative balance (already supported by ledger).

2. **site/src/js/24-credits.js:262** – `meter()` captures `meterKind` and `aiCtx` at call time but clears them *before* the async AI call returns. Concurrent calls (e.g., double-click) overwrite the globals; the first response settles with the second call’s `kind`/`ctx`, causing wrong charge and possible name-unmask leak.  
   Fix: capture locals inside the wrapper:
   ```js
   var kind = meterKind, ctx = aiCtx; meterKind = null; aiCtx = null;
   return raw(input, opts).then(function (res) { settle(kind, input, res?.text); … });
   ```

3. **site/src/js/24-credits.js:282** – `serverAI()` has the same race: `meterKind`/`aiCtx` cleared before `await`, so concurrent requests cross-charge and cross-unmask.  
   Fix: same local-capture pattern as above.

4. **site/src/js/24-credits.js:329** – `paypalButtons()` calls `payServer({action:"capture"})` on `onApprove` without idempotency key. If the member clicks “Pay” twice or the PayPal popup fires `onApprove` twice, the server captures twice → double charge, double credits.  
   Fix: generate a client-side nonce (e.g., `crypto.randomUUID()`), pass it in `createOrder` body, and have the server deduplicate on that nonce.

5. **site/src/js/24-credits.js:329** – `onApprove` updates `state.credits[state.me] = d.balance` *before* `render()`. If the member leaves the page or a concurrent `refreshPool()`/`render()` runs, the optimistic balance can be overwritten by stale server data.  
   Fix: after capture, re-fetch balance from server (or invalidate local cache) instead of trusting `d.balance` alone.

6. **site/src/js/24-credits.js:128** – `costCredits()` uses `Math.ceil(ils * 100 / b.agorot)` with `b.agorot = 1` (1 credit = 1 agora). Floating-point `ils` (e.g., 0.005) → `0.5` → `Math.ceil` = 1 credit (correct), but values like `0.0100000000002` become 2 credits.  
   Fix: round `ils` to agorot first: `Math.round(ils * 100)` then divide by `b.agorot`.