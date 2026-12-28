
(() => {
  const nav = document.querySelector('.vd-nav');
  const toggle = nav.querySelector('.vd-menu-toggle');
  const groups = [...nav.querySelectorAll('.vd-pop')];
  const mobileNav = matchMedia('(max-width: 900px)');
  function setMenu(open) {
    nav.toggleAttribute('data-menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    if (!open) groups.forEach(group => group.open = false);
  }
  toggle.addEventListener('click', () => setMenu(!nav.hasAttribute('data-menu-open')));
  nav.querySelector('.vd-menu').addEventListener('click', event => {
    if (event.target.closest('a') && mobileNav.matches) setMenu(false);
  });
  mobileNav.addEventListener('change', () => setMenu(false));
  window.addEventListener('pageshow', event => {
    if (event.persisted) setMenu(false);
  });
  groups.forEach(group => group.addEventListener('toggle', () => {
    if (group.open) groups.filter(other => other !== group).forEach(other => other.open = false);
  }));
  const desktopHover = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  groups.forEach(group => {
    group.addEventListener('pointerenter', event => {
      if (!desktopHover.matches || event.pointerType !== 'mouse') return;
      groups.forEach(other => { other.open = other === group; });
    });
    group.addEventListener('pointerleave', event => {
      if (desktopHover.matches && event.pointerType === 'mouse') group.open = false;
    });
    group.querySelector('summary').addEventListener('click', event => {
      if (desktopHover.matches && event.detail > 0 && group.matches(':hover')) event.preventDefault();
    });
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = groups.find(group => group.open);
    if (open) { groups.forEach(group => group.open = false); open.querySelector('summary').focus(); }
    else if (nav.hasAttribute('data-menu-open')) { setMenu(false); toggle.focus(); }
  });
})();
document.addEventListener('click', event => {
  const step = event.target.closest('[data-vd-step]');
  if (step) {
    const track = step.closest('section').querySelector('.vd-track');
    const distance = track.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
    track.scrollBy({left:Number(step.dataset.vdStep)*distance, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
});

function setupCarousels(scope = document) {
  scope.querySelectorAll('.vd-carousel').forEach(carousel => {
    if (carousel.dataset.vdReady) return;
    carousel.dataset.vdReady = 'true';
    const track = carousel.querySelector('.vd-track');
    const previous = carousel.querySelector('[data-vd-step="-1"]');
    const next = carousel.querySelector('[data-vd-step="1"]');
    const dots = [...(carousel.nextElementSibling?.matches('[data-shelf-dots]')
      ? carousel.nextElementSibling.querySelectorAll('button') : [])];
    let positions = [0];
    let targets = [];
    function measure() {
      const end = track.scrollWidth - track.clientWidth;
      const first = track.firstElementChild?.getBoundingClientRect().left ?? 0;
      positions = [0];
      for (const card of track.children) {
        const position = Math.min(end, card.getBoundingClientRect().left - first);
        if (position - positions.at(-1) > 2) positions.push(position);
      }
      if (end - positions.at(-1) > 2) positions.push(end);
      updateButtons();
    }
    function updateButtons() {
      const end = positions.at(-1);
      previous.hidden = next.hidden = positions.length === 1;
      previous.disabled = track.scrollLeft < 2;
      next.disabled = track.scrollLeft > end - 2;
      if (!dots.length) return;
      const active = positions.reduce((closest, position, index) =>
        Math.abs(position - track.scrollLeft) < Math.abs(positions[closest] - track.scrollLeft) ? index : closest, 0);
      const first = Math.max(0, Math.min(Math.floor(active / dots.length) * dots.length, positions.length - dots.length));
      targets = positions.length === 1 ? [null, 0, null] : dots.map((_, i) => positions[first + i] === undefined ? null : first + i);
      dots.forEach((dot, index) => {
        const target = targets[index];
        dot.disabled = target === null;
        dot.setAttribute('aria-current', String(target === active));
        dot.setAttribute('aria-label', target === null ? 'Posição indisponível' : `Posição ${target + 1} de ${positions.length}`);
      });
    }
    dots.forEach((dot, index) => dot.addEventListener('click', () => {
      const target = targets[index];
      if (target === null || target === undefined) return;
      track.scrollTo({ left: positions[target], behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }));
    let drag = null;
    let suppressClick = false;
    track.addEventListener('dragstart', event => event.preventDefault());
    track.addEventListener('pointerdown', event => {
      suppressClick = false;
      if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button')) return;
      drag = { id: event.pointerId, x: event.clientX, scroll: track.scrollLeft };
    });
    track.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (!event.buttons) { drag = null; return; }
      const distance = event.clientX - drag.x;
      if (!suppressClick && Math.abs(distance) < 7) return;
      if (!suppressClick) {
        suppressClick = true;
        track.classList.add('is-dragging');
        track.setPointerCapture(event.pointerId);
      }
      track.scrollLeft = drag.scroll - distance;
    });
    function endDrag() {
      drag = null;
      if (suppressClick) requestAnimationFrame(() => track.classList.remove('is-dragging'));
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', endDrag);
    track.addEventListener('click', event => {
      if (suppressClick && event.detail) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
      }
    }, true);
    track.addEventListener('scroll', updateButtons, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    if (track.firstElementChild) observer.observe(track.firstElementChild);
    measure();
});
}
setupCarousels();
document.addEventListener('shopify:section:load', event => setupCarousels(event.target));

const header = document.querySelector('.site-header');
function updateHeader() {
  const fixedTheme = document.body.matches('.videira-interior:not(.videira-about-page)');
  header.classList.toggle('is-scrolled', fixedTheme || window.scrollY > 30);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

const slider = document.querySelector('.hero');
if (slider) setupBanner(slider);

function setupBanner(slider) {
  const slides = [...slider.querySelectorAll('[data-slide]')];
  const indicators = [...slider.querySelectorAll('[data-slide-to]')];
  const pauseButton = slider.querySelector('[data-slide-pause]');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0;
  let paused = reduceMotion.matches;
  let timer;

  function showSlide(index) {
    active = (index + slides.length) % slides.length;
    slider.classList.toggle('hero-has-wine-slide', slides[active].classList.contains('hero-wine'));
    slides.forEach((slide, i) => { slide.hidden = i !== active; });
    indicators.forEach((button, i) => {
      if (i === active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }
  function scheduleSlide() {
    clearTimeout(timer);
    if (window.Shopify?.designMode || paused || document.hidden || slider.matches(':focus-within')) return;
    timer = setTimeout(() => {
      showSlide(active + 1);
      scheduleSlide();
    }, 15000);
  }
  function updatePlayback() {
    pauseButton.textContent = paused ? '▶︎' : 'Ⅱ';
    pauseButton.setAttribute('aria-label', paused ? 'Reproduzir banners' : 'Pausar banners');
    scheduleSlide();
  }
  indicators.forEach((button, index) => {
    button.addEventListener('click', () => { showSlide(index); scheduleSlide(); });
  });
  pauseButton.addEventListener('click', () => { paused = !paused; updatePlayback(); });
  let gesture = null;
  let swiped = false;
  slider.addEventListener('touchstart', event => {
    swiped = false;
    if (event.touches.length !== 1 || event.target.closest('button')) {
      gesture = null;
      return;
    }
    const touch = event.touches[0];
    gesture = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  slider.addEventListener('touchcancel', () => { gesture = null; }, { passive: true });
  slider.addEventListener('touchend', event => {
    if (!gesture || event.touches.length) return;
    const touch = event.changedTouches[0];
    const x = touch.clientX - gesture.x;
    const y = touch.clientY - gesture.y;
    gesture = null;
    if (Math.abs(x) < 42 || Math.abs(x) < Math.abs(y) * 1.3) return;
    swiped = true;
    showSlide(active + (x < 0 ? 1 : -1));
    scheduleSlide();
  }, { passive: true });
  slider.addEventListener('click', event => {
    if (swiped && event.detail && event.target.closest('a')) event.preventDefault();
    swiped = false;
  }, true);
  slider.addEventListener('focusin', scheduleSlide);
  slider.addEventListener('focusout', () => setTimeout(scheduleSlide, 0));
  document.addEventListener('visibilitychange', scheduleSlide);
  updatePlayback();

}

// Reveal each heading once. Keep content visible without JavaScript.
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const headings = document.querySelectorAll('.editorial-section .vm-section-heading, .vd-shelf > h2, .vd-related > h2, .olive-quote > p, .vd-newsletter h2');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(({target, isIntersecting}) => {
      if (!isIntersecting) return;
      target.classList.add('vd-revealed');
      observer.unobserve(target);
    });
  }, { threshold: .28 });
  headings.forEach(heading => observer.observe(heading));

  const cardObserver = new IntersectionObserver(entries => {
    entries.forEach(({target, isIntersecting}) => {
      if (!isIntersecting || target.closest('.is-dragging')) return;
      target.classList.add('vd-revealed-card');
      cardObserver.unobserve(target);
    });
  }, { threshold: .25 });
  const observeCards = shelf => {
    shelf.querySelectorAll('.vm-product-card').forEach((card, index) => {
      card.style.setProperty('--vd-card-delay', (Math.min(index, 3) * 65) + 'ms');
      cardObserver.observe(card);
    });
  };
  document.querySelectorAll('.vd-shelf, .vd-related').forEach(observeCards);
  const catalog = document.querySelector('[data-discovery-results]');
  if (catalog) {
    new MutationObserver(() => observeCards(catalog)).observe(catalog, { childList: true });
    observeCards(catalog);
  }
}


// The app does not expose a shadow part for its product thumbnail.
customElements.whenDefined('wl-page').then(() => {
  document.querySelectorAll('wl-page').forEach(page => {
    if (!page.shadowRoot) return;
    const style = document.createElement('style');
    style.textContent = '.wl-item > .wl-media { aspect-ratio: 3 / 4; background: white; } .wl-item > .wl-media img { object-fit: contain; }';
    page.shadowRoot.append(style);
    setupWishlistSharing(page);
  });
});

function setupWishlistSharing(page) {
  const heading = page.closest('.sf-content-page')?.querySelector('h1');
  const shared = Boolean(new URL(location.href).searchParams.get('wl_share'));
  const message = 'Olá, separei alguns vinhos da *Videira Vinhoteca*. Dá uma olhada na minha lista de favoritos!';
  const shareText = url => message + '\n\n*Confira:* ' + url;
  const root = page.shadowRoot;
  const shareTitle = 'Lista de favoritos compartilhada';
  if (shared && heading) {
    heading.textContent = shareTitle;
    document.title = shareTitle + ' — Videira Vinhoteca';
  }

  const wishlistUrl = value => {
    try {
      const url = new URL(value);
      return url.origin === location.origin && url.pathname === location.pathname &&
        url.searchParams.get('wl_share') ? url.href : null;
    } catch {
      return null;
    }
  };

  const update = () => {
    const listTitle = root.querySelector('[part="title"]');
    if (shared && listTitle?.textContent === 'My wishlist') listTitle.textContent = 'Vinhos da lista';
    root.querySelectorAll('[part="share"] a[href]').forEach(link => {
      const url = new URL(link.href);
      if (link.dataset.videiraShare === link.href) return;
      if (url.hostname === 'wa.me') {
        const address = wishlistUrl(url.searchParams.get('text')?.match(/https?:[^\s]+$/)?.[0]);
        if (address) url.searchParams.set('text', shareText(address));
      } else if (url.protocol === 'mailto:' && wishlistUrl(url.searchParams.get('body'))) {
        url.searchParams.set('body', shareText(url.searchParams.get('body')));
      } else if (wishlistUrl(url.searchParams.get('url'))) {
        if (url.searchParams.has('text')) url.searchParams.set('text', message);
        if (url.searchParams.has('description')) url.searchParams.set('description', message);
      }
      link.href = url.href;
      link.dataset.videiraShare = link.href;
    });
  };
  new MutationObserver(update).observe(root, { subtree: true, childList: true, characterData: true });
  update();
  if (shared) return;

  // The app passes its generated list URL directly to the browser share APIs.
  if (typeof navigator.share === 'function') {
    const share = navigator.share.bind(navigator);
    navigator.share = data => wishlistUrl(data?.url) ? share({ title: data.title, text: shareText(data.url) }) : share(data);
  }
  if (typeof navigator.clipboard?.writeText === 'function') {
    const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = value => wishlistUrl(value) ? writeText(shareText(value)) : writeText(value);
  }
}

// Keep the app above the newsletter if Shopify still serves the editor's layout.
const instagramFeed = document.querySelector('.videira-home-nova .repocean-igfc');
if (instagramFeed) {
  const feedSection = instagramFeed.closest('.shopify-section');
  const newsletter = document.querySelector('.vd-newsletter')?.closest('.shopify-section');
  if (feedSection && newsletter &&
      newsletter.compareDocumentPosition(feedSection) & Node.DOCUMENT_POSITION_FOLLOWING) {
    newsletter.before(feedSection);
  }
  const title = instagramFeed.querySelector('.repocean-igfc__heading');
  const subtitle = instagramFeed.querySelector('.repocean-igfc__subheading');
  const button = instagramFeed.querySelector('.repocean-igfc__button');
  if (title?.textContent.includes('Follow us')) title.textContent = 'Siga a Videira no Instagram';
  if (subtitle?.textContent.includes('Join our community')) subtitle.textContent = '@videiravinhoteca';
  if (button?.textContent.trim() === 'Visitar Instagram') button.textContent = 'Seguir no Instagram';
}
