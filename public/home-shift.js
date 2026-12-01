(function () {
  var venue = document.querySelector('#call select[name="venue"]');
  if (venue) {
    document.querySelectorAll('a[data-venue]').forEach(function (link) {
      link.addEventListener('click', function () {
        venue.value = link.dataset.venue;
      });
    });
  }
})();

(function () {
  var workflow = document.getElementById('workflow');
  if (!workflow) return;
  var buttons = Array.from(workflow.querySelectorAll('[data-stage]'));
  var picker = workflow.querySelector('.workflow-picker');
  var select = picker.querySelector('select');
  var image = document.getElementById('stage-image');
  var link = document.getElementById('stage-link');
  var label = document.getElementById('stage-label');
  var description = document.getElementById('stage-description');
  function showStage(button) {
    var name = button.textContent.trim();
    image.src = button.dataset.stage;
    image.alt = 'Открыть в полном размере: ' + name;
    link.href = button.dataset.stage;
    label.textContent = name;
    description.textContent = button.dataset.description;
    select.value = button.dataset.stage;
    buttons.forEach(function (item) {
      item.setAttribute('aria-pressed', String(item === button));
    });
  }

  workflow.querySelectorAll('.workflow-group').forEach(function (group) {
    var options = document.createElement('optgroup');
    options.label = group.querySelector('h3').textContent.trim();
    group.querySelectorAll('[data-stage]').forEach(function (button) {
      options.append(new Option(button.textContent.trim(), button.dataset.stage));
    });
    select.append(options);
  });
  buttons.forEach(function (button) {
    button.addEventListener('click', function () { showStage(button); });
  });
  select.value = buttons.find(function (button) {
    return button.getAttribute('aria-pressed') === 'true';
  }).dataset.stage;
  select.addEventListener('change', function () {
    showStage(buttons[select.selectedIndex]);
  });
  picker.querySelectorAll('[data-stage-offset]').forEach(function (arrow) {
    arrow.addEventListener('click', function () {
      var index = (select.selectedIndex + Number(arrow.dataset.stageOffset) + buttons.length) % buttons.length;
      showStage(buttons[index]);
    });
  });
  picker.hidden = false;
})();

(function () {
  var story = document.querySelector('[data-hero-story]');
  if (!story) return;

  var hero = story.closest('.hero');
  var modes = story.querySelector('[data-hero-modes]');
  var track = story.querySelector('.hero-story-track');
  var pin = track.querySelector('.hero-story-pin');
  var mobileScroll = window.matchMedia('(max-width: 1000px) and (pointer: coarse)');
  var buttons = Array.from(modes.querySelectorAll('[data-hero-mode]'));
  var scenes = Array.from(story.querySelectorAll('[data-hero-scene]'));
  var players = new Map();
  var current;

  function mount(scene) {
    var video = scene.querySelector('video');
    var wheelDistance = scene.dataset.heroScene === 'hall' ? 830 : 620;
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
      if (players.has(scene) && scene === current) syncTrack();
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

    function setProgress(value) {
      var next = Math.max(0, Math.min(1, value));
      if (next === progress) return false;
      progress = next;
      slider.value = String(Math.round(progress * 100));
      schedule();
      return true;
    }

    slider.addEventListener('input', function () {
      setProgress(Number(slider.value) / 100);
      if (scene !== current || !track.classList.contains('is-scroll-linked')) return;
      var top = track.getBoundingClientRect().top;
      var distance = track.clientHeight - pin.offsetHeight;
      if (top <= 0 && top >= -distance) {
        window.scrollBy({ top: top + progress * distance, behavior: 'instant' });
      }
    });
    video.addEventListener('loadedmetadata', refreshSlider);
    video.addEventListener('seeked', schedule);
    video.addEventListener('error', syncMode);
    reducedMotion.addEventListener('change', syncMode);
    syncMode();
    if (deferredLoad) video.load();
    return {
      video: video,
      ready: function () { return !slider.disabled; },
      setProgress: setProgress,
      wheel: function (delta) { return active && setProgress(progress + delta / wheelDistance); }
    };
  }

  function syncScroll() {
    if (!track.classList.contains('is-scroll-linked')) return;
    var distance = track.clientHeight - pin.offsetHeight;
    if (distance > 0) players.get(current).setProgress(-track.getBoundingClientRect().top / distance);
  }

  function syncTrack() {
    track.classList.toggle('is-scroll-linked', mobileScroll.matches && players.get(current).ready());
    syncScroll();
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
    track.dataset.activeScene = mode;
    syncTrack();
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.heroMode === mode));
    });
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () { show(button.dataset.heroMode); });
  });
  show('counter');
  document.addEventListener('wheel', function (event) {
    if (mobileScroll.matches || event.ctrlKey || !event.cancelable || !event.deltaY) return;
    var bounds = hero.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight || event.clientY >= bounds.bottom) return;
    if (event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
    var units = [1, 16, 520][event.deltaMode];
    if (players.get(current).wheel(event.deltaY * units)) event.preventDefault();
  }, { passive: false, capture: true });
  window.addEventListener('scroll', syncScroll, { passive: true });
  mobileScroll.addEventListener('change', syncTrack);
  modes.hidden = false;
})();
