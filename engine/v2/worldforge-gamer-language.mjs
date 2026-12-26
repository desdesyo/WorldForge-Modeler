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
  { id: "vehicle.truck", type: "vehicle", label: "Грузовик", aliases: ["грузовик", "фура", "truck"] }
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

const russianStem = token => token.replace(/(?:ого|его|ому|ему|ыми|ими|ами|ями|ах|ях|ов|ев|ый|ий|ая|яя|ое|ее|ые|ие|ую|юю|ым|им|ой|ей|ом|ем|ых|их|ам|ям|у|а|ы|и|е|о)$/u, "");
const tokenMatches = (token, aliasToken) => {
  if (token === aliasToken) return true;
  if (!/[а-я]/u.test(aliasToken) || aliasToken.length < 4) return false;
  const stem = russianStem(aliasToken);
  return stem.length >= 3 && token.startsWith(stem) && token.length - stem.length <= 6;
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
    descriptors: DESCRIPTORS.map(item => ({ ...item, aliases: [...item.aliases] }))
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
  return {
    schema: WORLDFORGE_LANGUAGE_SCHEMA,
    status: ambiguous ? "ambiguous" : objects.length ? "interpreted" : "unknown",
    source,
    domain,
    objects,
    descriptors,
    unknownTerms: [...new Set(unknownTerms)],
    requiresClarification: ambiguous
  };
}
