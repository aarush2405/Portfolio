(function () {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('WebGL shader error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(gl, vsSource, fsSource) {
    const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('WebGL link error:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }

  function bindFullscreenQuad(gl, program) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  }

  const VERTEX_SHADER = `
    attribute vec2 aPosition;
    varying vec2 vUv;
    void main() {
      vUv = aPosition * 0.5 + 0.5;
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;

  // ---------------------------------------------------------------------------
  // 1. Background WebGL Liquid Glass Refraction Canvas
  //    Renders obsidian topological light fields + refractive liquid glass lenses
  // ---------------------------------------------------------------------------
  function initBackgroundLiquidGlass() {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!gl) return;

    const FRAGMENT_SHADER = `
      precision highp float;
      varying vec2 vUv;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform vec2 uMouse;
      uniform float uScroll;
      uniform float uInteractive;

      float sdRoundedBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
      }

      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }

      // Smooth procedural obsidian + cyan/violet light field + architectural grid
      vec3 sampleScene(vec2 p, float t, float scrollOff) {
        vec3 base = vec3(0.018, 0.020, 0.028);

        // Flowing aurora ribbons
        float wave1 = sin(p.x * 2.1 + t * 0.35 + scrollOff * 1.4) * 0.28 + 0.14;
        float glow1 = exp(-abs(p.y - wave1) * 3.6);
        vec3 cyan = vec3(0.0, 0.94, 1.0);

        float wave2 = cos(p.x * 1.7 - t * 0.28 - scrollOff * 1.1) * 0.32 - 0.12;
        float glow2 = exp(-abs(p.y - wave2) * 3.2);
        vec3 violet = vec3(0.54, 0.17, 0.89);

        // Subtle architectural micro-grid that visibly bends inside the glass
        vec2 gp = p * 8.5 + vec2(0.0, scrollOff * 2.2);
        vec2 grid = abs(fract(gp - 0.5) - 0.5);
        float line = smoothstep(0.028, 0.0, min(grid.x, grid.y));
        float gridMask = smoothstep(1.35, 0.15, length(p * vec2(0.75, 1.0)));

        // Subtle luminous nodes at intersections
        vec2 cell = fract(gp) - 0.5;
        float node = smoothstep(0.075, 0.01, length(cell)) * 0.35;

        vec3 col = base;
        col += cyan * glow1 * 0.16;
        col += violet * glow2 * 0.18;
        col += vec3(0.16, 0.24, 0.32) * line * 0.14 * gridMask;
        col += cyan * node * gridMask * (0.4 + 0.6 * glow1);
        return col;
      }

      // Combined SDF of orbiting liquid glass lenses + cursor glass lens
      float glassField(vec2 p, float t, vec2 mouseP) {
        vec2 c1 = vec2(sin(t * 0.32) * 0.48, cos(t * 0.24) * 0.22 + 0.05);
        float d1 = sdRoundedBox(p - c1, vec2(0.24, 0.11), 0.095);

        vec2 c2 = vec2(cos(t * 0.27) * 0.52, sin(t * 0.36) * 0.26 - 0.08);
        float d2 = length(p - c2) - 0.135;

        float d = smin(d1, d2, 0.14);

        if (uInteractive > 0.5) {
          float dMouse = sdRoundedBox(p - mouseP, vec2(0.14, 0.085), 0.08);
          d = smin(d, dMouse, 0.16);
        }
        return d;
      }

      void main() {
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
        vec2 mouseP = (uMouse - 0.5) * vec2(aspect, 1.0);

        float t = uTime;
        float d = glassField(p, t, mouseP);

        vec3 bg = sampleScene(p, t, uScroll);

        // Glass mask and optical bevel profile
        float aa = 0.004;
        float mask = 1.0 - smoothstep(-aa, aa, d);

        if (mask > 0.001) {
          vec2 eps = vec2(0.0035, 0.0);
          vec2 grad = vec2(
            glassField(p + eps.xy, t, mouseP) - glassField(p - eps.xy, t, mouseP),
            glassField(p + eps.yx, t, mouseP) - glassField(p - eps.yx, t, mouseP)
          );
          float gLen = length(grad);
          vec2 normal2D = gLen > 0.0001 ? grad / gLen : vec2(0.0);

          // Curved bevel factor: strongest bending near edges, gentle magnification inside
          float edgeBand = exp(d * 24.0);
          float dome = clamp(-d * 6.5, 0.0, 1.0);
          vec2 refractOffset = normal2D * (0.045 * edgeBand + 0.014 * (1.0 - dome));

          // Chromatic aberration (RGB dispersion)
          float r = sampleScene(p - refractOffset * 1.18, t, uScroll).r;
          float g = sampleScene(p - refractOffset * 1.00, t, uScroll).g;
          float b = sampleScene(p - refractOffset * 0.82, t, uScroll).b;
          vec3 refracted = vec3(r, g, b) * 1.28 + vec3(0.025, 0.032, 0.045);

          // Fresnel specular rim & directional light highlight
          vec2 lightDir = normalize(vec2(-0.6, 0.8));
          float spec = pow(max(0.0, dot(normal2D, lightDir)), 5.0) * edgeBand;
          float rim = pow(edgeBand, 2.2) * 0.42;

          vec3 glassCol = refracted + vec3(0.75, 0.94, 1.0) * (rim * 0.45 + spec * 0.55);
          bg = mix(bg, glassCol, mask);
        }

        // Subtle outer drop shadow around glass edge
        float shadow = smoothstep(0.05, 0.0, d) * smoothstep(-0.002, 0.015, d);
        bg *= (1.0 - shadow * 0.25);

        gl_FragColor = vec4(bg, 1.0);
      }
    `;

    const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    if (!program) return;

    gl.useProgram(program);
    bindFullscreenQuad(gl, program);

    const uRes = gl.getUniformLocation(program, 'uResolution');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uMouse = gl.getUniformLocation(program, 'uMouse');
    const uScroll = gl.getUniformLocation(program, 'uScroll');
    const uInteractive = gl.getUniformLocation(program, 'uInteractive');

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(window.innerWidth * dpr));
      height = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    };
    resize();

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    });

    const targetMouse = { x: 0.5, y: 0.52 };
    const currentMouse = { x: 0.5, y: 0.52 };

    if (hasFinePointer && !prefersReducedMotion) {
      window.addEventListener(
        'mousemove',
        (e) => {
          targetMouse.x = e.clientX / Math.max(window.innerWidth, 1);
          targetMouse.y = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
        },
        { passive: true }
      );
    }

    let rafId = null;
    const startTime = performance.now();

    const renderFrame = (now) => {
      if (document.hidden) {
        rafId = null;
        return;
      }

      currentMouse.x += (targetMouse.x - currentMouse.x) * 0.08;
      currentMouse.y += (targetMouse.y - currentMouse.y) * 0.08;

      const t = prefersReducedMotion ? 0.0 : (now - startTime) * 0.001;
      const scrollNorm = window.scrollY / Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);

      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uMouse, currentMouse.x, currentMouse.y);
      gl.uniform1f(uScroll, scrollNorm);
      gl.uniform1f(uInteractive, hasFinePointer && !prefersReducedMotion ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !rafId && !prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    });

    rafId = requestAnimationFrame(renderFrame);
  }

  // ---------------------------------------------------------------------------
  // 2. WebGL Liquid Glass Map Card (#map-glass-canvas)
  //    Renders optimized india-map.webp + pulsing Mumbai beacon + curved optical
  //    liquid glass lens that bends & magnifies the map and splits RGB edges.
  // ---------------------------------------------------------------------------
  function initMapLiquidGlass() {
    const canvas = document.getElementById('map-glass-canvas');
    const card = document.querySelector('.location-card');
    if (!canvas || !card) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!gl) return;

    const FRAGMENT_SHADER = `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uMapTex;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform vec2 uLensPos;
      uniform float uTexReady;

      float sdRoundedBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
      }

      vec3 sampleMap(vec2 uv, float aspect, float t) {
        // Fit 1:1 map cleanly above the bottom HUD bar (Kashmir to Kanyakumari visible)
        vec2 centered = vec2(uv.x - 0.5, uv.y - 0.60);
        centered.x *= aspect;
        centered *= 1.15;
        vec2 mUv = centered + vec2(0.5, 0.51);

        vec3 col = vec3(0.025, 0.028, 0.040);

        // Tactical subtle coordinate grid behind India
        vec2 gp = centered * 8.0;
        vec2 gDist = abs(fract(gp - 0.5) - 0.5);
        float gridLine = smoothstep(0.032, 0.0, min(gDist.x, gDist.y));
        col += vec3(0.0, 0.55, 0.65) * gridLine * 0.09;

        if (uTexReady > 0.5 && mUv.x > 0.0 && mUv.x < 1.0 && mUv.y > 0.0 && mUv.y < 1.0) {
          vec3 mapSample = texture2D(uMapTex, mUv).rgb;
          col = max(col, mapSample);
        }

        // Animated radar pulse centered on Mumbai pin (0.298, 0.438 in GL UV)
        vec2 mumbai = vec2(0.298, 0.438);
        float dist = length(mUv - mumbai);
        float ring1 = fract(t * 0.45);
        float ring2 = fract(t * 0.45 + 0.5);
        float pulse1 = smoothstep(0.012, 0.0, abs(dist - ring1 * 0.14)) * (1.0 - ring1);
        float pulse2 = smoothstep(0.012, 0.0, abs(dist - ring2 * 0.14)) * (1.0 - ring2);
        col += vec3(0.0, 0.94, 1.0) * (pulse1 + pulse2) * 0.65;

        return col;
      }

      void main() {
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
        vec2 lensCenter = (uLensPos - 0.5) * vec2(aspect, 1.0);

        vec3 col = sampleMap(vUv, aspect, uTime);

        // Curved liquid glass lens SDF
        vec2 lp = p - lensCenter;
        vec2 lensHalf = vec2(0.22, 0.16);
        float d = sdRoundedBox(lp, lensHalf, 0.11);

        float aa = 0.005;
        float glassMask = 1.0 - smoothstep(-aa, aa, d);

        if (glassMask > 0.001) {
          vec2 eps = vec2(0.003, 0.0);
          vec2 grad = vec2(
            sdRoundedBox(lp + eps.xy, lensHalf, 0.11) - sdRoundedBox(lp - eps.xy, lensHalf, 0.11),
            sdRoundedBox(lp + eps.yx, lensHalf, 0.11) - sdRoundedBox(lp - eps.yx, lensHalf, 0.11)
          );
          float gLen = length(grad);
          vec2 normal2D = gLen > 0.0001 ? grad / gLen : vec2(0.0);

          float edgeBand = exp(d * 26.0);
          float dome = clamp(-d * 7.5, 0.0, 1.0);

          // Magnification + Snell edge bending in UV space
          vec2 magShift = (vUv - uLensPos) * (-0.16 * dome);
          vec2 bendShift = -normal2D * (0.042 * edgeBand) / vec2(aspect, 1.0);
          vec2 refractedUV = vUv + magShift + bendShift;

          // Prismatic RGB Chromatic Aberration at glass edges
          vec2 ca = normal2D * (0.0075 * edgeBand) / vec2(aspect, 1.0);
          float r = sampleMap(refractedUV + ca, aspect, uTime).r;
          float g = sampleMap(refractedUV, aspect, uTime).g;
          float b = sampleMap(refractedUV - ca, aspect, uTime).b;
          vec3 refractedCol = vec3(r, g, b) * 1.18 + vec3(0.02, 0.04, 0.06);

          // Specular rim & directional glass highlight
          vec2 lightDir = normalize(vec2(-0.55, 0.85));
          float spec = pow(max(0.0, dot(normal2D, lightDir)), 5.0) * edgeBand;
          float rim = pow(edgeBand, 2.0) * 0.5;

          vec3 glassCol = refractedCol + vec3(0.65, 0.96, 1.0) * (rim * 0.4 + spec * 0.65);
          col = mix(col, glassCol, glassMask);
        }

        // Subtle outer drop shadow around glass lens
        float shadow = smoothstep(0.045, 0.0, d) * smoothstep(-0.002, 0.012, d);
        col *= (1.0 - shadow * 0.35);

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    if (!program) return;

    gl.useProgram(program);
    bindFullscreenQuad(gl, program);

    const uMapTex = gl.getUniformLocation(program, 'uMapTex');
    const uRes = gl.getUniformLocation(program, 'uResolution');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uLensPos = gl.getUniformLocation(program, 'uLensPos');
    const uTexReady = gl.getUniformLocation(program, 'uTexReady');

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let texReady = 0.0;
    const fallbackImg = card.querySelector('.location-map');
    const img = new Image();
    img.decoding = 'async';
    img.src = 'assets/images/india-map.webp';
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      texReady = 1.0;
      if (fallbackImg) fallbackImg.style.opacity = '0';
    };

    let width = 1;
    let height = 1;
    const resize = () => {
      const rect = card.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(rect.width * dpr));
      height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    };
    resize();

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(card);
    } else {
      window.addEventListener('resize', resize);
    }

    // Default rest target near Mumbai pin
    const defaultLens = { x: 0.42, y: 0.54 };
    const targetLens = { x: defaultLens.x, y: defaultLens.y };
    const currentLens = { x: defaultLens.x, y: defaultLens.y };
    let pointerActive = false;

    if (hasFinePointer) {
      card.addEventListener(
        'mousemove',
        (e) => {
          const rect = card.getBoundingClientRect();
          pointerActive = true;
          targetLens.x = Math.min(0.88, Math.max(0.12, (e.clientX - rect.left) / rect.width));
          targetLens.y = Math.min(0.88, Math.max(0.18, 1.0 - (e.clientY - rect.top) / rect.height));
        },
        { passive: true }
      );
      card.addEventListener('mouseleave', () => {
        pointerActive = false;
      });
    } else {
      card.addEventListener(
        'touchmove',
        (e) => {
          if (!e.touches.length) return;
          const rect = card.getBoundingClientRect();
          pointerActive = true;
          targetLens.x = Math.min(0.88, Math.max(0.12, (e.touches[0].clientX - rect.left) / rect.width));
          targetLens.y = Math.min(0.88, Math.max(0.18, 1.0 - (e.touches[0].clientY - rect.top) / rect.height));
        },
        { passive: true }
      );
      card.addEventListener('touchend', () => {
        pointerActive = false;
      });
    }

    let isVisible = true;
    let rafId = null;
    const startTime = performance.now();

    if (typeof IntersectionObserver !== 'undefined') {
      const visObserver = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0].isIntersecting;
          if (isVisible && !rafId && !document.hidden) {
            rafId = requestAnimationFrame(renderMap);
          }
        },
        { threshold: 0.05 }
      );
      visObserver.observe(card);
    }

    const renderMap = (now) => {
      if (!isVisible || document.hidden) {
        rafId = null;
        return;
      }

      const t = prefersReducedMotion ? 0.0 : (now - startTime) * 0.001;
      if (!pointerActive && !prefersReducedMotion) {
        // Gentle orbital inspection around Mumbai pin
        targetLens.x = defaultLens.x + Math.sin(t * 0.65) * 0.055;
        targetLens.y = defaultLens.y + Math.cos(t * 0.52) * 0.04;
      }

      currentLens.x += (targetLens.x - currentLens.x) * 0.12;
      currentLens.y += (targetLens.y - currentLens.y) * 0.12;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(uMapTex, 0);
      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uLensPos, currentLens.x, currentLens.y);
      gl.uniform1f(uTexReady, texReady);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderMap);
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isVisible && !rafId && !prefersReducedMotion) {
        rafId = requestAnimationFrame(renderMap);
      }
    });

    rafId = requestAnimationFrame(renderMap);
  }

  document.addEventListener('DOMContentLoaded', () => {
    initBackgroundLiquidGlass();
    initMapLiquidGlass();
  });
})();
