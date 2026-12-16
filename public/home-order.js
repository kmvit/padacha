(() => {
  const demo = document.querySelector('#service-demo');
  if (!demo) return;

  // Цены, нормы на одну порцию и начальные остатки для демонстрации.
  const customMenu = document.getElementById('demo-menu');
  const menuConfig = customMenu ? JSON.parse(customMenu.textContent) : {};
  const ingredients = menuConfig.ingredients || {
    rice: ['Рис', 'г', 3000], crab: ['Краб', 'г', 1500],
    eggs: ['Яйца', 'шт.', 60], bread: ['Хлеб', 'г', 2400],
    coffee: ['Кофе в зёрнах', 'г', 1000], milk: ['Молоко', 'мл', 5000]
  };
  const dishes = menuConfig.dishes || [
    {name:'Боул с крабом', photo:'bowl-crab', price:590, station:'Кухня', recipe:{rice:65, crab:60}},
    {name:'Завтрак дня', photo:'breakfast', price:390, station:'Кухня', recipe:{eggs:2, bread:60}},
    {name:'Капучино', photo:'cappuccino', price:220, station:'Бар', recipe:{coffee:18, milk:150}},
    {name:'Эспрессо', photo:'espresso', price:150, station:'Бар', recipe:{coffee:18}}
  ];
  const initialOrder = () => ({counts:[1, 0, 1, 0], sent:false, served:false, courier:false, paid:false, ready:new Set()});
  const orders = {counter:initialOrder(), hall:initialOrder(), delivery:initialOrder()};
  let mode = menuConfig.mode || 'counter';
  const byId = id => document.getElementById(id);
  const modes = document.querySelector('.service-modes');
  const menu = byId('service-menu');
  const send = byId('send-ticket');
  const pay = byId('pay-ticket');
  const finish = byId('finish-ticket');
  const ticket = byId('ticket-lines');
  const ledger = demo.querySelector('details');
  const money = value => value.toLocaleString('ru-RU') + ' ₽';

  const controls = dishes.map((dish, index) => {
    const row = document.createElement('div');
    row.className = 'dish-row';
    row.innerHTML = '<img loading="lazy" alt="" src="/photo-' + dish.photo + '.webp">' +
      '<span class="dish-name">' + dish.name + '<small class="dish-price">' + money(dish.price) + '</small></span>';
    const stepper = document.createElement('div');
    stepper.className = 'dish-stepper';
    function quantityButton(delta, label, symbol) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = symbol;
      button.setAttribute('aria-label', label + ' · ' + dish.name);
      button.addEventListener('click', () => {
        orders[mode].counts[index] += delta;
        render();
        if (button.hidden || button.disabled) (delta < 0 ? plus : minus).focus();
      });
      return button;
    }
    const minus = quantityButton(-1, 'Убрать порцию', '−');
    const plus = quantityButton(1, 'Добавить порцию', '+');
    const quantity = document.createElement('output');
    quantity.setAttribute('aria-label', 'Количество · ' + dish.name);
    stepper.append(minus, quantity, plus);
    row.append(stepper);
    menu.append(row);
    return {row, minus, quantity, plus};
  });

  function showStock(order, used) {
    byId('stock-caption').textContent = order.paid
      ? 'Продажа проведена. Расход и остаток показаны по учебным техкартам.'
      : 'Пример техкарт. До продажи здесь виден расчёт расхода для выбранных порций.';
    const rows = Object.entries(used).map(([id, amount]) => {
      const [name, unit, start] = ingredients[id];
      return '<tr><th scope="row">' + name + ', ' + unit + '</th><td>' + start +
        '</td><td>−' + amount + '</td><td>' + (start - amount) + '</td></tr>';
    });
    byId('stock-lines').innerHTML = rows.length
      ? '<table><thead><tr><th>Продукт</th><th>Было</th><th>Расход</th><th>' +
        (order.paid ? 'Осталось' : 'Будет') + '</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>'
      : 'Добавьте в заказ еду или напиток.';
  }

  function render(effect, changedStation) {
    const order = orders[mode];
    const hall = mode === 'hall';
    const delivery = mode === 'delivery';
    const complete = delivery ? order.served : order.paid;
    const stations = new Map();
    const used = {};
    let total = 0;
    controls.forEach(({row, minus, quantity, plus}, index) => {
      const count = order.counts[index];
      row.hidden = order.sent && !count;
      minus.hidden = order.sent || !count;
      plus.hidden = order.sent;
      plus.disabled = count >= 5;
      quantity.hidden = !count;
      quantity.value = order.sent ? '× ' + count : String(count);
      if (!count) return;
      const dish = dishes[index];
      total += dish.price * count;
      const station = hall ? dish.station : 'Стойка';
      if (!stations.has(station)) stations.set(station, []);
      stations.get(station).push(dish.name + ' × ' + count);
      for (const [id, amount] of Object.entries(dish.recipe)) {
        used[id] = (used[id] || 0) + amount * count;
      }
    });
    byId('guest-location').textContent = delivery ? 'Доставка · Учебная улица, 1' : hall ? 'В зале · Стол 7' : 'У стойки · Заказ № 17';
    byId('ticket-location').textContent = delivery ? 'Доставка · Заказ № 17' : hall ? 'Команда зала · Стол 7' : 'Бариста · Заказ № 17';
    byId('service-role').textContent = delivery ? (order.served ? 'В пути' : 'Доставка') : order.served ? 'Касса' : (hall ? 'Кухня и бар' : 'Экран стойки');
    ticket.hidden = order.served;
    byId('order-terminal').hidden = !order.served;
    byId('terminal-reference').textContent = delivery ? 'Передано курьеру · Заказ № 17' : hall ? 'Стол 7 · Заказ № 17' : 'Стойка · Заказ № 17';
    byId('terminal-total').textContent = money(total);
    byId('terminal-state').textContent = order.paid ? '✓ Оплата прошла' : 'Ожидает оплаты';
    byId('terminal-slip').hidden = !order.paid;
    byId('terminal-receipt-total').textContent = money(total);
    byId('order-sum').textContent = money(total);
    send.hidden = order.sent && !complete;
    send.disabled = !total;
    send.textContent = complete ? (menuConfig.repeat || 'Повторить демо') : delivery ? 'Оплатить в демо' : 'Передать заказ';
    pay.hidden = !order.served || order.paid;
    pay.textContent = 'Оплатить ' + money(total);
    ticket.replaceChildren();
    if (!order.sent) {
      ticket.textContent = delivery ? 'После онлайн-оплаты заказ появится на стойке. В этом примере доставка бесплатная.'
        : hall ? 'После заказа еда появится у повара, напитки — у бармена.'
        : 'Когда гость закажет, бариста увидит еду и напитки в одном чеке.';
    } else {
      for (const [station, lines] of stations) {
        const ready = order.ready.has(station);
        const item = document.createElement('div');
        item.className = 'station';
        item.classList.toggle('print-ticket', effect === 'send');
        item.classList.toggle('station-ready', ready);
        item.classList.toggle('stamp-ready', station === changedStation);
        item.innerHTML = '<div class="station-heading"><strong>' + station + '</strong><span>' +
          (ready ? 'Готово' : 'В работе') + '</span></div><ul><li>' + lines.join('</li><li>') + '</li></ul>';
        if (!ready) {
          const action = document.createElement('button');
          action.type = 'button';
          action.className = 'station-action';
          action.textContent = 'Отметить готовность';
          action.setAttribute('aria-label', station + ' · Отметить готовность');
          action.addEventListener('click', () => {
            order.ready.add(station);
            render('ready', station);
            (ticket.querySelector('button') || finish).focus();
          });
          item.append(action);
        }
        ticket.append(item);
      }
    }
    const allReady = order.sent && order.ready.size === stations.size;
    const waiter = byId('waiter-screen');
    waiter.hidden = !hall || order.served;
    const handoff = byId(hall ? 'waiter-handoff' : 'counter-handoff');
    if (finish.parentElement !== handoff) handoff.append(finish);
    if (!waiter.hidden) {
      waiter.classList.toggle('can-serve', allReady);
      byId('waiter-status').textContent = allReady ? 'Всё готово — можно подавать'
        : order.sent ? 'Готовность позиций' : 'Ожидаем заказ со стола';
      const items = byId('waiter-items');
      items.replaceChildren();
      if (order.sent) {
        for (const [station, lines] of stations) {
          const ready = order.ready.has(station);
          for (const line of lines) {
            const row = document.createElement('li');
            const name = document.createElement('span');
            name.textContent = line;
            const status = document.createElement('strong');
            status.textContent = ready ? '✓ Готово' : 'Готовится';
            row.classList.toggle('ready', ready);
            row.append(name, status);
            items.append(row);
          }
        }
      }
    }
    const labels = delivery ? ['Меню', 'Готовим', 'Курьер', 'В пути'] : ['Меню', 'Готовим', 'Выдача', 'Оплата'];
    const step = order.served ? 3 : allReady ? 2 : order.sent ? 1 : 0;
    demo.dataset.mode = mode;
    demo.classList.toggle('order-transmitting', effect === 'send');
    demo.classList.toggle('order-sent', order.sent);
    demo.classList.toggle('order-paid', order.paid);
    demo.classList.toggle('payment-arrived', effect === 'pay');
    demo.querySelectorAll('.order-progress li').forEach((item, index) => {
      item.textContent = labels[index];
      item.classList.toggle('reached', index <= step);
      if (index === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    byId('guest-message').textContent = order.paid ? 'Оплачено ' + money(total) + '. Спасибо!'
      : order.served ? 'Заказ у вас. Можно оплатить демо-счёт.'
      : allReady ? (hall ? 'Официант может подать заказ на стол 7.' : 'Заказ № 17 можно забрать.')
      : order.sent ? 'Заказ принят. Готовим для вас.' : '';
    finish.hidden = !allReady || order.served;
    finish.textContent = hall ? 'Подать на стол' : 'Выдать заказ';
    if (delivery && order.sent) {
      const status = order.served ? 'Заказ в пути.' : order.courier ? 'Курьер прибыл за заказом.'
        : allReady ? 'Заказ собран. Можно вызвать курьера.' : 'Готовим заказ.';
      byId('guest-message').textContent = 'Оплачено онлайн ' + money(total) + '. ' + status;
      finish.textContent = order.courier ? 'Передать курьеру' : 'Вызвать курьера в демо';
    }
    if (customMenu) {
      demo.dataset.scene = complete ? 'done' : allReady ? 'serve' : order.ready.size ? 'cook' : order.sent ? 'sent' : 'menu';
    }
    showStock(order, used);
    modes.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    });
  }

  document.querySelectorAll('[data-start]').forEach(link => {
    link.addEventListener('click', () => {
      mode = link.dataset.start;
      render();
    });
  });
  modes.addEventListener('click', event => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    mode = button.dataset.mode;
    render();
  });
  send.addEventListener('click', () => {
    if (orders[mode].sent) {
      orders[mode] = initialOrder();
      ledger.open = false;
      render();
      controls[0].plus.focus();
    } else {
      orders[mode].sent = true;
      orders[mode].paid = mode === 'delivery';
      render('send');
      ticket.querySelector('button').focus();
    }
  });
  finish.addEventListener('click', () => {
    if (mode === 'delivery' && !orders[mode].courier) {
      orders[mode].courier = true;
      render();
      return;
    }
    orders[mode].served = true;
    render();
    if (mode === 'delivery') byId('order-terminal').focus();
    else pay.focus();
  });
  pay.addEventListener('click', () => {
    orders[mode].paid = true;
    ledger.open = true;
    render('pay');
    byId('order-terminal').focus();
  });
  render();
  demo.hidden = false;
})();
