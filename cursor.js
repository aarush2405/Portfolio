(function () {
  const isTouchOrMobileDevice = () => {
    const coarsePointer = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const iPadOS = (/Macintosh/i.test(navigator.userAgent) || navigator.platform === 'MacIntel') && navigator.maxTouchPoints > 1;
    const isIOS = typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout', 'none');
    return coarsePointer || mobileUA || iPadOS || isIOS;
  };

  const initCanvasCursor = () => {
    const canvasEl = document.getElementById('canvas');
    const disableCursor = () => {
      if (ctx) {
        ctx.running = false;
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
      if (canvasEl) {
        canvasEl.style.display = 'none';
        canvasEl.remove();
      }
      document.removeEventListener('mousemove', onMousemove);
    };

    if (isTouchOrMobileDevice() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (canvasEl) {
        canvasEl.style.display = 'none';
        canvasEl.remove();
      }
      return;
    }

    var ctx,
      f,
      e = 0,
      pos = {},
      lines = [],
      E = {
        debug: true,
        friction: 0.5,
        trails: 8,
        size: 20,
        dampening: 0.25,
        tension: 0.98,
      };

    function n(opts) {
      this.init(opts || {});
    }
    n.prototype = {
      init: function (opts) {
        this.phase = opts.phase || 0;
        this.offset = opts.offset || 0;
        this.frequency = opts.frequency || 0.001;
        this.amplitude = opts.amplitude || 1;
      },
      update: function () {
        this.phase += this.frequency;
        e = this.offset + Math.sin(this.phase) * this.amplitude;
        return e;
      },
      value: function () {
        return e;
      },
    };

    function Node() {
      this.x = 0;
      this.y = 0;
      this.vy = 0;
      this.vx = 0;
    }

    function Line(opts) {
      this.init(opts || {});
    }
    Line.prototype = {
      init: function (opts) {
        this.spring = opts.spring + 0.1 * Math.random() - 0.02;
        this.friction = E.friction + 0.01 * Math.random() - 0.002;
        this.nodes = [];
        for (var t, n = 0; n < E.size; n++) {
          t = new Node();
          t.x = pos.x;
          t.y = pos.y;
          this.nodes.push(t);
        }
      },
      update: function () {
        var e = this.spring,
          t = this.nodes[0];
        t.vx += (pos.x - t.x) * e;
        t.vy += (pos.y - t.y) * e;
        for (var n, i = 0, a = this.nodes.length; i < a; i++) {
          t = this.nodes[i];
          if (i > 0) {
            n = this.nodes[i - 1];
            t.vx += (n.x - t.x) * e;
            t.vy += (n.y - t.y) * e;
            t.vx += n.vx * E.dampening;
            t.vy += n.vy * E.dampening;
          }
          t.vx *= this.friction;
          t.vy *= this.friction;
          t.x += t.vx;
          t.y += t.vy;
          e *= E.tension;
        }
      },
      draw: function () {
        var e,
          t,
          n = this.nodes[0].x,
          i = this.nodes[0].y;
        ctx.beginPath();
        ctx.moveTo(n, i);
        var a, o = this.nodes.length - 2;
        for (a = 1; a < o; a++) {
          e = this.nodes[a];
          t = this.nodes[a + 1];
          n = 0.5 * (e.x + t.x);
          i = 0.5 * (e.y + t.y);
          ctx.quadraticCurveTo(e.x, e.y, n, i);
        }
        e = this.nodes[a];
        if (t) {
          t = this.nodes[a + 1];
          ctx.quadraticCurveTo(e.x, e.y, t.x, t.y);
        }
        ctx.stroke();
        ctx.closePath();
      },
    };

    function onMousemove(e) {
      if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) {
        disableCursor();
        return;
      }
      function o() {
        lines = [];
        for (var e = 0; e < E.trails; e++)
          lines.push(new Line({ spring: 0.45 + (e / E.trails) * 0.025 }));
      }
      function c(e) {
        if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) {
          disableCursor();
          document.removeEventListener('mousemove', c);
          return;
        }
        pos.x = e.clientX;
        pos.y = e.clientY;
      }
      document.removeEventListener('mousemove', onMousemove);
      document.addEventListener('mousemove', c);
      c(e);
      o();
      render();
    }

    function render() {
      if (ctx.running) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'hsla(' + Math.round(f.update()) + ',90%,50%,0.25)';
        ctx.lineWidth = 1;
        for (var e = 0, t = E.trails; e < t; e++) {
          var n = lines[e];
          n.update();
          n.draw();
        }
        ctx.frame++;
        window.requestAnimationFrame(render);
      }
    }

    function resizeCanvas() {
      ctx.canvas.width = window.innerWidth;
      ctx.canvas.height = window.innerHeight;
    }

    const renderCanvas = function () {
      if (!canvasEl) return;
      ctx = canvasEl.getContext('2d');
      ctx.running = true;
      ctx.frame = 1;
      f = new n({
        phase: Math.random() * 2 * Math.PI,
        amplitude: 85,
        frequency: 0.0015,
        offset: 285,
      });
      document.addEventListener('mousemove', onMousemove);
      document.addEventListener('touchstart', disableCursor, { passive: true, once: true });
      document.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') disableCursor();
      }, { passive: true });
      window.addEventListener('resize', resizeCanvas);
      window.addEventListener('focus', () => {
        if (!ctx.running) {
          ctx.running = true;
          render();
        }
      });
      window.addEventListener('blur', () => {
        ctx.running = false;
      });
      resizeCanvas();
    };

    renderCanvas();
  };

  document.addEventListener('DOMContentLoaded', initCanvasCursor);
})();
