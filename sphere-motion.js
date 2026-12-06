(() => {
  const canvas = document.querySelector('.sphere-canvas');
  if (!canvas || typeof window.createSphereRenderer !== 'function') return;
  let renderer;
  try {
    renderer = window.createSphereRenderer(canvas);
  } catch {
    return;
  }
  if (!renderer) return;

  const stage = canvas.parentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const limit = (value, min, max) => Math.min(max, Math.max(min, value));
  const pitchLimit = .62;
  const keyStep = Math.PI / 18;
  let yaw = 0;
  let pitch = 0;
  let yawVelocity = 0;
  let pitchVelocity = 0;
  let paused = false;
  let visible = false;
  let drag = null;
  let frame = 0;
  let lastDraw = 0;
  let diameter = 0;
  let pixelRatio = 0;
  let needsSize = true;
  let failed = false;
  canvas.hidden = false;
  canvas.addEventListener('webglcontextlost', () => {
    failed = true;
    canvas.hidden = true;
    stage.classList.remove('sphere-ready');
  });

  function schedule() {
    if (!frame && !failed && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function draw(time) {
    frame = 0;
    if (document.hidden || !visible) return;
    const auto = !paused && !motion.matches && !drag;
    // Keep the slow printed texture at 30 fps. Dragging follows the display refresh rate.
    if (auto && !needsSize && lastDraw && time - lastDraw < 31) {
      schedule();
      return;
    }
    const dt = lastDraw ? Math.min((time - lastDraw) / 1000, .06) : 0;
    lastDraw = time;
    if (auto) {
      yaw += (.095 + yawVelocity) * dt;
      pitch = limit(pitch + pitchVelocity * dt, -pitchLimit, pitchLimit);
      const damping = Math.exp(-6.5 * dt);
      yawVelocity *= damping;
      pitchVelocity *= damping;
    }
    try {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (needsSize || !diameter || ratio !== pixelRatio) {
        const width = canvas.getBoundingClientRect().width;
        if (!width) {
          lastDraw = 0;
          return;
        }
        if (width !== diameter || ratio !== pixelRatio) renderer.resize(width, ratio);
        diameter = width;
        pixelRatio = ratio;
        needsSize = false;
      }
      renderer.draw(yaw, pitch);
      stage.classList.add('sphere-ready');
    } catch {
      failed = true;
      canvas.hidden = true;
      stage.classList.remove('sphere-ready');
      return;
    }
    if (auto) schedule();
  }

  function clearMomentum() {
    yawVelocity = 0;
    pitchVelocity = 0;
  }

  function endDrag(event) {
    if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.id)) return;
    const {id, time} = drag;
    drag = null;
    if (motion.matches || paused || !event || event.type !== 'pointerup' || event.timeStamp - time > 100) clearMomentum();
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.classList.remove('is-dragging');
    lastDraw = 0;
    schedule();
  }

  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary || !diameter) return;
    const box = canvas.getBoundingClientRect();
    if (Math.hypot(event.clientX - box.left - box.width / 2,
                   event.clientY - box.top - box.height / 2) > box.width / 2) return;
    event.preventDefault();
    canvas.focus({preventScroll: true});
    clearMomentum();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp};
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const radiansPerPixel = 2.8 / diameter;
    const dx = (event.clientX - drag.x) * radiansPerPixel;
    const dy = (drag.y - event.clientY) * radiansPerPixel;
    yaw += dx;
    pitch = limit(pitch + dy, -pitchLimit, pitchLimit);
    const dt = limit((event.timeStamp - drag.time) / 1000, 1 / 120, .1);
    const blend = 1 - Math.exp(-18 * dt);
    yawVelocity += (limit(dx / dt, -4, 4) - yawVelocity) * blend;
    pitchVelocity += (limit(dy / dt, -3, 3) - pitchVelocity) * blend;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.time = event.timeStamp;
    schedule();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endDrag);

  canvas.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft': yaw -= keyStep; break;
      case 'ArrowRight': yaw += keyStep; break;
      case 'ArrowUp': pitch = Math.min(pitch + keyStep, pitchLimit); break;
      case 'ArrowDown': pitch = Math.max(pitch - keyStep, -pitchLimit); break;
      case ' ':
        if (!event.repeat) paused = !paused;
        break;
      default: return;
    }
    event.preventDefault();
    clearMomentum();
    lastDraw = 0;
    schedule();
  });

  function syncVisibility() {
    if (!visible || document.hidden) {
      endDrag();
      clearMomentum();
      cancelAnimationFrame(frame);
      frame = 0;
    }
    lastDraw = 0;
    schedule();
  }
  new ResizeObserver(() => { needsSize = true; schedule(); }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncVisibility();
  }).observe(canvas);
  motion.addEventListener('change', () => { clearMomentum(); lastDraw = 0; schedule(); });
  window.addEventListener('blur', () => endDrag());
  document.addEventListener('visibilitychange', syncVisibility);
})();
