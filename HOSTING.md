# Хостинг ботов: включение
Нужен свой сервер (VPS) с Docker. На бесплатных хостингах без Docker хостинг останется выключенным.

    docker pull python:3.12-slim && docker pull node:22-slim
    export BOT_HOSTING=1 BOT_HOSTING_MAX=20 FORUM_URL=https://ваш-домен

Обязательно закройте контейнерам доступ к внутренней сети и метаданным облака (подсеть возьмите из `docker network inspect bazar-bots`):

    for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16; do iptables -I DOCKER-USER -s ПОДСЕТЬ -d $net -j DROP; done
    iptables -I INPUT -s ПОДСЕТЬ -j DROP

Чтобы у Python-ботов был requests (он нужен примеру из BOTS.md), соберите свой образ:

    printf 'FROM python:3.12-slim\nRUN pip install requests\n' | docker build -t bazar-py -
    export BOT_IMAGE_PY=bazar-py

Постоянные файлы бота лежат в hosting/_data (внутри контейнера /data, переменная DATA_DIR). Лимит 20 МБ проверяется раз в минуту, поэтому жёсткую квоту задайте на диске.
Автообновление проверяет по одному репозиторию в минуту; GITHUB_TOKEN (без прав на репозитории) поднимает лимит GitHub.
Для telebot укажите apihelper.API_URL = BOT_API без токена + "/bot{0}/{1}" и установите пакет в образ. Совместимы адреса, а не все методы.

requirements.txt на хостинге не устанавливается. По умолчанию есть только стандартная библиотека; другие пакеты кладите в .zip. Писать можно лишь в /tmp.
Пользователь, под которым работает BAZAR, управляет Docker, а это права уровня root: лучше держать ботов на отдельной машине.
