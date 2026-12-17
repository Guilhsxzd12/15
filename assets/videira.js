(() => {
  const boot = () => {
    const config = JSON.parse(document.getElementById('videira-config').textContent);
    const root = config.root.endsWith('/') ? config.root : config.root + '/';
    const status = document.querySelector('[data-cart-status]');
    let returnFocus;
    const show = dialog => {
      if (!dialog || dialog.open) return;
      returnFocus = document.activeElement;
      dialog.showModal();
      document.body.classList.add('dialog-open');
    };
    document.querySelectorAll('dialog').forEach(dialog => {
      dialog.addEventListener('close', () => {
        if (!document.querySelector('dialog[open]')) document.body.classList.remove('dialog-open');
        if (returnFocus?.isConnected) returnFocus.focus();
      });
      dialog.addEventListener('click', event => {
        if (event.target === dialog && !dialog.matches('[data-age-gate]')) {
          const rect = dialog.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
        }
      });
    });
    let statusTimer;
    const report = (message, visuallyHidden = false) => {
      clearTimeout(statusTimer);
      status.classList.toggle('vd-hidden', visuallyHidden);
      status.textContent = message;
      statusTimer = setTimeout(() => status.replaceChildren(), 5000);
    };
    const updateCartCount = cart => {
      if (!Number.isInteger(cart?.item_count)) return;
      document.querySelectorAll('[data-cart-count]').forEach(counter => {
        const changed = counter.textContent.trim() !== String(cart.item_count);
        counter.textContent = String(cart.item_count);
        counter.hidden = cart.item_count === 0;
        const link = counter.closest('.vd-cart-link');
        if (link) link.setAttribute('aria-label', 'Carrinho · ' + cart.item_count + (cart.item_count === 1 ? ' item' : ' itens'));
        if (changed && !counter.hidden) {
          counter.classList.remove('vd-counter-updated');
          requestAnimationFrame(() => counter.classList.add('vd-counter-updated'));
        }
      });
    };
    document.addEventListener('videira:cart-updated', event => updateCartCount(event.detail?.cart));
    let countRequest = 0;
    const refreshCart = async () => {
      const current = ++countRequest;
      const response = await fetch(root + 'cart.js', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error(config.cartError);
      const cart = await response.json();
      if (current === countRequest) document.dispatchEvent(new CustomEvent('videira:cart-updated', { detail: { count: cart.item_count, cart } }));
    };
    window.addEventListener('pageshow', event => {
      if (event.persisted && document.querySelector('[data-cart-count]')) refreshCart().catch(() => {});
    });
    const initializeCarousels = (scope = document) => {
      scope.querySelectorAll('.wc-section').forEach(section => {
        const row = section.querySelector('.wc-viewport');
        const previous = section.querySelector('[data-carousel-step="-1"]');
        const next = section.querySelector('[data-carousel-step="1"]');
        if (!row || !previous || !next || row.dataset.carouselReady) return;
        row.dataset.carouselReady = 'true';
        const update = () => {
          const maximum = row.scrollWidth - row.clientWidth;
          const overflow = maximum > 1;
          previous.hidden = !overflow;
          next.hidden = !overflow;
          previous.disabled = row.scrollLeft <= 1;
          next.disabled = row.scrollLeft >= maximum - 1;
        };
        row.addEventListener('scroll', update, { passive: true });
        const observer = new ResizeObserver(update);
        observer.observe(row);
        const track = row.querySelector('.wc-track');
        if (track) observer.observe(track);
        update();
      });
    };
    initializeCarousels();
    document.addEventListener('shopify:section:load', event => initializeCarousels(event.target));
    document.addEventListener('click', async event => {
      const close = event.target.closest('[data-dialog-close]');
      if (close) close.closest('dialog')?.close();
      const filter = event.target.closest('[data-filter-open]');
      if (filter) { const panel=document.querySelector('[data-filter-panel]'); if(panel){panel.hidden=!panel.hidden;filter.setAttribute('aria-expanded',String(!panel.hidden));} }
      if(event.target.closest('[data-filter-close]')){const panel=document.querySelector('[data-filter-panel]');if(panel)panel.hidden=true;const trigger=document.querySelector('[data-filter-open]');trigger?.setAttribute('aria-expanded','false');trigger?.focus();}
      const step = event.target.closest('[data-carousel-step]');
      if (step) {
        const row = step.closest('.wc-section').querySelector('.wc-viewport');
        const card = row.querySelector('.sf-wine-card');
        row.scrollBy({ left: ((card?.getBoundingClientRect().width || 225) + 18) * Number(step.dataset.carouselStep), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }
      if (event.target.closest('[data-product-zoom]')) show(document.querySelector('[data-zoom-dialog]'));
      const thumbnail = event.target.closest('[data-product-image]');
      if (thumbnail) setImage(thumbnail.dataset.productImage);
    });
    document.addEventListener('submit', async event => {
      const form = event.target.closest('[data-shopify-add]');
      if (!form) return;
      event.preventDefault();
      const button = event.submitter || form.querySelector('[type="submit"]');
      const buyNow = button.hasAttribute('data-buy-now');
      if (form.dataset.submitting === 'true' || button.disabled || form.dataset.stockAvailable === 'false' || form.dataset.quantityValid === 'false') return;
      const localStatus = form.querySelector('[data-add-status]');
      if (localStatus) localStatus.textContent = '';
      form.dataset.submitting='true';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      const stay=form.hasAttribute('data-cart-stay')&&!buyNow;
      let added = false;
      try {
        const response = await fetch(root + 'cart/add.js', { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        const data = await response.json();
        if (!response.ok) throw new Error(data.description || config.error);
        added = true;
        report(config.added, stay);
        if (localStatus) localStatus.textContent = config.added;
        if (buyNow) {
          window.location.assign(root + 'checkout');
        } else if (stay) {
          await refreshCart();
        } else {
          window.location.assign(config.cart);
        }
      } catch (error) {
        const message = added ? config.added + ' ' + config.cartError : error.message || config.error;
        report(message);
        if (localStatus) localStatus.textContent = message;
        if (added&&!stay) window.location.assign(config.cart);
      } finally { delete form.dataset.submitting;button.disabled = form.dataset.stockAvailable === 'false' || form.dataset.quantityValid === 'false'; button.removeAttribute('aria-busy'); }
    });
    let menu, mobile;
    const initializeMenu = () => {
      menu = document.querySelector('[data-menu-toggle]');
      mobile = document.getElementById('vn-mobile');
      if (!menu || !mobile || menu.dataset.menuReady) return;
      menu.dataset.menuReady = 'true';
      menu.addEventListener('click', () => {
        const expanded = menu.getAttribute('aria-expanded') === 'true';
        menu.setAttribute('aria-expanded', String(!expanded));
        mobile.hidden = expanded;
      });
    };
    initializeMenu();
    document.addEventListener('shopify:section:load', initializeMenu);
    document.addEventListener('click', event => {
      if (event.target.closest('#vn-mobile a') && mobile) {
        mobile.hidden = true;
        menu?.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('toggle', event => {
      const group = event.target;
      if (!group.matches?.('details.nv-nav-group') || !group.open) return;
      document.querySelectorAll('details.nv-nav-group[open]').forEach(other => { if (other !== group) other.open = false; });
    }, true);
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const panel=document.querySelector('[data-filter-panel]');if(panel&&!panel.hidden){panel.hidden=true;const trigger=document.querySelector('[data-filter-open]');trigger?.setAttribute('aria-expanded','false');trigger?.focus();}
      if (menu?.getAttribute('aria-expanded') === 'true') { mobile.hidden = true; menu.setAttribute('aria-expanded', 'false'); menu.focus(); }
      document.querySelectorAll('.vn-group details[open], details.vn-group[open]').forEach(el => el.open = false);
    });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.vn-header')) {
        if (mobile) mobile.hidden = true;
        menu?.setAttribute('aria-expanded', 'false');
        document.querySelectorAll('.vn-group details[open], details.vn-group[open]').forEach(el => el.open = false);
      }
    });
    document.querySelectorAll('[data-auto-submit]').forEach(select => select.addEventListener('change', () => select.form.requestSubmit()));
    const setImage = url => {
      document.querySelectorAll('.pd-photo-button .pd-original-photo, [data-zoom-dialog] .pd-original-photo').forEach(img => { img.src = url; img.removeAttribute('srcset'); });
    };
    const select = document.getElementById('variant-select');
    const variantData = document.querySelector('[data-product-variants]');
    if (select && variantData) {
      const variants = JSON.parse(variantData.textContent);
      select.addEventListener('change', () => {
        const variant = variants.find(item => String(item.id) === select.value);
        if (!variant) return;
        document.querySelectorAll('[data-product-price],[data-mobile-price]').forEach(el=>el.textContent=variant.price);
        document.querySelectorAll('[data-product-payment]').forEach(el=>{el.innerHTML=variant.payment||'';});
        const compare = document.querySelector('[data-product-compare]'); compare.textContent = variant.compare; compare.hidden = !variant.on_sale;
        select.form.dataset.stockAvailable = String(variant.available);
        document.querySelectorAll('[data-product-submit],[data-buy-now]').forEach(el=>el.disabled=!variant.available);
        const stockRibbon = document.querySelector('[data-product-stock-ribbon]'); if (stockRibbon) stockRibbon.hidden = variant.available;
        document.querySelectorAll('[data-product-submit]').forEach(button=>{const label=button.querySelector('[data-product-button-label]');if(label)label.textContent=variant.available?(button.dataset.productBuyLabel||config.add):config.soldOut;});
        const qty = document.getElementById('product-quantity'); qty.min = variant.min; qty.step = variant.step; qty.value = variant.min;
        if (variant.max) qty.max = variant.max; else qty.removeAttribute('max');
        if (variant.image) setImage(variant.image);
        const url = new URL(location.href); url.searchParams.set('variant', variant.id); history.replaceState({}, '', url);
      });
    }
    const age = document.querySelector('[data-age-gate]');
    if (age) {
      const choiceKey = 'videira-age-choice-v2', legacyKey = 'videira-age-session-v1';
      const lifetime = 30 * 24 * 60 * 60 * 1000;
      const actions = age.querySelector('[data-age-actions]'), denied = age.querySelector('[data-age-denied]');
      const saveChoice = answer => {
        const choice = {answer, expiresAt: Date.now() + lifetime};
        const value = JSON.stringify(choice);
        try { localStorage.setItem(choiceKey, value); } catch {}
        try { sessionStorage.setItem(choiceKey, value); sessionStorage.removeItem(legacyKey); } catch {}
        try {
          document.cookie = `${choiceKey}=${encodeURIComponent(value)}; Max-Age=${lifetime / 1000}; Path=/; SameSite=Lax; Secure`;
        } catch {}
        return choice;
      };
      const readChoice = () => {
        const records = [];
        try { records.push(localStorage.getItem(choiceKey)); } catch {}
        try { records.push(sessionStorage.getItem(choiceKey)); } catch {}
        try {
          const cookie = document.cookie.split('; ').find(entry => entry.startsWith(choiceKey + '='));
          if (cookie) records.push(decodeURIComponent(cookie.slice(choiceKey.length + 1)));
        } catch {}
        const now = Date.now();
        let latest = null;
        for (const record of records) {
          if (!record) continue;
          try {
            const choice = JSON.parse(record);
            if (['adult', 'underage'].includes(choice?.answer) && choice.expiresAt > now &&
                choice.expiresAt <= now + lifetime && (!latest || choice.expiresAt > latest.expiresAt)) latest = choice;
          } catch {}
        }
        if (latest) return latest;
        // Migrate a confirmation already made in this tab, without renewing it on every visit.
        try { if (sessionStorage.getItem(legacyKey) === '1') return saveChoice('adult'); } catch {}
        return null;
      };
      const app = document.getElementById('age-verification-root');
      const home = document.body.classList.contains('videira-home-nova');
      let appHandlesHome = false;
      try {
        const config = JSON.parse(app?.dataset.jetsConfig || 'null');
        appHandlesHome = home && config?.widgets?.some(widget =>
          widget.isEnabled && !widget.isDeleted &&
          (widget.settings.visibility.type !== 'selected' || widget.settings.visibility.targets.home.enabled));
      } catch {}
      if (appHandlesHome) {
        const copy = {
          'av-header': age.querySelector('#age-title').textContent,
          'av-description': age.querySelector('#age-intro').textContent,
          'av-footer': age.querySelector('.vd-age-note').textContent,
          'av-confirm-btn': age.querySelector('[data-age-confirm]').textContent,
          'av-decline-btn': age.querySelector('[data-age-deny]').textContent,
          'av-restriction p': denied.textContent
        };
        const updateApp = () => {
          const popup = app.querySelector('#av-popup');
          if (!popup) return;
          popup.setAttribute('role', 'dialog');
          popup.setAttribute('aria-modal', 'true');
          popup.setAttribute('aria-label', age.querySelector('.vd-age-kicker').textContent);
          for (const [selector, label] of Object.entries(copy)) {
            const element = popup.querySelector('#' + selector);
            if (element && element.textContent !== label) element.textContent = label;
          }
        };
        new MutationObserver(updateApp).observe(app, {childList: true, subtree: true});
        updateApp();
        app.addEventListener('click', event => {
          if (event.target.closest('#av-confirm-btn')) saveChoice('adult');
          if (event.target.closest('#av-decline-btn')) saveChoice('underage');
        }, true);
      }
      const applyChoice = choice => {
        if (window.Shopify?.designMode) return;
        if (choice?.answer !== 'underage' && (appHandlesHome || choice?.answer === 'adult')) { age.close(); return; }
        actions.hidden = choice?.answer === 'underage';
        denied.hidden = choice?.answer !== 'underage';
        if (!age.open) show(age);
      };
      applyChoice(readChoice());
      age.addEventListener('cancel', event => event.preventDefault());
      age.querySelector('[data-age-confirm]').addEventListener('click', () => applyChoice(saveChoice('adult')));
      age.querySelector('[data-age-deny]').addEventListener('click', () => applyChoice(saveChoice('underage')));
      window.addEventListener('storage', event => { if (event.key === choiceKey || event.key === null) applyChoice(readChoice()); });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();


document.addEventListener('click', event => {
  const card = event.target.closest('[data-product-card-link]');
  if (!card || event.defaultPrevented || event.target.closest('a, button, input, form, select, label, summary, wl-card-button')) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || window.getSelection()?.toString()) return;
  card.querySelector('.vm-card-title')?.click();
});
