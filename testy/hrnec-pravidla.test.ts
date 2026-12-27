// Testy pravidel Hrnce. Spuštění: docker compose exec hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { HODNOTY, KoloHrnce, ZELENINOVA_POLEVKA, dalsiNaPolici } from "../src/hrnec/pravidla.ts";

test("správná surovina přidá body a ubere z receptu", () => {
  const kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
  assert.equal(kolo.vhod("rajce", false), "spravne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.zbyva("rajce"), 2);
});

test("surovina navíc, chyták i zkažená se počítají jako chyba", () => {
  const kolo = new KoloHrnce({ rajce: 1 });
  kolo.vhod("rajce", false);
  assert.equal(kolo.vhod("rajce", false), "uzDost");
  assert.equal(kolo.vhod("jahoda", false), "nepatri");
  assert.equal(kolo.vhod("rajce", true), "zkazene");
  assert.equal(kolo.chyby, 3);
});

test("dovařená polévka bez chyb a s časem = 3 hvězdy", () => {
  const kolo = new KoloHrnce({ rajce: 1, mrkev: 1 });
  kolo.vhod("rajce", false);
  kolo.vhod("mrkev", false);
  assert.equal(kolo.hotovo, true);
  assert.equal(kolo.hvezdy(30), 3);
  assert.equal(kolo.hvezdy(5), 2);   // pomalu = jen 2
});

test("nedovařená polévka = 0 hvězd", () => {
  const kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
  assert.equal(kolo.hvezdy(60), 0);
});

test("v prvních sekundách se zkažené suroviny neobjeví", () => {
  const kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
  const vzdyNula = () => 0;   // „nejnešťastnější“ náhoda: vždy by padla zkažená
  assert.equal(dalsiNaPolici(kolo, 0, vzdyNula).zkazena, false);
  assert.equal(dalsiNaPolici(kolo, HODNOTY.pastiOdSekundy, vzdyNula).zkazena, true);
});
