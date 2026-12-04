const tabs = Array.from(document.querySelectorAll('.entries [role="tab"]'));

function selectProject(tab, updateAddress = true) {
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
    if (tab.id === 'tab-port' && !portBreakdown.hidden) url.searchParams.set('view', 'details');
    else url.searchParams.delete('view');
    if (tab.id !== 'tab-port' && url.hash === '#port-reading') url.hash = '';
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

const portOverview = document.getElementById('port-overview');
const portBreakdown = document.getElementById('port-breakdown');
const portOpen = portOverview.querySelector('.port-open');
const portBack = portBreakdown.querySelector('.port-back');

function setPortDetails(open) {
  portOverview.hidden = open;
  portBreakdown.hidden = !open;
}

for (const link of [portOpen, portBack]) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const open = link === portOpen;
    setPortDetails(open);
    const url = new URL(window.location.href);
    url.searchParams.set('project', 'port');
    if (open) url.searchParams.set('view', 'details');
    else url.searchParams.delete('view');
    url.hash = 'port-reading';
    history.pushState(null, '', url);
    if (open) {
      document.getElementById('port-breakdown-heading').focus({ preventScroll: true });
      const reading = document.getElementById('port-reading');
      const top = reading.getBoundingClientRect().top;
      const margin = parseFloat(getComputedStyle(reading).scrollMarginTop);
      if (top < margin || top > window.innerHeight * .6) window.scrollBy(0, top - margin);
    } else {
      portOpen.focus();
    }
  });
}

function selectProjectFromAddress() {
  const params = new URLSearchParams(location.search);
  const requested = params.get('project');
  setPortDetails(requested === 'port' && params.get('view') === 'details');
  selectProject(tabs.find(tab => tab.id === 'tab-' + requested) || tabs[0], false);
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
    image.src = photo.href;
    status.textContent = `Image ${photoIndex + 1} of ${galleryPhotos.length}`;
  }

  for (const gallery of document.querySelectorAll('.project-gallery')) {
    const photos = Array.from(gallery.querySelectorAll('a.photo-card[href]'));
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

    for (const [index, link] of openers.entries()) {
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
  }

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
  });
}
