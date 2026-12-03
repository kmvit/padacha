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
