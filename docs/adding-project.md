# Как добавить проект

## 1. Создайте папку с материалами

Выберите уникальный `id` латиницей: например, `my-game`. Используйте строчные буквы, цифры и дефисы. Для нового проекта удобно держать JSON, изображения, музыку и файлы сборок рядом:

```text
data/projects/my-game/
├── my-game.json
├── images/
│   ├── avatar.webp
│   ├── banner.webp
│   ├── screenshot-1.webp
│   └── main-theme.webp
└── audio/
    └── main-theme.mp3
```

Для аватара берите квадратное изображение, для баннера — горизонтальное. Имена в примере произвольные: важно, чтобы пути в JSON совпадали с реальными именами файлов, включая регистр.

## 2. Заполните `my-game.json`

```json
{
  "id": "my-game",
  "title": "My Game",
  "description": "Короткое описание для карточки.",
  "fullDescription": "Подробное описание для страницы скачивания.",
  "category": "Игра",
  "developer": "CoreTeam.LLC",
  "version": "1.0.0",
  "size": "~90 MB",
  "updated": "2026-12-14",
  "avatar": "./data/projects/my-game/images/avatar.webp",
  "cover": "./data/projects/my-game/images/banner.webp",
  "screenshots": [
    "./data/projects/my-game/images/screenshot-1.webp"
  ],
  "links": [
    {
      "label": "Скачать для Windows",
      "source": "itch.io",
      "url": "https://example.itch.io/my-game"
    }
  ],
  "tracks": [
    {
      "title": "Main Theme",
      "author": "Имя автора",
      "url": "./data/projects/my-game/audio/main-theme.mp3",
      "cover": "./data/projects/my-game/images/main-theme.webp",
      "duration": 120
    }
  ],
  "translations": {
    "en": {
      "category": "Game",
      "description": "A short description for the project card.",
      "fullDescription": "A longer description for the download page."
    }
  }
}
```

- Для начала достаточно `id` и `title`. Если сборки, скриншотов или музыки пока нет, удалите соответствующее поле или оставьте `[]`.
- `cover` — обложка карточки в каталоге и по умолчанию фон страницы скачивания. Чтобы использовать другой фон, задайте `banner`. `avatar` — отдельная квадратная картинка поверх фона; для старых проектов сайт также понимает `icon`.
- `links` — кнопки скачивания в заданном порядке. Замените пример URL на настоящий. Можно указать внешнюю страницу/файл по HTTPS или локальный путь `./data/projects/my-game/builds/my-game.zip`. `source` — необязательная подпись для внешней ссылки.
- `tracks` — саундтрек. Скопируйте блок трека на каждую песню; `duration` указывается в секундах и необязателен. Поддерживаются прямые ссылки на аудио и ссылки YouTube. Если есть хотя бы один трек, проект получит собственный плейлист и песни появятся в «Все треки». Заполнять отдельный музыкальный каталог не нужно.
- `translations.en` необязателен: без перевода сайт покажет основной текст. `version` пишите без `v` — сайт добавит его сам.
- При желании добавьте `images/donate.webp` (или `donate.png`), чтобы иллюстрация проекта могла появляться на странице поддержки. Если папка проекта или изображений отличается от стандартной, задайте `assetPath`, например `"./data/projects/my-game/images"`.

## 3. Зарегистрируйте проект

Добавьте запись в существующий массив [`data/projects/index.json`](../data/projects/index.json), не удаляя остальные проекты:

```json
[
  { "id": "funkymogus", "file": "FunkyMogus/funkymogus.json" },
  { "id": "my-game", "file": "my-game/my-game.json" }
]
```

Здесь `file` считается **от `data/projects/`**, а все пути к картинкам, аудио и сборкам — **от корня сайта**. В реестре указывайте тот же `id`, что и в самом проекте.

## 4. Проверьте

[Запустите локальный сайт](../README.md#проверка-локально) и откройте `/#projects`, затем `/#project/my-game`. Проверьте картинку, описание, скриншоты и скачивание. Если добавили музыку — откройте `/#music/project/my-game` и запустите трек. Витрина FunkyMogus на главной — отдельный вручную оформленный блок; новый проект автоматически добавляется в каталог, а не заменяет витрину.
