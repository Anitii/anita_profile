{
  const root = document.documentElement;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const moving = root.classList.contains('motion');
  const hero = $('.hero');
  const h1 = $('h1');

  /* ---------- Links ---------- */
  const toast = $('#toast');
  let toastTimer;
  for (const a of $$('[data-link]')) {
    const url = LINKS[a.dataset.link];
    a.href = url || '#';
    if (url) { a.target = '_blank'; a.rel = 'noopener'; }
    const spot = e => {
      const r = a.getBoundingClientRect();
      a.style.setProperty('--x', e.clientX - r.left + 'px');
      a.style.setProperty('--y', e.clientY - r.top + 'px');
    };
    a.addEventListener('pointerenter', spot);
    a.addEventListener('pointerdown', e => { spot(e); a.classList.add('tap'); setTimeout(() => a.classList.remove('tap'), 600); });
    if (!url) a.addEventListener('click', e => {
      e.preventDefault();
      toast.textContent = 'LinkedIn link coming soon';
      toast.className = 'on';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (toast.className = ''), 2200);
    });
  }

  if (moving) {
    /* ---------- Snow ---------- */
    if (HOLIDAY) {
      const flake = '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">' +
        [0, 60, 120].map(a => `<path transform="rotate(${a} 12 12)" d="M12 2v20M9 4.5l3 3 3-3M9 19.5l3-3 3 3"/>`).join('') + '</g></svg>';
      for (const snow of $$('.snow')) for (let i = 0; i < 16; i++) {
        snow.insertAdjacentHTML('beforeend', flake);
        const s = snow.lastElementChild.style, big = Math.random();
        s.setProperty('--l', (i + Math.random()) / 16 * 100 + '%');
        s.setProperty('--w', 8 + big * 14 + 'px');
        s.setProperty('--a', .4 + big * .5);
        s.setProperty('--d', 19 - big * 8 + 's');
        s.setProperty('--w0', -Math.random() * 19 + 's');
        s.setProperty('--dx', Math.random() * 90 - 45 + 'px');
      }
    }

    /* ---------- Water: ripples follow the finger or the mouse ---------- */
    const MAX = 12;
    const drops = [];
    const splash = (x, y, power) => { // x, y are 0–1 inside the hero
      drops.push({ x, y, power, at: performance.now() });
      if (drops.length > MAX) drops.shift();
    };

    const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    const FRAG = `
      precision highp float;
      uniform sampler2D tex; uniform vec2 res; uniform vec2 fit; uniform float t, tide, level; uniform vec4 d[${MAX}];
      void main() {
        vec2 uv = vec2(gl_FragCoord.x / res.x, 1. - gl_FragCoord.y / res.y);
        float asp = res.x / res.y;
        vec2 p = vec2(uv.x * asp, uv.y);
        vec2 bend = .0055 * vec2(sin(p.y * 11. + t * .9) + sin(p.x * 8. - t * .7 + p.y * 5.), cos(p.x * 10. + t * .8) + sin(p.y * 7. + t * .6));
        float shine = 0.;
        for (int i = 0; i < ${MAX}; i++) {
          vec2 v = p - vec2(d[i].x * asp, d[i].y);
          float r = length(v), age = d[i].z;
          float w = r - age * .34;
          float e = exp(-w * w * 190.) * exp(-age * 1.35) * d[i].w;
          float s = sin(w * 62.) * e;
          bend += v / max(r, .001) * s * .03;
          shine += s;
        }
        vec3 c = texture2D(tex, (uv + bend - .5) * fit * .95 + .5).rgb;
        float a = 1.;
        if (tide > .5) {
          float line = level + .010 * sin(p.x * 6. + t * 1.1) + .006 * sin(p.x * 13. - t * 1.6) + bend.y * .7;
          float under = uv.y - line;
          a = smoothstep(0., .006, under) * mix(.38, 1., smoothstep(0., .15, under));
          c = mix(c, vec3(.016, .157, .169), .72 * smoothstep(.02, .3, under));
          c += vec3(.55, .8, .77) * smoothstep(.014, 0., abs(under - .004)) * .55;
          c += shine * .22;
        } else c += shine * .16;
        gl_FragColor = vec4(clamp(c, 0., 1.) * a, a);
      }`;

    const makeWater = (canvas, src, tide) => {
      const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
      if (!gl) return null;
      const prog = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('water shader', gl.getProgramInfoLog(prog)); return null; }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.bindAttribLocation(prog, 0, 'a');
      gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
      const u = n => gl.getUniformLocation(prog, n);
      const loc = { res: u('res'), fit: u('fit'), t: u('t'), tide: u('tide'), level: u('level'), d: u('d') };
      const img = new Image();
      img.src = src;
      const ready = img.decode().then(() => {
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      });
      const data = new Float32Array(MAX * 4);
      const draw = (now, level) => {
        const dpr = Math.min(devicePixelRatio || 1, 1.5);
        const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
        const box = w / h, pic = img.naturalWidth / img.naturalHeight;
        data.fill(0);
        drops.forEach((q, i) => data.set([q.x, q.y, Math.max(0, now - q.at) / 1000, q.power], i * 4));
        gl.uniform2f(loc.res, w, h);
        gl.uniform2f(loc.fit, box > pic ? 1 : box / pic, box > pic ? pic / box : 1);
        gl.uniform1f(loc.t, now / 1000);
        gl.uniform1f(loc.tide, tide ? 1 : 0);
        gl.uniform1f(loc.level, level);
        gl.uniform4fv(loc.d, data);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      return { ready, draw };
    };

    const waters = [
      makeWater($('.day canvas'), 'assets/light.webp', false),
      makeWater($('.tide canvas'), 'assets/deep.webp', true),
    ];
    let nameTop = .6, surface = .52;
    const wide = matchMedia('(min-width: 860px)');
    const links = $('.front .links');
    const measure = () => {
      nameTop = h1.offsetParent ? (h1.offsetParent.offsetTop + h1.offsetTop) / hero.offsetHeight : .6;
      // Phones: the name sits in the water. Desktop: it floats just above the surface.
      surface = wide.matches ? (h1.offsetParent.offsetTop + links.offsetTop - 24) / hero.offsetHeight : nameTop - .075;
      root.style.setProperty('--top', nameTop * 100 + 'svh');
    };
    const waterReady = waters.every(Boolean)
      ? Promise.all(waters.map(w => w.ready)).then(() => {
          root.classList.add('gl');
          let visible = true, nextAmbient = performance.now() + 6000;
          const tick = now => {
            if (!visible) return;
            if (now > nextAmbient) { splash(.1 + Math.random() * .8, .1 + Math.random() * .8, .55); nextAmbient = now + 2600; }
            // The tide climbs over the photo as the visitor scrolls down
            const level = surface - clamp(scrollY / hero.offsetHeight) * .8;
            waters.forEach(w => w.draw(now, level));
            requestAnimationFrame(tick);
          };
          new IntersectionObserver(([e]) => {
            const was = visible; visible = e.isIntersecting;
            if (visible && !was) requestAnimationFrame(tick);
          }).observe(hero);
          requestAnimationFrame(tick);
        }).catch(() => {})
      : Promise.resolve();

    let last = { x: 0, y: 0, at: 0 };
    const at = e => { const r = hero.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    hero.addEventListener('pointerdown', e => splash(...at(e), 1.5));
    hero.addEventListener('pointermove', e => {
      const now = performance.now();
      if (now - last.at < 110 || Math.hypot(e.clientX - last.x, e.clientY - last.y) < 26) return;
      last = { x: e.clientX, y: e.clientY, at: now };
      splash(...at(e), .6);
    });

    /* ---------- Opening ---------- */
    h1.setAttribute('aria-label', h1.textContent);
    h1.innerHTML = [...h1.textContent].map((c, i) => `<span aria-hidden="true" style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
    measure();
    addEventListener('resize', measure);
    const events = ['pointerdown', 'wheel', 'keydown', 'touchmove'];
    const finish = () => { root.classList.remove('intro', 'go-now'); events.forEach(n => removeEventListener(n, finish)); };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    Promise.race([Promise.all([waterReady, $('.portrait').decode().catch(() => {}), document.fonts.ready]), wait(1800)]).then(() => {
      measure();
      root.classList.add('go-now');
      setTimeout(() => splash(.5, .42, 2.4), 560);
      setTimeout(() => splash(.5, .42, 1.8), 860);
      setTimeout(finish, 4200);
      events.forEach(n => addEventListener(n, finish, { passive: true })); // tap or scroll to skip
    });

    /* ---------- Things that arrive on scroll ---------- */
    const seen = new IntersectionObserver(list => {
      for (const e of list) if (e.isIntersecting) {
        e.target.classList.remove('wait');
        seen.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -14% 0px' });
    for (const el of $$('.up')) { el.classList.add('wait'); seen.observe(el); }

    /* ---------- Timeline: "you are here" ---------- */
    const line = $('.path ol');
    const stops = [...line.children];
    const where = $('.where');
    const words = $$('.words li');
    const update = () => {
      const vh = innerHeight, mark = vh * .6;
      const box = line.getBoundingClientRect();
      line.style.setProperty('--p', clamp((mark - box.top - 27) / (box.height - 27)));
      let here = -1;
      stops.forEach((li, i) => { if (li.getBoundingClientRect().top + 27 <= mark) here = i; });
      stops.forEach((li, i) => { li.classList.toggle('later', i > here); li.classList.toggle('here', i === here); });
      const time = stops[Math.max(here, 0)].querySelector('time').textContent;
      const label = time.match(/\d{4}/)[0];
      if (where.textContent !== label) {
        where.textContent = label;
        where.classList.remove('swap'); void where.offsetWidth; where.classList.add('swap');
      }
      for (const li of words) {
        const k = clamp((vh * .97 - li.offsetTop - li.offsetParent.getBoundingClientRect().top) / (vh * .2));
        li.style.setProperty('--s', (1 - k) ** 2 * 90);
        li.style.setProperty('--o', .08 + .92 * k);
      }
    };
    let queued = false;
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    update();
  }
}
