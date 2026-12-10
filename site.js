const projectGroups = Array.from(document.querySelectorAll('.entries[role="tablist"]'), list =>
  Array.from(list.querySelectorAll('[role="tab"]:enabled'))
);

const personalTabList = document.querySelector('#personal-project-tabs');
const personalTabs = projectGroups.find(tabs => tabs[0]?.parentElement === personalTabList);
const workCategories = Array.from(document.querySelectorAll('.work-category'));
const workEmpty = document.querySelector('#personal-projects-empty');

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
  if (updateAddress) {
    const url = new URL(window.location.href);
    url.searchParams.set('project', tab.id.slice(4));
    url.searchParams.delete('category');
    const breakdown = document.getElementById(tab.getAttribute('aria-controls')).querySelector('[data-breakdown]');
    if (breakdown && !breakdown.hidden) url.searchParams.set('view', 'details');
    else url.searchParams.delete('view');
    const anchor = document.getElementById(url.hash.slice(1));
    const section = tab.closest('.work');
    const linkedPanel = anchor?.closest('.project-panel');
    if (section.id === 'practice' || (anchor?.closest('.work') && !section.contains(anchor))) url.hash = section.id;
    else if (linkedPanel && linkedPanel.id !== tab.getAttribute('aria-controls')) url.hash = '';
    history.replaceState(null, '', url);
  }
}

for (const tabs of projectGroups) {
  tabs.forEach(tab => {
    tab.addEventListener('click', () => selectProject(tabs, tab));
    if (tabs.length === 1) return;
    tab.addEventListener('keydown', event => {
      const visibleTabs = tabs.filter(item => !item.hidden);
      const visibleIndex = visibleTabs.indexOf(tab);
      if (visibleTabs.length < 2 || visibleIndex < 0) return;
      let next;
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
          next = (visibleIndex + 1) % visibleTabs.length;
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
          next = (visibleIndex + visibleTabs.length - 1) % visibleTabs.length;
          break;
        case 'Home': next = 0; break;
        case 'End': next = visibleTabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      selectProject(tabs, visibleTabs[next]);
      visibleTabs[next].focus();
    });
  });
}

function showWorkCategory(button, requestedTab, updateAddress = true) {
  const category = button.dataset.category;
  for (const item of workCategories) {
    item.setAttribute('aria-pressed', String(item === button));
  }
  for (const tab of personalTabs) {
    tab.hidden = tab.dataset.category !== category;
  }

  const visibleTabs = personalTabs.filter(tab => !tab.hidden);
  const tab = requestedTab ?? visibleTabs.find(item => item.getAttribute('aria-selected') === 'true') ?? visibleTabs[0];
  personalTabList.hidden = !tab;
  workEmpty.hidden = Boolean(tab);
  selectProject(personalTabs, tab, Boolean(tab) && updateAddress);

  if (!tab && updateAddress) {
    const url = new URL(window.location.href);
    url.searchParams.delete('project');
    url.searchParams.delete('view');
    url.searchParams.set('category', category);
    url.hash = 'work';
    history.replaceState(null, '', url);
  }
}

for (const button of workCategories) {
  button.addEventListener('click', () => showWorkCategory(button));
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
  const requested = params.get('project');
  for (const reader of readers) {
    setReaderView(reader, requested === reader.dataset.projectReader && params.get('view') === 'details');
  }
  const personalTab = personalTabs.find(tab => tab.id === 'tab-' + requested);
  if (personalTab || !requested) {
    const category = personalTab?.dataset.category ?? params.get('category');
    const button = workCategories.find(item => item.dataset.category === category) ?? workCategories[0];
    showWorkCategory(button, personalTab, false);
  }

  for (const tabs of projectGroups) {
    if (tabs === personalTabs) continue;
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

const imagePreview = document.querySelector('.image-preview');
if (imagePreview && typeof imagePreview.showModal === 'function') {
  const frame = imagePreview.querySelector('.preview-frame');
  const close = imagePreview.querySelector('.preview-close');
  const previous = imagePreview.querySelector('.preview-prev');
  const next = imagePreview.querySelector('.preview-next');
  const status = imagePreview.querySelector('.preview-status');
  const caption = imagePreview.querySelector('.preview-caption');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const image = new Image();
  image.decoding = 'async';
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
    image.alt = photo.querySelector('img').alt;
    image.src = reducedMotion.matches && photo.dataset.still ? photo.dataset.still : photo.href;
    const title = opener.closest('#port-breakdown') ? '' : photo.dataset.caption || '';
    if (caption) {
      caption.textContent = title;
      caption.hidden = !title;
    }
    status.textContent = [`Image ${photoIndex + 1} of ${galleryPhotos.length}`, title].filter(Boolean).join('. ');
  }

  for (const gallery of document.querySelectorAll('.project-gallery, [data-preview-group]')) {
    const photos = Array.from(gallery.querySelectorAll('a.photo-card[href], :scope > a[href]'));
    const visibleCount = 3;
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
        frame.replaceChildren(image);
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

  reducedMotion.addEventListener('change', () => {
    if (imagePreview.open && galleryPhotos[photoIndex]?.dataset.still) showPhoto(photoIndex);
  });

  close.addEventListener('click', () => imagePreview.close());
  previous.addEventListener('click', () => showPhoto(photoIndex - 1));
  next.addEventListener('click', () => showPhoto(photoIndex + 1));
  imagePreview.addEventListener('keydown', event => {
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
    frame.replaceChildren();
    image.removeAttribute('src');
    status.textContent = '';
    if (caption) {
      caption.textContent = '';
      caption.hidden = true;
    }
  });
}
