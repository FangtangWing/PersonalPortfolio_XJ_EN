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

// Longer galleries scroll in groups of three prints.
for (const stack of document.querySelectorAll('.photo-stack')) {
  const cards = Array.from(stack.children);
  if (cards.length <= 3) continue;
  const gallery = stack.parentElement;
  gallery.classList.add('scrolling-gallery');
  gallery.tabIndex = 0;
  for (let start = 3; start < cards.length; start += 3) {
    const page = document.createElement('div');
    page.className = 'photo-stack';
    page.append(...cards.slice(start, start + 3));
    gallery.append(page);
  }
}
