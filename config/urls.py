"""Адреса сайта. Html рисует Django, файлы (стили, картинки, robots.txt)
отдаёт nginx из public/ — см. deploy/nginx-padacha.conf.
"""
from django.conf import settings
from django.contrib import admin
from django.urls import path, re_path
from django.views.generic import TemplateView

from leads.views import submit
from pages import views

admin.site.site_header = "Падача — сайт"
admin.site.site_title = "Падача — сайт"
admin.site.index_title = "Заявки, диалоги, страницы и статьи"

urlpatterns = [
    path(settings.ADMIN_PATH, admin.site.urls),
    path("api/lead/", submit, name="lead"),
    path("android/", views.android, name="android"),
    path("android/privacy/", TemplateView.as_view(
        template_name="pages/android_privacy.html",
        extra_context={"meta": {"title": "Политика конфиденциальности Падачи для Android",
                                "description": "Какие данные использует приложение и как запросить их удаление.",
                                "path": "/android/privacy/"}},
    ), name="android_privacy"),
    path("sitemap.xml", views.sitemap, name="sitemap"),
    path("blog/<slug:slug>/", views.article_view, name="article"),
]

if settings.DEBUG:
    # файл с расширением — статика сайта; на сервере до Django не доходит
    urlpatterns.append(re_path(r"^(?P<path>(?:[\w.-]+/)*[\w.-]+\.\w+)$", views.site_file))

urlpatterns += [
    path("", views.page_view, name="home"),
    re_path(r"^(?P<path>(?:[\w-]+/)+)$", views.page_view, name="page"),
]

handler404 = "pages.views.not_found"
