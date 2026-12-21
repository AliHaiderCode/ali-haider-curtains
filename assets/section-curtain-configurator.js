/**
 * ============================================================================
 * <curtain-configurator>: live pricing and add to cart for made-to-measure curtains
 * ============================================================================
 *
 * Reads the JSON config rendered by sections/curtain-configurator.liquid:
 *   tiers     Pricing tiers from the Curtain Pricing Tier metaobjects (money in cents)
 *   variants  Product variants with their Drop and Color values
 *
 * Pricing
 *   1. The width (cm) selects the tier where minWidth <= width <= maxWidth.
 *   2. price = tier.basePrice + tier.pricePerDropTier × dropTier
 *      dropTier is the variant's `custom.drop_tier` metafield (150cm → 0, 200cm → 1, …).
 *      The cart transform function uses the same metafield, so both prices match.
 *   3. The tier's panel count goes to the cart only. It is never shown to the customer.
 *
 * Add to cart
 *   POST /cart/add.js with:
 *     id          The variant that matches the selected Drop and Color
 *     properties  Width and Drop (visible), _fabric_panels (private: the leading
 *                 underscore hides it from the customer but keeps it on the order)
 *     sections    Dawn's cart drawer sections, so the drawer re-renders from the
 *                 Section Rendering API response
 */
class CurtainConfigurator extends HTMLElement {
  connectedCallback() {
    const config = JSON.parse(this.querySelector('[data-config]').textContent);
    this.tiers = config.tiers.sort((a, b) => a.minWidth - b.minWidth);
    this.variants = config.variants;

    this.form = this.querySelector('form');
    this.widthInput = this.querySelector('[name="width"]');
    this.price = this.querySelector('[data-price]');
    this.colorName = this.querySelector('[data-color-name]');
    this.button = this.querySelector('[type="submit"]');
    this.buttonLabel = this.querySelector('[data-button-label]');
    this.spinner = this.querySelector('.loading__spinner');
    this.error = this.querySelector('[data-error]');

    // `input` fires for the width field, the drop pills and the color swatches.
    this.form.addEventListener('input', () => this.update());
    this.form.addEventListener('submit', (event) => this.addToCart(event));

    this.querySelectorAll('[data-thumb]').forEach((thumb) => {
      thumb.addEventListener('click', () => this.showImage(thumb.dataset.thumb));
    });

    this.update();
  }

  getSelection() {
    const width = Number(this.widthInput.value);
    const drop = this.form.querySelector('[name="drop"]:checked')?.value;
    const color = this.form.querySelector('[name="color"]:checked')?.value;

    const tier = this.tiers.find((tier) => Number.isInteger(width) && width >= tier.minWidth && width <= tier.maxWidth);
    const variant = this.variants.find((variant) => variant.drop === drop && variant.color === color);
    // Every variant with the same drop has the same drop tier.
    const dropTier = this.variants.find((variant) => variant.drop === drop)?.dropTier ?? 0;
    const price = tier ? this.calculatePrice(tier, dropTier) : null;
    // Cheapest price for the selected drop, shown as "From …" until a valid width is entered.
    const fromPrice = this.tiers.length ? this.calculatePrice(this.tiers[0], dropTier) : null;

    return { width, drop, color, tier, variant, price, fromPrice };
  }

  calculatePrice(tier, dropTier) {
    return tier.basePrice + tier.pricePerDropTier * dropTier;
  }

  update() {
    const { color, tier, variant, price, fromPrice } = this.getSelection();
    const widthEntered = this.widthInput.value !== '';

    this.widthInput.setAttribute('aria-invalid', widthEntered && !tier);
    this.colorName.textContent = color || '';

    if (price !== null) {
      this.price.textContent = this.formatMoney(price);
      this.buttonLabel.textContent = `Add to cart – ${this.formatMoney(price)}`;
    } else {
      this.price.textContent = fromPrice !== null ? `From ${this.formatMoney(fromPrice)}` : '';
      this.buttonLabel.textContent = 'Add to cart';
    }

    this.button.disabled = !tier || !variant;

    // Show the variant's image when the color changes.
    if (color !== this.currentColor) {
      this.currentColor = color;
      if (variant?.imageId) this.showImage(variant.imageId);
    }
  }

  showImage(imageId) {
    this.querySelectorAll('[data-image-id]').forEach((slide) => {
      slide.hidden = slide.dataset.imageId !== String(imageId);
    });
    this.querySelectorAll('[data-thumb]').forEach((thumb) => {
      thumb.setAttribute('aria-current', thumb.dataset.thumb === String(imageId));
    });
  }

  async addToCart(event) {
    event.preventDefault();
    const { width, drop, tier, variant } = this.getSelection();
    if (!tier || !variant) return;

    const cartDrawer = document.querySelector('cart-drawer');
    const payload = {
      id: variant.id,
      quantity: 1,
      properties: {
        Width: `${width}cm`,
        Drop: drop,
        _fabric_panels: tier.panels,
      },
    };

    // Section Rendering API: ask Shopify to return the updated cart drawer HTML.
    if (cartDrawer) {
      payload.sections = cartDrawer.getSectionsToRender().map((section) => section.id);
      payload.sections_url = window.location.pathname;
    }

    this.setLoading(true);
    this.error.textContent = '';

    try {
      const response = await fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        this.error.textContent = data.description || 'Could not add to cart. Please try again.';
        return;
      }

      if (cartDrawer) {
        cartDrawer.renderContents(data);
        cartDrawer.classList.remove('is-empty');
      } else {
        window.location.href = '/cart';
      }
    } catch (error) {
      this.error.textContent = 'Could not add to cart. Please try again.';
    } finally {
      this.setLoading(false);
      this.update();
    }
  }

  setLoading(isLoading) {
    this.button.disabled = isLoading;
    this.button.classList.toggle('loading', isLoading);
    this.spinner.classList.toggle('hidden', !isLoading);
  }

  formatMoney(cents) {
    return new Intl.NumberFormat(document.documentElement.lang, {
      style: 'currency',
      currency: window.Shopify?.currency?.active || 'USD',
      currencyDisplay: 'narrowSymbol',
    }).format(cents / 100);
  }
}

if (!customElements.get('curtain-configurator')) {
  customElements.define('curtain-configurator', CurtainConfigurator);
}