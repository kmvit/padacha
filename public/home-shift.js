(function () {
  var venue = document.querySelector('#call select[name="venue"]');
  if (venue) {
    document.querySelectorAll('a[data-venue]').forEach(function (link) {
      link.addEventListener('click', function () {
        venue.value = link.dataset.venue;
      });
    });
  }
  var buttons = document.querySelectorAll('[data-stage]');
  var image = document.getElementById('stage-image');
  var link = document.getElementById('stage-link');
  var label = document.getElementById('stage-label');
  var description = document.getElementById('stage-description');
  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      var name = button.textContent.trim();
      image.src = button.dataset.stage;
      image.alt = 'Открыть в полном размере: ' + name;
      link.href = button.dataset.stage;
      label.textContent = name;
      description.textContent = button.dataset.description;
      buttons.forEach(function (item) {
        item.setAttribute('aria-pressed', String(item === button));
      });
    });
  });
})();

(function () {
  var story = document.querySelector('[data-hero-story]');
  if (!story) return;

  var hero = story.closest('.hero');
  var modes = story.querySelector('[data-hero-modes]');
  var buttons = Array.from(modes.querySelectorAll('[data-hero-mode]'));
  var scenes = Array.from(story.querySelectorAll('[data-hero-scene]'));
  var players = new Map();
  var current;
  var gesture;

  function mount(scene) {
    var video = scene.querySelector('video');
    var deferredLoad = video.preload === 'none';
    var slider = scene.querySelector('input[type="range"]');
    var steps = Array.from(scene.querySelectorAll('[data-hero-step]'));
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var active = false;
    var frame = 0;
    var currentStep;
    var progress = 0;

    function update() {
      frame = 0;
      if (!active || !Number.isFinite(video.duration)) return;

      var time = progress * Math.max(0, video.duration - .05);
      if (!video.seeking && Math.abs(video.currentTime - time) >= 1 / 60) {
        video.currentTime = time;
      }
      var step = steps.reduce(function (result, item) {
        return time >= Number(item.dataset.heroStep) ? item : result;
      }, steps[0]);
      if (step !== currentStep) {
        if (currentStep) currentStep.removeAttribute('aria-current');
        step.setAttribute('aria-current', 'step');
        currentStep = step;
      }
    }

    function schedule() {
      if (active && !frame) frame = requestAnimationFrame(update);
    }

    function refreshSlider() {
      slider.disabled = !active || !Number.isFinite(video.duration);
      schedule();
    }

    function syncMode() {
      active = !reducedMotion.matches && !video.error;
      scene.classList.toggle('is-scrubbing', active);
      video.controls = !active;
      video.preload = active ? 'auto' : 'metadata';
      if (active) {
        video.pause();
      } else if (currentStep) {
        currentStep.removeAttribute('aria-current');
        currentStep = null;
      }
      refreshSlider();
    }

    function scrub(delta, distance) {
      if (slider.disabled) return 0;
      var next = Math.max(0, Math.min(1, progress + delta / distance));
      if (next === progress) return 0;
      var consumed = (next - progress) * distance;
      progress = next;
      slider.value = String(Math.round(progress * 100));
      schedule();
      return consumed;
    }

    slider.addEventListener('input', function () {
      progress = Number(slider.value) / 100;
      schedule();
    });
    video.addEventListener('loadedmetadata', refreshSlider);
    video.addEventListener('seeked', schedule);
    video.addEventListener('error', syncMode);
    reducedMotion.addEventListener('change', syncMode);
    syncMode();
    if (deferredLoad) video.load();
    return { video: video, scrub: scrub };
  }

  function show(mode) {
    var scene = scenes.find(function (item) { return item.dataset.heroScene === mode; });
    if (scene === current) return;
    if (current) {
      players.get(current).video.pause();
      current.hidden = true;
    }
    scene.hidden = false;
    if (!players.has(scene)) players.set(scene, mount(scene));
    current = scene;
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.heroMode === mode));
    });
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () { show(button.dataset.heroMode); });
  });
  show('counter');
  hero.addEventListener('wheel', function (event) {
    if (event.ctrlKey || !event.cancelable || !event.deltaY) return;
    var units = [1, 16, 520][event.deltaMode];
    if (players.get(current).scrub(event.deltaY * units, 520)) event.preventDefault();
  }, { passive: false });
  hero.addEventListener('touchstart', function (event) {
    gesture = null;
    if (event.touches.length !== 1 || event.target.closest('input')) return;
    var touch = event.touches[0];
    gesture = { x: touch.clientX, y: touch.clientY, scene: current, mode: null };
  }, { passive: true });
  hero.addEventListener('touchmove', function (event) {
    if (!gesture) return;
    if (event.touches.length !== 1 || !event.cancelable || gesture.scene !== current) {
      gesture = null;
      return;
    }

    var touch = event.touches[0];
    var delta = gesture.y - touch.clientY;
    if (!gesture.mode) {
      var horizontal = Math.abs(touch.clientX - gesture.x);
      if (Math.max(horizontal, Math.abs(delta)) < 6) return;
      if (horizontal >= Math.abs(delta)) {
        gesture = null;
        return;
      }
    }

    var consumed = gesture.mode === 'scroll' ? 0 : players.get(current).scrub(delta, 320);
    if (!consumed && !gesture.mode) {
      gesture = null;
      return;
    }

    event.preventDefault();
    gesture.y = touch.clientY;
    // Once the browser has ceded this swipe, pass its remaining travel to the page.
    var remainder = delta - consumed;
    if (gesture.mode === 'scroll' || Math.abs(remainder) > .01) {
      gesture.mode = 'scroll';
      window.scrollBy({ top: remainder, behavior: 'instant' });
    } else {
      gesture.mode = 'scrub';
    }
  }, { passive: false });
  function endGesture() {
    gesture = null;
  }
  hero.addEventListener('touchend', endGesture, { passive: true });
  hero.addEventListener('touchcancel', endGesture, { passive: true });
  modes.hidden = false;
})();
