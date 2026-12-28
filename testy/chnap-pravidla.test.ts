// Testy pravidel minihry Chňap!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HODNOTY, KoloChnap, OVOCNY_SALAT, dalsiHod, hody, intervalHodu, posunLet, rychlostLetu,
} from "../src/chnap/pravidla.ts";

test("chycená surovina z receptu přidá body a ubere z receptu", () => {
  const kolo = new KoloChnap(OVOCNY_SALAT);
  assert.equal(kolo.chyt("jahoda", false), "spravne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.zbyva("jahoda"), (OVOCNY_SALAT.jahoda ?? 0) - 1);
});

test("chytit zkaženou, nepatřící nebo surovinu navíc je chyba", () => {
  const kolo = new KoloChnap({ jahoda: 1 });
  assert.equal(kolo.chyt("jahoda", true), "zkazene");
  assert.equal(kolo.chyt("mrkev", false), "nepatri");
  kolo.chyt("jahoda", false);
  assert.equal(kolo.chyt("jahoda", false), "uzDost");
  assert.equal(kolo.chyby, 3);
  assert.equal(kolo.prohra, true);
});

test("na zem smí spadnout jen to, co recept nepotřebuje", () => {
  const kolo = new KoloChnap({ jahoda: 1 });
  assert.equal(kolo.spadla("mrkev", false), false);   // nepatří – v pořádku
  assert.equal(kolo.spadla("jahoda", true), false);   // zkažená – v pořádku
  assert.equal(kolo.spadla("jahoda", false), true);   // potřebná – chyba
  assert.equal(kolo.chybyPodleDruhu.spadlo, 1);
  kolo.chyt("jahoda", false);
  assert.equal(kolo.spadla("jahoda", false), false);  // už je jí dost – v pořádku
});

test("od třetí chycené v řadě je bonus za kombo, chyba kombo ukončí", () => {
  const kolo = new KoloChnap({ jahoda: 5 });
  for (let i = 0; i < 3; i++) kolo.chyt("jahoda", false);
  assert.equal(kolo.body, 3 * HODNOTY.bodySpravne + HODNOTY.bonusKombo);
  kolo.spadla("jahoda", false);
  assert.equal(kolo.kombo, 0);
});

test("hvězdy: bez chyby a s časem 3, jedna chyba 2, nedokončeno 0", () => {
  const kolo = new KoloChnap({ jahoda: 1 });
  assert.equal(kolo.hvezdy(40), 0);
  kolo.chyt("jahoda", false);
  assert.equal(kolo.hvezdy(30), 3);
  assert.equal(kolo.hvezdy(5), 2);
});

test("během kola Tečka hází častěji a rychleji, později i dvě naráz", () => {
  assert.ok(intervalHodu(50) < intervalHodu(5));
  assert.equal(rychlostLetu(0), HODNOTY.rychlost.od);
  assert.equal(rychlostLetu(HODNOTY.delkaKola), HODNOTY.rychlost.do);
  const kolo = new KoloChnap(OVOCNY_SALAT);
  const vzdyNula = () => 0;
  assert.equal(hody(kolo, HODNOTY.dvojhodOdSekundy - 1, "obe", vzdyNula).length, 1);
  assert.equal(hody(kolo, HODNOTY.dvojhodOdSekundy, "obe", vzdyNula).length, 2);
});

test("dvě suroviny po sobě: druhá vyletí později a jinam", () => {
  const kolo = new KoloChnap(OVOCNY_SALAT);
  const { rozestupDvojhodu } = HODNOTY.let;
  for (const smer of ["obe", "doprava"] as const) {
    for (let i = 0; i < 300; i++) {
      const dvojice = hody(kolo, HODNOTY.delkaKola, smer);
      if (dvojice.length < 2) continue;
      const [a, b] = dvojice;
      // − 1e-9: desetinná čísla počítač zaokrouhluje (150 může vyjít jako 149,9999999)
      assert.ok(Math.abs(a.vx - b.vx) >= rozestupDvojhodu - 1e-9, `${smer}: moc u sebe (${a.vx} a ${b.vx})`);
      assert.equal(a.zpozdeniMs, 0);
      assert.equal(b.zpozdeniMs, HODNOTY.zpozdeniDruhe, `${smer}: druhá musí vyletět později`);
      if (smer === "doprava") assert.ok(a.vx > 0 && b.vx > 0, "z rohu má všechno letět doprava");
    }
  }
});

test("prstem je hra rychlejší než myší", () => {
  assert.ok(intervalHodu(30, true) < intervalHodu(30, false));
  assert.ok(rychlostLetu(30, true) > rychlostLetu(30, false));
});

test("na začátku se nic nekazí, později může", () => {
  const kolo = new KoloChnap(OVOCNY_SALAT);
  const vzdyNula = () => 0;
  assert.equal(dalsiHod(kolo, 0, "obe", vzdyNula).zkazena, false);
  assert.equal(dalsiHod(kolo, HODNOTY.kazeniOdSekundy, "obe", vzdyNula).zkazena, true);
});

test("vyhozená surovina vyletí nahoru, ale ne přes recept, a spadne zpátky", () => {
  // nejvyšší možný hod: výška vrcholu = v² / (2g)
  const { nahoru, gravitace } = HODNOTY.let;
  const nejvys = nahoru.do ** 2 / (2 * gravitace);
  assert.ok(nejvys < 500, `vyletí ${Math.round(nejvys)} px – zakryla by recept`);

  const polozka = { x: 360, y: 800, vx: 0, vy: -nahoru.od };
  for (let i = 0; i < 120; i++) posunLet(polozka, 1 / 60);   // 2 s po 1/60 s
  assert.ok(polozka.y > 800, "po dvou sekundách už je zase dole");
});

test("simulace: hráč, který chytá všechno naslepo, prohraje", () => {
  let vyhry = 0;
  for (let hra = 0; hra < 200; hra++) {
    const kolo = new KoloChnap(OVOCNY_SALAT);
    for (let s = 0; s < HODNOTY.delkaKola && !kolo.prohra && !kolo.hotovo; s++) {
      const { surovina, zkazena } = dalsiHod(kolo, s);
      kolo.chyt(surovina, zkazena);
    }
    if (kolo.hotovo && !kolo.prohra) vyhry++;
  }
  assert.ok(vyhry < 20, `naslepo vyhrál ${vyhry} z 200 her – hra je moc lehká`);
});

test("simulace: hráč, který nechytá nic, prohraje (potřebné suroviny spadnou)", () => {
  const kolo = new KoloChnap(OVOCNY_SALAT);
  for (let s = 0; s < HODNOTY.delkaKola && !kolo.prohra; s++) {
    const { surovina, zkazena } = dalsiHod(kolo, s);
    kolo.spadla(surovina, zkazena);
  }
  assert.equal(kolo.prohra, true);
});
