"""Публичные страницы и изолированный предпросмотр /v2/."""
import json
import re

from django.conf import settings
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.template.loader import render_to_string
from django.views.decorators.http import require_safe

from blog.models import Article
from .venues import VENUES
from .calculators import TOOLS
from .editorial import article_sections, journal, prepare
from .models import Page
from .views import android_context, article_jsonld, fill

# Адрес, название, кадр, сценарий, рабочий экран или страница по теме.
FORMATS = [
    ('dlya-kofejni', 'Кофейня', 'coffee', 'Бариста принимает заказ у стойки и выдаёт кофе по номеру. Разные объёмы и варианты молока учитываются по техкартам.', 'menu'),
    ('dlya-kafe', 'Кафе и ресторан', 'hall', 'Официант ведёт стол, кухня и бар получают свои позиции. Гости могут попросить отдельные счета.', 'ekran-kuhni'),
    ('bakery', 'Пекарня', 'bakery', 'Заведите выпечку поштучно и наборами. Когда закончится круассан с миндалём, уберите только его из продажи.', 'menu'),
    ('bar', 'Бар', 'bar', 'Отправляйте напитки на экран бара, закуски на кухню. Официант видит готовность и может принять дозаказ.', 'ekran-kuhni'),
    ('fastfood', 'Быстрое питание', 'truck', 'Соберите заказ с добавками у окна выдачи. Кассир видит весь чек, отмечает готовность и выдаёт заказ по номеру.', 'oplata'),
    ('takeaway', 'Доставка и самовывоз', 'courier', 'Укажите часы работы и зону доставки. Гость выбирает адрес или забирает заказ сам. Подготовьте упаковку и передайте заказ курьеру.', 'delivery'),
]
GROUPS = {
    'Гости и заказы': [
        ('menu', 'Меню и заказы', 'rush', 'Соберите блюда по категориям. Для порций задайте цены и состав, для добавок — правила выбора. Закончилось яйцо? Отключите эту добавку, сохранив рамен в продаже.', 'catalog'),
        ('qr-menu', 'QR-меню', 'qr'),
        ('ekran-kuhni', 'Кухня и бар', 'hall'),
        ('oplata', 'Касса и оплата', 'pay'),
        ('delivery', 'Доставка и самовывоз', 'courier', 'Настройте график, зоны, минимальную сумму и стоимость доставки. Гость указывает адрес и платит онлайн. Для вызова курьера через Яндекс Доставку нужны ключи сервиса и онлайн-оплата. Заказы из агрегаторов не импортируются.', 'orders'),
    ],
    'Управление': [
        ('sklad', 'Склад и техкарты', 'stock'),
        ('personal', 'Команда и зарплата', 'welcome'),
        ('finance', 'Финансы', 'cash', 'Сравните выручку, количество чеков и средний чек по периодам. Внесите аренду и другие расходы, проверьте себестоимость, списания и зарплаты в отчёте о прибыли.', 'finance'),
        ('loyalty', 'Бонусы гостям', 'coffee', 'Перенесите базу гостей и остатки бонусов из файла. Установите приветственные бонусы, процент с покупок и условия списания. Объясните сотрудникам, когда гость может потратить баллы.', 'loyalty'),
        ('photos', 'Фотостудия', 'photo', 'Загрузите фото посуды, задайте стиль и уточните кадр текстом. Гость увидит пометку, что фото — иллюстрация. Пакет из 100 генераций стоит 2 000 ₽ и не сгорает.', ''),
    ],
}
FEATURES = sum(GROUPS.values(), [])
EXTRA = [
    ('help', 'Помощь и запуск', 'welcome'), ('about', 'О Падаче', 'hall'),
    ('tarify', 'Выберите тариф', 'pay'), ('demo', 'Попробуйте Падачу', 'rush'),
    ('tools', 'Инструменты для заведения', 'stock'), ('blog', 'За стойкой', 'coffee'),
    ('sravnenie', 'Сравнение систем', 'cash'), ('android', 'Android', 'coffee'),
    ('android/privacy', 'Политика конфиденциальности приложения', 'coffee'),
]
INDEX = {row[0]: row for row in FORMATS + FEATURES + EXTRA}
PLANS = [
    ('counter', 'Стойка', '3 990', 'Заказ у кассы или по QR. Выдача по номеру, даже если в заведении есть столики.', 'coffee'),
    ('hall', 'Зал', '5 990', 'Официант ведёт стол и делит счёт. Кухня и бар получают свои позиции на отдельных экранах.', 'hall'),
]


DESCRIPTIONS = {
    '': 'Падача для кафе, ресторанов, баров и пекарен. Заказы, касса, кухня, склад и сотрудники в одной системе.',
    'blog': 'За стойкой — журнал о работе заведения. Открытие, управление командой, меню и экономика кафе.',
    'tools': 'Бесплатные калькуляторы фудкоста, себестоимости, оплаты смен, точки безубыточности и бланк инвентаризации.',
    'tarify': 'Сравните «Стойку» и «Зал». Выберите подписку по способу обслуживания гостей.',
    'about': 'Команда Падачи и контакты для связи.',
    'help': 'Как подготовить меню, выбрать оборудование, настроить кассу и обучить сотрудников.',
    'demo': 'Демо Падачи для гостя и владельца. Заказ, приготовление и выдача без списания денег.',
    'android': 'Приложение Падачи для сотрудников заведения. Скачать APK, установить и обновить на планшете.',
    'android/privacy': 'Какие данные использует приложение Падачи для Android и как связаться с оператором.',
}


@require_safe
def preview_sitemap(request):
    """Проверка будущих адресов без публикации префикса предпросмотра."""
    paths = ['/', *(f'/{name}/' for name in INDEX), *(f'/tools/{name}/' for name in TOOLS)]
    paths.extend(a.get_absolute_url() for a in Article.objects.live().only('slug'))
    return HttpResponse(render_to_string('v2/sitemap.xml', {
        'paths': paths, 'origin': settings.SITE_URL,
    }), content_type='application/xml')


def metadata(ctx):
    key, meta = ctx['key'], ctx['meta']
    path = f'/{key}/' if key else '/'
    if key == 'blog' and ctx['posts'].number > 1 and not (ctx['query'] or ctx['topic']):
        path += f"?page={ctx['posts'].number}"
    meta['canonical'] = settings.SITE_URL + path
    meta['image'] = settings.SITE_URL + '/yatta/' + ctx.get('photo', 'rush') + '.webp'
    meta['description'] = meta.get('description') or ctx.get('copy') or DESCRIPTIONS.get(key, meta['title'])
    if 'article' in ctx:
        schema = json.loads(article_jsonld(ctx['article'], ctx['questions']))
        schema['@graph'][0]['image'] = meta['image']
    else:
        schema = {
            '@context': 'https://schema.org', '@type': 'Blog' if key == 'blog' else 'WebPage',
            'name': meta['title'], 'url': meta['canonical'], 'description': meta['description'],
            'image': meta['image'],
        }
    meta['schema'] = json.dumps(schema, ensure_ascii=False).replace('<', r'\u003c')


def local_link(match):
    path = match[1]
    if path == '/' or path.startswith(('/blog/', '/tools/')) or path.strip('/') in INDEX:
        return 'href="/v2' + path
    return match[0]


@require_safe
def preview(request, slug):
    return storefront(request, slug, sandbox=True)


@require_safe
def storefront(request, slug='', *, sandbox=False):
    key = slug.rstrip('/')
    meta = dict(path=request.path, title='Падача — управление заведением', noindex=sandbox, sandbox=sandbox, theme_color='#141824')
    ctx = dict(groups=GROUPS, formats=FORMATS, plans=PLANS, meta=meta, key=key)
    template = 'v2/home.html'
    if not sandbox and key in ('', 'blog'):
        page = get_object_or_404(Page, path='/' + slug, is_published=True)
        meta.update(noindex=page.noindex, description=page.description, title=page.title)
        if key == 'blog' and (request.GET.get('q') or request.GET.get('topic')):
            meta['noindex'] = True
    if not key:
        ctx['latest'] = [prepare(a) for a in Article.objects.live()[:3]]
    elif key == 'tools' or key.startswith('tools/'):
        slug = key[6:]
        if key != 'tools' and slug not in TOOLS:
            raise Http404
        tool = TOOLS.get(slug)
        ctx.update(tools=TOOLS, current=slug, calculator=tool)
        if tool:
            ctx['photo'] = tool[4]
            meta['description'] = tool[1]
            ctx['reading'] = Article.objects.live().filter(slug=tool[3]).first()
        meta['title'] = (tool[0] if tool else INDEX['tools'][1]) + ' — Падача'
        template = 'v2/tools.html'
    elif key.startswith('blog/'):
        article = get_object_or_404(Article.objects.live(), slug=key[5:])
        prepare(article)
        meta.update(title=article.title, description=article.description)
        ctx.update(article_sections(article))
        ctx.update(article=article, questions=article.questions.all(), related=article.related.all(),
                   photo=article.photo, layout='v2/base.html', legacy=True)
        template = 'blog/article.html'
    elif key:
        if key not in INDEX:
            raise Http404
        row = INDEX[key]
        ctx.update(title=row[1], photo=row[2])
        meta['title'] = row[1] + ' — Падача'
        if key == 'android/privacy':
            ctx.update(legacy=True, layout='v2/base.html')
            template = 'pages/android_privacy.html'
        elif key == 'android':
            ctx.update(android_context(), legacy=True, layout='v2/base.html')
            template = 'pages/android.html'
        elif key in ('blog', 'demo', 'tarify', 'help', 'about'):
            template = 'v2/' + key + '.html'
            if key == 'blog':
                ctx.update(journal(request))
        else:
            template = 'v2/detail.html'
            page = Page.objects.filter(path='/' + slug, is_published=True).first()
            if page:
                ctx.update(legacy=True, content=fill(page, request, meta))
                meta.update(title=page.title, description=page.description, noindex=sandbox or page.noindex)
            elif len(row) == 5:
                ctx.update(copy=row[3], feature=row in FEATURES, target=row[4])
                if key in VENUES:
                    venue = VENUES[key]
                    ctx.update(venue=venue, plan=PLANS[1 if venue['mode'] == 'hall' else 0])
            else:
                raise Http404
    if key.startswith('blog/'):
        ctx['tool'] = next(((anchor, label) for words, anchor, label in [
            ('фудкост|наценк', 'margin', 'Рассчитать фудкост и наценку'),
            ('склад|инвентар|списан', 'check', 'Скачать бланк инвентаризации'),
            ('зарплат|труда|смен', 'payroll', 'Рассчитать оплату за смены'),
            ('себестоим|технологич', 'recipe', 'Составить техкарту'),
            ('бизнес|открыт', 'point', 'Рассчитать точку безубыточности'),
        ] if re.search(words, meta['title'].lower())), None)
    metadata(ctx)
    if not sandbox:
        meta.update(path=meta['canonical'].removeprefix(settings.SITE_URL), og_image=meta['image'],
                    og_type='article' if 'article' in ctx else 'website')
    html = render_to_string(template, ctx, request=request)
    # Ссылки из статей и HTML в базе остаются внутри демонстрационного сайта.
    html = html.replace('href="/#photos"', 'href="/photos/"').replace('href="/#delivery"', 'href="/delivery/"')
    if key in ('', 'help'):
        html = html.replace('href="#delivery"', 'href="/delivery/"').replace('href="#demo"', 'href="/demo/"')
    if not sandbox:
        return HttpResponse(html)
    return HttpResponse(re.sub(r'href="(/(?:[\w-]+/)*)(?=["#?])', local_link, html))
