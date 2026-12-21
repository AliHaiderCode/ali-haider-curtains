// @ts-check

/**
 * ============================================================================
 * Curtain price: cart transform function
 * ============================================================================
 *
 * /cart/add.js can't set a line item price, so the cart would charge the
 * variant price. This function runs on Shopify's servers for every cart and
 * sets the real price of each made-to-measure curtain line.
 *
 * For each cart line that has a "Width" property:
 *   1. tier      = the Curtain Pricing Tier where min_width <= width <= max_width
 *   2. dropTier  = the variant's `custom.drop_tier` metafield (150cm → 0, 200cm → 1, …)
 *   3. price     = base_price + price_per_drop_tier × dropTier
 *   4. lineUpdate sets that price on the line.
 *
 * The price is recalculated from Shopify data (metaobjects and the variant),
 * never from a price sent by the browser, so it can't be tampered with.
 * Lines without a Width, or with a width outside every tier, are left unchanged.
 *
 * Same formula as the theme (assets/section-curtain-configurator.js).
 */

/**
 * @typedef {import("../generated/api").CartTransformRunInput} CartTransformRunInput
 * @typedef {import("../generated/api").CartTransformRunResult} CartTransformRunResult
 */

/**
 * @param {CartTransformRunInput} input
 * @returns {CartTransformRunResult}
 */
export function cartTransformRun(input) {
  const tiers = input.shop.tiers.map((tier) => ({
    minWidth: Number(tier.minWidth?.jsonValue),
    maxWidth: Number(tier.maxWidth?.jsonValue),
    basePrice: toCents(tier.basePrice?.jsonValue),
    pricePerDropTier: toCents(tier.pricePerDropTier?.jsonValue),
  }));
  const currencyRate = Number(input.presentmentCurrencyRate);

  const operations = [];

  for (const line of input.cart.lines) {
    if (line.merchandise.__typename !== 'ProductVariant') continue;

    // "180cm" → 180. Skip lines that aren't curtains.
    const width = parseInt(line.width?.value ?? '', 10);
    const dropTier = Number(line.merchandise.dropTier?.jsonValue);
    if (!Number.isInteger(width) || !Number.isInteger(dropTier)) continue;

    const tier = tiers.find((tier) => width >= tier.minWidth && width <= tier.maxWidth);
    if (!tier) continue;

    const priceInCents = tier.basePrice + tier.pricePerDropTier * dropTier;
    const amount = ((priceInCents / 100) * currencyRate).toFixed(2);

    operations.push({
      lineUpdate: {
        cartLineId: line.id,
        price: { adjustment: { fixedPricePerUnit: { amount } } },
      },
    });
  }

  return { operations };
}

/**
 * Money metaobject fields arrive as { amount: "8000.0", currency_code: "PKR" }.
 * Working in cents keeps the maths free of floating-point errors.
 */
function toCents(money) {
  return Math.round(Number(money?.amount) * 100);
}
