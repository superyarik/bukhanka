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
| [Раздаточная коробка](https://superyarik.github.io/bukhanka/#transfer), [передний](https://superyarik.github.io/bukhanka/#front-diff) и [задний мост](https://superyarik.github.io/bukhanka/#rear-diff), [вся трансмиссия](https://superyarik.github.io/bukhanka/#powertrain) | U открывает стенд |
| [Рычаги КПП](https://superyarik.github.io/bukhanka/#levers), [капот](https://superyarik.github.io/bukhanka/#hood) и [ремни](https://superyarik.github.io/bukhanka/#belts) | Q открывает рычаги |
| [План девятиместного салона](https://superyarik.github.io/bukhanka/#salon) и [проход между креслами](https://superyarik.github.io/bukhanka/#walk) | S |
| [Диски и суппорты](https://superyarik.github.io/bukhanka/#brakes), [задние колодки](https://superyarik.github.io/bukhanka/#drum) и [рулевые тяги](https://superyarik.github.io/bukhanka/#steering) | N |
| [Кардан](https://superyarik.github.io/bukhanka/#shaft) и [шасси](https://superyarik.github.io/bukhanka/#chassis) | Пробел запускает или останавливает движение |
| [Зеркала](https://superyarik.github.io/bukhanka/#mirrors) и [слалом](https://superyarik.github.io/bukhanka/#slalom) | J и L |
| [Сечение кузова](https://superyarik.github.io/bukhanka/#P01), [замер колеи](https://superyarik.github.io/bukhanka/#trackF) и поиск деталей | P, M и K |

В фильме можно поставить воспроизведение на паузу и перейти в соответствующий ракурс кнопкой **«Открыть в 3D»**. Пока доступен первый фрагмент продолжительностью 56 секунд. Звуки автомобиля включаются после первого действия на странице. Динамик вверху отключает звук. Громкость настраивается в меню рядом с динамиком и сохраняется в браузере.

## Шестерни в разрезе

В разделе **Ход → Шестерни в разрезе** поставьте стенд на паузу и поверните кардан ползунком. Кнопки «−1 зуб» и «+1 зуб» перемещают ведущую шестерню на один шаг. Пробел возобновляет вращение. Для показа отдельных пар выберите ракурс и включите «Выделить цветом».

В 2H вращается задний кардан, в 4H оба. В нейтрали можно крутить карданы при неподвижном входном вале. В 4L видны две пары понижающей передачи. В каждом мосту 8 зубьев хвостовика вращают венец с 37 зубьями. Разная скорость полуосей заставляет четыре сателлита вращаться на крестовине. Размеры зубьев и форма корпусов реконструированы для анимации.

## За рулём

Нажмите на центр руля или удерживайте **Y** для звукового сигнала. На телефоне кнопка «Сигнал» находится в разделах «Свет» и «Ход». Чтобы послушать мотор на стоянке, потяните «Газ на нейтрали». Во время движения модель сама переключает пять передач. Для заднего хода скорость ограничена 31 км/ч на прямой передаче раздатки и 16 км/ч на пониженной.

Звуки созданы в Sound и смонтированы для Web Audio. Высота тона двигателя зависит от оборотов. Нагрузка меняет баланс впуска и выхлопа. Из кабины иначе слышны дорога, дождь и мотор. Попробуйте открыть окно или приподнять крышку моторного отсека. Включите аварийку и посмотрите, как меняется щелчок реле с каждым миганием. Записи имитируют характер машины. Настройки звука и точки переключения выбраны для демонстрации.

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
