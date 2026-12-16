// Checks the Bryn Mawr map and loot without a browser. Run from /server: bun mayhem-check.ts
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { TeamMode, ObjectCategory } from "@common/constants";
import { Buildings } from "@common/definitions/buildings";
import { Guns } from "@common/definitions/items/guns";
import { Melees } from "@common/definitions/items/melees";
import { DefinitionType } from "@common/utils/objectDefinitions";
import { Loots } from "@common/definitions/loots";
import { Game } from "./src/game";
import { LootTables } from "./src/data/lootTables";
import { getLootFromTable } from "./src/utils/lootHelpers";

(process as any).send ??= () => true;
const problems = new Set<string>();
const gear = new Set(["spray_bottle", "hair_dryer", "water_blaster", "foam_cannon", "pressure_washer", "clippers", "hand_mirror", "barber_pole"]);

// 1. No real weapon can drop from any table
const dropped = new Map<string, number>();
for (const table of Object.keys(LootTables.mayhem)) for (let i = 0; i < 400; i++) for (const { idString } of getLootFromTable("mayhem", table)) {
    const def = Loots.fromString(idString);
    if ((def.defType === DefinitionType.Gun || def.defType === DefinitionType.Melee) && !gear.has(idString)) problems.add(`real weapon ${idString} in ${table}`);
    if (def.defType === DefinitionType.Ammo && idString !== "water") problems.add(`real ammo ${idString} in ${table}`);
    if (def.defType === DefinitionType.Throwable && !["confetti_grenade", "smoke_grenade"].includes(idString)) problems.add(`throwable ${idString} in ${table}`);
    if (def.defType === DefinitionType.Gun) dropped.set(idString, (dropped.get(idString) ?? 0) + 1);
}

// 2. Repeated map generation: nothing overlaps
let snapshot: unknown;
const counts: number[] = [];
for (let n = 0; n < 25; n++) {
    const game = new Game(n, TeamMode.Solo, "bryn_mawr") as any;
    const buildings = [...game.grid.pool.getCategory(ObjectCategory.Building)] as any[];
    const solid = buildings.filter(b => !/ave|street|rail/.test(b.definition.idString) && b.layer === 0);
    const strips = buildings.filter(b => /ave|street|rail/.test(b.definition.idString));
    const box = (b: any) => b.definition.spawnHitbox.transform(b.position, 1, b.orientation);
    for (let i = 0; i < solid.length; i++) {
        for (const s of strips) if ((solid[i].definition.ceilingHitbox ?? solid[i].definition.spawnHitbox).transform(solid[i].position, 1, solid[i].orientation).collidesWith(box(s))) problems.add(`${solid[i].definition.idString}@${solid[i].position.x},${solid[i].position.y} on ${s.definition.idString}`);
        for (let j = i + 1; j < solid.length; j++) if (box(solid[i]).collidesWith(box(solid[j]))) problems.add(`overlap ${solid[i].definition.idString}@${solid[i].position.x},${solid[i].position.y} / ${solid[j].definition.idString}@${solid[j].position.x},${solid[j].position.y}`);
    }
    const obstacles = [...game.grid.pool.getCategory(ObjectCategory.Obstacle)] as any[];
    const loot = [...game.grid.pool.getCategory(ObjectCategory.Loot)] as any[];
    counts.push(loot.length);
    // furniture must not sit inside a shop's walls
    for (const b of solid.filter(b => b.definition.idString.startsWith("mayhem"))) for (const o of obstacles) {
        if (o.definition.isDoor || !b.hitbox) continue;
        if (o.hitbox.collidesWith(b.hitbox)) problems.add(`${o.definition.idString} in wall of ${b.definition.idString}`);
    }
    for (let i = 0; i < obstacles.length; i++) for (let j = i + 1; j < obstacles.length; j++) {
        const [a, b] = [obstacles[i], obstacles[j]];
        if (a.parentBuilding && a.parentBuilding === b.parentBuilding && a.parentBuilding.definition.idString.startsWith("mayhem") && a.hitbox.collidesWith(b.hitbox)) problems.add(`${a.definition.idString}/${b.definition.idString} overlap in ${a.parentBuilding.definition.idString}`);
    }
    snapshot = {
        buildings: buildings.map(b => ({ id: b.definition.idString, x: b.position.x, y: b.position.y, o: b.orientation, layer: b.layer, def: { graphics: b.definition.graphics, ground: b.definition.groundGraphics, ceiling: b.definition.ceilingImages, floor: b.definition.floorImages } })),
        obstacles: obstacles.map(o => ({ id: o.definition.idString, x: o.position.x, y: o.position.y, r: o.rotation, s: o.scale, layer: o.layer, base: o.definition.frames?.base, wall: o.definition.wall, door: o.definition.isDoor, hb: o.hitbox })),
        loot: loot.map(l => ({ id: l.definition.idString, x: l.position.x, y: l.position.y }))
    };
    game.setGameData?.({ stopped: true }); game.stopped = true;
}
if (process.env.MAP_JSON) writeFileSync(process.env.MAP_JSON, JSON.stringify(snapshot));

// 3. Art and sound files exist
const P = "../client/public/";
for (const id of gear) {
    const gun = Guns.hasString(id);
    const files = [`img/game/weapons/${id}.svg`, `img/killfeed/${id}_killfeed.svg`];
    if (gun) files.push(`img/game/weapons/${id}_world.svg`, ...["fire", "reload", "switch"].map(s => `audio/game/shared/weapons/${id}_${s}.mp3`));
    else if (!Melees.hasString(id)) problems.add(`missing def ${id}`);
    for (const f of files) if (!existsSync(P + f)) problems.add(`missing ${f}`);
}
const frames = new Set<string>();
const walk = (p: string): void => { if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(`${p}/${f}`); else frames.add(p.slice(p.lastIndexOf("/") + 1, -4)); };
for (const m of ["shared", "normal"]) for (const line of readFileSync(`${P}img/game/manifests/${m}.txt`, "utf8").split("\n")) if (line.trim() && !line.startsWith("#")) { if (!existsSync(`../client/${line.trim()}`)) { problems.add(`manifest path ${line}`); continue; } walk(`../client/${line.trim()}`); }
for (const b of (snapshot as any).buildings) for (const i of [...(b.def.ceiling ?? []), ...(b.def.floor ?? [])]) if (!frames.has(i.key)) problems.add(`no art ${i.key}`);
for (const o of (snapshot as any).obstacles) if (!o.wall && ![...frames].some(f => f.startsWith(o.base ?? o.id))) problems.add(`no art for obstacle ${o.id}`);
console.log("loot piles", Math.min(...counts), "-", Math.max(...counts), "| drops", Object.fromEntries(dropped), "| buildings", Buildings.definitions.length);
console.log(problems.size ? [...problems].join("\n") : "ALL CHECKS PASSED");
process.exit(problems.size ? 1 : 0);
