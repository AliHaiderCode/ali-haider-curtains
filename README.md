# Made-to-Measure Curtain Configurator

A product page section for Shopify Dawn. The customer enters a width, picks a drop and a fabric, and sees the price update live. The fabric panel count is calculated in the background and saved on the order, but never shown to the customer.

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
| `docs/screenshots/metaobject-definition.png` | Metaobject definition used |

## Setup on a fresh store

1. **Metaobject definition.** Go to *Settings → Custom data → Metaobjects → Add definition*.
   Name: `Curtain Pricing Tier`. Add these fields, all required:

   | Key | Type |
   |---|---|
   | `min_width` | Integer (cm) |
   | `max_width` | Integer (cm) |
   | `panels_required` | Integer |
   | `base_price` | Money |
   | `price_per_drop_tier` | Money |

2. **Entries.** Add one entry per tier and set each to **Active**:

   | min_width | max_width | panels_required | base_price | price_per_drop_tier |
   |---|---|---|---|---|
   | 50 | 120 | 1 | 8,000 | 1,500 |
   | 121 | 240 | 2 | 14,000 | 2,500 |
   | 241 | 360 | 3 | 20,000 | 3,500 |

3. **Product metafield.** Go to *Settings → Custom data → Products → Add definition*.
   Namespace and key: `custom.curtain_pricing_tiers`. Type: *Metaobject → Curtain Pricing Tier → List of entries*.

4. **Product.**
   - Add two options: `Drop` (`150cm`, `200cm`, `250cm`) and `Color` (`Ivory`, `Charcoal`, `Sage`).
   - Select all tier entries in the `Curtain Pricing Tiers` metafield.
   - Set the theme template to `curtain`.

5. **Theme.** Push this theme with `shopify theme push`. Each swatch block's *Color name* must match a value of the `Color` option.

## Pricing calculation

```
tier  = the tier where min_width <= width <= max_width
price = base_price + price_per_drop_tier × drop_index
```

`drop_index` is the position of the selected drop in the product's `Drop` option: 150cm = 0, 200cm = 1, 250cm = 2.

Example: width 180cm and drop 200cm use the 2-panel tier, so the price is 14,000 + 2,500 × 1 = **16,500**.

- The allowed width range (50–360) comes from the tiers. Nothing is hardcoded in Liquid or JS.
- A width outside every tier, or a decimal width, is invalid and disables *Add to cart*.
- Money is read in cents (Money fields), so the maths has no floating-point errors.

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
