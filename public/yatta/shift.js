// Оформление только для локального варианта YATTA. Ссылки, тарифы и формы
// остаются из общего шаблона главной.
(() => {
  const find = selector => document.querySelector(selector);
  function frame(file, alt, question, reply) {
    const figure = document.createElement('figure');
    figure.className = 'shift-frame';
    const image = new Image();
    image.loading = 'lazy';
    image.alt = alt;
    image.src = '/yatta/' + file;
    figure.append(image);
    if (question) {
      const caption = document.createElement('figcaption');
      caption.className = 'dialogue';
      for (const line of [question, reply]) {
        const p = document.createElement('p');
        p.textContent = '— ' + line;
        caption.append(p);
      }
      figure.append(caption);
    }
    return figure;
  }

  find('.guest-menu-screens').replaceWith(frame('qr.webp', 'Гостья выбирает рамен на телефоне',
    'А меню ей дать?', 'Она уже выбирает.'));
  find('.delivery-modes img').replaceWith(frame('courier.webp', 'Шеф передаёт заказ курьеру'));
  find('.delivery-modes article:last-child img').replaceWith(frame('open.jpg', 'Напарник встречает гостей у окна выдачи'));
  find('#menu-catalog > img').replaceWith(frame('egg.jpg', 'Половинка яйца с золотым желтком в горячем рамене',
    'А можно два яйца?', 'Хоть три.'));
  const catalog = find('#menu-catalog dl').children;
  catalog[1].querySelector('dd').textContent = 'Объедините обычный и большой рамен в одной карточке. Для каждой порции задайте цену, вес, время приготовления и техкарту.';
  catalog[2].querySelector('dd').textContent = 'Добавьте к разным супам один набор добавок. Гость выберет яйцо или двойную порцию лапши. Для каждой добавки можно задать цену и бонус сотруднику.';
  catalog[3].querySelector('dd').textContent = 'Закончились яйца? Отключите только эту добавку. Сезонное блюдо можно убрать в архив и вернуть позже.';
  find('#system .section-title').append(frame('pay.webp', 'Оплата картой у стойки',
    'Это всё один счёт?!', 'Уже разделил.'));
  find('#inventory > img').replaceWith(frame('stock.webp', 'Повар выглядывает из-за горы свежей лапши',
    'Кто столько заказал?!', 'Ты. Вчера.'));
  find('#inventory dl > div:nth-child(2) dd').textContent = 'На порцию рамена уходит 150 г лапши? Укажите это в техкарте. Если гость добавит яйцо, Падача учтёт и его по настроенным правилам.';
  find('.plan').prepend(frame('chefs.jpg', 'Повара принимают заказы у стойки'));
  find('.plan-hall').prepend(frame('hall.webp', 'Обед в зале лапшичной'));

  // Собираем подробности в раскрывающиеся разделы, сохраняя исходные ссылки.
  const office = find('.backoffice-grid');
  find('#backoffice-title').textContent = 'После смены';
  find('.backoffice-grid img').remove();
  const topics = document.createElement('div');
  topics.className = 'faq-list';
  for (const article of office.querySelectorAll('article')) {
    const details = document.createElement('details');
    if (article.id) details.id = article.id;
    const summary = document.createElement('summary');
    summary.textContent = article.querySelector('h3').textContent;
    const plus = document.createElement('span');
    plus.setAttribute('aria-hidden', 'true');
    plus.textContent = '+';
    summary.append(plus);
    details.append(summary, ...article.querySelectorAll('p, a'));
    topics.append(details);
  }
  topics.firstChild.open = true;
  office.replaceChildren(frame('cash.webp', 'Повара сверяют итоги смены на планшете',
    'Опять миски считать?!', 'Открой отчёт.'), topics);
  function openTopic() {
    const target = document.getElementById(location.hash.slice(1));
    if (topics.contains(target) && target.tagName === 'DETAILS') target.open = true;
  }
  openTopic();
  window.addEventListener('hashchange', openTopic);

  find('.video-feature > div').append(frame('seconds.jpg', 'Гости просят добавки'));
  find('.launch-steps').before(frame('facade.jpg', 'Лапшичная перед открытием'));
  find('.photo-title').append(frame('photo.webp', 'Повара снимают рамен для меню',
    'Можно уже есть?', 'Сначала фото.'));
  find('.faq-heading').append(frame('band.jpg', 'Шеф завязывает повязку перед сменой'));
  find('.contact-grid > div').prepend(frame('welcome.webp', 'Повара приглашают в свою лапшичную'));
})();
