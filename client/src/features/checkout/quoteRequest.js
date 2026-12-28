/**
 * Build a normalized quote request descriptor and canonical cache key for a checkout bag.
 */
export function buildQuoteRequest(cartItems, couponCode = '', userKey = '') {
  if (!userKey || !Array.isArray(cartItems) || cartItems.length === 0) {
    return { status: 'skip' };
  }

  const invalidItem = cartItems.find((item) => !item.variantId);
  if (invalidItem) {
    return {
      status: 'invalid',
      message: `The item "${invalidItem.name || 'in your bag'}" requires a size/variant selection. Please re-add it from the catalog.`,
    };
  }

  const items = cartItems.map((item) => ({
    productId: item.productId || item.id,
    variantId: item.variantId,
    quantity: item.quantity,
  }));

  const normalizedCoupon = typeof couponCode === 'string' ? couponCode.trim() : '';
  const payload = {
    items,
    couponCode: normalizedCoupon || undefined,
  };

  const key = JSON.stringify({
    userKey: String(userKey),
    items,
    couponCode: normalizedCoupon,
  });

  return {
    status: 'ready',
    key,
    payload,
    couponCode: normalizedCoupon,
  };
}

function isAbortError(err, controller) {
  return (
    Boolean(controller?.signal?.aborted) ||
    err?.name === 'AbortError' ||
    err?.name === 'CanceledError' ||
    err?.code === 'ERR_CANCELED'
  );
}

/**
 * Coordinates /orders/quote requests for a checkout session:
 * - Skips redundant calls when the exact payload was already quoted successfully.
 * - Joins an identical in-flight request instead of firing duplicates.
 * - Supersedes/aborts older in-flight requests when items or coupon change.
 */
export function createQuoteRequester(postQuote) {
  let inFlight = null;
  let lastSuccessKeys = new Set();
  let latestRequestId = 0;

  return {
    async request({ cartItems, couponCode = '', userKey = '', force = false, onStart } = {}) {
      const built = buildQuoteRequest(cartItems, couponCode, userKey);
      if (built.status === 'skip') {
        latestRequestId += 1;
        if (inFlight) {
          inFlight.controller?.abort();
          inFlight = null;
        }
        lastSuccessKeys.clear();
        return { status: 'skip' };
      }

      if (built.status === 'invalid') {
        latestRequestId += 1;
        if (inFlight) {
          inFlight.controller?.abort();
          inFlight = null;
        }
        lastSuccessKeys.clear();
        return { status: 'invalid', message: built.message };
      }

      const { key, payload, couponCode: requestedCode } = built;

      if (!force && lastSuccessKeys.has(key)) {
        return { status: 'deduplicated', key };
      }

      if (!force && inFlight && inFlight.key === key) {
        onStart?.();
        return inFlight.promise;
      }

      if (inFlight) {
        inFlight.controller?.abort();
        inFlight = null;
      }

      const requestId = ++latestRequestId;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      onStart?.();

      const promise = (async () => {
        try {
          const res = await postQuote(
            payload,
            controller ? { signal: controller.signal } : undefined
          );
          if (inFlight?.id === requestId) {
            inFlight = null;
          }
          if (requestId !== latestRequestId || controller?.signal?.aborted) {
            return { status: 'stale' };
          }

          const data = res?.data?.data || null;
          if (!data) {
            return { status: 'empty', requestedCode };
          }

          const resolvedCode = data.coupon?.code || data.couponCode || '';
          lastSuccessKeys = new Set([key]);
          if (resolvedCode && !data.couponError && resolvedCode !== requestedCode) {
            lastSuccessKeys.add(
              JSON.stringify({
                userKey: String(userKey),
                items: payload.items,
                couponCode: resolvedCode,
              })
            );
          }

          return {
            status: 'ok',
            data,
            requestedCode,
            resolvedCode,
          };
        } catch (err) {
          if (inFlight?.id === requestId) {
            inFlight = null;
          }
          if (isAbortError(err, controller) || requestId !== latestRequestId) {
            return { status: 'stale' };
          }
          lastSuccessKeys.clear();
          throw err;
        }
      })();

      inFlight = { id: requestId, key, controller, promise };
      return promise;
    },

    abort() {
      latestRequestId += 1;
      if (inFlight) {
        inFlight.controller?.abort();
        inFlight = null;
      }
    },

    reset() {
      this.abort();
      lastSuccessKeys.clear();
    },
  };
}
