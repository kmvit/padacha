"""Страницы сайта, список статей, статья, sitemap.xml и 404."""
import json
import re
from pathlib import Path

from django.conf import settings
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, render
from django.template.loader import render_to_string
from django.utils.safestring import mark_safe
from django.views.decorators.http import require_safe
from django.views.static import serve

from blog import markup
from blog.models import Article

from .contacts import with_contact_placeholder
from .models import ARTICLES, LEAD_FORM, Page

ORG = {"@type": "Organization", "name": "Падача", "url": f"{settings.SITE_URL}/"}


def android_context():
    version = "1.0.7"
    apk = f"downloads/padacha-{version}.apk"
    return {"version": version, "apk": "/" + apk, "size": (settings.SITE_ROOT / apk).stat().st_size}


def page_meta(page: Page, **extra) -> dict:
    return {
        "path": page.path, "title": page.title, "description": page.description,
        "og_title": page.og_title, "og_description": page.og_description,
        "theme_color": page.theme_color, "noindex": page.noindex, "jsonld": page.jsonld, **extra,
    }


def fill(page: Page, request, meta: dict, **ctx) -> str:
    """Тело страницы с метками: форма заявки и карточки статей."""
    body = with_contact_placeholder(page.body)
    if "[[контакты]]" in body:
        body = body.replace("[[контакты]]", render_to_string("partials/site_contacts.html", request=request))
    if LEAD_FORM in body:
        body = body.replace(LEAD_FORM, render_to_string("partials/lead_form.html", {"meta": meta}, request).rstrip("\n"))
    if ARTICLES in body:
        body = body.replace(ARTICLES, render_to_string("blog/cards.html", ctx, request).rstrip("\n"))
    return mark_safe(body)


def visible(page: Page, request) -> bool:
    return page.is_published or request.user.is_staff


@require_safe
def page_view(request, path: str = ""):
    from .preview import INDEX, storefront

    if path.rstrip('/') in INDEX or path.startswith('tools/') or (
            not path and not (settings.DEBUG and request.GET.get("design"))):
        return storefront(request, path)
    page = Page.objects.filter(path=f"/{path}").first()
    if not page or not visible(page, request):
        raise Http404
    if page.path == "/blog/":
        return blog_index(request, page)
    meta = page_meta(page)
    # Локальные альтернативы доступны только в режиме разработки.
    if page.path == "/":
        choice = request.GET.get("design") if settings.DEBUG else None
        if choice != "current":
            designs = {
                "yatta": "pages/home_yatta.html",
                "order": "pages/home_order.html",
                "calm": "pages/home_calm.html",
                "journal": "pages/home_journal.html",
            }
            template = designs.get(choice, "pages/home_shift.html")
            preview = settings.DEBUG
            theme_color = "#14110d" if template == "pages/home_shift.html" else "#151715"
            return render(request, template, {
                "page": page,
                "meta": {**meta, "theme_color": theme_color, "noindex": preview,
                         "jsonld": "" if preview else meta["jsonld"]},
                "preview": preview,
            })
    template = "pages/home.html" if page.layout == Page.Layout.HOME else "pages/page.html"
    return render(request, template, {"page": page, "meta": meta, "body": fill(page, request, meta)})


def blog_index(request, page: Page):
    articles = list(Article.objects.live())
    meta = page_meta(page)
    # микроразметка Blog: список статей — из базы, остальное — как в поле страницы
    if page.jsonld:
        data = json.loads(page.jsonld)
        for node in data.get("@graph", []):
            if node.get("@type") == "Blog":
                node["blogPost"] = [
                    {
                        "@type": "BlogPosting",
                        "headline": a.heading_line,
                        "description": a.card or a.description,
                        "url": f"{settings.SITE_URL}{a.get_absolute_url()}",
                        "datePublished": a.published_iso(),
                        "author": {"@type": "Organization", "name": "Падача"},
                    }
                    for a in articles
                ]
        meta["jsonld"] = json.dumps(data, ensure_ascii=False, indent=2)
    body = fill(page, request, meta, articles=articles)
    return render(request, "pages/page.html", {"page": page, "meta": meta, "body": body})


def article_jsonld(a: Article, questions) -> str:
    url = f"{settings.SITE_URL}{a.get_absolute_url()}"
    graph = [
        {
            "@type": "Article",
            "headline": a.heading_line,
            "description": a.description,
            "inLanguage": "ru",
            "datePublished": a.published_iso(),
            "dateModified": a.modified_iso(),
            "image": f"{settings.SITE_URL}/promo-poster.jpg",
            "mainEntityOfPage": {"@type": "WebPage", "@id": url},
            "author": ORG,
            "publisher": ORG,
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Падача", "item": f"{settings.SITE_URL}/"},
                {"@type": "ListItem", "position": 2, "name": "Статьи", "item": f"{settings.SITE_URL}/blog/"},
                {"@type": "ListItem", "position": 3, "name": a.crumb, "item": url},
            ],
        },
    ]
    if questions:
        graph.append({
            "@type": "FAQPage",
            "mainEntity": [
                {"@type": "Question", "name": q.question,
                 "acceptedAnswer": {"@type": "Answer", "text": markup.plain(q.answer)}}
                for q in questions
            ],
        })
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=2)


@require_safe
def article_view(request, slug: str):
    from .preview import storefront

    article = get_object_or_404(Article, slug=slug)
    if article.is_live:
        return storefront(request, f'blog/{slug}/')
    if not article.is_live and not request.user.is_staff:
        raise Http404
    questions, related = list(article.questions.all()), list(article.related.all())
    meta = {
        "path": article.get_absolute_url(), "title": article.title, "description": article.description,
        "og_type": "article", "jsonld": article_jsonld(article, questions),
    }
    return render(request, "blog/article.html", {
        "article": article, "questions": questions, "related": related, "meta": meta,
    })


@require_safe
def sitemap(request):
    pages = [(p.path, p.lastmod, p.changefreq, p.priority)
             for p in Page.objects.filter(is_published=True, in_sitemap=True, noindex=False)]
    articles = list(Article.objects.live())
    if articles:  # список статей меняется вместе с новой статьей
        newest = max(a.lastmod for a in articles)
        pages = [(p, max(m, newest) if p == "/blog/" else m, f, pr) for p, m, f, pr in pages]
    from .preview import INDEX, TOOLS
    known = set(Page.objects.values_list('path', flat=True))
    for name in [*INDEX, *(f'tools/{code}' for code in TOOLS)]:
        path = f'/{name}/'
        if path not in known and name != 'android/privacy':
            pages.append((path, None, "monthly", 0.8))
    pages.sort(key=lambda row: (-row[3], row[0] != "/", row[0]))
    rows = pages + [(a.get_absolute_url(), a.lastmod, "monthly", 0.8) for a in articles]
    xml = render_to_string("sitemap.xml", {"rows": rows, "SITE_URL": settings.SITE_URL})
    return HttpResponse(xml, content_type="application/xml; charset=utf-8")


def not_found(request, exception=None):
    page = Page.objects.filter(path="/404/").first()
    if not page:
        return HttpResponse("Страница не найдена", status=404, content_type="text/plain; charset=utf-8")
    meta = page_meta(page, noindex=True)
    return render(request, "pages/page.html", {"page": page, "meta": meta, "body": fill(page, request, meta)},
                  status=404)


def site_file(request, path: str):
    """Только для разработки: картинки и стили сайта из public/.
    На сервере их отдаёт nginx, сюда такие запросы не доходят."""
    if any(part.startswith(".") for part in Path(path).parts):
        raise Http404
    if path in ("hero-order/order.mp4", "hero-order/hall.mp4", "yatta/film.mp4", "yatta/loop.mp4",
                "yatta/fast/loop-480.mp4", "yatta/fast/loop-720.mp4"):
        return serve_hero_video(request, path)
    return serve(request, path, document_root=settings.SITE_ROOT)


def serve_hero_video(request, path: str):
    """В dev-режиме браузеру нужны byte ranges для перемотки MP4."""
    range_header = request.headers.get("Range", "")
    match = re.fullmatch(r"bytes=([0-9]{0,16})-([0-9]{0,16})", range_header)
    if request.method != "GET" or request.headers.get("If-Range") or not (match and any(match.groups())):
        response = serve(request, path, document_root=settings.SITE_ROOT)
        if response.status_code == 200:
            response["Accept-Ranges"] = "bytes"
        return response

    full_path = settings.SITE_ROOT / path
    if not full_path.is_file():
        raise Http404
    size = full_path.stat().st_size
    first, last = match.groups()
    if first:
        start = int(first)
        end = min(int(last), size - 1) if last else size - 1
    else:
        start, end = max(0, size - int(last)), size - 1
    if start > end:
        return HttpResponse(status=416, headers={"Content-Range": f"bytes */{size}"})
    with full_path.open("rb") as file:
        file.seek(start)
        content = file.read(end - start + 1)
    return HttpResponse(content, status=206, content_type="video/mp4", headers={
        "Accept-Ranges": "bytes",
        "Content-Range": f"bytes {start}-{end}/{size}",
        "Content-Length": str(len(content)),
    })
