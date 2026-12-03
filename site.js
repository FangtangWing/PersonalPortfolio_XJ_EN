const dialog = document.querySelector('#detail');
const previewButton = document.querySelector('#featured-open');
const previewImage = document.querySelector('#featured-image');
const previewTitle = document.querySelector('#featured-title');
const tabs = Array.from(document.querySelectorAll('.entries [role="tab"]'));

function panelFor(tab) {
  return document.getElementById(tab.getAttribute('aria-controls'));
}

function selectProject(tab) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    panelFor(item).hidden = !selected;
  }

  const panel = panelFor(tab);
  const title = panel.querySelector('h3').textContent;
  previewImage.src = './media/' + panel.dataset.image;
  previewImage.alt = panel.dataset.alt;
  previewTitle.textContent = title;
  previewButton.setAttribute('aria-label', 'Open ' + title + ' placeholder preview');
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectProject(tab));
  tab.addEventListener('keydown', event => {
    let next;
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % tabs.length; break;
      case 'ArrowUp': next = (index + tabs.length - 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectProject(tabs[next]);
    tabs[next].focus();
  });
});

previewButton.addEventListener('click', () => {
  const panel = document.querySelector('.project-panel:not([hidden])');
  const image = document.querySelector('#detail-image');
  image.src = previewImage.src;
  image.alt = previewImage.alt;
  document.querySelector('#detail-title').textContent = previewTitle.textContent;
  document.querySelector('#detail-copy').textContent = panel.querySelector('.project-text p').textContent;
  dialog.showModal();
});

document.querySelector('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
