(() => {
  const menu = document.querySelector('#menu');
  const burger = document.querySelector('#burger');
  const syncMenu = () => {
    burger.textContent = menu.classList.contains('open') ? '×' : '☰';
  };
  new MutationObserver(syncMenu).observe(menu, {attributes:true, attributeFilter:['class']});
  const header = document.querySelector('.mast');
  header.addEventListener('focusout', event => {
    if (!event.relatedTarget || header.contains(event.relatedTarget)) return;
    header.querySelector('.drop.open .drop-btn')?.click();
    if (menu.classList.contains('open')) burger.click();
  });

  const venue = new URLSearchParams(location.search).get('venue');
  const formType = document.querySelector('select[name=venue]');
  if (formType && ['counter','hall'].includes(venue)) formType.value = venue;
  if (formType) {
    function saveVenue(value) {
      const url = new URL(location.href);
      if (value) url.searchParams.set('venue', value);
      else url.searchParams.delete('venue');
      history.replaceState(history.state, '', url);
    }
    formType.addEventListener('change', () => saveVenue(formType.value));
    document.querySelectorAll('a[data-venue]').forEach(link => {
      link.addEventListener('click', () => saveVenue(link.dataset.venue));
    });
  }
  const service = document.querySelector('#service');
  if (service) {
    const advice = document.querySelector('#advice');
    const initial = advice.textContent;
    service.onchange = () => {
      const mode = service.value;
      const result = {mixed:'hall',delivery:'counter'}[mode] || mode;
      document.querySelectorAll('.plan').forEach(plan => {
        const match = plan.querySelector('[data-venue]').dataset.venue === result;
        plan.classList.toggle('chosen', match);
      });
      advice.textContent = {
        counter:'Подойдёт «Стойка». Весь заказ ведёт один сотрудник.',
        hall:'Подойдёт «Зал». Официант ведёт стол, кухня и бар видят свои позиции.',
        mixed:'Рассмотрите «Зал» для работы со столами. Обсудите с нами, как организовать выдачу у стойки.',
        delivery:'Для выдачи по номеру начните со «Стойки». Если кухня и бар работают отдельно, уточните схему до подключения.'
      }[mode] || initial;
    };
    service.onchange();
  }
})();

document.querySelectorAll('[data-sandbox]').forEach(form => {
  form.addEventListener('submit', event => {
    event.preventDefault();
    form.querySelector('.lead-msg').textContent = 'Поля заполнены. В режиме предпросмотра данные не отправляются.';
  });
});

document.addEventListener('DOMContentLoaded', () => {
  const mode = new URLSearchParams(location.search).get('mode');
  if (['counter','delivery','hall'].includes(mode)) {
    document.querySelector('.service-modes [data-mode=' + mode + ']')?.click();
  }
});

const siteCounter = document.currentScript.dataset.counter;
window.dataLayer = window.dataLayer || [];
document.addEventListener('click', event => {
  const control = event.target.closest('a,button');
  if (!control) return;
  const goal = control.matches('[href*="#call"]') ? 'click_connect'
    : control.matches('[href*="/demo/"],[href*="demo.padacha.ru"],[href*="#hero-order"]') ? 'click_demo'
    : control.matches('a[href^="mailto:"]') ? 'click_email'
    : control.matches('a[href^="tel:"]') ? 'click_phone'
    : control.matches('a[href*="max.ru/"],a[href*="t.me/"],a[href*="wa.me/"]') ? 'click_messenger'
    : control.matches('#watch') ? 'watch_film'
    : control.matches('#send-ticket') && !document.querySelector('.order-sent') ? 'demo_order'
    : control.matches('[data-export],[data-blank]') ? 'export_template' : null;
  if (goal) {
    window.dataLayer.push({event:goal});
    if (siteCounter && typeof window.ym === 'function') window.ym(Number(siteCounter), 'reachGoal', goal);
  }
}, true);

// Сохраняем старые закладки на разделы общей страницы инструментов.
if (location.pathname.endsWith('/tools/') && /^#(recipe|margin|check|point|payroll)$/.test(location.hash)) {
  location.replace(location.pathname + location.hash.slice(1) + '/');
}
