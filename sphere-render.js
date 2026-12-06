(() => {
  'use strict';

  const tau = 2 * Math.PI;
  // The two unprinted windows expose the wire construction as the globe turns.
  function printed(x, y, z) {
    const side = .93 * x + .16 * y + .33 * z;
    return side < .63 && side > -.80;
  }

  function makeGrid() {
    const paths = [];
    function line(steps, pointAt) {
      const vertices = [];
      for (let i = 0; i <= steps; i++) vertices.push(...pointAt(i / steps));
      paths.push(new Float32Array(vertices));
    }
    const point = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    for (let i = 0; i < 28; i++)
      line(72, t => point((t - .5) * Math.PI, i * tau / 28));
    for (let i = 1; i < 16; i++)
      line(144, t => point((i / 16 - .5) * Math.PI, t * tau));
    return paths;
  }

  function makeDots(rings) {
    const points = [];
    for (let row = 0; row < rings; row++) {
      const lat = ((row + .5) / rings - .5) * Math.PI;
      const y = Math.sin(lat), radius = Math.cos(lat);
      const count = Math.max(3, Math.round(2 * rings * radius));
      for (let i = 0; i < count; i++) {
        const lon = (i + .5 * (row % 2)) * tau / count;
        const x = radius * Math.sin(lon), z = radius * Math.cos(lon);
        if (printed(x, y, z)) points.push(x, y, z);
      }
    }
    return new Float32Array(points);
  }

  // The borders are two small circles on either side of one great circle.
  // Both edges rotate with the cage. Clip at the equator of the view so the
  // rear half of the ribbon never paints over front-facing detail.
  function drawRibbon(ctx, nx, ny, nz) {
    const seam = .105;
    const radial = Math.sqrt(1 - seam * seam);
    const length = Math.hypot(nx, ny);
    const ux = length > .00001 ? -ny / length : 1;
    const uy = length > .00001 ? nx / length : 0;
    const vx = -nz * uy, vy = nz * ux, vz = nx * uy - ny * ux;
    const steps = 144;
    function edge(angle, direction) {
      const c = radial * Math.cos(angle), s = radial * Math.sin(angle), d = direction * seam;
      return [c * ux + s * vx + d * nx, c * uy + s * vy + d * ny, s * vz + d * nz];
    }
    let a = edge(0, 1), b = edge(0, -1);
    const fill = ctx.createLinearGradient(-.75, -.8, .72, .85);
    fill.addColorStop(0, '#ed5a3d');
    fill.addColorStop(.58, '#d7452b');
    fill.addColorStop(1, '#b92d1a');
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 1; i <= steps; i++) {
      const angle = i * tau / steps;
      const c = edge(angle, -1), d = edge(angle, 1);
      const face = [a, b, c, d];
      let previous = d, first = true;
      function vertex(x, y) {
        if (first) ctx.moveTo(x, -y);
        else ctx.lineTo(x, -y);
        first = false;
      }
      for (const current of face) {
        if ((previous[2] >= 0) !== (current[2] >= 0)) {
          const t = previous[2] / (previous[2] - current[2]);
          vertex(previous[0] + (current[0] - previous[0]) * t, previous[1] + (current[1] - previous[1]) * t);
        }
        if (current[2] >= 0) vertex(current[0], current[1]);
        previous = current;
      }
      if (!first) ctx.closePath();
      a = d;
      b = c;
    }
    ctx.fill();
  }

  window.createSphereRenderer = function createSphereRenderer(canvas) {
    const ctx = canvas.getContext('2d', {alpha: true});
    if (!ctx) return null;
    const grid = makeGrid();
    let dots, dotStep = 0, cssRadius = 0, pixelRadius = 0;
    let rings = 0;
    function resize(diameter, pixelRatio = 1) {
      const size = Math.max(1, Math.round(diameter * pixelRatio));
      if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
      cssRadius = Math.max(.5, diameter / 2 - 1.5);
      pixelRadius = cssRadius * size / Math.max(1, diameter);
      const next = Math.min(98, Math.max(30, Math.round(diameter * .235)));
      if (next !== rings) {
        rings = next;
        dotStep = Math.PI / rings;
        dots = makeDots(rings);
      }
    }
    function draw(yaw, pitch) {
      if (!dots) return;
      const cy = Math.cos(yaw + .16), sy = Math.sin(yaw + .16);
      const cp = Math.cos(pitch + .23), sp = Math.sin(pitch + .23);
      const cr = .982004235, sr = .188858895;
      const xx = cr * cy + sr * sp * sy, xy = -sr * cp, xz = cr * sy - sr * sp * cy;
      const yx = sr * cy - cr * sp * sy, yy = cr * cp, yz = sr * sy + cr * sp * cy;
      const zx = -cp * sy, zy = -sp, zz = cp * cy;
      const center = canvas.width / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(pixelRadius, 0, 0, pixelRadius, center, center);
      const back = new Path2D(), near = new Path2D(), underPrint = new Path2D();
      for (const line of grid) {
        let px, py, pz, lastPath;
        for (let i = 0; i < line.length; i += 3) {
          const x = line[i], y = line[i + 1], z = line[i + 2];
          const sx = xx * x + xy * y + xz * z, sy = -(yx * x + yy * y + yz * z);
          const depth = zx * x + zy * y + zz * z;
          if (i) {
            const path = depth + pz < 0 ? back : printed(x, y, z) ? underPrint : near;
            if (lastPath !== path) path.moveTo(px, py);
            path.lineTo(sx, sy);
            lastPath = path;
          }
          px = sx; py = sy; pz = depth;
        }
      }

      ctx.lineWidth = Math.max(.0035, .62 / cssRadius);
      ctx.strokeStyle = 'rgba(49,51,44,.23)';
      ctx.stroke(back);
      ctx.strokeStyle = 'rgba(29,31,26,.09)';
      ctx.stroke(underPrint);
      ctx.fillStyle = '#23241e';
      ctx.beginPath();
      for (let i = 0; i < dots.length; i += 3) {
        const x = dots[i], y = dots[i + 1], z = dots[i + 2];
        const depth = zx * x + zy * y + zz * z;
        if (depth <= 0) continue;
        const sx = xx * x + xy * y + xz * z, up = yx * x + yy * y + yz * z;
        const light = -.58 * sx + .59 * up + .56 * depth;
        const shade = Math.max(.035, Math.min(1, .64 - .59 * light));
        const radius = dotStep * (.045 + .565 * shade) * Math.sqrt(.03 + .97 * depth);
        ctx.moveTo(sx + radius, -up);
        ctx.arc(sx, -up, radius, 0, tau);
      }
      ctx.fill();
      const bx = -.42, by = .90, bz = -.115;
      const invLength = 1 / Math.hypot(bx, by, bz);
      drawRibbon(ctx, (xx * bx + xy * by + xz * bz) * invLength,
        (yx * bx + yy * by + yz * bz) * invLength,
        (zx * bx + zy * by + zz * bz) * invLength);
      ctx.lineWidth = Math.max(.0048, .76 / cssRadius);
      ctx.strokeStyle = 'rgba(31,33,27,.82)';
      ctx.stroke(near);
      ctx.lineWidth = Math.max(.0034, .60 / cssRadius);
      ctx.strokeStyle = 'rgba(34,35,28,.63)';
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, tau);
      ctx.stroke();
    }
    return {resize, draw};
  };
})();
