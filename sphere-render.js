// A twisted, fluted loop. Keep the drag, inertia and keyboard controls in sphere-motion.js.
(() => {
  'use strict';
  const vertex = `#version 300 es
    uniform vec2 angle;
    in vec2 uv;
    out vec2 coords;
    out vec3 position;
    out vec3 normal;
    const float tau = 6.2831853;
    mat2 rot(float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, s, -s, c);
    }
    vec3 surface(vec2 t) {
      float u = t.x, v = t.y;
      float twist = u + 0.38*sin(2.0*u + .4);
      float major = .575 + .062*cos(3.0*u + .7) - .035*sin(2.0*u);
      float tube = .276 + .049*sin(3.0*u - 1.1) + .038*cos(2.0*u);
      float bevel = 1.0 + .070*cos(3.0*v + 2.0*u) + .018*sin(6.0*v - u);
      vec2 section = rot(twist) * (vec2(1.19, .77) * vec2(cos(v),sin(v))) * tube * bevel;
      vec3 p = vec3((major + section.x)*vec2(cos(u),sin(u)), section.y + .255*sin(2.0*u+.2));
      p.xy = rot(-.46) * p.xy;
      p.yz = rot(.52 + angle.y) * p.yz;
      p.xz = rot(-.4 + angle.x) * p.xz;
      p.xy = rot(.38) * p.xy;
      return p;
    }
    void main() {
      coords = uv*tau;
      position = surface(coords);
      vec3 du = surface(coords+vec2(.0015,0.0))-surface(coords-vec2(.0015,0.0));
      vec3 dv = surface(coords+vec2(0.0,.0015))-surface(coords-vec2(0.0,.0015));
      normal = normalize(cross(du,dv));
      gl_Position = vec4(position.xy*.977, -position.z*.7, 1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec2 coords;
    in vec3 position;
    in vec3 normal;
    out vec4 pixel;

    // Analytic filtering keeps the individual threads visible down to phone size.
    float thread(float t, float halfWidth) {
      float footprint = max(.001, fwidth(t));
      float wave = abs(fract(t+.5)-.5);
      float mask = 1.-smoothstep(halfWidth-.48*footprint, halfWidth+.48*footprint, wave);
      return mix(mask, halfWidth*2., smoothstep(.42,.88,footprint));
    }
    float softbox(float x, float w) { return exp(-x*x/(w*w)); }
    void main() {
      vec3 n = normalize(normal);
      vec3 r = reflect(vec3(0,0,-1),n);
      float u = coords.x, v = coords.y;
      float fold = v + u + .42*sin(2.*u+.4);
      float band = cos(fold - .96 + .49*sin(3.*u-.2));
      float red = smoothstep(.695,.714,band);
      float rim = pow(1.-abs(n.z),2.3);
      float occlusion = smoothstep(.04,.56,length(position.xy) + position.z*.2);
      float key = max(0.,dot(n,normalize(vec3(-.54,.84,.27))));
      float sky = dot(r,normalize(vec3(-.66,.48,.58))) + .18*sin(r.x*3.3);
      float soft = softbox(sky-.72,.23) + .65*softbox(r.y+.52,.23);
      float strip = softbox(sky-.72,.053) + .85*softbox(r.y+.66,.055);
      float shine = soft + strip*.6 + .45*softbox(r.x-.90,.08);
      float lines = thread(fold*14.323945, .29);
      float fine = thread(u*35.01409, .055);
      float brushed = .15+.85*lines;
      float light = .24 + key*.84 + shine*.91 + rim*.82;
      vec3 metal = vec3(.86,.911,.96) * (light*brushed + .041*fine + .07*shine);
      metal += vec3(.24,.105,.042)*softbox(band-.72,.145);
      vec3 lacquer = vec3(1.,.225,.065)*(.65+.55*key+.32*soft+.2*rim);
      lacquer *= .78 + .22*lines;
      lacquer += vec3(1.,.52,.19)*(.20*strip+.11*rim);
      vec3 color = mix(metal,lacquer,red)*(.52+.48*occlusion);
      color += .024*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
      pixel = vec4(color,1.);
    }`;

  window.createSphereRenderer = function createSphereRenderer(canvas) {
    const gl = canvas.getContext('webgl2', {alpha: true, antialias: true, powerPreference: 'low-power'});
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const angle = gl.getUniformLocation(program, 'angle');
    const columns = 256, rows = 128;
    const vertices = new Float32Array((columns + 1) * (rows + 1) * 2);
    const indices = new Uint16Array(columns * rows * 6);
    let v = 0, i = 0;
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= columns; x++) {
        vertices[v++] = x / columns;
        vertices[v++] = y / rows;
        if (x === columns || y === rows) continue;
        const a = y * (columns + 1) + x, b = a + columns + 1;
        indices[i++] = a; indices[i++] = a+1; indices[i++] = b;
        indices[i++] = b; indices[i++] = a+1; indices[i++] = b+1;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    const uv = gl.getAttribLocation(program, 'uv');
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    return {
      resize(diameter, ratio) {
        const size = Math.min(1600, Math.round(diameter * ratio));
        canvas.width = canvas.height = size;
        gl.viewport(0, 0, size, size);
      },
      draw(yaw, pitch) {
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(angle, yaw, pitch);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      }
    };
  };
})();
