from django.db import migrations
from django.utils import timezone


BANKS = "<summary>Какие банки можно подключить для онлайн-оплаты?</summary>"
MARKING = """<summary>Работает ли «Честный знак» на Эвоторе?</summary>
        <p>Поддержка маркировки в разработке. В тестовой версии кассир сканирует Data Matrix каждой упаковки. Падача сверяет товар с заказом и предупреждает о повторном сканировании. Проверка разрешения на продажу и расчёт с маркировкой пока недоступны.</p>
      </details>
      <details>
        """

# Меняем только знакомые фрагменты, сохраняя правки редактора вокруг них.
CHANGES = {
    "/": [
        ("Интеграций с Яндекс Едой и Деливери пока нет — скажем прямо, чтобы вы не теряли время. «Падача» сфокусирована на заведениях с посадкой: зал, кухня, бар, склад. Самовывоз работает через то же меню.",
         "Гости заказывают доставку и самовывоз через меню кафе. Для вызова курьера можно подключить Яндекс Доставку. Заказы из Яндекс Еды и Деливери не поступают в Падачу."),
        ("QR-меню и заказы со стола", "QR-меню, заказы в зале, доставка и самовывоз"),
        ("QR-меню, экраны кухни и бара", "QR-меню, доставка и самовывоз, кухня и бар"),
        ('"operatingSystem": "Web"', '"operatingSystem": "Web, Android"'),
    ],
    "/dlya-kafe/": [
        ('<span class="lbl">Чего нет</span>', '<span class="lbl">Доставка и оплата</span>'),
        ("Схемы зала с расстановкой столов нет — столы идут плитками по порядку. Интеграций с агрегаторами доставки нет.",
         'Заказы на <a href="/#delivery">доставку и самовывоз</a> поступают через меню кафе. Курьера можно вызвать через Яндекс Доставку.'),
        ("Нет. Столы показаны плитками по порядку, а не на плане зала. Зато плитка сразу говорит, где свободно, где готовится и где пора нести заказ: цвет, время с открытия и сумма видны без лишних касаний.",
         "Да. На схеме зала можно добавить столы. Официант видит, какие столы заняты, и открывает нужный стол прямо на схеме."),
        ("Платят заказом или всем столом сразу.",
         "Можно рассчитать гостей отдельно или закрыть стол одним чеком."),
        ("Оплата проходит заказом или всем столом сразу, наличными или картой.",
         "На подключённую кассу можно отправить счёт выбранного гостя или всего стола."),
    ],
    "/oplata/": [(BANKS, MARKING + BANKS)],
}


def update_pages(apps, schema_editor, reverse=False):
    pages = apps.get_model("pages", "Page").objects.using(schema_editor.connection.alias)
    for page in pages.filter(path__in=CHANGES):
        changes = {}
        for field in ("body", "jsonld", "description", "og_description"):
            value = getattr(page, field)
            for old, new in CHANGES[page.path]:
                if reverse:
                    old, new = new, old
                if reverse or new not in value:
                    value = value.replace(old, new)
            if value != getattr(page, field):
                changes[field] = value
        if changes:
            pages.filter(pk=page.pk).update(**changes, lastmod=timezone.localdate())


def backwards(apps, schema_editor):
    update_pages(apps, schema_editor, reverse=True)


class Migration(migrations.Migration):
    dependencies = [("pages", "0011_align_product_offer")]
    operations = [migrations.RunPython(update_pages, backwards)]
