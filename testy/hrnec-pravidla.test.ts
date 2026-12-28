// Testy pravidel Hrnce. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HODNOTY, KoloHrnce, ZELENINOVA_POLEVKA, dalsiNaPas, intervalPasu, rychlostPasu,
} from "../src/hrnec/pravidla.ts";

test("správná surovina přidá body a ubere z receptu", () => {
  const kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
  assert.equal(kolo.vhod("rajce", false), "spravne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.zbyva("rajce"), 3);
});

test("chyba stojí život a ukončí kombo; tři chyby = prohra", () => {
  const kolo = new KoloHrnce({ rajce: 5 });
  kolo.vhod("rajce", false);
  kolo.vhod("rajce", false);
  assert.equal(kolo.kombo, 2);
  assert.equal(kolo.vhod("jahoda", false), "nepatri");
  assert.equal(kolo.kombo, 0);
  assert.equal(kolo.zivoty, 2);
  kolo.vhod("rajce", true);   // zkažené
  kolo.chyba("prekypelo");
  assert.equal(kolo.prohra, true);
});

test("od třetí správné v řadě je bonus za kombo", () => {
  const kolo = new KoloHrnce({ rajce: 5 });
  for (let i = 0; i < 3; i++) kolo.vhod("rajce", false);
  assert.equal(kolo.body, 3 * HODNOTY.bodySpravne + HODNOTY.bonusKombo);
});

test("surovina navíc je chyba", () => {
  const kolo = new KoloHrnce({ rajce: 1 });
  kolo.vhod("rajce", false);
  assert.equal(kolo.vhod("rajce", false), "uzDost");
  assert.equal(kolo.chyby, 1);
});

test("hvězdy: bez chyby a s časem 3, jedna chyba 2, nedovařeno 0", () => {
  const kolo = new KoloHrnce({ rajce: 1 });
  assert.equal(kolo.hvezdy(60), 0);
  kolo.vhod("rajce", false);
  assert.equal(kolo.hvezdy(30), 3);
  assert.equal(kolo.hvezdy(5), 2);
  kolo.chyba("prekypelo");
  kolo.chyba("prekypelo");
  assert.equal(kolo.hvezdy(30), 1);
});

test("pás během kola zrychluje a suroviny jezdí častěji", () => {
  assert.equal(rychlostPasu(0), HODNOTY.pas.rychlost.od);
  assert.equal(rychlostPasu(HODNOTY.delkaKola), HODNOTY.pas.rychlost.do);
  assert.ok(intervalPasu(60) < intervalPasu(10));
  // v polovině kola je přidaná jen čtvrtina zrychlení – zbytek přijde ke konci
  const { od, do: max } = HODNOTY.pas.rychlost;
  assert.equal(rychlostPasu(HODNOTY.delkaKola / 2), od + (max - od) * 0.25);
});

test("na konci víme, jakou chybu hráč dělal nejčastěji", () => {
  const kolo = new KoloHrnce({ rajce: 2 });
  assert.equal(kolo.nejcastejsiChyba(), null);
  kolo.vhod("rajce", true);
  kolo.vhod("rajce", true);
  kolo.chyba("prekypelo");
  assert.equal(kolo.nejcastejsiChyba(), "zkazene");
  assert.deepEqual(kolo.chybyPodleDruhu, { uzDost: 0, nepatri: 0, zkazene: 2, prekypelo: 1 });
});

test("na začátku se nic nekazí, později může", () => {
  const kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
  const vzdyNula = () => 0;   // „nejnešťastnější“ náhoda
  assert.equal(dalsiNaPas(kolo, 0, vzdyNula).zkaziSeZa, null);
  assert.equal(dalsiNaPas(kolo, HODNOTY.kazeniOdSekundy, vzdyNula).zkaziSeZa, HODNOTY.zkaziSeZa.od);
});

test("simulace: hráč, který ťuká naslepo, prohraje", () => {
  // naslepo = hodí do hrnce všechno, co přijede
  let vyhry = 0;
  for (let hra = 0; hra < 200; hra++) {
    const kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
    for (let s = 0; s < 60 && !kolo.prohra && !kolo.hotovo; s++) {
      const { surovina, zkaziSeZa } = dalsiNaPas(kolo, s);
      kolo.vhod(surovina, zkaziSeZa !== null && zkaziSeZa < 2000);
    }
    if (kolo.hotovo && !kolo.prohra) vyhry++;
  }
  assert.ok(vyhry < 20, `naslepo vyhrál ${vyhry} z 200 her – hra je moc lehká`);
});
