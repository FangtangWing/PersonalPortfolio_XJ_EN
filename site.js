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

function selectProjectFromAddress() {
  const requested = new URLSearchParams(location.search).get('project');
  selectProject(tabs.find(tab => tab.id === 'tab-' + requested) || tabs[0], false);
}
selectProjectFromAddress();
window.addEventListener('popstate', selectProjectFromAddress);

// Each sheet holds up to three prints. The dots open the individual originals.
for (const stack of document.querySelectorAll('.photo-stack')) {
  const cards = Array.from(stack.children);
  if (cards.length <= 3) continue;
  const gallery = stack.parentElement;
  const sheets = document.createElement('div');
  sheets.className = 'scrolling-gallery';
  sheets.tabIndex = 0;
  sheets.setAttribute('role', 'group');
  sheets.setAttribute('aria-label', 'Image sheets');
  gallery.append(sheets);
  sheets.append(stack);
  for (let start = 3; start < cards.length; start += 3) {
    const page = document.createElement('div');
    page.className = 'photo-stack';
    page.append(...cards.slice(start, start + 3));
    sheets.append(page);
  }
  const photos = cards.filter(card => card.matches('a[href]'));
  if (photos.length <= 3) continue;
  const shortcuts = document.createElement('div');
  shortcuts.className = 'gallery-shortcuts';
  photos.forEach((photo, index) => {
    const link = document.createElement('a');
    link.href = photo.href;
    link.setAttribute('aria-label', `Open image ${index + 1} of ${photos.length}: ${photo.querySelector('img').alt}`);
    shortcuts.append(link);
  });
  gallery.append(shortcuts);
}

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
    photoIndex = (index + galleryPhotos.length) % galleryPhotos.length;
    const photo = galleryPhotos[photoIndex];
    imagePreview.classList.toggle('preview-renderer', photo.classList.contains('render-photo'));
    image.alt = photo.querySelector('img').alt;
    image.src = photo.href;
    status.textContent = `Image ${photoIndex + 1} of ${galleryPhotos.length}`;
  }

  for (const gallery of document.querySelectorAll('.project-gallery')) {
    const photos = Array.from(gallery.querySelectorAll('a.photo-card[href]'));
    const shortcuts = Array.from(gallery.querySelectorAll('.gallery-shortcuts a'));
    for (const link of [...photos, ...shortcuts]) {
      const index = link.classList.contains('photo-card') ? photos.indexOf(link) : shortcuts.indexOf(link);
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', 'image-preview');
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        galleryPhotos = photos;
        opener = link;
        previous.hidden = next.hidden = photos.length < 2;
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
    if (previous.hidden || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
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
