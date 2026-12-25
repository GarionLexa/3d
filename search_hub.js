// Мультипоиск по бесплатным 3D-базам (GitHub, Khronos, NASA, Wikimedia STL) + автоперевод RU -> EN
(function () {
  const RU_EN_DICT = {
    'камаз': 'truck', 'тягач': 'truck', 'грузовик': 'truck', 'фура': 'truck', 'прицеп': 'trailer',
    'машина': 'car', 'авто': 'car', 'спорткар': 'car', 'гиперкар': 'car', 'тачка': 'car',
    'внедорожник': 'suv', 'джип': 'jeep', 'автобус': 'bus', 'поезд': 'train', 'танк': 'tank',
    'мотоцикл': 'motorcycle', 'байк': 'bike', 'велосипед': 'bicycle', 'самокат': 'scooter',
    'самолёт': 'airplane', 'самолет': 'airplane', 'истребитель': 'fighter', 'вертолёт': 'helicopter',
    'вертолет': 'helicopter', 'дрон': 'drone', 'квадрокоптер': 'drone', 'ракета': 'rocket',
    'спутник': 'satellite', 'марсоход': 'rover', 'луноход': 'rover', 'космос': 'space',
    'астронавт': 'astronaut', 'космонавт': 'astronaut', 'скафандр': 'spacesuit', 'станция': 'station',
    'планета': 'planet', 'луна': 'moon', 'марс': 'mars', 'земля': 'earth', 'астероид': 'asteroid',
    'корабль': 'ship', 'лодка': 'boat', 'яхта': 'boat', 'субмарина': 'submarine',
    'кружка': 'mug', 'чашка': 'cup', 'стакан': 'cup', 'бокал': 'glass', 'ваза': 'vase',
    'бутылка': 'bottle', 'чайник': 'teapot', 'кофемашина': 'coffee', 'тарелка': 'plate',
    'блюдце': 'saucer', 'ложка': 'spoon', 'вилка': 'fork', 'нож': 'knife', 'авокадо': 'avocado',
    'яблоко': 'apple', 'банан': 'banana', 'пицца': 'pizza', 'торт': 'cake', 'сыр': 'cheese',
    'шлем': 'helmet', 'маска': 'mask', 'очки': 'glasses', 'часы': 'watch', 'кольцо': 'ring',
    'ботинок': 'shoe', 'кроссовок': 'shoe', 'обувь': 'shoe', 'шляпа': 'hat', 'корона': 'crown',
    'меч': 'sword', 'катана': 'sword', 'щит': 'shield', 'топор': 'axe', 'лук': 'bow',
    'пистолет': 'gun', 'пушка': 'cannon', 'ключ': 'key', 'молоток': 'hammer', 'шестерня': 'gear',
    'шестерёнка': 'gear', 'болт': 'bolt', 'гайка': 'nut', 'винт': 'screw', 'двигатель': 'engine',
    'мотор': 'engine', 'колесо': 'wheel', 'руль': 'wheel', 'фонарь': 'lantern', 'лампа': 'lamp',
    'светильник': 'lamp', 'камера': 'camera', 'фотоаппарат': 'camera', 'телефон': 'phone',
    'смартфон': 'phone', 'ноутбук': 'laptop', 'компьютер': 'computer', 'монитор': 'monitor',
    'наушники': 'headphones', 'колонка': 'boombox', 'магнитофон': 'boombox', 'гитара': 'guitar',
    'пианино': 'piano', 'барабан': 'drum', 'микрофон': 'microphone', 'телевизор': 'tv',
    'робот': 'robot', 'солдат': 'soldier', 'человек': 'human', 'голова': 'head', 'череп': 'skull',
    'рука': 'hand', 'сердце': 'heart', 'звезда': 'star', 'кристалл': 'crystal', 'алмаз': 'diamond',
    'дом': 'house', 'здание': 'building', 'замок': 'castle', 'башня': 'tower', 'мост': 'bridge',
    'стол': 'table', 'стул': 'chair', 'кресло': 'chair', 'диван': 'sofa', 'кровать': 'bed',
    'шкаф': 'cabinet', 'дверь': 'door', 'окно': 'window', 'лестница': 'stairs',
    'дерево': 'tree', 'цветок': 'flower', 'кактус': 'cactus', 'гриб': 'mushroom', 'гора': 'mountain',
    'кот': 'cat', 'кошка': 'cat', 'собака': 'dog', 'лошадь': 'horse', 'конь': 'horse',
    'утка': 'duck', 'птица': 'bird', 'попугай': 'parrot', 'фламинго': 'flamingo', 'аист': 'stork',
    'рыба': 'fish', 'акула': 'shark', 'кит': 'whale', 'дракон': 'dragon', 'динозавр': 'dinosaur',
    'медведь': 'bear', 'волк': 'wolf', 'лиса': 'fox', 'лев': 'lion', 'слон': 'elephant',
    'обезьяна': 'monkey', 'паук': 'spider', 'бабочка': 'butterfly', 'жук': 'bug', 'комар': 'mosquito',
    'круг': 'sphere', 'шар': 'sphere', 'мяч': 'ball', 'куб': 'cube', 'квадрат': 'box',
    'треугольник': 'pyramid', 'пирамида': 'pyramid', 'конус': 'cone', 'цилиндр': 'cylinder',
    'игрушка': 'toy', 'шахматы': 'chess', 'кость': 'dice', 'сундук': 'chest', 'бочка': 'barrel',
    'шаттл': 'shuttle', 'челнок': 'shuttle', 'телескоп': 'telescope', 'обсерватория': 'observatory',
    'перчатка': 'glove', 'пояс': 'belt', 'сумка': 'bag', 'рюкзак': 'backpack', 'чемодан': 'suitcase',
    'книга': 'book', 'глобус': 'globe', 'карта': 'map', 'компас': 'compass', 'бинокль': 'binoculars',
    'фонарик': 'flashlight', 'свеча': 'candle', 'подсвечник': 'candlestick', 'камин': 'fireplace',
    'избушка': 'house', 'хижина': 'hut', 'дворец': 'palace', 'храм': 'temple', 'церковь': 'church',
    'маяк': 'lighthouse', 'фонтан': 'fountain', 'статуя': 'statue', 'памятник': 'monument',
    'скамейка': 'bench', 'качели': 'swing', 'карусель': 'carousel', 'палатка': 'tent', 'костёр': 'campfire',
    'скрипка': 'violin', 'труба': 'trumpet', 'флейта': 'flute',
    'кастрюля': 'pot', 'сковорода': 'pan'
  };

  // Запасной встроенный список на случай, если local_models.json ещё не загрузился
  const LOCAL_MODELS_FALLBACK = [
    { file: 'models/robot-expressive.glb', name: 'Робот-помощник', en: 'robot bot droid character expressive android ai робот', category: 'Персонажи', credit: 'Tomás Laulhé / Don McCurdy, CC0' },
    { file: 'models/fox.glb', name: 'Лиса', en: 'fox red animal forest wild лиса лисица', category: 'Животные', thumb: 'models/thumbs/fox.jpg', credit: 'PixelMannen, tomkranis, CC0/CC-BY 4.0' },
    { file: 'models/milk-truck.glb', name: 'Грузовик-молоковоз', en: 'truck van milk delivery lorry cargo грузовик фургон', category: 'Транспорт', thumb: 'models/thumbs/milk-truck.jpg', credit: 'Cesium, CC-BY 4.0' },
    { file: 'models/cesium-man.glb', name: 'Человек (персонаж)', en: 'man human person character guy walking человек персонаж', category: 'Персонажи', thumb: 'models/thumbs/cesium-man.jpg', credit: 'Cesium, CC-BY 4.0' },
    { file: 'models/sunglasses.glb', name: 'Солнцезащитные очки', en: 'sunglasses glasses eyewear accessory shades очки', category: 'Аксессуары', thumb: 'models/thumbs/sunglasses.jpg', credit: 'Eric Chadwick, CC-BY 4.0' },
    { file: 'models/vase-flowers.glb', name: 'Ваза с цветами', en: 'vase flowers bouquet glass interior decor ваза цветы', category: 'Интерьер', thumb: 'models/thumbs/vase-flowers.jpg', credit: 'Eric Chadwick, Rico Cilliers, CC0' },
    { file: 'models/sheen-chair.glb', name: 'Кресло (мебель)', en: 'chair armchair seat furniture interior кресло стул мебель', category: 'Интерьер', thumb: 'models/thumbs/sheen-chair.jpg', credit: 'Wayfair / Eric Chadwick, CC0' },
    { file: 'models/toy-car.glb', name: 'Игрушечная машинка', en: 'toy car automobile vehicle race sports auto машинка авто игрушка', category: 'Транспорт', thumb: 'models/thumbs/toy-car.jpg', credit: 'Guido Odendahl, Eric Chadwick, CC0' },
    { file: 'models/flower.glb', name: 'Цветок', en: 'flower plant nature blossom цветок растение', category: 'Природа', credit: 'Kenney, CC0' },
    { file: 'models/head-scan.glb', name: 'Скульптура головы', en: 'head face bust sculpture human scan statue голова скульптура бюст', category: 'Скульптуры', credit: 'Lee Perry-Smith, CC-BY 3.0' },
    { file: 'models/lantern.glb', name: 'Уличный фонарь (PBR)', en: 'lantern lamp street light post outdoor фонарь лампа светильник', category: 'Интерьер', thumb: 'models/thumbs/lantern.jpg', credit: 'Microsoft / sbtron, Frank Galligan, CC0' },
    { file: 'models/water-bottle.glb', name: 'Бутылка для воды (PBR)', en: 'water bottle flask drink reusable бутылка вода', category: 'Посуда', thumb: 'models/thumbs/water-bottle.jpg', credit: 'Microsoft, CC0' },
    { file: 'models/chronograph-watch.glb', name: 'Хронограф (наручные часы)', en: 'watch chronograph wristwatch clock luxury часы хронограф наручные', category: 'Аксессуары', thumb: 'models/thumbs/chronograph-watch.jpg', credit: 'Darmstadt Graphics Group GmbH / Eric Chadwick, CC-BY 4.0' },
    { file: 'models/kamaz-k5-54901.glb', name: 'КАМАЗ К5 54901', en: 'kamaz k5 54901 2026 tractor truck lorry semi tractor unit седельный тягач грузовик фура камаз к5', category: 'Транспорт', thumb: 'models/thumbs/kamaz-k5-54901.jpg', credit: 'Собственная модель (процедурная генерация + Blender), CC0' }
  ];

  // Резервный список NASA 3D Resources (файлы раздаются через jsDelivr, доступный в РФ)
  const NASA_CURATED_GLB = [
    { name: 'Лунный модуль Apollo', en: 'apollo lunar module lander moon лунный модуль apollo', path: '3D Models/Apollo Lunar Module/Apollo Lunar Module.glb' },
    { name: 'Телескоп Хаббл', en: 'hubble space telescope observatory телескоп хаббл hubble', path: '3D Models/Hubble Space Telescope (A)/Hubble Space Telescope (A).glb' },
    { name: 'МКС (космическая станция)', en: 'international space station iss station orbit мкс станция iss', path: '3D Models/International Space Station (ISS) (B)/International Space Station (ISS) (B).glb' },
    { name: 'Марсоход Perseverance', en: 'mars 2020 perseverance rover mars rover марсоход ровер марс perseverance', path: '3D Models/Mars 2020 Perseverance Rover/Mars 2020 Perseverance Rover.glb' },
    { name: 'Космонавт (скафандр)', en: 'astronaut spacesuit suit space космонавт астронавт скафандр astronaut', path: '3D Models/Astronaut/Astronaut.glb' },
    { name: 'Шаттл Space Shuttle', en: 'space shuttle orbiter rocket шаттл челнок shuttle', path: '3D Models/Space Shuttle (A)/Space Shuttle (A).glb' },
    { name: 'Зонд Voyager', en: 'voyager probe spacecraft space зонд вояджер voyager', path: '3D Models/Voyager Probe (A)/Voyager Probe (A).glb' },
    { name: 'Ракета Saturn V', en: 'saturn v rocket launch space ракета сатурн saturn rocket', path: '3D Models/Saturn V/Saturn V.glb' },
    { name: 'Телескоп James Webb (JWST)', en: 'james webb space telescope jwst observatory телескоп джеймс уэбб webb jwst', path: '3D Models/James Webb Space Telescope (B)/James Webb Space Telescope (B).glb' },
    { name: 'Вертолёт Ingenuity (Марс)', en: 'ingenuity mars helicopter drone вертолёт дрон марс ingenuity helicopter', path: '3D Models/Ingenuity Mars Helicopter/Ingenuity Mars Helicopter.glb' },
    { name: 'Спутник Mars Global Surveyor', en: 'mars global surveyor satellite orbiter спутник марс surveyor satellite', path: '3D Models/Mars Global Surveyor/Mars Global Surveyor.glb' },
    { name: 'Перчатка астронавта', en: 'astronaut glove spacesuit spacesuit перчатка астронавт glove', path: '3D Models/Astronaut Glove/Astronaut Glove.glb' }
  ].map(m => ({
    name: m.name,
    en: `${m.en} space nasa`,
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/' + m.path.split('/').map(encodeURIComponent).join('/'),
    thumb: '',
    format: 'glb',
    source: 'NASA 3D'
  }));

  // Резервные модели из официального репозитория Three.js (если есть интернет;
  // автоматически пробуем зеркало jsDelivr, если raw.githubusercontent недоступен)
  const THREE_CURATED_GLB = [
    { name: 'Феррари (Спорткар)', en: 'ferrari car supercar sport auto', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/ferrari.glb', source: 'GitHub 3D' },
    { name: 'Попугай 3D', en: 'parrot bird animal fly', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/Parrot.glb', source: 'GitHub 3D' },
    { name: 'Фламинго 3D', en: 'flamingo bird pink animal', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/Flamingo.glb', source: 'GitHub 3D' },
    { name: 'Аист 3D', en: 'stork bird white animal', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/Stork.glb', source: 'GitHub 3D' },
    { name: 'Лошадь 3D', en: 'horse animal gallop', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/Horse.glb', source: 'GitHub 3D' },
    { name: 'Солдат 3D', en: 'soldier human character military', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/Soldier.glb', source: 'GitHub 3D' },
    { name: 'Ионный двигатель (Космос)', en: 'engine space sci-fi thruster turbine', url: 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/models/gltf/PrimaryIonDrive.glb', source: 'GitHub 3D' }
  ];

  let khronosCache = null;
  let nasaCache = null;
  let localCatalogCache = null;

  async function fetchWithTimeout(url, ms = 7500) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      return r;
    } catch (e) {
      clearTimeout(t);
      throw e;
    }
  }

  // Зеркала для raw.githubusercontent.com: сначала jsDelivr (работает в РФ), затем оригинал
  function mirrorCandidates(url) {
    if (!url.startsWith('https://raw.githubusercontent.com/')) return [url];
    const rest = url.slice('https://raw.githubusercontent.com/'.length);
    const parts = rest.split('/');
    if (parts.length < 4) return [url];
    const [user, repo, ref, ...pathParts] = parts;
    const mirror = `https://cdn.jsdelivr.net/gh/${user}/${repo}@${ref}/${pathParts.join('/')}`;
    return [mirror, url];
  }

  async function fetchWithFallback(url, timeoutMs = 20000, responseType = 'arrayBuffer') {
    let lastErr;
    for (const candidate of mirrorCandidates(url)) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const resp = await fetch(candidate, { signal: ctrl.signal });
        clearTimeout(t);
        if (!resp.ok) { lastErr = new Error(`HTTP ${resp.status}`); continue; }
        if (responseType === 'json') return await resp.json();
        if (responseType === 'text') return await resp.text();
        return await resp.arrayBuffer();
      } catch (e) {
        clearTimeout(t);
        lastErr = e;
      }
    }
    throw lastErr || new Error('Нет связи');
  }

  function mapLocalModels(models) {
    return (Array.isArray(models) ? models : []).filter(m => m && m.file).map(m => ({
      name: m.name || m.file,
      en: `${m.name || ''} ${m.en || ''} ${m.category || ''}`.toLowerCase(),
      category: m.category || '',
      url: './' + String(m.file).replace(/^\.?\//, ''),
      thumb: m.thumb ? './' + String(m.thumb).replace(/^\.?\//, '') : '',
      format: 'glb',
      source: m.source || 'Офлайн-набор',
      local: true,
      credit: m.credit || ''
    }));
  }

  let localCatalogInflight = null;
  async function loadLocalCatalog() {
    if (localCatalogCache) return localCatalogCache;
    if (localCatalogInflight) return localCatalogInflight;
    localCatalogInflight = (async () => {
      try {
        const r = await fetchWithTimeout('./local_models.json', 6000);
        if (r.ok) {
          const data = await r.json();
          if (Array.isArray(data.models) && data.models.length) {
            localCatalogCache = mapLocalModels(data.models);
            return localCatalogCache;
          }
        }
      } catch (e) {}
      localCatalogCache = mapLocalModels(LOCAL_MODELS_FALLBACK);
      return localCatalogCache;
    })();
    try { return await localCatalogInflight; } finally { localCatalogInflight = null; }
  }

  // Перевод запроса с русского на английский (Словарь -> MyMemory API)
  async function translateToEnglish(rawText) {
    const clean = (rawText || '').trim().toLowerCase();
    if (!clean) return '';
    if (!/[а-яё]/i.test(clean)) return clean;

    // 1. Быстрый офлайн-словарь по словам
    const words = clean.replace(/[^а-яёa-z0-9\s-]/gi, ' ').split(/\s+/).filter(Boolean);
    const dictHits = [];
    words.forEach(w => {
      if (RU_EN_DICT[w]) dictHits.push(RU_EN_DICT[w]);
      else {
        for (const [ru, en] of Object.entries(RU_EN_DICT)) {
          if (w.length >= 4 && (w.startsWith(ru.slice(0, 4)) || ru.startsWith(w))) {
            dictHits.push(en);
            break;
          }
        }
      }
    });
    if (dictHits.length > 0) return [...new Set(dictHits)].join(' ');

    // 2. Бесплатный онлайн-переводчик MyMemory (без ключа, CORS открыт)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return clean;
    try {
      const resp = await fetchWithTimeout(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=ru|en`, 2500);
      if (resp.ok) {
        const data = await resp.json();
        const tr = (data?.responseData?.translatedText || '').trim().toLowerCase();
        if (tr && !tr.includes('mymemory warning')) return tr.replace(/[^a-z0-9\s-]/gi, ' ').trim();
      }
    } catch (e) {}

    return clean;
  }
    // База 1: Khronos glTF Sample Assets (официальный GitHub каталог PBR .GLB)
  async function loadKhronosIndex() {
    if (khronosCache) return khronosCache;
    try {
      const saved = JSON.parse(localStorage.getItem('khronos_idx_v1') || 'null');
      if (saved && Date.now() - saved.ts < 86400000 * 3) { khronosCache = saved.list; return khronosCache; }
    } catch (e) {}
    try {
      const arr = await fetchWithFallback('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/model-index.json', 5500, 'json');
      if (!Array.isArray(arr)) return [];
      const list = [];
      arr.forEach(m => {
        const glbName = m?.variants?.['glTF-Binary'];
        if (!glbName) return;
        const base = `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${encodeURIComponent(m.name)}`;
        list.push({
          name: m.label || m.name,
          en: `${m.name} ${m.label || ''} ${(m.tags || []).join(' ')}`.toLowerCase(),
          url: `${base}/glTF-Binary/${encodeURIComponent(glbName)}`,
          thumb: m.screenshot ? `${base}/${m.screenshot}` : '',
          format: 'glb',
          source: 'Khronos PBR'
        });
      });
      khronosCache = list;
      try { localStorage.setItem('khronos_idx_v1', JSON.stringify({ ts: Date.now(), list })); } catch (e) {}
      return list;
    } catch (e) { return []; }
  }

  // База 2: NASA 3D Resources (350+ бесплатных .GLB на GitHub)
  async function loadNasaIndex() {
    if (nasaCache) return nasaCache;
    try {
      const saved = JSON.parse(localStorage.getItem('nasa_idx_v1') || 'null');
      if (saved && Date.now() - saved.ts < 86400000 * 5) { nasaCache = saved.list; return nasaCache; }
    } catch (e) {}
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      nasaCache = NASA_CURATED_GLB;
      return nasaCache;
    }
    try {
      // api.github.com в РФ часто недоступен — короткий таймаут и резервный список NASA
      const r = await fetchWithTimeout('https://api.github.com/repos/nasa/NASA-3D-Resources/git/trees/master?recursive=1', 4000);
      if (!r.ok) { nasaCache = NASA_CURATED_GLB; return nasaCache; }
      const data = await r.json();
      const list = (data.tree || [])
        .filter(f => f.type === 'blob' && /\.glb$/i.test(f.path) && (!f.size || f.size < 16 * 1024 * 1024))
        .map(f => {
          const fname = f.path.split('/').pop().replace(/\.glb$/i, '').replace(/[_-]+/g, ' ');
          const encPath = f.path.split('/').map(encodeURIComponent).join('/');
          return {
            name: fname,
            en: `${fname} ${f.path} space nasa`.toLowerCase(),
            url: `https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/${encPath}`,
            thumb: '',
            format: 'glb',
            source: 'NASA 3D'
          };
        });
      if (!list.length) { nasaCache = NASA_CURATED_GLB; return nasaCache; }
      nasaCache = list;
      try { localStorage.setItem('nasa_idx_v1', JSON.stringify({ ts: Date.now(), list })); } catch (e) {}
      return list;
    } catch (e) { nasaCache = NASA_CURATED_GLB; return nasaCache; }
  }

  // База 3: Wikimedia Commons (тысячи бесплатных .STL файлов с превью!)
  async function searchWikimediaSTL(enQuery) {
    if (!enQuery) return [];
    try {
      const q = `${enQuery} .stl`;
      const api = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=10&prop=imageinfo&iiprop=url|size&iiurlwidth=220&format=json&origin=*`;
      const r = await fetchWithTimeout(api, 5000);
      if (!r.ok) return [];
      const data = await r.json();
      const pages = Object.values(data?.query?.pages || {});
      return pages
        .filter(p => {
          const info = p?.imageinfo?.[0];
          return info && /\.stl$/i.test(info.url || '') && (info.size || 0) < 14 * 1024 * 1024;
        })
        .map(p => {
          const info = p.imageinfo[0];
          const cleanName = (p.title || '').replace(/^File:/i, '').replace(/\.stl$/i, '').replace(/[_-]+/g, ' ');
          return {
            name: cleanName.slice(0, 36),
            en: cleanName.toLowerCase(),
            url: info.url,
            thumb: info.thumburl || '',
            format: 'stl',
            source: 'Wikimedia STL'
          };
        });
    } catch (e) { return []; }
  }

  function matchScore(haystack, tokens) {
    let score = 0;
    const h = (haystack || '').toLowerCase();
    tokens.forEach(tok => {
      if (tok.length < 2) return;
      if (h.includes(tok)) score += 3;
      else if (tok.length >= 4 && h.includes(tok.slice(0, 4))) score += 1;
    });
    return score;
  }

  // Главный мультипоиск по всем базам сразу
  async function searchAllDatabases(queryText) {
    const raw = (queryText || '').trim();
    if (!raw) return { translated: '', items: [] };

    const enQuery = await translateToEnglish(raw);
    const tokens = [...new Set(`${raw.toLowerCase()} ${enQuery}`.split(/\s+/).filter(w => w.length >= 2))];
    const results = [];

    // 1. Локальный конструктор (мгновенно)
    // Для КАМАЗ К5 / 54901 параметрическую заглушку не показываем — вместо неё
    // ниже подставляется полноценная офлайн-модель из /models.
    const wantsKamazK5 = /54901/.test(raw.toLowerCase()) ||
      (/(камаз|kamaz)/i.test(raw) && /(к5|k5)/i.test(raw));
    if (typeof generateLocalParametricBlueprint === 'function' && !wantsKamazK5) {
      const localBp = generateLocalParametricBlueprint(raw, window.APP_STATE?.artStyle || 'realistic');
      if (localBp) {
        results.push({
          id: 'loc_' + Date.now(),
          name: localBp.objectName,
          source: 'Своя база (Офлайн)',
          format: 'blueprint',
          blueprint: localBp,
          thumb: '',
          score: 100
        });
      }
    }

    // 2. Локальный офлайн-набор /models (CC0/CC-BY) — работает без VPN
    const [localRes, khrRes, nasaRes, wikiRes] = await Promise.allSettled([
      loadLocalCatalog(),
      loadKhronosIndex(),
      loadNasaIndex(),
      searchWikimediaSTL(enQuery)
    ]);

    if (localRes.status === 'fulfilled') {
      localRes.value.forEach((m, i) => {
        const sc = matchScore(`${m.name} ${m.en} ${m.category}`, tokens);
        if (sc > 0) {
          const isKamazK5 = /kamaz-k5-54901/i.test(m.url || '');
          results.push({ ...m, id: 'pack_' + i, score: isKamazK5 ? Math.max(sc + 30, 140) : sc + 30 });
        }
      });
    }

    // 3. Резервный каталог Three.js GLB (с зеркалом jsDelivr)
    THREE_CURATED_GLB.forEach((m, i) => {
      const sc = matchScore(`${m.name} ${m.en}`, tokens);
      if (sc > 0) results.push({ ...m, id: 't3_' + i, format: 'glb', score: sc + 10 });
    });

    if (khrRes.status === 'fulfilled') {
      khrRes.value.forEach((m, i) => {
        const sc = matchScore(m.en, tokens);
        if (sc > 0) results.push({ ...m, id: 'khr_' + i, score: sc + 8 });
      });
    }
    if (nasaRes.status === 'fulfilled') {
      nasaRes.value.forEach((m, i) => {
        const sc = matchScore(m.en, tokens);
        if (sc > 0) results.push({ ...m, id: 'nasa_' + i, score: sc + 6 });
      });
    }
    if (wikiRes.status === 'fulfilled') {
      wikiRes.value.forEach((m, i) => {
        results.push({ ...m, id: 'wiki_' + i, score: 5 });
      });
    }

    results.sort((a, b) => (b.score || 0) - (a.score || 0));
    return { translated: enQuery, items: results.slice(0, 24) };
  }
    // Загрузка выбранной модели (.GLB / .STL / Blueprint) прямо на сцену
  async function loadSearchItem(item) {
    if (!item) return;
    if (typeof setRenderMode === 'function' && window.APP_STATE?.renderMode === 'photo') {
      setRenderMode('pbr');
    }

    if (item.format === 'blueprint' && item.blueprint) {
      pushUndoState();
      build3DModelFromBlueprint(item.blueprint, false);
      saveCurrentToSessionLibrary('База');
      if (window.innerWidth < 960) setMobileTab('viewport');
      showToast(`Загружено: ${item.name}`, 'success');
      return true;
    }

    if (window.innerWidth < 960) setMobileTab('viewport');
    setLoadingUI(true, `Загрузка из ${item.source}`, `Скачиваем 3D-файл «${item.name}»...`, 42);

    try {
      const buf = await fetchWithFallback(item.url, 22000);
      if (!buf || buf.byteLength === 0) throw new Error('Пустой файл модели');
      setLoadingUI(true, 'Сборка 3D-сцены', 'Обрабатываем геометрию и материалы...', 78);

      if (item.format === 'stl') {
        const positions = parseSTLBuffer(buf);
        if (!positions || positions.length < 9) throw new Error('Пустой STL файл');
        const geoId = 'ext_stl_' + Date.now();
        SCANNED_MESH_STORE[geoId] = { positions, normals: null, colors: null, indices: null };
        const bp = {
          objectName: item.name,
          category: item.source,
          analysisNotes: `Загружено напрямую из ${item.source}. Можно красить, вращать и сохранять в .GLB/.STL.`,
          animationStyle: 'turntable',
          recommendedLighting: 'studio',
          parts: [{
            name: item.name, type: 'scannedMesh', scannedGeoId: geoId,
            position: { x: 0, y: 0, z: 0 }, rotation: { x: -90, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
            color: '#cbd5e1', materialTexture: 'smooth', roughness: 0.34, metalness: 0.35, animationRole: 'static'
          }]
        };
        pushUndoState();
        build3DModelFromBlueprint(bp, false);
        saveCurrentToSessionLibrary('STL База');
        showToast(`Открыта 3D-модель «${item.name}»!`, 'success');
      } else if (item.format === 'glb') {
        if (!THREE.GLTFLoader) throw new Error('Не загружен GLTFLoader.js');
        await new Promise((resolve, reject) => {
          new THREE.GLTFLoader().parse(buf, '', (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            const parts = [];
            let idx = 0;
            gltf.scene.traverse(obj => {
              if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
              const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
              const record = buildScannedMeshRecord(obj.geometry, mat, obj.matrixWorld);
              if (!record) return;
              const geoId = `ext_glb_${Date.now()}_${idx++}`;
              SCANNED_MESH_STORE[geoId] = record;
              parts.push({
                name: obj.name || `Деталь ${idx}`, type: 'scannedMesh', scannedGeoId: geoId,
                position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
                color: record.material?.colorHex || '#cbd5e1', materialTexture: 'smooth',
                roughness: typeof record.material?.roughness === 'number' ? record.material.roughness : 0.38,
                metalness: typeof record.material?.metalness === 'number' ? record.material.metalness : 0.25,
                opacity: typeof record.material?.opacity === 'number' ? record.material.opacity : 1.0,
                animationRole: 'static'
              });
            });
            if (!parts.length) return reject(new Error('В .GLB нет геометрии'));
            const textured = parts.some(p => SCANNED_MESH_STORE[p.scannedGeoId]?.hasTexture);
            const bp = {
              objectName: item.name,
              category: item.source,
              analysisNotes: `Загружено напрямую из ${item.source} (${parts.length} дет.${textured ? ', с текстурами' : ''}).`,
              animationStyle: 'turntable',
              recommendedLighting: 'studio',
              parts
            };
            pushUndoState();
            build3DModelFromBlueprint(bp, false);
            saveCurrentToSessionLibrary(item.source.split(' ')[0]);
            showToast(`Загружена модель «${item.name}»!`, 'success');
            resolve();
          }, () => reject(new Error('Ошибка разбора .GLB')));
        });
      }
      return true;
    } catch (err) {
      console.error(err);
      showToast('Не удалось загрузить модель: ' + (err.message || 'нет связи'), 'error');
      return false;
    } finally {
      setLoadingUI(false);
    }
  }

  // Отрисовка найденных карточек в указанный контейнер
  function renderSearchResults(containerEl, statusEl, data, rawQuery) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    if (statusEl) {
      if (data.translated && data.translated !== rawQuery.toLowerCase()) {
        statusEl.textContent = `🌍 Запрос: «${rawQuery}» → «${data.translated}» • Найдено: ${data.items.length} (локальный набор — без VPN)`;
      } else {
        const localCount = data.items.filter(i => i.local || i.format === 'blueprint').length;
        statusEl.textContent = `🔍 Найдено: ${data.items.length}${localCount ? ` • офлайн-моделей: ${localCount}` : ''}`;
      }
    }

    if (!data.items.length) {
      containerEl.innerHTML = `<div style="grid-column:1/-1;padding:10px;text-align:center;font-size:11px;color:var(--muted);">В открытых базах по «${rawQuery}» ничего не нашлось. Попробуй другое слово или ИИ-Мост 🤖.</div>`;
      return;
    }

    data.items.forEach(item => {
      const card = document.createElement('button');
      card.className = 'lib-card';
      card.style.textAlign = 'left';
      card.onclick = () => loadSearchItem(item);
      const previewHtml = item.thumb
        ? `<img src="${item.thumb}" alt="" loading="lazy" onerror="this.style.display='none'" />`
        : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:26px;background:linear-gradient(135deg,#0f172a,#1e1b4b);">${item.format === 'stl' ? '🖨️' : item.source.includes('NASA') ? '🚀' : item.local ? '📦' : '🧊'}</div>`;
      card.innerHTML = `
        <div class="lib-thumb">
          ${previewHtml}
          <span class="lib-tag">${item.source}</span>
        </div>
        <div class="lib-info">
          <p class="lib-name">${item.name}</p>
          <p class="lib-sub">Формат: .${(item.format || '3d').toUpperCase()}${item.local ? ' • без VPN' : ''}</p>
        </div>`;
      containerEl.appendChild(card);
    });
  }

  window.SEARCH_HUB = {
    translateToEnglish,
    searchAllDatabases,
    loadSearchItem,
    loadLocalCatalog,
    renderSearchResults
  };
})();
            
