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

    function onWheel(event) {
      if (slider.disabled || event.ctrlKey || !event.cancelable || !event.deltaY) return;
      var units = [1, 16, 520][event.deltaMode];
      var next = Math.max(0, Math.min(1, progress + event.deltaY * units / 520));
      if (next === progress) return;
      event.preventDefault();
      progress = next;
      slider.value = String(Math.round(progress * 100));
      schedule();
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
    return { video: video, onWheel: onWheel };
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
    players.get(current).onWheel(event);
  }, { passive: false });
  modes.hidden = false;
})();
