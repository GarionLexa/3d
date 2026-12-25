# Локальный набор 3D-моделей (`/models`)

Все модели лежат прямо в репозитории и раздаются с GitHub Pages: их можно открыть
в приложении без VPN и без обращения к внешним CDN. После первого открытия файл
попадает в офлайн-кэш (Service Worker) и работает на Android/ПК без интернета.

| Файл | Модель | Автор / источник | Лицензия |
|------|--------|------------------|----------|
| `robot-expressive.glb` | Робот-помощник | [Tomás Laulhé](https://www.patreon.com/quaternius), модификации [Don McCurdy](https://donmccurdy.com/), [three.js](https://github.com/mrdoob/three.js/tree/r128/examples/models/gltf/RobotExpressive) | CC0 1.0 |
| `fox.glb` | Лиса | [Khronos glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox): PixelMannen (модель), tomkranis (риг/анимация), AsoboStudio/scurest (конвертация) | CC0 1.0 / CC-BY 4.0 |
| `milk-truck.glb` | Грузовик-молоковоз | [Khronos glTF-Sample-Assets / CesiumMilkTruck](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMilkTruck), © Cesium | CC-BY 4.0 |
| `cesium-man.glb` | Человек (персонаж) | [Khronos glTF-Sample-Assets / CesiumMan](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan), © Cesium | CC-BY 4.0 |
| `sunglasses.glb` | Солнцезащитные очки | [Khronos glTF-Sample-Assets / SunglassesKhronos](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SunglassesKhronos), Eric Chadwick, Darmstadt Graphics Group GmbH | CC-BY 4.0 |
| `vase-flowers.glb` | Ваза с цветами | [Khronos glTF-Sample-Assets / GlassVaseFlowers](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/GlassVaseFlowers): Eric Chadwick (ваза), Rico Cilliers (цветы) | CC0 1.0 |
| `sheen-chair.glb` | Кресло | [Khronos glTF-Sample-Assets / SheenChair](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SheenChair), Wayfair LLC / Eric Chadwick | CC0 1.0 |
| `toy-car.glb` | Игрушечная машинка | [Khronos glTF-Sample-Assets / ToyCar](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ToyCar): Guido Odendahl, Eric Chadwick | CC0 1.0 |
| `flower.glb` | Цветок | [Kenney Nature Pack](https://www.kenney.nl/assets/nature-pack), модификации Don McCurdy, [three.js](https://github.com/mrdoob/three.js/tree/r128/examples/models/gltf/Flower) | CC0 1.0 |
| `head-scan.glb` | Скульптура головы | Lee Perry-Smith, Infinite 3D Head Scan, [three.js](https://github.com/mrdoob/three.js/tree/r128/examples/models/gltf/LeePerrySmith) | CC-BY 3.0 |
| `lantern.glb` | Уличный фонарь | [Khronos glTF-Sample-Assets / Lantern](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern): Microsoft (sbtron), Frank Galligan | CC0 1.0 |
| `water-bottle.glb` | Бутылка для воды | [Khronos glTF-Sample-Assets / WaterBottle](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/WaterBottle), Microsoft | CC0 1.0 |
| `chronograph-watch.glb` | Хронограф (наручные часы) | [Khronos glTF-Sample-Assets / ChronographWatch](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ChronographWatch), Eric Chadwick, Darmstadt Graphics Group GmbH | CC-BY 4.0 |
| `kamaz-k5-54901.glb` | КАМАЗ К5 54901 (седельный тягач, 2026) | Собственная модель: процедурная генерация (Node.js) + доработка передней части в Blender 4.5; превью отрендерено из неё же | CC0 1.0 |

Превью моделей в `models/thumbs/` (кроме `kamaz-k5-54901.jpg`, отрендеренного
из собственной модели) взяты из папок `screenshot/` тех же официальных
примеров Khronos glTF-Sample-Assets (GIF-анимации переведены в JPG).

Файлы не изменялись. При добавлении новых моделей указывайте источник и
лицензию в этой таблице и в `local_models.json`.
