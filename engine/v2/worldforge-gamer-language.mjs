// Deterministic gamer-language understanding for WorldForge.
// This layer resolves words to concepts; it never creates geometry by itself.
export const WORLDFORGE_LANGUAGE_SCHEMA = "solo.worldforge.language/v1";

export function normalizeGamerText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("ru-RU")
    .replace(/[ё]/g, "е")
    .replace(/[—–-]/g, " ")
    .replace(/[^\p{L}\p{N}\s.]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CONCEPTS = [
  { id: "weapon.ak", type: "weapon", label: "Автомат семейства AK", aliases: ["калаш", "калашников", "ак", "ak", "ak 47", "ak 74", "ак 47", "ак 74", "автомат калашникова"], family: "firearm" },
  { id: "weapon.m4", type: "weapon", label: "Автомат семейства M4", aliases: ["эмка", "мка", "м4", "m4", "m4a1"], family: "firearm" },
  { id: "weapon.awp", type: "weapon", label: "Снайперская винтовка AWP", aliases: ["авик", "авп", "авпшка", "awp", "снайперка"], family: "firearm" },
  { id: "weapon.desert-eagle", type: "weapon", label: "Пистолет Desert Eagle", aliases: ["дигл", "дегл", "дезерт игл", "desert eagle"], family: "firearm" },
  { id: "weapon.glock", type: "weapon", label: "Пистолет Glock", aliases: ["глок", "glock"], family: "firearm" },
  { id: "weapon.mp5", type: "weapon", label: "Пистолет-пулемёт MP5", aliases: ["мп5", "эмпять", "mp5"], family: "firearm" },
  { id: "weapon.tec9", type: "weapon", label: "Пистолет TEC-9", aliases: ["тек9", "тек 9", "tec9", "tec 9"], family: "firearm" },
  { id: "weapon.p90", type: "weapon", label: "Пистолет-пулемёт P90", aliases: ["п90", "пи90", "p90"], family: "firearm" },
  { id: "weapon.shotgun", type: "weapon", label: "Дробовик", aliases: ["дробовик", "помпа", "шотган", "shotgun"], family: "firearm" },
  { id: "weapon.pistol", type: "weapon", label: "Пистолет", aliases: ["пистолет", "пистоль", "ган", "gun"], family: "firearm" },
  { id: "weapon.magazine", type: "weapon-part", label: "Магазин оружия", aliases: ["магазин", "обойма", "рожок", "mag", "magazine"], parent: "weapon" },
  { id: "weapon.barrel", type: "weapon-part", label: "Ствол", aliases: ["ствол", "ствольная часть", "barrel"], parent: "weapon" },
  { id: "weapon.stock", type: "weapon-part", label: "Приклад", aliases: ["приклад", "stock"], parent: "weapon" },
  { id: "weapon.handguard", type: "weapon-part", label: "Цевьё", aliases: ["цевье", "цевьё", "handguard"], parent: "weapon" },
  { id: "weapon.sight", type: "weapon-part", label: "Прицел", aliases: ["прицел", "оптика", "коллиматор", "scope", "sight"], parent: "weapon" },
  { id: "weapon.grip", type: "weapon-part", label: "Рукоятка", aliases: ["рукоятка", "пистолетная рукоять", "grip"], parent: "weapon" },
  { id: "gear.helmet", type: "equipment", label: "Шлем", aliases: ["шлем", "каска", "helmet"] },
  { id: "gear.armor", type: "equipment", label: "Бронежилет", aliases: ["броня", "бронежилет", "жилет", "armor", "vest"] },
  { id: "gear.backpack", type: "equipment", label: "Рюкзак", aliases: ["рюкзак", "ранец", "backpack"] },
  { id: "item.medkit", type: "item", label: "Аптечка", aliases: ["аптечка", "медкит", "хилка", "medkit"] },
  { id: "item.grenade", type: "item", label: "Граната", aliases: ["граната", "фрага", "флешка", "смок", "grenade", "flashbang", "smoke"] },
  { id: "item.ammo", type: "item", label: "Боеприпасы", aliases: ["патроны", "пули", "боеприпасы", "аммо", "ammo"] },
  { id: "prop.crate", type: "prop", label: "Ящик", aliases: ["ящик", "ларь", "кейс", "crate", "box"] },
  { id: "prop.barrel", type: "prop", label: "Бочка", aliases: ["бочка", "barrel"] },
  { id: "prop.container", type: "prop", label: "Контейнер", aliases: ["контейнер", "морской контейнер", "container"] },
  { id: "prop.barricade", type: "prop", label: "Баррикада", aliases: ["баррикада", "заграждение", "barricade"] },
  { id: "architecture.door", type: "architecture", label: "Дверь", aliases: ["дверь", "дверца", "door"] },
  { id: "architecture.window", type: "architecture", label: "Окно", aliases: ["окно", "window"] },
  { id: "architecture.stairs", type: "architecture", label: "Лестница", aliases: ["лестница", "ступени", "stairs"] },
  { id: "vehicle.car", type: "vehicle", label: "Автомобиль", aliases: ["тачка", "машина", "автомобиль", "car"] },
  { id: "vehicle.truck", type: "vehicle", label: "Грузовик", aliases: ["грузовик", "фура", "truck"] },

  { id: "architecture.library", type: "building", label: "Библиотека", aliases: ["библиотека", "library"] },
  { id: "architecture.reading-hall", type: "room", label: "Читальный зал", aliases: ["читальный зал", "читальным залом", "зал для чтения", "reading hall", "reading room"] },
  { id: "architecture.bookcase", type: "furniture", label: "Книжный стеллаж", aliases: ["стеллаж", "книжный шкаф", "книжные полки", "полки с книгами", "bookcase", "bookshelf"] },
  { id: "architecture.books", type: "prop", label: "Книги", aliases: ["книги", "книга", "тома", "books", "book"] },
  { id: "architecture.table", type: "furniture", label: "Стол", aliases: ["стол", "столы", "письменный стол", "table", "desk"] },
  { id: "furniture.stool", type: "furniture", label: "Табурет", aliases: ["табурет", "табуретка", "табуреты", "табуретку", "табуретом", "stool", "wooden stool", "workshop stool"] },
  { id: "architecture.chair", type: "furniture", label: "Стул", aliases: ["стул", "стулья", "кресло", "chair", "armchair"] },
  { id: "architecture.lamp", type: "prop", label: "Светильник", aliases: ["лампа", "светильник", "люстра", "бра", "lamp", "light fixture"] },
  { id: "architecture.room", type: "room", label: "Помещение", aliases: ["комната", "помещение", "интерьер", "room", "interior"] },
  { id: "architecture.wall", type: "building-part", label: "Стена", aliases: ["стена", "стены", "перегородка", "wall"] },
  { id: "architecture.floor", type: "building-part", label: "Пол", aliases: ["пол", "покрытие пола", "floor"] },
  { id: "architecture.ceiling", type: "building-part", label: "Потолок", aliases: ["потолок", "потолки", "ceiling"] },
  { id: "architecture.house", type: "building", label: "Дом", aliases: ["дом", "дома", "жилой дом", "house", "home"] },
  { id: "architecture.single-storey-building", type: "building", label: "Одноэтажное здание", aliases: ["одноэтажное здание", "одноэтажные здания", "одноэтажными зданиями", "одноэтажный дом", "одноэтажные дома", "одноэтажными домами", "здание в один этаж", "single storey building", "single story building"] },
  { id: "environment.residential-courtyard", type: "environment", label: "Жилой двор", aliases: ["двор", "жилой двор", "внутренний двор", "дворик", "residential courtyard", "courtyard"] },
  { id: "environment.path", type: "environment-prop", label: "Дорожка", aliases: ["дорожка", "тропинка", "пешеходная дорожка", "path", "walkway"] },
  { id: "environment.sidewalk", type: "environment-prop", label: "Тротуар", aliases: ["тротуар", "тротуары", "sidewalk", "pavement"] },
  { id: "environment.road", type: "environment-prop", label: "Дорога", aliases: ["дорога", "проезжая часть", "road", "street"] },
  { id: "environment.lawn", type: "environment-prop", label: "Газон", aliases: ["газон", "лужайка", "трава", "lawn", "grass"] },
  { id: "environment.tree", type: "environment-prop", label: "Дерево", aliases: ["дерево", "деревья", "деревьями", "деревце", "tree", "trees"] },
  { id: "environment.bush", type: "environment-prop", label: "Куст", aliases: ["куст", "кусты", "bush", "shrub"] },
  { id: "environment.bench", type: "environment-prop", label: "Скамейка", aliases: ["скамейка", "лавочка", "лавки", "bench"] },
  { id: "environment.playground", type: "environment-prop", label: "Детская площадка", aliases: ["детская площадка", "игровая площадка", "площадка для детей", "playground"] },
  { id: "environment.fence", type: "environment-prop", label: "Ограда", aliases: ["забор", "ограда", "изгородь", "fence"] },
  { id: "environment.streetlight", type: "environment-prop", label: "Уличный фонарь", aliases: ["фонарь", "уличный фонарь", "столб освещения", "streetlight", "lamp post"] },
  { id: "environment.bin", type: "environment-prop", label: "Мусорная урна", aliases: ["урна", "мусорная урна", "мусорка", "trash bin", "bin"] },
  { id: "environment.square", type: "environment", label: "Площадь", aliases: ["площадь", "центральная площадь", "square", "town square"] },
  { id: "environment.village", type: "environment", label: "Деревня", aliases: ["деревня", "деревню", "поселение", "село", "village", "settlement"] },
  { id: "architecture.tavern", type: "building", label: "Таверна", aliases: ["таверна", "трактир", "корчма", "tavern", "inn"] },
  { id: "architecture.smithy", type: "building", label: "Кузница", aliases: ["кузница", "кузня", "smithy", "blacksmith"] },
  { id: "environment.well", type: "environment-prop", label: "Колодец", aliases: ["колодец", "well"] },
  { id: "environment.bridge", type: "environment-prop", label: "Мост", aliases: ["мост", "bridge"] },
  { id: "environment.river", type: "environment", label: "Река", aliases: ["река", "речка", "ручей", "river", "stream"] },
  { id: "environment.forest", type: "environment", label: "Лес", aliases: ["лес", "лесок", "forest", "woods"] },
  { id: "environment.cave", type: "environment", label: "Пещера", aliases: ["пещера", "грот", "cave"] },
  { id: "architecture.castle", type: "building", label: "Замок", aliases: ["замок", "крепость", "castle", "fortress"] }
];

const DESCRIPTORS = [
  { id: "condition.worn", label: "изношенный", aliases: ["старый", "потертый", "потёртый", "изношенный", "обшарпанный", "worn", "old"] },
  { id: "condition.damaged", label: "повреждённый", aliases: ["сломанный", "разбитый", "поврежденный", "повреждённый", "damaged", "broken"] },
  { id: "condition.rusted", label: "ржавый", aliases: ["ржавый", "ржавчина", "rusty", "rust"] },
  { id: "condition.clean", label: "чистый", aliases: ["новый", "чистый", "целый", "clean", "new"] },
  { id: "material.wood", label: "дерево", aliases: ["деревянный", "дерево", "wood", "wooden"] },
  { id: "material.metal", label: "металл", aliases: ["металлический", "металл", "стальной", "steel", "metal"] },
  { id: "material.plastic", label: "пластик", aliases: ["пластиковый", "пластик", "plastic"] },
  { id: "material.concrete", label: "бетон", aliases: ["бетонный", "бетон", "concrete"] },
  { id: "shape.round", label: "круглый", aliases: ["круглый", "округлый", "round"] },
  { id: "shape.long", label: "длинный", aliases: ["длинный", "удлиненный", "удлинённый", "long"] },
  { id: "shape.large", label: "большой", aliases: ["большой", "огромный", "крупный", "large", "big"] },
  { id: "shape.small", label: "маленький", aliases: ["маленький", "небольшой", "small"] },
  { id: "style.military", label: "военный", aliases: ["военный", "армейский", "тактический", "military", "tactical"] }
];

const russianStem = token => token.replace(/(?:ого|его|ому|ему|ыми|ими|ами|ями|ах|ях|ов|ев|ый|ий|ая|яя|ое|ее|ые|ие|ую|юю|ым|им|ой|ей|ом|ем|ых|их|ам|ям|ью|у|а|ы|и|е|о|я|ю|ь)$/u, "");
const tokenMatches = (token, aliasToken) => {
  if (token === aliasToken) return true;
  if (!/[а-я]/u.test(aliasToken) || aliasToken.length < 4) return false;
  const stem = russianStem(aliasToken);
  return stem.length >= 3 && russianStem(token) === stem;
};
const phraseMatch = (text, alias) => {
  const words = text.split(" ").filter(Boolean);
  const target = normalizeGamerText(alias).split(" ").filter(Boolean);
  if (!target.length) return false;
  for (let start = 0; start <= words.length - target.length; start++) {
    if (target.every((word, index) => tokenMatches(words[start + index], word))) return true;
  }
  return false;
};
const hasAny = (text, words) => words.some(word => phraseMatch(text, word));

const SCENE_TYPES = [
  { id: "scene.library", label: "Библиотека", aliases: ["библиотека", "читальный зал", "library", "reading room"], scope: "interior" },
  { id: "scene.residential-courtyard", label: "Жилой двор", aliases: ["жилой двор", "дворик", "двор", "residential courtyard", "courtyard"], scope: "outdoor" },
  { id: "scene.rpg-village", label: "Фэнтезийная деревня", aliases: ["деревня", "деревню", "средневековая деревня", "средневековую деревню", "фэнтези деревня", "фэнтези деревню", "rpg village", "fantasy village", "medieval village"], scope: "outdoor" },
  { id: "scene.interior", label: "Интерьер помещения", aliases: ["комната", "помещение", "интерьер", "interior", "room"], scope: "interior" }
];
const RELATIONS = [
  { id: "inside", aliases: ["внутри", "внутри здания", "внутри комнаты", "inside", "within"] },
  { id: "near", aliases: ["рядом с", "возле", "около", "недалеко от", "у", "near", "next to"] },
  { id: "along", aliases: ["вдоль", "по линии", "along"] },
  { id: "in-front-of", aliases: ["перед", "перед домом", "перед зданием", "in front of"] },
  { id: "behind", aliases: ["за", "позади", "behind"] },
  { id: "beside", aliases: ["сбоку от", "по бокам", "beside"] },
  { id: "opposite", aliases: ["напротив", "по другую сторону", "opposite", "across from"] },
  { id: "surrounded-by", aliases: ["окружен", "окружена", "окружено", "вокруг", "surrounded by"] },
  { id: "connected-to", aliases: ["соединен с", "соединена с", "соединено с", "соединяет", "connected to", "connects to"] },
  { id: "above", aliases: ["над", "сверху", "above", "over"] },
  { id: "below", aliases: ["под", "снизу", "below", "under"] }
];
function inferSceneType(text) {
  const match = SCENE_TYPES
    .map(scene => ({ scene, aliases: scene.aliases.filter(alias => phraseMatch(text, alias)) }))
    .filter(item => item.aliases.length)
    .sort((a, b) => Math.max(...b.aliases.map(x => x.length)) - Math.max(...a.aliases.map(x => x.length)))[0];
  return match?.scene ?? null;
}
function inferSceneComposition(scene, objects, text) {
  if (!scene) return null;
  const ids = new Set(objects.map(item => item.id));
  const has = id => ids.has(id);
  const rootConcept = scene.id === "scene.library" ? "architecture.library"
    : scene.id === "scene.residential-courtyard" ? "environment.residential-courtyard"
    : scene.id === "scene.rpg-village" ? "environment.village" : null;
  const components = objects
    .filter(item => item.id !== rootConcept)
    .map(item => ({ conceptId: item.id, role: "explicit-object", inferred: false, reason: "explicit-user-description" }));
  const add = (id, role, reason) => components.push({ conceptId: id, role, inferred: true, reason });
  if (scene.id === "scene.library") {
    if (!has("architecture.reading-hall")) add("architecture.reading-hall", "primary-space", "library-default");
    for (const [id, role] of [
      ["architecture.bookcase", "storage"], ["architecture.books", "content"],
      ["architecture.table", "reading-workspace"], ["architecture.chair", "seating"],
      ["architecture.lamp", "task-lighting"], ["architecture.window", "daylight"],
      ["architecture.wall", "enclosure"], ["architecture.floor", "walkable-surface"],
      ["architecture.ceiling", "enclosure"]
    ]) if (!has(id)) add(id, role, "library-default");
  } else if (scene.id === "scene.residential-courtyard") {
    if (!has("architecture.single-storey-building") && !has("architecture.house")) add("architecture.single-storey-building", "surrounding-housing", "courtyard-default");
    for (const [id, role] of [
      ["environment.path", "pedestrian-circulation"], ["environment.lawn", "green-space"],
      ["environment.tree", "shade"], ["environment.bench", "resting"],
      ["environment.streetlight", "night-lighting"], ["environment.bin", "maintenance"],
      ["environment.fence", "boundary"]
    ]) if (!has(id)) add(id, role, "courtyard-default");
    if (hasAny(text, ["одноэтажный", "одноэтажные", "one storey", "one story"])) {
      components.push({ conceptId: "constraint.storeys", role: "building-height", inferred: true, value: 1, reason: "explicit-user-constraint" });
    }
  } else if (scene.id === "scene.rpg-village") {
    for (const [id, role] of [
      ["architecture.house", "housing"], ["environment.square", "social-center"],
      ["architecture.tavern", "social-building"], ["architecture.smithy", "craft-building"],
      ["environment.path", "circulation"]
    ]) if (!has(id)) add(id, role, "rpg-village-default");
  }
  return { id: scene.id, label: scene.label, scope: scene.scope, components, geometryPlanGenerated: false };
}
function findAllPhraseSpans(text, alias) {
  const words = text.split(" ");
  const offsets = [];
  let cursor = 0;
  for (const word of words) { offsets.push(cursor); cursor += word.length + 1; }
  const target = normalizeGamerText(alias).split(" ").filter(Boolean);
  const spans = [];
  for (let start = 0; start <= words.length - target.length; start++) {
    if (target.every((word, index) => tokenMatches(words[start + index], word))) {
      spans.push({ start: offsets[start], end: offsets[start + target.length - 1] + words[start + target.length - 1].length });
    }
  }
  return spans;
}
function findPhraseSpan(text, alias) {
  return findAllPhraseSpans(text, alias)[0] || null;
}
function extractRelations(text, objects) {
  const mentions = objects.flatMap(object => object.matchedAliases
    .flatMap(alias => findAllPhraseSpans(text, alias).map(span => ({ conceptId: object.id, span }))));
  const relations = [];
  for (const relation of RELATIONS) {
    const candidates = relation.aliases.map(alias => ({ alias, span: findPhraseSpan(text, alias) }))
      .filter(item => item.span).sort((a,b) => (b.span.end-b.span.start)-(a.span.end-a.span.start));
    const cues = [];
    for (const candidate of candidates) {
      if (!cues.some(item => candidate.span.start < item.span.end && candidate.span.end > item.span.start)) cues.push(candidate);
    }
    for (const cue of cues) {
      const before = mentions.filter(item => item.span.end <= cue.span.start)
        .sort((a,b) => b.span.end - a.span.end)[0];
      const after = mentions.filter(item => item.span.start >= cue.span.end)
        .sort((a,b) => a.span.start - b.span.start)[0];
      relations.push({
        type: relation.id,
        conceptIds: [...new Set(objects.map(item => item.id))],
        evidence: cue.alias,
        sourceConceptId: before?.conceptId ?? null,
        targetConceptId: after?.conceptId ?? null,
        needsEntityBinding: !before || !after || before.conceptId === after.conceptId,
        _sourcePosition: cue.span.start
      });
    }
  }
  relations.sort((a,b)=>a._sourcePosition-b._sourcePosition);
  return relations.map(({_sourcePosition,...relation})=>relation);
}

function resolveAmbiguousMagazine(text) {
  const weaponContext = hasAny(text, ["патрон", "пуля", "оружие", "автомат", "калаш", "ak", "винтовка", "пистолет", "обойма", "рожок"]);
  const retailContext = hasAny(text, ["товар", "покупка", "касса", "витрина", "магазин оружия"]);
  if (weaponContext && !retailContext) return "weapon.magazine";
  if (retailContext && !weaponContext) return null;
  return "ambiguous";
}

export function getWorldForgeGamerVocabulary() {
  return {
    schema: WORLDFORGE_LANGUAGE_SCHEMA,
    concepts: CONCEPTS.map(({ id, type, label, aliases, parent }) => ({ id, type, label, aliases: [...aliases], ...(parent ? { parent } : {}) })),
    descriptors: DESCRIPTORS.map(item => ({ ...item, aliases: [...item.aliases] })),
    sceneTypes: SCENE_TYPES.map(item => ({ ...item, aliases: [...item.aliases] })),
    relations: RELATIONS.map(item => ({ ...item, aliases: [...item.aliases] }))
  };
}

export function interpretWorldForgeDescription(description, { domain = "game" } = {}) {
  const source = String(description ?? "").trim();
  const text = normalizeGamerText(source);
  if (!text) return { schema: WORLDFORGE_LANGUAGE_SCHEMA, status: "empty", source, objects: [], descriptors: [], unknownTerms: [] };

  const found = [];
  for (const concept of CONCEPTS) {
    const matchedAliases = concept.aliases.filter(alias => phraseMatch(text, normalizeGamerText(alias)));
    if (!matchedAliases.length) continue;
    if (concept.id === "weapon.magazine") {
      const decision = resolveAmbiguousMagazine(text);
      if (decision === "ambiguous") {
        found.push({ id: concept.id, type: concept.type, label: concept.label, matchedAliases, confidence: 0.45, ambiguity: ["weapon.magazine", "retail.shop"] });
      } else if (decision === concept.id) {
        found.push({ id: concept.id, type: concept.type, label: concept.label, matchedAliases, confidence: 0.96 });
      }
      continue;
    }
    found.push({ id: concept.id, type: concept.type, label: concept.label, matchedAliases, confidence: 0.96 });
  }

  const descriptors = DESCRIPTORS.flatMap(item => {
    const matchedAliases = item.aliases.filter(alias => phraseMatch(text, normalizeGamerText(alias)));
    return matchedAliases.length ? [{ id: item.id, label: item.label, matchedAliases, confidence: 0.96 }] : [];
  });

  // Longest aliases win over contained aliases, preventing "автомат калашникова"
  // from becoming two independent object mentions.
  const objects = found.filter(item => !found.some(other =>
    other !== item && other.matchedAliases.some(a => item.matchedAliases.some(b => b !== a && b.includes(a)))
  ));
  const knownSpans = [...CONCEPTS.flatMap(item => item.aliases), ...DESCRIPTORS.flatMap(item => item.aliases)]
    .filter(alias => phraseMatch(text, normalizeGamerText(alias)));
  const residual = text;
  const unknownTerms = residual.split(" ").filter(token =>
    token.length > 2 && !knownSpans.some(alias => normalizeGamerText(alias).split(" ").includes(token)) &&
    !["сделай", "создай", "смоделируй", "построй", "модель", "объект", "с", "для", "и", "на", "в", "из", "под", "над"].includes(token)
  );

  const ambiguous = objects.some(item => item.ambiguity);
  const sceneType = inferSceneType(text);
  const scene = inferSceneComposition(sceneType, objects, text);
  const relations = extractRelations(text, objects);
  return {
    schema: WORLDFORGE_LANGUAGE_SCHEMA,
    status: ambiguous ? "ambiguous" : objects.length ? "interpreted" : "unknown",
    source,
    domain,
    objects,
    descriptors,
    scene,
    relations,
    unknownTerms: [...new Set(unknownTerms)],
    requiresClarification: ambiguous
  };
}
