# Буханка в 3D

[**Открыть модель УАЗ на телефоне или компьютере**](https://superyarik.github.io/bukhanka/)

[![УАЗ-220695 в виртуальной студии](docs/cover.jpg)](https://superyarik.github.io/bukhanka/)

Поверните машину одним пальцем или мышью. Сведите пальцы или прокрутите колесо, чтобы изменить масштаб. Двумя пальцами можно сдвинуть камеру. Коснитесь двери, чтобы открыть её. Двойное нажатие приближает выбранную деталь.

| Что посмотреть | Клавиша на компьютере |
|---|---|
| [Город](https://superyarik.github.io/bukhanka/#city), [трасса](https://superyarik.github.io/bukhanka/#road), [дождь](https://superyarik.github.io/bukhanka/#city-rain), [снег](https://superyarik.github.io/bukhanka/#snow) и [брод](https://superyarik.github.io/bukhanka/#mud) | D переключает студию и улицу, G меняет трассу на город |
| [Разборка и сборка](https://superyarik.github.io/bukhanka/#exploded) | X |
| [Кабина](https://superyarik.github.io/bukhanka/#cab) и [салон](https://superyarik.github.io/bukhanka/#cabin) | B открывает кабину |
| [Стеклоподъёмник](https://superyarik.github.io/bukhanka/#winder) и [тяги задних замков](https://superyarik.github.io/bukhanka/#locks) | W и Z |
| [Рычаги КПП](https://superyarik.github.io/bukhanka/#levers), [капот](https://superyarik.github.io/bukhanka/#hood) и [ремни](https://superyarik.github.io/bukhanka/#belts) | Q открывает рычаги |
| [План девятиместного салона](https://superyarik.github.io/bukhanka/#salon) и [проход между креслами](https://superyarik.github.io/bukhanka/#walk) | S |
| [Диски и суппорты](https://superyarik.github.io/bukhanka/#brakes), [задние колодки](https://superyarik.github.io/bukhanka/#drum) и [рулевые тяги](https://superyarik.github.io/bukhanka/#steering) | N |
| [Кардан](https://superyarik.github.io/bukhanka/#shaft) и [шасси](https://superyarik.github.io/bukhanka/#chassis) | Пробел запускает или останавливает движение |
| [Зеркала](https://superyarik.github.io/bukhanka/#mirrors) и [слалом](https://superyarik.github.io/bukhanka/#slalom) | J и L |
| [Сечение кузова](https://superyarik.github.io/bukhanka/#P01), [замер колеи](https://superyarik.github.io/bukhanka/#trackF) и поиск деталей | P, M и K |

В фильме можно поставить воспроизведение на паузу и перейти в соответствующий ракурс кнопкой **«Открыть в 3D»**. Пока доступен первый фрагмент продолжительностью 56 секунд. Звук механизмов включается в настройках.

## Сборка

Нужны Node.js 20 или новее и npm. Для просмотра нужен современный браузер с WebGL 2. Сервер отдаёт только статические файлы. Сборка хранит сжатые детали, схемы и текстуры в `docs/assets`. Исходники просмотрщика находятся в `src`. В `docs` уже есть готовая страница для GitHub Pages.

```sh
npm ci
npm run build
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Перейдите по адресу [localhost:8080](http://localhost:8080/). Индекс загружает файлы по относительным путям, поэтому для локальной проверки нужен HTTP-сервер.

Модель собрана в Blender для анимации и игр по фотографиям и [руководству СГР](https://www.uaz.ru/data/uploads/uaz/originals/manual-sgr-2024-okt01.pdf). Это художественная реконструкция. Размеры на интерактивных сечениях сняты с цифровой модели. Геометрия и анимация продолжают уточняться.

Для страницы использованы [Three.js](https://threejs.org/), [meshoptimizer](https://github.com/zeux/meshoptimizer), [Lucide](https://lucide.dev/) и приёмы из [Apple Design Skill](https://github.com/dickwu/apple-design-skill) и [Taste Skill](https://github.com/senlindesign/taste-skill). Внешние материалы окружения для фильма доступны по лицензии [CC0 на Poly Haven](https://polyhaven.com/license). Уведомления о лицензиях библиотек включены в HTML.
