const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

let scene = "profiles";

const camera = { x: 0, y: 0, zoom: 1 };
const keys = {};
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === "o" && scene === "gallery" && !fusionState) {
    fusionState = { step: 1, first: null };
  }
  if (k === "t" && (scene === "gallery" || scene === "fusion-result" || scene === "evolution-picker")) {
    fusionState = null;
    fusionResult = null;
    evolvingId = null;
    evolutionMode = null;
    gallerySelected = null;
    scene = "gallery";
  }
  if (k === "g" && scene !== "battle" && scene !== "move-editor") {
    fusionState = null;
    fusionResult = null;
    evolvingId = null;
    scene = "gallery";
  }
  if (scene === "createdex" && createdexSelected != null) {
    if (k === "arrowleft" || k === "arrowup") {
      const arr = loadSaves();
      if (arr.length > 0) {
        const idx = arr.findIndex((x) => x.id === createdexSelected);
        const ni = idx <= 0 ? arr.length - 1 : idx - 1;
        createdexSelected = arr[ni].id;
      }
    } else if (k === "arrowright" || k === "arrowdown") {
      const arr = loadSaves();
      if (arr.length > 0) {
        const idx = arr.findIndex((x) => x.id === createdexSelected);
        const ni = idx === -1 || idx >= arr.length - 1 ? 0 : idx + 1;
        createdexSelected = arr[ni].id;
      }
    }
  }
});
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener("wheel", (e) => {
  if (scene !== "play" && scene !== "create") return;
  const factor = e.deltaY > 0 ? 0.9 : 1.1;
  camera.zoom = Math.max(0.25, Math.min(3, camera.zoom * factor));
}, { passive: true });

function updateCamera() {
  if (scene !== "play" && scene !== "create") return;
  const speed = 6 / camera.zoom;
  if (keys["w"] || keys["arrowup"]) camera.y -= speed;
  if (keys["s"] || keys["arrowdown"]) camera.y += speed;
  if (keys["a"] || keys["arrowleft"]) camera.x -= speed;
  if (keys["d"] || keys["arrowright"]) camera.x += speed;
  if (keys["q"] || keys["-"]) camera.zoom = Math.max(0.25, camera.zoom - 0.02);
  if (keys["e"] || keys["="] || keys["+"]) camera.zoom = Math.min(3, camera.zoom + 0.02);
}

const GRID = 16;
const palette = [
  "#000000", "#333333", "#777777", "#ffffff",
  "#ff5a5a", "#aa2222", "#ffb05a", "#7a3d1a",
  "#ffe45a", "#5aff8a", "#2a7a3a", "#7fd8ff",
  "#5aa8ff", "#2a4a9a", "#d45aff", "#ff9ac5",
];
const PAL_SW = 36;
const PAL_GAP = 6;
const PAL_PER_ROW = 8;
const types = [
  { name: "Fogo", color: "#ff6b3d" },
  { name: "Água", color: "#4aa8ff" },
  { name: "Planta", color: "#4acb63" },
  { name: "Elétrico", color: "#f5d33a" },
  { name: "Terra", color: "#a97a4e" },
  { name: "Gelo", color: "#7fd8ff" },
  { name: "Sombra", color: "#7a4ab8" },
  { name: "Luz", color: "#ffe78a" },
];
const typeChart = [
  [0.5, 0.5, 2.0, 1.0, 0.5, 2.0, 1.0, 1.0],
  [2.0, 0.5, 0.5, 1.0, 2.0, 1.0, 1.0, 1.0],
  [0.5, 2.0, 0.5, 1.0, 2.0, 0.5, 1.0, 1.0],
  [1.0, 2.0, 0.5, 0.5, 0.5, 1.0, 1.0, 1.0],
  [2.0, 1.0, 0.5, 2.0, 1.0, 1.0, 1.0, 1.0],
  [0.5, 0.5, 2.0, 1.0, 2.0, 0.5, 1.0, 1.0],
  [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.5, 2.0],
  [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 2.0, 0.5],
];
function typeEffectiveness(moveType, defender) {
  if (moveType == null || moveType < 0 || !typeChart[moveType]) return 1;
  let m = typeChart[moveType][defender.type1] ?? 1;
  if (defender.type2 != null && defender.type2 !== -1) {
    m *= typeChart[moveType][defender.type2] ?? 1;
  }
  return m;
}
const rarities = [
  { name: "Comum", color: "#aaaaaa" },
  { name: "Raro", color: "#4aa8ff" },
  { name: "Épico", color: "#d45aff" },
  { name: "Lendário", color: "#ffb84a" },
];
const powers = [10, 30, 50, 70, 90, 120, 160, 200];

const MOVE_EFFECTS = [
  { id: "none", name: "Nenhum", desc: "Sem efeito extra" },
  { id: "heal", name: "Cura", desc: "Cura 20% do HP máx do alvo" },
  { id: "poison", name: "Veneno", desc: "Envenena o alvo por 3 turnos (5% HP/turno)" },
  { id: "shield", name: "Escudo", desc: "Reduz dano recebido pelo alvo em 50% por 2 turnos" },
  { id: "boost", name: "Fúria", desc: "Aumenta o dano do alvo em 30% por 3 turnos" },
  { id: "weaken", name: "Debilitar", desc: "Reduz dano do alvo em 30% por 3 turnos" },
];
const MOVE_TARGETS = [
  { id: "enemy", name: "Adversário" },
  { id: "self", name: "Em si mesmo" },
];
function effectDefaultName(id) {
  return MOVE_EFFECTS.find((e) => e.id === id)?.name || "Nenhum";
}
const abilities = [
  { name: "Nenhuma", desc: "" },
  { name: "Regeneração", desc: "+5 HP por turno" },
  { name: "Couraça", desc: "-30% dano recebido" },
  { name: "Fúria", desc: "+25% dano com HP abaixo de 50%" },
  { name: "Ágil", desc: "20% chance de esquivar" },
  { name: "Contra-Ataque", desc: "Reflete 25% do dano" },
  { name: "Sortudo", desc: "15% chance de crítico 2x" },
  { name: "Drenar", desc: "Cura 20% do dano dado" },
];

const FRAME_MS = 280;
const FRAME_SPEEDS = [
  { ms: 80,  label: "muito rápido" },
  { ms: 150, label: "rápido" },
  { ms: 280, label: "normal" },
  { ms: 500, label: "lento" },
  { ms: 900, label: "muito lento" },
];
const HP_MIN = 40;
const HP_MAX = 250;
const HP_STEP = 10;
const HP_DEFAULT = 100;

const LEVEL_MAX = 50;
const RARITY_MULT = [1.0, 1.15, 1.3, 1.5];
function xpToNext(level) { return 40 + (level - 1) * 20; }
function levelMult(level) { return 1 + (level - 1) * 0.08; }
function rarityMult(r) { return RARITY_MULT[r] ?? 1.0; }
function effectiveHP(c) {
  const base = c.maxHP || HP_DEFAULT;
  return Math.round(base * levelMult(c.level || 1) * rarityMult(c.rarityIdx ?? 0));
}
function effectivePower(c, move) {
  const base = powers[move.powerIdx];
  const superMult = c && c.isSuper ? 4 : 1;
  return Math.round(base * levelMult(c.level || 1) * rarityMult(c.rarityIdx ?? 0) * superMult);
}
function grantXP(mon, amount) {
  mon.level = mon.level || 1;
  mon.xp = (mon.xp || 0) + amount;
  let leveled = 0;
  while (mon.level < LEVEL_MAX && mon.xp >= xpToNext(mon.level)) {
    mon.xp -= xpToNext(mon.level);
    mon.level++;
    leveled++;
  }
  if (mon.level >= LEVEL_MAX) mon.xp = 0;
  return leveled;
}
function xpRewardFor(enemy) {
  const lv = enemy.level || 1;
  const rar = enemy.rarityIdx ?? 0;
  return Math.round(12 + lv * 6 + rar * 8);
}
const monster = {
  frames: [new Array(GRID * GRID).fill(null)],
  frameIdx: 0,
  frameMs: 280,
  colorIdx: 2,
  moves: [null, null, null, null],
  type1: 0,
  type2: -1,
  rarityIdx: 0,
  abilityIdx: 0,
  maxHP: HP_DEFAULT,
  level: 1,
  xp: 0,
};
let editingSlot = 0;
let superMode = null;
let draftMove = null;

const SAVES_BASE = "monster-creator:saves";
const AUDIO_BASE = "monster-creator:audios";
const PROFILES_KEY = "monster-creator:profiles";
const ACTIVE_PROFILE_KEY = "monster-creator:activeProfile";
let activeProfileId = null;
function profileKey(base) {
  return activeProfileId ? `${base}:${activeProfileId}` : base;
}
function STORAGE_KEY() { return profileKey(SAVES_BASE); }
function AUDIO_STORAGE_KEY() { return profileKey(AUDIO_BASE); }

function loadProfiles() {
  try { return JSON.parse(localStorage.getItem(PROFILES_KEY)) || []; }
  catch { return []; }
}
function persistProfiles(arr) { localStorage.setItem(PROFILES_KEY, JSON.stringify(arr)); }
function activeProfileName() {
  const p = loadProfiles().find((x) => x.id === activeProfileId);
  return p ? (p.name || "") : "";
}
function isBossCreatorProfile() {
  return activeProfileName().trim().toLowerCase() === "caio";
}
function findCaioProfileId() {
  const p = loadProfiles().find((x) => (x.name || "").trim().toLowerCase() === "caio");
  return p ? p.id : null;
}
function loadCaioCustomDlcs() {
  const pid = findCaioProfileId();
  if (!pid) return [];
  try { return JSON.parse(localStorage.getItem(`${CUSTOM_DLCS_BASE}:${pid}`)) || []; }
  catch { return []; }
}
function loadCaioCustomItems() {
  const pid = findCaioProfileId();
  if (!pid) return [];
  try { return JSON.parse(localStorage.getItem(`${CUSTOM_ITEMS_BASE}:${pid}`)) || []; }
  catch { return []; }
}
const CUSTOM_BOSSES_BASE = "monster-creator:customBosses";
function CUSTOM_BOSSES_KEY() { return profileKey(CUSTOM_BOSSES_BASE); }
function loadCustomBosses() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_BOSSES_KEY())) || []; }
  catch { return []; }
}
function persistCustomBosses(arr) {
  try { localStorage.setItem(CUSTOM_BOSSES_KEY(), JSON.stringify(arr)); return true; }
  catch { return false; }
}

const CUSTOM_DLCS_BASE = "monster-creator:customDlcs";
function CUSTOM_DLCS_KEY() { return profileKey(CUSTOM_DLCS_BASE); }
function loadCustomDlcs() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_DLCS_KEY())) || []; }
  catch { return []; }
}
function persistCustomDlcs(arr) {
  try { localStorage.setItem(CUSTOM_DLCS_KEY(), JSON.stringify(arr)); return true; }
  catch { return false; }
}

const CUSTOM_ITEMS_BASE = "monster-creator:customItems";
function CUSTOM_ITEMS_KEY() { return profileKey(CUSTOM_ITEMS_BASE); }
function loadCustomItems() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_ITEMS_KEY())) || []; }
  catch { return []; }
}
function persistCustomItems(arr) {
  try { localStorage.setItem(CUSTOM_ITEMS_KEY(), JSON.stringify(arr)); return true; }
  catch { return false; }
}
function applyCustomItemRewards(ci) {
  if (ci.coins) addCoins(ci.coins);
  if (ci.potion) { inventory.potion = (inventory.potion || 0) + ci.potion; saveInventory(); }
  if (ci.bigPotion) { inventory.bigPotion = (inventory.bigPotion || 0) + ci.bigPotion; saveInventory(); }
  if (ci.revive) { inventory.revive = (inventory.revive || 0) + ci.revive; saveInventory(); }
  if (ci.vacuums) { vacuums += ci.vacuums; saveVacuumsCount(); }
  if (ci.megaVacuums) { megaVacuums += ci.megaVacuums; saveMegaVacuumsCount(); }
  if (ci.superStone) { inventory.superStone = (inventory.superStone || 0) + ci.superStone; saveInventory(); }
  saveCoins();
  if (ci.script) runItemScript(ci.script);
}

const ITEM_SCRIPT_HELP = [
  "Linha por efeito. Formato: chave:valor",
  "coins:+500 | coins:-100",
  "potion:+3 | bigPotion:+1 | revive:+2",
  "vacuums:+5 | megaVacuums:+1 | superStone:+10",
  "heal:50 | heal:100%   (cura o jogador em batalha)",
  "damage:30 | damage:50%   (dano no inimigo em batalha)",
  "level:+2   (sobe nível de todos os createmons)",
  "maxHP:+50  (aumenta HP máx de todos)",
  "power:+1   (aumenta powerIdx do 1º golpe de todos)",
  "shield:2 | boost:3 | weaken:3 | poison:3  (status em batalha)",
].join("\n");

function runItemScript(script) {
  if (!script) return;
  const lines = String(script).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.+)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const rawVal = m[2].trim();
    const signed = rawVal.match(/^([+-]?)(\d+)(%?)$/);
    const num = signed ? parseInt(signed[2], 10) * (signed[1] === "-" ? -1 : 1) : NaN;
    const isPct = !!(signed && signed[3] === "%");
    try {
      switch (key) {
        case "coins": if (Number.isFinite(num)) { addCoins(num); saveCoins(); } break;
        case "potion":
        case "bigpotion":
        case "revive":
        case "superstone": {
          const ikey = key === "bigpotion" ? "bigPotion" : key === "superstone" ? "superStone" : key;
          if (Number.isFinite(num)) { inventory[ikey] = Math.max(0, (inventory[ikey] || 0) + num); saveInventory(); }
          break;
        }
        case "vacuums": if (Number.isFinite(num)) { vacuums = Math.max(0, vacuums + num); saveVacuumsCount(); } break;
        case "megavacuums": if (Number.isFinite(num)) { megaVacuums = Math.max(0, megaVacuums + num); saveMegaVacuumsCount(); } break;
        case "heal": {
          if (!battle || battle.ended) break;
          const amt = isPct ? Math.floor(battle.playerMax * Math.abs(num) / 100) : Math.abs(num);
          battle.playerHP = Math.min(battle.playerMax, battle.playerHP + amt);
          pushLog(`Item curou ${amt} HP.`);
          break;
        }
        case "damage": {
          if (!battle || battle.ended) break;
          const amt = isPct ? Math.floor(battle.enemyMax * Math.abs(num) / 100) : Math.abs(num);
          battle.enemyHP = Math.max(0, battle.enemyHP - amt);
          pushLog(`Item causou ${amt} de dano.`);
          break;
        }
        case "level": {
          if (!Number.isFinite(num)) break;
          const arr = loadSaves();
          for (const s of arr) s.level = Math.max(1, (s.level || 1) + num);
          persistSaves(arr);
          break;
        }
        case "maxhp": {
          if (!Number.isFinite(num)) break;
          const arr = loadSaves();
          for (const s of arr) s.maxHP = Math.max(HP_MIN, Math.min(999, (s.maxHP || HP_DEFAULT) + num));
          persistSaves(arr);
          break;
        }
        case "power": {
          if (!Number.isFinite(num)) break;
          const arr = loadSaves();
          for (const s of arr) if (s.moves && s.moves[0]) s.moves[0].powerIdx = Math.max(0, Math.min(powers.length - 1, (s.moves[0].powerIdx || 0) + num));
          persistSaves(arr);
          break;
        }
        case "shield":
        case "boost":
        case "weaken":
        case "poison": {
          if (!battle || battle.ended) break;
          const turns = Number.isFinite(num) ? Math.abs(num) : 2;
          battle.playerStatus[key] = Math.max(battle.playerStatus[key] || 0, turns);
          pushLog(`Item aplicou ${key} (${turns} turnos).`);
          break;
        }
      }
    } catch {}
  }
}
function setActiveProfile(id) {
  activeProfileId = id;
  if (id) localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  else localStorage.removeItem(ACTIVE_PROFILE_KEY);
}
function createProfile(name, gender = "boy") {
  const arr = loadProfiles();
  const clean = name.trim().slice(0, 20);
  const norm = clean.toLowerCase();
  if (arr.some((p) => (p.name || "").trim().toLowerCase() === norm)) return null;
  const id = "p_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  arr.push({ id, name: clean, gender, createdAt: Date.now() });
  persistProfiles(arr);
  return id;
}
function deleteProfile(id) {
  const arr = loadProfiles().filter((p) => p.id !== id);
  persistProfiles(arr);
  for (const base of [SAVES_BASE, AUDIO_BASE, "monster-creator:coins", "monster-creator:inventory", "monster-creator:dlc"]) {
    localStorage.removeItem(`${base}:${id}`);
  }
}
function migrateLegacyToProfile(id) {
  for (const base of [SAVES_BASE, AUDIO_BASE, "monster-creator:coins", "monster-creator:inventory", "monster-creator:dlc"]) {
    const legacy = localStorage.getItem(base);
    if (legacy != null && localStorage.getItem(`${base}:${id}`) == null) {
      localStorage.setItem(`${base}:${id}`, legacy);
      localStorage.removeItem(base);
    }
  }
}

function loadStandaloneAudios() {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY());
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function persistStandaloneAudios(arr) {
  localStorage.setItem(AUDIO_STORAGE_KEY(), JSON.stringify(arr));
}

function loadSaves() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY());
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistSaves(arr) {
  localStorage.setItem(STORAGE_KEY(), JSON.stringify(arr));
}

function snapshotMonster(name) {
  return {
    id: Date.now() + Math.random(),
    name,
    frames: monster.frames.map((f) => [...f]),
    type1: monster.type1,
    type2: monster.type2,
    rarityIdx: monster.rarityIdx,
    abilityIdx: monster.abilityIdx,
    moves: monster.moves.map((m) => (m ? { ...m } : null)),
    frameMs: monster.frameMs || FRAME_MS,
    maxHP: monster.maxHP || HP_DEFAULT,
    level: monster.level || 1,
    xp: monster.xp || 0,
    wins: 0,
    evolutionId: null,
  };
}

const EVO_WINS_REQUIRED = 3;

function onBattleWin(mon) {
  if (!mon) return;
  const reward = battle ? xpRewardFor(battle.encounter.data) : 0;
  if (reward > 0) {
    const gained = grantXP(mon, reward);
    if (battle) {
      pushLog(`${mon.name} ganhou ${reward} XP.`);
      if (gained > 0) pushLog(`${mon.name} subiu para o nível ${mon.level}!`);
    }
  }
  if (battle) {
    const enemy = battle.encounter.data;
    const coinReward = 8 + (enemy.rarityIdx ?? 0) * 10 + (enemy.level || 1) * 2;
    addCoins(coinReward);
    pushLog(`+${coinReward} moedas.`);
    onStoryWin();
    if (battle.storyBoss) {
      onStoryBossDefeat(battle.storyBoss);
      pushLog("Chefe derrotado! Capítulo avançou.");
    }
  }
  if (!mon.id) return;
  const arr = loadSaves();
  const idx = arr.findIndex((s) => s.id === mon.id);
  if (idx === -1) return;
  arr[idx].wins = (arr[idx].wins || 0) + 1;
  arr[idx].level = mon.level || 1;
  arr[idx].xp = mon.xp || 0;
  mon.wins = arr[idx].wins;
  if (arr[idx].wins >= EVO_WINS_REQUIRED && arr[idx].evolutionId != null) {
    const evo = arr.find((s) => s.id === arr[idx].evolutionId);
    if (evo) {
      const oldName = arr[idx].name;
      arr[idx] = {
        ...evo,
        id: arr[idx].id,
        captured: arr[idx].captured,
        wins: 0,
        evolutionId: evo.evolutionId ?? null,
      };
      Object.assign(mon, {
        name: arr[idx].name,
        frames: (arr[idx].frames && arr[idx].frames.length
          ? arr[idx].frames.map((f) => [...f])
          : arr[idx].pixels ? [[...arr[idx].pixels]] : [new Array(GRID * GRID).fill(null)]),
        type1: arr[idx].type1,
        type2: arr[idx].type2,
        rarityIdx: arr[idx].rarityIdx,
        abilityIdx: arr[idx].abilityIdx,
        moves: arr[idx].moves.map((m) => (m ? { ...m } : null)),
        wins: 0,
      });
      if (battle) pushLog(`${oldName} evoluiu para ${arr[idx].name}!`);
    }
  }
  persistSaves(arr);
}

function loadIntoEditor(save) {
  const rawFrames = save.frames && save.frames.length
    ? save.frames.map((f) => [...f])
    : [save.pixels ? [...save.pixels] : new Array(GRID * GRID).fill(null)];
  monster.frames = rawFrames;
  monster.frameIdx = 0;
  monster.type1 = save.type1;
  monster.type2 = save.type2;
  monster.rarityIdx = save.rarityIdx;
  monster.abilityIdx = save.abilityIdx ?? 0;
  monster.moves = save.moves.map((m) => (m ? { ...m } : null));
  monster.frameMs = save.frameMs || FRAME_MS;
  monster.maxHP = save.maxHP || HP_DEFAULT;
  monster.level = save.level || 1;
  monster.xp = save.xp || 0;
}

function resetMonster() {
  monster.frames = [new Array(GRID * GRID).fill(null)];
  monster.frameIdx = 0;
  monster.type1 = 0;
  monster.type2 = -1;
  monster.rarityIdx = 0;
  monster.abilityIdx = 0;
  monster.moves = [null, null, null, null];
  monster.frameMs = FRAME_MS;
  monster.maxHP = HP_DEFAULT;
  monster.level = 1;
  monster.xp = 0;
}

const moveNames = ["Chama", "Jato", "Raio", "Folha", "Pedra", "Gelo", "Sombra", "Brilho", "Garra", "Mordida", "Pancada", "Investida"];
const nameParts1 = ["Zu", "Bri", "Kro", "Mi", "Vor", "Pix", "Lu", "Gri", "Sha", "Flo", "Ter", "Aqu"];
const nameParts2 = ["mon", "zak", "la", "tox", "rix", "pan", "nix", "du", "ka", "vor", "mir", "los"];

const TYPE_PALETTE = [
  { body: ["#ff6b3d", "#ff8a3d", "#ff5a5a"], accent: ["#ffe45a", "#aa2222", "#ffb05a"], outline: "#5a1510" },
  { body: ["#4aa8ff", "#5aa8ff", "#7fd8ff"], accent: ["#ffffff", "#2a4a9a", "#5aff8a"], outline: "#12264d" },
  { body: ["#4acb63", "#5aff8a", "#2a7a3a"], accent: ["#ffe45a", "#7a3d1a", "#ffb05a"], outline: "#143a1a" },
  { body: ["#ffe45a", "#f5d33a", "#ffb05a"], accent: ["#ffffff", "#ff5a5a", "#2a4a9a"], outline: "#5a4210" },
  { body: ["#a97a4e", "#7a3d1a", "#ffb05a"], accent: ["#4acb63", "#2a7a3a", "#ffe45a"], outline: "#2a1a10" },
  { body: ["#7fd8ff", "#5aa8ff", "#ffffff"], accent: ["#2a4a9a", "#d45aff", "#5aff8a"], outline: "#1a3a5a" },
  { body: ["#7a4ab8", "#d45aff", "#333333"], accent: ["#ff9ac5", "#5aa8ff", "#ffffff"], outline: "#1a0a2a" },
  { body: ["#ffe78a", "#ffe45a", "#ffffff"], accent: ["#ff9ac5", "#ffb05a", "#d45aff"], outline: "#5a4210" },
];
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function setMirrored(pixels, x, y, c) {
  if (x < 0 || x >= GRID || y < 0 || y >= GRID) return;
  pixels[y * GRID + x] = c;
  pixels[y * GRID + (GRID - 1 - x)] = c;
}
function shadeLighter(hex) {
  const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + 40);
  const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + 40);
  const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + 40);
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}
function generateRandomCreatemon() {
  const typeIdx = Math.floor(Math.random() * types.length);
  const pal = TYPE_PALETTE[typeIdx];
  const bodyColor = pick(pal.body);
  let accentColor; do { accentColor = pick(pal.accent); } while (accentColor === bodyColor);
  const outline = pal.outline;
  const shape = Math.floor(Math.random() * 4);
  const pixels = new Array(GRID * GRID).fill(null);

  const cx = 8;
  const cy = 8 + Math.floor(Math.random() * 2);
  const rx = 3 + Math.floor(Math.random() * 2);
  const ry = 3 + Math.floor(Math.random() * 2);
  const noise = 0.18 + Math.random() * 0.22;

  for (let y = 2; y < GRID; y++) {
    for (let x = 0; x <= 8; x++) {
      const dy = (y - cy) / ry;
      const dx = (x - cx) / rx;
      let d;
      if (shape === 0) d = dx * dx + dy * dy;                // redondo
      else if (shape === 1) d = Math.abs(dx) + Math.abs(dy); // diamante
      else if (shape === 2) d = Math.max(Math.abs(dx), Math.abs(dy)); // bloco
      else d = dx * dx * 1.4 + dy * dy * 0.7;                // alongado horizontal
      if (d < 1 + (Math.random() - 0.5) * noise) {
        setMirrored(pixels, x, y, bodyColor);
      }
    }
  }

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x <= 8; x++) {
      const i = y * GRID + x;
      if (!pixels[i]) continue;
      const neighbors = [
        y > 0 ? pixels[(y - 1) * GRID + x] : null,
        y < GRID - 1 ? pixels[(y + 1) * GRID + x] : null,
        x > 0 ? pixels[y * GRID + (x - 1)] : null,
        x < GRID - 1 ? pixels[y * GRID + (x + 1)] : null,
      ];
      if (neighbors.some((n) => !n)) {
        if (Math.random() < 0.9) setMirrored(pixels, x, y, outline);
      }
    }
  }

  for (let y = 2; y < GRID; y++) {
    for (let x = 0; x <= 8; x++) {
      const i = y * GRID + x;
      if (pixels[i] === bodyColor) {
        const top = y > 0 ? pixels[(y - 1) * GRID + x] : null;
        if (!top || top === outline) setMirrored(pixels, x, y, shadeLighter(bodyColor));
      }
    }
  }

  const feature = Math.floor(Math.random() * 5);
  if (feature === 0) {
    const hy = Math.max(1, cy - ry - 1);
    setMirrored(pixels, cx - 2, hy, outline);
    setMirrored(pixels, cx - 2, hy + 1, accentColor);
    setMirrored(pixels, cx - 3, hy + 1, outline);
  } else if (feature === 1) {
    const hy = Math.max(1, cy - ry - 1);
    setMirrored(pixels, cx - 1, hy, outline);
    setMirrored(pixels, cx - 2, hy - 1, outline);
    setMirrored(pixels, cx - 1, hy - 1, outline);
  } else if (feature === 2) {
    for (let sy = cy - ry; sy <= cy - 1; sy += 2) {
      setMirrored(pixels, cx - rx - 1, sy, accentColor);
      setMirrored(pixels, cx - rx - 1, sy - 1, outline);
    }
  } else if (feature === 3) {
    const sy = cy - ry;
    for (let k = 0; k < 3; k++) {
      setMirrored(pixels, cx - 1 - k, sy - k, outline);
      setMirrored(pixels, cx - 2 - k, sy - k, accentColor);
    }
  }

  const spots = 2 + Math.floor(Math.random() * 4);
  for (let s = 0; s < spots; s++) {
    const sx = cx - Math.floor(Math.random() * rx);
    const sy = cy - 1 + Math.floor(Math.random() * (ry + 1));
    if (pixels[sy * GRID + sx] === bodyColor) setMirrored(pixels, sx, sy, accentColor);
  }

  const eyeY = cy - 1;
  const eyeStyle = Math.floor(Math.random() * 4);
  const eyeX = 5;
  if (eyeStyle === 0) {
    pixels[eyeY * GRID + eyeX] = "#ffffff"; pixels[eyeY * GRID + (15 - eyeX)] = "#ffffff";
    pixels[(eyeY + 1) * GRID + eyeX] = "#000000"; pixels[(eyeY + 1) * GRID + (15 - eyeX)] = "#000000";
  } else if (eyeStyle === 1) {
    pixels[eyeY * GRID + eyeX] = "#000000"; pixels[eyeY * GRID + (15 - eyeX)] = "#000000";
  } else if (eyeStyle === 2) {
    pixels[eyeY * GRID + eyeX] = "#ffffff"; pixels[eyeY * GRID + (15 - eyeX)] = "#ffffff";
    pixels[eyeY * GRID + (eyeX + 1)] = "#000000"; pixels[eyeY * GRID + (15 - eyeX - 1)] = "#000000";
  } else {
    pixels[eyeY * GRID + eyeX] = "#ff5a5a"; pixels[eyeY * GRID + (15 - eyeX)] = "#ff5a5a";
    pixels[(eyeY - 1) * GRID + eyeX] = outline; pixels[(eyeY - 1) * GRID + (15 - eyeX)] = outline;
  }

  const moveName = moveNames[Math.floor(Math.random() * moveNames.length)];
  const rarityIdx = Math.floor(Math.random() * rarities.length);
  const baseLv = 1 + rarityIdx * 2 + Math.floor(Math.random() * 3);
  return {
    name: nameParts1[Math.floor(Math.random() * nameParts1.length)] + nameParts2[Math.floor(Math.random() * nameParts2.length)],
    frames: [pixels],
    type1: typeIdx,
    type2: -1,
    rarityIdx,
    abilityIdx: Math.floor(Math.random() * abilities.length),
    moves: [
      { name: moveName, typeIdx, rarityIdx: 0, powerIdx: 1 + Math.floor(Math.random() * 3) },
      null, null, null,
    ],
    maxHP: HP_MIN + Math.floor(Math.random() * ((HP_MAX - HP_MIN) / HP_STEP + 1)) * HP_STEP,
    level: baseLv,
    xp: 0,
  };
}

let playerStarter = null;
let worldEnemies = [];
let battle = null;
let encounterCooldown = 0;
let vacuums = 5;
let megaVacuums = 0;
let caughtTeam = [];
let lastVacuumTick = null;
let lastMegaTick = null;

const COINS_BASE = "monster-creator:coins";
const INVENTORY_BASE = "monster-creator:inventory";
const CAUGHT_BASE = "monster-creator:caught";
const VACUUMS_BASE = "monster-creator:vacuums";
const MEGA_VACUUMS_BASE = "monster-creator:megaVacuums";
function VACUUMS_KEY() { return profileKey(VACUUMS_BASE); }
function MEGA_VACUUMS_KEY() { return profileKey(MEGA_VACUUMS_BASE); }
function loadVacuumsCount(defaultVal) {
  const raw = localStorage.getItem(VACUUMS_KEY());
  if (raw == null) return defaultVal;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : defaultVal;
}
function saveVacuumsCount() { localStorage.setItem(VACUUMS_KEY(), String(vacuums)); }
function loadMegaVacuumsCount(defaultVal) {
  const raw = localStorage.getItem(MEGA_VACUUMS_KEY());
  if (raw == null) return defaultVal;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : defaultVal;
}
function saveMegaVacuumsCount() { localStorage.setItem(MEGA_VACUUMS_KEY(), String(megaVacuums)); }
function COINS_KEY() { return profileKey(COINS_BASE); }
function INVENTORY_KEY() { return profileKey(INVENTORY_BASE); }
function CAUGHT_KEY() { return profileKey(CAUGHT_BASE); }
function loadCaught() {
  try { return JSON.parse(localStorage.getItem(CAUGHT_KEY())) || []; }
  catch { return []; }
}
function persistCaught() {
  try { localStorage.setItem(CAUGHT_KEY(), JSON.stringify(caughtTeam || [])); }
  catch {}
}
let coins = 0;
let inventory = { potion: 0, revive: 0, bigPotion: 0 };
const SHOP_ITEMS = [
  { id: "vacuum", name: "Aspirador", price: 35, desc: "+1 aspirador de captura" },
  { id: "megaVacuum", name: "Mega Aspirador", price: 140, desc: "+1 mega (90% base)" },
  { id: "potion", name: "Poção", price: 50, desc: "Cura 50 HP na batalha" },
  { id: "bigPotion", name: "Super Poção", price: 120, desc: "Cura 100% HP na batalha" },
  { id: "revive", name: "Revive", price: 180, desc: "Volta com 50% HP ao desmaiar" },
  { id: "superStone", name: "Super Pedra", price: 40, desc: "+10 super pedras por $ 40. Use para ativar a super-forma (dura 1 batalha)" },
];
function loadCoins() {
  const n = parseInt(localStorage.getItem(COINS_KEY()) ?? "", 10);
  return Number.isFinite(n) ? n : 0;
}
function saveCoins() { localStorage.setItem(COINS_KEY(), String(coins)); }
function loadInventory() {
  try {
    const raw = localStorage.getItem(INVENTORY_KEY());
    const obj = raw ? JSON.parse(raw) : {};
    return { potion: obj.potion || 0, revive: obj.revive || 0, bigPotion: obj.bigPotion || 0 };
  } catch { return { potion: 0, revive: 0, bigPotion: 0 }; }
}
function saveInventory() { localStorage.setItem(INVENTORY_KEY(), JSON.stringify(inventory)); }
function addCoins(n) { coins = Math.max(0, coins + n); saveCoins(); }

const DLC_BASE = "monster-creator:dlc";
function DLC_KEY() { return profileKey(DLC_BASE); }
function loadDLC() { try { return JSON.parse(localStorage.getItem(DLC_KEY())) || {}; } catch { return {}; } }
function saveDLC(d) { localStorage.setItem(DLC_KEY(), JSON.stringify(d)); }
const LEGENDARY_NAMES = ["Pyrovorax", "Aquagon", "Verdaloth", "Voltrix", "Terrazar", "Glacieon", "Umbralith", "Solarion"];
const EXOTIC_PACK = [
  { name: "Pyraqua",  type1: 0, type2: 1, ability: 3, power: 6 },
  { name: "Voltflora", type1: 3, type2: 2, ability: 5, power: 6 },
  { name: "Cryovolt", type1: 5, type2: 3, ability: 4, power: 6 },
  { name: "Umbralux", type1: 6, type2: 7, ability: 6, power: 7 },
];
const EXTRA_COLORS = ["#ff00aa", "#00ffaa", "#aaff00", "#00aaff", "#aa00ff", "#ffaa00", "#ff0055", "#55ffee"];
let arenaState = null;
let survivalState = null;
function buyItem(item) {
  if (coins < item.price) return false;
  coins -= item.price;
  if (item.id === "vacuum") { vacuums++; saveVacuumsCount(); }
  else if (item.id === "megaVacuum") { megaVacuums++; saveMegaVacuumsCount(); }
  else if (item.id === "superStone") inventory.superStone = (inventory.superStone || 0) + 10;
  else inventory[item.id] = (inventory[item.id] || 0) + 1;
  saveCoins();
  saveInventory();
  return true;
}

function tickRewards() {
  const now = performance.now();
  if (lastVacuumTick === null) { lastVacuumTick = now; lastMegaTick = now; return; }
  let dirty = false, dirtyMega = false;
  while (now - lastVacuumTick >= 60000) {
    vacuums++;
    lastVacuumTick += 60000;
    dirty = true;
  }
  while (now - lastMegaTick >= 300000) {
    megaVacuums++;
    lastMegaTick += 300000;
    dirtyMega = true;
  }
  if (dirty) saveVacuumsCount();
  if (dirtyMega) saveMegaVacuumsCount();
}

function ensureWorldInit() {
  if (playerStarter && worldEnemies.length > 0) return;
  if (!playerStarter) {
    playerStarter = generateRandomCreatemon();
    coins = loadCoins();
    inventory = loadInventory();
    const dlc = loadDLC();
    if (dlc.colors) for (const c of EXTRA_COLORS) if (!palette.includes(c)) palette.push(c);
    vacuums = loadVacuumsCount(5);
    megaVacuums = loadMegaVacuumsCount(0);
    if (!caughtTeam || caughtTeam.length === 0) caughtTeam = loadCaught();
  }

  const pool = [];
  for (const s of loadSaves()) {
    const data = {
      name: s.name || "Desconhecido",
      frames: s.frames && s.frames.length ? s.frames : (s.pixels ? [s.pixels] : [new Array(GRID * GRID).fill(null)]),
      type1: s.type1,
      type2: s.type2,
      rarityIdx: s.rarityIdx,
      abilityIdx: s.abilityIdx ?? 0,
      moves: s.moves,
      audioData: s.audioData ?? null,
      noteSequence: s.noteSequence ?? null,
      noteSpeed: s.noteSpeed ?? DEFAULT_SPEED,
      noteTracks: s.noteTracks ?? null,
      frameMs: s.frameMs || FRAME_MS,
      maxHP: s.maxHP || HP_DEFAULT,
      level: s.level || 1,
      xp: s.xp || 0,
      isPlayerMade: true,
    };
    if (!data.moves || !data.moves[0]) {
      data.moves = [
        { name: "Ataque", typeIdx: data.type1, rarityIdx: 0, powerIdx: 1 },
        null, null, null,
      ];
    }
    pool.push(data);
  }

  for (const entry of pool) {
    entry.level = Math.max(1, Math.floor((entry.level || 1) * 0.55));
    entry.maxHP = Math.max(HP_MIN, Math.floor((entry.maxHP || HP_DEFAULT) * 0.65));
    entry.rarityIdx = Math.max(0, Math.floor((entry.rarityIdx ?? 0) * 0.5));
    if (entry.moves && entry.moves[0]) {
      entry.moves = entry.moves.map((m) => (m ? { ...m } : null));
      entry.moves[0].powerIdx = Math.max(0, (entry.moves[0].powerIdx || 0) - 2);
    }
  }

  pool.forEach((data, i) => {
    const angle = (i / pool.length) * Math.PI * 2 + Math.random() * 0.3;
    const dist = 260 + Math.random() * 260 + Math.floor(i / 8) * 220;
    const wanderAngle = Math.random() * Math.PI * 2;
    const speed = 0.4 + Math.random() * 0.6;
    worldEnemies.push({
      id: Math.random(),
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      homeX: Math.cos(angle) * dist,
      homeY: Math.sin(angle) * dist,
      vx: Math.cos(wanderAngle) * speed,
      vy: Math.sin(wanderAngle) * speed,
      data,
    });
  });
}

const ECHO_TEMPLATES = [
  {
    name: "Eco Pálido", level: 5, maxHP: 55, powerIdx: 1,
    body: "#6a2a9a", accent: "#d45aff",
    noteSequence: [9, -1, 7, -1, 5, 7, 9, -1], noteSpeed: 0.75,
  },
  {
    name: "Eco Silente", level: 6, maxHP: 60, powerIdx: 1,
    body: "#4a1a7a", accent: "#aa4adc",
    noteSequence: [2, 5, 2, -1, 5, 2, -1, -1], noteSpeed: 0.5,
  },
  {
    name: "Eco Gemente", level: 7, maxHP: 65, powerIdx: 2,
    body: "#3a1a5a", accent: "#ff88ff",
    noteSequence: [7, 6, 5, 4, 5, 6, 7, -1], noteSpeed: 0.75,
  },
  {
    name: "Eco Trêmulo", level: 8, maxHP: 70, powerIdx: 2,
    body: "#2a0a4a", accent: "#d45aff",
    noteSequence: [11, 9, 11, 9, 7, 9, 11, -1], noteSpeed: 1,
  },
];

function buildEchoData(idx) {
  const spec = ECHO_TEMPLATES[idx % ECHO_TEMPLATES.length];
  const data = generateRandomCreatemon();
  data.name = spec.name;
  data.type1 = 6;
  data.type2 = -1;
  data.rarityIdx = 2;
  data.abilityIdx = 3;
  data.level = spec.level;
  data.maxHP = spec.maxHP;
  if (Array.isArray(data.frames)) {
    data.frames = data.frames.map((frame) =>
      frame.map((c) => {
        if (!c) return c;
        if (c === "#000" || c === "#000000") return c;
        return Math.random() < 0.5 ? spec.body : spec.accent;
      })
    );
  }
  if (!data.moves || !data.moves[0]) data.moves = [{ name: "Eco", typeIdx: 6, rarityIdx: 2, powerIdx: spec.powerIdx }, null, null, null];
  else {
    data.moves = data.moves.map((m) => (m ? { ...m } : null));
    data.moves[0].name = spec.name + " Grito";
    data.moves[0].typeIdx = 6;
    data.moves[0].rarityIdx = 2;
    data.moves[0].powerIdx = spec.powerIdx;
  }
  data.noteSequence = [...spec.noteSequence];
  data.noteSpeed = spec.noteSpeed;
  data.noteTracks = null;
  data.audioData = null;
  data.isEcho = true;
  return data;
}

function syncEchoWorld() {
  const curId = story && STORY_CHAPTERS[story.chapterIdx] && STORY_CHAPTERS[story.chapterIdx].id;
  const onEchoChapter = curId === "ecos" || curId === "eco-alem";
  if (!onEchoChapter) {
    worldEnemies = worldEnemies.filter((e) => !(e.data && e.data.isEcho));
    return;
  }
  const targetCount = curId === "eco-alem" ? 5 : 4;
  const existingEchoes = worldEnemies.filter((e) => e.data && e.data.isEcho).length;
  const need = targetCount - existingEchoes;
  for (let i = 0; i < need; i++) {
    const data = buildEchoData(existingEchoes + i);
    const angle = Math.random() * Math.PI * 2;
    const dist = 320 + Math.random() * 260;
    const wanderAngle = Math.random() * Math.PI * 2;
    const speed = 0.5 + Math.random() * 0.5;
    worldEnemies.push({
      id: Math.random(),
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      homeX: Math.cos(angle) * dist,
      homeY: Math.sin(angle) * dist,
      vx: Math.cos(wanderAngle) * speed,
      vy: Math.sin(wanderAngle) * speed,
      data,
    });
  }
}

let lastWildSpawn = 0;
function spawnPeriodicWild() {
  const now = performance.now();
  if (lastWildSpawn === 0) { lastWildSpawn = now; return; }
  if (now - lastWildSpawn < 60000) return;
  lastWildSpawn = now;
  const saves = loadSaves();
  let data;
  if (saves.length > 0) {
    const s = saves[Math.floor(Math.random() * saves.length)];
    data = {
      name: s.name || "Selvagem",
      frames: s.frames && s.frames.length ? s.frames.map((f) => [...f]) : [new Array(GRID * GRID).fill(null)],
      type1: s.type1,
      type2: s.type2,
      rarityIdx: Math.max(0, Math.floor((s.rarityIdx ?? 0) * 0.5)),
      abilityIdx: s.abilityIdx ?? 0,
      moves: (s.moves || []).map((m) => (m ? { ...m } : null)),
      audioData: s.audioData ?? null,
      noteSequence: s.noteSequence ?? null,
      noteSpeed: s.noteSpeed ?? DEFAULT_SPEED,
      noteTracks: s.noteTracks ?? null,
      frameMs: s.frameMs || FRAME_MS,
      maxHP: Math.max(HP_MIN, Math.floor((s.maxHP || HP_DEFAULT) * 0.65)),
      level: Math.max(1, Math.floor((s.level || 1) * 0.55)),
      xp: 0,
    };
    if (data.moves[0]) data.moves[0].powerIdx = Math.max(0, (data.moves[0].powerIdx || 0) - 2);
    if (!data.moves[0]) data.moves[0] = { name: "Ataque", typeIdx: data.type1, rarityIdx: 0, powerIdx: 1 };
  } else {
    data = generateRandomCreatemon();
  }
  const playerCenterX = camera ? camera.x : 0;
  const playerCenterY = camera ? camera.y : 0;
  const angle = Math.random() * Math.PI * 2;
  const dist = 320 + Math.random() * 240;
  const wanderAngle = Math.random() * Math.PI * 2;
  const sp = 0.4 + Math.random() * 0.6;
  worldEnemies.push({
    id: Math.random(),
    x: playerCenterX + Math.cos(angle) * dist,
    y: playerCenterY + Math.sin(angle) * dist,
    homeX: playerCenterX + Math.cos(angle) * dist,
    homeY: playerCenterY + Math.sin(angle) * dist,
    vx: Math.cos(wanderAngle) * sp,
    vy: Math.sin(wanderAngle) * sp,
    data,
  });
}

function updateWorldEnemies() {
  for (const e of worldEnemies) {
    if (e.vx == null) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.4 + Math.random() * 0.6;
      e.vx = Math.cos(a) * sp;
      e.vy = Math.sin(a) * sp;
      e.homeX = e.homeX ?? e.x;
      e.homeY = e.homeY ?? e.y;
    }
    e.vx += (Math.random() - 0.5) * 0.08;
    e.vy += (Math.random() - 0.5) * 0.08;
    const dhx = e.x - (e.homeX ?? e.x);
    const dhy = e.y - (e.homeY ?? e.y);
    const homeDist = Math.hypot(dhx, dhy);
    const leash = 160;
    if (homeDist > leash) {
      const pull = (homeDist - leash) * 0.004;
      e.vx -= (dhx / homeDist) * pull;
      e.vy -= (dhy / homeDist) * pull;
    }
    const sp = Math.hypot(e.vx, e.vy);
    const maxSp = 1.2;
    if (sp > maxSp) { e.vx = (e.vx / sp) * maxSp; e.vy = (e.vy / sp) * maxSp; }
    if (sp < 0.15) {
      const a = Math.random() * Math.PI * 2;
      e.vx += Math.cos(a) * 0.3;
      e.vy += Math.sin(a) * 0.3;
    }
    e.x += e.vx;
    e.y += e.vy;
  }
}

function currentFrameOf(data) {
  const frames = data.frames && data.frames.length ? data.frames : (data.pixels ? [data.pixels] : null);
  if (!frames) return null;
  if (frames.length === 1) return frames[0];
  const ms = data.frameMs || FRAME_MS;
  const idx = Math.floor(performance.now() / ms) % frames.length;
  return frames[idx];
}

function drawMonsterFromData(data, x, y, size) {
  const cell = size / GRID;
  const pix = currentFrameOf(data);
  if (!pix) return;
  for (let i = 0; i < GRID * GRID; i++) {
    const c = pix[i];
    if (c) {
      ctx.fillStyle = c;
      ctx.fillRect(x + (i % GRID) * cell, y + Math.floor(i / GRID) * cell, cell, cell);
    }
  }
}

let buttons = [];
let isDrawing = false;
let gridRect = null;

function addButton(label, x, y, w, h, onClick, bg = "#222", fg = "#fff") {
  buttons.push({ label, x, y, w, h, onClick, bg, fg });
}

function drawButton(b) {
  if (b.noDraw) return;
  ctx.fillStyle = b.bg;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = b.fg;
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
}

function hitButton(x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

function paintAt(mx, my) {
  if (!gridRect) return;
  const { x, y, cell } = gridRect;
  const cx = Math.floor((mx - x) / cell);
  const cy = Math.floor((my - y) / cell);
  if (cx < 0 || cx >= GRID || cy < 0 || cy >= GRID) return;
  monster.frames[monster.frameIdx][cy * GRID + cx] = palette[monster.colorIdx];
}

canvas.addEventListener("mousedown", (e) => {
  const x = e.clientX, y = e.clientY;
  const b = hitButton(x, y);
  if (b) { b.onClick(); return; }
  if (scene === "create" && gridRect) {
    const { x: gx, y: gy, size } = gridRect;
    if (x >= gx && x < gx + size && y >= gy && y < gy + size) {
      isDrawing = true;
      paintAt(x, y);
    }
  }
});
canvas.addEventListener("mousemove", (e) => {
  if (isDrawing) paintAt(e.clientX, e.clientY);
});
window.addEventListener("mouseup", () => { isDrawing = false; });

function drawPixelGrid(x, y, size) {
  const cell = size / GRID;
  gridRect = { x, y, size, cell };
  ctx.fillStyle = "#111";
  ctx.fillRect(x, y, size, size);
  const pix = monster.frames[monster.frameIdx];
  for (let i = 0; i < GRID * GRID; i++) {
    const c = pix[i];
    if (c) {
      ctx.fillStyle = c;
      ctx.fillRect(x + (i % GRID) * cell, y + Math.floor(i / GRID) * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "#333";
  ctx.lineWidth = 1;
  for (let i = 0; i <= GRID; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * cell, y);
    ctx.lineTo(x + i * cell, y + size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + i * cell);
    ctx.lineTo(x + size, y + i * cell);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, size, size);
}

function drawPalette(x, y) {
  for (let i = 0; i < palette.length; i++) {
    const col = i % PAL_PER_ROW;
    const row = Math.floor(i / PAL_PER_ROW);
    const px = x + col * (PAL_SW + PAL_GAP);
    const py = y + row * (PAL_SW + PAL_GAP);
    ctx.fillStyle = palette[i];
    ctx.fillRect(px, py, PAL_SW, PAL_SW);
    ctx.strokeStyle = i === monster.colorIdx ? "#fff" : "#555";
    ctx.lineWidth = i === monster.colorIdx ? 4 : 2;
    ctx.strokeRect(px, py, PAL_SW, PAL_SW);
    buttons.push({
      label: "", x: px, y: py, w: PAL_SW, h: PAL_SW, noDraw: true,
      onClick: () => { monster.colorIdx = i; },
    });
  }
}

function drawMiniMonster(x, y, size) {
  const cell = size / GRID;
  ctx.fillStyle = "#111";
  ctx.fillRect(x, y, size, size);
  const pix = currentFrameOf(monster);
  if (pix) {
    for (let i = 0; i < GRID * GRID; i++) {
      const c = pix[i];
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(x + (i % GRID) * cell, y + Math.floor(i / GRID) * cell, cell, cell);
      }
    }
  }
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, size, size);
}

function renderMenu() {
  ctx.fillStyle = "#fff";
  ctx.font = "bold 72px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const titleText = "monster creator";
  const titleX = canvas.width / 2;
  const titleY = canvas.height / 2 - 260;
  ctx.fillText(titleText, titleX, titleY);
  const totalW = ctx.measureText(titleText).width;
  const leftEdge = titleX - totalW / 2;
  const firstOPre = titleText.slice(0, titleText.indexOf("o"));
  const oWidth = ctx.measureText("o").width;
  const firstOX = leftEdge + ctx.measureText(firstOPre).width;
  buttons.push({
    label: "", x: firstOX, y: titleY - 36, w: oWidth, h: 72, noDraw: true,
    onClick: () => {
      if (!story) story = loadStory();
      mergePostGameContent();
      scene = "cutscene-gallery";
    },
  });
  const secondOIdx = titleText.indexOf("o", titleText.indexOf("o") + 1);
  if (secondOIdx !== -1) {
    const secondOPre = titleText.slice(0, secondOIdx);
    const secondOX = leftEdge + ctx.measureText(secondOPre).width;
    buttons.push({
      label: "", x: secondOX, y: titleY - 36, w: oWidth, h: 72, noDraw: true,
      onClick: () => { scene = "vip-dlc-store"; },
    });
  }
  const mWidth = ctx.measureText("m").width;
  buttons.push({
    label: "", x: leftEdge, y: titleY - 36, w: mWidth, h: 72, noDraw: true,
    onClick: () => { scene = "vip-item-store"; },
  });

  const bw = 280, bh = 48;
  const spacing = 56;
  const firstY = canvas.height / 2 - 210;
  addButton("Criar", canvas.width / 2 - bw / 2, firstY, bw, bh, () => { scene = "create"; });
  addButton("Gerenciar Createmons", canvas.width / 2 - bw / 2, firstY + spacing, bw, bh, () => { scene = "gallery"; });
  addButton("Áudios", canvas.width / 2 - bw / 2, firstY + spacing * 2, bw, bh, () => { scene = "audios"; }, "#ff9ac5", "#000");
  addButton("Createdex", canvas.width / 2 - bw / 2, firstY + spacing * 3, bw, bh, () => { scene = "createdex"; createdexSelected = null; }, "#ffb84a", "#000");
  addButton("Loja", canvas.width / 2 - bw / 2, firstY + spacing * 4, bw, bh, () => { coins = loadCoins(); inventory = loadInventory(); scene = "shop"; }, "#ffe45a", "#000");
  addButton("DLC", canvas.width / 2 - bw / 2, firstY + spacing * 5, bw, bh, () => { scene = "dlc"; }, "#d45aff", "#000");
  addButton("História", canvas.width / 2 - bw / 2, firstY + spacing * 6, bw, bh, () => { if (!story) { story = loadStory(); mergePostGameContent(); } scene = "story"; }, "#d45aff", "#000");
  addButton("Jogar", canvas.width / 2 - bw / 2, firstY + spacing * 7, bw, bh, () => { scene = "play"; });
  if (isBossCreatorProfile()) {
    addButton("Meus Bosses", canvas.width / 2 - bw / 2, firstY + spacing * 8, bw, bh, () => { scene = "custom-bosses"; }, "#ff5a5a", "#000");
    addButton("★ VIP", canvas.width / 2 - bw / 2, firstY + spacing * 9, bw, bh, () => { scene = "vip-dlcs"; }, "#ffd74a", "#000");
  }

  ctx.fillStyle = "#ffe45a";
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`$ ${loadCoins()}`, canvas.width / 2, canvas.height - 40);

  const profs = loadProfiles();
  const active = profs.find((p) => p.id === activeProfileId);
  if (active) {
    ctx.fillStyle = "#4aa8ff";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`perfil: ${active.name}`, 20, canvas.height - 20);
  }
  addButton("Trocar perfil", canvas.width - 180, canvas.height - 56, 160, 40,
    () => { resetRuntimeForProfileSwitch(); setActiveProfile(null); scene = "profiles"; },
    "#4aa8ff", "#000");
}

function renderShop() {
  ctx.fillStyle = "#1a1a2a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("loja", canvas.width / 2, 50);

  ctx.fillStyle = "#ffe45a";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(`$ ${coins}`, canvas.width / 2, 90);

  const rowW = 560, rowH = 70, gap = 12;
  const startY = 140;
  const startX = (canvas.width - rowW) / 2;
  for (let i = 0; i < SHOP_ITEMS.length; i++) {
    const it = SHOP_ITEMS[i];
    const y = startY + i * (rowH + gap);
    ctx.fillStyle = "#26263a";
    ctx.fillRect(startX, y, rowW, rowH);
    ctx.strokeStyle = "#666";
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, y, rowW, rowH);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(it.name, startX + 16, y + 24);
    ctx.font = "13px sans-serif";
    ctx.fillStyle = "#bbb";
    ctx.fillText(it.desc, startX + 16, y + 46);

    let owned = "";
    if (it.id === "vacuum") owned = `possui: ${vacuums}`;
    else if (it.id === "megaVacuum") owned = `possui: ${megaVacuums}`;
    else owned = `possui: ${inventory[it.id] || 0}`;
    ctx.fillStyle = "#888";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(owned, startX + rowW - 150, y + 22);

    const canAfford = coins >= it.price;
    addButton(`$ ${it.price}`, startX + rowW - 140, y + 15, 128, 40,
      () => { buyItem(it); }, canAfford ? "#ffe45a" : "#444", "#000");
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function renderCreate() {
  drawWorldBackground();

  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("criar monstro", canvas.width / 2, 40);

  const gridSize = Math.min(canvas.height - 260, 480);
  const gridX = 60;
  const gridY = 90;
  drawPixelGrid(gridX, gridY, gridSize);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("cores", gridX, gridY + gridSize + 24);
  drawPalette(gridX, gridY + gridSize + 36);

  const palRowsW = PAL_PER_ROW * (PAL_SW + PAL_GAP) - PAL_GAP;
  addButton("Limpar", gridX + palRowsW + 20, gridY + gridSize + 36, 110, 40,
    () => { monster.frames[monster.frameIdx].fill(null); });

  const framesY = gridY + gridSize + 126;
  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`frames (${monster.frames.length}/6)`, gridX, framesY);
  const ftSize = 34, ftGap = 6;
  for (let i = 0; i < monster.frames.length; i++) {
    const fx = gridX + i * (ftSize + ftGap);
    const fy = framesY + 8;
    const active = i === monster.frameIdx;
    ctx.fillStyle = "#111";
    ctx.fillRect(fx, fy, ftSize, ftSize);
    const cell = ftSize / GRID;
    const pix = monster.frames[i];
    for (let j = 0; j < GRID * GRID; j++) {
      const c = pix[j];
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(fx + (j % GRID) * cell, fy + Math.floor(j / GRID) * cell, cell, cell);
      }
    }
    ctx.strokeStyle = active ? "#ffb84a" : "#555";
    ctx.lineWidth = active ? 3 : 1;
    ctx.strokeRect(fx, fy, ftSize, ftSize);
    buttons.push({
      label: "", x: fx, y: fy, w: ftSize, h: ftSize, noDraw: true,
      onClick: () => { monster.frameIdx = i; },
    });
    if (monster.frames.length > 1) {
      addButton("×", fx + ftSize - 14, fy - 8, 16, 16, () => {
        monster.frames.splice(i, 1);
        if (monster.frameIdx >= monster.frames.length) monster.frameIdx = monster.frames.length - 1;
      }, "#7a1f1f");
    }
  }
  if (monster.frames.length < 6) {
    const ax = gridX + monster.frames.length * (ftSize + ftGap);
    addButton("+", ax, framesY + 8, ftSize, ftSize, () => {
      const src = monster.frames[monster.frameIdx];
      monster.frames.push([...src]);
      monster.frameIdx = monster.frames.length - 1;
    }, "#2e7d32");
  }

  const curMs = monster.frameMs || FRAME_MS;
  const curIdx = Math.max(0, FRAME_SPEEDS.findIndex((s) => s.ms === curMs));
  const curSpeed = FRAME_SPEEDS[curIdx] || { label: `${curMs}ms` };
  const spdX = gridX + 7 * (ftSize + ftGap) + 16;
  addButton(`vel: ${curSpeed.label}`, spdX, framesY + 8, 180, ftSize, () => {
    const next = (curIdx + 1) % FRAME_SPEEDS.length;
    monster.frameMs = FRAME_SPEEDS[next].ms;
  }, "#ffb84a", "#000");

  const panelX = gridX + gridSize + 50;
  if (superMode) {
    const previewSize = 84;
    const previewX = panelX;
    const previewY = gridY - 108;
    ctx.fillStyle = "#1a1408";
    ctx.fillRect(previewX, previewY, 340, 96);
    ctx.strokeStyle = "#ffd74a";
    ctx.lineWidth = 2;
    ctx.strokeRect(previewX, previewY, 340, 96);
    const basePixels = superMode.baseFrames[0] || new Array(GRID * GRID).fill(null);
    const cell = previewSize / GRID;
    for (let py = 0; py < GRID; py++) {
      for (let px = 0; px < GRID; px++) {
        const c = basePixels[py * GRID + px];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(previewX + 8 + px * cell, previewY + 6 + py * cell, cell, cell);
      }
    }
    ctx.fillStyle = "#ffd74a";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(superMode.baseName, previewX + previewSize + 22, previewY + 32);
    ctx.fillStyle = "#ccc";
    ctx.font = "12px sans-serif";
    ctx.fillText("desenhe a super-forma abaixo", previewX + previewSize + 22, previewY + 54);
    ctx.fillText("salvar = Super " + superMode.baseName, previewX + previewSize + 22, previewY + 72);
  }
  ctx.fillStyle = "#fff";
  ctx.font = "bold 26px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("golpes", panelX, gridY + 10);

  const slotW = 320, slotH = 64, slotGap = 12;
  for (let i = 0; i < 4; i++) {
    const sy = gridY + 30 + i * (slotH + slotGap);
    const m = monster.moves[i];
    let label;
    if (!m) {
      label = `+ Slot ${i + 1}`;
      addButton(label, panelX, sy, slotW, slotH, () => {
        editingSlot = i;
        draftMove = { name: "Golpe", typeIdx: 0, rarityIdx: 0, powerIdx: 1, effect: "none", target: "enemy" };
        scene = "move-editor";
      });
    } else {
      const t = types[m.typeIdx], r = rarities[m.rarityIdx];
      buttons.push({
        label: "", x: panelX, y: sy, w: slotW, h: slotH, noDraw: true,
        onClick: () => {
          editingSlot = i;
          draftMove = { ...m };
          scene = "move-editor";
        },
      });
      ctx.fillStyle = "#222";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.fillRect(panelX, sy, slotW, slotH);
      ctx.strokeRect(panelX, sy, slotW, slotH);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(m.name, panelX + 12, sy + 20);
      ctx.fillStyle = t.color;
      ctx.fillRect(panelX + 12, sy + 34, 70, 20);
      ctx.fillStyle = "#000";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(t.name, panelX + 47, sy + 44);
      ctx.fillStyle = r.color;
      ctx.fillRect(panelX + 90, sy + 34, 80, 20);
      ctx.fillStyle = "#000";
      ctx.fillText(r.name, panelX + 130, sy + 44);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 15px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`Poder ${powers[m.powerIdx]}`, panelX + slotW - 12, sy + 44);
    }
  }

  const attrY = gridY + 30 + 4 * (slotH + slotGap) + 18;
  ctx.fillStyle = "#fff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("tipos & raridade", panelX, attrY);

  const rowH = 44, rowGap = 10;
  const t1 = types[monster.type1];
  addButton(`Tipo 1: ${t1.name}`, panelX, attrY + 14, slotW, rowH,
    () => { monster.type1 = (monster.type1 + 1) % types.length; },
    t1.color, "#000");

  const t2Set = monster.type2 !== -1;
  const t2Label = t2Set ? types[monster.type2].name : "Nenhum";
  const t2Color = t2Set ? types[monster.type2].color : "#444";
  const t2Fg = t2Set ? "#000" : "#fff";
  const t2Y = attrY + 14 + (rowH + rowGap);
  const t2W = t2Set ? slotW - 54 : slotW;
  addButton(`Tipo 2 (opcional): ${t2Label}`, panelX, t2Y, t2W, rowH,
    () => {
      monster.type2 = monster.type2 === types.length - 1 ? -1 : monster.type2 + 1;
    },
    t2Color, t2Fg);
  if (t2Set) {
    addButton("×", panelX + slotW - 44, t2Y, 44, rowH,
      () => { monster.type2 = -1; }, "#7a1f1f");
  }

  const r = rarities[monster.rarityIdx];
  addButton(`Raridade: ${r.name}`, panelX, attrY + 14 + 2 * (rowH + rowGap), slotW, rowH,
    () => { monster.rarityIdx = (monster.rarityIdx + 1) % rarities.length; },
    r.color, "#000");

  const ab = abilities[monster.abilityIdx];
  addButton(`Habilidade: ${ab.name}`, panelX, attrY + 14 + 3 * (rowH + rowGap), slotW, rowH,
    () => { monster.abilityIdx = (monster.abilityIdx + 1) % abilities.length; },
    "#2e7d32");
  if (ab.desc) {
    ctx.fillStyle = "#aaa";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(ab.desc, panelX, attrY + 14 + 3 * (rowH + rowGap) + rowH + 14);
  }

  const hpRowY = attrY + 14 + 4 * (rowH + rowGap) + 18;
  const curHP = monster.maxHP || HP_DEFAULT;
  const hpBtnW = 44;
  addButton("−", panelX, hpRowY, hpBtnW, rowH, () => {
    monster.maxHP = Math.max(HP_MIN, (monster.maxHP || HP_DEFAULT) - HP_STEP);
  }, "#7a1f1f");
  const hpLabelW = slotW - 2 * (hpBtnW + 6);
  addButton(`HP: ${curHP}`, panelX + hpBtnW + 6, hpRowY, hpLabelW, rowH, () => {
    const input = prompt(`HP (${HP_MIN}-${HP_MAX}):`, String(curHP));
    if (input == null) return;
    const n = parseInt(input, 10);
    if (!Number.isFinite(n)) return;
    monster.maxHP = Math.max(HP_MIN, Math.min(HP_MAX, Math.round(n / HP_STEP) * HP_STEP));
  }, "#c14a4a", "#000");
  addButton("+", panelX + slotW - hpBtnW, hpRowY, hpBtnW, rowH, () => {
    monster.maxHP = Math.min(HP_MAX, (monster.maxHP || HP_DEFAULT) + HP_STEP);
  }, "#2e7d32");

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
  const saveLabel = superMode ? "Salvar Super" : "Salvar";
  const saveColor = superMode ? "#ffd74a" : "#2e7d32";
  addButton(saveLabel, 140, 20, 110, 44, () => {
    if (superMode) {
      const arr = loadSaves();
      const idx = arr.findIndex((x) => x.id === superMode.baseId);
      if (idx === -1) { alert("Createmon base não encontrado."); superMode = null; return; }
      arr[idx].superForm = {
        frames: monster.frames.map((f) => [...f]),
        frameMs: monster.frameMs || FRAME_MS,
        maxHP: Math.min(999, Math.floor((arr[idx].maxHP || HP_DEFAULT) * 1.5)),
        levelBoost: 10,
        powerBoost: 2,
      };
      try {
        persistSaves(arr);
        alert(`Super-forma de ${superMode.baseName} criada! Use uma Super Pedra na loja para ativar.`);
        monster.frames = superMode.baseFrames.map((f) => [...f]);
        superMode = null;
      } catch { alert("Storage cheio."); }
      return;
    }
    const name = prompt("Nome do createmon:", "");
    if (!name || !name.trim()) return;
    const arr = loadSaves();
    arr.push(snapshotMonster(name.trim().slice(0, 24)));
    persistSaves(arr);
  }, saveColor, "#000");
  addButton("Novo", 260, 20, 110, 44, () => {
    if (confirm("Limpar o createmon atual?")) { resetMonster(); superMode = null; }
  }, "#555");
  addButton("Carregar", 380, 20, 110, 44, () => { loadPickerReturnScene = "create"; scene = "load-picker"; }, "#5aa8ff", "#000");
  if (isBossCreatorProfile()) {
    addButton("Salvar Boss", 660, 20, 140, 44, () => {
      const name = prompt("Nome do boss:", "");
      if (!name || !name.trim()) return;
      const lvlIn = prompt("Nível (1–60):", "35");
      const hpIn = prompt("HP máx (100–999):", "400");
      const powerIn = prompt("Power (0–7):", "6");
      const level = Math.max(1, Math.min(60, parseInt(lvlIn, 10) || 35));
      const maxHP = Math.max(100, Math.min(999, parseInt(hpIn, 10) || 400));
      const powerIdx = Math.max(0, Math.min(powers.length - 1, parseInt(powerIn, 10) || 6));
      const snap = snapshotMonster(name.trim().slice(0, 24));
      snap.rarityIdx = 3;
      snap.level = level;
      snap.maxHP = maxHP;
      snap.moves = snap.moves.map((m, i) => {
        if (!m) return null;
        const nm = { ...m };
        if (i === 0) { nm.powerIdx = powerIdx; nm.rarityIdx = 3; }
        return nm;
      });
      if (!snap.moves[0]) snap.moves[0] = { name: name + " Golpe", typeIdx: snap.type1, rarityIdx: 3, powerIdx };
      snap.isCustomBoss = true;
      const arr = loadCustomBosses();
      arr.push(snap);
      if (persistCustomBosses(arr)) alert(`Boss "${snap.name}" salvo! Acesse via menu "Meus Bosses".`);
      else alert("Storage cheio.");
    }, "#ff5a5a", "#000");
  }
  if (loadDLC().superForms && !superMode) {
    addButton("Super", 500, 20, 110, 44, () => {
      const saves = loadSaves().filter((s) => s.moves && s.moves[0]);
      if (saves.length === 0) { alert("Salve um createmon base primeiro."); return; }
      const listed = saves.map((s, i) => `${i + 1}. ${s.name}${s.superForm ? " (já tem super)" : ""}`).join("\n");
      const pick = prompt("Qual createmon receberá a super-forma? Digite o número:\n\n" + listed, "1");
      const idx = parseInt(pick, 10) - 1;
      if (!Number.isFinite(idx) || idx < 0 || idx >= saves.length) return;
      const base = saves[idx];
      if (base.superForm && !confirm(`Substituir a super-forma existente de ${base.name}?`)) return;
      superMode = {
        baseId: base.id,
        baseName: base.name,
        baseFrames: monster.frames.map((f) => [...f]),
      };
      monster.frames = [new Array(GRID * GRID).fill(null)];
      monster.frameIdx = 0;
    }, "#ffd74a", "#000");
  }
  if (superMode) {
    addButton("Cancelar Super", 500, 20, 150, 44, () => {
      if (!confirm("Descartar a super-forma?")) return;
      monster.frames = superMode.baseFrames.map((f) => [...f]);
      superMode = null;
    }, "#7a1f1f");
  }
}

function renderMoveEditor() {
  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`editar golpe — slot ${editingSlot + 1}`, canvas.width / 2, 50);

  const cx = canvas.width / 2;
  let y = 120;
  const rowW = 520, rowH = 60;

  ctx.fillStyle = "#fff";
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("Nome:", cx - rowW / 2, y + rowH / 2);
  addButton(draftMove.name, cx - rowW / 2 + 110, y, rowW - 110, rowH, () => {
    const n = prompt("Nome do golpe:", draftMove.name);
    if (n && n.trim()) draftMove.name = n.trim().slice(0, 20);
  });

  y += rowH + 16;
  ctx.fillStyle = "#fff";
  ctx.fillText("Tipo:", cx - rowW / 2, y + rowH / 2);
  const t = types[draftMove.typeIdx];
  addButton(t.name, cx - rowW / 2 + 110, y, rowW - 110, rowH,
    () => { draftMove.typeIdx = (draftMove.typeIdx + 1) % types.length; },
    t.color, "#000");

  y += rowH + 16;
  ctx.fillStyle = "#fff";
  ctx.fillText("Raridade:", cx - rowW / 2, y + rowH / 2);
  const r = rarities[draftMove.rarityIdx];
  addButton(r.name, cx - rowW / 2 + 110, y, rowW - 110, rowH,
    () => { draftMove.rarityIdx = (draftMove.rarityIdx + 1) % rarities.length; },
    r.color, "#000");

  y += rowH + 16;
  ctx.fillStyle = "#fff";
  ctx.fillText("Poder:", cx - rowW / 2, y + rowH / 2);
  addButton(`${powers[draftMove.powerIdx]}`, cx - rowW / 2 + 110, y, rowW - 110, rowH,
    () => { draftMove.powerIdx = (draftMove.powerIdx + 1) % powers.length; });

  y += rowH + 16;
  ctx.fillStyle = "#fff";
  ctx.fillText("Efeito:", cx - rowW / 2, y + rowH / 2);
  const curEff = draftMove.effect || "none";
  const effIdx = Math.max(0, MOVE_EFFECTS.findIndex((e) => e.id === curEff));
  const effObj = MOVE_EFFECTS[effIdx];
  addButton(effObj.name, cx - rowW / 2 + 110, y, rowW - 110, rowH,
    () => { draftMove.effect = MOVE_EFFECTS[(effIdx + 1) % MOVE_EFFECTS.length].id; },
    "#8a2adc", "#fff");

  y += rowH + 16;
  ctx.fillStyle = "#fff";
  ctx.fillText("Alvo:", cx - rowW / 2, y + rowH / 2);
  const curTgt = draftMove.target || "enemy";
  const tgtIdx = Math.max(0, MOVE_TARGETS.findIndex((t2) => t2.id === curTgt));
  const tgtObj = MOVE_TARGETS[tgtIdx];
  const tgtDisabled = (draftMove.effect || "none") === "none";
  addButton(tgtObj.name, cx - rowW / 2 + 110, y, rowW - 110, rowH,
    () => { if (!tgtDisabled) draftMove.target = MOVE_TARGETS[(tgtIdx + 1) % MOVE_TARGETS.length].id; },
    tgtDisabled ? "#333" : "#4aa8ff", "#000");

  y += rowH + 12;
  ctx.fillStyle = "#aaa";
  ctx.font = "13px sans-serif";
  ctx.fillText(effObj.desc, cx - rowW / 2, y + 12);

  y += 36;
  addButton("Salvar", cx - 170, y, 150, 56, () => {
    const toSave = { ...draftMove };
    toSave.effect = toSave.effect || "none";
    toSave.target = toSave.target || "enemy";
    monster.moves[editingSlot] = toSave;
    scene = "create";
  }, "#2e7d32");
  addButton("Apagar", cx + 20, y, 150, 56, () => {
    monster.moves[editingSlot] = null;
    scene = "create";
  }, "#7a1f1f");

  addButton("Cancelar", 20, 20, 130, 44, () => { scene = "create"; });
}

function drawWorldBackground() {
  ctx.fillStyle = "#0f1a14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tile = 64 * camera.zoom;
  const ox = -(((camera.x * camera.zoom) % tile) + tile) % tile;
  const oy = -(((camera.y * camera.zoom) % tile) + tile) % tile;
  ctx.strokeStyle = "#1f3a2a";
  ctx.lineWidth = 1;
  for (let x = ox; x < canvas.width; x += tile) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = oy; y < canvas.height; y += tile) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function worldToScreen(wx, wy) {
  return {
    x: canvas.width / 2 + (wx - camera.x) * camera.zoom,
    y: canvas.height / 2 + (wy - camera.y) * camera.zoom,
  };
}

function renderPlay() {
  ensureWorldInit();
  syncEchoWorld();
  spawnPeriodicWild();
  updateWorldEnemies();
  drawWorldBackground();

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  for (const e of worldEnemies) {
    drawMonsterFromData(e.data, e.x - 40, e.y - 40, 80);
  }
  drawPerson(camera.x - 40, camera.y - 40, 80);

  ctx.restore();

  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const e of worldEnemies) {
    const s = worldToScreen(e.x, e.y - 50);
    const made = e.data.isPlayerMade;
    ctx.fillStyle = made ? "rgba(212,90,255,0.75)" : "rgba(0,0,0,0.6)";
    ctx.fillRect(s.x - 70, s.y - 14, 140, 18);
    ctx.fillStyle = "#fff";
    const tag = made ? "★ " : "";
    ctx.fillText(`${tag}${e.data.name} · ${types[e.data.type1].name}`, s.x, s.y);
  }

  if (encounterCooldown > 0) encounterCooldown--;
  if (encounterCooldown === 0) {
    for (const e of worldEnemies) {
      const dx = e.x - camera.x, dy = e.y - camera.y;
      if (dx * dx + dy * dy < 70 * 70) {
        startBattle(e);
        break;
      }
    }
  }

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(20, 70, 260, 92);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`você: ${playerStarter.name}`, 32, 92);
  const pt = types[playerStarter.type1];
  ctx.fillStyle = pt.color;
  ctx.fillRect(32, 100, 70, 20);
  ctx.fillStyle = "#000";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(pt.name, 67, 110);
  const pm = playerStarter.moves[0];
  ctx.fillStyle = "#fff";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`golpe: ${pm.name} (${powers[pm.powerIdx]})`, 32, 138);
  ctx.fillStyle = "#aaa";
  ctx.font = "11px sans-serif";
  ctx.fillText("inicial gerado por IA", 32, 154);

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(canvas.width - 280, canvas.height - 90, 260, 70);
  ctx.fillStyle = "#fff";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("mover: WASD / setas   zoom: Q/E ou scroll", canvas.width - 268, canvas.height - 66);
  ctx.fillText(`$ ${coins}   asp: ${vacuums}   mega: ${megaVacuums}   inimigos: ${worldEnemies.length}`, canvas.width - 268, canvas.height - 48);
  ctx.fillText("encoste num inimigo pra batalhar", canvas.width - 268, canvas.height - 30);

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function startBattle(encounter) {
  const eHP = effectiveHP(encounter.data);
  const pHP = effectiveHP(playerStarter);
  battle = {
    encounter,
    enemyMax: eHP,
    playerMax: pHP,
    enemyHP: eHP,
    playerHP: pHP,
    log: encounter.data && encounter.data.isEcho
      ? [`Um ${encounter.data.name} selvagem (nv ${encounter.data.level || 1}) apareceu!`, `"cre-ta-mon... cre-ta-mon... cre-ta-mon..."`]
      : [`Um ${encounter.data.name} selvagem (nv ${encounter.data.level || 1}) apareceu!`],
    busy: false,
    ended: null,
    swapping: false,
    playerStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
    enemyStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
  };
  scene = "battle";
  playSound(encounter.data);
  startBattleMusic();
}

function pushLog(line) {
  battle.log.push(line);
  if (battle.log.length > 4) battle.log.shift();
}

function abilityOf(c) { return abilities[c.abilityIdx ?? 0]; }

function resolveHit(attacker, defender, baseDmg, attHP, attMax, move, attStatus, defStatus) {
  const att = abilityOf(attacker);
  const def = abilityOf(defender);
  if (def.name === "Ágil" && Math.random() < 0.2) {
    return { dmg: 0, dodged: true, crit: false, drain: 0, counter: 0, eff: 1 };
  }
  let dmg = baseDmg;
  let crit = false;
  if (att.name === "Fúria" && attHP / attMax < 0.5) dmg = Math.floor(dmg * 1.25);
  if (att.name === "Sortudo" && Math.random() < 0.15) { dmg *= 2; crit = true; }
  if (def.name === "Couraça") dmg = Math.floor(dmg * 0.7);
  if (attStatus && attStatus.boost > 0) dmg = Math.floor(dmg * 1.3);
  if (attStatus && attStatus.weaken > 0) dmg = Math.floor(dmg * 0.7);
  if (defStatus && defStatus.shield > 0) dmg = Math.floor(dmg * 0.5);
  const eff = move ? typeEffectiveness(move.typeIdx, defender) : 1;
  dmg = Math.max(1, Math.floor(dmg * eff));
  const drain = att.name === "Drenar" ? Math.floor(dmg * 0.2) : 0;
  const counter = def.name === "Contra-Ataque" ? Math.floor(dmg * 0.25) : 0;
  return { dmg, dodged: false, crit, drain, counter, eff };
}

function applyMoveEffect(move, userSide, enemySide) {
  if (!move || !move.effect || move.effect === "none") return;
  const onSelf = move.target === "self";
  const targetSide = onSelf ? userSide : enemySide;
  const targetStatus = targetSide.status;
  switch (move.effect) {
    case "heal": {
      const amt = Math.floor(targetSide.max * 0.2);
      const heal = Math.min(amt, targetSide.max - targetSide.hp);
      if (heal > 0) {
        targetSide.hp += heal;
        if (onSelf) battle.playerHP = userSide.hp;
        else battle.enemyHP = enemySide.hp;
        pushLog(`${targetSide.name} curou ${heal} HP.`);
      }
      break;
    }
    case "poison":
      targetStatus.poison = 3;
      pushLog(`${targetSide.name} foi envenenado!`);
      break;
    case "shield":
      targetStatus.shield = 2;
      pushLog(`${targetSide.name} ergueu uma barreira!`);
      break;
    case "boost":
      targetStatus.boost = 3;
      pushLog(`${targetSide.name} ficou mais forte!`);
      break;
    case "weaken":
      targetStatus.weaken = 3;
      pushLog(`${targetSide.name} ficou enfraquecido!`);
      break;
  }
}

function tickStatus(status, name, side) {
  let died = false;
  if (status.poison > 0) {
    const dmg = Math.max(1, Math.floor(side.max * 0.05));
    side.hp = Math.max(0, side.hp - dmg);
    if (side === battle._playerSide) battle.playerHP = side.hp;
    else battle.enemyHP = side.hp;
    pushLog(`${name} sofreu ${dmg} de veneno.`);
    status.poison--;
    if (side.hp <= 0) died = true;
  }
  if (status.shield > 0) status.shield--;
  if (status.boost > 0) status.boost--;
  if (status.weaken > 0) status.weaken--;
  return died;
}

function applyRegen() {
  if (abilityOf(playerStarter).name === "Regeneração" && battle.playerHP > 0 && battle.playerHP < battle.playerMax) {
    const heal = Math.min(5, battle.playerMax - battle.playerHP);
    battle.playerHP += heal;
    pushLog(`${playerStarter.name} regenerou ${heal} HP.`);
  }
  const enemy = battle.encounter.data;
  if (abilityOf(enemy).name === "Regeneração" && battle.enemyHP > 0 && battle.enemyHP < battle.enemyMax) {
    const heal = Math.min(5, battle.enemyMax - battle.enemyHP);
    battle.enemyHP += heal;
    pushLog(`${enemy.name} regenerou ${heal} HP.`);
  }
}

function doPlayerAttack() {
  if (battle.busy || battle.ended) return;
  battle.busy = true;
  const move = playerStarter.moves[0];
  const enemy = battle.encounter.data;
  const playerSide = { name: playerStarter.name, hp: battle.playerHP, max: battle.playerMax, status: battle.playerStatus };
  const enemySide = { name: enemy.name, hp: battle.enemyHP, max: battle.enemyMax, status: battle.enemyStatus };
  battle._playerSide = playerSide;
  battle._enemySide = enemySide;
  const baseDmg = effectivePower(playerStarter, move) + Math.floor(Math.random() * 8);
  const r = resolveHit(playerStarter, enemy, baseDmg, battle.playerHP, battle.playerMax, move, battle.playerStatus, battle.enemyStatus);

  if (r.dodged) {
    pushLog(`${enemy.name} esquivou!`);
  } else {
    battle.enemyHP = Math.max(0, battle.enemyHP - r.dmg);
    enemySide.hp = battle.enemyHP;
    pushLog(`Você usou ${move.name}! ${r.crit ? "CRÍTICO! " : ""}${r.dmg} de dano.`);
    if (r.eff > 3.5) pushLog("Hiper efetivo!");
    else if (r.eff > 1.01) pushLog("Super efetivo!");
    else if (r.eff < 0.99) pushLog("Pouco efetivo...");
    if (r.drain > 0) {
      const heal = Math.min(r.drain, battle.playerMax - battle.playerHP);
      if (heal > 0) { battle.playerHP += heal; playerSide.hp = battle.playerHP; pushLog(`Drenou ${heal} HP.`); }
    }
    if (r.counter > 0 && battle.enemyHP > 0) {
      battle.playerHP = Math.max(0, battle.playerHP - r.counter);
      playerSide.hp = battle.playerHP;
      pushLog(`${enemy.name} refletiu ${r.counter} de dano!`);
    }
    applyMoveEffect(move, playerSide, enemySide);
  }

  setTimeout(() => {
    if (!battle) return;
    if (battle.enemyHP <= 0) {
      pushLog(`${enemy.name} foi derrotado!`);
      onBattleWin(playerStarter);
      battle.ended = "win"; battle.busy = false; return;
    }
    if (battle.playerHP <= 0) {
      pushLog("Seu createmon desmaiou..."); battle.ended = "lose"; battle.busy = false; return;
    }
    const em = enemy.moves[0];
    const baseE = effectivePower(enemy, em) + Math.floor(Math.random() * 8);
    const er = resolveHit(enemy, playerStarter, baseE, battle.enemyHP, battle.enemyMax, em, battle.enemyStatus, battle.playerStatus);
    if (er.dodged) {
      pushLog(`Você esquivou!`);
    } else {
      battle.playerHP = Math.max(0, battle.playerHP - er.dmg);
      playerSide.hp = battle.playerHP;
      pushLog(`${enemy.name} usou ${em.name}! ${er.crit ? "CRÍTICO! " : ""}${er.dmg} de dano.`);
      if (er.eff > 3.5) pushLog("Hiper efetivo!");
      else if (er.eff > 1.01) pushLog("Super efetivo!");
      else if (er.eff < 0.99) pushLog("Pouco efetivo...");
      if (er.drain > 0) {
        const heal = Math.min(er.drain, battle.enemyMax - battle.enemyHP);
        if (heal > 0) { battle.enemyHP += heal; enemySide.hp = battle.enemyHP; }
      }
      if (er.counter > 0 && battle.playerHP > 0) {
        battle.enemyHP = Math.max(0, battle.enemyHP - er.counter);
        enemySide.hp = battle.enemyHP;
        pushLog(`${playerStarter.name} refletiu ${er.counter} de dano!`);
      }
      applyMoveEffect(em, enemySide, playerSide);
    }
    if (battle.playerHP <= 0) {
      pushLog("Seu createmon desmaiou..."); battle.ended = "lose"; battle.busy = false; return;
    }
    if (battle.enemyHP <= 0) {
      pushLog(`${enemy.name} foi derrotado!`);
      onBattleWin(playerStarter);
      battle.ended = "win"; battle.busy = false; return;
    }
    tickStatus(battle.playerStatus, playerStarter.name, playerSide);
    tickStatus(battle.enemyStatus, enemy.name, enemySide);
    if (battle.playerHP <= 0) { pushLog("Seu createmon desmaiou..."); battle.ended = "lose"; battle.busy = false; return; }
    if (battle.enemyHP <= 0) {
      pushLog(`${enemy.name} foi derrotado!`);
      onBattleWin(playerStarter);
      battle.ended = "win"; battle.busy = false; return;
    }
    applyRegen();
    battle.busy = false;
  }, 500);
}

function restorePreSuperStarter() {
  if (!battle || !battle.preSuperStarter) return;
  const ps = battle.preSuperStarter;
  playerStarter.frames = ps.frames.map((f) => [...f]);
  playerStarter.frameMs = ps.frameMs;
  if (ps.moves) playerStarter.moves = ps.moves.map((m) => (m ? { ...m } : null));
  playerStarter.rarityIdx = ps.rarityIdx;
  playerStarter.level = ps.level;
  playerStarter.maxHP = ps.maxHP;
  playerStarter.isSuper = ps.isSuper;
  battle.preSuperStarter = null;
}

function endBattle() {
  restorePreSuperStarter();
  const outcome = battle.ended;
  const wasArena = !!battle.arenaMode;
  const wasBoss = !!battle.storyBoss;
  const wasSurvival = !!battle.survivalMode;
  const wasCustomBoss = !!battle.customBoss;
  if (wasBoss) {
    battle = null;
    scene = "story";
    return;
  }
  if (wasCustomBoss) {
    battle = null;
    scene = "custom-bosses";
    return;
  }
  if (wasSurvival) {
    if (outcome === "win") {
      survivalState.stage++;
      survivalState.coinsEarned += 30;
      survivalState.playerHpAtStart = battle.playerHP;
      addCoins(30);
      startSurvivalBattle();
      return;
    } else {
      alert(`Sobrevivência: ${survivalState.stage - 1} ondas vencidas. Total +${survivalState.coinsEarned} $.`);
      survivalState = null;
      battle = null;
      scene = "menu";
      return;
    }
  }
  if (wasArena && outcome === "win") {
    if (arenaState.stage < arenaState.total) {
      arenaState.stage++;
      const fullHP = effectiveHP(playerStarter);
      startArenaBattle();
      battle.playerMax = fullHP;
      battle.playerHP = fullHP;
      pushLog(`${playerStarter.name} foi curado antes da próxima etapa.`);
      return;
    } else {
      const reward = arenaState.rewardBase;
      addCoins(reward);
      inventory.revive = (inventory.revive || 0) + 1;
      saveInventory();
      alert(`Arena completa! +${reward} moedas e +1 Revive.`);
      arenaState = null;
      battle = null;
      scene = "menu";
      return;
    }
  }
  if (wasArena && outcome === "lose") {
    alert(`Arena encerrada na etapa ${arenaState.stage}.`);
    arenaState = null;
    battle = null;
    scene = "menu";
    return;
  }
  if (outcome === "win" || outcome === "caught") {
    worldEnemies = worldEnemies.filter((e) => e.id !== battle.encounter.id);
  }
  encounterCooldown = 30;
  battle = null;
  if (outcome === "lose") {
    playerStarter = null;
    worldEnemies = [];
    scene = "menu";
  } else {
    scene = "play";
  }
}

function catchChance(enemy) {
  const hpPct = battle.enemyHP / battle.enemyMax;
  const base = (1 - hpPct) * 0.75 + 0.15;
  const rarityMult = [1.0, 0.75, 0.5, 0.3][enemy.rarityIdx] ?? 1.0;
  return Math.min(0.95, Math.max(0.05, base * rarityMult));
}

function doSwap(idx) {
  if (battle.busy || battle.ended) return;
  battle.busy = true;
  battle.swapping = false;
  const incoming = caughtTeam[idx];
  caughtTeam[idx] = playerStarter;
  const outgoing = playerStarter;
  playerStarter = incoming;
  const newMax = effectiveHP(incoming);
  battle.playerMax = newMax;
  battle.playerHP = newMax;
  pushLog(`${outgoing.name} voltou. Vai, ${incoming.name} (nv ${incoming.level || 1})!`);
  playSound(incoming);
  setTimeout(() => {
    if (!battle) return;
    const em = battle.encounter.data.moves[0];
    const edmg = effectivePower(battle.encounter.data, em) + Math.floor(Math.random() * 8);
    battle.playerHP = Math.max(0, battle.playerHP - edmg);
    pushLog(`${battle.encounter.data.name} usou ${em.name}! Causou ${edmg} de dano.`);
    if (battle.playerHP <= 0) {
      pushLog("Seu createmon desmaiou...");
      battle.ended = "lose";
    }
    battle.busy = false;
  }, 500);
}

function usePotion(kind) {
  if (!battle || battle.busy || battle.ended) return;
  if ((inventory[kind] || 0) <= 0) return;
  const heal = kind === "bigPotion" ? battle.playerMax - battle.playerHP : Math.min(50, battle.playerMax - battle.playerHP);
  if (heal <= 0) { pushLog("Já está com HP cheio."); return; }
  inventory[kind]--;
  saveInventory();
  battle.busy = true;
  battle.playerHP += heal;
  pushLog(`${kind === "bigPotion" ? "Super poção" : "Poção"} curou ${heal} HP.`);
  setTimeout(() => {
    if (!battle) return;
    const em = battle.encounter.data.moves[0];
    const baseE = effectivePower(battle.encounter.data, em) + Math.floor(Math.random() * 8);
    const er = resolveHit(battle.encounter.data, playerStarter, baseE, battle.enemyHP, battle.enemyMax, em);
    if (er.dodged) pushLog("Você esquivou!");
    else {
      battle.playerHP = Math.max(0, battle.playerHP - er.dmg);
      pushLog(`${battle.encounter.data.name} usou ${em.name}! ${er.dmg} de dano.`);
    }
    if (battle.playerHP <= 0) { pushLog("Seu createmon desmaiou..."); battle.ended = "lose"; }
    battle.busy = false;
  }, 500);
}

function useRevive() {
  if (!battle || battle.ended !== "lose") return;
  if ((inventory.revive || 0) <= 0) return;
  inventory.revive--;
  saveInventory();
  const newMax = effectiveHP(playerStarter);
  battle.playerMax = newMax;
  battle.playerHP = Math.floor(newMax / 2);
  battle.ended = null;
  pushLog(`${playerStarter.name} foi revivido!`);
}

function findAnySuperForm() {
  if (playerStarter && playerStarter.superForm) return playerStarter.superForm;
  const carrier = loadSaves().find((s) => s && s.superForm);
  return carrier ? carrier.superForm : null;
}

function activateBattleSuper() {
  if (!battle || battle.ended || battle.busy || battle.superActivated) return;
  if ((inventory.superStone || 0) < 1) { pushLog("Sem Super Pedras."); return; }
  const sf = findAnySuperForm();
  if (!sf) return;
  inventory.superStone = (inventory.superStone || 0) - 1;
  saveInventory();
  battle.superActivated = true;
  battle.busy = true;
  battle.preSuperStarter = {
    frames: playerStarter.frames.map((f) => [...f]),
    frameMs: playerStarter.frameMs,
    moves: playerStarter.moves ? playerStarter.moves.map((m) => (m ? { ...m } : null)) : null,
    rarityIdx: playerStarter.rarityIdx,
    level: playerStarter.level,
    maxHP: playerStarter.maxHP,
    isSuper: !!playerStarter.isSuper,
  };
  playerStarter.frames = sf.frames.map((f) => [...f]);
  playerStarter.frameMs = sf.frameMs || playerStarter.frameMs || FRAME_MS;
  if (playerStarter.moves && playerStarter.moves[0]) {
    playerStarter.moves = playerStarter.moves.map((m) => (m ? { ...m } : null));
    playerStarter.moves[0].name = "Super " + (playerStarter.moves[0].name || "Golpe");
    playerStarter.moves[0].powerIdx = Math.min(powers.length - 1, (playerStarter.moves[0].powerIdx || 0) + (sf.powerBoost || 2));
    playerStarter.moves[0].rarityIdx = 3;
  }
  const oldMax = battle.playerMax;
  const hpRatio = oldMax > 0 ? battle.playerHP / oldMax : 1;
  playerStarter.rarityIdx = 3;
  playerStarter.level = (playerStarter.level || 1) + (sf.levelBoost || 10);
  playerStarter.maxHP = sf.maxHP || Math.min(999, Math.floor((playerStarter.maxHP || HP_DEFAULT) * 1.5));
  playerStarter.isSuper = true;
  const newMax = effectiveHP(playerStarter);
  battle.playerMax = newMax;
  battle.playerHP = Math.min(newMax, Math.max(1, Math.floor(newMax * hpRatio)));
  pushLog(`${playerStarter.name} ativou a Super-Forma!`);
  setTimeout(() => { if (battle) battle.busy = false; }, 500);
}

function performCapture(enemy) {
  const captured = {
    id: Date.now() + Math.random(),
    name: enemy.name,
    frames: (enemy.frames && enemy.frames.length
      ? enemy.frames.map((f) => [...f])
      : enemy.pixels ? [[...enemy.pixels]] : [new Array(GRID * GRID).fill(null)]),
    type1: enemy.type1,
    type2: enemy.type2 ?? -1,
    rarityIdx: enemy.rarityIdx,
    abilityIdx: enemy.abilityIdx ?? 0,
    moves: enemy.moves.map((m) => (m ? { ...m } : null)),
    audioData: enemy.audioData ?? null,
    noteSequence: enemy.noteSequence ? [...enemy.noteSequence] : null,
    noteSpeed: enemy.noteSpeed ?? DEFAULT_SPEED,
    noteTracks: enemy.noteTracks ? enemy.noteTracks.map((t) => ({ seq: [...t.seq], speed: t.speed })) : null,
    frameMs: enemy.frameMs || FRAME_MS,
    maxHP: enemy.maxHP || HP_DEFAULT,
    level: enemy.level || 1,
    xp: enemy.xp || 0,
    captured: true,
  };
  caughtTeam.push({ ...captured });
  persistCaught();
  onStoryCapture(!!enemy.isEcho);
}

function doVacuum(isMega) {
  if (battle.busy || battle.ended) return;
  if (isMega ? megaVacuums <= 0 : vacuums <= 0) {
    pushLog(isMega ? "Sem mega aspiradores!" : "Sem aspiradores!");
    return;
  }
  battle.busy = true;
  if (isMega) { megaVacuums--; saveMegaVacuumsCount(); } else { vacuums--; saveVacuumsCount(); }
  const enemy = battle.encounter.data;
  const base = catchChance(enemy);
  const p = isMega ? Math.min(0.98, base + 0.4) : base;
  pushLog(`${isMega ? "Mega aspirador" : "Aspirador"} em ${enemy.name}... (${Math.round(p * 100)}%)`);
  setTimeout(() => {
    if (!battle) return;
    if (Math.random() < p) {
      performCapture(enemy);
      pushLog(`${enemy.name} foi capturado!`);
      playSound(enemy);
      battle.ended = "caught";
      battle.busy = false;
      return;
    }
    pushLog(`${enemy.name} escapou do ${isMega ? "mega aspirador" : "aspirador"}!`);
    battle.busy = false;
  }, 500);
}

function drawHPBar(x, y, w, h, hp, max) {
  ctx.fillStyle = "#333";
  ctx.fillRect(x, y, w, h);
  const pct = hp / max;
  ctx.fillStyle = pct > 0.5 ? "#4acb63" : pct > 0.2 ? "#f5d33a" : "#ff5a5a";
  ctx.fillRect(x, y, w * pct, h);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`${hp} / ${max}`, x + w - 8, y + h / 2);
}

function drawXPBar(x, y, w, h, mon) {
  const lv = mon.level || 1;
  const atMax = lv >= LEVEL_MAX;
  const need = atMax ? 1 : xpToNext(lv);
  const cur = atMax ? 1 : (mon.xp || 0);
  ctx.fillStyle = "#222";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#5acbff";
  ctx.fillRect(x, y, w * Math.min(1, cur / need), h);
  ctx.strokeStyle = "#888";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

function renderBattle() {
  ctx.fillStyle = "#1a0f2a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cx = canvas.width / 2;
  const enemy = battle.encounter.data;

  ctx.fillStyle = "#fff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`${enemy.name}  Nv ${enemy.level || 1}`, 80, 90);
  ctx.font = "13px sans-serif";
  ctx.fillStyle = types[enemy.type1].color;
  ctx.fillRect(80, 100, 70, 20);
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.fillText(types[enemy.type1].name, 115, 114);
  drawHPBar(80, 130, 280, 20, battle.enemyHP, battle.enemyMax);
  ctx.fillStyle = "#2e7d32";
  ctx.fillRect(80, 156, 140, 20);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`hab: ${abilityOf(enemy).name}`, 150, 170);
  drawMonsterFromData(enemy, cx + 120, 60, 180);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${playerStarter.name}  Nv ${playerStarter.level || 1}`, 80, canvas.height - 260);
  ctx.font = "13px sans-serif";
  ctx.fillStyle = types[playerStarter.type1].color;
  ctx.fillRect(80, canvas.height - 250, 70, 20);
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.fillText(types[playerStarter.type1].name, 115, canvas.height - 236);
  drawHPBar(80, canvas.height - 220, 280, 20, battle.playerHP, battle.playerMax);
  drawXPBar(80, canvas.height - 228, 280, 6, playerStarter);
  ctx.fillStyle = "#2e7d32";
  ctx.fillRect(80, canvas.height - 194, 140, 20);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`hab: ${abilityOf(playerStarter).name}`, 150, canvas.height - 180);
  drawMonsterFromData(playerStarter, cx - 300, canvas.height - 260, 180);

  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(40, canvas.height - 180, canvas.width - 80, 100);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, canvas.height - 180, canvas.width - 80, 100);
  ctx.fillStyle = "#fff";
  ctx.font = "15px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (let i = 0; i < battle.log.length; i++) {
    ctx.fillText(battle.log[i], 56, canvas.height - 158 + i * 22);
  }

  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(canvas.width - 230, 60, 200, 100);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`moedas: ${coins}`, canvas.width - 218, 76);
  ctx.fillText(`aspiradores: ${vacuums}`, canvas.width - 218, 96);
  ctx.fillText(`mega aspiradores: ${megaVacuums}`, canvas.width - 218, 116);
  ctx.fillText(`poção ${inventory.potion} · super ${inventory.bigPotion} · revive ${inventory.revive}`, canvas.width - 218, 140);

  const move = playerStarter.moves[0];
  if (!battle.ended && !battle.swapping) {
    const bw = 180, bgap = 10;
    const totalBw = bw * 5 + bgap * 4;
    const startBx = (canvas.width - totalBw) / 2;
    const by = canvas.height - 60;
    const byTop = canvas.height - 118;
    addButton(`Poção (${inventory.potion})`, startBx + (bw + bgap), byTop, bw, 48,
      () => usePotion("potion"),
      battle.busy || inventory.potion <= 0 ? "#444" : "#5aff8a", "#000");
    addButton(`Super Poção (${inventory.bigPotion})`, startBx + (bw + bgap) * 2, byTop, bw, 48,
      () => usePotion("bigPotion"),
      battle.busy || inventory.bigPotion <= 0 ? "#444" : "#4acb63", "#000");
    addButton(`${move.name} (${powers[move.powerIdx]})`, startBx, by, bw, 48, doPlayerAttack,
      battle.busy ? "#444" : types[move.typeIdx].color, "#000");
    addButton(`Aspirador (${vacuums})`, startBx + (bw + bgap), by, bw, 48,
      () => doVacuum(false),
      battle.busy || vacuums <= 0 ? "#444" : "#4aa8ff", "#000");
    addButton(`Mega Asp. (${megaVacuums})`, startBx + (bw + bgap) * 2, by, bw, 48,
      () => doVacuum(true),
      battle.busy || megaVacuums <= 0 ? "#444" : "#d45aff", "#000");
    const canSwap = caughtTeam.length > 0 && !battle.busy;
    addButton(`Trocar (${caughtTeam.length})`, startBx + (bw + bgap) * 3, by, bw, 48,
      () => { if (canSwap) battle.swapping = true; },
      canSwap ? "#ffb84a" : "#444", "#000");
    const anySuper = !battle.superActivated && !!findAnySuperForm();
    if (anySuper) {
      const stones = inventory.superStone || 0;
      const label = stones > 0 ? `SUPER (${stones})` : "SUPER (loja)";
      addButton(label, 80, canvas.height - 294, 120, 36, activateBattleSuper,
        battle.busy || stones <= 0 ? "#444" : "#ffd74a", "#000");
    }
    addButton("Fugir", startBx + (bw + bgap) * 4, by, bw, 48, () => {
      if (battle.busy) return;
      restorePreSuperStarter();
      encounterCooldown = 60;
      battle = null;
      scene = "play";
    }, "#7a1f1f");
  } else if (battle.swapping) {
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect(40, 200, canvas.width - 80, canvas.height - 280);
    ctx.strokeStyle = "#ffb84a";
    ctx.lineWidth = 3;
    ctx.strokeRect(40, 200, canvas.width - 80, canvas.height - 280);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("escolha um createmon capturado", canvas.width / 2, 236);

    const cardW = 180, cardH = 200, gap = 16;
    const cols = Math.max(1, Math.floor((canvas.width - 120) / (cardW + gap)));
    const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
    for (let i = 0; i < caughtTeam.length; i++) {
      const c = caughtTeam[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cardW + gap);
      const y = 260 + row * (cardH + gap);
      ctx.fillStyle = "#1a1a1a";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeRect(x, y, cardW, cardH);
      drawMonsterFromData(c, x + 30, y + 14, 120);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(c.name, x + cardW / 2, y + 150);
      const t = types[c.type1];
      ctx.fillStyle = t.color;
      ctx.fillRect(x + 10, y + 158, 70, 18);
      ctx.fillStyle = "#000";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText(t.name, x + 45, y + 170);
      const mv = c.moves[0];
      ctx.fillStyle = "#ccc";
      ctx.font = "11px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`${mv.name} (${powers[mv.powerIdx]})`, x + 86, y + 170);
      buttons.push({
        label: "", x, y, w: cardW, h: cardH, noDraw: true,
        onClick: () => doSwap(i),
      });
    }
    addButton("Cancelar", canvas.width / 2 - 80, canvas.height - 60, 160, 48,
      () => { battle.swapping = false; }, "#7a1f1f");
  } else {
    const labels = {
      win: "Vitória! Continuar",
      lose: "Derrota — voltar",
      caught: "Capturado! Continuar",
    };
    const colors = { win: "#2e7d32", lose: "#7a1f1f", caught: "#2e7d32" };
    if (battle.ended === "lose" && inventory.revive > 0) {
      addButton(`Usar Revive (${inventory.revive})`, cx - 330, canvas.height - 60, 300, 48,
        useRevive, "#5aff8a", "#000");
      addButton(labels.lose, cx + 30, canvas.height - 60, 300, 48, endBattle, colors.lose);
      return;
    }
    addButton(labels[battle.ended], cx - 150, canvas.height - 60, 300, 48, endBattle,
      colors[battle.ended]);
  }
}

function drawPixelsThumb(save, x, y, size) {
  const cell = size / GRID;
  ctx.fillStyle = "#111";
  ctx.fillRect(x, y, size, size);
  const pix = currentFrameOf(save) || save.pixels || [];
  for (let i = 0; i < GRID * GRID; i++) {
    const c = pix[i];
    if (c) {
      ctx.fillStyle = c;
      ctx.fillRect(x + (i % GRID) * cell, y + Math.floor(i / GRID) * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "#666";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, size, size);
}

let evolvingId = null;
let evolutionMode = null;
let fusionState = null;
let fusionResult = null;
let fusionAnim = null;
const galleryMotions = new Map();
let gallerySelected = null;
let recordingUI = null;
let createdexSelected = null;
let createdexScroll = 0;
let loadPickerReturnScene = "create";
const NOTES = [
  { name: "C4", freq: 261.63 }, { name: "D4", freq: 293.66 },
  { name: "E4", freq: 329.63 }, { name: "F4", freq: 349.23 },
  { name: "G4", freq: 392.00 }, { name: "A4", freq: 440.00 },
  { name: "B4", freq: 493.88 }, { name: "C5", freq: 523.25 },
  { name: "D5", freq: 587.33 }, { name: "E5", freq: 659.25 },
  { name: "F5", freq: 698.46 }, { name: "G5", freq: 783.99 },
  { name: "A5", freq: 880.00 }, { name: "B5", freq: 987.77 },
];
const MAX_NOTES = 12;
const NOTE_DUR = 0.18;
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.5, 2];
const DEFAULT_SPEED = 1;
let audioCtx = null;

let audioMaster = null;

function ensureAudioCtx() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  if (!audioMaster) {
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 6;
    comp.ratio.value = 4;
    comp.attack.value = 0.008;
    comp.release.value = 0.18;
    const out = audioCtx.createGain();
    out.gain.value = 0.9;
    comp.connect(out);
    out.connect(audioCtx.destination);
    audioMaster = { bus: comp, out };
  }
  return audioCtx;
}

function playNote(freq, when, dur = NOTE_DUR) {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  osc.connect(gain);
  gain.connect(audioMaster ? audioMaster.bus : ctx.destination);
  const t = when;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
  gain.gain.setValueAtTime(0.22, t + dur - 0.03);
  gain.gain.linearRampToValueAtTime(0, t + dur);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function playNoteSequence(seq, speed = DEFAULT_SPEED) {
  const ctx = ensureAudioCtx();
  if (!ctx || !seq || seq.length === 0) return;
  const spd = speed > 0 ? speed : DEFAULT_SPEED;
  const stepDur = NOTE_DUR / spd;
  const start = ctx.currentTime + 0.02;
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] === -1) continue;
    const note = NOTES[seq[i]];
    if (note) playNote(note.freq, start + i * stepDur, stepDur);
  }
}

function recSave() {
  if (!recordingUI || !recordingUI.notes || recordingUI.notes.length === 0) return;
  const seq = [...recordingUI.notes];
  const spd = recordingUI.speed ?? DEFAULT_SPEED;
  if (recordingUI.monId != null) {
    const arr = loadSaves();
    const idx = arr.findIndex((x) => x.id === recordingUI.monId);
    if (idx !== -1) {
      arr[idx].noteSequence = seq;
      arr[idx].noteSpeed = spd;
      arr[idx].audioData = null;
      try { persistSaves(arr); }
      catch { alert("Storage cheio."); return; }
    }
  } else {
    const name = prompt("Nome do áudio:", "Melodia");
    if (!name || !name.trim()) { recordingUI = null; return; }
    const arr = loadStandaloneAudios();
    arr.push({
      id: Date.now() + Math.random(),
      name: name.trim().slice(0, 24),
      noteSequence: seq,
      noteSpeed: spd,
    });
    try { persistStandaloneAudios(arr); }
    catch { alert("Storage cheio."); return; }
  }
  recordingUI = null;
}

function recClose() {
  recordingUI = null;
}

const BATTLE_MELODY = [
  [0, 4, 7, 12, 7, 4, 0, 4],
  [2, 5, 9, 14, 9, 5, 2, 5],
  [3, 7, 10, 15, 10, 7, 3, 7],
  [-1, 7, 12, 16, 14, 12, 7, 4],
];
const BATTLE_BASS = [0, 0, 7, 0, 5, 5, 7, 7];
const BATTLE_ROOT = 196;
const BATTLE_STEP = 0.13;

let battleMusic = null;

function noteFreq(semi, root) {
  return (root || BATTLE_ROOT) * Math.pow(2, semi / 12);
}

function scheduleBattleTone(startAt, freq, dur, type, peak, filterFreq, target) {
  const ctx = battleMusic && battleMusic.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq || 3200;
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(target || battleMusic.master);
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(peak, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.02);
  battleMusic.active.push(osc, gain, filter);
}

function scheduleKick(startAt) {
  const ctx = battleMusic && battleMusic.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(140, startAt);
  osc.frequency.exponentialRampToValueAtTime(45, startAt + 0.08);
  osc.connect(gain);
  gain.connect(battleMusic.master);
  gain.gain.setValueAtTime(0.5, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.12);
  osc.start(startAt);
  osc.stop(startAt + 0.14);
  battleMusic.active.push(osc, gain);
}

function scheduleBossKick(startAt) {
  const ctx = battleMusic && battleMusic.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(180, startAt);
  osc.frequency.exponentialRampToValueAtTime(42, startAt + 0.1);
  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = "square";
  click.frequency.value = 2400;
  clickGain.gain.setValueAtTime(0.4, startAt);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.012);
  click.connect(clickGain);
  clickGain.connect(battleMusic.master);
  osc.connect(gain);
  gain.connect(battleMusic.master);
  gain.gain.setValueAtTime(1.0, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18);
  osc.start(startAt);
  osc.stop(startAt + 0.2);
  click.start(startAt);
  click.stop(startAt + 0.02);
  battleMusic.active.push(osc, gain, click, clickGain);
}

function scheduleBossSnare(startAt) {
  const ctx = battleMusic && battleMusic.ctx;
  if (!ctx) return;
  const bufSize = Math.floor(ctx.sampleRate * 0.2);
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1900;
  bp.Q.value = 0.7;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.85, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
  src.connect(bp);
  bp.connect(gain);
  gain.connect(battleMusic.master);
  const tone = ctx.createOscillator();
  const tgain = ctx.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(240, startAt);
  tone.frequency.exponentialRampToValueAtTime(120, startAt + 0.08);
  tgain.gain.setValueAtTime(0.55, startAt);
  tgain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.12);
  tone.connect(tgain);
  tgain.connect(battleMusic.master);
  src.start(startAt);
  src.stop(startAt + 0.24);
  tone.start(startAt);
  tone.stop(startAt + 0.14);
  battleMusic.active.push(src, bp, gain, tone, tgain);
}

function scheduleSnare(startAt) {
  const ctx = battleMusic && battleMusic.ctx;
  if (!ctx) return;
  const bufSize = ctx.sampleRate * 0.18;
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1700;
  bp.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.42, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18);
  src.connect(bp);
  bp.connect(gain);
  gain.connect(battleMusic.master);
  const tone = ctx.createOscillator();
  const tgain = ctx.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(220, startAt);
  tone.frequency.exponentialRampToValueAtTime(110, startAt + 0.07);
  tgain.gain.setValueAtTime(0.22, startAt);
  tgain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.1);
  tone.connect(tgain);
  tgain.connect(battleMusic.master);
  src.start(startAt);
  src.stop(startAt + 0.2);
  tone.start(startAt);
  tone.stop(startAt + 0.12);
  battleMusic.active.push(src, bp, gain, tone, tgain);
}

function scheduleHat(startAt) {
  const ctx = battleMusic && battleMusic.ctx;
  if (!ctx) return;
  const bufSize = ctx.sampleRate * 0.05;
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6000;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.14, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.06);
  src.connect(hp);
  hp.connect(gain);
  gain.connect(battleMusic.master);
  src.start(startAt);
  src.stop(startAt + 0.08);
  battleMusic.active.push(src, gain, hp);
}

function scheduleBattleBar(bar) {
  if (!battleMusic) return;
  const root = BATTLE_ROOT;
  const step = BATTLE_STEP;
  const row = BATTLE_MELODY[bar % BATTLE_MELODY.length];
  const bass = BATTLE_BASS;
  const barStart = battleMusic.nextBarAt;
  const boss = battleMusic.mode === "boss";
  for (let s = 0; s < 8; s++) {
    const t = barStart + s * step;
    const semi = row[s];
    if (semi !== -1) {
      if (boss) {
        const bus = battleMusic.guitarBus;
        const f0 = noteFreq(semi + 12, root);
        const f5 = noteFreq(semi + 19, root);
        const f8 = noteFreq(semi + 24, root);
        scheduleBattleTone(t, f0, step * 1.4, "sawtooth", 0.18, 3400, bus);
        scheduleBattleTone(t, f0 * 0.993, step * 1.4, "sawtooth", 0.16, 3200, bus);
        scheduleBattleTone(t, f0 * 1.007, step * 1.4, "sawtooth", 0.16, 3200, bus);
        scheduleBattleTone(t, f5, step * 1.4, "sawtooth", 0.13, 3400, bus);
        scheduleBattleTone(t, f5 * 1.006, step * 1.4, "sawtooth", 0.1, 3000, bus);
        scheduleBattleTone(t, f8, step * 1.1, "sawtooth", 0.08, 3600, bus);
        scheduleBattleTone(t, f0 * 2, step * 0.35, "square", 0.06, 4000, bus);
      } else {
        scheduleBattleTone(t, noteFreq(semi + 12, root), step * 0.9, "square", 0.09, 3200);
        scheduleBattleTone(t, noteFreq(semi + 12, root) * 1.005, step * 0.9, "square", 0.05, 2800);
      }
    }
    const bassSemi = bass[s];
    if (boss) {
      scheduleBattleTone(t, noteFreq(bassSemi - 12, root), step * 0.85, "sawtooth", 0.22, 700);
      scheduleBattleTone(t, noteFreq(bassSemi - 24, root), step * 0.85, "sine", 0.16, 220);
    } else {
      scheduleBattleTone(t, noteFreq(bassSemi - 12, root), step * 0.8, "triangle", 0.18, 900);
    }
    if (boss) {
      if (s === 0 || s === 4) scheduleBossKick(t);
      if (s === 2 || s === 6) scheduleBossSnare(t);
      scheduleHat(t);
    } else {
      if (s % 2 === 0) scheduleKick(t);
      if (s % 2 === 1) scheduleHat(t);
    }
  }
  battleMusic.nextBarAt = barStart + 8 * step;
}

function makeGuitarDistortion(ctx, drive) {
  const ws = ctx.createWaveShaper();
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    const shaped = Math.tanh(x * drive);
    const asym = x > 0 ? shaped : shaped * 0.92;
    curve[i] = Math.max(-0.98, Math.min(0.98, asym * 1.05));
  }
  ws.curve = curve;
  ws.oversample = "4x";
  return ws;
}

function startBattleMusic(mode) {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  if (battleMusic) {
    if (battleMusic.mode === (mode || "normal")) return;
    stopBattleMusic();
  }
  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.4);
  master.connect(audioMaster ? audioMaster.bus : ctx.destination);
  const fxNodes = [];
  let guitarBus = null;
  if (mode === "boss") {
    guitarBus = ctx.createGain();
    guitarBus.gain.value = 0.7;
    const tight = ctx.createBiquadFilter();
    tight.type = "highpass";
    tight.frequency.value = 160;
    tight.Q.value = 0.6;
    const pre = ctx.createGain();
    pre.gain.value = 6;
    const midPush = ctx.createBiquadFilter();
    midPush.type = "peaking";
    midPush.frequency.value = 800;
    midPush.Q.value = 1.0;
    midPush.gain.value = 5;
    const dist = makeGuitarDistortion(ctx, 7);
    const cab = ctx.createBiquadFilter();
    cab.type = "lowpass";
    cab.frequency.value = 3200;
    cab.Q.value = 0.8;
    const cabHp = ctx.createBiquadFilter();
    cabHp.type = "highpass";
    cabHp.frequency.value = 90;
    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2600;
    presence.Q.value = 1.4;
    presence.gain.value = 6;
    const scoop = ctx.createBiquadFilter();
    scoop.type = "peaking";
    scoop.frequency.value = 500;
    scoop.Q.value = 1.1;
    scoop.gain.value = -3;
    const makeup = ctx.createGain();
    makeup.gain.value = 0.65;
    guitarBus.connect(tight);
    tight.connect(pre);
    pre.connect(midPush);
    midPush.connect(dist);
    dist.connect(cab);
    cab.connect(cabHp);
    cabHp.connect(presence);
    presence.connect(scoop);
    scoop.connect(makeup);
    makeup.connect(master);
    fxNodes.push(guitarBus, tight, pre, midPush, dist, cab, cabHp, presence, scoop, makeup);
  }
  battleMusic = { ctx, master, nextBarAt: ctx.currentTime + 0.05, bar: 0, active: [], timer: null, mode: mode || "normal", fx: fxNodes, guitarBus };
  const tick = () => {
    if (!battleMusic) return;
    while (battleMusic.nextBarAt < battleMusic.ctx.currentTime + 1.5) {
      scheduleBattleBar(battleMusic.bar++);
    }
    battleMusic.timer = setTimeout(tick, 300);
  };
  tick();
}

function stopBattleMusic() {
  if (!battleMusic) return;
  const { ctx, master, active, timer, fx } = battleMusic;
  if (timer) clearTimeout(timer);
  try {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
  } catch {}
  setTimeout(() => {
    for (const node of active) {
      try { node.stop && node.stop(); } catch {}
      try { node.disconnect && node.disconnect(); } catch {}
    }
    try { master.disconnect(); } catch {}
    if (fx) for (const node of fx) { try { node.disconnect(); } catch {} }
  }, 250);
  battleMusic = null;
}

const CUTSCENE_ROOT = BATTLE_ROOT;
const CUTSCENE_STEP = BATTLE_STEP * 4.5;

let cutsceneMusic = null;

function scheduleCutsceneTone(startAt, freq, dur, type, peak, filterFreq, atk) {
  const ctx = cutsceneMusic && cutsceneMusic.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq || 2400;
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(cutsceneMusic.master);
  const a = atk ?? 0.08;
  const sustainCut = Math.max(a + 0.02, dur - 0.15);
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(peak, startAt + a);
  gain.gain.setValueAtTime(peak, startAt + sustainCut);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.05);
  cutsceneMusic.active.push(osc, gain, filter);
}

function scheduleCutsceneBar(bar) {
  if (!cutsceneMusic) return;
  const row = BATTLE_MELODY[bar % BATTLE_MELODY.length];
  const bass = BATTLE_BASS;
  const root = CUTSCENE_ROOT;
  const step = CUTSCENE_STEP;
  const barStart = cutsceneMusic.nextBarAt;
  const barDur = 8 * step;
  const padRoot = bass[0];
  scheduleCutsceneTone(barStart, noteFreq(padRoot - 12, root), barDur * 1.05, "sine", 0.05, 500, 1.2);
  scheduleCutsceneTone(barStart, noteFreq(padRoot - 24, root), barDur * 1.05, "sine", 0.06, 240, 0.8);
  const accents = [0, 3, 6];
  for (const s of accents) {
    const semi = row[s];
    if (semi === -1) continue;
    scheduleCutsceneTone(barStart + s * step, noteFreq(semi + 12, root), step * 2.2, "sine", 0.07, 1600, 0.2);
  }
  cutsceneMusic.nextBarAt = barStart + barDur;
}

function startCutsceneMusic() {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  if (cutsceneMusic) return;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 1.0);
  master.connect(audioMaster ? audioMaster.bus : ctx.destination);
  cutsceneMusic = { ctx, master, nextBarAt: ctx.currentTime + 0.1, bar: 0, active: [], timer: null };
  const tick = () => {
    if (!cutsceneMusic) return;
    while (cutsceneMusic.nextBarAt < cutsceneMusic.ctx.currentTime + 2.0) {
      scheduleCutsceneBar(cutsceneMusic.bar++);
    }
    cutsceneMusic.timer = setTimeout(tick, 400);
  };
  tick();
}

function stopCutsceneMusic() {
  if (!cutsceneMusic) return;
  const { ctx, master, active, timer } = cutsceneMusic;
  if (timer) clearTimeout(timer);
  try {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
  } catch {}
  setTimeout(() => {
    for (const node of active) {
      try { node.stop && node.stop(); } catch {}
      try { node.disconnect && node.disconnect(); } catch {}
    }
    try { master.disconnect(); } catch {}
  }, 700);
  cutsceneMusic = null;
}

const MENU_ROOT = BATTLE_ROOT;
const MENU_STEP = BATTLE_STEP;

let menuMusic = null;

function scheduleMenuTone(startAt, freq, dur, type, peak, filterFreq, atk) {
  const ctx = menuMusic && menuMusic.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq || 3000;
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(menuMusic.master);
  const a = atk ?? 0.015;
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(peak, startAt + a);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.03);
  menuMusic.active.push(osc, gain, filter);
}

function scheduleMenuHat(startAt, loud) {
  const ctx = menuMusic && menuMusic.ctx;
  if (!ctx) return;
  const bufSize = Math.floor(ctx.sampleRate * 0.04);
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 7000;
  const gain = ctx.createGain();
  const peak = loud ? 0.14 : 0.07;
  gain.gain.setValueAtTime(peak, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.05);
  src.connect(hp);
  hp.connect(gain);
  gain.connect(menuMusic.master);
  src.start(startAt);
  src.stop(startAt + 0.06);
  menuMusic.active.push(src, gain, hp);
}

function scheduleMenuKick(startAt) {
  const ctx = menuMusic && menuMusic.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(130, startAt);
  osc.frequency.exponentialRampToValueAtTime(42, startAt + 0.09);
  osc.connect(gain);
  gain.connect(menuMusic.master);
  gain.gain.setValueAtTime(0.38, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.14);
  osc.start(startAt);
  osc.stop(startAt + 0.16);
  menuMusic.active.push(osc, gain);
}


function scheduleMenuBar(bar) {
  if (!menuMusic) return;
  const row = BATTLE_MELODY[bar % BATTLE_MELODY.length];
  const bass = BATTLE_BASS;
  const root = MENU_ROOT;
  const step = MENU_STEP;
  const barStart = menuMusic.nextBarAt;
  for (let s = 0; s < 8; s++) {
    const t = barStart + s * step;
    const semi = row[s];
    if (semi !== -1) {
      scheduleMenuTone(t, noteFreq(semi + 12, root), step * 0.9, "square", 0.09, 3200, 0.008);
      scheduleMenuTone(t, noteFreq(semi + 12, root) * 1.005, step * 0.9, "square", 0.05, 2800, 0.008);
    }
    const bassSemi = bass[s];
    scheduleMenuTone(t, noteFreq(bassSemi - 12, root), step * 0.8, "triangle", 0.18, 900, 0.008);
    if (s % 2 === 0) scheduleMenuKick(t);
    scheduleMenuHat(t, s % 2 === 0);
  }
  menuMusic.nextBarAt = barStart + 8 * step;
}

function startMenuMusic() {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  if (ctx.state !== "running") return;
  if (menuMusic) return;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.4);
  master.connect(audioMaster ? audioMaster.bus : ctx.destination);
  menuMusic = { ctx, master, nextBarAt: ctx.currentTime + 0.1, bar: 0, active: [], timer: null };
  const tick = () => {
    if (!menuMusic) return;
    while (menuMusic.nextBarAt < menuMusic.ctx.currentTime + 1.6) {
      scheduleMenuBar(menuMusic.bar++);
    }
    menuMusic.timer = setTimeout(tick, 350);
  };
  tick();
}

function stopMenuMusic() {
  if (!menuMusic) return;
  const { ctx, master, active, timer } = menuMusic;
  if (timer) clearTimeout(timer);
  try {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
  } catch {}
  setTimeout(() => {
    for (const node of active) {
      try { node.stop && node.stop(); } catch {}
      try { node.disconnect && node.disconnect(); } catch {}
    }
    try { master.disconnect(); } catch {}
  }, 500);
  menuMusic = null;
}

function playSound(mon) {
  if (!mon) return;
  const tracks = Array.isArray(mon.noteTracks) ? mon.noteTracks : null;
  if (tracks && tracks.length > 0) {
    for (const t of tracks) {
      if (t && t.seq && t.seq.length > 0) {
        playNoteSequence(t.seq, t.speed ?? DEFAULT_SPEED);
      }
    }
    return;
  }
  if (mon.noteSequence && mon.noteSequence.length > 0) {
    playNoteSequence(mon.noteSequence, mon.noteSpeed ?? DEFAULT_SPEED);
    return;
  }
  if (mon.audioData) {
    try { new Audio(mon.audioData).play().catch(() => {}); } catch {}
  }
}

function ensureGalleryMotions(saves) {
  for (const s of saves) {
    if (!galleryMotions.has(s.id)) {
      galleryMotions.set(s.id, {
        x: 120 + Math.random() * Math.max(40, canvas.width - 240),
        y: 140 + Math.random() * Math.max(40, canvas.height - 260),
        vx: (Math.random() - 0.5) * 1.6,
        vy: (Math.random() - 0.5) * 1.6,
      });
    }
  }
  const ids = new Set(saves.map((s) => s.id));
  for (const id of [...galleryMotions.keys()]) {
    if (!ids.has(id)) galleryMotions.delete(id);
  }
}

function updateGalleryMotions() {
  for (const [id, m] of galleryMotions) {
    if (gallerySelected === id) continue;
    m.x += m.vx;
    m.y += m.vy;
    if (m.x < 50) { m.x = 50; m.vx = Math.abs(m.vx); }
    if (m.x > canvas.width - 50) { m.x = canvas.width - 50; m.vx = -Math.abs(m.vx); }
    if (m.y < 130) { m.y = 130; m.vy = Math.abs(m.vy); }
    if (m.y > canvas.height - 90) { m.y = canvas.height - 90; m.vy = -Math.abs(m.vy); }
    m.vx += (Math.random() - 0.5) * 0.12;
    m.vy += (Math.random() - 0.5) * 0.12;
    const sp = Math.hypot(m.vx, m.vy);
    if (sp > 1.8) { m.vx = (m.vx / sp) * 1.8; m.vy = (m.vy / sp) * 1.8; }
    if (sp < 0.2) { m.vx += (Math.random() - 0.5) * 0.3; m.vy += (Math.random() - 0.5) * 0.3; }
  }
}

function blendColors(a, b) {
  const h = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const [ra, ga, ba] = h(a);
  const [rb, gb, bb] = h(b);
  const to2 = (n) => Math.round(n).toString(16).padStart(2, "0");
  return `#${to2((ra + rb) / 2)}${to2((ga + gb) / 2)}${to2((ba + bb) / 2)}`;
}

function fusePixels(a, b) {
  const out = new Array(GRID * GRID).fill(null);
  const splitY = 6 + Math.floor(Math.random() * 4);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x;
      const pa = a[i], pb = b[i];
      if (pa && pb) {
        out[i] = blendColors(pa, pb);
      } else if (pa && !pb) {
        out[i] = y < splitY ? pa : (Math.random() < 0.35 ? pa : null);
      } else if (pb && !pa) {
        out[i] = y >= splitY ? pb : (Math.random() < 0.35 ? pb : null);
      }
    }
  }
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < 8; x++) {
      const li = y * GRID + x;
      const ri = y * GRID + (GRID - 1 - x);
      if (out[li] && !out[ri]) out[ri] = out[li];
      else if (out[ri] && !out[li]) out[li] = out[ri];
    }
  }
  return out;
}

function splitSyllables(name) {
  const vowels = /[aeiouáéíóúâêôãõ]/i;
  const parts = [];
  let cur = "";
  for (let i = 0; i < name.length; i++) {
    const c = name[i];
    cur += c;
    if (vowels.test(c)) {
      const next = name[i + 1];
      const nn = name[i + 2];
      if (next && !vowels.test(next) && nn && !vowels.test(nn)) continue;
      if (next && !vowels.test(next) && !nn) { cur += next; i++; }
      parts.push(cur);
      cur = "";
    }
  }
  if (cur) {
    if (parts.length > 0) parts[parts.length - 1] += cur;
    else parts.push(cur);
  }
  return parts.length ? parts : [name];
}

function fuseNames(an, bn) {
  const sa = splitSyllables(an.toLowerCase());
  const sb = splitSyllables(bn.toLowerCase());
  const takeA = Math.max(1, Math.ceil(sa.length / 2));
  const takeB = Math.max(1, Math.ceil(sb.length / 2));
  let head = sa.slice(0, takeA).join("");
  let tail = sb.slice(-takeB).join("");
  if (head && tail && head[head.length - 1] === tail[0]) tail = tail.slice(1);
  const fused = (head + tail).slice(0, 20);
  if (!fused) return "Fusão";
  return fused[0].toUpperCase() + fused.slice(1);
}

function fuseMoves(a, b) {
  const all = [...a, ...b].filter(Boolean).map((m) => ({ ...m }));
  const byName = new Map();
  for (const m of all) {
    if (byName.has(m.name)) continue;
    byName.set(m.name, m);
  }
  const uniq = [...byName.values()];
  uniq.sort((x, y) => y.powerIdx - x.powerIdx);
  const out = [];
  const usedTypes = new Set();
  for (const m of uniq) {
    if (out.length >= 4) break;
    if (!usedTypes.has(m.typeIdx)) {
      out.push(m);
      usedTypes.add(m.typeIdx);
    }
  }
  for (const m of uniq) {
    if (out.length >= 4) break;
    if (!out.includes(m)) out.push(m);
  }
  while (out.length < 4) out.push(null);
  return out;
}

function fuseTypes(a, b) {
  if (a.type1 === b.type1) {
    const secondary = a.type2 !== -1 ? a.type2 : (b.type2 !== -1 ? b.type2 : -1);
    return { type1: a.type1, type2: secondary === a.type1 ? -1 : secondary };
  }
  const aDefensive = a.type1;
  const aOffensive = b.type1;
  const primary = Math.random() < 0.5 ? aDefensive : aOffensive;
  const secondary = primary === aDefensive ? aOffensive : aDefensive;
  return { type1: primary, type2: secondary };
}

function fuseFrames(a, b) {
  const af = (a.frames && a.frames.length) ? a.frames : (a.pixels ? [a.pixels] : null);
  const bf = (b.frames && b.frames.length) ? b.frames : (b.pixels ? [b.pixels] : null);
  if (!af || !bf) return [fusePixels(af?.[0] || [], bf?.[0] || [])];
  const count = Math.max(af.length, bf.length);
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(fusePixels(af[i % af.length], bf[i % bf.length]));
  }
  return out;
}

function performFusion(a, b) {
  const ability = (() => {
    const aAb = a.abilityIdx ?? 0, bAb = b.abilityIdx ?? 0;
    if (aAb === bAb) return aAb;
    if (aAb === 0) return bAb;
    if (bAb === 0) return aAb;
    return Math.random() < 0.5 ? aAb : bAb;
  })();
  const { type1, type2 } = fuseTypes(a, b);
  const aHP = a.maxHP || HP_DEFAULT;
  const bHP = b.maxHP || HP_DEFAULT;
  const blendedHP = Math.round((aHP * 0.55 + bHP * 0.55) / HP_STEP) * HP_STEP;
  const bothRare = Math.min(a.rarityIdx, b.rarityIdx) >= 1;
  const rarity = Math.min(
    rarities.length - 1,
    Math.max(a.rarityIdx, b.rarityIdx) + (bothRare && Math.random() < 0.4 ? 1 : 0)
  );
  const frameMs = Math.round(((a.frameMs || FRAME_MS) + (b.frameMs || FRAME_MS)) / 2);
  const aSeq = a.noteSequence, bSeq = b.noteSequence;
  let noteSequence = null;
  let noteSpeed = DEFAULT_SPEED;
  let noteTracks = null;
  if (aSeq && aSeq.length > 0 && bSeq && bSeq.length > 0) {
    noteTracks = [
      { seq: [...aSeq], speed: a.noteSpeed || DEFAULT_SPEED },
      { seq: [...bSeq], speed: b.noteSpeed || DEFAULT_SPEED },
    ];
    noteSequence = [...aSeq];
    noteSpeed = a.noteSpeed || DEFAULT_SPEED;
  } else if (aSeq && aSeq.length > 0) { noteSequence = [...aSeq]; noteSpeed = a.noteSpeed || DEFAULT_SPEED; }
  else if (bSeq && bSeq.length > 0) { noteSequence = [...bSeq]; noteSpeed = b.noteSpeed || DEFAULT_SPEED; }
  return {
    id: Date.now() + Math.random(),
    name: fuseNames(a.name, b.name),
    frames: fuseFrames(a, b),
    type1,
    type2,
    rarityIdx: rarity,
    abilityIdx: ability,
    moves: fuseMoves(a.moves, b.moves),
    maxHP: Math.min(HP_MAX, Math.max(HP_MIN, blendedHP)),
    frameMs,
    noteSequence,
    noteSpeed,
    noteTracks,
    wins: 0,
    evolutionId: null,
    fused: true,
  };
}

function drawWanderingSprite(s, x, y, highlight) {
  const size = 64;
  drawPixelsThumb(s, x - size / 2, y - size / 2, size);
  if (highlight) {
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 4;
    ctx.strokeRect(x - size / 2 - 3, y - size / 2 - 3, size + 6, size + 6);
  }
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  ctx.fillRect(x - 52, y + 34, 104, 16);
  ctx.fillStyle = "#fff";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(s.name, x, y + 42);
}

function renderActionMenu(s) {
  const m = galleryMotions.get(s.id);
  const w = 210, h = 360;
  let mx = m.x + 50;
  if (mx + w > canvas.width - 10) mx = m.x - 50 - w;
  mx = Math.max(10, Math.min(mx, canvas.width - w - 10));
  let my = m.y - 80;
  my = Math.max(120, Math.min(my, canvas.height - h - 20));

  ctx.fillStyle = "rgba(0,0,0,0.92)";
  ctx.fillRect(mx, my, w, h);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(mx, my, w, h);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(s.name, mx + w / 2, my + 18);

  const evo = s.evolutionId != null ? loadSaves().find((x) => x.id === s.evolutionId) : null;
  ctx.fillStyle = "#aaa";
  ctx.font = "11px sans-serif";
  ctx.fillText(`${types[s.type1].name} · ${rarities[s.rarityIdx].name}`, mx + w / 2, my + 38);
  ctx.fillText(`vit ${s.wins ?? 0}/${EVO_WINS_REQUIRED} · evo: ${evo ? evo.name : "—"}`, mx + w / 2, my + 54);

  const bw = 180, bh = 34;
  const bx = mx + 10;
  let by = my + 68;
  addButton("Carregar", bx, by, bw, bh, () => {
    loadIntoEditor(s); gallerySelected = null; scene = "create";
  }, "#2e7d32");
  by += 40;
  addButton("Evolução", bx, by, bw, bh, () => {
    evolutionMode = { first: s };
    gallerySelected = null;
  }, "#5aa8ff", "#000");
  by += 40;
  addButton("Fusão", bx, by, bw, bh, () => {
    fusionState = { step: 2, first: s };
    gallerySelected = null;
  }, "#ffb84a", "#000");
  by += 40;
  addButton("Renomear", bx, by, bw, bh, () => {
    const n = prompt("Novo nome:", s.name);
    if (!n || !n.trim()) return;
    const arr = loadSaves();
    const idx = arr.findIndex((x) => x.id === s.id);
    if (idx !== -1) {
      arr[idx].name = n.trim().slice(0, 24);
      persistSaves(arr);
    }
    gallerySelected = null;
  }, "#4aa8ff", "#000");
  by += 40;
  const hasAudio = !!(s.audioData || (s.noteSequence && s.noteSequence.length));
  const label = hasAudio ? "Recompor Notas" : "Compor Notas";
  addButton(label, bx, by, bw, bh, () => {
    recordingUI = {
      monId: s.id,
      notes: s.noteSequence ? [...s.noteSequence] : [],
      speed: s.noteSpeed ?? DEFAULT_SPEED,
    };
    gallerySelected = null;
  }, "#ff9ac5", "#000");
  if (hasAudio) {
    buttons[buttons.length - 1].w = bw - 40;
    addButton("▶", bx + bw - 36, by, 36, bh, () => { playSound(s); }, "#5aa8ff", "#000");
  }
  by += 40;
  if (s.superForm) {
    const hasStone = (inventory.superStone || 0) >= 1;
    addButton(hasStone ? "Usar Super Pedra" : "Super Pedra (loja)", bx, by, bw, bh, () => {
      if (!hasStone) { alert("Compre a Super Pedra na loja ($ 40)."); return; }
      if (!confirm(`Transformar ${s.name} na forma super? A original será substituída.`)) return;
      const arr = loadSaves();
      const idx = arr.findIndex((x) => x.id === s.id);
      if (idx === -1) return;
      const sup = arr[idx].superForm;
      arr[idx].name = "Super " + arr[idx].name;
      arr[idx].frames = sup.frames.map((f) => [...f]);
      arr[idx].frameMs = sup.frameMs || arr[idx].frameMs || FRAME_MS;
      arr[idx].rarityIdx = 3;
      arr[idx].isSuper = true;
      arr[idx].level = (arr[idx].level || 1) + (sup.levelBoost || 10);
      arr[idx].maxHP = sup.maxHP || Math.min(999, Math.floor((arr[idx].maxHP || HP_DEFAULT) * 1.5));
      if (arr[idx].moves && arr[idx].moves[0]) {
        arr[idx].moves = arr[idx].moves.map((m) => (m ? { ...m } : null));
        arr[idx].moves[0].name = "Super " + (arr[idx].moves[0].name || "Golpe");
        arr[idx].moves[0].powerIdx = Math.min(powers.length - 1, (arr[idx].moves[0].powerIdx || 0) + (sup.powerBoost || 2));
        arr[idx].moves[0].rarityIdx = 3;
      }
      delete arr[idx].superForm;
      persistSaves(arr);
      gallerySelected = null;
    }, hasStone ? "#ffd74a" : "#444", "#000");
    by += 40;
  }
  addButton("Apagar", bx, by, bw, bh, () => {
    if (!confirm(`Apagar "${s.name}"?`)) return;
    const arr = loadSaves().filter((x) => x.id !== s.id);
    persistSaves(arr);
    gallerySelected = null;
  }, "#7a1f1f");
  by += 40;
  addButton("Fechar", bx, by, bw, bh, () => { gallerySelected = null; }, "#444");
}

function handleSpriteClick(s) {
  if (evolutionMode) {
    if (evolutionMode.first.id === s.id) return;
    const arr = loadSaves();
    const idx = arr.findIndex((x) => x.id === evolutionMode.first.id);
    if (idx !== -1) {
      arr[idx].evolutionId = s.id;
      persistSaves(arr);
    }
    evolutionMode = null;
    return;
  }
  if (fusionState) {
    if (fusionState.step === 1) {
      fusionState = { step: 2, first: s };
      return;
    }
    if (fusionState.first.id === s.id) return;
    fusionResult = performFusion(fusionState.first, s);
    fusionAnim = { a: fusionState.first, b: s, start: performance.now() };
    fusionState = null;
    scene = "fusion-animation";
    return;
  }
  gallerySelected = s.id;
}

function renderAudios() {
  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("áudios", canvas.width / 2, 50);

  const w = Math.min(760, canvas.width - 80);
  const startX = (canvas.width - w) / 2;

  addButton("♪ Compor novo som com notas", startX, 90, w, 48, () => {
    recordingUI = { monId: null, notes: [], speed: DEFAULT_SPEED };
  }, "#4acb63");

  ctx.fillStyle = "#aaa";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("áudios do jogo", startX, 160);

  const gameAudioY = 170;
  const btnW = (w - 24) / 4;
  const playingNormal = battleMusic && battleMusic.preview && battleMusic.mode === "normal";
  const playingBoss = battleMusic && battleMusic.preview && battleMusic.mode === "boss";
  const playingCutscene = !!(cutsceneMusic && cutsceneMusic.preview);
  addButton(playingNormal ? "■ Batalha" : "▶ Batalha", startX, gameAudioY, btnW, 44, () => {
    if (playingNormal) { stopBattleMusic(); return; }
    stopBattleMusic();
    stopCutsceneMusic();
    startBattleMusic();
    if (battleMusic) battleMusic.preview = true;
  }, playingNormal ? "#7a1f1f" : "#4aa8ff", "#000");
  addButton(playingBoss ? "■ Batalha de chefe" : "▶ Batalha de chefe", startX + btnW + 8, gameAudioY, btnW, 44, () => {
    if (playingBoss) { stopBattleMusic(); return; }
    stopBattleMusic();
    stopCutsceneMusic();
    startBattleMusic("boss");
    if (battleMusic) battleMusic.preview = true;
  }, playingBoss ? "#7a1f1f" : "#8a2adc", "#fff");
  addButton(playingCutscene ? "■ Cutscene" : "▶ Cutscene", startX + (btnW + 8) * 2, gameAudioY, btnW, 44, () => {
    if (playingCutscene) { stopCutsceneMusic(); return; }
    stopBattleMusic();
    stopCutsceneMusic();
    startCutsceneMusic();
    if (cutsceneMusic) cutsceneMusic.preview = true;
  }, playingCutscene ? "#7a1f1f" : "#4acb63", "#000");
  addButton("■ Parar", startX + (btnW + 8) * 3, gameAudioY, btnW, 44, () => {
    stopBattleMusic();
    stopCutsceneMusic();
  }, "#444");

  const stdAudios = loadStandaloneAudios();
  let rowY = 240;
  if (stdAudios.length > 0) {
    ctx.fillStyle = "#aaa";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("biblioteca", startX, rowY);
    rowY += 12;
    for (const a of stdAudios) {
      ctx.fillStyle = "#1a1a1a";
      ctx.strokeStyle = "#ff9ac5";
      ctx.lineWidth = 2;
      ctx.fillRect(startX, rowY, w, 44);
      ctx.strokeRect(startX, rowY, w, 44);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 16px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("♪ " + a.name, startX + 12, rowY + 22);

      const bx = startX + w - 280;
      addButton("▶", bx, rowY + 5, 50, 34, () => {
        if (a.noteSequence && a.noteSequence.length) playNoteSequence(a.noteSequence, a.noteSpeed ?? DEFAULT_SPEED);
        else if (a.dataUrl) { try { new Audio(a.dataUrl).play().catch(() => {}); } catch {} }
      }, "#4aa8ff", "#000");
      addButton("Renomear", bx + 60, rowY + 5, 100, 34, () => {
        const n = prompt("Novo nome:", a.name);
        if (!n || !n.trim()) return;
        const arr = loadStandaloneAudios();
        const idx = arr.findIndex((x) => x.id === a.id);
        if (idx !== -1) {
          arr[idx].name = n.trim().slice(0, 24);
          persistStandaloneAudios(arr);
        }
      }, "#ffb84a", "#000");
      addButton("Apagar", bx + 170, rowY + 5, 100, 34, () => {
        if (!confirm(`Apagar "${a.name}"?`)) return;
        const arr = loadStandaloneAudios().filter((x) => x.id !== a.id);
        persistStandaloneAudios(arr);
      }, "#7a1f1f");
      rowY += 50;
    }
    rowY += 12;
  }

  const saves = loadSaves();
  ctx.fillStyle = "#aaa";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("createmons", startX, rowY);
  rowY += 12;

  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "14px sans-serif";
    ctx.fillText("(nenhum salvo)", startX, rowY + 20);
  } else {
    const rowH = 88, gap = 8;
    const startY = rowY;
    const maxRows = Math.floor((canvas.height - startY - 80) / (rowH + gap));
    const hasSound = (x) => !!(x.audioData || (x.noteSequence && x.noteSequence.length));
    const withCount = saves.filter(hasSound).length;

    for (let i = 0; i < Math.min(saves.length, maxRows); i++) {
      const s = saves[i];
      const has = hasSound(s);
      const y = startY + i * (rowH + gap);
      ctx.fillStyle = has ? "#1a1a1a" : "#141414";
      ctx.strokeStyle = has ? "#fff" : "#555";
      ctx.lineWidth = 2;
      ctx.fillRect(startX, y, w, rowH);
      ctx.strokeRect(startX, y, w, rowH);

      drawPixelsThumb(s, startX + 8, y + 8, 72);

      ctx.fillStyle = "#fff";
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(s.name, startX + 94, y + 28);
      const t1 = types[s.type1];
      ctx.fillStyle = t1.color;
      ctx.fillRect(startX + 94, y + 38, 64, 18);
      ctx.fillStyle = "#000";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t1.name, startX + 126, y + 47);
      ctx.fillStyle = has ? "#4acb63" : "#888";
      ctx.font = "12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(has ? "♪ melodia salva" : "sem som", startX + 94, y + 72);

      const bx = startX + w - 314;
      if (has) {
        addButton("▶ Tocar", bx, y + 28, 90, 34, () => { playSound(s); }, "#4aa8ff", "#000");
        addButton("Recompor", bx + 100, y + 28, 110, 34, () => {
          recordingUI = {
            monId: s.id,
            notes: s.noteSequence ? [...s.noteSequence] : [],
            speed: s.noteSpeed ?? DEFAULT_SPEED,
          };
        }, "#ffb84a", "#000");
        addButton("Remover", bx + 220, y + 28, 90, 34, () => {
          if (!confirm(`Remover som de "${s.name}"?`)) return;
          const arr = loadSaves();
          const idx = arr.findIndex((x) => x.id === s.id);
          if (idx !== -1) {
            arr[idx].audioData = null;
            arr[idx].noteSequence = null;
            persistSaves(arr);
          }
        }, "#7a1f1f");
      } else {
        addButton("♪ Compor notas", bx + 50, y + 28, 260, 34, () => {
          recordingUI = { monId: s.id, notes: [], speed: DEFAULT_SPEED };
        }, "#4acb63");
      }
    }
    ctx.fillStyle = "#888";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`${withCount} de ${saves.length} createmon(s) com áudio`, canvas.width / 2, canvas.height - 40);
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function renderRecordingModal() {
  const saves = loadSaves();
  const s = recordingUI.monId != null ? saves.find((x) => x.id === recordingUI.monId) : null;
  const w = 720, h = 500;
  const mx = (canvas.width - w) / 2;
  const my = (canvas.height - h) / 2;

  ctx.fillStyle = "rgba(0,0,0,0.78)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1a1a1a";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.fillRect(mx, my, w, h);
  ctx.strokeRect(mx, my, w, h);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 26px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("compor som com notas", mx + w / 2, my + 32);
  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#aaa";
  ctx.fillText(s ? s.name : "nova melodia (sem alvo)", mx + w / 2, my + 60);

  const notes = recordingUI.notes;
  const slotW = 40, slotH = 32, slotGap = 6;
  const seqW = MAX_NOTES * (slotW + slotGap) - slotGap;
  const seqX = mx + (w - seqW) / 2;
  const seqY = my + 86;
  for (let i = 0; i < MAX_NOTES; i++) {
    const sx = seqX + i * (slotW + slotGap);
    const filled = i < notes.length;
    const isPause = filled && notes[i] === -1;
    ctx.fillStyle = isPause ? "#333" : filled ? "#2a4a7a" : "#222";
    ctx.strokeStyle = isPause ? "#888" : filled ? "#5aa8ff" : "#444";
    ctx.lineWidth = 2;
    ctx.fillRect(sx, seqY, slotW, slotH);
    ctx.strokeRect(sx, seqY, slotW, slotH);
    if (filled) {
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isPause ? "—" : NOTES[notes[i]].name, sx + slotW / 2, seqY + slotH / 2);
    }
  }

  const keyW = 80, keyH = 44, keyGap = 8;
  const keysPerRow = 7;
  const keysW = keysPerRow * (keyW + keyGap) - keyGap;
  const keysX = mx + (w - keysW) / 2;
  for (let i = 0; i < NOTES.length; i++) {
    const row = Math.floor(i / keysPerRow);
    const col = i % keysPerRow;
    const kx = keysX + col * (keyW + keyGap);
    const ky = my + 138 + row * (keyH + keyGap);
    const octaveHi = i >= 7;
    addButton(NOTES[i].name, kx, ky, keyW, keyH, () => {
      if (recordingUI.notes.length >= MAX_NOTES) return;
      recordingUI.notes.push(i);
      playNote(NOTES[i].freq, ensureAudioCtx().currentTime + 0.01);
    }, octaveHi ? "#4acb63" : "#5aa8ff", "#000");
  }
  const pauseY = my + 138 + 2 * (keyH + keyGap);
  addButton("— Pausa", keysX, pauseY, keysW, keyH, () => {
    if (recordingUI.notes.length >= MAX_NOTES) return;
    recordingUI.notes.push(-1);
  }, "#555");

  const speedY = pauseY + keyH + 16;
  ctx.fillStyle = "#ccc";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("velocidade:", keysX, speedY + 18);
  const curSpeed = recordingUI.speed ?? DEFAULT_SPEED;
  const spdBtnW = 60, spdBtnH = 36, spdGap = 6;
  const spdStartX = keysX + 100;
  for (let i = 0; i < SPEED_OPTIONS.length; i++) {
    const v = SPEED_OPTIONS[i];
    const sx = spdStartX + i * (spdBtnW + spdGap);
    const active = Math.abs(curSpeed - v) < 0.001;
    addButton(v + "x", sx, speedY, spdBtnW, spdBtnH, () => {
      recordingUI.speed = v;
    }, active ? "#ff9ac5" : "#444", active ? "#000" : "#fff");
  }

  const btnY = my + h - 64;
  addButton("◀ Apagar última", mx + 20, btnY, 170, 44, () => {
    recordingUI.notes.pop();
  }, "#ffb84a", "#000");
  addButton("Limpar", mx + 200, btnY, 100, 44, () => {
    recordingUI.notes = [];
  }, "#555");
  addButton("▶ Tocar", mx + 310, btnY, 120, 44, () => {
    playNoteSequence(recordingUI.notes, recordingUI.speed ?? DEFAULT_SPEED);
  }, "#4aa8ff", "#000");
  const canSave = recordingUI.notes.length > 0;
  addButton("Salvar", mx + 440, btnY, 120, 44,
    () => { if (canSave) recSave(); },
    canSave ? "#2e7d32" : "#444");
  addButton("Cancelar", mx + 570, btnY, 130, 44, () => recClose(), "#7a1f1f");
}

const STORY_BASE = "monster-creator:story";
function STORY_KEY() { return profileKey(STORY_BASE); }

const STORY_CHAPTERS = [
  {
    id: "despertar",
    title: "I — Despertar",
    intro: "Creta sempre foi um vilarejo pacato, encaixado entre colinas que o mundo esqueceu. Há três dias, uma fenda cósmica violeta rasgou o céu em silêncio, e desde então os createmons selvagens andam em círculos, tremem sem motivo e atacam com fome incomum. A velha Mestra do Aspirador bate na sua porta ao amanhecer, coloca um aparelho de captura empoeirado em suas mãos e aponta para o mato alto: \"Comece pequeno. A coragem se junta como água em jarro quebrado.\"",
    objective: "Capture 3 createmons selvagens",
    target: 3,
    kind: "captures",
    reward: { coins: 150, potion: 2 },
  },
  {
    id: "primeiros-passos",
    title: "II — Primeiros Passos",
    intro: "Sua primeira noite com a equipe é estranha — os createmons recém-capturados resmungam baixinho, como se sonhassem com lugares onde nunca estiveram. A Mestra cruza os braços na varanda: \"Prove seu valor em batalha. Se sobreviver, eu conto o que vi do outro lado.\" O vento carrega um cheiro metálico vindo da fenda. Algo está chegando.",
    objective: "Vença 5 batalhas",
    target: 5,
    kind: "wins",
    reward: { coins: 250, bigPotion: 1 },
  },
  {
    id: "ecos",
    title: "III — Ecos Corrompidos",
    intro: "Cartas com letra trêmula chegam dos vilarejos vizinhos, descrevendo createmons que brilham com contornos violetas e repetem as mesmas três sílabas sem parar: \"cre-ta-mon, cre-ta-mon, cre-ta-mon\". A Mestra os chama de \"ecos\" — fragmentos arrancados da realidade comum pela fenda, que parecem ter esquecido tudo menos o próprio nome da espécie. Capturá-los não é cruel: é misericórdia. Se deixados soltos, se desfazem como sal na chuva.",
    objective: "Capture 3 ecos corrompidos",
    target: 3,
    kind: "echoCaptures",
    reward: { coins: 300, potion: 3, bigPotion: 1 },
  },
  {
    id: "a-fenda",
    title: "IV — A Fenda",
    intro: "Relatos de um vulto sombrio se espalham pelas estradas. Dizem que ele emergiu da fenda e corrompe tudo que toca. A Mestra destranca um baú antigo e te entrega um mega aspirador: \"Isto foi do meu mestre. Ele disse que eu só deveria usar se o céu rachasse de novo. Bem, rachou. Encare o Arauto antes que ele chegue às crianças do vilarejo.\"",
    objective: "Derrote o Arauto da Fenda (chefe)",
    kind: "boss",
    bossId: "arauto",
    reward: { coins: 400, revive: 1, megaVacuums: 1 },
  },
  {
    id: "sussurros",
    title: "V — Sussurros da Fenda",
    intro: "A queda do Arauto abriu brechas onde não havia antes. Sussurros escorrem do mato alto, alguns em vozes que você jura reconhecer — um primo que se mudou, uma professora que morreu, um cachorro que nunca existiu. A Mestra te dá um saco de sal grosso: \"Capture mais ecos. Enquanto eles vagam soltos, a fenda tem onde se apoiar.\"",
    objective: "Capture 10 createmons no total",
    target: 10,
    kind: "captures",
    reward: { coins: 350, potion: 3, bigPotion: 1 },
  },
  {
    id: "linhas",
    title: "VI — Linhas de Batalha",
    intro: "A Mestra monta um círculo de pedras atrás da casa dela e desenha linhas no chão. \"O Arauto era um bezerro. O que vem agora já nasceu adulto.\" Ela te ensina a ler o ritmo da respiração de um adversário, a distinguir um golpe de testagem de um golpe real. O treino dura horas. Seus createmons caem exaustos, mas se levantam mais rápido a cada vez.",
    objective: "Vença 10 batalhas no total",
    target: 10,
    kind: "wins",
    reward: { coins: 450, bigPotion: 2 },
  },
  {
    id: "fragmentos",
    title: "VII — Os Fragmentos Vivos",
    intro: "Algo está montando um corpo lá dentro. A fenda pulsa agora em ritmo de batida, e cada pulso cospe fragmentos pequenos — caudas sem dono, pares de olhos sem rosto. A Mestra avisa: \"Se ele terminar antes de você, nós perdemos Creta.\" Capture o que puder antes que o Corruptor os chame de volta.",
    objective: "Capture 14 createmons no total",
    target: 14,
    kind: "captures",
    reward: { coins: 550, potion: 4, bigPotion: 2 },
  },
  {
    id: "o-corruptor",
    title: "VIII — O Corruptor",
    intro: "Atrás do Arauto surge o Corruptor — uma criatura feita de retalhos de outros createmons, com olhos que não combinam e uma voz que é na verdade seis vozes trocando a ordem das sílabas. Cada parte dele ainda lembra de quem foi. Quando você chega perto, ouve um coro confuso de nomes próprios sendo chamados ao mesmo tempo. A Mestra fecha os olhos e não pede desculpas pelo que vai acontecer.",
    objective: "Derrote o Corruptor (chefe)",
    kind: "boss",
    bossId: "corruptor",
    reward: { coins: 700, revive: 2, bigPotion: 2 },
  },
  {
    id: "retalhos",
    title: "IX — Os Retalhos",
    intro: "Quando o Corruptor caiu, os retalhos não sumiram: se espalharam. Dezenas de createmons parciais vagam pelos campos, cada um gritando o próprio nome em loop. A Mestra te ensina um gesto novo com o aspirador: em vez de capturar, devolver. Batalhar com eles não é mais luta — é colocar cada peça de volta no lugar.",
    objective: "Vença 16 batalhas no total",
    target: 16,
    kind: "wins",
    reward: { coins: 700, revive: 1, bigPotion: 2 },
  },
  {
    id: "peregrinacao",
    title: "X — Peregrinação",
    intro: "Treinadores dos vilarejos vizinhos chegam em peregrinação a Creta. Alguns reconhecem antigos parceiros nos fragmentos que ainda restam e choram. Eles te entregam suas capturas e pedem que você termine o trabalho. A Mestra faz café sem olhar para ninguém.",
    objective: "Capture 20 createmons no total",
    target: 20,
    kind: "captures",
    reward: { coins: 800, potion: 5, bigPotion: 2 },
  },
  {
    id: "reconhecimento",
    title: "XI — Reconhecimento",
    intro: "A fenda continua se abrindo. A Mestra passa a noite acordada, desenhando formas no papel e apagando, desenhando e apagando. Pela manhã ela te encara e diz: \"Preciso ver do que você é capaz antes de te contar o que vem. Senão você desiste.\" Você entende que o próximo teste não é sobre a fenda. É sobre ela.",
    objective: "Vença 22 batalhas no total",
    target: 22,
    kind: "wins",
    reward: { coins: 900, revive: 2, bigPotion: 3 },
  },
  {
    id: "espelho",
    title: "XII — O Reflexo da Mestra",
    intro: "Uma figura sai caminhando da fenda: cabelos grisalhos, cajado gasto, passo cansado. É a Mestra — ou parece. Só que a verdadeira está ao seu lado, pálida como giz. \"Eu não voltei sozinha daquela vez\", ela sussurra. O Reflexo sorri com os dentes dela e começa uma convocação em uma língua sem vogais. Derrote-o antes que ele termine de pronunciar seu nome verdadeiro.",
    objective: "Derrote o Reflexo da Mestra (chefe)",
    kind: "boss",
    bossId: "espelho",
    reward: { coins: 1100, revive: 3, bigPotion: 3, megaVacuums: 1 },
  },
  {
    id: "expande",
    title: "XIII — A Fenda Se Expande",
    intro: "Matar o Reflexo abriu uma ferida maior do que fechou. A fenda agora engole pedaços do horizonte e devolve cópias deles em posição errada. Casas aparecem tortas, árvores crescem de cabeça para baixo. A Mestra parou de fingir que dorme. \"A gente não vai conseguir reverter. Só vai conseguir atravessar.\" Prepare-se.",
    objective: "Vença 28 batalhas no total",
    target: 28,
    kind: "wins",
    reward: { coins: 1100, revive: 2, bigPotion: 3 },
  },
  {
    id: "guardioes",
    title: "XIV — Guardiões Corrompidos",
    intro: "Criaturas que nunca existiram antes começam a aparecer perto da fenda — guardiões tardios, feitos pelo Senhor do Vazio a partir do medo dos próprios moradores. Alguns têm o rosto de pessoas vivas que você conhece. A Mestra te pede: não titubeie. \"Eles não são quem parecem. Capture. Liberte. Siga.\"",
    objective: "Capture 26 createmons no total",
    target: 26,
    kind: "captures",
    reward: { coins: 1200, potion: 6, bigPotion: 3 },
  },
  {
    id: "cajado",
    title: "XV — O Peso do Cajado",
    intro: "A Mestra coloca o cajado dela entre vocês dois na mesa, como quem coloca uma espada. \"Isto aqui é mais velho do que qualquer um de nós dois. Cada vez que alguém carrega, fica mais pesado — porque recebe também todos os fracassos de quem carregou antes.\" Ela faz você levantar o cajado. Você sente. Os treinos finais são com ele nas mãos.",
    objective: "Vença 34 batalhas no total",
    target: 34,
    kind: "wins",
    reward: { coins: 1400, revive: 3, bigPotion: 4 },
  },
  {
    id: "convergencia",
    title: "XVI — Convergência",
    intro: "A fenda engole o horizonte. A Mestra confessa o resto: décadas atrás, ela e seu próprio mestre abriram a primeira fissura por curiosidade, e a tampavam com o próprio corpo. Quando ele morreu, o lacre enfraqueceu. \"O Senhor do Vazio não é mal. Ele é fome. E eu sou o que ele comeu primeiro.\" Ela te dá o cajado e você caminha para dentro da fenda.",
    objective: "Derrote o Senhor do Vazio (chefe)",
    kind: "boss",
    bossId: "vazio",
    reward: { coins: 1500, revive: 3, bigPotion: 3 },
  },
  {
    id: "planicie",
    title: "XVII — Planície de Espelhos",
    intro: "Do outro lado da fenda não há céu, não há solo. Só uma planície de espelhos quebrados onde cada caco mostra uma Creta diferente. Ecos dessas realidades paralelas vagam como criaturas perdidas, buscando donos que nunca existiram na sua linha do tempo. Capture-os com delicadeza — cada um é um mundo que não chegou a acontecer.",
    objective: "Capture 32 createmons no total",
    target: 32,
    kind: "captures",
    reward: { coins: 1700, potion: 8, bigPotion: 4 },
  },
  {
    id: "quebrados",
    title: "XVIII — Reflexos Quebrados",
    intro: "Conforme você avança, versões suas próprias começam a aparecer nos cacos — um você mais covarde, um você que desistiu, um você que se tornou o próximo Corruptor. Eles te atacam de dentro do vidro. Lutar contra si mesmo é estranho: cada golpe acerta duas vezes.",
    objective: "Vença 40 batalhas no total",
    target: 40,
    kind: "wins",
    reward: { coins: 2000, revive: 4, bigPotion: 5 },
  },
  {
    id: "travessia",
    title: "XIX — A Última Travessia",
    intro: "A planície termina em uma ponte feita dos cacos maiores, estreita, sem corrimão. Cada passo afunda um pouco. No fim da ponte, um trono de estilhaços. A Mestra não pode mais te seguir — o cajado dela começa a lembrar de ser dela, e ela começa a lembrar de ser sua. \"Vá. Não olhe para trás. Se eu sumir, é porque eu escolhi.\"",
    objective: "Capture 38 createmons no total",
    target: 38,
    kind: "captures",
    reward: { coins: 2300, potion: 10, bigPotion: 5, revive: 3 },
  },
  {
    id: "alem",
    title: "XX — Além da Fenda",
    intro: "No centro do trono, a Primeira Treinadora: a criatura que inventou a captura há milênios e foi aprisionada aqui como punição por ter caçado um deus. Ela não te odeia. Ela só quer companhia. Se você perder, ficará ao lado dela para sempre, e Creta será só mais um reflexo na pilha.",
    objective: "Derrote a Primeira Treinadora (chefe final)",
    kind: "boss",
    bossId: "primeira",
    reward: { coins: 3000, revive: 5, bigPotion: 5, megaVacuums: 3 },
  },
  {
    id: "novo-amanhecer",
    title: "XXI — Novo Amanhecer",
    intro: "A fenda se fecha sem drama, como uma porta que finalmente encontra seu batente. Os createmons corrompidos se dispersam, livres. A Mestra envelhece dez anos em uma noite e sorri pela primeira vez sem culpa. Ela te entrega o cajado como herança: \"Creta é sua para proteger. Não deixe ninguém abrir fendas por tédio. Olhe para cima sem medo — o céu merece isso.\" Você é a nova Mestra.",
    objective: "Créditos",
    kind: "end",
    reward: { coins: 2500 },
  },
];

const STORY_BOSSES = {
  arauto: { name: "Arauto da Fenda", type1: 6, rarityIdx: 2, abilityIdx: 2, level: 18, powerIdx: 5, maxHP: 220 },
  corruptor: { name: "Corruptor", type1: 6, rarityIdx: 3, abilityIdx: 5, level: 26, powerIdx: 6, maxHP: 280 },
  espelho: { name: "Reflexo da Mestra", type1: 6, rarityIdx: 3, abilityIdx: 4, level: 30, powerIdx: 6, maxHP: 320 },
  vazio: { name: "Senhor do Vazio", type1: 6, rarityIdx: 3, abilityIdx: 6, level: 35, powerIdx: 7, maxHP: 360 },
  primeira: { name: "Primeira Treinadora", type1: 6, rarityIdx: 3, abilityIdx: 6, level: 42, powerIdx: 7, maxHP: 440 },
};

const POSTGAME_CHAPTERS = [
  {
    id: "eco-alem",
    title: "XXII — Ecos Além",
    intro: "Semanas depois dos créditos, você acorda com um zumbido conhecido no aspirador. A fenda se fechou, mas pedaços dela ficaram presos em criaturas que ninguém mais enxerga. A Mestra — agora aposentada de verdade — te entrega uma nova lente: \"Isto aqui vê o que sobrou. Vá até o mato alto. O trabalho não acabou, só mudou de nome.\"",
    objective: "Capture 5 ecos remanescentes",
    target: 5,
    kind: "echoCaptures",
    reward: { coins: 1200, bigPotion: 3, revive: 2 },
  },
  {
    id: "sombra-gemea",
    title: "XXIII — A Sombra Gêmea",
    intro: "Quando o último eco cai, uma silhueta aparece na colina atrás da casa da Mestra. É você — ou quase. Um reflexo seu que se formou do outro lado e atravessou a fenda antes dela fechar. Ele não fala. Ele só imita seus gestos com meio segundo de atraso. A Mestra chega correndo: \"Não o deixe aprender mais nada sobre você.\"",
    objective: "Derrote a Sombra Gêmea (chefe pós-game)",
    kind: "boss",
    bossId: "sombraGemea",
    reward: { coins: 3500, revive: 3, megaVacuums: 2 },
  },
  {
    id: "guardiao-do-amanhecer",
    title: "XXIV — Guardião do Amanhecer",
    intro: "Com a Sombra Gêmea dissolvida, um portal dourado se abre no centro de Creta — o oposto exato da fenda. Dele emerge o Guardião do Amanhecer, uma entidade antiga que só aparece quando há um novo Mestre. Ele segura um orbe pulsante de luz dourada. \"Isto é o Orbe Restaurador — a única coisa capaz de fechar a fenda no céu para sempre. Ele é seu.\" A Mestra sorri: \"Ele te escolheu. Agora vai haver uma última cerimônia.\"",
    objective: "Assista à cutscene e receba o Orbe Restaurador",
    kind: "cutscene",
    reward: { coins: 6000, revive: 5, bigPotion: 5, megaVacuums: 3, orbeRestaurador: true },
  },
  {
    id: "herdeira-eterna",
    title: "XXV — Herdeira Eterna",
    intro: "Com o Orbe Restaurador nas mãos, você sobe a colina mais alta de Creta sozinha. A fenda ainda pulsa no céu, violeta e cansada. A Mestra fica embaixo, vendo de longe. É sua hora de fechar o que você começou a fechar há tanto tempo. Você levanta o orbe. A luz dourada sobe. A fenda hesita — e cede.",
    objective: "Fim verdadeiro",
    kind: "end",
    reward: { coins: 10000 },
  },
];

const POSTGAME_BOSSES = {
  sombraGemea: { name: "Sombra Gêmea", type1: 6, rarityIdx: 3, abilityIdx: 6, level: 48, powerIdx: 7, maxHP: 500 },
  guardiao: { name: "Guardião do Amanhecer", type1: 6, rarityIdx: 3, abilityIdx: 6, level: 55, powerIdx: 7, maxHP: 620 },
};

const POSTGAME_CUTSCENES = {
  "eco-alem": [
    { visual: "village-dawn", text: "A vida em Creta voltou. Crianças brincam no mato alto, a Mestra ensina em uma escolinha improvisada. Tudo parece em paz." },
    { visual: "vacuum-hum", text: "Até seu aspirador começar a zumbir de novo. Baixo, constante — como se estivesse ouvindo algo que você ainda não ouve." },
    { visual: "echo-creature", text: "A Mestra aparece na sua porta com uma lente nova. \"Pedaços da fenda ficaram presos em algumas criaturas. Poucos. Mas precisam voltar.\"" },
    { visual: "tall-grass", text: "Você veste o cajado dela como se fosse seu. Porque agora é. O mato alto mexe de novo." },
  ],
  "sombra-gemea": [
    { visual: "shadow-walk", text: "Quando o último eco se dissolve, uma sombra sobe a colina atrás da casa da Mestra. Tem seu andar, seus ombros, seu jeito de segurar o cajado." },
    { visual: "two-mestras", text: "Ela imita você com meio segundo de atraso. Se você acena, ela acena depois. Se você fala, ela repete sem som." },
    { visual: "mestra-fear", text: "A Mestra chega correndo, ofegante. \"Não a deixe aprender mais nada sobre você. Cada gesto seu, ela copia melhor.\"" },
    { visual: "rift-figure", text: "A Sombra Gêmea abre a boca pela primeira vez. Sai a sua voz dizendo o nome dela — mas com a ordem trocada." },
  ],
  "guardiao-do-amanhecer": [
    { visual: "sunrise", text: "Onde a fenda se abriu, agora há um portal dourado. O oposto exato: abre sem barulho, e quem sai parece estar em casa." },
    { visual: "first-trainer", text: "Um ser antigo atravessa segurando um orbe de luz dourada. \"Me chamam de Guardião do Amanhecer. Isto aqui é o Orbe Restaurador — fecha a fenda, mas só quem me vencer pode levá-lo.\"" },
    { visual: "mestra-porch", text: "A Mestra coloca a mão no seu ombro. \"Eu enfrentei ele quando era sua idade. Perdi. Por isso a fenda ainda está aberta. É sua vez — e você está mais pronta do que eu estive.\"" },
    { visual: "staff-handoff", text: "\"Traga o orbe. Feche o céu. Depois disso, Creta é sua para sempre.\"" },
  ],
  "herdeira-eterna": [
    { visual: "orb-received", text: "O Guardião se curva e coloca o Orbe Restaurador em suas mãos. É mais leve do que parecia, e mais quente. Ele some em partículas douradas." },
    { visual: "mestra-enters-rift", text: "Antes que você levante o orbe, a Mestra dá um passo à frente. \"A fenda tem raiz. Do lado de cá ela só se fecha se alguém arrancar a raiz do lado de lá.\" Ela toca o seu ombro uma última vez e caminha até a fenda." },
    { visual: "mestra-enters-rift", text: "\"Eu devo isso a Creta desde que meu mestre morreu no meu lugar. Cuide das crianças. Não deixe elas crescerem com medo do céu.\" Ela atravessa a fenda sem olhar para trás." },
    { visual: "mirror-shatter", text: "Do outro lado, a planície de espelhos quebrados. A Mestra ergue o cajado com as duas mãos. Cada espelho reflete uma Creta que nunca aconteceu — e ela os estilhaça, um por um, com batidas secas do cajado." },
    { visual: "mirror-shatter", text: "Os estilhaços viram pó. O trono de cacos desaba. A raiz da fenda se desfaz. A Mestra sorri pela última vez, para ninguém." },
    { visual: "staff-falling", text: "A fenda arrota luz dourada. O cajado dela cai do céu em câmera lenta, rastro de ouro, girando como uma folha. Você o pega no ar." },
    { visual: "orb-lift", text: "Com o orbe em uma mão e o cajado dela na outra, você levanta os dois acima da cabeça. A luz dourada sobe em coluna até o que restou da fenda." },
    { visual: "rift-sealing", text: "A fenda violeta hesita por um momento — e depois se fecha, como uma cicatriz que finalmente acredita que pode curar. O céu inteiro treme de dourado." },
    { visual: "sunrise", text: "Quando o último fio violeta se dissolve, o sol verdadeiro sobe pela primeira vez em anos. O orbe se apaga nas suas mãos. O cajado fica quente." },
    { visual: "creatures-free", text: "Crianças correm para o mato alto com aspiradores pequenos. Uma delas pergunta seu nome. Você responde. Outra pergunta onde está a Mestra velha. Você aponta para o céu, sem tristeza." },
    { visual: "heir", text: "Você é a Mestra agora. Não de Creta. De Creta e de tudo que chegou com ela — e de tudo que ela arrancou pra manter isso em pé. Fim de verdade." },
  ],
};

function postGameUnlocked() {
  try { return !!loadDLC().postgame; } catch { return false; }
}

function mergePostGameContent() {
  if (!postGameUnlocked()) return;
  for (const ch of POSTGAME_CHAPTERS) {
    if (!STORY_CHAPTERS.find((c) => c.id === ch.id)) STORY_CHAPTERS.push(ch);
  }
  Object.assign(STORY_BOSSES, POSTGAME_BOSSES);
  Object.assign(STORY_CUTSCENES, POSTGAME_CUTSCENES);
}

const STORY_CUTSCENES = {
  despertar: [
    { visual: "village-dawn", text: "Creta acorda devagar. A fumaça das chaminés sobe reta, como se o vento tivesse esquecido de soprar." },
    { visual: "rift-sky", text: "Há três dias, uma fenda violeta rasgou o céu em silêncio. Ninguém se atreve a olhar por muito tempo." },
    { visual: "mestra-door", text: "A Mestra do Aspirador bate na sua porta ao amanhecer. O cajado dela é mais velho que a maioria dos treinadores." },
    { visual: "device-handoff", text: "\"Comece pequeno. A coragem se junta como água em jarro quebrado.\" Ela coloca um aparelho de captura em suas mãos." },
    { visual: "tall-grass", text: "O mato alto mexe sozinho. Você dá o primeiro passo." },
  ],
  "primeiros-passos": [
    { visual: "team-night", text: "Na primeira noite, seus createmons resmungam baixinho — como se sonhassem com lugares onde nunca estiveram." },
    { visual: "rift-close", text: "Quanto mais perto da fenda, mais fortes e agressivos os selvagens. O ar tem gosto de metal." },
    { visual: "mestra-porch", text: "\"Eu já fui como você. Fiquei presa no 'quase' por anos — quase treinadora, quase pronta.\"" },
    { visual: "mestra-porch", text: "A Mestra bate o cajado no chão. \"Prove seu valor. Se sobreviver, eu conto o que vi do outro lado.\"" },
  ],
  ecos: [
    { visual: "letters", text: "Cartas chegam dos vilarejos vizinhos, escritas com letra trêmula, pedindo ajuda." },
    { visual: "echo-creature", text: "Os \"ecos\" brilham com contornos violetas e repetem as mesmas três sílabas sem parar: cre-ta-mon, cre-ta-mon, cre-ta-mon — o próprio nome da espécie, como se fosse tudo que sobrou." },
    { visual: "vacuum-hum", text: "Seu aspirador chia diferente quando um eco se aproxima — como se reconhecesse um irmão ferido." },
    { visual: "road-dusk", text: "Capturar ecos não é cruel. É misericórdia. Se deixados soltos, se desfazem como sal na chuva." },
  ],
  "a-fenda": [
    { visual: "shadow-walk", text: "Caravaneiros juram ter visto um vulto andando sobre água, deixando um rastro de grama queimada." },
    { visual: "mestra-chest", text: "A Mestra destranca um baú que não abria desde antes de você nascer." },
    { visual: "mega-vacuum", text: "\"Isto foi do meu mestre. Ele disse que eu só deveria usar se o céu rachasse de novo.\"" },
    { visual: "arauto-rise", text: "\"Bem, rachou. Vá. Encare o Arauto antes que ele chegue às crianças do vilarejo.\"" },
  ],
  "o-corruptor": [
    { visual: "mist-fall", text: "O Arauto caiu, mas não morreu — se dissolveu em uma névoa violeta que escorreu para dentro da fenda." },
    { visual: "corruptor-form", text: "Algo novo sobe de lá. Retalhos: olhos que não combinam, garras de três rostos diferentes." },
    { visual: "voices", text: "Sua voz é na verdade seis vozes tentando dizer a mesma palavra em ordens trocadas." },
    { visual: "mestra-silent", text: "A Mestra fecha os olhos e não pede desculpas pelo que vai acontecer." },
  ],
  retalhos: [
    { visual: "fragments-scatter", text: "Com o Corruptor caído, os retalhos não sumiram: se espalharam pelos campos de Creta." },
    { visual: "pilgrims", text: "Treinadores dos vilarejos vizinhos chegam em peregrinação. Alguns reconhecem antigos parceiros e choram." },
    { visual: "vacuum-reverse", text: "A Mestra te ensina um gesto novo com o aspirador: em vez de capturar, devolver." },
    { visual: "rift-widen", text: "Um a um, os retalhos se reconhecem nos outros e se recompõem. Mas a fenda continua se abrindo." },
  ],
  espelho: [
    { visual: "rift-figure", text: "Uma figura sai caminhando da fenda: cabelos grisalhos, cajado gasto, passo cansado." },
    { visual: "two-mestras", text: "É a Mestra — ou parece ser. A verdadeira está ao seu lado, pálida como giz." },
    { visual: "mestra-fear", text: "\"Eu não voltei sozinha daquela vez. Alguma coisa voltou comigo, andando nos meus passos.\"" },
    { visual: "mirror-chant", text: "O Reflexo sorri com os dentes dela e inicia uma convocação em uma língua sem vogais." },
  ],
  convergencia: [
    { visual: "rift-horizon", text: "A fenda engole o horizonte. Do outro lado, algo antigo espera." },
    { visual: "confession", text: "\"Eu e meu mestre abrimos a primeira fissura por curiosidade. Tampamos com o próprio corpo.\"" },
    { visual: "confession", text: "\"Quando ele morreu, o lacre enfraqueceu. O Senhor do Vazio não é mal. Ele é fome.\"" },
    { visual: "staff-handoff", text: "Ela te entrega o cajado dela. O peso é absurdo — como carregar todos os fracassos de alguém." },
    { visual: "enter-rift", text: "Você caminha para dentro da fenda." },
  ],
  alem: [
    { visual: "mirror-plain", text: "Do outro lado não há céu, não há solo. Só uma planície de espelhos quebrados." },
    { visual: "mirror-visions", text: "Cada caco mostra uma Creta diferente: em chamas, submersa, uma onde você nunca nasceu." },
    { visual: "throne-shards", text: "No centro, um trono de estilhaços. Sentada nele, a Primeira Treinadora." },
    { visual: "first-trainer", text: "\"Eu inventei a captura há milênios. Fui aprisionada aqui por ter caçado um deus.\"" },
    { visual: "first-trainer", text: "\"Não te odeio. Só quero companhia. Se perder, fica comigo, e Creta vira mais um reflexo.\"" },
  ],
  "novo-amanhecer": [
    { visual: "rift-close", text: "A fenda se fecha sem drama, como uma porta que finalmente encontra seu batente." },
    { visual: "creatures-free", text: "Os createmons corrompidos se dispersam, livres. Alguns voltam para casa. Outros vão embora para sempre." },
    { visual: "mestra-smile", text: "A Mestra envelhece dez anos em uma noite e sorri pela primeira vez sem culpa." },
    { visual: "heir", text: "\"Creta é sua para proteger. Não deixe ninguém abrir fendas por tédio. Olhe para cima sem medo.\"" },
    { visual: "sunrise", text: "O vilarejo acorda para um sol inteiro. Crianças correm no mato alto. Você é a nova Mestra." },
  ],
  sussurros: [
    { visual: "rift-close", text: "A queda do Arauto abriu brechas novas. Sussurros escorrem do mato alto." },
    { visual: "echo-creature", text: "Algumas vozes você jura reconhecer — um primo, uma professora morta, um cachorro que nunca existiu." },
    { visual: "vacuum-hum", text: "A Mestra te dá um saco de sal grosso. \"Enquanto os ecos vagam soltos, a fenda tem onde se apoiar.\"" },
  ],
  linhas: [
    { visual: "mestra-porch", text: "A Mestra monta um círculo de pedras atrás da casa e desenha linhas no chão." },
    { visual: "team-night", text: "\"O Arauto era um bezerro. O que vem agora já nasceu adulto.\" O treino dura horas." },
    { visual: "tall-grass", text: "Seus createmons caem exaustos, mas se levantam mais rápido a cada vez." },
  ],
  fragmentos: [
    { visual: "rift-widen", text: "A fenda pulsa agora em ritmo de batida." },
    { visual: "fragments-scatter", text: "Cada pulso cospe fragmentos pequenos — caudas sem dono, pares de olhos sem rosto." },
    { visual: "mestra-silent", text: "\"Se ele terminar antes de você, nós perdemos Creta.\" Capture antes que o Corruptor os chame de volta." },
  ],
  peregrinacao: [
    { visual: "pilgrims", text: "Treinadores dos vilarejos vizinhos chegam em peregrinação a Creta." },
    { visual: "fragments-scatter", text: "Alguns reconhecem antigos parceiros nos fragmentos que ainda restam e choram." },
    { visual: "mestra-silent", text: "Eles te entregam suas capturas e pedem que você termine o trabalho. A Mestra faz café sem olhar." },
  ],
  reconhecimento: [
    { visual: "letters", text: "A Mestra passa a noite desenhando formas no papel e apagando. Desenhando e apagando." },
    { visual: "mestra-fear", text: "\"Preciso ver do que você é capaz antes de te contar o que vem. Senão você desiste.\"" },
    { visual: "rift-widen", text: "Você entende: o próximo teste não é sobre a fenda. É sobre ela." },
  ],
  expande: [
    { visual: "rift-horizon", text: "Matar o Reflexo abriu uma ferida maior do que fechou." },
    { visual: "mirror-visions", text: "Casas aparecem tortas. Árvores crescem de cabeça para baixo." },
    { visual: "mestra-fear", text: "A Mestra parou de fingir que dorme. \"Não vai dar para reverter. Só atravessar.\"" },
  ],
  guardioes: [
    { visual: "shadow-walk", text: "Guardiões tardios aparecem perto da fenda, feitos do medo dos próprios moradores." },
    { visual: "corruptor-form", text: "Alguns têm o rosto de pessoas vivas que você conhece." },
    { visual: "vacuum-reverse", text: "\"Eles não são quem parecem. Capture. Liberte. Siga.\"" },
  ],
  cajado: [
    { visual: "staff-handoff", text: "A Mestra coloca o cajado entre vocês, como quem coloca uma espada." },
    { visual: "confession", text: "\"Cada vez que alguém carrega, fica mais pesado — recebe também os fracassos de quem carregou antes.\"" },
    { visual: "team-night", text: "Ela faz você levantar o cajado. Você sente. Os treinos finais são com ele nas mãos." },
  ],
  planicie: [
    { visual: "mirror-plain", text: "Do outro lado da fenda, uma planície de espelhos quebrados se estende até onde os olhos alcançam." },
    { visual: "mirror-visions", text: "Cada caco mostra uma Creta diferente que não aconteceu." },
    { visual: "echo-creature", text: "Ecos dessas realidades paralelas vagam como criaturas perdidas. Capture com delicadeza." },
  ],
  quebrados: [
    { visual: "two-mestras", text: "Versões suas próprias começam a aparecer nos cacos." },
    { visual: "mirror-chant", text: "Um você mais covarde. Um você que desistiu. Um você que se tornou o próximo Corruptor." },
    { visual: "shadow-walk", text: "Lutar contra si mesmo é estranho: cada golpe acerta duas vezes." },
  ],
  travessia: [
    { visual: "mirror-plain", text: "A planície termina em uma ponte feita dos cacos maiores, estreita, sem corrimão." },
    { visual: "staff-handoff", text: "A Mestra não pode mais te seguir — o cajado começa a lembrar de ser dela." },
    { visual: "enter-rift", text: "\"Vá. Não olhe para trás. Se eu sumir, é porque eu escolhi.\"" },
  ],
};

let cutsceneChapterId = null;
let cutsceneFrameIdx = 0;
let cutsceneElapsed = 0;
let cutsceneLastTick = 0;
let cutscenePaused = false;
const CUTSCENE_FRAME_MS = 6500;

let cutsceneReturnScene = "story";
function startCutscene(chapterId, returnScene) {
  cutsceneChapterId = chapterId;
  cutsceneFrameIdx = 0;
  cutsceneElapsed = 0;
  cutsceneLastTick = performance.now();
  cutscenePaused = false;
  cutsceneReturnScene = returnScene || "story";
  scene = "cutscene";
  startCutsceneMusic();
}

function cutsceneNext() {
  const frames = STORY_CUTSCENES[cutsceneChapterId] || [];
  if (cutsceneFrameIdx < frames.length - 1) {
    cutsceneFrameIdx++;
    cutsceneElapsed = 0;
    cutsceneLastTick = performance.now();
  } else {
    if (story && cutsceneChapterId) {
      story.cutscenesWatched = story.cutscenesWatched || {};
      story.cutscenesWatched[cutsceneChapterId] = true;
      saveStory(story);
    }
    scene = cutsceneReturnScene || "story";
  }
}

function cutscenePrev() {
  if (cutsceneFrameIdx > 0) {
    cutsceneFrameIdx--;
    cutsceneElapsed = 0;
    cutsceneLastTick = performance.now();
  }
}

function cutscenePlayPause() {
  cutscenePaused = !cutscenePaused;
  cutsceneLastTick = performance.now();
}

function hashNoise(i) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function drawCutsceneVisual(visual, x, y, w, h, p = 1) {
  p = Math.max(0, Math.min(1, p));
  ctx.save();

  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const kenZoom = 1 + 0.12 * p;
  const kenShiftX = Math.sin(p * Math.PI) * w * 0.02;
  const kenShiftY = -p * h * 0.03;
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(kenZoom, kenZoom);
  ctx.translate(-(x + w / 2) + kenShiftX, -(y + h / 2) + kenShiftY);

  const fadeIn = Math.min(1, p / 0.15);
  const fadeOut = p > 0.9 ? Math.max(0, 1 - (p - 0.9) / 0.1) : 1;
  const sceneAlpha = Math.min(fadeIn, fadeOut);

  const cx = x + w / 2;
  const cy = y + h / 2;

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  const palettes = {
    "village-dawn": ["#2a1a3a", "#e28a5a"],
    "rift-sky": ["#0a0512", "#3a1055"],
    "mestra-door": ["#1a0f20", "#4a2a1a"],
    "device-handoff": ["#1a1228", "#3a2a4a"],
    "tall-grass": ["#0f2a14", "#2f6a3a"],
    "team-night": ["#050814", "#1a1a3a"],
    "rift-close": ["#100520", "#5a1a8a"],
    "mestra-porch": ["#1f1428", "#4a2f3a"],
    "letters": ["#2a2418", "#6a5a3a"],
    "echo-creature": ["#100028", "#7a2ad4"],
    "vacuum-hum": ["#151520", "#3a3a5a"],
    "road-dusk": ["#200a1a", "#8a3a5a"],
    "shadow-walk": ["#080510", "#3a2a4a"],
    "mestra-chest": ["#1a1008", "#4a3020"],
    "mega-vacuum": ["#0f1020", "#3a5aaa"],
    "arauto-rise": ["#1a0018", "#8a1050"],
    "mist-fall": ["#0a0518", "#4a2a7a"],
    "corruptor-form": ["#1a0818", "#6a1a6a"],
    "voices": ["#080818", "#3a1a5a"],
    "mestra-silent": ["#1a1420", "#3a2a40"],
    "fragments-scatter": ["#140818", "#4a2a5a"],
    "pilgrims": ["#20180a", "#5a4a2a"],
    "vacuum-reverse": ["#081020", "#2a5a8a"],
    "rift-widen": ["#0a0012", "#7a1ad4"],
    "rift-figure": ["#0a0018", "#6a1aaa"],
    "two-mestras": ["#1a1828", "#5a5a7a"],
    "mestra-fear": ["#0a0a14", "#3a2a3a"],
    "mirror-chant": ["#080820", "#5a1a8a"],
    "rift-horizon": ["#050012", "#8a1ad4"],
    "confession": ["#141020", "#3a2a4a"],
    "staff-handoff": ["#181228", "#5a3a5a"],
    "enter-rift": ["#0a0018", "#a02add"],
    "mirror-plain": ["#101020", "#6a6a8a"],
    "mirror-visions": ["#101830", "#5a7aaa"],
    "throne-shards": ["#0a0a18", "#5a3a7a"],
    "first-trainer": ["#180818", "#8a2a6a"],
    "creatures-free": ["#0a2010", "#5aaa5a"],
    "mestra-smile": ["#281810", "#eaba6a"],
    "heir": ["#1a2010", "#6a8a3a"],
    "sunrise": ["#2a1a28", "#ffc66a"],
    "orb-received": ["#2a1810", "#ffd74a"],
    "hill-climb": ["#1a0f28", "#4a2a6a"],
    "orb-lift": ["#1a1428", "#ffe45a"],
    "rift-sealing": ["#2a0828", "#ffd74a"],
    "mestra-enters-rift": ["#0a0518", "#8a2adc"],
    "mirror-shatter": ["#101030", "#d0d8ff"],
    "staff-falling": ["#1a1028", "#ffcf5a"],
  };
  const pal = palettes[visual] || ["#1a1028", "#4a2a6a"];
  grad.addColorStop(0, pal[0]);
  grad.addColorStop(1, pal[1]);
  ctx.globalAlpha = sceneAlpha;
  ctx.fillStyle = grad;
  ctx.fillRect(x - w, y - h, w * 3, h * 3);

  const t = Date.now() / 1000;

  function rift(rx, ry, size, color = "#d45aff") {
    ctx.save();

    const flashSeed = Math.floor(t * 1.4);
    const flashStrength = hashNoise(flashSeed) > 0.82 ? (hashNoise(flashSeed * 3)) : 0;

    const cloudLayers = 14;
    for (let i = 0; i < cloudLayers; i++) {
      const ang = (i / cloudLayers) * Math.PI * 2 + t * 0.35 * (i % 2 ? 1 : -0.7);
      const orbit = size * (0.75 + hashNoise(i * 3.1) * 0.45);
      const cxl = rx + Math.cos(ang) * orbit;
      const cyl = ry + Math.sin(ang) * orbit * 0.75;
      const cr = size * (0.35 + hashNoise(i * 5.3) * 0.3);
      const g = ctx.createRadialGradient(cxl, cyl, 0, cxl, cyl, cr);
      g.addColorStop(0, "#2a0a3add");
      g.addColorStop(0.55, "#130422aa");
      g.addColorStop(1, "#13042200");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cxl, cyl, cr, cr * 0.75, ang, 0, Math.PI * 2);
      ctx.fill();
    }

    const haloGrad = ctx.createRadialGradient(rx, ry, size * 0.1, rx, ry, size * 1.1);
    haloGrad.addColorStop(0, color + "88");
    haloGrad.addColorStop(0.5, color + "33");
    haloGrad.addColorStop(1, color + "00");
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.ellipse(rx, ry, size * 1.1, size * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 20;
    for (let layer = 0; layer < 4; layer++) {
      const rot = t * (0.8 + layer * 0.4) * (layer % 2 ? 1 : -1);
      const r1 = size * (0.12 + layer * 0.05);
      const r2 = size * (0.55 + layer * 0.12);
      const hex = Math.round(180 - layer * 35).toString(16).padStart(2, "0");
      ctx.strokeStyle = color + hex;
      ctx.lineWidth = 2 + layer * 0.4;
      ctx.beginPath();
      const turns = 44;
      for (let j = 0; j <= turns; j++) {
        const p = j / turns;
        const a = rot + p * Math.PI * 5;
        const rad = r1 + (r2 - r1) * p;
        const px = rx + Math.cos(a) * rad;
        const py = ry + Math.sin(a) * rad * 0.85;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    const eyePulse = 1 + Math.sin(t * 2.4) * 0.08;
    const eyeGrad = ctx.createRadialGradient(rx, ry, 0, rx, ry, size * 0.4 * eyePulse);
    eyeGrad.addColorStop(0, "#ffffff");
    eyeGrad.addColorStop(0.18, color);
    eyeGrad.addColorStop(0.6, color + "55");
    eyeGrad.addColorStop(1, color + "00");
    ctx.fillStyle = eyeGrad;
    ctx.beginPath();
    ctx.ellipse(rx, ry, size * 0.4 * eyePulse, size * 0.5 * eyePulse, 0, 0, Math.PI * 2);
    ctx.fill();

    const boltCount = 6;
    for (let b = 0; b < boltCount; b++) {
      const seed = Math.floor(t * 3) * 13 + b * 29;
      if (hashNoise(seed) < 0.55) continue;
      const baseAngle = (b / boltCount) * Math.PI * 2 + hashNoise(seed * 7) * 0.6;
      const len = size * (0.7 + hashNoise(seed * 11) * 0.8);
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.2;
      let px = rx;
      let py = ry;
      ctx.beginPath();
      ctx.moveTo(px, py);
      const segs = 9;
      for (let s = 1; s <= segs; s++) {
        const p = s / segs;
        const baseX = rx + Math.cos(baseAngle) * len * p;
        const baseY = ry + Math.sin(baseAngle) * len * p;
        const jitter = size * 0.22 * (1 - p * 0.4);
        px = baseX + (hashNoise(seed * 17 + s) - 0.5) * jitter;
        py = baseY + (hashNoise(seed * 19 + s) - 0.5) * jitter;
        ctx.lineTo(px, py);
        if ((s === 3 || s === 6) && hashNoise(seed * 23 + s) > 0.4) {
          const forkAng = baseAngle + (hashNoise(seed * 29 + s) - 0.5) * 1.4;
          const forkLen = size * 0.35 * (1 - p);
          const fx2 = px + Math.cos(forkAng) * forkLen;
          const fy2 = py + Math.sin(forkAng) * forkLen;
          ctx.lineTo(fx2, fy2);
          ctx.moveTo(px, py);
        }
      }
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.globalAlpha = ctx.globalAlpha * 0.35;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = color + "88";
    ctx.lineWidth = 1;
    for (let i = 0; i < 28; i++) {
      const rnx = hashNoise(i * 3.1);
      const rny = (hashNoise(i * 5.7) + t * 0.45) % 1;
      const rrx = rx - size + rnx * size * 2;
      const rry = ry - size + rny * size * 2;
      const ddx = (rrx - rx) / size;
      const ddy = (rry - ry) / size;
      if (ddx * ddx + ddy * ddy < 1) {
        ctx.beginPath();
        ctx.moveTo(rrx, rry);
        ctx.lineTo(rrx - 5, rry + 14);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (flashStrength > 0) {
      ctx.fillStyle = `rgba(240,210,255,${flashStrength * 0.28})`;
      ctx.fillRect(x, y, w, h);
    }

    ctx.restore();
  }

  function hut(hx, hy, s) {
    const shadowGrad = ctx.createLinearGradient(hx - s, hy - s / 2, hx + s, hy + s / 2);
    shadowGrad.addColorStop(0, "#2a1810");
    shadowGrad.addColorStop(1, "#4a2e1c");
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(hx - s, hy - s / 2, s * 2, s);
    ctx.fillStyle = "#1a0f08";
    for (let p2 = 0; p2 < 4; p2++) {
      ctx.fillRect(hx - s, hy - s / 2 + (s / 4) * p2, s * 2, 1);
    }
    const roofGrad = ctx.createLinearGradient(hx, hy - s, hx, hy - s / 2);
    roofGrad.addColorStop(0, "#8a4a28");
    roofGrad.addColorStop(1, "#5a2a14");
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(hx - s - 4, hy - s / 2);
    ctx.lineTo(hx, hy - s);
    ctx.lineTo(hx + s + 4, hy - s / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#3a1a08";
    ctx.fillRect(hx + s / 3, hy - s * 0.95, s / 5, s / 2);
    ctx.globalAlpha = ctx.globalAlpha * (0.4 + Math.sin(t + hx) * 0.2);
    ctx.fillStyle = "#cccccc";
    for (let p2 = 0; p2 < 4; p2++) {
      ctx.beginPath();
      ctx.ellipse(hx + s / 3 + s / 10, hy - s * 1.1 - p2 * 6, 4 + p2, 3 + p2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = sceneAlpha;
    const winGlow = 0.6 + Math.sin(t * 2 + hx) * 0.2;
    ctx.fillStyle = `rgba(255,182,74,${winGlow})`;
    ctx.fillRect(hx - s / 4, hy - s / 6, s / 2, s / 2);
    ctx.fillStyle = "#ffd88a";
    ctx.fillRect(hx - s / 4 + 2, hy - s / 6 + 2, s / 2 - 4, 2);
    ctx.fillStyle = "#3a2418";
    ctx.fillRect(hx - 1, hy - s / 6, 2, s / 2);
    ctx.fillRect(hx - s / 4, hy - s / 6 + s / 4 - 1, s / 2, 2);
  }

  function mestraSil(mx, my, scale, tint = "#b89a6a") {
    const cloakGrad = ctx.createLinearGradient(mx, my - 24 * scale, mx, my + 24 * scale);
    cloakGrad.addColorStop(0, "#2a1a30");
    cloakGrad.addColorStop(1, "#0a0510");
    ctx.fillStyle = cloakGrad;
    ctx.beginPath();
    ctx.moveTo(mx - 16 * scale, my + 26 * scale);
    ctx.lineTo(mx - 14 * scale, my - 18 * scale);
    ctx.quadraticCurveTo(mx, my - 26 * scale, mx + 14 * scale, my - 18 * scale);
    ctx.lineTo(mx + 16 * scale, my + 26 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#3a2a4a";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#1a1020";
    ctx.beginPath();
    ctx.arc(mx, my - 28 * scale, 11 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(mx, my - 26 * scale, 8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a1810";
    ctx.fillRect(mx - 4 * scale, my - 28 * scale, 2 * scale, 2 * scale);
    ctx.fillRect(mx + 2 * scale, my - 28 * scale, 2 * scale, 2 * scale);
    ctx.fillStyle = "#e8e8e8";
    ctx.beginPath();
    ctx.moveTo(mx - 14 * scale, my - 40 * scale);
    ctx.lineTo(mx + 14 * scale, my - 40 * scale);
    ctx.lineTo(mx + 18 * scale, my - 34 * scale);
    ctx.lineTo(mx - 18 * scale, my - 34 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d8d8b8";
    ctx.fillRect(mx - 18 * scale, my - 34 * scale, 36 * scale, 2 * scale);
    const staffGrad = ctx.createLinearGradient(mx + 14 * scale, my - 40 * scale, mx + 14 * scale, my + 20 * scale);
    staffGrad.addColorStop(0, "#8a6a30");
    staffGrad.addColorStop(1, "#4a3418");
    ctx.fillStyle = staffGrad;
    ctx.fillRect(mx + 14 * scale, my - 40 * scale, 3 * scale, 60 * scale);
    ctx.fillStyle = "#ffcf5a";
    ctx.shadowColor = "#ffcf5a";
    ctx.shadowBlur = 8 * scale;
    ctx.beginPath();
    ctx.arc(mx + 15.5 * scale, my - 42 * scale, 3 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function hero(hx, hy, scale) {
    const isGirl = activeGender() === "girl";
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(hx, hy + 22 * scale, 14 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f5c9a0";
    ctx.beginPath();
    ctx.arc(hx, hy - 24 * scale, 8 * scale, 0, Math.PI * 2);
    ctx.fill();
    if (isGirl) {
      ctx.fillStyle = "#6a3a20";
      ctx.beginPath();
      ctx.moveTo(hx - 9 * scale, hy - 28 * scale);
      ctx.quadraticCurveTo(hx, hy - 36 * scale, hx + 9 * scale, hy - 28 * scale);
      ctx.lineTo(hx + 10 * scale, hy - 14 * scale);
      ctx.lineTo(hx + 12 * scale, hy - 10 * scale);
      ctx.lineTo(hx + 9 * scale, hy - 16 * scale);
      ctx.lineTo(hx + 8 * scale, hy - 22 * scale);
      ctx.lineTo(hx - 8 * scale, hy - 22 * scale);
      ctx.lineTo(hx - 9 * scale, hy - 16 * scale);
      ctx.lineTo(hx - 12 * scale, hy - 10 * scale);
      ctx.lineTo(hx - 10 * scale, hy - 14 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ff8ab5";
      ctx.beginPath();
      ctx.arc(hx + 7 * scale, hy - 28 * scale, 2 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a1a2a";
      ctx.fillRect(hx - 5 * scale, hy - 25 * scale, 2 * scale, 2 * scale);
      ctx.fillRect(hx + 3 * scale, hy - 25 * scale, 2 * scale, 2 * scale);
      ctx.fillStyle = "#ff5a8a";
      ctx.fillRect(hx - 1 * scale, hy - 21 * scale, 3 * scale, 1 * scale);
    } else {
      ctx.fillStyle = "#3a2a1a";
      ctx.beginPath();
      ctx.moveTo(hx - 8 * scale, hy - 30 * scale);
      ctx.lineTo(hx + 8 * scale, hy - 30 * scale);
      ctx.lineTo(hx + 8 * scale, hy - 26 * scale);
      ctx.lineTo(hx + 12 * scale, hy - 24 * scale);
      ctx.lineTo(hx - 12 * scale, hy - 24 * scale);
      ctx.lineTo(hx - 8 * scale, hy - 26 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1a1a2a";
      ctx.fillRect(hx - 5 * scale, hy - 25 * scale, 3 * scale, 2 * scale);
      ctx.fillRect(hx + 2 * scale, hy - 25 * scale, 3 * scale, 2 * scale);
    }
    const torsoTop = isGirl ? "#ff7ab0" : "#4a7acc";
    const torsoBot = isGirl ? "#b03770" : "#1a3a8a";
    const torsoGrad = ctx.createLinearGradient(hx - 9 * scale, hy - 16 * scale, hx + 9 * scale, hy + 8 * scale);
    torsoGrad.addColorStop(0, torsoTop);
    torsoGrad.addColorStop(1, torsoBot);
    ctx.fillStyle = torsoGrad;
    if (isGirl) {
      ctx.beginPath();
      ctx.moveTo(hx - 9 * scale, hy - 16 * scale);
      ctx.lineTo(hx + 9 * scale, hy - 16 * scale);
      ctx.lineTo(hx + 7 * scale, hy + 2 * scale);
      ctx.lineTo(hx + 14 * scale, hy + 16 * scale);
      ctx.lineTo(hx - 14 * scale, hy + 16 * scale);
      ctx.lineTo(hx - 7 * scale, hy + 2 * scale);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(hx - 9 * scale, hy - 16 * scale, 18 * scale, 24 * scale);
      ctx.fillStyle = "#6a9adf";
      ctx.fillRect(hx - 1 * scale, hy - 16 * scale, 2 * scale, 24 * scale);
    }
    ctx.fillStyle = "#f5c9a0";
    ctx.fillRect(hx - 12 * scale, hy - 12 * scale, 3 * scale, 14 * scale);
    ctx.fillRect(hx + 9 * scale, hy - 12 * scale, 3 * scale, 14 * scale);
    if (isGirl) {
      ctx.fillStyle = "#f5c9a0";
      ctx.fillRect(hx - 8 * scale, hy + 16 * scale, 5 * scale, 6 * scale);
      ctx.fillRect(hx + 3 * scale, hy + 16 * scale, 5 * scale, 6 * scale);
      ctx.fillStyle = "#5a2a3a";
      ctx.fillRect(hx - 8 * scale, hy + 22 * scale, 5 * scale, 2 * scale);
      ctx.fillRect(hx + 3 * scale, hy + 22 * scale, 5 * scale, 2 * scale);
    } else {
      ctx.fillStyle = "#1a1a2a";
      ctx.fillRect(hx - 9 * scale, hy + 8 * scale, 8 * scale, 14 * scale);
      ctx.fillRect(hx + 1 * scale, hy + 8 * scale, 8 * scale, 14 * scale);
      ctx.fillStyle = "#0a0a18";
      ctx.fillRect(hx - 9 * scale, hy + 20 * scale, 8 * scale, 2 * scale);
      ctx.fillRect(hx + 1 * scale, hy + 20 * scale, 8 * scale, 2 * scale);
    }
  }

  function grassBlades(gy) {
    ctx.fillStyle = "#0f2a14";
    ctx.fillRect(x, gy, w, y + h - gy);
    const rows = 3;
    const shades = ["#1a3a1f", "#2a5a2a", "#3f7a3f"];
    for (let r2 = 0; r2 < rows; r2++) {
      ctx.fillStyle = shades[r2];
      const base = gy - r2 * 6;
      const amp = 1 + r2 * 1.5;
      for (let i = 0; i < 60; i++) {
        const bx = x + (i / 60) * w + Math.sin(t * (1 + r2 * 0.3) + i) * amp;
        const bh = 18 + (i % 5) * 6 + r2 * 4;
        ctx.fillRect(bx, base - bh, 3, bh);
        if (r2 === rows - 1 && i % 6 === 0) {
          ctx.fillStyle = "#ffe45a88";
          ctx.fillRect(bx - 1, base - bh - 3, 5, 4);
          ctx.fillStyle = shades[r2];
        }
      }
    }
  }

  function mountains(baseY, farColor, nearColor) {
    ctx.fillStyle = farColor;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    for (let i = 0; i <= 12; i++) {
      const mx = x + (i / 12) * w;
      const my = baseY - 40 - hashNoise(i * 3.1) * 50;
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(x + w, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = nearColor;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    for (let i = 0; i <= 10; i++) {
      const mx = x + (i / 10) * w;
      const my = baseY - 25 - hashNoise(i * 5.7 + 99) * 35;
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(x + w, baseY);
    ctx.closePath();
    ctx.fill();
  }

  function lightShafts(sx, sy, count, color) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI + t * 0.05;
      const g = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * w, sy + Math.sin(a) * h);
      g.addColorStop(0, color + "44");
      g.addColorStop(1, color + "00");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - 0.04) * w * 1.5, sy + Math.sin(a - 0.04) * h * 1.5);
      ctx.lineTo(sx + Math.cos(a + 0.04) * w * 1.5, sy + Math.sin(a + 0.04) * h * 1.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function dustMotes(count, color, speed = 1) {
    for (let i = 0; i < count; i++) {
      const nx = hashNoise(i * 3.7);
      const ny = hashNoise(i * 7.3 + 0.5);
      const mx = x + ((nx * w + t * 8 * speed) % w);
      const my = y + ((ny * h + Math.sin(t + i) * 10) % h);
      ctx.globalAlpha = sceneAlpha * (0.3 + hashNoise(i * 11) * 0.5);
      ctx.fillStyle = color;
      ctx.fillRect(mx, my, 2, 2);
    }
    ctx.globalAlpha = sceneAlpha;
  }

  function rainFall(density, color = "#88aaddaa") {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    for (let i = 0; i < density; i++) {
      const rx = x + (hashNoise(i * 2.1) * w + t * 600) % w;
      const ry = y + (hashNoise(i * 3.7 + 1) * h + t * 800) % h;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 12);
      ctx.stroke();
    }
  }

  function embers(count, color) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const ex = x + ((hashNoise(i * 4.1) * w + Math.sin(t + i) * 20));
      const ey = y + h - ((t * 30 + hashNoise(i * 6.3) * h) % h);
      ctx.globalAlpha = sceneAlpha * (0.5 + hashNoise(i * 9) * 0.5);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.5 + hashNoise(i * 13) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = sceneAlpha;
  }

  function shardField() {
    const groundGrad = ctx.createLinearGradient(0, y + h * 0.5, 0, y + h);
    groundGrad.addColorStop(0, "#1a1830");
    groundGrad.addColorStop(1, "#08060e");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(x, y + h * 0.55, w, h * 0.45);
    for (let i = 0; i < 50; i++) {
      const nx = hashNoise(i * 1.7);
      const ny = hashNoise(i * 3.3);
      const sx = x + nx * w;
      const sy = y + h * (0.55 + ny * 0.4);
      const size = 10 + hashNoise(i * 5.1) * 20;
      const rot = hashNoise(i * 7.1) * Math.PI;
      const tilt = Math.sin(t * 0.5 + i) * 0.05;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot + tilt);
      const shardGrad = ctx.createLinearGradient(0, -size, 0, size);
      shardGrad.addColorStop(0, "#e0e8ff");
      shardGrad.addColorStop(0.5, "#8a9acc");
      shardGrad.addColorStop(1, "#2a2a4a");
      ctx.fillStyle = shardGrad;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.7, -size * 0.3);
      ctx.lineTo(size * 0.4, size * 0.8);
      ctx.lineTo(-size * 0.3, size * 0.5);
      ctx.lineTo(-size * 0.5, -size * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ffffff66";
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.globalAlpha = ctx.globalAlpha * 0.6;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-size * 0.2, -size * 0.8, 2, size * 0.6);
      ctx.globalAlpha = sceneAlpha;
      ctx.restore();
    }
  }

  switch (visual) {
    case "village-dawn": {
      const sunY = y + h * (0.55 - 0.25 * p);
      const sunGlow = ctx.createRadialGradient(cx, sunY, 0, cx, sunY, 140);
      sunGlow.addColorStop(0, "#ffe8a0");
      sunGlow.addColorStop(0.3, "#ff9a5a66");
      sunGlow.addColorStop(1, "#ff9a5a00");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#ffe8a0";
      ctx.shadowColor = "#ffcf5a";
      ctx.shadowBlur = 32;
      ctx.beginPath();
      ctx.arc(cx, sunY, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      mountains(y + h * 0.7, "#3a2a4a", "#2a1a3a");
      ctx.fillStyle = "#1a1020";
      ctx.fillRect(x, y + h * 0.85, w, h * 0.15);
      hut(x + w * 0.2, y + h * 0.82, 24);
      hut(x + w * 0.45, y + h * 0.87, 32);
      hut(x + w * 0.72, y + h * 0.82, 26);
      for (let i = 0; i < 3; i++) {
        const bx = x + w * (0.3 + i * 0.2) + Math.sin(t * 0.5 + i) * 40;
        const by = y + h * (0.3 + Math.sin(t + i) * 0.03);
        ctx.fillStyle = "#1a1020";
        ctx.beginPath();
        ctx.moveTo(bx - 6, by);
        ctx.lineTo(bx, by - 3);
        ctx.lineTo(bx + 6, by);
        ctx.stroke();
      }
      dustMotes(30, "#ffd88a", 0.5);
      break;
    }
    case "rift-sky":
    case "rift-widen":
    case "rift-horizon":
    case "enter-rift": {
      for (let i = 0; i < 100; i++) {
        const sx = x + hashNoise(i * 1.3) * w;
        const sy = y + hashNoise(i * 2.7) * h * 0.7;
        ctx.globalAlpha = sceneAlpha * (0.3 + Math.sin(t + i) * 0.4);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = sceneAlpha;
      if (visual === "rift-horizon" || visual === "enter-rift") {
        mountains(y + h * 0.85, "#1a0a28", "#0a0518");
      }
      const riftSize = Math.min(w, h) * (0.15 + 0.3 * p);
      rift(cx, cy, riftSize);
      if (visual === "rift-widen" || visual === "rift-horizon" || visual === "enter-rift") {
        if (p > 0.3) rift(cx - 60, cy + 20, riftSize * 0.7, "#aa4adc");
        if (p > 0.55) rift(cx + 80, cy - 30, riftSize * 0.6, "#d45aff");
      }
      if (Math.floor(t * 2) % 7 === 0 && p > 0.2) {
        ctx.strokeStyle = "#ffffffaa";
        ctx.lineWidth = 2;
        ctx.beginPath();
        const arcStart = cx + (hashNoise(Math.floor(t * 2)) - 0.5) * riftSize;
        ctx.moveTo(arcStart, cy - riftSize * 0.5);
        for (let i = 0; i < 5; i++) {
          ctx.lineTo(arcStart + (hashNoise(Math.floor(t * 2) * 7 + i) - 0.5) * 40, cy - riftSize * 0.5 + i * 20);
        }
        ctx.stroke();
      }
      if (visual === "enter-rift") {
        const heroX = cx - w * 0.2 + p * w * 0.2;
        hero(heroX, y + h - 40, 1.2);
        ctx.fillStyle = "rgba(212,90,255,0.4)";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(heroX + (i - 1) * 8, y + h - 20, 16, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      embers(40, "#d45aff");
      break;
    }
    case "mestra-door":
    case "mestra-porch":
    case "mestra-silent":
    case "mestra-fear": {
      ctx.fillStyle = "#0a0612";
      ctx.fillRect(x, y + h * 0.8, w, h * 0.2);
      ctx.fillStyle = "#2a1810";
      ctx.fillRect(x + w * 0.5, y + h * 0.25, w * 0.35, h * 0.6);
      const doorGrad = ctx.createLinearGradient(x + w * 0.55, y, x + w * 0.8, y);
      doorGrad.addColorStop(0, "#5a3420");
      doorGrad.addColorStop(0.5, "#3a1e10");
      doorGrad.addColorStop(1, "#5a3420");
      ctx.fillStyle = doorGrad;
      ctx.fillRect(x + w * 0.55, y + h * 0.3, w * 0.25, h * 0.55);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = "#1a0a04";
        ctx.fillRect(x + w * 0.55, y + h * 0.3 + (h * 0.55 / 4) * i, w * 0.25, 1);
      }
      ctx.fillStyle = "#ffcf5a";
      ctx.shadowColor = "#ffcf5a";
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(x + w * 0.78, y + h * 0.58, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      const lanternY = y + h * 0.3;
      const lanternX = x + w * 0.88;
      ctx.fillStyle = "#1a0a04";
      ctx.fillRect(lanternX - 1, y + h * 0.22, 2, h * 0.1);
      ctx.fillStyle = "#3a2a1a";
      ctx.fillRect(lanternX - 8, lanternY, 16, 20);
      const lanternAlpha = 0.5 + Math.sin(t * 3) * 0.3;
      ctx.fillStyle = `rgba(255,207,90,${lanternAlpha})`;
      ctx.shadowColor = "#ffcf5a";
      ctx.shadowBlur = 20;
      ctx.fillRect(lanternX - 6, lanternY + 2, 12, 16);
      ctx.shadowBlur = 0;
      const mestraX = x + w * (0.1 + 0.2 * Math.min(1, p * 1.5));
      mestraSil(mestraX, y + h * 0.8, 2);
      if (visual === "mestra-fear" && p > 0.4) {
        ctx.globalAlpha = sceneAlpha * (Math.sin(t * 8) * 0.3 + 0.5);
        ctx.fillStyle = "#ff5a5a";
        ctx.fillRect(mestraX - 20, y + h * 0.8 - 20, 40, 4);
        ctx.globalAlpha = sceneAlpha;
      }
      if (visual === "mestra-porch") dustMotes(20, "#ffcf5a", 0.3);
      break;
    }
    case "device-handoff":
    case "mega-vacuum":
    case "vacuum-hum":
    case "vacuum-reverse": {
      const mX = x + w * 0.3;
      const hX = x + w * 0.7 - (1 - Math.min(1, p * 2)) * w * 0.1;
      mestraSil(mX, y + h * 0.7, 1.8);
      hero(hX, y + h * 0.78, 1.8);
      const deviceProgress = Math.min(1, Math.max(0, (p - 0.3) / 0.4));
      const deviceX = mX + (cx - mX) * deviceProgress;
      ctx.fillStyle = "#c0c0c0";
      ctx.fillRect(deviceX - 30, cy, 60, 20);
      ctx.fillStyle = "#6a6a8a";
      ctx.fillRect(deviceX - 6, cy - 18, 12, 20);
      if (visual === "vacuum-reverse") {
        ctx.strokeStyle = "#4acb63";
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const r = 20 + i * 8 + Math.sin(t * 3 + i) * 4;
          ctx.globalAlpha = sceneAlpha * (1 - i / 8);
          ctx.beginPath();
          ctx.arc(deviceX, cy + 10, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = sceneAlpha;
      }
      break;
    }
    case "tall-grass": {
      mountains(y + h * 0.6, "#1a2018", "#0a1008");
      const heroX = x + w * 0.2 + p * w * 0.6;
      hero(heroX, y + h - 80, 1.4);
      grassBlades(y + h - 20);
      embers(15, "#9aff7a");
      break;
    }
    case "team-night":
      for (let i = 0; i < 80; i++) {
        const sx = x + (i * 73) % w;
        const sy = y + (i * 29) % (h * 0.6);
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i));
        ctx.globalAlpha = sceneAlpha * tw;
        ctx.fillStyle = i % 7 === 0 ? "#ffd88a" : "#ffffff";
        ctx.fillRect(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
      }
      ctx.globalAlpha = sceneAlpha;
      for (let i = 0; i < 3; i++) {
        const ex = x + w * (0.3 + i * 0.2);
        ctx.fillStyle = "#6a3aaa";
        ctx.beginPath();
        ctx.arc(ex, y + h * 0.75, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(ex - 6, y + h * 0.73, 3, 3);
        ctx.fillRect(ex + 3, y + h * 0.73, 3, 3);
      }
      break;
    case "rift-close":
    case "rift-figure":
      rift(cx, cy, Math.min(w, h) * 0.5);
      if (visual === "rift-figure") mestraSil(cx, y + h - 40, 1.5, "#aaaaaa");
      break;
    case "letters":
      for (let i = 0; i < 8; i++) {
        const lx = x + 40 + (i % 4) * (w / 4 - 10);
        const ly = y + 30 + Math.floor(i / 4) * (h / 2 - 20);
        ctx.fillStyle = "#f0e6c8";
        ctx.fillRect(lx, ly, 80, 60);
        ctx.strokeStyle = "#8a6a3a";
        ctx.strokeRect(lx, ly, 80, 60);
        ctx.fillStyle = "#3a2a1a";
        for (let j = 0; j < 5; j++) ctx.fillRect(lx + 8, ly + 10 + j * 10, 64, 2);
      }
      break;
    case "echo-creature": {
      const coreR = 18 + Math.sin(t * 2) * 3;
      const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, 140);
      aura.addColorStop(0, "rgba(255,170,255,0.7)");
      aura.addColorStop(0.5, "rgba(212,90,255,0.3)");
      aura.addColorStop(1, "rgba(212,90,255,0)");
      ctx.fillStyle = aura;
      ctx.fillRect(x, y, w, h);
      for (let i = 0; i < 7; i++) {
        const a = t * (1 + i * 0.1) + i;
        const r = 40 + Math.sin(t + i) * 10;
        const ex = cx + Math.cos(a) * r;
        const ey = cy + Math.sin(a) * r * 0.4;
        ctx.fillStyle = `rgba(212,90,255,${0.3 + (i % 3) * 0.2})`;
        ctx.shadowColor = "#d45aff";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(ex, ey, 10 + (i % 3) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#ff88ff";
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#2a0020";
      ctx.fillRect(cx - 6, cy - 4, 3, 3);
      ctx.fillRect(cx + 3, cy - 4, 3, 3);
      embers(20, "#ff88ff");
      break;
    }
    case "road-dusk":
      ctx.fillStyle = "#3a2a1a";
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(cx - 40, y + h * 0.5);
      ctx.lineTo(cx + 40, y + h * 0.5);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ff8a3a";
      ctx.beginPath();
      ctx.arc(cx, y + h * 0.55, 24, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "shadow-walk": {
      ctx.fillStyle = "#08040c";
      ctx.fillRect(x, y + h * 0.8, w, h * 0.2);
      for (let i = 8; i >= 0; i--) {
        const offX = cx - i * 24;
        const alpha = 0.6 - i * 0.07;
        ctx.fillStyle = `rgba(20,0,30,${alpha})`;
        ctx.beginPath();
        ctx.ellipse(offX, y + h * 0.85, 16, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(60,10,90,${alpha * 0.6})`;
        ctx.beginPath();
        ctx.ellipse(offX + 6, cy, 14 - i, 34 - i * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, 22, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d45aff";
      ctx.shadowColor = "#d45aff";
      ctx.shadowBlur = 16;
      ctx.fillRect(cx - 6, cy - 10, 4, 6);
      ctx.fillRect(cx + 2, cy - 10, 4, 6);
      ctx.shadowBlur = 0;
      embers(10, "#3a0a5a");
      break;
    }
    case "mestra-chest":
      ctx.fillStyle = "#4a3020";
      ctx.fillRect(cx - 60, cy, 120, 60);
      ctx.fillStyle = "#8a6030";
      ctx.fillRect(cx - 60, cy - 20, 120, 24);
      ctx.fillStyle = "#ffcf5a";
      ctx.fillRect(cx - 4, cy, 8, 12);
      ctx.fillStyle = "#fff8c8";
      ctx.globalAlpha = 0.4 + Math.sin(t * 4) * 0.2;
      ctx.fillRect(cx - 58, cy - 18, 116, 20);
      ctx.globalAlpha = 1;
      break;
    case "arauto-rise": {
      rift(cx, y + h * 0.3, Math.min(w, h) * 0.35);
      const riseP = Math.min(1, p * 1.3);
      const figY = y + h * (1.0 - 0.35 * riseP);
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = `rgba(170,60,200,${0.08 + (i % 3) * 0.05})`;
        ctx.beginPath();
        ctx.ellipse(cx + Math.sin(t + i) * 30, figY + i * 8, 60 - i * 2, 15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#1a0a1a";
      ctx.shadowColor = "#ff4aff";
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.ellipse(cx, figY, 40, 70, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff4aff";
      ctx.shadowColor = "#ff88ff";
      ctx.shadowBlur = 14;
      const eyeFlicker = 0.5 + Math.sin(t * 6) * 0.5;
      ctx.globalAlpha = sceneAlpha * eyeFlicker;
      ctx.fillRect(cx - 12, figY - 20, 6, 10);
      ctx.fillRect(cx + 6, figY - 20, 6, 10);
      ctx.globalAlpha = sceneAlpha;
      ctx.shadowBlur = 0;
      embers(30, "#ff4aff");
      break;
    }
    case "mist-fall": {
      for (let i = 0; i < 20; i++) {
        const layer = i % 4;
        ctx.fillStyle = `rgba(170,60,200,${0.06 + layer * 0.08})`;
        ctx.beginPath();
        ctx.ellipse(
          x + ((i * 67 + t * 20 * (layer + 1)) % (w + 100)) - 50,
          cy + Math.sin(t * 0.5 + i) * 20 + layer * 10,
          60 + layer * 10,
          18,
          0, 0, Math.PI * 2
        );
        ctx.fill();
      }
      embers(20, "#aa4adc");
      break;
    }
    case "corruptor-form":
    case "voices": {
      const bodyScale = 0.4 + 0.6 * p;
      const wobble = Math.sin(t * 2) * 4;
      const bodyGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 100 * bodyScale);
      bodyGrad.addColorStop(0, "#5a1a5a");
      bodyGrad.addColorStop(0.6, "#2a0a2a");
      bodyGrad.addColorStop(1, "#0a0014");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 100 * bodyScale);
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const bulge = 1 + Math.sin(t * 3 + i * 0.8) * 0.1;
        const rx = 80 * bodyScale * bulge;
        const ry = 100 * bodyScale * bulge;
        ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * rx + wobble, cy + Math.sin(a - Math.PI / 2) * ry);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ff5aff44";
      ctx.lineWidth = 1;
      ctx.stroke();
      const eyes = [[-25, -20], [10, -30], [20, 0], [-15, 15], [25, 20], [-5, -10], [30, -10], [-30, 5]];
      for (let i = 0; i < eyes.length; i++) {
        if (p < (i + 1) / eyes.length * 0.9) continue;
        const [ex, ey] = eyes[i];
        const flick = 0.6 + Math.sin(t * 4 + i) * 0.4;
        ctx.globalAlpha = sceneAlpha * flick;
        ctx.fillStyle = "#ff5aff";
        ctx.shadowColor = "#ff88ff";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx + ex * bodyScale + wobble, cy + ey * bodyScale, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.shadowBlur = 0;
        ctx.fillRect(cx + ex * bodyScale - 1 + wobble, cy + ey * bodyScale - 1, 2, 2);
      }
      ctx.globalAlpha = sceneAlpha;
      if (visual === "voices") {
        for (let i = 0; i < 6; i++) {
          ctx.strokeStyle = `rgba(212,90,255,${0.5 - i * 0.07})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 100 + i * 25 + Math.sin(t * 3 + i) * 6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      embers(25, "#ff5aff");
      break;
    }
    case "fragments-scatter":
      for (let i = 0; i < 30; i++) {
        const driftX = Math.sin(t * 0.6 + i) * 10;
        const driftY = Math.cos(t * 0.4 + i * 1.3) * 6;
        const fx = x + (i * 73) % w + driftX;
        const fy = y + (i * 41) % h + driftY;
        const rot = t * 0.3 + i;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(rot);
        ctx.fillStyle = ["#aa4adc", "#4acb63", "#ffcf5a", "#5a9aff"][i % 4];
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 8;
        ctx.fillRect(-7, -7, 14, 14);
        ctx.restore();
      }
      break;
    case "pilgrims":
      for (let i = 0; i < 5; i++) hero(x + w * (0.2 + i * 0.15), y + h * 0.75, 1);
      break;
    case "two-mestras":
      mestraSil(x + w * 0.3, y + h * 0.75, 1.6, "#b89a6a");
      mestraSil(x + w * 0.7, y + h * 0.75, 1.6, "#8a6aca");
      break;
    case "mirror-chant":
      mestraSil(cx, y + h * 0.8, 1.8, "#8a6aca");
      ctx.strokeStyle = "#d45aff";
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy - 20, 40 + i * 20 + Math.sin(t * 4 + i) * 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case "confession":
      mestraSil(cx, y + h * 0.8, 2, "#b89a6a");
      ctx.fillStyle = "#fff4";
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 60, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "staff-handoff": {
      mestraSil(x + w * 0.3, y + h * 0.8, 1.5);
      hero(x + w * 0.7, y + h * 0.82, 1.5);
      const staffAngle = Math.sin(t * 0.5) * 0.05;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(staffAngle);
      const staffGrad = ctx.createLinearGradient(0, -40, 0, 40);
      staffGrad.addColorStop(0, "#a07a30");
      staffGrad.addColorStop(1, "#3a2810");
      ctx.fillStyle = staffGrad;
      ctx.fillRect(-3, -40, 6, 80);
      ctx.fillStyle = "#ffcf5a";
      ctx.shadowColor = "#ffdf7a";
      ctx.shadowBlur = 28 + Math.sin(t * 3) * 8;
      ctx.beginPath();
      ctx.arc(0, -46, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(-3, -49, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      embers(20, "#ffcf5a");
      break;
    }
    case "mirror-plain":
    case "mirror-visions":
      shardField();
      if (visual === "mirror-visions") {
        for (let i = 0; i < 8; i++) {
          const ex = x + w * (0.1 + (i % 4) * 0.25);
          const ey = y + h * (0.2 + Math.floor(i / 4) * 0.2);
          ctx.strokeStyle = `rgba(212,90,255,${0.4 + Math.sin(t + i) * 0.2})`;
          ctx.lineWidth = 2;
          ctx.strokeRect(ex, ey, 60, 40);
          ctx.fillStyle = `rgba(90,154,255,${0.2 + (i % 3) * 0.1})`;
          ctx.fillRect(ex + 2, ey + 2, 56, 36);
        }
      }
      dustMotes(40, "#aabbdd", 0.2);
      break;
    case "throne-shards":
    case "first-trainer": {
      shardField();
      const throneGrad = ctx.createLinearGradient(cx, cy - 60, cx, y + h);
      throneGrad.addColorStop(0, "#3a1a4a");
      throneGrad.addColorStop(1, "#0a0618");
      ctx.fillStyle = throneGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 80, y + h);
      ctx.lineTo(cx - 50, cy - 80);
      ctx.lineTo(cx - 40, cy - 40);
      ctx.lineTo(cx + 40, cy - 40);
      ctx.lineTo(cx + 50, cy - 80);
      ctx.lineTo(cx + 80, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#d45aff66";
      ctx.lineWidth = 1;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const sh = cy - 80 + i * 10;
        ctx.fillStyle = "#6a2a8a";
        ctx.beginPath();
        ctx.moveTo(cx - 50 + i * 2, sh);
        ctx.lineTo(cx - 40 + i * 3, sh + 10);
        ctx.lineTo(cx - 55 + i * 2, sh + 15);
        ctx.closePath();
        ctx.fill();
      }
      if (visual === "first-trainer") {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.beginPath();
        ctx.ellipse(cx, cy + 12, 22, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        const cloakGrad = ctx.createLinearGradient(cx, cy - 45, cx, cy + 10);
        cloakGrad.addColorStop(0, "#4a1a4a");
        cloakGrad.addColorStop(1, "#1a0518");
        ctx.fillStyle = cloakGrad;
        ctx.beginPath();
        ctx.moveTo(cx - 22, cy + 10);
        ctx.lineTo(cx - 18, cy - 30);
        ctx.quadraticCurveTo(cx, cy - 50, cx + 18, cy - 30);
        ctx.lineTo(cx + 22, cy + 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#1a0a20";
        ctx.beginPath();
        ctx.arc(cx, cy - 36, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f5c9a0";
        ctx.beginPath();
        ctx.arc(cx, cy - 32, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ff4aff";
        ctx.shadowColor = "#ff88ff";
        ctx.shadowBlur = 12;
        ctx.fillRect(cx - 6, cy - 34, 3, 3);
        ctx.fillRect(cx + 3, cy - 34, 3, 3);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#d45aff";
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          ctx.globalAlpha = sceneAlpha * (0.4 - i * 0.1);
          ctx.beginPath();
          ctx.arc(cx, cy - 30, 30 + i * 15 + Math.sin(t * 2 + i) * 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = sceneAlpha;
      }
      embers(20, "#d45aff");
      break;
    }
    case "creatures-free": {
      mountains(y + h * 0.7, "#1a3a2a", "#0a2018");
      ctx.fillStyle = "#0f2a14";
      ctx.fillRect(x, y + h * 0.8, w, h * 0.2);
      for (let i = 0; i < 8; i++) {
        const bob = Math.sin(t * 2 + i) * 6;
        const ex = x + w * (0.1 + i * 0.105);
        const ey = y + h * 0.8 + bob;
        const col = ["#ff8a5a", "#5a9aff", "#4acb63", "#ffcf5a", "#d45aff", "#ff5a8a", "#5affd4", "#ffaa5a"][i];
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.ellipse(ex, y + h * 0.85, 14, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(ex, ey, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(ex - 4, ey - 4, 2, 2);
        ctx.fillRect(ex + 2, ey - 4, 2, 2);
      }
      embers(20, "#ffcf5a");
      break;
    }
    case "mestra-smile": {
      const sunGlow = ctx.createRadialGradient(cx + 40, cy - 60, 0, cx + 40, cy - 60, 120);
      sunGlow.addColorStop(0, "#ffe8a0");
      sunGlow.addColorStop(1, "#ffe8a000");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(x, y, w, h);
      mestraSil(cx, cy + 30, 2.5, "#f5d8a0");
      ctx.fillStyle = "#ffcf5a";
      ctx.shadowColor = "#ffcf5a";
      ctx.shadowBlur = 32;
      ctx.beginPath();
      ctx.arc(cx + 40, cy - 60, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      dustMotes(30, "#ffd88a", 0.2);
      break;
    }
    case "heir": {
      mountains(y + h * 0.65, "#2a3a1a", "#1a2a0a");
      hero(cx, cy + 30, 2.2);
      const staffAngle = Math.sin(t * 0.5) * 0.03;
      ctx.save();
      ctx.translate(cx + 22, cy - 10);
      ctx.rotate(staffAngle);
      ctx.fillStyle = "#8a6030";
      ctx.fillRect(-2, -40, 4, 90);
      ctx.fillStyle = "#ffcf5a";
      ctx.shadowColor = "#ffcf5a";
      ctx.shadowBlur = 24 + Math.sin(t * 2) * 8;
      ctx.beginPath();
      ctx.arc(0, -44, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      embers(20, "#ffcf5a");
      break;
    }
    case "mestra-enters-rift": {
      for (let i = 0; i < 90; i++) {
        const sx = x + hashNoise(i * 1.7) * w;
        const sy = y + hashNoise(i * 3.3) * h * 0.6;
        ctx.globalAlpha = sceneAlpha * (0.3 + Math.sin(t + i) * 0.4);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = sceneAlpha;
      mountains(y + h * 0.85, "#1a0a28", "#0a0518");
      const riftSize = Math.min(w, h) * 0.45;
      rift(cx, cy - 20, riftSize);
      const walkP = Math.min(1, p * 1.2);
      const mx = x + w * 0.3 + (cx - (x + w * 0.3)) * walkP;
      const scale = 1.6 * (1 - walkP * 0.35);
      const my = y + h * (0.82 - walkP * 0.15);
      ctx.save();
      ctx.globalAlpha = sceneAlpha * (1 - walkP * 0.4);
      mestraSil(mx, my, scale);
      ctx.restore();
      ctx.fillStyle = `rgba(212,90,255,${0.3 * walkP})`;
      ctx.beginPath();
      ctx.ellipse(mx, my, 40 * scale, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      embers(35, "#d45aff");
      break;
    }
    case "mirror-shatter": {
      shardField();
      const swingAng = Math.sin(t * 4) * 0.4;
      const mx = cx;
      const my = y + h * 0.7;
      mestraSil(mx, my, 1.8);
      ctx.save();
      ctx.translate(mx + 18 * 1.8, my - 30 * 1.8);
      ctx.rotate(swingAng);
      const staffGrad = ctx.createLinearGradient(0, -60, 0, 40);
      staffGrad.addColorStop(0, "#ffd74a");
      staffGrad.addColorStop(1, "#5a3018");
      ctx.fillStyle = staffGrad;
      ctx.fillRect(-3, -60, 6, 100);
      ctx.fillStyle = "#ffe45a";
      ctx.shadowColor = "#ffe45a";
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.arc(0, -66, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      for (let i = 0; i < 40; i++) {
        const rot = t * 2 + i;
        const dist = (hashNoise(i * 3.1) * 0.7 + (t * 0.6 + i * 0.13) % 1) * Math.min(w, h) * 0.5;
        const sx = cx + Math.cos(rot) * dist;
        const sy = cy + Math.sin(rot) * dist * 0.6;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot * 2);
        ctx.fillStyle = "#e8e8ffcc";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(5, -2);
        ctx.lineTo(3, 6);
        ctx.lineTo(-4, 3);
        ctx.lineTo(-5, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      const flashSeed = Math.floor(t * 5);
      if (hashNoise(flashSeed) > 0.75) {
        ctx.fillStyle = "rgba(240,240,255,0.25)";
        ctx.fillRect(x, y, w, h);
      }
      embers(30, "#ffffff");
      break;
    }
    case "staff-falling": {
      for (let i = 0; i < 60; i++) {
        const sx = x + hashNoise(i * 1.7) * w;
        const sy = y + hashNoise(i * 3.1) * h * 0.5;
        ctx.globalAlpha = sceneAlpha * (0.4 + Math.sin(t + i) * 0.3);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = sceneAlpha;
      const riftSize = Math.min(w, h) * 0.3 * (1 - Math.min(1, p * 1.1) * 0.5);
      if (riftSize > 4) rift(cx, y + h * 0.18, riftSize);
      const fall = Math.min(1, p * 1.3);
      const staffX = cx + Math.sin(t * 1.2) * 20;
      const staffY = y + h * (0.2 + fall * 0.65);
      const rot = t * 2;
      ctx.save();
      ctx.translate(staffX, staffY);
      ctx.rotate(rot);
      const staffGrad = ctx.createLinearGradient(0, -60, 0, 60);
      staffGrad.addColorStop(0, "#ffd74a");
      staffGrad.addColorStop(0.5, "#8a6030");
      staffGrad.addColorStop(1, "#3a2410");
      ctx.fillStyle = staffGrad;
      ctx.fillRect(-3, -60, 6, 120);
      ctx.fillStyle = "#ffe45a";
      ctx.shadowColor = "#ffe45a";
      ctx.shadowBlur = 32;
      ctx.beginPath();
      ctx.arc(0, -66, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const trail = ctx.createLinearGradient(staffX, staffY - 60, staffX, y);
      trail.addColorStop(0, "rgba(255,231,90,0.6)");
      trail.addColorStop(1, "rgba(255,207,74,0)");
      ctx.fillStyle = trail;
      ctx.fillRect(staffX - 6, y, 12, staffY - y);
      ctx.restore();
      const heroY = y + h * 0.85;
      hero(cx, heroY, 1.4);
      embers(25, "#ffcf5a");
      break;
    }
    case "orb-received": {
      mestraSil(x + w * 0.25, y + h * 0.8, 1.6);
      hero(x + w * 0.7, y + h * 0.82, 1.6);
      const orbX = cx;
      const orbY = cy;
      const orbR = 22 + Math.sin(t * 2) * 3;
      const aura = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, 140);
      aura.addColorStop(0, "rgba(255,231,90,0.9)");
      aura.addColorStop(0.4, "rgba(255,207,74,0.4)");
      aura.addColorStop(1, "rgba(255,207,74,0)");
      ctx.fillStyle = aura;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#ffe45a";
      ctx.shadowColor = "#ffe45a";
      ctx.shadowBlur = 40;
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(orbX - 5, orbY - 6, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      embers(25, "#ffe45a");
      break;
    }
    case "hill-climb": {
      mountains(y + h * 0.82, "#1a0f28", "#0a0618");
      ctx.fillStyle = "#0a0518";
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w * 0.3, y + h * 0.6);
      ctx.lineTo(x + w * 0.7, y + h * 0.6);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
      const climbP = Math.min(1, p * 1.2);
      const heroX = x + w * (0.15 + 0.35 * climbP);
      const heroY = y + h * (0.92 - 0.3 * climbP);
      hero(heroX, heroY, 1.2);
      ctx.fillStyle = "#ffe45a";
      ctx.shadowColor = "#ffe45a";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(heroX + 12, heroY - 18, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      mestraSil(x + w * 0.12, y + h - 30, 0.8, "#8a6a3a");
      for (let i = 0; i < 60; i++) {
        const sx = x + hashNoise(i * 1.3) * w;
        const sy = y + hashNoise(i * 2.7) * h * 0.55;
        ctx.globalAlpha = sceneAlpha * (0.3 + Math.sin(t * 1.5 + i) * 0.3);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = sceneAlpha;
      break;
    }
    case "orb-lift": {
      for (let i = 0; i < 80; i++) {
        const sx = x + hashNoise(i * 1.9) * w;
        const sy = y + hashNoise(i * 3.1) * h * 0.5;
        ctx.globalAlpha = sceneAlpha * (0.4 + Math.sin(t * 1.3 + i) * 0.4);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = sceneAlpha;
      const riftSize = Math.min(w, h) * 0.35;
      rift(cx, y + h * 0.25, riftSize);
      ctx.fillStyle = "#0a0518";
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w * 0.2, y + h * 0.75);
      ctx.lineTo(x + w * 0.8, y + h * 0.75);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
      const heroY = y + h * 0.78;
      hero(cx, heroY, 1.6);
      const orbRiseY = heroY - 58 - Math.sin(t * 1.2) * 2;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const beamGrad = ctx.createLinearGradient(cx, orbRiseY, cx, y);
      beamGrad.addColorStop(0, "rgba(255,231,90,0.95)");
      beamGrad.addColorStop(0.5, "rgba(255,207,74,0.5)");
      beamGrad.addColorStop(1, "rgba(255,207,74,0)");
      ctx.fillStyle = beamGrad;
      const beamW = 32 + Math.sin(t * 3) * 6;
      ctx.beginPath();
      ctx.moveTo(cx - beamW * 0.3, orbRiseY);
      ctx.lineTo(cx + beamW * 0.3, orbRiseY);
      ctx.lineTo(cx + beamW, y);
      ctx.lineTo(cx - beamW, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#ffe45a";
      ctx.shadowColor = "#ffe45a";
      ctx.shadowBlur = 40;
      const orbR = 20 + Math.sin(t * 2) * 4;
      ctx.beginPath();
      ctx.arc(cx, orbRiseY, orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(cx - 5, orbRiseY - 6, 6, 0, Math.PI * 2);
      ctx.fill();
      embers(30, "#ffe45a");
      break;
    }
    case "rift-sealing": {
      const closeP = Math.min(1, p * 1.2);
      const riftSize = Math.min(w, h) * 0.5 * (1 - closeP * 0.85);
      if (riftSize > 4) rift(cx, cy, riftSize);
      const seal = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.6);
      seal.addColorStop(0, `rgba(255,231,90,${0.8 * closeP})`);
      seal.addColorStop(0.5, `rgba(255,207,74,${0.4 * closeP})`);
      seal.addColorStop(1, "rgba(255,207,74,0)");
      ctx.fillStyle = seal;
      ctx.fillRect(x, y, w, h);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + t * 0.4;
        const len = Math.min(w, h) * 0.5 * closeP;
        ctx.strokeStyle = `rgba(255,231,90,${0.7 * closeP})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();
      if (closeP > 0.85) {
        ctx.fillStyle = `rgba(255,231,90,${(closeP - 0.85) / 0.15})`;
        ctx.fillRect(x, y, w, h);
      }
      mountains(y + h * 0.85, "#1a1028", "#0a0618");
      embers(40, "#ffe45a");
      break;
    }
    case "sunrise": {
      const sunY = y + h * (0.95 - 0.4 * p);
      const sunGlow = ctx.createRadialGradient(cx, sunY, 0, cx, sunY, 240);
      sunGlow.addColorStop(0, "#ffe8a0");
      sunGlow.addColorStop(0.3, "#ff9a5a99");
      sunGlow.addColorStop(1, "#ff9a5a00");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(x, y, w, h);
      lightShafts(cx, sunY, 8, "#ffe8a0");
      ctx.fillStyle = "#ffe8a0";
      ctx.shadowColor = "#ffcf5a";
      ctx.shadowBlur = 48;
      ctx.beginPath();
      ctx.arc(cx, sunY, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + t * 0.3;
        const len = 120 + Math.sin(t * 2 + i) * 20;
        ctx.beginPath();
        ctx.moveTo(cx, sunY);
        ctx.lineTo(cx + Math.cos(a) * len, sunY + Math.sin(a) * len);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#ffe8a066";
        ctx.stroke();
      }
      mountains(y + h * 0.8, "#3a2a4a", "#1a1028");
      hut(x + w * 0.2, y + h - 30, 22);
      hut(x + w * 0.8, y + h - 30, 22);
      dustMotes(40, "#ffd88a", 0.4);
      break;
    }
    default:
      break;
  }

  ctx.globalAlpha = 1;
  ctx.restore();

  if (p < 0.1) {
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${1 - p / 0.1})`;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  } else if (p > 0.95) {
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${(p - 0.95) / 0.05})`;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  ctx.save();
  const barGrad = ctx.createLinearGradient(0, 0, 0, h * 0.15);
  barGrad.addColorStop(0, "rgba(0,0,0,0.8)");
  barGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = barGrad;
  ctx.fillRect(x, y, w, h * 0.12);
  const barGrad2 = ctx.createLinearGradient(0, y + h - h * 0.15, 0, y + h);
  barGrad2.addColorStop(0, "rgba(0,0,0,0)");
  barGrad2.addColorStop(1, "rgba(0,0,0,0.8)");
  ctx.fillStyle = barGrad2;
  ctx.fillRect(x, y + h - h * 0.12, w, h * 0.12);
  ctx.restore();
}

function renderCutscene() {
  const frames = STORY_CUTSCENES[cutsceneChapterId] || [];
  const frame = frames[cutsceneFrameIdx];
  if (!frame) { scene = "story"; return; }

  const now = performance.now();
  const dt = Math.min(100, now - cutsceneLastTick);
  cutsceneLastTick = now;
  if (!cutscenePaused) cutsceneElapsed += dt;

  const duration = frame.duration || CUTSCENE_FRAME_MS;
  const p = Math.min(1, cutsceneElapsed / duration);

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const visX = 0;
  const visY = 0;
  const visW = canvas.width;
  const visH = canvas.height - 210;

  drawCutsceneVisual(frame.visual, visX, visY, visW, visH, p);

  const vignette = ctx.createRadialGradient(
    canvas.width / 2, visH / 2, Math.min(visW, visH) * 0.3,
    canvas.width / 2, visH / 2, Math.max(visW, visH) * 0.75
  );
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.7)");
  ctx.fillStyle = vignette;
  ctx.fillRect(visX, visY, visW, visH);

  const letterH = 36;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, letterH);
  ctx.fillRect(0, visH - letterH, canvas.width, letterH);

  const boxX = 40;
  const boxY = visH + 16;
  const boxW = canvas.width - 80;
  const boxH = 170;

  const boxGrad = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
  boxGrad.addColorStop(0, "rgba(18,8,28,0.96)");
  boxGrad.addColorStop(1, "rgba(6,4,12,0.98)");
  ctx.fillStyle = boxGrad;
  ctx.fillRect(boxX, boxY, boxW, boxH);

  const border = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY);
  border.addColorStop(0, "#6a2a9a");
  border.addColorStop(0.5, "#d45aff");
  border.addColorStop(1, "#6a2a9a");
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.fillStyle = "#d45aff";
  ctx.fillRect(boxX, boxY, 6, boxH);

  const ch = STORY_CHAPTERS.find((c) => c.id === cutsceneChapterId);
  ctx.save();
  ctx.shadowColor = "#ffcf5a";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#ffe45a";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(ch ? ch.title : "", boxX + 24, boxY + 36);
  ctx.restore();

  const textReveal = Math.min(1, p / 0.55);
  const chars = Math.floor(frame.text.length * textReveal);
  const shownText = frame.text.slice(0, chars);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#ffffff";
  ctx.font = "19px sans-serif";
  wrapText(shownText, boxX + 24, boxY + 70, boxW - 48, 26);
  ctx.restore();

  if (textReveal < 1) {
    const cursorOn = Math.floor(now / 120) % 2 === 0;
    if (cursorOn) {
      ctx.fillStyle = "#d45aff";
      ctx.fillRect(boxX + 24, boxY + boxH - 20, 8, 2);
    }
  } else if (!cutscenePaused) {
    const pulse = 0.5 + Math.sin(now / 300) * 0.5;
    ctx.fillStyle = `rgba(212,90,255,${0.4 + pulse * 0.6})`;
    ctx.font = "13px sans-serif";
    ctx.textAlign = "right";
    const hint = cutsceneFrameIdx < frames.length - 1 ? "clique para avançar ▶" : "clique para fechar ✕";
    ctx.fillText(hint, boxX + boxW - 24, boxY + boxH - 16);
  }

  ctx.fillStyle = "#aaa";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${cutsceneFrameIdx + 1} / ${frames.length}`, boxX + boxW - 24, boxY + 36);

  const barX = boxX + 24;
  const barY = boxY + boxH - 8;
  const barW = boxW - 48;
  ctx.fillStyle = "#1a1028";
  ctx.fillRect(barX, barY, barW, 3);
  ctx.fillStyle = "#d45aff";
  ctx.fillRect(barX, barY, barW * p, 3);
  for (let i = 1; i < frames.length; i++) {
    const mx = barX + (barW * i) / frames.length;
    ctx.fillStyle = i <= cutsceneFrameIdx ? "#d45aff" : "#3a2a4a";
    ctx.fillRect(mx - 1, barY - 2, 2, 7);
  }

  if (!cutscenePaused && p >= 1) {
    if (cutsceneFrameIdx < frames.length - 1) {
      cutsceneNext();
    } else {
      cutscenePaused = true;
    }
  }

  buttons.push({
    label: "", x: 0, y: 0, w: canvas.width, h: visH, noDraw: true, zIndex: -1,
    onClick: () => {
      const txt = frame.text || "";
      if (chars < txt.length) {
        cutsceneElapsed = duration * 0.55;
      } else {
        cutsceneNext();
      }
    },
  });

  const btnY = canvas.height - 70;
  const btnW = 130;
  const gap = 12;
  const totalW = btnW * 4 + gap * 3;
  let bx = (canvas.width - totalW) / 2;

  addButton("◀ Anterior", bx, btnY, btnW, 48,
    () => cutscenePrev(), cutsceneFrameIdx > 0 ? "#444" : "#222");
  bx += btnW + gap;

  addButton(cutscenePaused ? "▶ Play" : "⏸ Pausar", bx, btnY, btnW, 48,
    () => cutscenePlayPause(), "#d45aff", "#000");
  bx += btnW + gap;

  const nextLabel = cutsceneFrameIdx < frames.length - 1 ? "Próximo ▶" : "Fechar";
  addButton(nextLabel, bx, btnY, btnW, 48, () => cutsceneNext(), "#4a2a6a");
  bx += btnW + gap;

  addButton("Pular tudo", bx, btnY, btnW, 48, () => { scene = cutsceneReturnScene || "story"; }, "#7a1f7a");
}

function loadStory() {
  try {
    const raw = localStorage.getItem(STORY_KEY());
    const obj = raw ? JSON.parse(raw) : null;
    return obj || { chapterIdx: 0, wins: 0, captures: 0, bosses: {}, seenIntros: {}, claimed: {} };
  } catch { return { chapterIdx: 0, wins: 0, captures: 0, bosses: {}, seenIntros: {}, claimed: {} }; }
}
function saveStory(s) { localStorage.setItem(STORY_KEY(), JSON.stringify(s)); }
let story = null;
const bossPreviewCache = {};

function currentChapter() { return story ? STORY_CHAPTERS[story.chapterIdx] : null; }
function chapterProgress(ch) {
  if (!ch || !story) return { cur: 0, tgt: 0, done: false };
  if (ch.kind === "captures") return { cur: story.captures, tgt: ch.target, done: story.captures >= ch.target };
  if (ch.kind === "echoCaptures") return { cur: story.echoCaptures || 0, tgt: ch.target, done: (story.echoCaptures || 0) >= ch.target };
  if (ch.kind === "wins") return { cur: story.wins, tgt: ch.target, done: story.wins >= ch.target };
  if (ch.kind === "boss") return { cur: story.bosses[ch.bossId] ? 1 : 0, tgt: 1, done: !!story.bosses[ch.bossId] };
  if (ch.kind === "cutscene") {
    const watched = !!(story.cutscenesWatched && story.cutscenesWatched[ch.id]);
    return { cur: watched ? 1 : 0, tgt: 1, done: watched };
  }
  if (ch.kind === "end") return { cur: 1, tgt: 1, done: true };
  return { cur: 0, tgt: 0, done: false };
}

function applyStoryReward(r) {
  if (!r) return;
  if (r.coins) addCoins(r.coins);
  if (r.potion) { inventory.potion = (inventory.potion || 0) + r.potion; saveInventory(); }
  if (r.bigPotion) { inventory.bigPotion = (inventory.bigPotion || 0) + r.bigPotion; saveInventory(); }
  if (r.revive) { inventory.revive = (inventory.revive || 0) + r.revive; saveInventory(); }
  if (r.megaVacuums) { megaVacuums += r.megaVacuums; saveMegaVacuumsCount(); }
  if (r.vacuums) { vacuums += r.vacuums; saveVacuumsCount(); }
  if (r.orbeRestaurador && story) {
    story.orbeRestaurador = true;
    saveStory(story);
  }
}

function advanceChapter() {
  const ch = currentChapter();
  if (!ch) return;
  const prog = chapterProgress(ch);
  if (!prog.done || story.claimed[ch.id]) return;
  applyStoryReward(ch.reward);
  story.claimed[ch.id] = true;
  if (story.chapterIdx < STORY_CHAPTERS.length - 1) story.chapterIdx++;
  saveStory(story);
  syncEchoWorld();
}

function onStoryWin() {
  if (!story) return;
  story.wins = (story.wins || 0) + 1;
  saveStory(story);
}
function onStoryCapture(isEcho) {
  if (!story) return;
  story.captures = (story.captures || 0) + 1;
  if (isEcho) story.echoCaptures = (story.echoCaptures || 0) + 1;
  saveStory(story);
}
function onStoryBossDefeat(id) {
  if (!story) return;
  story.bosses = story.bosses || {};
  story.bosses[id] = Date.now();
  saveStory(story);
}

let storyBossId = null;

function buildBossData(id) {
  const spec = STORY_BOSSES[id];
  const data = generateRandomCreatemon();
  data.name = spec.name;
  data.type1 = spec.type1;
  data.rarityIdx = spec.rarityIdx;
  data.abilityIdx = spec.abilityIdx;
  data.level = spec.level;
  data.maxHP = spec.maxHP;
  data.moves[0].name = spec.name + " " + ["Eco", "Ruptura", "Colapso"][Math.floor(Math.random() * 3)];
  data.moves[0].powerIdx = spec.powerIdx;
  data.moves[0].typeIdx = spec.type1;
  data.moves[0].rarityIdx = 3;
  return data;
}

function startBossBattle(bossId, pickedSave) {
  storyBossId = bossId;
  playerStarter = {
    ...pickedSave,
    frames: pickedSave.frames && pickedSave.frames.length
      ? pickedSave.frames.map((f) => [...f])
      : (pickedSave.pixels ? [[...pickedSave.pixels]] : [new Array(GRID * GRID).fill(null)]),
    moves: pickedSave.moves.map((m) => (m ? { ...m } : null)),
  };
  if (!playerStarter.moves[0]) {
    playerStarter.moves[0] = { name: "Ataque", typeIdx: playerStarter.type1, rarityIdx: 0, powerIdx: 1 };
  }
  caughtTeam = caughtTeam
    .filter((s) => s.moves && s.moves[0] && s.id !== pickedSave.id)
    .map((s) => ({ ...s }));
  const data = buildBossData(bossId);
  const eHP = effectiveHP(data);
  const pHP = effectiveHP(playerStarter);
  battle = {
    encounter: { id: Math.random(), data, x: 0, y: 0 },
    enemyMax: eHP,
    playerMax: pHP,
    enemyHP: eHP,
    playerHP: pHP,
    log: [`CHEFE: ${data.name} apareceu!`],
    busy: false,
    ended: null,
    swapping: false,
    storyBoss: bossId,
    playerStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
    enemyStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
  };
  scene = "battle";
  playSound(data);
  startBattleMusic("boss");
}

function renderStory() {
  ctx.fillStyle = "#0a0610";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffe45a";
  ctx.font = "bold 40px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("história", canvas.width / 2, 60);

  const ch = currentChapter();
  if (!ch) {
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
    return;
  }

  const panelW = Math.min(720, canvas.width - 80);
  const panelX = (canvas.width - panelW) / 2;
  const panelY = 110;
  const panelH = canvas.height - panelY - 140;
  ctx.fillStyle = "#1a1028";
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = "#d45aff";
  ctx.lineWidth = 2;
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  ctx.fillStyle = "#d45aff";
  ctx.font = "bold 26px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(ch.title, panelX + 24, panelY + 44);

  ctx.fillStyle = "#ddd";
  ctx.font = "16px sans-serif";
  wrapText(ch.intro, panelX + 24, panelY + 80, panelW - 48, 22);

  const prog = chapterProgress(ch);
  ctx.fillStyle = "#ffe45a";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(`objetivo: ${ch.objective}`, panelX + 24, panelY + panelH - 120);
  ctx.fillStyle = "#fff";
  ctx.font = "16px sans-serif";
  if (ch.kind !== "boss" && ch.kind !== "end") {
    ctx.fillText(`progresso: ${prog.cur} / ${prog.tgt}`, panelX + 24, panelY + panelH - 94);
  } else if (ch.kind === "boss") {
    ctx.fillText(prog.done ? "chefe derrotado" : "chefe aguardando", panelX + 24, panelY + panelH - 94);
  }

  if (ch.reward) {
    const parts = [];
    if (ch.reward.coins) parts.push(`+${ch.reward.coins} $`);
    if (ch.reward.potion) parts.push(`+${ch.reward.potion} poção`);
    if (ch.reward.bigPotion) parts.push(`+${ch.reward.bigPotion} super poção`);
    if (ch.reward.revive) parts.push(`+${ch.reward.revive} revive`);
    if (ch.reward.megaVacuums) parts.push(`+${ch.reward.megaVacuums} mega aspirador`);
    ctx.fillStyle = "#4acb63";
    ctx.font = "14px sans-serif";
    ctx.fillText(`recompensa: ${parts.join(" · ")}`, panelX + 24, panelY + panelH - 68);
  }

  const btnY = panelY + panelH - 52;
  if (ch.kind === "boss" && !prog.done) {
    addButton("Enfrentar chefe", panelX + 24, btnY, 240, 44,
      () => { storyBossId = ch.bossId; scene = "story-boss-picker"; }, "#7a1f1f");
  } else if (prog.done && !story.claimed[ch.id]) {
    addButton("Resgatar & continuar", panelX + 24, btnY, 260, 44,
      () => { advanceChapter(); }, "#4acb63", "#000");
  } else if (prog.done && ch.kind === "end") {
    addButton("Fim da história", panelX + 24, btnY, 260, 44, () => {}, "#444");
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
  addButton("Bosses", 140, 20, 130, 44, () => { scene = "boss-gallery"; }, "#ff5a5a");

  const hasCutscene = !!STORY_CUTSCENES[ch.id];
  if (hasCutscene) {
    addButton("Cutscene", 280, 20, 150, 44, () => startCutscene(ch.id), "#d45aff", "#000");
  }
}

let bossArenaMons = null;
let bossArenaForBossId = null;

function initBossArena(saves) {
  bossArenaMons = saves.map((s, i) => {
    const angle = (i / saves.length) * Math.PI * 2 + Math.random() * 0.6;
    const r = 180 + Math.random() * 120;
    return {
      save: s,
      x: canvas.width / 2 + Math.cos(angle) * r,
      y: canvas.height / 2 + Math.sin(angle) * r * 0.6,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.5,
      bob: Math.random() * Math.PI * 2,
    };
  });
}

function updateBossArena() {
  if (!bossArenaMons) return;
  const areaL = 80, areaR = canvas.width - 80, areaT = 110, areaB = canvas.height - 90;
  for (const m of bossArenaMons) {
    m.vx += (Math.random() - 0.5) * 0.04;
    m.vy += (Math.random() - 0.5) * 0.03;
    const sp = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
    const maxSp = 0.9;
    if (sp > maxSp) { m.vx *= maxSp / sp; m.vy *= maxSp / sp; }
    m.x += m.vx;
    m.y += m.vy;
    m.bob += 0.08;
    if (m.x < areaL) { m.x = areaL; m.vx = Math.abs(m.vx); }
    if (m.x > areaR) { m.x = areaR; m.vx = -Math.abs(m.vx); }
    if (m.y < areaT) { m.y = areaT; m.vy = Math.abs(m.vy); }
    if (m.y > areaB) { m.y = areaB; m.vy = -Math.abs(m.vy); }
  }
}

function renderStoryBossPicker() {
  const bossName = STORY_BOSSES[storyBossId]?.name || "chefe";
  ctx.fillStyle = "#0a0610";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const floor = ctx.createLinearGradient(0, canvas.height * 0.4, 0, canvas.height);
  floor.addColorStop(0, "#1a0614");
  floor.addColorStop(1, "#2a0818");
  ctx.fillStyle = floor;
  ctx.fillRect(0, canvas.height * 0.4, canvas.width, canvas.height * 0.6);
  ctx.strokeStyle = "#3a1030";
  ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const y = canvas.height * 0.4 + (i / 20) * (canvas.height * 0.6);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#ff5a5a";
  ctx.font = "bold 32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`clique no createmon para enfrentar ${bossName}`, canvas.width / 2, 50);
  ctx.fillStyle = "#aaa";
  ctx.font = "14px sans-serif";
  ctx.fillText("seus createmons estão circulando a arena — escolha um", canvas.width / 2, 78);

  const saves = loadSaves().filter((s) => s.moves && s.moves[0]);
  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "18px sans-serif";
    ctx.fillText("salve um createmon primeiro", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "story"; });
    return;
  }

  const signature = saves.map((s) => s.id).join(",");
  if (!bossArenaMons || bossArenaForBossId !== storyBossId + "|" + signature) {
    initBossArena(saves);
    bossArenaForBossId = storyBossId + "|" + signature;
  }
  updateBossArena();

  for (const m of bossArenaMons) {
    const s = m.save;
    const size = 64;
    const yOff = Math.sin(m.bob) * 3;
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.ellipse(m.x + size / 2, m.y + size + 4, size * 0.35, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rarities[s.rarityIdx]?.color || "#fff";
    ctx.lineWidth = 1;
    ctx.strokeRect(m.x - 2, m.y + yOff - 2, size + 4, size + 4);
    drawMonsterFromData(s, m.x, m.y + yOff, size);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(s.name, m.x + size / 2, m.y + yOff - 8);
    ctx.fillStyle = "#aaa";
    ctx.font = "10px sans-serif";
    ctx.fillText(`Nv ${s.level || 1}`, m.x + size / 2, m.y + size + yOff + 14);
    buttons.push({
      label: "", x: m.x, y: m.y + yOff, w: size, h: size, noDraw: true,
      onClick: () => startBossBattle(storyBossId, s),
    });
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "story"; bossArenaMons = null; });
}

function parsePersonSprite(lines, colors) {
  const out = new Array(GRID * GRID).fill(null);
  for (let y = 0; y < GRID; y++) {
    const row = lines[y] || "";
    for (let x = 0; x < GRID; x++) {
      const ch = row[x];
      if (!ch || ch === ".") continue;
      out[y * GRID + x] = colors[ch] || null;
    }
  }
  return out;
}

const BOY_COLORS = {
  O: "#0a0508", H: "#2a1a08", h: "#6a3a18",
  S: "#f5c9a0", s: "#b8805a",
  W: "#ffffff", B: "#1a1a1a", M: "#9a3a4a",
  C: "#3a6ea8", c: "#7ab0e0", K: "#1a3a68",
  L: "#5a3510", D: "#1a1a1a", d: "#404040", P: "#0a0a0a",
};
const PERSON_SPRITE_BOY = parsePersonSprite([
  "................",
  ".....OHHHHO.....",
  "....OHHhhhHO....",
  "...OHhhhhhhHO...",
  "...OHhSSSShHO...",
  "...OSWBSSBWSO...",
  "....OSsSSsSO....",
  "....OSSMMSSO....",
  ".....OSSSSO.....",
  "......SSSS......",
  ".OKCCCCCCCCCCKO.",
  ".OKCcCCCCCCcCKO.",
  ".OKCCCCCCCCCCKO.",
  ".OKCLLLLLLLLCKO.",
  "..ODdDDOODddDO..",
  "..OPPPO..OPPPO..",
], BOY_COLORS);

const GIRL_COLORS = {
  O: "#0a0508", H: "#2a1a08", h: "#6a3a18",
  S: "#f5c9a0", s: "#c98868",
  W: "#ffffff", B: "#1a1a1a", M: "#a83a58",
  C: "#d85a8a", c: "#ffa0c4", K: "#8a2050",
  E: "#8a2a50", e: "#b84878",
  R: "#ff9ac5", P: "#0a0a0a",
};
const PERSON_SPRITE_GIRL = parsePersonSprite([
  "................",
  ".....OHHHHO.....",
  "....OHhhhhhO....",
  "...OHhhhhhhhO...",
  "...OHhSSSShHO...",
  "...OSWBSSBWSO...",
  "...OHSsSSsSHO...",
  "...OHSSMMSSHO...",
  "...OHSSSSSSHO...",
  "...OH.SSSS.HO...",
  "..OHHCCCCCCHHO..",
  "..OKCcCCCCcCKO..",
  ".OEEEEEEEEEEEEO.",
  ".OEEeEEEEEEeEEO.",
  ".OEEEEEEEEEEEEO.",
  "..OPPPO..OPPPO..",
], GIRL_COLORS);

function activeGender() {
  const profs = loadProfiles();
  const p = profs.find((x) => x.id === activeProfileId);
  return p && p.gender === "girl" ? "girl" : "boy";
}

function drawPerson(x, y, size) {
  const sprite = activeGender() === "girl" ? PERSON_SPRITE_GIRL : PERSON_SPRITE_BOY;
  const cell = size / GRID;
  for (let i = 0; i < GRID * GRID; i++) {
    const c = sprite[i];
    if (!c) continue;
    ctx.fillStyle = c;
    ctx.fillRect(
      Math.floor(x + (i % GRID) * cell),
      Math.floor(y + Math.floor(i / GRID) * cell),
      Math.ceil(cell),
      Math.ceil(cell)
    );
  }
}

function resetRuntimeForProfileSwitch() {
  playerStarter = null;
  worldEnemies = [];
  battle = null;
  caughtTeam = [];
  arenaState = null;
  encounterCooldown = 0;
  vacuums = 5;
  megaVacuums = 0;
  lastVacuumTick = null;
  lastMegaTick = null;
  resetMonster();
}

function activateProfile(id) {
  setActiveProfile(id);
  resetRuntimeForProfileSwitch();
  coins = loadCoins();
  inventory = loadInventory();
  vacuums = loadVacuumsCount(5);
  megaVacuums = loadMegaVacuumsCount(0);
  caughtTeam = loadCaught();
  story = loadStory();
  const dlc = loadDLC();
  if (dlc.colors) for (const c of EXTRA_COLORS) if (!palette.includes(c)) palette.push(c);
  mergePostGameContent();
  const first = STORY_CHAPTERS[0];
  if (story.chapterIdx === 0 && !story.seenIntros[first.id]) {
    story.seenIntros[first.id] = true;
    saveStory(story);
  }
}

function renderProfiles() {
  ctx.fillStyle = "#0e1822";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 42px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("perfis de jogador", canvas.width / 2, 70);
  ctx.fillStyle = "#888";
  ctx.font = "14px sans-serif";
  ctx.fillText("cada perfil tem seus próprios createmons, moedas e inventário", canvas.width / 2, 102);

  const profs = loadProfiles();
  const cardW = 300, cardH = 120, gap = 16;
  const cols = Math.max(1, Math.floor((canvas.width - 120) / (cardW + gap)));
  const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
  const startY = 150;

  for (let i = 0; i < profs.length; i++) {
    const p = profs[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);
    const saveCount = (() => {
      try { return JSON.parse(localStorage.getItem(`${SAVES_BASE}:${p.id}`) || "[]").length; }
      catch { return 0; }
    })();
    const coinsCount = parseInt(localStorage.getItem(`${COINS_BASE}:${p.id}`) ?? "0", 10) || 0;
    ctx.fillStyle = "#182838";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = "#4aa8ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cardW, cardH);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(p.name, x + 16, y + 30);
    ctx.fillStyle = "#bbb";
    ctx.font = "13px sans-serif";
    ctx.fillText(`${saveCount} createmons · $ ${coinsCount}`, x + 16, y + 54);
    const prevId = activeProfileId;
    activeProfileId = p.id;
    drawPerson(x + cardW - 72, y + 8, 64);
    activeProfileId = prevId;
    addButton("Entrar", x + 16, y + cardH - 40, 120, 32,
      () => {
        if ((p.name || "").trim().toLowerCase() === "caio") {
          caioQuizPendingId = p.id;
          caioQuizIdx = 0;
          caioQuizWrong = 0;
          caioQuizFeedback = "";
          caioQuizDynamicBossesQ = buildBossesQuizQuestion(p.id);
          scene = "caio-quiz";
        } else {
          activateProfile(p.id);
          scene = "menu";
        }
      }, "#4aa8ff", "#000");
    addButton("Excluir", x + cardW - 100, y + cardH - 40, 84, 32, () => {
      if (confirm(`Excluir perfil "${p.name}" e todos os dados?`)) {
        deleteProfile(p.id);
        if (activeProfileId === p.id) setActiveProfile(null);
      }
    }, "#7a1f1f");
  }

  const newY = startY + Math.ceil(profs.length / cols) * (cardH + gap) + 20;
  addButton("+ Novo perfil", canvas.width / 2 - 120, newY, 240, 48, () => {
    const name = prompt("Nome do perfil:", "");
    if (!name || !name.trim()) return;
    const norm = name.trim().toLowerCase();
    if (loadProfiles().some((p) => (p.name || "").trim().toLowerCase() === norm)) {
      alert(`Já existe um perfil chamado "${name.trim()}". Escolha outro nome.`);
      return;
    }
    const isBoy = confirm("Escolha o personagem:\n\nOK = Menino\nCancelar = Menina");
    const id = createProfile(name, isBoy ? "boy" : "girl");
    if (!id) { alert("Nome já em uso."); return; }
    activateProfile(id);
    scene = "menu";
  }, "#4acb63", "#000");
}

function claimLegendaryPack() {
  const dlc = loadDLC();
  if (dlc.legendary) return false;
  const arr = loadSaves();
  for (let i = 0; i < LEGENDARY_NAMES.length; i++) {
    const nm = LEGENDARY_NAMES[i];
    const c = generateRandomCreatemon();
    c.name = nm;
    c.type1 = i % types.length;
    c.rarityIdx = 3;
    c.abilityIdx = 1 + (i % (abilities.length - 1));
    c.level = 18 + Math.floor(Math.random() * 6);
    c.xp = 0;
    c.maxHP = 200;
    c.moves[0].name = nm + " Blast";
    c.moves[0].typeIdx = c.type1;
    c.moves[0].powerIdx = 6 + (i % 2);
    c.moves[0].rarityIdx = 3;
    arr.push({
      id: Date.now() + Math.random() + i,
      name: c.name,
      frames: c.frames,
      type1: c.type1,
      type2: c.type2,
      rarityIdx: c.rarityIdx,
      abilityIdx: c.abilityIdx,
      moves: c.moves,
      maxHP: c.maxHP,
      level: c.level,
      xp: c.xp,
      captured: true,
      wins: 0,
      evolutionId: null,
    });
  }
  persistSaves(arr);
  dlc.legendary = Date.now();
  saveDLC(dlc);
  return true;
}

function claimColorPack() {
  const dlc = loadDLC();
  if (dlc.colors) return false;
  for (const c of EXTRA_COLORS) if (!palette.includes(c)) palette.push(c);
  dlc.colors = Date.now();
  saveDLC(dlc);
  return true;
}

function claimSuperFormsPack() {
  const dlc = loadDLC();
  if (dlc.superForms) return false;
  dlc.superForms = Date.now();
  saveDLC(dlc);
  return true;
}


function claimStarterKit() {
  const dlc = loadDLC();
  if (dlc.starterKit) return false;
  coins = loadCoins();
  inventory = loadInventory();
  addCoins(500);
  inventory.potion = (inventory.potion || 0) + 3;
  inventory.bigPotion = (inventory.bigPotion || 0) + 1;
  inventory.revive = (inventory.revive || 0) + 2;
  saveInventory();
  vacuums += 3;
  saveVacuumsCount();
  dlc.starterKit = Date.now();
  saveDLC(dlc);
  return true;
}

function claimPostGamePack() {
  const dlc = loadDLC();
  if (dlc.postgame) return false;
  if (!story) story = loadStory();
  const finished = story && story.chapterIdx >= STORY_CHAPTERS.length - 1
    && (story.claimed[STORY_CHAPTERS[STORY_CHAPTERS.length - 1].id] || STORY_CHAPTERS[STORY_CHAPTERS.length - 1].kind === "end");
  if (!finished) return false;
  dlc.postgame = Date.now();
  saveDLC(dlc);
  mergePostGameContent();
  const firstNew = STORY_CHAPTERS.findIndex((c) => c.id === POSTGAME_CHAPTERS[0].id);
  if (firstNew !== -1) story.chapterIdx = firstNew;
  story.seenIntros = story.seenIntros || {};
  story.claimed = story.claimed || {};
  saveStory(story);
  syncEchoWorld();
  return true;
}

function claimExoticPack() {
  const dlc = loadDLC();
  if (dlc.exotic) return false;
  const arr = loadSaves();
  for (let i = 0; i < EXOTIC_PACK.length; i++) {
    const spec = EXOTIC_PACK[i];
    const c = generateRandomCreatemon();
    c.name = spec.name;
    c.type1 = spec.type1;
    c.type2 = spec.type2;
    c.rarityIdx = 3;
    c.abilityIdx = spec.ability;
    c.level = 22;
    c.xp = 0;
    c.maxHP = 220;
    c.moves[0].name = spec.name + " Fusion";
    c.moves[0].typeIdx = spec.type1;
    c.moves[0].powerIdx = spec.power;
    c.moves[0].rarityIdx = 3;
    arr.push({
      id: Date.now() + Math.random() + i,
      name: c.name,
      frames: c.frames,
      type1: c.type1,
      type2: c.type2,
      rarityIdx: c.rarityIdx,
      abilityIdx: c.abilityIdx,
      moves: c.moves,
      maxHP: c.maxHP,
      level: c.level,
      xp: c.xp,
      captured: true,
      wins: 0,
      evolutionId: null,
    });
  }
  persistSaves(arr);
  dlc.exotic = Date.now();
  saveDLC(dlc);
  return true;
}

function startSurvival() {
  coins = loadCoins();
  inventory = loadInventory();
  scene = "survival-picker";
}

function beginSurvivalWith(save) {
  playerStarter = {
    ...save,
    frames: save.frames && save.frames.length
      ? save.frames.map((f) => [...f])
      : (save.pixels ? [[...save.pixels]] : [new Array(GRID * GRID).fill(null)]),
    moves: save.moves.map((m) => (m ? { ...m } : null)),
  };
  if (!playerStarter.moves[0]) {
    playerStarter.moves[0] = { name: "Ataque", typeIdx: playerStarter.type1, rarityIdx: 0, powerIdx: 1 };
  }
  caughtTeam = caughtTeam
    .filter((s) => s.moves && s.moves[0] && s.id !== save.id)
    .map((s) => ({ ...s }));
  survivalState = { stage: 1, coinsEarned: 0, playerHpAtStart: effectiveHP(playerStarter) };
  startSurvivalBattle();
  scene = "battle";
}

function startSurvivalBattle() {
  const stage = survivalState.stage;
  const data = generateRandomCreatemon();
  data.level = 5 + stage * 2;
  data.rarityIdx = Math.min(3, Math.floor(stage / 4));
  data.maxHP = 100 + stage * 15;
  data.moves[0].powerIdx = Math.min(powers.length - 1, 2 + Math.floor(stage / 2));
  data.name = `Onda ${stage} — ${data.name}`;
  const currentHP = survivalState.playerHpAtStart;
  const eHP = effectiveHP(data);
  battle = {
    encounter: { id: Math.random(), data, x: 0, y: 0 },
    enemyMax: eHP,
    playerMax: effectiveHP(playerStarter),
    enemyHP: eHP,
    playerHP: currentHP,
    log: [`Onda ${stage}: ${data.name} (nv ${data.level})`],
    busy: false,
    ended: null,
    swapping: false,
    survivalMode: true,
    playerStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
    enemyStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
  };
  playSound(data);
  startBattleMusic();
}

const OPENING_FRAMES = [
  { visual: "village-dawn", text: "Em uma terra chamada Creta, o céu sempre foi inteiro." },
  { visual: "rift-sky", text: "Até três dias atrás. Uma fenda violeta rasgou o silêncio." },
  { visual: "echo-creature", text: "Os createmons começaram a sussurrar a mesma palavra: cre-ta-mon." },
  { visual: "corruptor-form", text: "Cinco bosses moldados pela fenda chegaram. Com fome." },
  { visual: "shadow-walk", text: "Algo antigo desperta no fundo dela." },
  { visual: "mestra-door", text: "A Mestra do Aspirador procura uma alma capaz de enfrentá-los." },
  { visual: "staff-handoff", text: "Você foi escolhida." },
  { visual: "sunrise", text: "MONSTER CREATOR", titleMode: true },
];
const OPENING_FRAME_MS = 4800;
const OPENING_BLACK_MS = 3000;
let openingFrameIdx = 0;
let openingElapsed = 0;
let openingLastTick = 0;
let openingBlackElapsed = 0;
let openingBlackLastTick = 0;
let postOpeningScene = "profiles";

function renderOpening() {
  if (openingBlackElapsed < OPENING_BLACK_MS) {
    const nowB = performance.now();
    if (!openingBlackLastTick) openingBlackLastTick = nowB;
    const dtB = Math.min(100, nowB - openingBlackLastTick);
    openingBlackLastTick = nowB;
    openingBlackElapsed += dtB;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const f = OPENING_FRAMES[openingFrameIdx];
  if (!f) {
    try { sessionStorage.setItem("monster-creator:openingShown", "1"); } catch {}
    if (battleMusic && battleMusic.openingPreview) stopBattleMusic();
    openingFrameIdx = 0; openingElapsed = 0; openingLastTick = 0;
    openingBlackElapsed = 0; openingBlackLastTick = 0;
    scene = postOpeningScene;
    return;
  }
  const ctxAudio = ensureAudioCtx();
  const audioReady = ctxAudio && ctxAudio.state === "running";
  if (!audioReady) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffd74a";
    ctx.font = "bold 36px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const pulse = 0.6 + Math.sin(performance.now() / 300) * 0.4;
    ctx.shadowColor = "#ffcf5a";
    ctx.shadowBlur = 32 * pulse;
    ctx.fillText("MONSTER CREATOR", canvas.width / 2, canvas.height / 2 - 40);
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(255,255,255,${pulse})`;
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("clique para iniciar", canvas.width / 2, canvas.height / 2 + 40);
    buttons.push({
      label: "", x: 0, y: 0, w: canvas.width, h: canvas.height, noDraw: true,
      onClick: () => {
        ensureAudioCtx();
        if (!battleMusic) {
          startBattleMusic("boss");
          if (battleMusic) battleMusic.openingPreview = true;
        }
        openingLastTick = performance.now();
      },
    });
    return;
  }
  if (!battleMusic) {
    startBattleMusic("boss");
    if (battleMusic) battleMusic.openingPreview = true;
  }
  const now = performance.now();
  if (!openingLastTick) openingLastTick = now;
  const dt = Math.min(100, now - openingLastTick);
  openingLastTick = now;
  openingElapsed += dt;
  const p = Math.min(1, openingElapsed / OPENING_FRAME_MS);

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const visY = 60;
  const visH = canvas.height - 200;
  drawCutsceneVisual(f.visual, 0, visY, canvas.width, visH, p);

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, visY);
  ctx.fillRect(0, visY + visH, canvas.width, canvas.height - (visY + visH));

  const vignette = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 100, canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.7);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.7)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, visY, canvas.width, visH);

  if (f.titleMode) {
    const titleAlpha = Math.min(1, p * 1.6);
    const scale = 1 + (1 - titleAlpha) * 0.4;
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale, scale);
    ctx.fillStyle = `rgba(255,231,90,${titleAlpha})`;
    ctx.shadowColor = "#ffcf5a";
    ctx.shadowBlur = 48;
    ctx.font = "bold 84px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MONSTER", 0, -40);
    ctx.fillText("CREATOR", 0, 50);
    ctx.shadowBlur = 0;
    ctx.restore();
  } else {
    const reveal = Math.min(1, p / 0.55);
    const chars = Math.floor(f.text.length * reveal);
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    wrapText(f.text.slice(0, chars), 60, canvas.height - 96, canvas.width - 120, 28);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  ctx.fillStyle = "#888";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${openingFrameIdx + 1} / ${OPENING_FRAMES.length}`, canvas.width - 20, canvas.height - 20);

  if (p >= 1) {
    openingFrameIdx++;
    openingElapsed = 0;
  }

  addButton("Pular", canvas.width - 140, 16, 120, 36, () => {
    try { sessionStorage.setItem("monster-creator:openingShown", "1"); } catch {}
    if (battleMusic && battleMusic.openingPreview) stopBattleMusic();
    openingFrameIdx = 0; openingElapsed = 0; openingLastTick = 0;
    openingBlackElapsed = 0; openingBlackLastTick = 0;
    scene = postOpeningScene;
  }, "#7a1f7a", "#fff");
}

function renderVipDlcStore() {
  ctx.fillStyle = "#1a1408";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffd74a";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★ loja VIP — DLCs do Caio", canvas.width / 2, 56);
  ctx.fillStyle = "#aaa";
  ctx.font = "13px sans-serif";
  ctx.fillText("DLCs criados pelo perfil Caio, resgatáveis no seu perfil", canvas.width / 2, 86);

  const dlcs = loadCaioCustomDlcs();
  const localDlc = loadDLC();
  if (dlcs.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "16px sans-serif";
    ctx.fillText("o Caio ainda não criou nenhum DLC", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
    return;
  }

  const rowW = Math.min(720, canvas.width - 80);
  const startX = (canvas.width - rowW) / 2;
  let rowY = 120;
  const rowH = 78, gap = 10;
  for (const cd of dlcs) {
    const claimed = !!localDlc["custom_" + cd.id];
    ctx.fillStyle = "#2a1a08";
    ctx.fillRect(startX, rowY, rowW, rowH);
    ctx.strokeStyle = cd.color || "#ffd74a";
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, rowY, rowW, rowH);
    ctx.fillStyle = cd.color || "#ffd74a";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(cd.title, startX + 16, rowY + 22);
    ctx.fillStyle = "#ccc";
    ctx.font = "12px sans-serif";
    ctx.fillText(cd.desc, startX + 16, rowY + 46);
    const rewards = [];
    if (cd.coins) rewards.push(`$ ${cd.coins}`);
    if (cd.potion) rewards.push(`${cd.potion} poções`);
    if (cd.bigPotion) rewards.push(`${cd.bigPotion} super`);
    if (cd.revive) rewards.push(`${cd.revive} revives`);
    if (cd.vacuums) rewards.push(`${cd.vacuums} asp.`);
    if (cd.megaVacuums) rewards.push(`${cd.megaVacuums} mega`);
    if (cd.superStone) rewards.push(`${cd.superStone} pedras`);
    ctx.fillStyle = "#888";
    ctx.font = "11px sans-serif";
    ctx.fillText(rewards.join(" · "), startX + 16, rowY + 66);
    if (claimed) {
      ctx.fillStyle = "#4acb63";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("✓ resgatado", startX + rowW - 20, rowY + rowH / 2);
    } else {
      addButton("Resgatar", startX + rowW - 140, rowY + 22, 120, 34, () => {
        const dl = loadDLC();
        if (dl["custom_" + cd.id]) return;
        if (cd.coins) addCoins(cd.coins);
        if (cd.potion) { inventory.potion = (inventory.potion || 0) + cd.potion; saveInventory(); }
        if (cd.bigPotion) { inventory.bigPotion = (inventory.bigPotion || 0) + cd.bigPotion; saveInventory(); }
        if (cd.revive) { inventory.revive = (inventory.revive || 0) + cd.revive; saveInventory(); }
        if (cd.vacuums) { vacuums += cd.vacuums; saveVacuumsCount(); }
        if (cd.megaVacuums) { megaVacuums += cd.megaVacuums; saveMegaVacuumsCount(); }
        if (cd.superStone) { inventory.superStone = (inventory.superStone || 0) + cd.superStone; saveInventory(); }
        dl["custom_" + cd.id] = Date.now();
        saveDLC(dl);
        alert(`"${cd.title}" resgatado!`);
      }, cd.color || "#ffd74a", "#000");
    }
    rowY += rowH + gap;
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function renderVipItemStore() {
  ctx.fillStyle = "#1a1408";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffd74a";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★ loja VIP — itens do Caio", canvas.width / 2, 56);
  ctx.fillStyle = "#aaa";
  ctx.font = "13px sans-serif";
  ctx.fillText(`$ ${coins} · itens compráveis criados pelo perfil Caio`, canvas.width / 2, 86);

  const items = loadCaioCustomItems();
  if (items.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "16px sans-serif";
    ctx.fillText("o Caio ainda não criou nenhum item", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
    return;
  }

  const rowW = Math.min(720, canvas.width - 80);
  const startX = (canvas.width - rowW) / 2;
  let rowY = 120;
  const rowH = 78, gap = 10;
  for (const ci of items) {
    ctx.fillStyle = "#2a1a08";
    ctx.fillRect(startX, rowY, rowW, rowH);
    ctx.strokeStyle = ci.color || "#ffd74a";
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, rowY, rowW, rowH);
    ctx.fillStyle = ci.color || "#ffd74a";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(ci.name, startX + 16, rowY + 22);
    ctx.fillStyle = "#ccc";
    ctx.font = "12px sans-serif";
    ctx.fillText(ci.desc, startX + 16, rowY + 46);
    const rewards2 = [];
    if (ci.coins) rewards2.push(`$ ${ci.coins}`);
    if (ci.potion) rewards2.push(`${ci.potion} poções`);
    if (ci.bigPotion) rewards2.push(`${ci.bigPotion} super`);
    if (ci.revive) rewards2.push(`${ci.revive} revives`);
    if (ci.vacuums) rewards2.push(`${ci.vacuums} asp.`);
    if (ci.megaVacuums) rewards2.push(`${ci.megaVacuums} mega`);
    if (ci.superStone) rewards2.push(`${ci.superStone} pedras`);
    if (ci.script) rewards2.push("script");
    ctx.fillStyle = "#888";
    ctx.font = "11px sans-serif";
    ctx.fillText(rewards2.join(" · "), startX + 16, rowY + 66);
    const canAfford = coins >= ci.price;
    addButton(`$ ${ci.price}`, startX + rowW - 140, rowY + 22, 120, 34, () => {
      if (coins < ci.price) return;
      coins -= ci.price;
      saveCoins();
      applyCustomItemRewards(ci);
      inventory[`custom_${ci.id}`] = (inventory[`custom_${ci.id}`] || 0) + 1;
      saveInventory();
    }, canAfford ? "#ffe45a" : "#444", "#000");
    rowY += rowH + gap;
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function renderVipDlcs() {
  ctx.fillStyle = "#1a1408";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffd74a";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★ VIP — criar DLCs e itens", canvas.width / 2, 44);
  ctx.fillStyle = "#aaa";
  ctx.font = "12px sans-serif";
  ctx.fillText("exclusivo do perfil caio · DLCs aparecem na tela DLC · itens aparecem na loja", canvas.width / 2, 70);

  ctx.fillStyle = "#ffd74a";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "left";
  const listW = Math.min(760, canvas.width - 80);
  const startX = (canvas.width - listW) / 2;
  ctx.fillText("DLCs", startX, 96);

  const dlcs = loadCustomDlcs();
  let rowY = 112;
  const rowH = 56, gap = 6;
  for (const cd of dlcs) {
    ctx.fillStyle = "#2a1a08";
    ctx.fillRect(startX, rowY, listW, rowH);
    ctx.strokeStyle = cd.color || "#ffd74a";
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, rowY, listW, rowH);
    ctx.fillStyle = cd.color || "#ffd74a";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(cd.title, startX + 16, rowY + 22);
    ctx.fillStyle = "#ccc";
    ctx.font = "12px sans-serif";
    ctx.fillText(cd.desc, startX + 16, rowY + 44);
    const rewards = [];
    if (cd.coins) rewards.push(`$ ${cd.coins}`);
    if (cd.potion) rewards.push(`${cd.potion} poções`);
    if (cd.bigPotion) rewards.push(`${cd.bigPotion} super poções`);
    if (cd.revive) rewards.push(`${cd.revive} revives`);
    if (cd.vacuums) rewards.push(`${cd.vacuums} asp.`);
    if (cd.megaVacuums) rewards.push(`${cd.megaVacuums} mega`);
    if (cd.superStone) rewards.push(`${cd.superStone} pedras`);
    ctx.fillStyle = "#888";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(rewards.join(" · "), startX + listW - 120, rowY + 22);
    addButton("X", startX + listW - 44, rowY + 14, 32, 28, () => {
      if (!confirm(`Apagar DLC "${cd.title}"?`)) return;
      const arr = loadCustomDlcs().filter((x) => x.id !== cd.id);
      persistCustomDlcs(arr);
    }, "#7a1f1f");
    rowY += rowH + gap;
  }
  if (dlcs.length === 0) {
    ctx.fillStyle = "#666";
    ctx.font = "13px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("nenhum DLC criado ainda", startX, rowY + 20);
    rowY += 40;
  }

  rowY += 16;
  ctx.fillStyle = "#ffd74a";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Itens da loja", startX, rowY);
  rowY += 16;

  const items = loadCustomItems();
  for (const ci of items) {
    ctx.fillStyle = "#2a1a08";
    ctx.fillRect(startX, rowY, listW, rowH);
    ctx.strokeStyle = ci.color || "#ffd74a";
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, rowY, listW, rowH);
    ctx.fillStyle = ci.color || "#ffd74a";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${ci.name} — $ ${ci.price}`, startX + 16, rowY + 18);
    ctx.fillStyle = "#ccc";
    ctx.font = "11px sans-serif";
    ctx.fillText(ci.desc, startX + 16, rowY + 38);
    const rewards2 = [];
    if (ci.coins) rewards2.push(`$ ${ci.coins}`);
    if (ci.potion) rewards2.push(`${ci.potion} poções`);
    if (ci.bigPotion) rewards2.push(`${ci.bigPotion} super poções`);
    if (ci.revive) rewards2.push(`${ci.revive} revives`);
    if (ci.vacuums) rewards2.push(`${ci.vacuums} asp.`);
    if (ci.megaVacuums) rewards2.push(`${ci.megaVacuums} mega`);
    if (ci.superStone) rewards2.push(`${ci.superStone} pedras`);
    ctx.fillStyle = "#888";
    ctx.textAlign = "right";
    ctx.fillText(rewards2.join(" · "), startX + listW - 60, rowY + 22);
    addButton("X", startX + listW - 44, rowY + 14, 32, 28, () => {
      if (!confirm(`Apagar item "${ci.name}"?`)) return;
      const arr = loadCustomItems().filter((x) => x.id !== ci.id);
      persistCustomItems(arr);
    }, "#7a1f1f");
    rowY += rowH + gap;
  }
  if (items.length === 0) {
    ctx.fillStyle = "#666";
    ctx.font = "13px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("nenhum item criado ainda", startX, rowY + 20);
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
  addButton("+ Criar DLC", canvas.width - 340, 20, 150, 44, () => {
    const title = prompt("Nome do DLC:", "");
    if (!title || !title.trim()) return;
    const desc = prompt("Descrição:", "Resgatável uma vez.") || "";
    const coins = parseInt(prompt("Moedas de recompensa (0 para nenhum):", "500"), 10) || 0;
    const potion = parseInt(prompt("Poções:", "0"), 10) || 0;
    const bigPotion = parseInt(prompt("Super poções:", "0"), 10) || 0;
    const revive = parseInt(prompt("Revives:", "0"), 10) || 0;
    const vacuums = parseInt(prompt("Aspiradores:", "0"), 10) || 0;
    const megaVacuums = parseInt(prompt("Mega aspiradores:", "0"), 10) || 0;
    const superStone = parseInt(prompt("Super pedras:", "0"), 10) || 0;
    const color = prompt("Cor (hex, ex: #ffd74a):", "#ffd74a") || "#ffd74a";
    const entry = {
      id: "cd_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      title: title.trim().slice(0, 30),
      desc: desc.trim().slice(0, 120),
      coins, potion, bigPotion, revive, vacuums, megaVacuums, superStone,
      color,
    };
    const arr = loadCustomDlcs();
    arr.push(entry);
    if (persistCustomDlcs(arr)) alert(`DLC "${entry.title}" criado! Aparece na tela DLC.`);
    else alert("Storage cheio.");
  }, "#ffd74a", "#000");
  addButton("+ Criar Item", canvas.width - 180, 20, 160, 44, () => {
    const name = prompt("Nome do item:", "");
    if (!name || !name.trim()) return;
    const desc = prompt("Descrição:", "Item especial da loja.") || "";
    const price = Math.max(1, parseInt(prompt("Preço em moedas:", "100"), 10) || 100);
    const coins = parseInt(prompt("Moedas dadas ao comprar (0 para nenhuma):", "0"), 10) || 0;
    const potion = parseInt(prompt("Poções ao comprar:", "0"), 10) || 0;
    const bigPotion = parseInt(prompt("Super poções ao comprar:", "0"), 10) || 0;
    const revive = parseInt(prompt("Revives ao comprar:", "0"), 10) || 0;
    const vacuums = parseInt(prompt("Aspiradores ao comprar:", "0"), 10) || 0;
    const megaVacuums = parseInt(prompt("Mega aspiradores ao comprar:", "0"), 10) || 0;
    const superStone = parseInt(prompt("Super pedras ao comprar:", "0"), 10) || 0;
    const color = prompt("Cor (hex, ex: #ffd74a):", "#ffd74a") || "#ffd74a";
    const script = prompt("Script de efeitos (uma linha por efeito, vazio = nenhum):\n\n" + ITEM_SCRIPT_HELP, "") || "";
    const entry = {
      id: "ci_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      name: name.trim().slice(0, 24),
      desc: desc.trim().slice(0, 120),
      price,
      coins, potion, bigPotion, revive, vacuums, megaVacuums, superStone,
      color,
      script: script.trim(),
    };
    const arr = loadCustomItems();
    arr.push(entry);
    if (persistCustomItems(arr)) alert(`Item "${entry.name}" criado! Aparece na loja por $ ${price}.`);
    else alert("Storage cheio.");
  }, "#ffd74a", "#000");
}

function renderCustomBosses() {
  ctx.fillStyle = "#1a0510";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ff5a5a";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("meus bosses", canvas.width / 2, 56);
  ctx.fillStyle = "#aaa";
  ctx.font = "14px sans-serif";
  ctx.fillText("bosses customizados do perfil caio · escolha um para enfrentar", canvas.width / 2, 86);

  const bosses = loadCustomBosses();
  if (bosses.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "18px sans-serif";
    ctx.fillText("nenhum boss criado ainda — clique em 'Criar Boss' para começar", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
    addButton("+ Criar Boss", canvas.width - 180, 20, 160, 44, () => { scene = "create"; }, "#ff5a5a", "#000");
    return;
  }

  const cardW = 220, cardH = 260, gap = 16;
  const cols = Math.max(1, Math.floor((canvas.width - 80) / (cardW + gap)));
  const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
  const startY = 120;
  for (let i = 0; i < bosses.length; i++) {
    const b = bosses[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);
    ctx.fillStyle = "#2a0818";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = "#ff5a5a";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, cardW, cardH);
    drawMonsterFromData(b, x + 50, y + 14, 120);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(b.name, x + cardW / 2, y + 152);
    ctx.fillStyle = "#ccc";
    ctx.font = "12px sans-serif";
    ctx.fillText(`Nv ${b.level} · HP ${b.maxHP}`, x + cardW / 2, y + 174);
    ctx.fillText(`${types[b.type1]?.name || "?"} · Poder ${powers[b.moves?.[0]?.powerIdx || 0]}`, x + cardW / 2, y + 192);
    addButton("⚔️ Enfrentar", x + 16, y + cardH - 80, cardW - 32, 34, () => {
      customBossTarget = b;
      scene = "custom-boss-picker";
    }, "#ff5a5a", "#000");
    addButton("Apagar", x + 16, y + cardH - 40, cardW - 32, 30, () => {
      if (!confirm(`Apagar boss "${b.name}"?`)) return;
      const arr = loadCustomBosses().filter((x2) => x2.id !== b.id);
      persistCustomBosses(arr);
    }, "#7a1f1f");
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
  addButton("+ Criar Boss", canvas.width - 180, 20, 160, 44, () => { scene = "create"; }, "#ff5a5a", "#000");
}

let customBossTarget = null;

const CAIO_QUIZ = [
  {
    q: "Quais três sílabas os ecos corrompidos repetem sem parar?",
    options: ["me-es-tra", "cre-ta-mon", "a-bri-u", "ne-nhu-ma"],
    answer: 1,
  },
  {
    q: "Qual boss da história final se chama Primeira...?",
    options: ["Mestra", "Treinadora", "Sombra", "Fenda"],
    answer: 1,
  },
  {
    q: "Como o jogador captura os createmons selvagens?",
    options: ["Bolas de captura", "Aspiradores", "Redes de luz", "Cristais"],
    answer: 1,
  },
  null,
  {
    q: "O que a Super Pedra faz?",
    options: ["Cura o createmon", "Ativa a super-forma em batalha", "Captura qualquer criatura", "Abre a fenda"],
    answer: 1,
  },
  {
    q: "Qual é o nome do vilarejo onde a história acontece?",
    options: ["Creta", "Crestari", "Aspiral", "Cretonia"],
    answer: 0,
  },
  {
    q: "O Orbe Restaurador serve para...",
    options: ["Dobrar moedas", "Fechar a fenda no céu", "Evoluir createmons", "Restaurar HP"],
    answer: 1,
  },
];
let caioQuizPendingId = null;
let caioQuizIdx = 0;
let caioQuizWrong = 0;
let caioQuizFeedback = "";
let caioQuizDynamicBossesQ = null;

function countCaioBosses(profileId) {
  if (!profileId) return 0;
  try {
    const raw = localStorage.getItem(`${CUSTOM_BOSSES_BASE}:${profileId}`);
    const arr = JSON.parse(raw) || [];
    return Array.isArray(arr) ? arr.length : 0;
  } catch { return 0; }
}

function buildBossesQuizQuestion(profileId) {
  const count = countCaioBosses(profileId);
  const values = [count];
  const offsets = [1, -1, 2, -2, 3];
  for (const off of offsets) {
    const v = count + off;
    if (v >= 0 && !values.includes(v)) values.push(v);
    if (values.length === 4) break;
  }
  while (values.length < 4) values.push(values[values.length - 1] + 1);
  const correct = values[0];
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return {
    q: "Quantos bosses o Caio, o criador deste jogo, já criou?",
    options: values.map((v) => String(v)),
    answer: values.indexOf(correct),
  };
}

function renderCaioQuiz() {
  ctx.fillStyle = "#0a0610";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ff5a5a";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("quiz do perfil caio", canvas.width / 2, 64);
  ctx.fillStyle = "#aaa";
  ctx.font = "14px sans-serif";
  ctx.fillText("responda sobre os createmons para entrar · erre e volta para a seleção", canvas.width / 2, 96);

  const total = CAIO_QUIZ.length;
  ctx.fillStyle = "#bbb";
  ctx.font = "13px sans-serif";
  ctx.fillText(`pergunta ${Math.min(caioQuizIdx + 1, total)} de ${total}`, canvas.width / 2, 124);

  let q;
  if (caioQuizIdx >= CAIO_QUIZ.length) q = null;
  else if (caioQuizIdx === 3) q = caioQuizDynamicBossesQ || buildBossesQuizQuestion(caioQuizPendingId);
  else q = CAIO_QUIZ[caioQuizIdx];
  if (!q) {
    if (caioQuizPendingId) {
      activateProfile(caioQuizPendingId);
      caioQuizPendingId = null;
      scene = "menu";
    }
    return;
  }

  ctx.fillStyle = "#fff";
  ctx.font = "bold 20px sans-serif";
  wrapText(q.q, 80, 180, canvas.width - 160, 28);

  const btnW = Math.min(640, canvas.width - 160);
  const btnH = 56, gap = 12;
  const startY = 260;
  for (let i = 0; i < q.options.length; i++) {
    addButton(q.options[i], (canvas.width - btnW) / 2, startY + i * (btnH + gap), btnW, btnH, () => {
      if (i === q.answer) {
        caioQuizIdx++;
        caioQuizFeedback = "";
      } else {
        caioQuizFeedback = "Errado. Tente outro perfil.";
        caioQuizWrong++;
        setTimeout(() => {
          caioQuizPendingId = null;
          caioQuizIdx = 0;
          caioQuizWrong = 0;
          caioQuizFeedback = "";
          scene = "profiles";
        }, 1200);
      }
    }, "#4a2a6a", "#fff");
  }

  if (caioQuizFeedback) {
    ctx.fillStyle = "#ff5a5a";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(caioQuizFeedback, canvas.width / 2, canvas.height - 80);
  }

  addButton("Desistir", 20, 20, 120, 40, () => {
    caioQuizPendingId = null;
    caioQuizIdx = 0;
    caioQuizFeedback = "";
    scene = "profiles";
  }, "#555");
}
function renderCustomBossPicker() {
  const bossName = customBossTarget?.name || "boss";
  ctx.fillStyle = "#0a0610";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const floor = ctx.createLinearGradient(0, canvas.height * 0.4, 0, canvas.height);
  floor.addColorStop(0, "#1a0614");
  floor.addColorStop(1, "#2a0818");
  ctx.fillStyle = floor;
  ctx.fillRect(0, canvas.height * 0.4, canvas.width, canvas.height * 0.6);
  ctx.strokeStyle = "#3a1030";
  ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const y = canvas.height * 0.4 + (i / 20) * (canvas.height * 0.6);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#ff5a5a";
  ctx.font = "bold 32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`clique no createmon para enfrentar ${bossName}`, canvas.width / 2, 50);
  ctx.fillStyle = "#aaa";
  ctx.font = "14px sans-serif";
  ctx.fillText("seus createmons estão circulando a arena — escolha um", canvas.width / 2, 78);

  const saves = loadSaves().filter((s) => s.moves && s.moves[0]);
  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "18px sans-serif";
    ctx.fillText("salve um createmon primeiro", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "custom-bosses"; });
    return;
  }

  const bossKey = "custom|" + (customBossTarget?.id ?? "");
  const signature = saves.map((s) => s.id).join(",");
  if (!bossArenaMons || bossArenaForBossId !== bossKey + "|" + signature) {
    initBossArena(saves);
    bossArenaForBossId = bossKey + "|" + signature;
  }
  updateBossArena();

  for (const m of bossArenaMons) {
    const s = m.save;
    const size = 64;
    const yOff = Math.sin(m.bob) * 3;
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.ellipse(m.x + size / 2, m.y + size + 4, size * 0.35, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rarities[s.rarityIdx]?.color || "#fff";
    ctx.lineWidth = 1;
    ctx.strokeRect(m.x - 2, m.y + yOff - 2, size + 4, size + 4);
    drawMonsterFromData(s, m.x, m.y + yOff, size);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(s.name, m.x + size / 2, m.y + yOff - 8);
    ctx.fillStyle = "#aaa";
    ctx.font = "10px sans-serif";
    ctx.fillText(`Nv ${s.level || 1}`, m.x + size / 2, m.y + size + yOff + 14);
    buttons.push({
      label: "", x: m.x, y: m.y + yOff, w: size, h: size, noDraw: true,
      onClick: () => startCustomBossBattle(customBossTarget, s),
    });
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "custom-bosses"; bossArenaMons = null; });
}

function startCustomBossBattle(bossData, pickedSave) {
  playerStarter = {
    ...pickedSave,
    frames: pickedSave.frames && pickedSave.frames.length ? pickedSave.frames.map((f) => [...f]) : [new Array(GRID * GRID).fill(null)],
    moves: pickedSave.moves.map((m) => (m ? { ...m } : null)),
  };
  if (!playerStarter.moves[0]) playerStarter.moves[0] = { name: "Ataque", typeIdx: playerStarter.type1, rarityIdx: 0, powerIdx: 1 };
  caughtTeam = caughtTeam.filter((s) => s.moves && s.moves[0] && s.id !== pickedSave.id).map((s) => ({ ...s }));
  const data = { ...bossData, frames: bossData.frames.map((f) => [...f]), moves: bossData.moves.map((m) => (m ? { ...m } : null)) };
  const eHP = effectiveHP(data);
  const pHP = effectiveHP(playerStarter);
  battle = {
    encounter: { id: Math.random(), data, x: 0, y: 0 },
    enemyMax: eHP,
    playerMax: pHP,
    enemyHP: eHP,
    playerHP: pHP,
    log: [`BOSS CUSTOM: ${data.name} apareceu!`],
    busy: false,
    ended: null,
    swapping: false,
    customBoss: true,
    playerStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
    enemyStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
  };
  scene = "battle";
  playSound(data);
  startBattleMusic("boss");
}

let cutsceneGalleryScroll = 0;
function renderCutsceneGallery() {
  ctx.fillStyle = "#0a0610";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#d45aff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("cutscenes", canvas.width / 2, 56);
  ctx.fillStyle = "#bbb";
  ctx.font = "14px sans-serif";
  ctx.fillText("todas as cutscenes da história principal e do pós-game", canvas.width / 2, 88);

  const chapterMap = new Map(STORY_CHAPTERS.map((c) => [c.id, c]));
  const orderedIds = ["__opening__"];
  for (const c of STORY_CHAPTERS) if (STORY_CUTSCENES[c.id]) orderedIds.push(c.id);
  for (const id of Object.keys(STORY_CUTSCENES)) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }
  const postgame = postGameUnlocked();
  const rowH = 56, gap = 8;
  const listW = Math.min(680, canvas.width - 120);
  const startX = (canvas.width - listW) / 2;
  const startY = 120;
  const visible = 9;
  const total = orderedIds.length;
  cutsceneGalleryScroll = Math.max(0, Math.min(Math.max(0, total - visible), cutsceneGalleryScroll));

  for (let i = 0; i < visible; i++) {
    const idx = i + cutsceneGalleryScroll;
    if (idx >= total) break;
    const id = orderedIds[idx];
    const isOpening = id === "__opening__";
    const ch = chapterMap.get(id);
    const isPostgame = POSTGAME_CHAPTERS.some((c) => c.id === id);
    const locked = isPostgame && !postgame;
    const watched = !!(story && story.cutscenesWatched && story.cutscenesWatched[id]);
    const y = startY + i * (rowH + gap);
    ctx.fillStyle = locked ? "#0f0820" : (isOpening ? "#1a1408" : "#1a1028");
    ctx.fillRect(startX, y, listW, rowH);
    ctx.strokeStyle = locked ? "#333" : (isOpening ? "#ffd74a" : (isPostgame ? "#ffd74a" : "#4a2a6a"));
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, y, listW, rowH);

    ctx.fillStyle = locked ? "#555" : "#fff";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const title = isOpening ? "★ Abertura — Monster Creator" : (ch ? ch.title : id);
    ctx.fillText(locked ? "??? (bloqueado)" : title, startX + 16, y + 20);

    ctx.fillStyle = "#aaa";
    ctx.font = "11px sans-serif";
    if (isOpening) {
      ctx.fillText(`abertura · ${OPENING_FRAMES.length} cenas · com música de boss`, startX + 16, y + 42);
    } else {
      const frames = STORY_CUTSCENES[id] || [];
      const tag = isPostgame ? "pós-game" : "história";
      const status = watched ? "✓ assistida" : "não assistida";
      ctx.fillText(`${tag} · ${frames.length} cenas · ${locked ? "bloqueada pelo DLC Pós-Game" : status}`, startX + 16, y + 42);
    }

    if (!locked) {
      addButton("▶ Assistir", startX + listW - 130, y + 10, 116, 36, () => {
        if (isOpening) {
          openingFrameIdx = 0;
          openingElapsed = 0;
          openingLastTick = 0;
          openingBlackElapsed = 0;
          openingBlackLastTick = 0;
          postOpeningScene = "cutscene-gallery";
          scene = "opening";
        } else {
          startCutscene(id, "cutscene-gallery");
        }
      }, isOpening ? "#ffd74a" : (watched ? "#4a2a6a" : "#d45aff"), isOpening ? "#000" : "#fff");
    }
  }

  if (total > visible) {
    const canUp = cutsceneGalleryScroll > 0;
    const canDown = cutsceneGalleryScroll < total - visible;
    addButton("▲", startX + listW + 12, startY, 40, 44, () => { if (canUp) cutsceneGalleryScroll--; }, canUp ? "#4a2a6a" : "#222", "#fff");
    const bottomY = startY + (visible - 1) * (rowH + gap);
    addButton("▼", startX + listW + 12, bottomY + rowH - 44, 40, 44, () => { if (canDown) cutsceneGalleryScroll++; }, canDown ? "#4a2a6a" : "#222", "#fff");
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function renderSurvivalPicker() {
  ctx.fillStyle = "#081218";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ff9ac5";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("sobrevivência — escolha seu createmon", canvas.width / 2, 60);
  ctx.fillStyle = "#bbb";
  ctx.font = "14px sans-serif";
  ctx.fillText("ondas infinitas · sem cura entre ondas · +30 $ por onda vencida", canvas.width / 2, 94);

  const saves = loadSaves().filter((s) => s.moves && s.moves[0]);
  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "18px sans-serif";
    ctx.fillText("salve um createmon primeiro", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "dlc"; });
    return;
  }

  const cardW = 180, cardH = 220, gap = 16;
  const cols = Math.max(1, Math.floor((canvas.width - 80) / (cardW + gap)));
  const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
  const startY = 130;
  for (let i = 0; i < saves.length; i++) {
    const s = saves[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);
    ctx.fillStyle = "#10181e";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = rarities[s.rarityIdx]?.color || "#fff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cardW, cardH);
    drawMonsterFromData(s, x + 30, y + 14, 120);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(s.name, x + cardW / 2, y + 150);
    ctx.fillStyle = "#ccc";
    ctx.font = "11px sans-serif";
    ctx.fillText(`Nv ${s.level || 1} · ${rarities[s.rarityIdx]?.name || ""}`, x + cardW / 2, y + 176);
    buttons.push({
      label: "", x, y, w: cardW, h: cardH, noDraw: true,
      onClick: () => beginSurvivalWith(s),
    });
  }
  addButton("Voltar", 20, 20, 110, 44, () => { scene = "dlc"; });
}

function renderBossGallery() {
  ctx.fillStyle = "#0a0610";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ff5a5a";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("bosses da história", canvas.width / 2, 60);

  const bossIds = Object.keys(STORY_BOSSES);
  const cardW = Math.min(340, (canvas.width - 120) / bossIds.length);
  const cardH = 320;
  const gap = 20;
  const totalW = cardW * bossIds.length + gap * (bossIds.length - 1);
  const startX = (canvas.width - totalW) / 2;
  const startY = 130;
  for (let i = 0; i < bossIds.length; i++) {
    const id = bossIds[i];
    const spec = STORY_BOSSES[id];
    const defeated = !!(story && story.bosses && story.bosses[id]);
    const x = startX + i * (cardW + gap);
    const y = startY;
    ctx.fillStyle = "#1e0a14";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = defeated ? rarities[spec.rarityIdx].color : "#444";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, cardW, cardH);
    const spriteSize = 140;
    const spriteX = x + (cardW - spriteSize) / 2;
    if (defeated) {
      if (!bossPreviewCache[id]) bossPreviewCache[id] = buildBossData(id);
      drawMonsterFromData(bossPreviewCache[id], spriteX, y + 30, spriteSize);
    } else {
      ctx.fillStyle = "#222";
      ctx.fillRect(spriteX, y + 30, spriteSize, spriteSize);
      ctx.fillStyle = "#555";
      ctx.font = "bold 80px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("?", spriteX + spriteSize / 2, y + 30 + spriteSize / 2 + 24);
    }
    ctx.fillStyle = defeated ? "#fff" : "#777";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(defeated ? spec.name : "???", x + cardW / 2, y + 200);
    ctx.fillStyle = "#bbb";
    ctx.font = "13px sans-serif";
    ctx.fillText(`tipo: ${defeated ? types[spec.type1].name : "?"}`, x + cardW / 2, y + 224);
    ctx.fillText(`nível: ${defeated ? spec.level : "?"}  HP: ${defeated ? spec.maxHP : "?"}`, x + cardW / 2, y + 242);
    ctx.fillText(`raridade: ${defeated ? rarities[spec.rarityIdx].name : "?"}`, x + cardW / 2, y + 260);
    ctx.fillText(`habilidade: ${defeated ? abilities[spec.abilityIdx].name : "?"}`, x + cardW / 2, y + 278);
    ctx.fillStyle = defeated ? "#4acb63" : "#ff5a5a";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(defeated ? "✓ derrotado" : "não enfrentado", x + cardW / 2, y + 302);
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "story"; });
}

function startArena() {
  coins = loadCoins();
  inventory = loadInventory();
  scene = "arena-picker";
}

function beginArenaWith(save) {
  playerStarter = {
    ...save,
    frames: save.frames && save.frames.length
      ? save.frames.map((f) => [...f])
      : (save.pixels ? [[...save.pixels]] : [new Array(GRID * GRID).fill(null)]),
    moves: save.moves.map((m) => (m ? { ...m } : null)),
    level: save.level || 1,
    xp: save.xp || 0,
  };
  if (!playerStarter.moves[0]) {
    playerStarter.moves[0] = { name: "Ataque", typeIdx: playerStarter.type1, rarityIdx: 0, powerIdx: 1 };
  }
  caughtTeam = caughtTeam
    .filter((s) => s.moves && s.moves[0] && s.id !== save.id)
    .map((s) => ({ ...s }));
  worldEnemies = [];
  arenaState = { stage: 1, total: 5, rewardBase: 500 };
  startArenaBattle();
  scene = "battle";
}

function renderArenaPicker() {
  ctx.fillStyle = "#120820";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#d45aff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("arena — escolha seu createmon", canvas.width / 2, 60);
  ctx.fillStyle = "#bbb";
  ctx.font = "14px sans-serif";
  ctx.fillText("5 batalhas seguidas · dificuldade crescente · cura entre etapas", canvas.width / 2, 94);

  const saves = loadSaves().filter((s) => s.moves && s.moves[0]);
  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "18px sans-serif";
    ctx.fillText("salve um createmon primeiro", canvas.width / 2, canvas.height / 2);
    addButton("Voltar", 20, 20, 110, 44, () => { scene = "dlc"; });
    return;
  }

  const cardW = 180, cardH = 220, gap = 16;
  const cols = Math.max(1, Math.floor((canvas.width - 80) / (cardW + gap)));
  const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
  const startY = 130;
  for (let i = 0; i < saves.length; i++) {
    const s = saves[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);
    ctx.fillStyle = "#1e1030";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = rarities[s.rarityIdx]?.color || "#fff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cardW, cardH);
    drawMonsterFromData(s, x + 30, y + 14, 120);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(s.name, x + cardW / 2, y + 150);
    const t = types[s.type1];
    ctx.fillStyle = t.color;
    ctx.fillRect(x + 10, y + 158, 70, 18);
    ctx.fillStyle = "#000";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(t.name, x + 45, y + 170);
    ctx.fillStyle = "#ccc";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`Nv ${s.level || 1} · ${rarities[s.rarityIdx]?.name || ""}`, x + 86, y + 170);
    const mv = s.moves[0];
    ctx.fillText(`${mv.name} (${powers[mv.powerIdx]})`, x + 10, y + 192);
    buttons.push({
      label: "", x, y, w: cardW, h: cardH, noDraw: true,
      onClick: () => beginArenaWith(s),
    });
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "dlc"; });
}

function buildArenaEnemy(stage) {
  const data = generateRandomCreatemon();
  data.level = 8 + stage * 4;
  data.rarityIdx = Math.min(3, Math.floor((stage - 1) / 2));
  data.abilityIdx = 1 + Math.floor(Math.random() * (abilities.length - 1));
  data.maxHP = 120 + stage * 20;
  data.moves[0].powerIdx = Math.min(powers.length - 1, 3 + stage);
  data.name = `Arena ${stage} — ${data.name}`;
  return data;
}

function startArenaBattle() {
  const data = buildArenaEnemy(arenaState.stage);
  const eHP = effectiveHP(data);
  const pHP = effectiveHP(playerStarter);
  battle = {
    encounter: { id: Math.random(), data, x: 0, y: 0 },
    enemyMax: eHP,
    playerMax: pHP,
    enemyHP: eHP,
    playerHP: pHP,
    log: [`Arena etapa ${arenaState.stage}/${arenaState.total}: ${data.name}!`],
    busy: false,
    ended: null,
    swapping: false,
    arenaMode: true,
    playerStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
    enemyStatus: { poison: 0, shield: 0, boost: 0, weaken: 0 },
  };
  playSound(data);
  startBattleMusic();
}

function renderDLC() {
  ctx.fillStyle = "#120820";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffe45a";
  ctx.font = "bold 42px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DLC — conteúdo extra", canvas.width / 2, 60);
  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#bbb";
  ctx.fillText("gratuito · resgate uma vez cada", canvas.width / 2, 92);

  const dlc = loadDLC();
  const cards = [
    {
      title: "Pacote Lendário",
      desc: "8 createmons lendários nv 18+ direto na coleção",
      color: "#ffb84a",
      claimed: !!dlc.legendary,
      claim: () => {
        if (claimLegendaryPack()) alert("8 lendários adicionados à sua coleção.");
      },
    },
    {
      title: "Modo Arena",
      desc: "5 batalhas seguidas com dificuldade crescente. Cura entre etapas. Prêmio: +500 $",
      color: "#d45aff",
      claimed: false,
      claim: () => { startArena(); },
      cta: "Iniciar",
    },
    {
      title: "Pacote Cromático",
      desc: "Libera 8 cores neon extras na paleta do editor",
      color: "#5aff8a",
      claimed: !!dlc.colors,
      claim: () => {
        if (claimColorPack()) alert("Cores neon desbloqueadas no editor.");
      },
    },
    {
      title: "Kit Inicial",
      desc: "+500 $, 3 poções, 1 super poção, 2 revives, 3 aspiradores",
      color: "#ffe45a",
      claimed: !!dlc.starterKit,
      claim: () => {
        if (claimStarterKit()) alert("Kit inicial adicionado!");
      },
    },
    {
      title: "Pacote Exótico",
      desc: "4 createmons bi-tipados lendários nv 22: Pyraqua, Voltflora, Cryovolt, Umbralux",
      color: "#ff9ac5",
      claimed: !!dlc.exotic,
      claim: () => {
        if (claimExoticPack()) alert("4 exóticos adicionados à sua coleção.");
      },
    },
    {
      title: "Modo Sobrevivência",
      desc: "Ondas infinitas sem cura entre elas. Ganhe +30 $ por onda. Até onde aguenta?",
      color: "#ff5a5a",
      claimed: false,
      claim: () => { startSurvival(); },
      cta: "Iniciar",
    },
    {
      title: "Super-Formas",
      desc: "Libera o botão 'Super' na tela Criar: salva o createmon pintado como versão dourada com +10 níveis, HP +50% e golpe reforçado",
      color: "#ffd74a",
      claimed: !!dlc.superForms,
      claim: () => {
        if (claimSuperFormsPack()) alert("Super-Formas desbloqueadas! Abra a tela 'Criar' e use o botão 'Super'.");
      },
    },
    {
      title: "Pós-Game",
      desc: "Desbloqueia 4 novas missões após os créditos: Ecos Além, Sombra Gêmea, Guardião do Amanhecer e o fim verdadeiro",
      color: "#d45aff",
      claimed: !!dlc.postgame,
      claim: () => {
        if (!story) story = loadStory();
        const lastCh = STORY_CHAPTERS[STORY_CHAPTERS.length - 1];
        const finished = story && (story.claimed[lastCh.id] || lastCh.kind === "end") && story.chapterIdx >= STORY_CHAPTERS.length - 1;
        if (!finished) { alert("Termine a história principal primeiro (capítulo XXI)."); return; }
        if (claimPostGamePack()) alert("Pós-Game desbloqueado! 4 novas missões adicionadas à história.");
      },
    },
  ];
  const customDlcs = loadCustomDlcs();
  for (const cd of customDlcs) {
    cards.push({
      title: cd.title,
      desc: cd.desc,
      color: cd.color || "#4aa8ff",
      claimed: !!dlc["custom_" + cd.id],
      claim: () => {
        const dl = loadDLC();
        if (dl["custom_" + cd.id]) return;
        if (cd.coins) addCoins(cd.coins);
        if (cd.potion) { inventory.potion = (inventory.potion || 0) + cd.potion; saveInventory(); }
        if (cd.bigPotion) { inventory.bigPotion = (inventory.bigPotion || 0) + cd.bigPotion; saveInventory(); }
        if (cd.revive) { inventory.revive = (inventory.revive || 0) + cd.revive; saveInventory(); }
        if (cd.vacuums) { vacuums += cd.vacuums; saveVacuumsCount(); }
        if (cd.megaVacuums) { megaVacuums += cd.megaVacuums; saveMegaVacuumsCount(); }
        if (cd.superStone) { inventory.superStone = (inventory.superStone || 0) + cd.superStone; saveInventory(); }
        dl["custom_" + cd.id] = Date.now();
        saveDLC(dl);
        alert(`"${cd.title}" resgatado!`);
      },
    });
  }

  const perRow = 4;
  const cardW = Math.min(300, (canvas.width - 120) / perRow - 16);
  const cardH = 220;
  const gap = 16;
  const totalW = cardW * perRow + gap * (perRow - 1);
  const startX = (canvas.width - totalW) / 2;
  const startY = 130;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);
    ctx.fillStyle = "#1e1030";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, cardW, cardH);
    ctx.fillStyle = c.color;
    ctx.font = "bold 17px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(c.title, x + cardW / 2, y + 36);
    ctx.fillStyle = "#ddd";
    ctx.font = "14px sans-serif";
    wrapText(c.desc, x + 20, y + 80, cardW - 40, 20);
    if (c.claimed) {
      ctx.fillStyle = "#4acb63";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("✓ resgatado", x + cardW / 2, y + cardH - 40);
    } else {
      addButton(c.cta || "Resgatar", x + 20, y + cardH - 64, cardW - 40, 44,
        c.claim, c.color, "#000");
    }
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; });
}

function wrapText(text, x, y, maxW, lineH) {
  const words = text.split(" ");
  let line = "";
  let cy = y;
  ctx.textAlign = "left";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
}

function exportSaves() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    saves: loadSaves(),
    audios: loadStandaloneAudios(),
    coins,
    inventory,
    vacuums,
    megaVacuums,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `monster-creator-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importSaves() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.saves)) throw new Error("formato inválido");
      const mode = confirm("OK = mesclar com os createmons atuais.\nCancelar = substituir tudo.");
      const existing = mode ? loadSaves() : [];
      const incoming = data.saves.map((s) => ({ ...s, id: Date.now() + Math.random() }));
      persistSaves([...existing, ...incoming]);
      if (Array.isArray(data.audios)) persistStandaloneAudios(
        mode ? [...loadStandaloneAudios(), ...data.audios] : data.audios
      );
      if (!mode) {
        if (typeof data.coins === "number") { coins = data.coins; saveCoins(); }
        if (data.inventory) { inventory = { ...inventory, ...data.inventory }; saveInventory(); }
        if (typeof data.vacuums === "number") vacuums = data.vacuums;
        if (typeof data.megaVacuums === "number") megaVacuums = data.megaVacuums;
      }
      alert(`Importado: ${incoming.length} createmon(s).`);
    } catch (err) {
      alert("Falha ao importar: " + err.message);
    }
  };
  input.click();
}

function renderGallery() {
  ctx.fillStyle = "#0f1a14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("gerenciar createmons", canvas.width / 2, 50);
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "#888";
  ctx.fillText("clique num createmon  ·  O = fusão  ·  T = visão normal  ·  G = abrir coleção", canvas.width / 2, 74);

  if (fusionState) {
    ctx.fillStyle = "#d45aff";
    ctx.font = "bold 18px sans-serif";
    const label = fusionState.step === 1
      ? "modo fusão — clique no 1º createmon"
      : `modo fusão — clique em outro pra fundir com ${fusionState.first.name}`;
    ctx.fillText(label, canvas.width / 2, 100);
  } else if (evolutionMode) {
    ctx.fillStyle = "#5aa8ff";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(`modo evolução — clique em outro pra definir como evolução de ${evolutionMode.first.name}`, canvas.width / 2, 100);
  }

  const saves = loadSaves();
  ensureGalleryMotions(saves);
  updateGalleryMotions();

  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "20px sans-serif";
    ctx.fillText("nenhum createmon salvo ainda", canvas.width / 2, canvas.height / 2);
  } else {
    for (const s of saves) {
      const m = galleryMotions.get(s.id);
      let highlight = null;
      if (evolutionMode?.first?.id === s.id) highlight = "#5aa8ff";
      else if (evolutionMode) highlight = "#2a4a7a";
      else if (fusionState?.first?.id === s.id) highlight = "#d45aff";
      else if (fusionState) highlight = "#5a2a7a";
      else if (gallerySelected === s.id) highlight = "#ffb84a";
      drawWanderingSprite(s, m.x, m.y, highlight);
      buttons.push({
        label: "", x: m.x - 32, y: m.y - 32, w: 64, h: 64, noDraw: true,
        onClick: () => handleSpriteClick(s),
      });
    }
  }

  if (gallerySelected) {
    const sel = saves.find((x) => x.id === gallerySelected);
    if (sel) renderActionMenu(sel);
    else gallerySelected = null;
  }

  addButton("Voltar", 20, 20, 110, 44, () => {
    fusionState = null; evolutionMode = null; gallerySelected = null; scene = "menu";
  });
  addButton("Carregar", 140, 20, 120, 44, () => {
    fusionState = null; evolutionMode = null; gallerySelected = null;
    loadPickerReturnScene = "gallery";
    scene = "load-picker";
  }, "#5aa8ff", "#000");
  addButton("Exportar", 270, 20, 120, 44, exportSaves, "#4acb63", "#000");
  addButton("Importar", 400, 20, 120, 44, importSaves, "#ffe45a", "#000");
  if (evolutionMode) {
    addButton("Cancelar evolução", canvas.width - 220, 20, 200, 44, () => {
      evolutionMode = null;
    }, "#7a1f1f");
  } else if (fusionState) {
    addButton("Cancelar fusão", canvas.width - 200, 20, 180, 44, () => {
      fusionState = null;
    }, "#7a1f1f");
  } else if (saves.length >= 2) {
    addButton("Fusão (O)", canvas.width - 160, 20, 140, 44, () => {
      fusionState = { step: 1, first: null };
    }, "#d45aff", "#000");
  }
}

function renderFusionAnimation() {
  if (!fusionAnim || !fusionResult) { scene = "gallery"; return; }

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const spriteSize = 180;

  const DUR_INTRO = 400;
  const DUR_APPROACH = 1100;
  const DUR_IMPACT = 220;
  const DUR_MERGE = 700;
  const DUR_REVEAL = 1400;
  const TOTAL = DUR_INTRO + DUR_APPROACH + DUR_IMPACT + DUR_MERGE + DUR_REVEAL;

  const t = performance.now() - fusionAnim.start;

  if (!fusionAnim.particles) {
    fusionAnim.particles = [];
    fusionAnim.lastParticleAt = 0;
    fusionAnim.lastFrameAt = performance.now();
    const colA = types[fusionAnim.a.type1].color;
    const colB = types[fusionAnim.b.type1].color;
    fusionAnim.colA = colA;
    fusionAnim.colB = colB;
  }
  const dt = Math.min(50, performance.now() - fusionAnim.lastFrameAt);
  fusionAnim.lastFrameAt = performance.now();

  const bgFade = Math.min(1, t / 400);
  ctx.fillStyle = `rgb(${Math.round(15 - 10 * bgFade)},${Math.round(10 - 6 * bgFade)},${Math.round(25 - 15 * bgFade)})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  const bgNow = performance.now() / 800;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 + bgNow + i * 0.1;
    const r = 220 + Math.sin(bgNow * 2 + i) * 90;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const alpha = 0.06 + 0.08 * Math.abs(Math.sin(bgNow + i));
    ctx.fillStyle = i % 2 === 0
      ? `rgba(212,90,255,${alpha})`
      : `rgba(90,168,255,${alpha})`;
    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
  }
  ctx.restore();

  let shakeX = 0, shakeY = 0;
  const impactT = t - DUR_INTRO - DUR_APPROACH;
  if (impactT > 0 && impactT < DUR_IMPACT + 200) {
    const k = Math.max(0, 1 - impactT / (DUR_IMPACT + 200));
    shakeX = (Math.random() - 0.5) * 18 * k;
    shakeY = (Math.random() - 0.5) * 18 * k;
  }
  ctx.save();
  ctx.translate(shakeX, shakeY);

  const phaseIntro = t < DUR_INTRO;
  const phaseApproach = t >= DUR_INTRO && t < DUR_INTRO + DUR_APPROACH;
  const phaseImpact = t >= DUR_INTRO + DUR_APPROACH && t < DUR_INTRO + DUR_APPROACH + DUR_IMPACT;
  const phaseMerge = t >= DUR_INTRO + DUR_APPROACH + DUR_IMPACT && t < DUR_INTRO + DUR_APPROACH + DUR_IMPACT + DUR_MERGE;
  const phaseReveal = t >= DUR_INTRO + DUR_APPROACH + DUR_IMPACT + DUR_MERGE && t < TOTAL;

  const emitParticle = (x, y, color, opts = {}) => {
    fusionAnim.particles.push({
      x, y,
      vx: opts.vx ?? (Math.random() - 0.5) * 3,
      vy: opts.vy ?? (Math.random() - 0.5) * 3,
      life: opts.life ?? 600,
      maxLife: opts.life ?? 600,
      size: opts.size ?? 2 + Math.random() * 2,
      color,
    });
  };

  for (let i = fusionAnim.particles.length - 1; i >= 0; i--) {
    const p = fusionAnim.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
    if (p.life <= 0) {
      fusionAnim.particles.splice(i, 1);
      continue;
    }
    const a = p.life / p.maxLife;
    ctx.fillStyle = p.color.replace("ALPHA", a.toFixed(3));
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }

  if (phaseIntro) {
    const p = t / DUR_INTRO;
    const ease = p;
    const off = canvas.width * 0.35;
    const ax = cx - off - spriteSize / 2;
    const bx = cx + off - spriteSize / 2;
    const y = cy - spriteSize / 2;
    ctx.globalAlpha = ease;
    drawPixelsThumb(fusionAnim.a, ax, y, spriteSize);
    drawPixelsThumb(fusionAnim.b, bx, y, spriteSize);
    ctx.globalAlpha = 1;

    ctx.fillStyle = `rgba(255,255,255,${ease})`;
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${fusionAnim.a.name}  +  ${fusionAnim.b.name}`, cx, 70);
  } else if (phaseApproach) {
    const p = (t - DUR_INTRO) / DUR_APPROACH;
    const eased = 1 - Math.pow(1 - p, 3);
    const offStart = canvas.width * 0.35;
    const ax = cx - offStart * (1 - eased);
    const bx = cx + offStart * (1 - eased);
    const y = cy;
    const rot = eased * Math.PI * 4;
    const scaleA = 1 + eased * 0.15;

    ctx.save();
    ctx.translate(ax, y);
    ctx.rotate(rot);
    ctx.scale(scaleA, scaleA);
    drawPixelsThumb(fusionAnim.a, -spriteSize / 2, -spriteSize / 2, spriteSize);
    ctx.restore();

    ctx.save();
    ctx.translate(bx, y);
    ctx.rotate(-rot);
    ctx.scale(scaleA, scaleA);
    drawPixelsThumb(fusionAnim.b, -spriteSize / 2, -spriteSize / 2, spriteSize);
    ctx.restore();

    if (performance.now() - fusionAnim.lastParticleAt > 20) {
      fusionAnim.lastParticleAt = performance.now();
      for (let k = 0; k < 3; k++) {
        emitParticle(ax + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30,
          `rgba(${hexRgb(fusionAnim.colA)},ALPHA)`,
          { vx: (cx - ax) * 0.01, vy: (Math.random() - 0.5) * 2, life: 500, size: 3 });
        emitParticle(bx + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30,
          `rgba(${hexRgb(fusionAnim.colB)},ALPHA)`,
          { vx: (cx - bx) * 0.01, vy: (Math.random() - 0.5) * 2, life: 500, size: 3 });
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glowR = 40 + eased * 160;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
    g.addColorStop(0, `rgba(255,255,255,${0.35 * eased})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("fundindo...", cx, 70);
  } else if (phaseImpact) {
    const p = (t - DUR_INTRO - DUR_APPROACH) / DUR_IMPACT;
    if (!fusionAnim.impacted) {
      fusionAnim.impacted = true;
      for (let k = 0; k < 80; k++) {
        const ang = (k / 80) * Math.PI * 2;
        const sp = 5 + Math.random() * 7;
        emitParticle(cx, cy,
          k % 2 === 0 ? `rgba(${hexRgb(fusionAnim.colA)},ALPHA)` : `rgba(${hexRgb(fusionAnim.colB)},ALPHA)`,
          { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 900, size: 3 + Math.random() * 3 });
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const ringR = p * 280;
    ctx.strokeStyle = `rgba(255,255,255,${1 - p})`;
    ctx.lineWidth = 8 * (1 - p) + 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(212,90,255,${(1 - p) * 0.7})`;
    ctx.lineWidth = 4 * (1 - p) + 1;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${1 - p})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  } else if (phaseMerge) {
    const p = (t - DUR_INTRO - DUR_APPROACH - DUR_IMPACT) / DUR_MERGE;
    const swirl = p * Math.PI * 6;
    const size = spriteSize * (1.1 - p * 0.4);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(swirl);
    ctx.globalAlpha = (1 - p) * 0.9;
    drawPixelsThumb(fusionAnim.a, -size / 2, -size / 2, size);
    ctx.rotate(-swirl * 2);
    drawPixelsThumb(fusionAnim.b, -size / 2, -size / 2, size);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 260);
    g.addColorStop(0, `rgba(255,255,255,${0.6 * (1 - p)})`);
    g.addColorStop(0.5, `rgba(212,90,255,${0.4 * (1 - p)})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  } else if (phaseReveal) {
    const p = (t - DUR_INTRO - DUR_APPROACH - DUR_IMPACT - DUR_MERGE) / DUR_REVEAL;
    const eased = p < 0.5
      ? 2 * p * p
      : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const bounce = p > 0.7 ? Math.sin((p - 0.7) * Math.PI * 6) * (1 - p) * 8 : 0;
    const revealSize = spriteSize * (0.4 + 0.85 * eased) + bounce;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let r = 0; r < 10; r++) {
      const ang = (r / 10) * Math.PI * 2 + performance.now() / 800;
      ctx.strokeStyle = `rgba(255,255,200,${(1 - p) * 0.35})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 60, cy + Math.sin(ang) * 60);
      ctx.lineTo(cx + Math.cos(ang) * (400 - p * 200), cy + Math.sin(ang) * (400 - p * 200));
      ctx.stroke();
    }
    ctx.restore();

    if (!fusionAnim.playedSound && p > 0.05) {
      fusionAnim.playedSound = true;
      playSound(fusionResult);
    }

    drawPixelsThumb(fusionResult, cx - revealSize / 2, cy - revealSize / 2, revealSize);

    if (p < 0.25) {
      const fadeFlash = 1 - p * 4;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255,255,255,${fadeFlash})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    if (p > 0.3) {
      const nameAlpha = Math.min(1, (p - 0.3) * 3);
      ctx.fillStyle = `rgba(255,255,255,${nameAlpha})`;
      ctx.font = "bold 42px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fusionResult.name, cx, cy + revealSize / 2 + 50);
    }

    if (p > 0.5 && Math.random() < 0.3) {
      const ang = Math.random() * Math.PI * 2;
      const r = revealSize / 2;
      emitParticle(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r,
        "rgba(255,255,180,ALPHA)",
        { vx: Math.cos(ang) * 2, vy: Math.sin(ang) * 2 - 1, life: 700, size: 2 });
    }
  } else {
    scene = "fusion-result";
    fusionAnim = null;
    ctx.restore();
    return;
  }

  ctx.restore();

  addButton("Pular", canvas.width - 130, 20, 110, 44, () => {
    if (!fusionAnim.playedSound) playSound(fusionResult);
    scene = "fusion-result";
    fusionAnim = null;
  }, "#444");
}

function hexRgb(hex) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

function renderFusionResult() {
  ctx.fillStyle = "#fff";
  ctx.font = "bold 32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("fusão gerada pela IA", canvas.width / 2, 50);

  const f = fusionResult;
  const cx = canvas.width / 2;
  drawPixelsThumb(f, cx - 120, 90, 240);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(f.name, cx, 360);

  const t1 = types[f.type1];
  const r = rarities[f.rarityIdx];
  const ab = abilities[f.abilityIdx];
  let tx = cx - 160;
  ctx.fillStyle = t1.color;
  ctx.fillRect(tx, 376, 90, 24);
  ctx.fillStyle = "#000";
  ctx.font = "bold 13px sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(t1.name, tx + 45, 388);
  tx += 96;
  if (f.type2 !== -1) {
    const t2 = types[f.type2];
    ctx.fillStyle = t2.color;
    ctx.fillRect(tx, 376, 90, 24);
    ctx.fillStyle = "#000";
    ctx.fillText(t2.name, tx + 45, 388);
    tx += 96;
  }
  ctx.fillStyle = r.color;
  ctx.fillRect(tx, 376, 100, 24);
  ctx.fillStyle = "#000";
  ctx.fillText(r.name, tx + 50, 388);

  ctx.fillStyle = "#2e7d32";
  ctx.fillRect(cx - 100, 410, 200, 24);
  ctx.fillStyle = "#fff";
  ctx.fillText(`hab: ${ab.name}`, cx, 422);

  ctx.fillStyle = "#aaa";
  ctx.font = "14px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("golpes herdados:", cx - 160, 460);
  for (let i = 0; i < 4; i++) {
    const m = f.moves[i];
    ctx.fillStyle = "#fff";
    if (!m) ctx.fillText(`${i + 1}. —`, cx - 160, 482 + i * 20);
    else ctx.fillText(`${i + 1}. ${m.name} · ${types[m.typeIdx].name} · poder ${powers[m.powerIdx]}`, cx - 160, 482 + i * 20);
  }

  addButton("Salvar na coleção", cx - 220, canvas.height - 80, 210, 48, () => {
    const arr = loadSaves();
    arr.push(fusionResult);
    persistSaves(arr);
    fusionResult = null;
    scene = "gallery";
  }, "#2e7d32");
  addButton("Descartar", cx + 10, canvas.height - 80, 210, 48, () => {
    fusionResult = null;
    scene = "gallery";
  }, "#7a1f1f");
}

function renderEvolutionPicker() {
  const saves = loadSaves();
  const base = saves.find((s) => s.id === evolvingId);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`escolher evolução de ${base ? base.name : "—"}`, canvas.width / 2, 50);
  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#aaa";
  ctx.fillText(`(precisa de ${EVO_WINS_REQUIRED} vitórias pra evoluir)`, canvas.width / 2, 78);

  const pool = saves.filter((s) => s.id !== evolvingId);
  if (pool.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "18px sans-serif";
    ctx.fillText("nenhum outro createmon disponível — crie mais!", canvas.width / 2, canvas.height / 2);
  } else {
    const cardW = 200, cardH = 240, gap = 18;
    const cols = Math.max(1, Math.floor((canvas.width - 80) / (cardW + gap)));
    const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = startX + col * (cardW + gap);
      const cy = 110 + row * (cardH + gap);
      const isSelected = base && base.evolutionId === s.id;

      ctx.fillStyle = isSelected ? "#2a1a3a" : "#1a1a1a";
      ctx.strokeStyle = isSelected ? "#d45aff" : "#fff";
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.fillRect(cx, cy, cardW, cardH);
      ctx.strokeRect(cx, cy, cardW, cardH);

      drawPixelsThumb(s, cx + 20, cy + 16, 160);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 15px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.name, cx + cardW / 2, cy + 196);
      const t1 = types[s.type1];
      ctx.fillStyle = t1.color;
      ctx.fillRect(cx + cardW / 2 - 35, cy + 204, 70, 18);
      ctx.fillStyle = "#000";
      ctx.font = "bold 11px sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(t1.name, cx + cardW / 2, cy + 213);

      buttons.push({
        label: "", x: cx, y: cy, w: cardW, h: cardH, noDraw: true,
        onClick: () => {
          const arr = loadSaves();
          const idx = arr.findIndex((x) => x.id === evolvingId);
          if (idx !== -1) {
            arr[idx].evolutionId = s.id;
            persistSaves(arr);
          }
          scene = "gallery";
        },
      });
    }
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "gallery"; });
  if (base && base.evolutionId != null) {
    addButton("Remover evolução", canvas.width - 220, 20, 200, 44, () => {
      const arr = loadSaves();
      const idx = arr.findIndex((x) => x.id === evolvingId);
      if (idx !== -1) {
        arr[idx].evolutionId = null;
        persistSaves(arr);
      }
    }, "#7a1f1f");
  }
}

function renderLoadPicker() {
  ctx.fillStyle = "#0f141a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("carregar sprite", canvas.width / 2, 50);
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "#888";
  ctx.fillText("clique no createmon andando pra carregar no editor", canvas.width / 2, 74);

  const saves = loadSaves();
  ensureGalleryMotions(saves);
  updateGalleryMotions();

  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "20px sans-serif";
    ctx.fillText("nenhum createmon salvo ainda", canvas.width / 2, canvas.height / 2);
  } else {
    for (const s of saves) {
      const m = galleryMotions.get(s.id);
      drawWanderingSprite(s, m.x, m.y, "#5aa8ff");
      buttons.push({
        label: "", x: m.x - 32, y: m.y - 32, w: 64, h: 64, noDraw: true,
        onClick: () => { loadIntoEditor(s); scene = "create"; loadPickerReturnScene = "create"; },
      });
    }
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = loadPickerReturnScene || "create"; });
}

function renderCreatedex() {
  ctx.fillStyle = "#1a1410";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("createdex", canvas.width / 2, 50);
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "#888";
  ctx.fillText("clique num createmon para ver ou editar o registro", canvas.width / 2, 74);

  const saves = loadSaves();
  const cardW = 160, cardH = 190, gap = 14;
  const perRow = Math.max(1, Math.floor((canvas.width - 80) / (cardW + gap)));
  const gridW = perRow * (cardW + gap) - gap;
  const startX = (canvas.width - gridW) / 2;
  const startY = 110;

  if (saves.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "16px sans-serif";
    ctx.fillText("nenhum createmon salvo ainda", canvas.width / 2, canvas.height / 2);
  }

  for (let i = 0; i < saves.length; i++) {
    const s = saves[i];
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);

    ctx.fillStyle = "#221812";
    ctx.strokeStyle = "#ffb84a";
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeRect(x, y, cardW, cardH);

    const fieldCount = (s.dex && s.dex.length) || 0;
    ctx.fillStyle = "#888";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`#${String(i + 1).padStart(3, "0")}`, x + 8, y + 14);
    ctx.textAlign = "right";
    ctx.fillText(`${fieldCount} campo${fieldCount === 1 ? "" : "s"}`, x + cardW - 8, y + 14);

    drawPixelsThumb(s, x + (cardW - 110) / 2, y + 24, 110);

    ctx.fillStyle = "#fff";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.name, x + cardW / 2, y + 148);
    const t1 = types[s.type1];
    ctx.fillStyle = t1.color;
    ctx.fillRect(x + cardW / 2 - 35, y + 160, 70, 18);
    ctx.fillStyle = "#000";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(t1.name, x + cardW / 2, y + 169);

    buttons.push({
      label: "", x, y, w: cardW, h: cardH, noDraw: true,
      onClick: () => { createdexSelected = s.id; },
    });
  }

  addButton("Voltar", 20, 20, 110, 44, () => { scene = "menu"; createdexSelected = null; });
}

function renderCreatedexEntry() {
  const saves = loadSaves();
  const s = saves.find((x) => x.id === createdexSelected);
  if (!s) { createdexSelected = null; return; }

  ctx.fillStyle = "#1a1410";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const panelW = Math.min(760, canvas.width - 80);
  const panelX = (canvas.width - panelW) / 2;
  const panelY = 90;

  ctx.fillStyle = "#221812";
  ctx.strokeStyle = "#ffb84a";
  ctx.lineWidth = 2;
  ctx.fillRect(panelX, panelY, panelW, canvas.height - panelY - 80);
  ctx.strokeRect(panelX, panelY, panelW, canvas.height - panelY - 80);

  const spriteSize = 140;
  drawPixelsThumb(s, panelX + 24, panelY + 24, spriteSize);

  const infoX = panelX + 24 + spriteSize + 24;
  ctx.fillStyle = "#fff";
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s.name, infoX, panelY + 50);
  const t1 = types[s.type1];
  const t2 = s.type2 != null && s.type2 !== -1 ? types[s.type2] : null;
  ctx.fillStyle = t1.color;
  ctx.fillRect(infoX, panelY + 64, 80, 22);
  ctx.fillStyle = "#000";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t1.name, infoX + 40, panelY + 75);
  if (t2) {
    ctx.fillStyle = t2.color;
    ctx.fillRect(infoX + 88, panelY + 64, 80, 22);
    ctx.fillStyle = "#000";
    ctx.fillText(t2.name, infoX + 128, panelY + 75);
  }
  ctx.fillStyle = "#aaa";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`raridade: ${rarities[s.rarityIdx].name}  ·  vitórias: ${s.wins ?? 0}`, infoX, panelY + 108);

  const dex = s.dex || [];
  const fieldsY = panelY + 24 + spriteSize + 24;
  ctx.fillStyle = "#ffb84a";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("registro", panelX + 24, fieldsY);

  const rowH = 46, rowGap = 6;
  const rowW = panelW - 48;
  for (let i = 0; i < dex.length; i++) {
    const f = dex[i];
    const ry = fieldsY + 14 + i * (rowH + rowGap);
    ctx.fillStyle = "#130d09";
    ctx.strokeStyle = "#6a4a20";
    ctx.lineWidth = 1;
    ctx.fillRect(panelX + 24, ry, rowW, rowH);
    ctx.strokeRect(panelX + 24, ry, rowW, rowH);
    ctx.fillStyle = "#ffb84a";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(f.label, panelX + 36, ry + 18);
    ctx.fillStyle = "#fff";
    ctx.font = "14px sans-serif";
    const maxTextW = rowW - 180;
    let txt = f.value;
    if (ctx.measureText(txt).width > maxTextW) {
      while (txt.length > 1 && ctx.measureText(txt + "…").width > maxTextW) txt = txt.slice(0, -1);
      txt += "…";
    }
    ctx.fillText(txt, panelX + 36, ry + 36);

    addButton("Editar", panelX + 24 + rowW - 160, ry + 6, 70, 34, () => {
      const nv = prompt(`${f.label}:`, f.value);
      if (nv == null) return;
      const arr = loadSaves();
      const idx = arr.findIndex((x) => x.id === s.id);
      if (idx !== -1) {
        arr[idx].dex = arr[idx].dex || [];
        arr[idx].dex[i] = { label: f.label, value: nv.slice(0, 120) };
        persistSaves(arr);
      }
    }, "#5aa8ff", "#000");
    addButton("Apagar", panelX + 24 + rowW - 84, ry + 6, 70, 34, () => {
      if (!confirm(`Apagar "${f.label}"?`)) return;
      const arr = loadSaves();
      const idx = arr.findIndex((x) => x.id === s.id);
      if (idx !== -1 && arr[idx].dex) {
        arr[idx].dex.splice(i, 1);
        persistSaves(arr);
      }
    }, "#7a1f1f");
  }

  if (dex.length === 0) {
    ctx.fillStyle = "#888";
    ctx.font = "13px sans-serif";
    ctx.fillText("nenhum campo ainda — clique em \"Adicionar campo\" pra criar", panelX + 24, fieldsY + 30);
  }

  const addY = fieldsY + 14 + dex.length * (rowH + rowGap) + 8;
  const maxY = panelY + (canvas.height - panelY - 80) - 60;
  const finalAddY = Math.min(addY, maxY);
  addButton("+ Adicionar campo", panelX + 24, finalAddY, 220, 40, () => {
    const label = prompt("Nome do campo (ex: Altura, Habitat):", "");
    if (!label || !label.trim()) return;
    const value = prompt(`${label.trim()}:`, "");
    if (value == null) return;
    const arr = loadSaves();
    const idx = arr.findIndex((x) => x.id === s.id);
    if (idx !== -1) {
      arr[idx].dex = arr[idx].dex || [];
      arr[idx].dex.push({ label: label.trim().slice(0, 32), value: value.slice(0, 120) });
      persistSaves(arr);
    }
  }, "#4acb63");

  addButton("Voltar", 20, 20, 110, 44, () => { createdexSelected = null; });
  ctx.fillStyle = "#888";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("← → pra alternar entre createmons", canvas.width - 20, 40);
}

function loop() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  tickRewards();
  updateCamera();
  if (battleMusic) {
    let allowed;
    if (battleMusic.openingPreview) allowed = "opening";
    else if (battleMusic.preview) allowed = "audios";
    else allowed = "battle";
    if (scene !== allowed) stopBattleMusic();
  }
  if (cutsceneMusic) {
    const allowed = cutsceneMusic.preview ? "audios" : "cutscene";
    if (scene !== allowed) stopCutsceneMusic();
  }
  if (scene === "menu" || scene === "profiles") {
    if (!menuMusic) startMenuMusic();
  } else if (menuMusic) {
    stopMenuMusic();
  }
  buttons = [];
  gridRect = null;
  if (scene === "profiles") renderProfiles();
  else if (scene === "menu") renderMenu();
  else if (scene === "create") renderCreate();
  else if (scene === "move-editor") renderMoveEditor();
  else if (scene === "play") renderPlay();
  else if (scene === "battle") renderBattle();
  else if (scene === "shop") renderShop();
  else if (scene === "dlc") renderDLC();
  else if (scene === "arena-picker") renderArenaPicker();
  else if (scene === "story") renderStory();
  else if (scene === "cutscene") renderCutscene();
  else if (scene === "story-boss-picker") renderStoryBossPicker();
  else if (scene === "boss-gallery") renderBossGallery();
  else if (scene === "survival-picker") renderSurvivalPicker();
  else if (scene === "custom-bosses") renderCustomBosses();
  else if (scene === "custom-boss-picker") renderCustomBossPicker();
  else if (scene === "caio-quiz") renderCaioQuiz();
  else if (scene === "vip-dlcs") renderVipDlcs();
  else if (scene === "vip-dlc-store") renderVipDlcStore();
  else if (scene === "vip-item-store") renderVipItemStore();
  else if (scene === "opening") renderOpening();
  else if (scene === "cutscene-gallery") renderCutsceneGallery();
  else if (scene === "gallery") {
    renderGallery();
    if (recordingUI) { buttons = []; renderRecordingModal(); }
  }
  else if (scene === "evolution-picker") renderEvolutionPicker();
  else if (scene === "fusion-animation") renderFusionAnimation();
  else if (scene === "fusion-result") renderFusionResult();
  else if (scene === "audios") {
    renderAudios();
    if (recordingUI) { buttons = []; renderRecordingModal(); }
  }
  else if (scene === "createdex") {
    if (createdexSelected != null) renderCreatedexEntry();
    else renderCreatedex();
  }
  else if (scene === "load-picker") renderLoadPicker();
  buttons.forEach(drawButton);
  requestAnimationFrame(loop);
}
(function bootProfiles() {
  let profs = loadProfiles();
  const hasLegacy = localStorage.getItem(SAVES_BASE) != null
    || localStorage.getItem(COINS_BASE) != null
    || localStorage.getItem(AUDIO_BASE) != null;
  if (profs.length === 0 && hasLegacy) {
    const id = createProfile("Padrão");
    migrateLegacyToProfile(id);
    profs = loadProfiles();
  }
  const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
  let alreadyShown = false;
  try { alreadyShown = !!sessionStorage.getItem("monster-creator:openingShown"); } catch {}
  if (alreadyShown) {
    if (saved && profs.some((p) => p.id === saved)) {
      activateProfile(saved);
      scene = "menu";
    } else {
      scene = "profiles";
    }
  } else {
    setActiveProfile(null);
    postOpeningScene = "profiles";
    scene = "opening";
  }
})();
loop();
