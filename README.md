# Made-to-Measure Curtain Configurator

A product page section for Shopify Dawn. The customer enters a width, picks a drop and a fabric, and sees the price update live. The fabric panel count is calculated in the background and saved on the order, but never shown to the customer. A Cart Transform Function charges the same calculated price in the cart and at checkout.

## Live preview

- Store: https://ali-haider-curtains.myshopify.com/products/made-to-measure-curtain
- Storefront password: `ali-haider-curtains`

## Files

| File | Purpose |
|---|---|
| `sections/curtain-configurator.liquid` | Section markup, swatch blocks, schema, and JSON config for the JS |
| `assets/section-curtain-configurator.js` | `<curtain-configurator>`: pricing and add to cart (vanilla JS) |
| `assets/section-curtain-configurator.css` | Section styles |
| `templates/product.curtain.json` | Product template that uses the section |
| `config/settings_data.json` | Cart type set to `drawer` |
| `custom-apps/curtain-configurator/shopify.app.toml` | App config: `Curtain Pricing Tier` metaobject definition and access scope |
| `custom-apps/curtain-configurator/extensions/curtain-price/` | Cart Transform Function that sets the cart line price |
| `docs/screenshots/metaobject-definition.png` | Metaobject definition used |
| `.shopifyignore` | Keeps `custom-apps/` and `docs/` out of theme uploads |

## Setup on a fresh store

1. **App.** In `custom-apps/curtain-configurator`, run `npm install`, then `shopify app deploy`, and install the app on the store.
   Deploying creates the `Curtain Pricing Tier` metaobject definition from `shopify.app.toml`:

   | Key | Type |
   |---|---|
   | `min_width` | Integer (cm) |
   | `max_width` | Integer (cm) |
   | `panels_required` | Integer |
   | `base_price` | Money |
   | `price_per_drop_tier` | Money |

2. **Activate the function** (once per store):

   ```
   shopify app execute --store <store>.myshopify.com --query 'mutation { cartTransformCreate(functionHandle: "curtain-price") { cartTransform { id } userErrors { message } } }'
   ```

3. **Entries.** In *Content → Metaobjects → Curtain Pricing Tier*, add one entry per tier:

   | min_width | max_width | panels_required | base_price | price_per_drop_tier |
   |---|---|---|---|---|
   | 50 | 120 | 1 | 8,000 | 1,500 |
   | 121 | 240 | 2 | 14,000 | 2,500 |
   | 241 | 360 | 3 | 20,000 | 3,500 |

4. **Metafield definitions.** In *Settings → Custom data*:
   - Products: `custom.curtain_pricing_tiers`, type *Metaobject → Curtain Pricing Tier → List of entries*.
   - Variants: `custom.drop_tier`, type *Integer*.

5. **Product.**
   - Add two options: `Drop` (`150cm`, `200cm`, `250cm`) and `Color` (`Ivory`, `Charcoal`, `Sage`).
   - Select all tier entries in the `Curtain Pricing Tiers` metafield.
   - Set `Drop tier` on every variant: 150cm = 0, 200cm = 1, 250cm = 2.
   - Set the theme template to `curtain`.

6. **Theme.** Push this theme with `shopify theme push`. Each swatch block's *Color name* must match a value of the `Color` option.

## Pricing calculation

```
tier  = the tier where min_width <= width <= max_width
price = base_price + price_per_drop_tier × drop_tier
```

`drop_tier` is the variant's `custom.drop_tier` metafield: 150cm = 0, 200cm = 1, 250cm = 2.

Example: width 180cm and drop 200cm use the 2-panel tier, so the price is 14,000 + 2,500 × 1 = **16,500**.

- The allowed width range (50–360) comes from the tiers. Nothing is hardcoded in Liquid or JS.
- A width outside every tier, or a decimal width, is invalid and disables *Add to cart*.
- Money is calculated in cents, so the maths has no floating-point errors.
- The theme JS and the Cart Transform Function use the same formula and the same data, so the PDP price and the cart price always match.

## Cart serialization and payload

On *Add to cart* the JS sends one JSON request to `/cart/add.js`:

```json
{
  "id": 123456789,
  "quantity": 1,
  "properties": {
    "Width": "180cm",
    "Drop": "200cm",
    "_fabric_panels": 2
  },
  "sections": ["cart-drawer", "cart-icon-bubble"],
  "sections_url": "/products/made-to-measure-curtain"
}
```

- **`id`** is the variant that matches the selected Drop and Color. Fabric panels are not a product option, so customers never see them as a variant dropdown.
- **`Width` and `Drop`** are public line item properties, shown in the cart and on the order. Drop also appears as a variant option, which is expected: the task asks for both.
- **`_fabric_panels`** starts with an underscore. Dawn hides it from customers, but it stays in the order JSON for manufacturing.
- **`sections`** uses the Section Rendering API. Shopify returns the updated cart drawer HTML in the same response, and Dawn's `cart-drawer.renderContents()` paints it without a page reload.
- **Tier data reaches the JS as a JSON `<script>`** rendered by Liquid, so the page makes no extra requests.

## Cart price (Cart Transform Function)

`/cart/add.js` cannot set a line price, so without help the cart would charge the variant price. The `curtain-price` function runs on Shopify's servers for every cart:

- It reads the line's `Width` property, the variant's `drop_tier`, and all `Curtain Pricing Tier` entries.
- It recalculates the price and sets it with `lineUpdate` (`fixedPricePerUnit`).
- The price is never sent by the browser, so a customer can't change it.
- Lines without a `Width`, or with a width outside every tier, keep the variant price.

The metaobject is app-owned (`$app:curtain_pricing_tier`) because functions can only read metaobjects owned by their app. Merchants still create and edit the entries in Shopify admin.
