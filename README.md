# L910 Framework

Минималистичный веб-фреймворк для Node.js, построенный на встроенном модуле `http` без внешних зависимостей. В проекте реализованы сервис `cinema` из базовой ветки и сервис `twitch` (вариант 3).

## Запуск

Требуется Node.js.

```bash
npm i
npm start
```

Сервер запускается на `http://localhost:8080`.

## Возможности фреймворка

- создание приложения через `new App()` и запуск через `app.listen(port, callback)`;
- регистрация маршрутов методами `app.get()`, `app.post()`, `app.put()`, `app.patch()`, `app.delete()`;
- параметры маршрута вида `:id`;
- middleware через `app.use(async (req, res, next) => { ... })` и вызов следующего обработчика `next()`;
- объект запроса: `req.body`, `req.params`, `req.query`, `req.method`, `req.path`, `req.url`;
- объект ответа: `res.status(code)`, `res.send(data)`, `res.json(data)`;
- разбор JSON-тела для `POST`, `PUT` и `PATCH`;
- обработка неизвестного маршрута (`404`) и ошибок (`400` для некорректного JSON, `500` для внутренних ошибок).

## Сервис Twitch (вариант 3)

Файлы сервиса находятся в `services/twitch/`:

- `twitch.routes.js` — маршруты и валидация;
- `channels.json` — начальные данные каналов;
- `streams.json` — начальные данные трансляций.

### Сущность Channel

Файл `services/twitch/channels.json`.

| Поле | Тип | Описание |
| --- | --- | --- |
| `id` | number | Уникальный идентификатор канала |
| `name` | string | Логин канала |
| `displayName` | string | Отображаемое название канала |
| `followers` | number | Количество подписчиков |
| `isVerified` | boolean | Признак подтверждённого канала |
| `createdAt` | string (Date) | Дата создания канала в формате `YYYY-MM-DD` |
| `categories` | Array<string> | Основные категории канала |

### Сущность Stream

Файл `services/twitch/streams.json`.

| Поле | Тип | Описание |
| --- | --- | --- |
| `id` | number | Уникальный идентификатор трансляции |
| `channelId` | number | Идентификатор канала |
| `title` | string | Название трансляции |
| `category` | string | Категория трансляции |
| `viewerCount` | number | Количество зрителей |
| `isLive` | boolean | Признак активной трансляции |
| `startedAt` | string (Date) | Дата и время начала в ISO-формате |
| `tags` | Array<string> | Теги трансляции |

### Маршруты каналов

| Метод | Маршрут | Описание |
| --- | --- | --- |
| GET | `/channels` | Список всех каналов |
| GET | `/channels/:id` | Канал по `id` |
| POST | `/channels` | Создание канала |
| PUT | `/channels/:id` | Полное обновление канала |
| PATCH | `/channels/:id` | Частичное обновление и переключение `isVerified` |
| DELETE | `/channels/:id` | Удаление канала |

### Маршруты трансляций

| Метод | Маршрут | Описание |
| --- | --- | --- |
| GET | `/streams` | Список всех трансляций |
| GET | `/streams/:id` | Трансляция по `id` |
| POST | `/streams` | Создание трансляции |
| PUT | `/streams/:id` | Полное обновление трансляции |
| PATCH | `/streams/:id` | Частичное обновление и переключение `isLive` |
| DELETE | `/streams/:id` | Удаление трансляции |

### Правила работы с данными

- `POST /channels` и `POST /streams` принимают все поля сущности, кроме `id`; новый `id` назначается как максимальный существующий плюс один. Ответ — `201 Created` и созданный объект.
- `PUT /channels/:id` и `PUT /streams/:id` требуют все поля сущности; `id` сохраняется, даже если он передан в теле. Ответ — `200 OK` и обновлённый объект.
- `PATCH /channels/:id` и `PATCH /streams/:id` обновляют только переданные поля. При каждом успешном `PATCH` логический флаг (`isVerified` у канала или `isLive` у трансляции) автоматически меняется на противоположный. Поэтому повторный одинаковый `PATCH` не является идемпотентным и меняет состояние ещё раз. Значение логического поля в теле `PATCH` игнорируется, остальные известные поля обновляются. Пустой объект `{}` только переключает флаг.
- `DELETE /channels/:id` и `DELETE /streams/:id` удаляют запись и возвращают `{"message":"Channel deleted"}` или `{"message":"Stream deleted"}`.
- Все изменения сразу сохраняются в соответствующие `*.json`. Запись выполняется последовательно через временный файл и переименование, чтобы не терять изменения при одновременных запросах.
- Ошибки возвращаются в JSON: `400` — неверный `id`, неверные поля или некорректный JSON; `404` — запись не найдена; `500` — внутренняя ошибка сервера.

### Примеры запросов

Создание канала:

```bash
curl -X POST http://localhost:8080/channels \
  -H "Content-Type: application/json" \
  -d '{
    "name": "devdiary",
    "displayName": "Dev Diary",
    "followers": 1200,
    "isVerified": false,
    "createdAt": "2024-05-10",
    "categories": ["Programming", "Just Chatting"]
  }'
```

Создание трансляции:

```bash
curl -X POST http://localhost:8080/streams \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": 1,
    "title": "Building a Node.js framework",
    "category": "Programming",
    "viewerCount": 350,
    "isLive": true,
    "startedAt": "2026-12-23T18:00:00.000Z",
    "tags": ["Node.js", "Backend"]
  }'
```

Частичное обновление канала (дополнительно переключит `isVerified`):

```bash
curl -X PATCH http://localhost:8080/channels/1 \
  -H "Content-Type: application/json" \
  -d '{"followers": 50000}'
```

## Сервис Cinema из базовой ветки

Маршруты сервиса `cinema` находятся в `services/cinema/cinema.routes.js` и остаются без изменений:

- `GET`, `POST`, `PUT`, `PATCH`, `DELETE` для `/movies`;
- `GET /movies/:id`, `PUT /movies/:id`, `PATCH /movies/:id`, `DELETE /movies/:id`;
- `GET`, `POST`, `PUT`, `PATCH`, `DELETE` для `/sessions`;
- `GET /sessions/:id`, `PUT /sessions/:id`, `PATCH /sessions/:id`, `DELETE /sessions/:id`.
