import json
from io import BytesIO
from subprocess import CompletedProcess
from unittest.mock import patch
from urllib.error import HTTPError

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from django.urls import reverse

from .models import Lead

TELEGRAM_REQUEST = "leads.management.commands.send_telegram_leads.urlopen"


@override_settings(
    TELEGRAM_LEADS_BOT_TOKEN="123:test",
    TELEGRAM_LEADS_CHAT_ID="-12345",
    TELEGRAM_LEADS_PROXY_URL="",
)
class TelegramLeadTests(TestCase):
    form = {"name": "Имя клиента", "phone": "+7 900 123-45-67", "consent": "on"}

    def test_new_lead_is_saved_and_notified_once(self):
        existing = Lead.objects.create(**{key: self.form[key] for key in ("name", "phone")})
        with patch(TELEGRAM_REQUEST) as telegram:
            response = self.client.post(reverse("lead"), self.form, headers={"Accept": "application/json"})
            self.assertTrue(response.json()["ok"])
            telegram.assert_not_called()
            lead = Lead.objects.get(telegram_pending=True)

            telegram.return_value = BytesIO(b'{"ok": true}')
            call_command("send_telegram_leads")
            call_command("send_telegram_leads")

        telegram.assert_called_once()
        request = telegram.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.telegram.org/bot123:test/sendMessage")
        payload = json.loads(request.data)
        self.assertEqual(payload["chat_id"], -12345)
        self.assertIn(f"№{lead.pk}", payload["text"])
        self.assertNotIn(lead.name, str(payload))
        self.assertNotIn(lead.phone, str(payload))
        admin_path = reverse("admin:leads_lead_change", args=[lead.pk])
        self.assertEqual(payload["reply_markup"]["inline_keyboard"][0][0]["url"], settings.SITE_URL + admin_path)
        lead.refresh_from_db()
        self.assertFalse(lead.telegram_pending)
        self.assertFalse(existing.telegram_pending)

    def test_notification_stays_queued_until_telegram_confirms(self):
        self.client.post(reverse("lead"), self.form)
        lead = Lead.objects.get()
        api_url = "https://api.telegram.org/bot123:test/sendMessage"
        failure = HTTPError(api_url, 503, "Unavailable", {}, BytesIO())
        with patch(TELEGRAM_REQUEST, side_effect=[failure, BytesIO(b'{"ok": false}'), BytesIO(b'{"ok": true}')]):
            with self.assertRaisesMessage(CommandError, "HTTP 503") as error:
                call_command("send_telegram_leads")
            self.assertNotIn("123:test", str(error.exception))
            lead.refresh_from_db()
            self.assertTrue(lead.telegram_pending)

            with self.assertRaisesMessage(CommandError, "Telegram не подтвердил отправку"):
                call_command("send_telegram_leads")
            lead.refresh_from_db()
            self.assertTrue(lead.telegram_pending)

            call_command("send_telegram_leads")
        lead.refresh_from_db()
        self.assertFalse(lead.telegram_pending)

    def test_honeypot_submission_does_not_create_a_notification(self):
        self.client.post(reverse("lead"), {**self.form, "website": "spam"})
        self.assertFalse(Lead.objects.exists())

    @override_settings(TELEGRAM_LEADS_PROXY_URL="socks5h://127.0.0.1:18126")
    def test_notification_uses_socks_only_and_keeps_token_out_of_command_line(self):
        self.client.post(reverse("lead"), self.form)
        lead = Lead.objects.get()
        with (
            patch(TELEGRAM_REQUEST) as direct,
            patch("leads.management.commands.send_telegram_leads.subprocess.run") as curl,
        ):
            curl.side_effect = [
                CompletedProcess([], 0, b'{"ok": false}\n503'),
                CompletedProcess([], 0, b'{"ok": true}\n200'),
            ]
            with self.assertRaisesMessage(CommandError, "HTTP 503"):
                call_command("send_telegram_leads")
            lead.refresh_from_db()
            self.assertTrue(lead.telegram_pending)

            call_command("send_telegram_leads")

        direct.assert_not_called()
        args, kwargs = curl.call_args
        self.assertIn("socks5h://127.0.0.1:18126", args[0])
        self.assertNotIn("123:test", " ".join(args[0]))
        url, data = kwargs["input"].decode().splitlines()
        self.assertEqual(json.loads(url.removeprefix("url = ")), "https://api.telegram.org/bot123:test/sendMessage")
        self.assertEqual(json.loads(json.loads(data.removeprefix("data = ")))["chat_id"], -12345)
        lead.refresh_from_db()
        self.assertFalse(lead.telegram_pending)
