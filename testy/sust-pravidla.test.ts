// Testy pravidel minihry Šust!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHODY, HODNOTY, KoloSust } from "../src/sust/pravidla.ts";

const VZDY = () => 0;          // náhoda „ano“ (žízeň i slimák přijdou hned na začátku rozsahu)
const NIKDY = () => 0.99;      // náhoda „ne“

test("hra má tři chody, celkem aspoň 2,5 minuty", () => {
  assert.equal(CHODY.length, 3);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
});

test("v jaru nejsou slimáci, v dalších chodech ano", () => {
  assert.equal(CHODY[0].slimak, null);
  assert.ok(CHODY[1].slimak && CHODY[2].slimak);
});

test("zasadí se plodina, které chybí nejvíc; když už roste všechno, nic", () => {
  const kolo = new KoloSust();
  for (let i = 0; i < 6; i++) assert.equal(kolo.tukni(i, NIKDY), "zasazeno");
  const zasazene = kolo.zahony.map((z) => z.plodina);
  assert.equal(zasazene.filter((p) => p === "mrkev").length, 3);
  assert.equal(zasazene.filter((p) => p === "listy").length, 3);
  // druhé kolo ťuknutí na rostoucí rostlinky nic neudělá
  assert.equal(kolo.tukni(0), "roste");
});

test("když je všechno zasazené, prázdný záhonek řekne dost", () => {
  const kolo = new KoloSust();
  kolo.zahony.length = 7;
  kolo.zahony[6] = { ...kolo.zahony[0] };
  for (let i = 0; i < 6; i++) kolo.tukni(i, NIKDY);
  assert.equal(kolo.tukni(6, NIKDY), "dost");
});

test("rostlinka doroste, zraje, dá se sklidit", () => {
  const kolo = new KoloSust();
  kolo.tukni(0, NIKDY);
  const udalosti = kolo.obnov(CHODY[0].rust);
  assert.deepEqual(udalosti, [{ zahon: 0, co: "zrale" }]);
  assert.equal(kolo.tukni(0), "sklizeno");
  assert.equal(kolo.mame("mrkev"), 1);
  assert.equal(kolo.body, HODNOTY.bodySklizeno);
  assert.equal(kolo.zahony[0].stav, "prazdny");
});

test("nesklizená úroda shnije", () => {
  const kolo = new KoloSust();
  kolo.tukni(0, NIKDY);
  kolo.obnov(CHODY[0].rust);
  const udalosti = kolo.obnov(CHODY[0].zrale);
  assert.equal(udalosti[0].co, "shnilo");
  assert.equal(kolo.zahony[0].stav, "prazdny");
  assert.equal(kolo.chybyPodleDruhu.shnilo, 1);
});

test("žíznící rostlinka neroste; zalitá roste dál, nezalitá uvadne", () => {
  const kolo = new KoloSust();
  kolo.tukni(0, VZDY);
  kolo.tukni(1, VZDY);
  const kdy = CHODY[0].rust * HODNOTY.kdyZizen.od;
  assert.deepEqual(kolo.obnov(kdy).map((u) => u.co), ["zizen", "zizen"]);
  const narostlo = kolo.zahony[0].narostlo;
  kolo.obnov(1000);
  assert.equal(kolo.zahony[0].narostlo, narostlo);
  assert.equal(kolo.tukni(0), "zalito");
  assert.equal(kolo.body, HODNOTY.bodyPece);
  const udalosti = kolo.obnov(CHODY[0].zizen);
  assert.ok(udalosti.some((u) => u.zahon === 1 && u.co === "uvadlo"));
  assert.notEqual(kolo.zahony[0].stav, "prazdny");       // zalitá mezitím klidně dozraje
  assert.equal(kolo.zahony[1].stav, "prazdny");
});

test("slimák rostlinku sní, když ho nikdo neodežene", () => {
  const kolo = new KoloSust();
  kolo.dalsiChod();
  kolo.tukni(0, VZDY);
  kolo.tukni(0);                                      // zalít, ať je jen slimák
  kolo.obnov(CHODY[1].rust * HODNOTY.kdyZizen.od);   // žízeň
  kolo.tukni(0);
  const slimak = kolo.obnov(CHODY[1].rust);
  assert.equal(slimak[0].co, "slimak");
  assert.equal(kolo.obnov(CHODY[1].slimak!)[0].co, "snedeno");
  assert.equal(kolo.chybyPodleDruhu.snedeno, 1);
});

test("odehnaný slimák je pryč a rostlinka roste dál", () => {
  const kolo = new KoloSust();
  kolo.dalsiChod();
  kolo.tukni(0, () => 0.3);     // 0,3 < šance na žízeň i slimáka, žízeň a slimák v rozsahu
  let udalosti = kolo.obnov(CHODY[1].rust);
  assert.equal(udalosti[0].co, "zizen");
  kolo.tukni(0);
  udalosti = kolo.obnov(CHODY[1].rust);
  assert.equal(udalosti[0].co, "slimak");
  assert.equal(kolo.tukni(0), "odehnano");
  assert.equal(kolo.obnov(CHODY[1].rust)[0].co, "zrale");
});

test("chod je hotový po celé sklizni; další chod začíná s prázdnými záhonky", () => {
  const kolo = new KoloSust();
  for (let kolikrat = 0; kolikrat < 2; kolikrat++) {
    for (let i = 0; i < 6; i++) kolo.tukni(i, NIKDY);
    kolo.obnov(CHODY[0].rust);
    for (let i = 0; i < 6; i++) kolo.tukni(i);
  }
  assert.ok(kolo.hotovo);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.chod.nazev, "leto");
  assert.ok(kolo.zahony.every((z) => z.stav === "prazdny"));
  assert.ok(!kolo.hotovo);
});

test("v prvních dvou chodech je vody dost, v suchu má konev jen pár zalití", () => {
  assert.equal(CHODY[0].konev, null);
  assert.equal(CHODY[1].konev, null);
  assert.ok(CHODY[2].konev! > 0 && CHODY[2].natoceni > 0);
  const kolo = new KoloSust();
  assert.equal(kolo.natocVodu(), false);       // bez konve se nic nenatáčí
});

test("v suchu dojde voda; po natočení u studny se dá zase zalévat", () => {
  const kolo = new KoloSust();
  kolo.dalsiChod(); kolo.dalsiChod();
  const konev = CHODY[2].konev!;
  assert.equal(kolo.voda, konev);
  assert.equal(kolo.natocVodu(), false);       // plná konev se nenatáčí
  for (let i = 0; i < 6; i++) kolo.tukni(i, VZDY);
  kolo.obnov(CHODY[2].rust * HODNOTY.kdyZizen.od);
  assert.ok(kolo.zahony.every((z) => z.zizni));
  for (let i = 0; i < konev; i++) assert.equal(kolo.tukni(i), "zalito");
  assert.equal(kolo.voda, 0);
  assert.equal(kolo.tukni(konev), "nemasVodu");
  assert.ok(kolo.zahony[konev].zizni);
  assert.equal(kolo.natocVodu(), true);
  assert.equal(kolo.natocVodu(), false);       // už se natáčí
  assert.equal(kolo.obnovStudnu(CHODY[2].natoceni / 2), false);
  assert.equal(kolo.tukni(konev), "nemasVodu");  // během natáčení se nezalévá
  assert.equal(kolo.obnovStudnu(CHODY[2].natoceni / 2), true);
  assert.equal(kolo.voda, konev);
  assert.equal(kolo.tukni(konev), "zalito");
  assert.equal(kolo.voda, konev - 1);
});

test("zlatá úroda dá bonus", () => {
  const kolo = new KoloSust();
  kolo.dalsiChod(); kolo.dalsiChod();
  kolo.tukni(0, () => 0.05);
  assert.ok(kolo.zahony[0].zlata);
  kolo.zahony[0].zizenV = null;
  kolo.zahony[0].slimakV = null;
  kolo.obnov(CHODY[2].rust);
  kolo.tukni(0);
  assert.equal(kolo.body, HODNOTY.bodySklizeno + HODNOTY.bonusZlata);
});
