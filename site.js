const projects = [
  { title: 'Rendering', image: 'surface', alt: 'Abstract turquoise wireframe surface on a dark background', copy: 'This placeholder is reserved for a rendering project. Images and a shader breakdown will appear here.' },
  { title: 'Procedural environments', image: 'terrain', alt: 'Amber contour lines forming a stepped landscape', copy: 'This placeholder is reserved for a procedural environment. Images and a breakdown of the generation process will appear here.' },
  { title: 'Real-time effects', image: 'particles', alt: 'Lavender particles flowing across a dark background', copy: 'This placeholder is reserved for a real-time effect. An effect preview and a breakdown of its construction will appear here.' }
];

const dialog = document.querySelector('#detail');
const featuredButton = document.querySelector('#featured-open');
const switches = document.querySelectorAll('[data-slide]');

function showImage(image, project) {
  image.src = './media/' + project.image + '.png';
  image.alt = project.alt;
}

switches.forEach(button => {
  button.addEventListener('click', () => {
    const index = button.dataset.slide;
    const project = projects[index];
    showImage(document.querySelector('#featured-image'), project);
    document.querySelector('#featured-title').textContent = project.title;
    featuredButton.dataset.project = index;
    featuredButton.setAttribute('aria-label', 'View ' + project.title + ' placeholder');
    switches.forEach(control => control.setAttribute('aria-pressed', String(control === button)));
  });
});

document.querySelectorAll('[data-project]').forEach(button => {
  button.addEventListener('click', () => {
    const project = projects[button.dataset.project];
    showImage(document.querySelector('#detail-image'), project);
    document.querySelector('#detail-title').textContent = project.title;
    document.querySelector('#detail-copy').textContent = project.copy;
    dialog.showModal();
  });
});
document.querySelector('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
