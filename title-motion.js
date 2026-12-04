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
        node, word, x: 0, y: 0, baseX: 0, baseY: 0, targetX: 0, targetY: 0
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
  let nextRepair = 1.05;
  let stage;
  let priority = null;
  let queue = [];
  const tip = { x: 0, y: 0 };
  const cover = title.closest('.cover');
  const kickerText = document.createRange();
  kickerText.selectNodeContents(cover.querySelector('.kicker'));
  const intro = cover.querySelector('.cover-intro p');
  const artwork = cover.querySelector('.cover-art');
  const rail = cover.querySelector('.cover-location');
  function localPoint(clientX, clientY, inverse = plane.getScreenCTM().inverse()) {
    const point = new DOMPoint(clientX, clientY).matrixTransform(inverse);
    return { x: point.x / fontSize, y: point.y / fontSize };
  }
  function newFlight(letter, rest) {
    letter.restUntil = elapsed + rest;
    letter.reach = random(.44, 1.05);
    letter.speed = random(.27, .78);
    letter.horizontalPace = random(.72, 1.28);
    letter.angleOffset = random(-.61, .61);
    if (letter.room) aim(letter);
  }
  function aim(letter) {
    const {matrix, inverse, kicker, ceiling, floor} = stage;
    const {x, y, halfWidth, halfHeight, left, right, radialAngle} = letter.room;
    const angle = radialAngle + letter.angleOffset;
    const dx = Math.cos(angle) * letter.reach * fontSize;
    const dy = Math.sin(angle) * letter.reach * fontSize * .72;
    const screenX = matrix.a * dx + matrix.c * dy;
    const screenY = matrix.b * dx + matrix.d * dy;
    const endX = x + clamp(screenX, -left, right);
    const crossesKicker = Math.min(x, endX) - halfWidth < kicker.right + 4 &&
                          Math.max(x, endX) + halfWidth > kicker.left - 4;
    const top = crossesKicker ? kicker.bottom + 3 : ceiling;
    const endY = y + clamp(screenY, Math.min(0, top + halfHeight - y), Math.max(0, floor - halfHeight - y));
    const end = localPoint(endX, endY, inverse);
    letter.targetX = end.x - letter.baseX;
    letter.targetY = end.y - letter.baseY;
  }
  function measure() {
    fontSize = parseFloat(getComputedStyle(title).fontSize);
    const matrix = plane.getScreenCTM();
    const inverse = matrix.inverse();
    const box = title.getBoundingClientRect();
    const art = artwork.getBoundingClientRect();
    const kicker = kickerText.getBoundingClientRect();
    const ceiling = cover.getBoundingClientRect().top + 4;
    const floor = intro.getBoundingClientRect().top - 4;
    stage = {matrix, inverse, kicker, ceiling, floor};
    const railEdge = rail.getBoundingClientRect().right;
    const left = art.right <= box.left ? art.right - .18 * fontSize :
      (railEdge < box.left ? railEdge + 2 : 4);
    const right = art.left >= box.right ? art.left : document.documentElement.clientWidth - 6;

    // Give each row a shared horizontal budget. When an edge glyph has little
    // room, its neighbor should not drift past it into the artwork or imprint.
    const roomByWord = new Map(words.map(word => [word, {left: Infinity, right: Infinity}]));
    const homes = letters.map(letter => {
      const rect = letter.node.getBoundingClientRect();
      const center = localPoint(rect.x + rect.width / 2, rect.y + rect.height / 2, inverse);
      letter.baseX = center.x - letter.x;
      letter.baseY = center.y - letter.y;
      const {x, y} = new DOMPoint(letter.baseX * fontSize, letter.baseY * fontSize).matrixTransform(matrix);
      const halfWidth = (Math.abs(matrix.a) * letter.node.offsetWidth + Math.abs(matrix.c) * letter.node.offsetHeight) / 2;
      const halfHeight = (Math.abs(matrix.b) * letter.node.offsetWidth + Math.abs(matrix.d) * letter.node.offsetHeight) / 2;
      const room = roomByWord.get(letter.word);
      room.left = Math.min(room.left, Math.max(0, x - halfWidth - left));
      room.right = Math.min(room.right, Math.max(0, right - x - halfWidth));
      return {x, y, halfWidth, halfHeight};
    });
    const minX = Math.min(...letters.map(letter => letter.baseX));
    const maxX = Math.max(...letters.map(letter => letter.baseX));
    const minY = Math.min(...letters.map(letter => letter.baseY));
    const maxY = Math.max(...letters.map(letter => letter.baseY));

    // A wide two-line heading needs its own horizontal and vertical scales so
    // letters near the middle can float north and south as well as left and right.
    letters.forEach((letter, index) => {
      const rx = (2 * letter.baseX - maxX - minX) / (maxX - minX || 1);
      const ry = (2 * letter.baseY - maxY - minY) / (maxY - minY || 1);
      const row = roomByWord.get(letter.word);
      const share = .25 + .75 * Math.abs(rx);
      letter.room = {...homes[index], left: row.left * share, right: row.right * share,
        radialAngle: Math.atan2(.77 * ry, rx)};
      aim(letter);
    });
    if (drag) moveDrag();
  }
  function paint(letter) {
    const tilt = clamp(letter.x * 22 + letter.y * 13, -6, 6);
    letter.node.style.transform = `translate(${letter.x}em, ${letter.y}em) rotate(${tilt}deg)`;
  }
  function clearRepair(hideCursor = true) {
    repair?.letter.node.classList.remove('is-holding');
    cursor.classList.remove('is-holding');
    cursor.hidden = hideCursor;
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
    // Give a freshly returned letter time to separate before offering it again.
    const index = queue.findIndex(letter => Math.hypot(letter.x, letter.y) >
      Math.min(.2, .52 * Math.hypot(letter.targetX, letter.targetY)));
    if (!priority && index < 0) return;
    const letter = priority || queue.splice(index, 1)[0];
    priority = null;
    const distance = Math.hypot(letter.x, letter.y);
    const lead = random(.25, .36);
    const entryX = letter.baseX + letter.x + lead * letter.x / distance;
    const entryY = letter.baseY + letter.y + lead * letter.y / distance;
    const travel = Math.hypot(entryX - tip.x, entryY - tip.y);
    repair = {
      letter, stage: cursor.hidden ? 'approach' : 'travel', since: elapsed,
      fromX: letter.x, fromY: letter.y, entryX, entryY, lastTipX: tip.x, lastTipY: tip.y,
      travelTime: clamp(.09 + travel * .04, .1, .25), approachTime: random(.10, .15),
      pullTime: clamp(.16 + distance * .15, .18, .30)
    };
    cursor.hidden = false;
  }
  function updateRepair() {
    if (!repair && elapsed >= nextRepair) beginRepair();
    if (!repair) return;
    const action = repair;
    const letter = action.letter;
    const age = elapsed - action.since;
    if (action.stage === 'travel') {
      // Released, the cursor darts from the previous home to the next outer approach.
      const progress = Math.min(1, age / action.travelTime);
      tip.x = mix(action.lastTipX, action.entryX, ease(progress));
      tip.y = mix(action.lastTipY, action.entryY, ease(progress));
      if (progress === 1) {
        action.stage = 'approach';
        action.since = elapsed;
      }
    } else if (action.stage === 'approach') {
      const progress = Math.min(1, age / action.approachTime);
      tip.x = mix(action.entryX, letter.baseX + letter.x, ease(progress));
      tip.y = mix(action.entryY, letter.baseY + letter.y, ease(progress));
      if (progress === 1) {
        action.stage = 'carry';
        action.since = elapsed;
        cursor.classList.add('is-holding');
        letter.node.classList.add('is-holding');
      }
    } else {
      const progress = clamp((age - .035) / action.pullTime, 0, 1);
      letter.x = mix(action.fromX, 0, ease(progress));
      letter.y = mix(action.fromY, 0, ease(progress));
      tip.x = letter.baseX + letter.x;
      tip.y = letter.baseY + letter.y;
      if (age >= .035 + action.pullTime + .055) {
        newFlight(letter, random(.18, 1.1));
        clearRepair(false);
        nextRepair = elapsed + random(.045, .12);
      }
    }
    cursor.style.transform = `translate(${tip.x * fontSize}px, ${tip.y * fontSize}px)`;
  }
  function tick(now) {
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    elapsed += dt;
    for (const letter of letters) {
      if (drag?.letter === letter || priority === letter || repair?.letter === letter ||
          elapsed < letter.restUntil) continue;
      // Slow down toward the outside edge. Only a pointer pulls a letter back in.
      const remaining = Math.hypot(letter.targetX - letter.x, letter.targetY - letter.y);
      const range = Math.hypot(letter.targetX, letter.targetY);
      const blend = Math.min(1, dt * letter.speed * Math.min(1, remaining / (range || 1)));
      letter.x = mix(letter.x, letter.targetX, Math.min(1, blend * letter.horizontalPace));
      letter.y = mix(letter.y, letter.targetY, Math.min(1, blend * (2 - letter.horizontalPace)));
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
      newFlight(letter, random(.5, 1.2));
      paint(letter);
    } else {
      priority = letter;
    }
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
  for (const letter of letters) newFlight(letter, random(0, .95));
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
