import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.urls import reverse

from leads.models import Lead


def send_notification(lead_id, token, chat_id):
    path = reverse("admin:leads_lead_change", args=[lead_id])
    payload = {
        "chat_id": chat_id,
        "text": f"Новая заявка №{lead_id} с сайта «Падача»",
        "reply_markup": {
            "inline_keyboard": [[{
                "text": "Открыть заявку",
                "url": f"{settings.SITE_URL.rstrip('/')}{path}",
            }]],
        },
    }
    request = Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    # Сообщения исключений urllib могут содержать URL с токеном.
    try:
        with urlopen(request, timeout=5) as response:
            result = json.load(response)
    except HTTPError as error:
        error.close()
        raise CommandError(f"Telegram вернул HTTP {error.code} для заявки №{lead_id}.") from None
    except (OSError, ValueError):
        raise CommandError(f"Не удалось получить ответ Telegram для заявки №{lead_id}.") from None

    if not isinstance(result, dict) or result.get("ok") is not True:
        raise CommandError(f"Telegram не подтвердил отправку заявки №{lead_id}.")


class Command(BaseCommand):
    help = "Отправляет ожидающие уведомления о заявках в Telegram."

    def handle(self, *args, **options):
        token = settings.TELEGRAM_LEADS_BOT_TOKEN
        chat_id_setting = settings.TELEGRAM_LEADS_CHAT_ID
        if not token or not chat_id_setting:
            raise CommandError("Укажите TELEGRAM_LEADS_BOT_TOKEN и TELEGRAM_LEADS_CHAT_ID.")
        try:
            chat_id = int(chat_id_setting)
        except ValueError:
            raise CommandError("TELEGRAM_LEADS_CHAT_ID должен быть числовым ID чата.") from None

        pending = Lead.objects.filter(telegram_pending=True)
        lead_ids = list(pending.order_by("pk").values_list("pk", flat=True)[:20])
        for lead_id in lead_ids:
            send_notification(lead_id, token, chat_id)
            pending.filter(pk=lead_id).update(telegram_pending=False)
