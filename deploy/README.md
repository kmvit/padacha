# Деплой padacha.ru на сервер hackit

Сайт переезжает со старого сервера на Jino VPS hackit, рядом с hack-its.ru.
На старом сервере остаётся сервис: hub и поддомены заведений. Кафе,
подписки, платежи и лицензии ведутся в hub (`hub.padacha.ru/admin/`), сайт
к ним отношения не имеет.

```bash
ssh -J vpn -p 49263 root@cf24caf415b6.vps.myjino.ru
```

| что | юнит | адрес |
|---|---|---|
| сайт: страницы, статьи, заявки, админка | `padacha-web` | 127.0.0.1:8120 |
| ассистент на главной | `padacha-assistant` | 127.0.0.1:8101 (8100 — ассистент hack-its) |
| отправка новых статей в IndexNow | `padacha-indexnow.timer` | раз в 15 минут |
| уведомления о заявках в Telegram | `padacha-telegram-leads.timer` | раз в минуту, если настроен |
| SSH-туннель для Telegram | `padacha-telegram-tunnel` | SOCKS5 на 127.0.0.1:18126 |
| стили, картинки, `robots.txt` (`public/`) | nginx | — |

TLS снимает прокси Jino (195.161.41.70), nginx на VPS слушает только :80 —
так же, как у hack-its.ru. Админка: `https://padacha.ru/upravlenie/`
(`ADMIN_PATH` в `.env`), разделы **Заявки**, **Диалоги**, **Страницы**, **Статьи**.

## 1. hackit: код и окружение

```bash
git clone https://github.com/kmvit/padacha.git /opt/padacha
cd /opt/padacha
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
python3 -c "import secrets; print(secrets.token_urlsafe(50))"   # → DJANGO_SECRET_KEY в .env
```

## 2. База: перенос страниц и статей

Страницы берутся из `legacy/` (снимок статического сайта), статьи — из
`content/blog/*.md`:

```bash
cd /opt/padacha
.venv/bin/python manage.py migrate
.venv/bin/python manage.py import_pages
.venv/bin/python manage.py import_articles
.venv/bin/python manage.py createsuperuser
.venv/bin/python manage.py collectstatic --noinput
chown -R www-data:www-data var staticfiles .env && chmod 640 .env
```

`import_pages` создаёт черновик `/soglasie/` — согласие на обработку
персональных данных, на него ведёт обязательная галочка в форме заявки
(152-ФЗ). **До переключения DNS** вписать в него реквизиты (ФИО ИП или
организация, ИНН, ОГРНИП, адрес, e-mail) и поставить «Опубликована».

Отложенные статьи получают время выхода и появятся на сайте сами.

## 3. Сервисы

```bash
cd /opt/padacha
cp deploy/padacha-web.service deploy/padacha-indexnow.service deploy/padacha-indexnow.timer /etc/systemd/system/
cp assistant/deploy/assistant.service /etc/systemd/system/padacha-assistant.service
systemctl daemon-reload
systemctl enable --now padacha-web padacha-indexnow.timer
```

Ассистент: venv и `.env` с отдельным ключом клиента MODO:

```bash
cd /opt/padacha/assistant
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env    # вписать MODO_API_KEY, RELOAD_TOKEN
chown -R www-data:www-data data
systemctl enable --now padacha-assistant
```

Цены и FAQ ассистент берёт с главной у самого сайта (`KB_SITE_URL` в юните).
Поменяли цены в админке — `systemctl restart padacha-assistant`.

## 4. nginx

Конфиг рассчитан на соседство с hack-its.ru: свой `server_name`, только :80.

```bash
cp /opt/padacha/deploy/nginx-padacha.conf /etc/nginx/sites-available/padacha
ln -s /etc/nginx/sites-available/padacha /etc/nginx/sites-enabled/padacha
nginx -t && systemctl reload nginx
```

Проверка до переключения DNS — прямо на сервере:

```bash
curl -sI -H 'Host: padacha.ru' http://127.0.0.1/sklad/        # 200
curl -s  -H 'Host: padacha.ru' http://127.0.0.1/sitemap.xml | head
curl -sI -H 'Host: padacha.ru' http://127.0.0.1/nav.css       # 200, файл
curl -s  -H 'Host: padacha.ru' http://127.0.0.1/api/assistant/health
curl -sI -H 'Host: hack-its.ru' http://127.0.0.1/             # соседа не задели
```

## 5. Переключение

1. Проверить сертификат для `padacha.ru` и `www.padacha.ru` в панели Jino
   (для привязки к hackit он нужен на прокси, как у hack-its.ru).
2. Если после 29.10 что-то правили в `padacha-landing`, перенести сюда:
   новые статьи `content/blog/*.md` → `content/blog/` и `import_articles`;
   правки страниц → `legacy/` и `import_pages --force` (перезапишет правки,
   сделанные в админке).
3. В Яндекс Метрике (счётчик 112273830) добавить цель «JavaScript-событие»
   `lead_form` — её шлёт форма заявки после отправки. Цели кликов
   (`click_connect`, `click_phone`, `click_messenger`, `click_demo`) прежние.
4. В панели Jino перепривязать `padacha.ru` и `www.padacha.ru` со старого
   VPS на hackit (`cf24caf415b6.vps.myjino.ru`). DNS менять не нужно —
   домен уже смотрит на прокси Jino; откат — привязать обратно.
5. Проверить: главная, статья, отправка заявки (появляется в админке),
   ассистент отвечает; hub и поддомены заведений работают как раньше.
6. На старом сервере выключить cron `tools/publish.sh` и отдачу сайта
   из конфига nginx `padacha` (старый пульт `/pult/` уехал в hub и больше не
   нужен; сервис `padacha-pult` можно выключить). Поддомены — в `padacha-app`,
   их не трогать.
7. Сертификат `padacha.ru` на старом сервере общий: `padacha.ru`, `www`,
   `demo`, `hub`, `monti` (до 11.12.2026). После переезда certbot не продлит
   его из-за `padacha.ru` и `www` — перевыпустить без них:
   `certbot --nginx --cert-name padacha.ru -d demo.padacha.ru -d hub.padacha.ru -d monti.padacha.ru`.

## Обновление

```bash
cd /opt/padacha && git pull --ff-only
systemctl restart padacha-web        # миграции и статика админки — при старте
systemctl restart padacha-assistant  # если менялся assistant/
```

## Уведомления о заявках в Telegram

Откройте созданного бота и нажмите «Старт» для личных уведомлений. Для
уведомлений команды добавьте бота в закрытую группу, разрешите ему отправлять
сообщения и отправьте в группе `/start@имя_бота`. Числовой ID нужного чата
можно узнать по `message.chat.id` этого сообщения через [Telegram Bot API](https://core.telegram.org/bots/api#getupdates).

В серверном `/opt/padacha/.env` задайте `TELEGRAM_LEADS_BOT_TOKEN` (токен от
BotFather) и `TELEGRAM_LEADS_CHAT_ID` (числовой ID чата, со знаком минус для
группы). Токен храните в `.env`, который исключён из Git.

На hackit запросы к Telegram идут через SSH SOCKS на тот же VPN, что и
туннель tourplanner. На hackit создайте отдельный ключ для туннеля:

```bash
install -d -m 700 /etc/padacha-telegram-tunnel
ssh-keygen -t ed25519 -N '' -C padacha-telegram-tunnel -f /etc/padacha-telegram-tunnel/ssh_key
```

На VPN добавьте публичный ключ в `authorized_keys` отдельного пользователя
`padacha-tg` с префиксом `restrict,port-forwarding,permitopen="api.telegram.org:443"`.
В конфигурации sshd для этого пользователя разрешите только локальный TCP
форвардинг (`AllowTcpForwarding local`), запретите доступ по паролю и
открытие сессий (`MaxSessions 0`).
В `/etc/padacha-telegram-tunnel/known_hosts` на hackit установите уже
проверенный ключ хоста VPN для `54.37.18.238`. Приватный ключ остаётся
на hackit, systemd передаёт его SSH через `LoadCredential`.

После обновления кода из Git и завершения миграций при запуске `padacha-web`:

```bash
cd /opt/padacha
systemd-sysusers /opt/padacha/deploy/padacha-telegram-tunnel.sysusers.conf
install -m 644 deploy/padacha-telegram-tunnel.service deploy/padacha-telegram-leads.service deploy/padacha-telegram-leads.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now padacha-telegram-tunnel.service
curl --noproxy '' --proxy socks5h://127.0.0.1:18126 -I https://api.telegram.org/
systemctl enable --now padacha-telegram-leads.timer
```

Отправьте тестовую заявку с сайта и проверьте, что бот прислал её номер и
кнопку «Открыть заявку». Имя, контакт и комментарий доступны в админке после
входа. Уведомление обычно приходит в течение минуты. При ошибке Telegram
заявка остаётся в очереди до следующей попытки. Заявки, сохранённые до
установки обновления, рассылаться не будут. Ошибки можно посмотреть командой
`journalctl -u padacha-telegram-leads.service`.

## Бэкап

Вся база — один файл: `cp /opt/padacha/var/db.sqlite3 ~/padacha-$(date +%F).sqlite3`.
