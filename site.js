const tabs = Array.from(document.querySelectorAll('.entries [role="tab"]'));
const nextLink = document.querySelector('.next-project');
const progress = document.querySelector('.project-progress');

function selectProject(tab, updateAddress = true) {
  const index = tabs.indexOf(tab);
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  }
  const next = tabs[(index + 1) % tabs.length];
  progress.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(tabs.length).padStart(2, '0');
  nextLink.querySelector('strong').textContent = next.querySelector('.entry-title').textContent;
  nextLink.href = '?project=' + next.id.slice(4) + '#work';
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
nextLink.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const active = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
  const nextTab = tabs[(active + 1) % tabs.length];
  selectProject(nextTab);
  if (event.detail === 0) {
    document.getElementById(nextTab.getAttribute('aria-controls')).focus({ preventScroll: true });
  }
});
