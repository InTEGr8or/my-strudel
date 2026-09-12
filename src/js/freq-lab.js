(function (root) {
  var WINDOW_S = 0.1;
  var LINE_WIDTH = 0.2;
  var NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  var A4_MIDI = 69;
  var A4_HZ = 440;

  function hzOfMidi(midi) {
    return A4_HZ * Math.pow(2, (midi - A4_MIDI) / 12);
  }

  function midiOfHz(hz) {
    return A4_MIDI + 12 * Math.log(hz / A4_HZ) / Math.LN2;
  }

  function isLetterMidi(midi) {
    var pc = ((midi % 12) + 12) % 12;
    return pc !== 1 && pc !== 3 && pc !== 6 && pc !== 8 && pc !== 10;
  }

  function sliderPercent(hz, min, max) {
    if (max === min) return 0;
    return ((hz - min) / (max - min)) * 100;
  }

  function ticksInRange(min, max) {
    var start = Math.ceil(midiOfHz(min) - 1e-6);
    var end = Math.floor(midiOfHz(max) + 1e-6);
    var out = [];
    var m;
    for (m = start; m <= end; m++) {
      var hz = hzOfMidi(m);
      if (hz < min - 0.05 || hz > max + 0.05) continue;
      out.push({
        midi: m,
        hz: hz,
        percent: sliderPercent(hz, min, max),
        letter: isLetterMidi(m),
        name: NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1),
      });
    }
    return out;
  }

  root.FREQ_LAB_WINDOW_S = WINDOW_S;
  root.FREQ_LAB_LINE_WIDTH = LINE_WIDTH;

  if (typeof customElements === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = {
        WINDOW_S: WINDOW_S,
        LINE_WIDTH: LINE_WIDTH,
        hzOfMidi: hzOfMidi,
        ticksInRange: ticksInRange,
        isLetterMidi: isLetterMidi,
        sliderPercent: sliderPercent,
      };
    }
    return;
  }

  class FreqLab extends HTMLElement {
    connectedCallback() {
      if (this._built) return;
      this._built = true;
      var min = parseInt(this.getAttribute('min') || '440', 10);
      var max = parseInt(this.getAttribute('max') || '880', 10);
      var value = parseInt(this.getAttribute('value') || String(min), 10);
      if (min > max) {
        var swap = min;
        min = max;
        max = swap;
      }
      if (value < min) value = min;
      if (value > max) value = max;

      this.innerHTML =
        '<div class="freq-row">' +
          '<button type="button" class="freq-toggle setting-switch" role="switch" aria-checked="false" title="Tap for a short tone. Double-tap or press and slide to hold.">' +
            '<span class="setting-switch-label">Tone</span>' +
            '<span class="setting-switch-track" aria-hidden="true"><span class="setting-switch-knob"></span></span>' +
          '</button>' +
          '<span class="freq-hz">' + value + '</span>' +
          '<span>Hz</span>' +
          '<span class="freq-note"></span>' +
          '<span class="freq-cents" style="opacity:0.7;font-size:0.85rem"></span>' +
        '</div>' +
        '<div class="freq-track">' +
          '<input class="freq-slider" type="range" min="' + min + '" max="' + max + '" value="' + value + '" step="1">' +
          '<div class="freq-ruler">' + this._rulerHtml(min, max) + '<span class="freq-explore-marker" aria-hidden="true"></span></div>' +
        '</div>' +
        '<div class="freq-wave-box">' +
          '<canvas class="freq-scope" width="780" height="140" aria-label="A tenth of a second of the slider frequency"></canvas>' +
          '<div class="freq-wave-legend">This screen is 0.1 seconds wide.</div>' +
        '</div>';
      this._bind();
    }

    _rulerHtml(min, max) {
      var ticks = ticksInRange(min, max);
      var i;
      var html = '';
      for (i = 0; i < ticks.length; i++) {
        var t = ticks[i];
        html += '<span class="freq-tick ' + (t.letter ? 'letter' : 'half') + '" style="left:' + t.percent.toFixed(3) + '%" aria-hidden="true"></span>';
      }
      var letterTicks = [];
      var accidentalTicks = [];
      for (i = 0; i < ticks.length; i++) {
        if (ticks[i].letter) letterTicks.push(ticks[i]);
        else accidentalTicks.push(ticks[i]);
      }
      for (i = 0; i < letterTicks.length; i++) {
        var lab = letterTicks[i];
        var text = lab.name;
        if (Math.abs(lab.hz - 440) < 0.05) text = 'A4<span class="freq-hz-hint"> 440</span>';
        else if (Math.abs(lab.hz - 880) < 0.05) text = 'A5<span class="freq-hz-hint"> 880</span>';
        var edge = i === 0 ? ' start' : (i === letterTicks.length - 1 ? ' end' : '');
        html += '<button type="button" class="freq-mark note-btn' + edge + '" style="left:' + lab.percent.toFixed(3) + '%" data-hz="' +
          Math.round(lab.hz) + '" aria-label="Set to ' + lab.name + ', ' + Math.round(lab.hz) + ' hertz">' + text + '</button>';
      }
      for (i = 0; i < accidentalTicks.length; i++) {
        var acc = accidentalTicks[i];
        var shortName = acc.name.replace(/-?\d+$/, '');
        html += '<button type="button" class="freq-accidental-mark note-btn" style="left:' + acc.percent.toFixed(3) + '%" data-hz="' +
          Math.round(acc.hz) + '" aria-label="Set to ' + acc.name + ', ' + Math.round(acc.hz) + ' hertz">' + shortName + '</button>';
      }
      return html;
    }

    _bind() {
      var rootEl = this;
      var slider = this.querySelector('.freq-slider');
      var toggle = this.querySelector('.freq-toggle');
      var hzEl = this.querySelector('.freq-hz');
      var noteEl = this.querySelector('.freq-note');
      var centsEl = this.querySelector('.freq-cents');
      var scope = this.querySelector('.freq-scope');
      var ruler = this.querySelector('.freq-ruler');
      var marker = this.querySelector('.freq-explore-marker');
      if (!slider || !toggle) return;

      var sliderMin = parseInt(slider.min, 10);
      var sliderMax = parseInt(slider.max, 10);
      var standardTicks = ticksInRange(sliderMin, sliderMax);

      var ctx = null;
      var osc = null;
      var gain = null;
      var latched = false;
      var pointerDown = false;
      var startX = 0;
      var startY = 0;
      var slid = false;
      var downAt = 0;
      var pulseTimer = 0;
      var lastTap = 0;
      var phase = 0;
      var phaseB = 0;
      var waveRaf = 0;
      var lastFrame = 0;

      var compareActive = false;
      var comparePointerId = null;
      var compareTimer = 0;
      var compareStartX = 0;
      var compareStartY = 0;
      var pendingHz = 0;
      var rootIsMain = false;
      var rootOsc = null;
      var rootGain = null;
      var exploreOsc = null;
      var exploreGain = null;
      var exploreHzCurrent = 0;

      function hzNow() { return parseInt(slider.value, 10); }

      function snapHz(hz) {
        var i, best = null, bestDiff = Infinity;
        for (i = 0; i < standardTicks.length; i++) {
          var tick = standardTicks[i];
          var diff = Math.abs(hz - tick.hz);
          if (diff <= tick.hz * 0.01 && diff < bestDiff) {
            bestDiff = diff;
            best = tick.hz;
          }
        }
        return Math.round(best !== null ? best : hz);
      }

      function hzFromClientX(clientX) {
        var rect = ruler.getBoundingClientRect();
        var frac = rect.width ? (clientX - rect.left) / rect.width : 0;
        frac = Math.max(0, Math.min(1, frac));
        return snapHz(sliderMin + frac * (sliderMax - sliderMin));
      }

      function showMarker(hz) {
        if (!marker) return;
        marker.style.left = sliderPercent(hz, sliderMin, sliderMax).toFixed(3) + '%';
        marker.classList.add('active');
      }

      function hideMarker() {
        if (marker) marker.classList.remove('active');
      }

      function label(hz) {
        var midi = 69 + 12 * Math.log(hz / 440) / Math.LN2;
        var rounded = Math.round(midi);
        var pc = ((rounded % 12) + 12) % 12;
        var oct = Math.floor(rounded / 12) - 1;
        var cents = Math.round((midi - rounded) * 100);
        hzEl.textContent = String(hz);
        noteEl.textContent = NOTE_NAMES[pc] + oct;
        centsEl.textContent = cents === 0 ? 'in tune' : (cents > 0 ? '+' : '') + cents + ' cents';
        drawWaves(hz);
      }

      function sizeScope() {
        if (!scope) return;
        var cssW = scope.clientWidth || scope.parentNode.clientWidth || 780;
        var dpr = window.devicePixelRatio || 1;
        var w = Math.max(320, Math.round(cssW * dpr));
        var h = Math.round(140 * dpr);
        if (scope.width !== w || scope.height !== h) {
          scope.width = w;
          scope.height = h;
        }
      }

      function drawWaves(hz) {
        if (!scope || !scope.getContext) return;
        sizeScope();
        var g = scope.getContext('2d');
        var w = scope.width;
        var h = scope.height;
        g.fillStyle = '#071208';
        g.fillRect(0, 0, w, h);

        var steps = Math.max(w * 4, Math.ceil(hz * 8));
        var mid = h / 2;
        var amp = h * 0.36;
        var i;
        g.beginPath();
        g.strokeStyle = '#7CFF9A';
        g.lineWidth = LINE_WIDTH;
        g.lineJoin = 'round';
        for (i = 0; i <= steps; i++) {
          var t = (i / steps) * WINDOW_S;
          var x = (i / steps) * w;
          var y = mid - amp * Math.sin(2 * Math.PI * hz * t + phase);
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();

        if (compareActive) {
          var stepsB = Math.max(w * 4, Math.ceil(exploreHzCurrent * 8));
          g.beginPath();
          g.strokeStyle = '#FFB347';
          g.lineWidth = LINE_WIDTH;
          g.lineJoin = 'round';
          for (i = 0; i <= stepsB; i++) {
            var tB = (i / stepsB) * WINDOW_S;
            var xB = (i / stepsB) * w;
            var yB = mid - amp * Math.sin(2 * Math.PI * exploreHzCurrent * tB + phaseB);
            if (i === 0) g.moveTo(xB, yB);
            else g.lineTo(xB, yB);
          }
          g.stroke();
        }
      }

      function waveTick(ts) {
        waveRaf = 0;
        if (!osc && !compareActive) {
          drawWaves(hzNow());
          return;
        }
        var dt = lastFrame ? Math.min(0.05, (ts - lastFrame) / 1000) : 0.016;
        lastFrame = ts;
        phase += 2 * Math.PI * hzNow() * dt;
        if (compareActive) phaseB += 2 * Math.PI * exploreHzCurrent * dt;
        drawWaves(hzNow());
        waveRaf = requestAnimationFrame(waveTick);
      }

      function startWaveMotion() {
        lastFrame = 0;
        if (!waveRaf) waveRaf = requestAnimationFrame(waveTick);
      }

      function stopWaveMotion() {
        if (waveRaf) cancelAnimationFrame(waveRaf);
        waveRaf = 0;
        drawWaves(hzNow());
      }

      function beginCompare() {
        var rootHz = hzNow();
        try {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          if (ctx.state === 'suspended') ctx.resume();
        } catch (_) { return; }
        compareActive = true;
        rootIsMain = !!osc;
        if (!rootIsMain) {
          rootOsc = ctx.createOscillator();
          rootGain = ctx.createGain();
          rootOsc.type = 'sine';
          rootOsc.frequency.value = rootHz;
          rootGain.gain.value = 0.06;
          rootOsc.connect(rootGain);
          rootGain.connect(ctx.destination);
          rootOsc.start();
        }
        exploreHzCurrent = pendingHz;
        exploreOsc = ctx.createOscillator();
        exploreGain = ctx.createGain();
        exploreOsc.type = 'sine';
        exploreOsc.frequency.value = exploreHzCurrent;
        exploreGain.gain.value = 0.06;
        exploreOsc.connect(exploreGain);
        exploreGain.connect(ctx.destination);
        exploreOsc.start();
        phaseB = 0;
        showMarker(exploreHzCurrent);
        startWaveMotion();
      }

      function updateExplore(hz) {
        exploreHzCurrent = hz;
        if (exploreOsc) exploreOsc.frequency.setTargetAtTime(hz, ctx.currentTime, 0.01);
        showMarker(hz);
      }

      function endCompare() {
        compareActive = false;
        if (exploreOsc) {
          try { exploreOsc.stop(); exploreOsc.disconnect(); exploreGain.disconnect(); } catch (_) {}
          exploreOsc = null;
          exploreGain = null;
        }
        if (!rootIsMain && rootOsc) {
          try { rootOsc.stop(); rootOsc.disconnect(); rootGain.disconnect(); } catch (_) {}
          rootOsc = null;
          rootGain = null;
        }
        hideMarker();
        if (!osc) stopWaveMotion();
        else drawWaves(hzNow());
      }

      function jumpToNote(hz) {
        slider.value = String(hz);
        setFreq(hz);
      }

      function setLatchUi(on) {
        toggle.setAttribute('aria-checked', on ? 'true' : 'false');
      }

      function startTone() {
        try {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          if (ctx.state === 'suspended') ctx.resume();
        } catch (_) { return; }
        if (osc) {
          osc.frequency.setTargetAtTime(hzNow(), ctx.currentTime, 0.01);
          return;
        }
        osc = ctx.createOscillator();
        gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = hzNow();
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        startWaveMotion();
      }

      function stopTone() {
        if (!osc) return;
        try { osc.stop(); } catch (_) {}
        try { osc.disconnect(); gain.disconnect(); } catch (_) {}
        osc = null;
        gain = null;
        stopWaveMotion();
      }

      function clearPulse() {
        if (pulseTimer) {
          clearTimeout(pulseTimer);
          pulseTimer = 0;
        }
      }

      function setFreq(hz) {
        label(hz);
        if (osc) osc.frequency.setTargetAtTime(hz, ctx.currentTime, 0.01);
      }

      function unlatch() {
        latched = false;
        setLatchUi(false);
        clearPulse();
        stopTone();
      }

      function latchOn() {
        latched = true;
        setLatchUi(true);
        clearPulse();
        startTone();
      }

      toggle.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        pointerDown = true;
        slid = false;
        startX = ev.clientX;
        startY = ev.clientY;
        downAt = Date.now();
        try { toggle.setPointerCapture(ev.pointerId); } catch (_) {}
        if (latched) return;
        startTone();
      });

      toggle.addEventListener('pointermove', function (ev) {
        if (!pointerDown || slid) return;
        var dx = ev.clientX - startX;
        var dy = ev.clientY - startY;
        if (Math.sqrt(dx * dx + dy * dy) > 12) {
          slid = true;
          latchOn();
        }
      });

      toggle.addEventListener('pointerup', function () {
        if (!pointerDown) return;
        pointerDown = false;
        var now = Date.now();
        if (slid) return;
        if (latched) {
          unlatch();
          lastTap = 0;
          return;
        }
        if (now - lastTap < 400) {
          lastTap = 0;
          latchOn();
          return;
        }
        lastTap = now;
        var remain = Math.max(0, 500 - (now - downAt));
        clearPulse();
        pulseTimer = setTimeout(function () {
          pulseTimer = 0;
          if (!latched) stopTone();
        }, remain);
      });

      toggle.addEventListener('pointercancel', function () {
        pointerDown = false;
        if (!latched) stopTone();
      });

      toggle.addEventListener('dblclick', function (ev) {
        ev.preventDefault();
        latchOn();
      });

      slider.addEventListener('input', function () {
        setFreq(hzNow());
      });

      var HOLD_DELAY_MS = 180;
      var SLIDE_THRESHOLD_PX = 6;
      var sliding = false;

      function applySlide(hz) {
        slider.value = String(hz);
        setFreq(hz);
      }

      slider.addEventListener('pointerdown', function (ev) {
        if (comparePointerId !== null) return;
        ev.preventDefault();
        try { slider.focus({ preventScroll: true }); } catch (_) { slider.focus(); }
        comparePointerId = ev.pointerId;
        compareStartX = ev.clientX;
        compareStartY = ev.clientY;
        try { slider.setPointerCapture(ev.pointerId); } catch (_) {}
        pendingHz = hzFromClientX(ev.clientX);
        sliding = false;
        clearTimeout(compareTimer);
        compareTimer = setTimeout(function () {
          compareTimer = 0;
          beginCompare();
        }, HOLD_DELAY_MS);
      });

      slider.addEventListener('pointermove', function (ev) {
        if (comparePointerId === null || ev.pointerId !== comparePointerId) return;
        pendingHz = hzFromClientX(ev.clientX);
        if (compareActive) {
          updateExplore(pendingHz);
          return;
        }
        if (sliding) {
          applySlide(pendingHz);
          return;
        }
        var dx = ev.clientX - compareStartX;
        var dy = ev.clientY - compareStartY;
        if (Math.sqrt(dx * dx + dy * dy) > SLIDE_THRESHOLD_PX) {
          clearTimeout(compareTimer);
          compareTimer = 0;
          sliding = true;
          applySlide(pendingHz);
        }
      });

      function endSliderPointer(ev) {
        if (comparePointerId === null || (ev && ev.pointerId !== comparePointerId)) return;
        clearTimeout(compareTimer);
        compareTimer = 0;
        comparePointerId = null;
        if (compareActive) endCompare();
        sliding = false;
      }

      slider.addEventListener('pointerup', endSliderPointer);
      slider.addEventListener('pointercancel', endSliderPointer);

      ruler.addEventListener('click', function (ev) {
        var btn = ev.target.closest ? ev.target.closest('.note-btn') : null;
        if (!btn) return;
        var hz = parseInt(btn.getAttribute('data-hz'), 10);
        if (!isFinite(hz)) return;
        jumpToNote(hz);
      });

      window.addEventListener('resize', function () { drawWaves(hzNow()); });
      label(hzNow());
      rootEl._draw = function () { drawWaves(hzNow()); };
    }
  }

  customElements.define('freq-lab', FreqLab);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      WINDOW_S: WINDOW_S,
      LINE_WIDTH: LINE_WIDTH,
      hzOfMidi: hzOfMidi,
      ticksInRange: ticksInRange,
      isLetterMidi: isLetterMidi,
      sliderPercent: sliderPercent,
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
