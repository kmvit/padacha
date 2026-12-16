const loop = document.querySelector('.portrait video');
const motion = document.querySelector('#motion');
function showMotion() {
  motion.textContent = loop.paused ? '▶' : 'Ⅱ';
  motion.setAttribute('aria-label', loop.paused ? 'Включить видео' : 'Поставить на паузу');
}
loop.onplay = loop.onpause = showMotion;
motion.onclick = () => loop.paused ? loop.play().catch(showMotion) : loop.pause();
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) loop.play().catch(showMotion);

const film = document.querySelector('#film');
const movie = film.querySelector('video');
let resume;
document.querySelector('#watch').onclick = () => {
  resume = !loop.paused;
  loop.pause();
  film.showModal();
  movie.play().catch(error => {
    // Закрытие окна до загрузки первого кадра прерывает play().
    if (error.name !== 'AbortError' && film.open) movie.focus();
  });
};
film.onclick = event => {
  if (event.target !== movie) film.close();
};
film.onclose = () => {
  movie.pause();
  if (resume) loop.play().catch(showMotion);
};

const episodes = [
  ['Экран кухни', 'Как мы всё это запомним?!', 'А зачем?', 'rush', '/yatta/kitchen.webp',
    'Падача показывает заказы по очереди. Повар видит, что готовить и сколько времени прошло.'],
  ['QR-меню', 'Кто у них заказ примет?!', 'Уже заказали.', 'qr', '/menu-list.webp',
    'Гости сканируют код на столе, выбирают блюда и отправляют заказ с телефона.'],
  ['Склад', 'А лапши хватит?!', 'До четверга.', 'stock', '/stock.webp',
    'Падача списывает ингредиенты по техкарте. На складе видно, сколько лапши осталось.'],
  ['Доставка', 'Ещё два рамена! Куда?!', 'В соседний дом.', 'courier', '/screens/orders.webp',
    'Гости заказывают с доставкой из вашего онлайн-меню. Заказы можно проверить в журнале.'],
  ['Финансы', 'Мы сегодня хоть заработали?', 'Сейчас покажу.', 'cash', '/screens/finance.webp',
    'В финансовом отчёте можно сравнить доходы и расходы за выбранный период.']
];
const buttons = document.querySelector('.episodes');
const screenLink = document.querySelector('.proof a');
episodes.forEach(([label, question, reply, photo, src, copy]) => {
  const button = document.createElement('button');
  button.textContent = label;
  buttons.append(button);
  button.onclick = () => {
    for (const item of buttons.children) item.setAttribute('aria-pressed', String(item === button));
    document.querySelector('#actors').src = '/yatta/' + photo + '.webp';
    document.querySelector('.dialogue p').textContent = '— ' + question;
    document.querySelector('.dialogue p + p').textContent = '— ' + reply;
    document.querySelector('.explanation').textContent = copy;
    screenLink.href = src;
    screenLink.setAttribute('aria-label', label + ' — открыть экран Падачи в новой вкладке');
  };
});
buttons.firstChild.click();

document.querySelector('#order-story-title').textContent = 'Закажите рамен';
document.querySelector('.order-demo-intro p').textContent =
  'Ваша смена в YATTA! RAMEN. Соберите заказ № 17, приготовьте его и примите оплату. Деньги не списываются, курьер не вызывается.';
document.querySelector('.station-photo').insertAdjacentHTML('beforebegin',
  '<div class="reaction" aria-hidden="true"><img src="/yatta/serve.jpg" alt=""><img src="/yatta/cat.jpg" alt=""></div>');
