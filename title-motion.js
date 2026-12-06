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
    letter.waitingForPickup = false;
    letter.restUntil = elapsed + rest;
    letter.reach = random(.11, .30);
    letter.speed = random(.24, .56);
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
    // Leave room for the next glyph while the two lines drift apart.
    letter.targetX = clamp(end.x - letter.baseX, -.024, .024);
    letter.targetY = clamp(end.y - letter.baseY, -.12, .12);
  }
  function measure() {
    // Both typefaces move in the same coordinate system, even at different sizes.
    fontSize = parseFloat(getComputedStyle(title).fontSize);
    for (const letter of letters) paint(letter);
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
    const tilt = clamp(letter.x * 20 + letter.y * 14, -5, 5);
    letter.node.style.transform = `translate(${letter.x * fontSize}px, ${letter.y * fontSize}px) rotate(${tilt}deg)`;
  }
  function clearRepair(hideCursor = true) {
    repair?.letter.node.classList.remove('is-holding');
    cursor.classList.remove('is-holding');
    cursor.hidden = hideCursor;
    repair = null;
  }
  // Fraction along a chord plus a signed sideways offset, both relative to its length.
  function controlPoint(start, end, along, across) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return {x: start.x + dx * along - dy * across, y: start.y + dy * along + dx * across};
  }
  function onCurve([start, first, second, end], t) {
    const u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return {x: a * start.x + b * first.x + c * second.x + d * end.x,
      y: a * start.y + b * first.y + c * second.y + d * end.y};
  }
  function pickDisplacedLetter() {
    const candidates = [];
    let totalWeight = 0;
    for (const letter of letters) {
      const distanceSquared = letter.x * letter.x + letter.y * letter.y;
      if (distanceSquared === 0) continue;
      totalWeight += distanceSquared;
      candidates.push({letter, cutoff: totalWeight});
    }
    if (totalWeight === 0) return;
    // Each letter owns a slice of the draw proportional to its squared distance from home.
    const draw = Math.random() * totalWeight;
    return candidates.find(candidate => draw < candidate.cutoff).letter;
  }
  function beginRepair() {
    const letter = pickDisplacedLetter();
    if (!letter) return;
    const distance = Math.hypot(letter.x, letter.y);
    const side = Math.random() < .5 ? -1 : 1;
    const lead = random(.25, .36) / distance;
    const home = {x: 0, y: 0};
    const grip = {x: letter.x, y: letter.y};
    const entry = controlPoint(home, grip, 1 + lead, lead * random(-.33, .33));
    const start = {x: tip.x - letter.baseX, y: tip.y - letter.baseY};
    const travel = Math.hypot(entry.x - start.x, entry.y - start.y);
    const travelTime = cursor.hidden ? 0 : clamp(.085 + travel * random(.035, .05), .10, .26);
    const approachTime = random(.10, .15);
    const turn = controlPoint(entry, grip, random(.23, .34), side * random(.32, .62));

    // The transfer and the small aiming correction share a tangent and a clock:
    // the wrist rounds the outside of the letter without braking at the waypoint.
    const join = {
      x: entry.x - (turn.x - entry.x) * travelTime / approachTime,
      y: entry.y - (turn.y - entry.y) * travelTime / approachTime
    };
    const bow = side * Math.min(random(.30, .57), .70 / (travel || 1));
    const pullBend = (Math.random() < .5 ? -1 : 1) * random(.24, .48);
    repair = {
      letter, stage: 'seek', since: elapsed, travelTime, approachTime,
      transfer: [start, controlPoint(start, entry, random(.27, .53), bow), join, entry],
      approach: [entry, turn, controlPoint(entry, grip, random(.68, .83), side * random(-.20, .07)), grip],
      pull: [grip, controlPoint(grip, home, random(.29, .47), pullBend),
        controlPoint(grip, home, random(.72, .85), pullBend * random(-.33, .36)), home],
      pace: random(.16, .48), clickTime: random(.021, .045), settleTime: random(.034, .064),
      pullTime: clamp(.16 + distance * random(.11, .19), .18, .30)
    };
    cursor.hidden = false;
  }
  function updateRepair() {
    if (!repair && elapsed >= nextRepair) beginRepair();
    if (!repair) return;
    const action = repair;
    const letter = action.letter;
    const age = elapsed - action.since;
    let point;
    if (action.stage === 'seek') {
      const duration = action.travelTime + action.approachTime;
      const progress = ease(Math.min(1, age / duration));
      const clock = duration * (progress + action.pace * progress * (1 - progress));
      point = clock < action.travelTime
        ? onCurve(action.transfer, clock / action.travelTime)
        : onCurve(action.approach, clamp((clock - action.travelTime) / action.approachTime, 0, 1));
      if (age >= duration) {
        action.stage = 'carry';
        action.since = elapsed;
        cursor.classList.add('is-holding');
        letter.node.classList.add('is-holding');
      }
    } else {
      const progress = ease(clamp((age - action.clickTime) / action.pullTime, 0, 1));
      point = onCurve(action.pull, progress + action.pace * progress * (1 - progress));
      letter.x = point.x;
      letter.y = point.y;
      if (age >= action.clickTime + action.pullTime + action.settleTime) {
        newFlight(letter, random(.18, 1.1));
        clearRepair(false);
        nextRepair = elapsed + random(.045, .12);
      }
    }
    tip.x = letter.baseX + point.x;
    tip.y = letter.baseY + point.y;
    cursor.style.transform = `translate(${tip.x * fontSize}px, ${tip.y * fontSize}px)`;
  }
  function tick(now) {
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    elapsed += dt;
    for (const letter of letters) {
      if (drag?.letter === letter || letter.waitingForPickup || repair?.letter === letter ||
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
      // Keep a dropped letter in place until it is selected for a return.
      letter.waitingForPickup = true;
    }
    nextRepair = elapsed + .24;
  }
  title.addEventListener('pointerdown', event => {
    const letter = letters.find(letter => letter.node === event.target);
    if (!letter || drag || !event.isPrimary || event.button !== 0) return;
    measure();
    const point = localPoint(event.clientX, event.clientY);
    clearRepair();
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
        for (const letter of letters) {
          letter.waitingForPickup = false;
          letter.x = letter.y = 0;
          paint(letter);
        }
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
