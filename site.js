const tabs = Array.from(document.querySelectorAll('.entries [role="tab"]'));

function selectProject(tab, updateAddress = true) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  }
  if (updateAddress) {
    const url = new URL(window.location.href);
    url.searchParams.set('project', tab.id.slice(4));
    history.replaceState(null, '', url);
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectProject(tab));
  tab.addEventListener('keydown', event => {
    let next;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % tabs.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index + tabs.length - 1) % tabs.length;
        break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectProject(tabs[next]);
    tabs[next].focus();
  });
});

const requested = new URLSearchParams(location.search).get('project');
selectProject(tabs.find(tab => tab.id === 'tab-' + requested) || tabs[0], false);

function setupPhotoGallery(gallery) {
  const stack = gallery.querySelector('.photo-stack');
  const cards = Array.from(stack.querySelectorAll('.photo-card'));
  if (!cards.length) return;

  const footer = gallery.querySelector('.gallery-footer') || gallery;
  const original = footer.querySelector('.gallery-original');
  const currentLabel = original?.querySelector('.gallery-current');
  function syncOriginal(card) {
    if (!original) return;
    original.hidden = !card.matches('a[href]');
    if (original.hidden) return;
    original.href = card.href;
    if (currentLabel) currentLabel.textContent = card.dataset.label ? ' · ' + card.dataset.label : '';
  }

  const pagination = document.createElement('div');
  pagination.className = 'gallery-pagination';
  const track = document.createElement('div');
  track.className = 'gallery-dots';
  pagination.append(track);
  footer.append(pagination);

  if (cards.length === 1) {
    syncOriginal(cards[0]);
    cards[0].dataset.depth = '0';
    cards[0].dataset.current = 'true';
    pagination.setAttribute('role', 'img');
    pagination.setAttribute('aria-label', '1 image');
    const indicator = document.createElement('span');
    indicator.className = 'gallery-dot';
    indicator.setAttribute('aria-current', 'true');
    track.append(indicator);
    return;
  }

  pagination.setAttribute('role', 'group');
  pagination.setAttribute('aria-label', 'Choose a photo');
  const dots = cards.map((card, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'gallery-dot';
    const name = card.dataset.label || card.querySelector('img')?.alt;
    dot.setAttribute('aria-label', `Photo ${index + 1} of ${cards.length}${name ? ': ' + name : ''}`);
    dot.addEventListener('click', () => select(index));
    track.append(dot);
    return dot;
  });
  const counter = document.createElement('span');
  if (cards.length > 3) {
    counter.className = 'gallery-count';
    counter.setAttribute('aria-hidden', 'true');
    pagination.append(counter);
  }

  let current = 0;
  let firstVisible = 0;
  function revealCurrentDot() {
    if (!track.clientWidth || track.scrollWidth <= track.clientWidth) return;
    const left = track.getBoundingClientRect().left + track.clientLeft;
    const right = left + track.clientWidth;
    const dot = dots[current].getBoundingClientRect();
    if (dot.left < left) track.scrollLeft += dot.left - left;
    else if (dot.right > right) track.scrollLeft += dot.right - right;
  }

  function select(index) {
    const previouslyFocused = document.activeElement;
    current = (index + cards.length) % cards.length;
    syncOriginal(cards[current]);
    if (current < firstVisible) firstVisible = current;
    if (current >= firstVisible + 3) firstVisible = current - 2;

    cards.forEach((card, i) => {
      const depth = i - firstVisible;
      card.hidden = depth < 0 || depth > 2;
      if (card.hidden) delete card.dataset.depth;
      else card.dataset.depth = String(depth);
      if (i === current) card.dataset.current = 'true';
      else delete card.dataset.current;
      dots[i].tabIndex = i === current ? 0 : -1;
      if (i === current) dots[i].setAttribute('aria-current', 'true');
      else dots[i].removeAttribute('aria-current');
    });
    if (cards.length > 3) counter.textContent = `${current + 1} / ${cards.length}`;
    if (dots.includes(previouslyFocused)) dots[current].focus({ preventScroll: true });
    if (cards.includes(previouslyFocused) && previouslyFocused.hidden) focusCurrentPhoto();
    revealCurrentDot();
  }

  function focusCurrentPhoto() {
    const target = cards[current].matches('a[href]') ? cards[current] : dots[current];
    target.focus({ preventScroll: true });
  }

  select(0);
  new ResizeObserver(revealCurrentDot).observe(track);
  stack.addEventListener('focusin', event => {
    const index = cards.indexOf(event.target);
    if (index >= 0 && index !== current) select(index);
  });
  gallery.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    let next;
    switch (event.key) {
      case 'ArrowRight': next = current + 1; break;
      case 'ArrowLeft': next = current - 1; break;
      case 'Home': next = 0; break;
      case 'End': next = cards.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const fromPhoto = cards.includes(event.target);
    select(next);
    if (fromPhoto) focusCurrentPhoto();
  });

  let start = null;
  let suppressClickUntil = 0;
  stack.addEventListener('touchstart', event => {
    const point = event.touches[0];
    start = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
    suppressClickUntil = 0;
  }, { passive: true });
  stack.addEventListener('touchcancel', () => { start = null; }, { passive: true });
  stack.addEventListener('touchend', event => {
    if (!start) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    start = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (event.cancelable) event.preventDefault();
    suppressClickUntil = performance.now() + 500;
    select(current + (dx < 0 ? 1 : -1));
  }, { passive: false });
  stack.addEventListener('click', event => {
    if (event.detail !== 0 && performance.now() < suppressClickUntil) event.preventDefault();
  });
}

document.querySelectorAll('.project-gallery').forEach(setupPhotoGallery);
