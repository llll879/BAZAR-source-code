# BAZAR: документация для разработчиков ботов

Это полное описание. Bot API BAZAR похож на Telegram, но меньше: используйте только то, что описано здесь.
Базовый адрес: {BASE}

## 1. Создание бота
BAZAR → Настройки → Мои боты. Введите название и юзернейм латиницей (должен заканчиваться на «bot»). Там же копируется или перевыпускается токен. Лимит: 20 ботов.
Токен секретный: храните в переменной окружения, не вставляйте в мини-приложение и не отправляйте ИИ.

## 2. Бот без кода
В поле команд по одной на строку: `/команда ответ`. Перенос строки в ответе: `\n`.
До 30 команд, имя до 32 символов, ответ до 2000. Регистр команды не важен.

## 3. Bot API
Адрес метода: {BASE}/forum/botapi/<ТОКЕН>/<метод>
Внимание: перед токеном НЕТ слова «bot», в отличие от Telegram. Не используйте библиотеки для Telegram (aiogram, telebot и т.п.), делайте обычные HTTP-запросы.
GET с параметрами в строке или POST (JSON либо форма).
Успех: {"ok":true,"result":...}. Ошибка: {"ok":false,"error_code":N,"description":"..."}.

### getMe
result: {"id":7000000000000001,"is_bot":true,"username":"shop_bot"}

### getUpdates
Параметры: offset, timeout (long polling, 0–25 секунд). До 100 событий за раз.
offset = последний update_id + 1: всё с меньшим номером удаляется. Без offset события придут повторно.
Неполученные события хранятся около суток. 
result:
[{"update_id":1,"message":{"message_id":10,"from":{"id":123},"chat":{"id":123},"date":1798300000,"text":"привет"}}]
В from есть id, first_name, username.
Данные из мини-приложения: вместо text поле "web_app_data":{"data":"..."}, message_id = -1.

### sendMessage
Параметры: chat_id, text (только текст, лишнее после 4000 символов обрезается).
result: {"message_id":11,"chat":{"id":123},"text":"..."}
Писать можно только тем, кто сам написал боту, не отправил после этого /stop и не заблокировал его.
Не чаще 1 сообщения в секунду в один чат.

### Ошибки
400 пустой текст или плохой запрос; 401 неверный токен; 403 нельзя писать пользователю; 404 нет метода; 429 слишком часто (подождите 1 секунду).

### Инлайн-кнопки
sendMessage принимает reply_markup:
{"inline_keyboard":[[{"text":"Да","callback_data":"yes"},{"text":"Сайт","url":"https://example.com"}]]}
До 10 рядов по 8 кнопок, callback_data до 64 байт, url только https://.

Нажатие приходит в getUpdates:
{"update_id":2,"callback_query":{"id":"2","from":{"id":123},"data":"yes","message":{"message_id":11,"chat":{"id":123}}}}

### answerCallbackQuery
callback_query_id, text (до 200), show_alert (true: окно вместо всплывающей строки). Отвечайте в течение 8 секунд.

### editMessageText, editMessageReplyMarkup, deleteMessage
Нужны chat_id и message_id, только для сообщений самого бота. editMessageText берёт text и reply_markup. Без reply_markup кнопки убираются.

### Доступ к аккаунту пользователя
Подключает только сам пользователь: Настройки → Мои боты → «Доступ бота к моему аккаунту». Один бот на аккаунт, отключить можно в любой момент.
Бот получает новые текстовые личные сообщения этому пользователю:
{"update_id":3,"business_message":{"message_id":12,"from":{"id":555},"chat":{"id":555},"date":1798300000,"text":"Привет","business_connection_id":"123"}}
Ответ от имени пользователя (если он разрешил): sendMessage с business_connection_id, chat_id, text. Только тому, кто писал за последние сутки; без кнопок.
Переписка до подключения, секретные чаты, пароль и вход в аккаунт боту недоступны.

### Фото и файлы
sendPhoto (chat_id, photo, caption) и sendDocument (chat_id, document, caption): только multipart/form-data, до 10 МБ. photo: JPEG, PNG или GIF. reply_markup: только инлайн-кнопки.
requests.post(API + "sendPhoto", data={"chat_id": chat_id}, files={"photo": open("a.jpg", "rb")})
Файл от пользователя приходит так (поле message, текста text нет):
{"message_id":15,"from":{"id":123},"chat":{"id":123},"date":1798300000,"caption":"","document":{"file_name":"a.pdf","mime_type":"application/pdf"}}
Скачать: getFile с параметром message_id. Ответ: сами байты файла, не JSON. Голосовые и кружки боту не приходят.

### Обычная клавиатура
reply_markup в sendMessage: {"keyboard":[["Каталог","Помощь"]]}. Убрать: {"remove_keyboard":true}. До 8 рядов по 6 кнопок. Нажатие отправляет боту обычное сообщение с текстом кнопки.

### Вебхуки
setWebhook (url, secret_token) и deleteWebhook. url только https с публичным адресом. BAZAR шлёт POST с одним update в JSON, секрет в заголовке X-Bazar-Bot-Api-Secret-Token: проверяйте его. Отвечайте кодом 2xx за 10 секунд, иначе повтор примерно через 15 секунд. Пока вебхук включён, getUpdates возвращает 409.

### Группы и каналы
Админ добавляет бота в участники как обычного пользователя; в канале боту нужны права админа. chat_id группы или канала отрицательный.
Обычному боту (не админу) приходят только команды (/cmd или /cmd@имя_bot), упоминания @имя_bot и ответы на его сообщения: message с "chat":{"id":-5,"type":"group"}.
Отправка: sendMessage с отрицательным chat_id, можно с инлайн-кнопками, не чаще раза в 3 секунды на чат. editMessageText, editMessageReplyMarkup, deleteMessage, sendPhoto и sendDocument работают так же, как в личных чатах (обычный бот — только со своими сообщениями). Добавить бота: «Добавить участников» → найдите по юзернейму.
Файл с упоминанием бота или в ответ на его сообщение приходит с полями document и caption. Для getFile в группе передайте chat_id и message_id.

### Права бота-админа
Владелец чата открывает список участников, нажимает на бота → «Сделать админом». После этого бот:
- получает ВСЕ сообщения людей (включая пересланные и опросы; у стикеров и голосовых text пустой), а не только команды;
- пишет не чаще раза в 0,3 секунды (обычный бот — раз в 3 секунды), мут и медленный режим на него не действуют;
- может всё из списка ниже. Нельзя только тронуть владельца и изменить чужой текст. Чаты боту во владение не переходят.

Все методы принимают отрицательный chat_id.
Сообщения (админ): deleteMessage (любое), pinChatMessage, unpinChatMessage (message_id), unpinAllChatMessages, stopPoll (message_id), getChatHistory (limit до 100, before_message_id), getFile (любой файл).
Участники (админ): addChatMember, kickChatMember (user_id; в публичный чат можно вернуться), restrictChatMember (user_id, minutes; 0 снимает мут), promoteChatMember (user_id, is_admin true/false).
Чат (админ): setChatTitle (title), setChatDescription (description), setChatPhoto (photo, multipart), deleteChatPhoto, setChatPublic (is_public), setChatUsername (username), exportChatInviteLink, setChatSlowModeDelay (seconds: 0, 10, 30, 60, 300, 900, 3600), deleteChat (удаляет чат со всей перепиской НАВСЕГДА).
Доступно любому боту-участнику: getChat, getChatMember (user_id), getChatMembers (offset, по 200), getChatMemberCount, getChatAdministrators, setMessageReaction (message_id, emoji; пусто — снять), sendChatAction, sendPoll (question, options, is_anonymous, allows_multiple_answers), sendSticker (sticker_id), leaveChat.
sendMessage в группу принимает reply_to_message_id.

В личном чате с ботом deleteMessage, pinChatMessage, unpinChatMessage и setMessageReaction работают с сообщениями обеих сторон.

### Ещё методы (личные чаты и группы)
sendAudio, sendVideo, sendAnimation (multipart, поле audio / video / animation, caption, до 10 МБ), sendVoice (voice: ogg, webm, mp4, mp3; duration в секундах), sendVideoNote (video_note: mp4, webm; duration), sendSticker (sticker_id), sendDice, sendLocation (latitude, longitude; придёт ссылкой на карту), sendContact (phone_number, first_name).
forwardMessage и copyMessage (chat_id, from_chat_id, message_id). Из группы чужое сообщение перешлёт только бот-админ.
editMessageCaption, sendChatAction, getWebhookInfo, setMyName (name), setMyDescription (description).
setMyCommands (commands: [{"command":"help","description":"Помощь"}]), getMyCommands, deleteMyCommands: список для меню и профиля.
parse_mode: "HTML" или обычный текст с разметкой **жирный**, *курсив*, __подчёркнутый__, ~~зачёркнутый~~, ||спойлер||, `моно`, [текст](https://…).
reply_to_message_id работает во всех методах отправки текста и медиа.

### Новые события и поля
В from и user теперь есть first_name, username, is_bot; у личного чата type="private"; у ответа есть reply_to_message.
message.new_chat_members и message.left_chat_member, edited_message (в группе: боту-админу или при упоминании), poll_answer (неанонимные опросы бота; poll_id равен message_id).

### Чего нет по сравнению с Telegram
Платежи и Stars, игры, Telegram Passport, темы форумов, альбомы (sendMediaGroup), file_id (файлы отправляются заново), фото и другие типы результатов в inline-режиме.

### Inline-режим
Пользователь пишет в любом чате «@имя_bot запрос». Боту приходит {"update_id":4,"inline_query":{"id":"4","from":{"id":123},"query":"запрос"}}.
За 8 секунд ответьте answerInlineQuery: inline_query_id, results = [{"title":"Название","text":"Что отправить"}], до 10 штук.


Если команда задана и в настройках, и в коде, пользователь получит два ответа. Уберите её в одном месте.

## 4. Готовый пример (Python, pip install requests)
```python
import os, time, requests

API = "{BASE}/forum/botapi/" + os.environ["BOT_TOKEN"] + "/"
offset = 0

def call(method, **params):
    return requests.post(API + method, json=params, timeout=35).json()

while True:
    try:
        r = call("getUpdates", offset=offset, timeout=25)
        if not r["ok"]:
            print(r); time.sleep(5); continue
        for u in r["result"]:
            offset = u["update_id"] + 1
            if "callback_query" in u:
                q = u["callback_query"]
                call("answerCallbackQuery", callback_query_id=q["id"], text="Выбрано: " + q["data"])
                continue
            if "message" not in u:
                continue
            m = u["message"]
            if "text" not in m and "web_app_data" not in m:
                continue
            if "web_app_data" in m:
                answer = "Получено: " + m["web_app_data"]["data"]
            else:
                answer = "Вы написали: " + m["text"]
            call("sendMessage", chat_id=m["chat"]["id"], text=answer,
                 reply_markup={"inline_keyboard": [[{"text": "Нравится", "callback_data": "like"}]]})
            time.sleep(1)
    except (requests.RequestException, ValueError) as e:
        print(e); time.sleep(5)
```

## 5. Мини-приложения
В «Мои боты» укажите текст кнопки (до 30 символов) и ссылку https:// на другой сайт либо HTML-код (до 200 КБ, должен начинаться с «<»). Кнопка появится в чате с ботом.
- Ссылка: подключите <script src="{BASE}/forum/webapp.js"></script> до своего кода.
- HTML-код: SDK уже встроен, НЕ подключайте webapp.js (иначе данные пользователя пропадут).

Доступно в BAZAR.WebApp (и Telegram.WebApp): initData, initDataUnsafe.user (id, first_name, username), sendData(строка до 4096 символов, не чаще раза в секунду), close(). ready() и expand() ничего не делают. Других функций Telegram нет.
После sendData приложение закрывается, а бот получает web_app_data.

### Проверка пользователя на сервере
initDataUnsafe можно подделать. Передайте initData на свой сервер и проверьте подпись:
```python
import hmac, hashlib
from urllib.parse import parse_qsl

def check(init_data, token):
    d = dict(parse_qsl(init_data))
    got = d.pop("hash", "")
    key = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    s = "\n".join(f"{k}={d[k]}" for k in sorted(d))
    return hmac.compare_digest(hmac.new(key, s.encode(), hashlib.sha256).hexdigest(), got)
```
Также отклоняйте старые auth_date.
