"""Рубрики и обложки локального журнала. Индекс по стабильному адресу статьи."""
import math
import re
from html import unescape

from django.core.paginator import Paginator
from django.utils.html import strip_tags

from blog.models import Article

OPEN = 'Открытие'
MONEY = 'Деньги'
TEAM = 'Команда'
STOCK = 'Кухня и склад'
GUEST = 'Гости и меню'
RULES = 'Правила'
COMPARE = 'Сравнения'
TOPICS = (OPEN, MONEY, TEAM, STOCK, GUEST, RULES, COMPARE)
# Обложка, основная и связанные рубрики.
ISSUES = {
    '1s-obshchepit-ili': ('00', COMPARE),
    'saby-presto-ceny': ('01', COMPARE, MONEY),
    'quick-resto-ceny': ('03', COMPARE, MONEY),
    'foto-blyud-dlya-menyu': ('photo', GUEST),
    'spisanie-produktov': ('41', STOCK, RULES),
    'skolko-stoit-r-keeper': ('12', COMPARE, MONEY),
    'raschet-sebestoimosti-blyuda': ('60', MONEY, STOCK),
    'dolzhnostnaya-instrukciya-barista': ('coffee', TEAM, RULES),
    'stop-list': ('43', GUEST, STOCK),
    'haccp-dlya-kafe': ('20', RULES, STOCK),
    'nacenka-v-obshchepite': ('61', MONEY, GUEST),
    'standarty-obsluzhivaniya': ('50', TEAM, GUEST),
    'chestnyj-znak-dlya-kafe': ('02', RULES, STOCK),
    'proverka-rospotrebnadzora': ('22', RULES),
    'oplata-truda-oficiantov': ('53', TEAM, MONEY),
    'licenziya-na-alkogol-dlya-kafe': ('bar', RULES, OPEN),
    'biznes-kofe-s-soboj': ('31', OPEN, MONEY),
    'kak-otkryt-kafe': ('13', OPEN),
    'markirovka-v-obshchepite': ('21', RULES, STOCK),
    'okved-kafe': ('truck', OPEN, RULES),
    'kak-otkryt-pekarnyu': ('bakery', OPEN),
    'srednij-chek-v-kafe': ('pay', MONEY, GUEST),
    'sezonnoe-menyu': ('40', GUEST, STOCK),
    'franshiza-kofejni': ('52', OPEN, MONEY),
    'zhurnaly-obshchepita-sanpin': ('10', RULES, STOCK),
    'summirovannyj-uchet-rabochego-vremeni': ('11', TEAM, RULES),
    'skolko-stoit-iiko': ('cash', COMPARE, MONEY),
    'programma-proizvodstvennogo-kontrolya': ('23', RULES, STOCK),
    'programma-loyalnosti-dlya-kafe': ('30', GUEST),
    'menyu-dlya-kofejni': ('33', GUEST, OPEN),
    'lgota-nds-obshchepit': ('62', MONEY, RULES),
    'kassa-dlya-kofejni': ('51', OPEN, RULES),
    'kak-vesti-uchet-v-kafe': ('stock', MONEY, STOCK),
    'kak-sdelat-menyu-dlya-kafe': ('qr', GUEST),
    'inventarizaciya-v-kafe': ('42', STOCK),
    'biznes-plan-kofejni': ('hall', OPEN, MONEY),
    'tehnologicheskaya-karta-blyuda': ('rush', STOCK),
    'kak-otkryt-kofejnyu': ('32', OPEN),
    'grafik-smen': ('welcome', TEAM),
    'fudkost': ('63', MONEY, STOCK),
}


def normalized(text):
    return ' '.join(re.findall(r'\w+', unescape(strip_tags(text)).casefold().replace('ё', 'е')))


def prepare(article):
    fallback = [s.strip() for s in article.meta.split('·') if s.strip()]
    photo, *topics = ISSUES.get(article.slug, ('welcome', *fallback))
    article.photo = 'journal/' + photo if photo.isdigit() else photo
    article.topics = topics
    article.minutes = max(1, math.ceil(len(article.body.split()) / 200))
    return article


def journal(request):
    query = request.GET.get('q', '').strip()[:250]
    topic = request.GET.get('topic', '')
    if topic not in TOPICS:
        topic = ''
    needle = normalized(query)
    matches = []
    for article in Article.objects.live():
        prepare(article)
        if topic and topic not in article.topics:
            continue
        if needle:
            fields = (article.heading_line, article.title, article.card, article.description,
                      article.meta, article.lede, article.body, *article.topics)
            if not any(needle in normalized(field) for field in fields):
                continue
        matches.append(article)
    return dict(posts=Paginator(matches, 9).get_page(request.GET.get('page')),
                topics=TOPICS, topic=topic, query=query)


def article_sections(article):
    """Сохраняем исходную HTML-разметку статьи, добавляем якоря разделов."""
    from django.utils.safestring import mark_safe

    parts = re.split(r'(<h2>.*?</h2>)', article.body_html(), flags=re.S)
    sections = []
    for index in range(1, len(parts), 2):
        section_id = f'part-{len(sections)+1}'
        sections.append((section_id, unescape(strip_tags(parts[index]))))
        parts[index] = parts[index].replace('<h2>', f'<h2 id="{section_id}">', 1)
    split = 1 + 2 * (len(sections) // 2) if len(sections) >= 4 else len(parts)
    pictures = {OPEN: 'journal/32', MONEY: 'journal/53', TEAM: 'journal/50',
                STOCK: 'journal/40', GUEST: 'journal/51', RULES: 'journal/10', COMPARE: 'journal/01'}
    picture = pictures.get(next(iter(article.topics), ''), 'cash')
    return dict(toc=sections, first_half=mark_safe(''.join(parts[:split])),
                second_half=mark_safe(''.join(parts[split:])),
                inset=picture if picture != article.photo else 'journal/12')
