from django.http import Http404
from django.test import RequestFactory, TestCase
from django.utils import timezone

from blog.models import Article
from .preview import preview


class PreviewTests(TestCase):
    def setUp(self):
        self.factory = RequestFactory()

    def get(self, slug='', **params):
        return preview(self.factory.get('/v2/' + slug, params), slug)

    def test_preview_navigation_and_form_are_isolated(self):
        response = self.get()
        self.assertContains(response, 'href="/v2/blog/"')
        self.assertContains(response, 'href="/v2/delivery/"')
        self.assertContains(response, 'content="noindex"')
        self.assertContains(response, 'method="dialog" data-sandbox')
        self.assertNotContains(response, 'action="/api/lead/"')
        self.assertNotContains(response, 'mc.yandex.ru')

    def test_journal_filters_and_visibility(self):
        for i in range(11):
            Article.objects.create(slug=f'post-{i}', title=f'Фудкост {i}', meta='Деньги',
                                   published_at=timezone.now(), is_published=i != 10)
        response = self.get('blog/', q='ФУДКОСТ', topic='Деньги')
        self.assertContains(response, 'class="post"', count=9)
        self.assertNotContains(response, 'post-10/')
        self.assertContains(self.get('blog/', page=2), 'class="post"', count=1)
        self.assertContains(self.get('blog/', q='Булочная'), 'Статей не нашлось')
        self.assertContains(self.get('blog/post-1/'), '/v2/tools/margin/')
        with self.assertRaises(Http404):
            self.get('blog/post-10/')

    def test_preview_sections(self):
        for name in ('help', 'tarify', 'tools', 'demo', 'about', 'bakery', 'bar',
                     'delivery', 'fastfood', 'takeaway', 'menu', 'finance', 'loyalty', 'photos'):
            with self.subTest(page=name):
                self.assertContains(self.get(name + '/'), '<h1', count=1)
        with self.assertRaises(Http404):
            self.get('private/')

    def test_journal_searches_display_heading_and_body(self):
        Article.objects.create(slug='foto-blyud-dlya-menyu', title='Фото для меню',
                               h1='Как сфотографировать<br>блюда', body='## Свет\n\nЕстественный свет у окна',
                               meta='Меню', published_at=timezone.now())
        for query in ('КАК сфотографировать блюда', 'свет у окна'):
            self.assertContains(self.get('blog/', q=query), '/v2/blog/foto-blyud-dlya-menyu/')
        self.assertContains(self.get('blog/foto-blyud-dlya-menyu/'), 'id="part-1"')

    def test_comparisons_are_curated(self):
        for slug in ('saby-presto-ceny', 'licenziya-na-alkogol-dlya-kafe'):
            Article.objects.create(slug=slug, title='Сколько стоит', published_at=timezone.now())
        response = self.get('blog/', topic='Сравнения')
        self.assertContains(response, '/v2/blog/saby-presto-ceny/')
        self.assertNotContains(response, 'licenziya-na-alkogol')

    def test_editorial_photos(self):
        from django.conf import settings
        from .editorial import ISSUES, TOPICS, prepare
        images = set()
        for slug, (image, *topics) in ISSUES.items():
            article = Article(slug=slug)
            path = settings.SITE_ROOT / 'yatta' / (prepare(article).photo + '.webp')
            self.assertTrue(path.is_file(), path)
            self.assertNotIn(image, images)
            self.assertTrue(set(topics).issubset(TOPICS))
            images.add(image)

    def test_tools_and_sitemap(self):
        from xml.etree import ElementTree
        from .preview import TOOLS, preview_sitemap
        sitemap = preview_sitemap(self.factory.get('/v2/sitemap.xml'))
        paths = [node.text for node in ElementTree.fromstring(sitemap.content).iterfind('.//{*}loc')]
        self.assertFalse(any('/v2/' in path for path in paths))
        self.assertEqual(len(paths), len(set(paths)))
        for key in TOOLS:
            response = self.get(f'tools/{key}/')
            self.assertContains(response, 'class="sheet"', count=1)
            self.assertContains(response, f'id="{key}"')
            self.assertTrue(any(path.endswith(f'/tools/{key}/') for path in paths))

    def test_public_home_is_not_a_preview(self):
        from .models import Page

        Page.objects.update_or_create(path='/', defaults={'title': 'Падача', 'is_published': True})
        response = self.client.get('/')
        self.assertContains(response, 'Вы готовите.')
        self.assertContains(response, 'action="/api/lead/"')
        self.assertContains(response, 'href="/soglasie/"')
        self.assertContains(response, 'data-counter="112273830"')
        self.assertContains(response, 'href="/blog/"')
        self.assertNotContains(response, 'content="noindex"')
        self.assertNotContains(response, 'data-sandbox')
        self.assertContains(self.client.get('/sitemap.xml'), '/tools/point/')

    def test_public_article_links_preserve_addresses(self):
        article = Article.objects.create(slug='fudkost', title='Фудкост', published_at=timezone.now())
        response = self.client.get(article.get_absolute_url())
        self.assertContains(response, 'href="/tools/margin/"')
        self.assertContains(response, 'href="https://padacha.ru/blog/fudkost/"')
        self.assertNotContains(response, 'href="/v2/blog/')
