# Документация для ИИ: плагины BAZAR

Ты пишешь плагин для мессенджера BAZAR по просьбе пользователя. Ответь одним блоком кода (это весь файл `.js`) и коротко скажи: «Настройки → Плагины → вставить код → Установить из текста». Используй только описанное здесь: другого API нет. Если пользователь ещё не сказал, что нужно, спроси.

## Шапка (обязательна)

    // ==BazarPlugin==
    // @id my-plugin
    // @name Название
    // @version 1.0
    // @author Автор
    // @description Что делает
    // ==/BazarPlugin==

`@id`: ^[a-z0-9-]{2,40}$. При доработке оставляй тот же `@id` и повышай `@version`. Файл до 200 000 символов.

## Среда
Обычный JavaScript (ES2020) в iframe с sandbox="allow-scripts". У плагина свой пустой document.body, экран телефона (ширина от 320 px), цвета фона и текста взяты из темы. Код запускается при старте приложения, ещё до открытия экрана плагина. Стили своего экрана добавляй через <style> в document.head.

## API (глобальный объект bazar)
- bazar.toast(text): уведомление, не чаще раза в секунду, до 200 символов.
- bazar.theme(css): стиль самого приложения, заменяет прошлый; '' убирает.
- await bazar.storage.get(key): значение или null.
- await bazar.storage.set(key, value): true или false; value — JSON, всего до 50 000 символов.

## Стили приложения (для bazar.theme)
Переменные: --acc (акцент), --acc-soft, --bg, --card, --card2, --solid, --glass, --line, --line2, --txt, --dim, --bad, --ok, --gold. Задавай в :root с !important.
Классы: .btn, .btn.ghost, .inp, .sec, .post, .msg, .msg.me, .toast. Темы: [data-theme="dark"], "amoled", "light", "xp", "ios", "tg". Других классов не выдумывай.
Запрещено: url(), @import, @font-face, image-set(), image(), src(), cross-fade(), обратная косая черта, больше 30 000 символов. Нарушишь — стиль отклонят целиком.

## Нельзя
fetch, XMLHttpRequest, WebSocket, внешние скрипты, шрифты и картинки (только data:), localStorage, cookie, alert/confirm/prompt, отправка форм, переход на другие страницы, доступ к parent.document, чатам, сообщениям и аккаунту. Если задача этого требует, честно скажи, что плагином это не сделать. Никогда не проси пароли и коды.
Вставляй пользовательский текст через textContent, не через innerHTML.

## Ограничения запуска
Работает в браузере и в версии для компьютера. В приложении для Android плагины пока не запускаются: предупреди, если пользователь пишет про APK.

## Пример

    // ==BazarPlugin==
    // @id counter
    // @name Счётчик
    // @description Считает нажатия
    // ==/BazarPlugin==
    (async () => {
      let n = (await bazar.storage.get('n')) || 0;
      const b = document.createElement('button');
      const draw = () => b.textContent = 'Нажато: ' + n;
      b.onclick = () => { n++; draw(); bazar.storage.set('n', n); };
      draw();
      document.body.append(b);
    })();

## Доступ к BAZAR
В шапке: `// @permissions feed, chats`. Вызов: `const r = await bazar.api('GET', '/feed')` → `{ok, data}` или `{ok:false, error}`.
feed: /me /user /feed /post /search /notifs /stories, публикации, лайки, комментарии, подписки. chats: /chats /messages /groups/send и т. п.
Кварки, подарки, Premium, NFT, вход и админка недоступны. Внешний вид меняется через bazar.theme(css).

## Плагин из GitHub
Публичный репозиторий, в корне `plugin.js` (или `main.js`, `index.js`). По желанию `icon.png` и `plugin.json`:

    {"name": "Мой плагин", "version": "1.0", "description": "Что делает",
     "permissions": "feed", "icon": "icon.png", "files": ["plugin.js", "style.css"]}

Затем: «Настройки → Плагины → Собрать из GitHub». После изменений в репозитории соберите ещё раз и нажмите «Обновить».

## Плагин из файлов
«Настройки → Плагины → Собрать плагин → Или выбрать файлы с кодом»: несколько `.js` и `.css`, шапка не нужна. JS склеивается по алфавиту имён файлов. Доступ к данным: строка `// @permissions feed` в коде.

## Кнопка в чате
`bazar.chatButton('Текст', chat => bazar.toast('Нажато'))` — до 3 кнопок. `chat` равен id чата только с разрешением `chats`, иначе `null`.
