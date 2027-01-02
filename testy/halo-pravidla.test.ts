// Testy pravidel minihry Haló!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { castJidla } from "../src/krup/pravidla.ts";
import { CHODY, HODNOTY, KoloHalo, maNavic, novaObjednavka, pocetKousku, prubeh, sedi } from "../src/halo/pravidla.ts";

const PRVNI = () => 0;          // náhoda vždy vybere první možnost

test("hra má tři chody, celkem aspoň 2,5 minuty, na regálu vždy šest jídel", () => {
  assert.equal(CHODY.length, 3);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
  for (const chod of CHODY) assert.equal(chod.regal.length, 6);
});

test("v přáních jsou na regálu všechny tři druhy jídla", () => {
  const druhy = new Set(CHODY[2].regal.map(castJidla));
  assert.equal(druhy.size, 3);
});

test("objednávky jsou jen z regálu, mají správný počet kousků a vejdou se na podnos", () => {
  for (const chod of CHODY) {
    for (let i = 0; i < 200; i++) {
      const objednavka = novaObjednavka(chod);
      const kusu = pocetKousku(objednavka);
      assert.ok(kusu >= chod.polozek.od && kusu <= chod.polozek.do && kusu <= HODNOTY.podnos);
      if (objednavka.druh === "jidla") {
        for (const [jidlo, n] of Object.entries(objednavka.jidla)) {
          assert.ok(chod.regal.includes(jidlo as never));
          assert.ok(n! <= HODNOTY.stejnychNejvic);
        }
      } else {
        assert.equal(chod.druh, "prani");
      }
    }
  }
});

test("podnos sedí bez ohledu na pořadí; navíc nebo míň nesedí", () => {
  const objednavka = { druh: "jidla" as const, jidla: { vejce: 1, chleba: 1 } };
  assert.ok(sedi(objednavka, ["chleba", "vejce"]));
  assert.ok(!sedi(objednavka, ["chleba"]));
  assert.ok(!sedi(objednavka, ["chleba", "vejce", "syr"]));
  assert.ok(!sedi(objednavka, ["chleba", "chleba"]));
});

test("průběh ukazuje, co už je na podnosu; navíc se pozná", () => {
  const objednavka = { druh: "jidla" as const, jidla: { vejce: 2, chleba: 1 } };
  assert.deepEqual(prubeh(objednavka, ["vejce", "syr"]), [{ klic: "vejce", chce: 2, ma: 1 }, { klic: "chleba", chce: 1, ma: 0 }]);
  assert.ok(maNavic(objednavka, ["vejce", "syr"]));
  assert.ok(!maNavic(objednavka, ["vejce", "vejce"]));
  assert.ok(maNavic(objednavka, ["chleba", "chleba"]));
  const prani = { druh: "casti" as const, casti: { bilkovina: 1 } };
  assert.deepEqual(prubeh(prani, ["ryba"]), [{ klic: "bilkovina", chce: 1, ma: 1 }]);
});

test("přání sedí s jakýmkoli jídlem správného druhu", () => {
  const prani = { druh: "casti" as const, casti: { zelenina: 1, bilkovina: 1 } };
  assert.ok(sedi(prani, ["jahoda", "ryba"]));
  assert.ok(sedi(prani, ["vejce", "brokolice"]));
  assert.ok(!sedi(prani, ["ryze", "ryba"]));
});

test("první zákazník přijde hned, další až po chvíli", () => {
  const kolo = new KoloHalo();
  assert.deepEqual(kolo.obnov(0, PRVNI), [{ misto: 0, co: "prisel" }]);
  assert.deepEqual(kolo.obnov(CHODY[0].prichod - 1, PRVNI), []);
  assert.equal(kolo.obnov(1, PRVNI)[0].co, "prisel");
  assert.equal(kolo.cekajici, 2);
});

test("podnos má místo jen na čtyři kousky a dá se vysypat", () => {
  const kolo = new KoloHalo();
  for (let i = 0; i < HODNOTY.podnos; i++) assert.equal(kolo.pridej(i), "pridano");
  assert.equal(kolo.pridej(0), "plno");
  assert.ok(kolo.vysyp());
  assert.ok(!kolo.vysyp());
});

test("správný podnos = body a zákazník odejde spokojený", () => {
  const kolo = new KoloHalo();
  kolo.obnov(0, PRVNI);
  kolo.mista[0]!.objednavka = { druh: "jidla", jidla: { vejce: 1 } };
  assert.equal(kolo.obsluz(1), "nikdo");
  assert.equal(kolo.obsluz(0), "prazdnyPodnos");
  kolo.pridej(CHODY[0].regal.indexOf("vejce"));
  assert.equal(kolo.obsluz(0), "obslouzeno");
  assert.equal(kolo.body, HODNOTY.bodyZaObsluhu + HODNOTY.bonusZaTrpelivost);
  assert.equal(kolo.obslouzeno, 1);
  assert.equal(kolo.mista[0], null);
  assert.equal(kolo.podnos.length, 0);
});

test("špatný podnos ubere trpělivost, zákazník zůstane; komu dojde, odejde", () => {
  const kolo = new KoloHalo();
  kolo.obnov(0, PRVNI);
  kolo.mista[0]!.objednavka = { druh: "jidla", jidla: { vejce: 1 } };
  kolo.pridej(CHODY[0].regal.indexOf("syr"));
  assert.equal(kolo.obsluz(0), "spatne");
  assert.equal(kolo.chybyPodleDruhu.spatne, 1);
  assert.ok(kolo.mista[0]);
  assert.ok(kolo.podilTrpelivosti(0) < 1 - HODNOTY.srazkaZaChybu + 0.01);
  const udalosti = kolo.obnov(CHODY[0].trpelivost, PRVNI);
  assert.ok(udalosti.some((u) => u.misto === 0 && u.co === "odesel"));
  assert.equal(kolo.chybyPodleDruhu.odesel, 1);
  assert.equal(kolo.chyby, 2);
});

test("nepřijde víc zákazníků, než kolik jich chod potřebuje", () => {
  const malo = [{ ...CHODY[0], cil: 2 }];
  const kolo = new KoloHalo(malo);
  for (let i = 0; i < 5; i++) kolo.obnov(CHODY[0].prichod, PRVNI);
  assert.equal(kolo.cekajici, 2);
});

test("chod je hotový po obsloužení všech; další chod začíná s prázdným pultem", () => {
  const kolo = new KoloHalo();
  while (!kolo.hotovo) {
    kolo.obnov(CHODY[0].prichod, PRVNI);
    const misto = kolo.mista.findIndex((z) => z !== null);
    const z = kolo.mista[misto]!;
    if (z.objednavka.druh !== "jidla") throw new Error("snídaně má mít jídla");
    for (const [jidlo, n] of Object.entries(z.objednavka.jidla)) {
      for (let i = 0; i < n!; i++) kolo.pridej(CHODY[0].regal.indexOf(jidlo as never));
    }
    assert.equal(kolo.obsluz(misto), "obslouzeno");
  }
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.chod.nazev, "telefon");
  assert.equal(kolo.cekajici, 0);
  assert.equal(kolo.obslouzeno, 0);
  assert.equal(kolo.obnov(0, PRVNI)[0].co, "prisel");
});
