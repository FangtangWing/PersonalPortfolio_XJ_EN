const projectGroups = Array.from(document.querySelectorAll('.entries[role="tablist"]'), list =>
  Array.from(list.querySelectorAll('[role="tab"]:enabled'))
);

function selectProject(tabs, tab, updateAddress = true) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute('aria-controls'));
    if (!selected && !panel.hidden) {
      for (const video of panel.querySelectorAll('video')) video.pause();
    }
    panel.hidden = !selected;
  }
  const section = tab.closest('.work');
  const scrollCue = section.querySelector(':scope > .project-scroll');
  if (scrollCue) scrollCue.hash = '#' + tab.getAttribute('aria-controls');
  if (updateAddress) {
    const url = new URL(window.location.href);
    url.searchParams.set('project', tab.id.slice(4));
    const breakdown = document.getElementById(tab.getAttribute('aria-controls')).querySelector('[data-breakdown]');
    if (breakdown && !breakdown.hidden) url.searchParams.set('view', 'details');
    else url.searchParams.delete('view');
    const anchor = document.getElementById(url.hash.slice(1));
    const linkedPanel = anchor?.closest('.project-panel');
    if (section.id === 'practice' || (anchor?.closest('.work') && !section.contains(anchor))) url.hash = section.id;
    else if (linkedPanel && linkedPanel.id !== tab.getAttribute('aria-controls')) url.hash = '';
    history.replaceState(null, '', url);
  }
}

for (const tabs of projectGroups) {
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectProject(tabs, tab));
    if (tabs.length === 1) return;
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
      selectProject(tabs, tabs[next]);
      tabs[next].focus();
    });
  });
}

const readers = document.querySelectorAll('[data-project-reader]');

function setReaderView(reader, open) {
  const overview = reader.querySelector('[data-overview]');
  const breakdown = reader.querySelector('[data-breakdown]');
  const outgoing = open ? overview : breakdown;
  if (!outgoing.hidden) {
    for (const video of outgoing.querySelectorAll('video')) video.pause();
  }
  overview.hidden = open;
  breakdown.hidden = !open;
}

for (const reader of readers) {
  const openLink = reader.querySelector('.port-open');
  const backLink = reader.querySelector('.port-back');
  reader.querySelector('.reader-back-to-top')?.addEventListener('click', () => {
    const breakdown = reader.querySelector('[data-breakdown]');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    breakdown.focus({ preventScroll: true });
    breakdown.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  });
  for (const link of [openLink, backLink]) {
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const open = link === openLink;
      setReaderView(reader, open);
      history.pushState(null, '', link.href);
      if (open) {
        reader.querySelector('[data-breakdown] h4').focus({ preventScroll: true });
        const top = reader.getBoundingClientRect().top;
        const margin = parseFloat(getComputedStyle(reader).scrollMarginTop);
        if (top < margin || top > innerHeight * .6) window.scrollBy(0, top - margin);
      } else {
        openLink.focus();
      }
    });
  }
}

function selectProjectFromAddress() {
  const params = new URLSearchParams(location.search);
  const project = params.get('project');
  const requested = project === 'materials' ? 'procedural' : project === 'modeling' ? 'assets' : project;
  for (const reader of readers) {
    setReaderView(reader, requested === reader.dataset.projectReader && params.get('view') === 'details');
  }
  for (const tabs of projectGroups) {
    const requestedTab = tabs.find(tab => tab.id === 'tab-' + requested);
    if (requestedTab) selectProject(tabs, requestedTab, false);
    else if (!requested && tabs.length) selectProject(tabs, tabs[0], false);
  }
}

// Older capstone links point to the first project section.
if (location.hash === '#work' && new URLSearchParams(location.search).get('project') === 'horror') {
  history.replaceState(null, '', location.search + '#team');
}
selectProjectFromAddress();
window.addEventListener('popstate', selectProjectFromAddress);

const reducedMediaMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionLoops = document.querySelectorAll('video[data-motion-loop]');
const visibleLoops = new Set();

function syncLoop(video) {
  if (!visibleLoops.has(video) || reducedMediaMotion.matches || document.hidden) {
    video.pause();
    if (reducedMediaMotion.matches && video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
    return;
  }
  if (!video.hasAttribute('src')) video.src = video.closest('a').href;
  video.play().catch(() => {});
}

const visibility = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) visibleLoops.add(entry.target);
    else visibleLoops.delete(entry.target);
    syncLoop(entry.target);
  }
});
motionLoops.forEach(video => visibility.observe(video));
reducedMediaMotion.addEventListener('change', () => motionLoops.forEach(syncLoop));
document.addEventListener('visibilitychange', () => motionLoops.forEach(syncLoop));

const scrollCueVisibility = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('is-in-view', entry.isIntersecting);
});
document.querySelectorAll('.project-scroll, .practice-scroll').forEach(cue => scrollCueVisibility.observe(cue));

const practiceIndex = document.querySelector('.practice-index');
if (practiceIndex) {
  const practiceTabs = projectGroups.find(tabs => tabs[0]?.closest('#practice'));

  function scrollToPracticeItem(hash, moveFocus = false) {
    const target = document.getElementById(hash.slice(1));
    const panel = target?.closest('.practice-panel');
    if (!panel || panel.hidden) return;

    panel.scrollTop += target.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    panel.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (moveFocus) target.focus({ preventScroll: true });
  }

  practiceIndex.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const destination = new URL(link.href);
    const tab = practiceTabs.find(item => item.id === 'tab-' + destination.searchParams.get('project'));
    if (!tab) return;

    event.preventDefault();
    selectProject(practiceTabs, tab, false);
    if (destination.href !== location.href) history.pushState(null, '', destination);
    scrollToPracticeItem(destination.hash, true);
  });

  const restorePracticeItem = () => requestAnimationFrame(() => scrollToPracticeItem(location.hash));
  restorePracticeItem();
  window.addEventListener('popstate', restorePracticeItem);
}

const practiceScroll = document.querySelector('.practice-scroll');
if (practiceScroll) {
  const display = practiceScroll.closest('.practice-display');
  const activePanel = () => display.querySelector('.practice-panel:not([hidden])');

  function syncPracticeScroll() {
    const panel = activePanel();
    if (!panel) return;
    const hasMore = panel.scrollHeight - panel.clientHeight - panel.scrollTop > 2;
    if (!hasMore && document.activeElement === practiceScroll) panel.focus({ preventScroll: true });
    practiceScroll.hidden = !hasMore;
    practiceScroll.setAttribute('aria-controls', panel.id);
  }

  practiceScroll.addEventListener('click', () => {
    const panel = activePanel();
    if (!panel) return;
    panel.focus({ preventScroll: true });
    panel.scrollBy({
      top: panel.clientHeight * .82,
      behavior: reducedMediaMotion.matches ? 'instant' : 'smooth',
    });
  });
  display.addEventListener('scroll', syncPracticeScroll, { capture: true, passive: true });

  const sizeObserver = new ResizeObserver(syncPracticeScroll);
  for (const panel of display.querySelectorAll('.practice-panel')) {
    sizeObserver.observe(panel);
    for (const child of panel.children) sizeObserver.observe(child);
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-revealed');
        reveal.unobserve(entry.target);
      }
    }, { root: panel, threshold: .15 });
    panel.querySelectorAll('.practice-study ~ .practice-study').forEach(study => reveal.observe(study));
  }
  syncPracticeScroll();
}

const imagePreview = document.querySelector('.image-preview');
if (imagePreview && typeof imagePreview.showModal === 'function') {
  const frame = imagePreview.querySelector('.preview-frame');
  const close = imagePreview.querySelector('.preview-close');
  const previous = imagePreview.querySelector('.preview-prev');
  const next = imagePreview.querySelector('.preview-next');
  const status = imagePreview.querySelector('.preview-status');
  const caption = imagePreview.querySelector('.preview-caption');
  const image = new Image();
  image.decoding = 'async';
  const video = document.createElement('video');
  video.controls = true;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;

  function releaseVideo() {
    if (!video.hasAttribute('src')) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  let galleryPhotos = [];
  let photoIndex = 0;
  let opener;

  function showPhoto(index) {
    if (index < 0 || index >= galleryPhotos.length) return;
    photoIndex = index;
    const focused = document.activeElement;
    previous.hidden = index === 0;
    next.hidden = index === galleryPhotos.length - 1;
    if (focused === previous && previous.hidden) (next.hidden ? close : next).focus();
    if (focused === next && next.hidden) (previous.hidden ? close : previous).focus();
    const photo = galleryPhotos[photoIndex];
    imagePreview.classList.toggle('preview-renderer', photo.classList.contains('render-photo'));
    const still = photo.dataset.still;
    const description = photo.querySelector('img')?.alt || photo.querySelector('video')?.getAttribute('aria-label') || '';
    releaseVideo();
    if (photo.hasAttribute('data-clip') && !reducedMediaMotion.matches) {
      video.setAttribute('aria-label', description);
      video.poster = still || '';
      video.src = photo.href;
      frame.replaceChildren(video);
      video.play().catch(() => {});
    } else {
      image.alt = description;
      image.src = reducedMediaMotion.matches && still ? still : photo.href;
      frame.replaceChildren(image);
    }
    const title = opener.closest('#port-breakdown') ? '' : photo.dataset.caption || '';
    if (caption) {
      caption.textContent = title;
      caption.hidden = !title;
    }
    status.textContent = [`Image ${photoIndex + 1} of ${galleryPhotos.length}`, title].filter(Boolean).join('. ');
  }

  for (const gallery of document.querySelectorAll('.project-gallery, [data-preview-group]')) {
    const photos = Array.from(gallery.querySelectorAll('a.photo-card[href], :scope > a[href]'));
    const visibleCount = gallery.matches('.practice-panel') ? photos.length : 3;
    const openers = photos.slice(0, visibleCount);
    const extraCount = photos.length - visibleCount;
    if (extraCount > 0) {
      const more = document.createElement('a');
      more.className = 'gallery-more';
      more.href = photos[visibleCount].href;
      more.textContent = `+${extraCount}`;
      more.setAttribute('aria-label', `View ${extraCount} more ${extraCount === 1 ? 'image' : 'images'}`);
      for (const extra of photos.slice(visibleCount)) extra.remove();
      const lastPrint = openers[visibleCount - 1];
      const card = document.createElement('div');
      card.className = 'photo-card counted-print';
      lastPrint.replaceWith(card);
      lastPrint.classList.replace('photo-card', 'gallery-image');
      card.append(lastPrint, more);
      openers.push(more);
    }

    function bindOpener(link, index) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', 'image-preview');
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        galleryPhotos = photos;
        opener = link;
        showPhoto(index);
        imagePreview.showModal();
      });
    }

    openers.forEach(bindOpener);
    if (gallery.hasAttribute('data-preview-group')) continue;
    const panel = gallery.closest('.project-panel');
    for (const link of panel.querySelectorAll('a[data-gallery-id]')) {
      const index = photos.findIndex(photo => photo.dataset.photoId === link.dataset.galleryId);
      if (index >= 0) bindOpener(link, index);
    }
  }

  reducedMediaMotion.addEventListener('change', () => {
    if (imagePreview.open && galleryPhotos[photoIndex]?.dataset.still) showPhoto(photoIndex);
  });

  close.addEventListener('click', () => imagePreview.close());
  previous.addEventListener('click', () => showPhoto(photoIndex - 1));
  next.addEventListener('click', () => showPhoto(photoIndex + 1));
  imagePreview.addEventListener('keydown', event => {
    if (event.target === video) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showPhoto(photoIndex + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  imagePreview.addEventListener('click', event => {
    if (event.target === imagePreview) imagePreview.close();
  });
  imagePreview.addEventListener('close', () => {
    if (imagePreview.open) return;
    opener?.focus({ preventScroll: true });
    releaseVideo();
    frame.replaceChildren();
    image.removeAttribute('src');
    status.textContent = '';
    if (caption) {
      caption.textContent = '';
      caption.hidden = true;
    }
  });
}
