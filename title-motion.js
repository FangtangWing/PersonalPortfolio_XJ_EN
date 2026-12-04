(() => {
  const title = document.querySelector('#cover-title');
  if (!title) return;
  const words = Array.from(title.querySelectorAll(':scope > span'));
  if (!words.length) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (low, high) => low + Math.random() * (high - low);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const ease = t => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;

  if (!title.hasAttribute('aria-label')) {
    title.setAttribute('aria-label', words.map(word => word.textContent.trim()).join(' '));
  }
  const letters = [];
  for (const word of words) {
    const chars = Array.from(word.textContent.trim());
    word.replaceChildren();
    word.setAttribute('aria-hidden', 'true');
    chars.forEach((char, index) => {
      const node = document.createElement('span');
      node.className = index === 0 ? 'title-letter initial' : 'title-letter';
      node.textContent = char;
      word.append(node);
      letters.push({
        node, x: 0, y: 0, baseX: 0, baseY: 0, restUntil: 0,
        phase: random(0, 2 * Math.PI), speed: random(.65, 1.25),
        ampX: random(.018, .048), ampY: random(.045, .097)
      });
    });
  }
  if (!letters.length) return;
  const cursor = document.createElement('i');
  cursor.className = 'title-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.hidden = true;
  title.append(cursor);

  // This zero-sized probe maps viewport coordinates to the rotated heading,
  // including browser zoom and transforms on any ancestor.
  const plane = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  plane.setAttribute('aria-hidden', 'true');
  plane.setAttribute('focusable', 'false');
  plane.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none';
  title.append(plane);

  let fontSize = 1;
  let elapsed = 0;
  let previous = 0;
  let frame = 0;
  let visible = false;
  let drag = null;
  let repair = null;
  let nextRepair = .9;
  let priority = null;
  let queue = [];
  const tip = { x: 0, y: 0 };
  function localPoint(clientX, clientY, inverse = plane.getScreenCTM().inverse()) {
    const point = new DOMPoint(clientX, clientY).matrixTransform(inverse);
    return { x: point.x / fontSize, y: point.y / fontSize };
  }
  function measure() {
    fontSize = parseFloat(getComputedStyle(title).fontSize);
    const inverse = plane.getScreenCTM().inverse();
    for (const letter of letters) {
      const box = letter.node.getBoundingClientRect();
      const center = localPoint(box.x + box.width / 2, box.y + box.height / 2, inverse);
      letter.baseX = center.x - letter.x;
      letter.baseY = center.y - letter.y;
    }
    if (drag) moveDrag();
  }
  function paint(letter) {
    const tilt = clamp(letter.x * 22 + letter.y * 13, -6, 6);
    letter.node.style.transform = `translate(${letter.x}em, ${letter.y}em) rotate(${tilt}deg)`;
  }
  function clearRepair() {
    repair?.letter.node.classList.remove('is-holding');
    cursor.classList.remove('is-holding');
    repair = null;
  }
  function beginRepair() {
    if (!queue.length) {
      queue = letters.slice();
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(random(0, i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }
    const letter = priority || queue.pop();
    repair = { letter, pinned: Boolean(priority), stage: 'approach', since: elapsed, fromX: tip.x, fromY: tip.y };
    priority = null;
    cursor.hidden = false;
  }
  function updateRepair() {
    if (!repair && elapsed >= nextRepair) beginRepair();
    if (!repair) return;
    const action = repair;
    const letter = action.letter;
    const age = elapsed - action.since;
    if (action.stage === 'approach') {
      const p = Math.min(1, age / .68);
      tip.x = mix(action.fromX, letter.baseX + letter.x, ease(p));
      tip.y = mix(action.fromY, letter.baseY + letter.y, ease(p)) - .075 * Math.sin(p * Math.PI);
      if (p === 1) {
        action.stage = 'carry';
        action.since = elapsed;
        action.fromX = letter.x;
        action.fromY = letter.y;
        cursor.classList.add('is-holding');
        letter.node.classList.add('is-holding');
      }
    } else {
      const p = Math.min(1, age / .63);
      letter.x = mix(action.fromX, 0, ease(p));
      letter.y = mix(action.fromY, 0, ease(p));
      tip.x = letter.baseX + letter.x;
      tip.y = letter.baseY + letter.y;
      if (age > .9) {
        letter.restUntil = elapsed + 1.25;
        clearRepair();
        nextRepair = elapsed + .3;
      }
    }
    cursor.style.transform = `translate(${tip.x * fontSize}px, ${tip.y * fontSize}px)`;
  }
  function tick(now) {
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    elapsed += dt;
    const blend = 1 - Math.exp(-dt * 3.3);
    for (const letter of letters) {
      if (drag?.letter === letter || priority === letter || (repair?.letter === letter && (repair.pinned || repair.stage === 'carry'))) continue;
      const wave = elapsed * letter.speed + letter.phase;
      const resting = letter.restUntil > elapsed;
      letter.x = mix(letter.x, resting ? 0 : letter.ampX * Math.sin(wave), blend);
      letter.y = mix(letter.y, resting ? 0 : letter.ampY * Math.sin(wave * .81 + letter.phase), blend);
    }
    if (!drag) updateRepair();
    for (const letter of letters) paint(letter);
    frame = requestAnimationFrame(tick);
  }

  function moveDrag() {
    const { letter, clientX, clientY, gripX, gripY } = drag;
    const point = localPoint(clientX, clientY);
    letter.x = clamp(point.x - letter.baseX - gripX, -1.4, 1.4);
    letter.y = clamp(point.y - letter.baseY - gripY, -.85, .85);
    paint(letter);
  }
  function finishDrag() {
    if (!drag) return;
    const { letter, pointerId } = drag;
    drag = null;
    title.classList.remove('is-dragging');
    letter.node.classList.remove('is-dragging');
    if (title.hasPointerCapture(pointerId)) title.releasePointerCapture(pointerId);
    if (reduceMotion.matches || Math.hypot(letter.x, letter.y) <= .18) {
      letter.x = letter.y = 0;
      letter.restUntil = elapsed + 1.4;
      paint(letter);
    } else {
      priority = letter;
    }
    tip.x = letter.baseX + letter.x + .16;
    tip.y = letter.baseY + letter.y + .13;
    nextRepair = elapsed + .24;
  }
  title.addEventListener('pointerdown', event => {
    const letter = letters.find(letter => letter.node === event.target);
    if (!letter || drag || !event.isPrimary || event.button !== 0) return;
    measure();
    const point = localPoint(event.clientX, event.clientY);
    clearRepair();
    priority = null;
    cursor.hidden = true;
    drag = { letter, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY,
      gripX: point.x - letter.baseX - letter.x, gripY: point.y - letter.baseY - letter.y };
    event.preventDefault();
    title.setPointerCapture(event.pointerId);
    letter.node.classList.add('is-dragging');
    title.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    if (!event.buttons) {
      finishDrag();
      return;
    }
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    moveDrag();
  });
  for (const eventName of ['pointerup', 'pointercancel']) {
    window.addEventListener(eventName, event => {
      if (drag?.pointerId === event.pointerId) finishDrag();
    });
  }
  window.addEventListener('scroll', () => { if (drag) moveDrag(); }, { passive: true, capture: true });

  function refresh() {
    cancelAnimationFrame(frame);
    frame = previous = 0;
    if (document.hidden || !visible || reduceMotion.matches) {
      finishDrag();
      clearRepair();
      cursor.hidden = true;
      if (reduceMotion.matches) {
        priority = null;
        for (const letter of letters) { letter.x = letter.y = 0; paint(letter); }
      }
      return;
    }
    measure();
    frame = requestAnimationFrame(tick);
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(title);
  new ResizeObserver(measure).observe(title);
  document.fonts.ready.then(measure);
  reduceMotion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('blur', finishDrag);
})();
