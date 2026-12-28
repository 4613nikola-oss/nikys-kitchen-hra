// Testy pravidel Žbluňk! (Hrnec). Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHODY, HODNOTY, KoloHrnce, dalsiDoSupliku, dalsiPrekypeniZa, dobaVSupliku, intervalSupliku,
  type Chod, type Recept,
} from "../src/hrnec/pravidla.ts";

const [PRVNI, DRUHY, TRETI] = CHODY;

/** Kolo s jedním chodem a vlastním malým receptem (ať se testy dají číst) */
function koloSReceptem(recept: Recept, chod: Chod = PRVNI): KoloHrnce {
  return new KoloHrnce([{ ...chod, recept }]);
}

test("hra má tři chody, každý je rychlejší než předchozí", () => {
  assert.equal(CHODY.length, 3);
  for (let i = 1; i < CHODY.length; i++) {
    assert.ok(CHODY[i].doba.od < CHODY[i - 1].doba.od, `${CHODY[i].nazev}: suroviny vykukují stejně dlouho`);
    assert.ok(CHODY[i].interval.od < CHODY[i - 1].interval.od, `${CHODY[i].nazev}: skříňky se otvírají stejně často`);
  }
  const celkem = CHODY.reduce((soucet, chod) => soucet + chod.delka, 0);
  assert.ok(celkem >= 140, `celá hra trvá jen ${celkem} s`);
});

test("v žádném chodu není surovina zároveň v receptu i chyták", () => {
  for (const chod of CHODY) {
    for (const chytak of chod.chytaky) assert.ok(!(chytak in chod.recept), `${chod.nazev}: ${chytak}`);
  }
});

test("ve druhém chodu se recept skryje, v ostatních je vidět", () => {
  assert.deepEqual(CHODY.map((chod) => chod.receptSkryty), [false, true, false]);
});

test("správná surovina přidá body a ubere z receptu", () => {
  const kolo = new KoloHrnce();
  assert.equal(kolo.vhod("rajce", false), "spravne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.zbyva("rajce"), (PRVNI.recept.rajce ?? 0) - 1);
});

test("zlatá surovina dá bonus navíc", () => {
  const kolo = koloSReceptem({ rajce: 2 });
  kolo.vhod("rajce", false, true);
  assert.equal(kolo.body, HODNOTY.bodySpravne + HODNOTY.bonusZlata);
});

test("chyba stojí život a ukončí kombo; tři chyby = prohra", () => {
  const kolo = koloSReceptem({ rajce: 5 });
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
  const kolo = koloSReceptem({ rajce: 5 });
  for (let i = 0; i < 3; i++) kolo.vhod("rajce", false);
  assert.equal(kolo.body, 3 * HODNOTY.bodySpravne + HODNOTY.bonusKombo);
});

test("surovina navíc je chyba", () => {
  const kolo = koloSReceptem({ rajce: 1 });
  kolo.vhod("rajce", false);
  assert.equal(kolo.vhod("rajce", false), "uzDost");
  assert.equal(kolo.chyby, 1);
});

test("další chod: prázdný hrnec, nový recept a jedno srdíčko zpátky", () => {
  const kolo = new KoloHrnce([{ ...PRVNI, recept: { rajce: 1 } }, { ...DRUHY, recept: { vejce: 1 } }]);
  kolo.chyba("prekypelo");
  kolo.vhod("rajce", false);
  assert.equal(kolo.hotovo, true);
  assert.equal(kolo.vsechnoHotovo, false);
  kolo.dalsiChod();
  assert.equal(kolo.cisloChodu, 2);
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
  assert.equal(kolo.vhod("rajce", false), "nepatri");
  kolo.vhod("vejce", false);
  assert.equal(kolo.vsechnoHotovo, true);
});

test("hvězda za každý hotový chod", () => {
  const kolo = new KoloHrnce([{ ...PRVNI, recept: { rajce: 1 } }, { ...DRUHY, recept: { vejce: 1 } }]);
  assert.equal(kolo.hvezdy(), 0);
  kolo.vhod("rajce", false);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  kolo.vhod("vejce", false);
  assert.equal(kolo.hvezdy(), 2);
});

test("skříňky se během chodu otvírají častěji a suroviny vykukují kratší dobu", () => {
  for (const chod of CHODY) {
    assert.equal(dobaVSupliku(chod, 0), chod.doba.od);
    assert.equal(dobaVSupliku(chod, chod.delka), chod.doba.do);
    assert.ok(intervalSupliku(chod, chod.delka) < intervalSupliku(chod, 0));
  }
  // v polovině chodu je ubraná jen čtvrtina – zbytek přijde ke konci
  const { od, do: min } = PRVNI.doba;
  assert.equal(dobaVSupliku(PRVNI, PRVNI.delka / 2), od + (min - od) * 0.25);
});

test("prstem je hra rychlejší než myší", () => {
  assert.equal(dobaVSupliku(PRVNI, 0, true), PRVNI.doba.od * HODNOTY.naDotyk);
  assert.ok(intervalSupliku(PRVNI, 30, true) < intervalSupliku(PRVNI, 30, false));
});

test("ve finále hrnec kypí častěji", () => {
  assert.ok(dalsiPrekypeniZa(TRETI, () => 1) < dalsiPrekypeniZa(PRVNI, () => 0));
  assert.ok(TRETI.prvniPrekypeni < PRVNI.prvniPrekypeni);
});

test("na konci víme, jakou chybu hráč dělal nejčastěji", () => {
  const kolo = koloSReceptem({ rajce: 2 });
  assert.equal(kolo.nejcastejsiChyba(), null);
  kolo.vhod("rajce", true);
  kolo.vhod("rajce", true);
  kolo.chyba("prekypelo");
  assert.equal(kolo.nejcastejsiChyba(), "zkazene");
  assert.deepEqual(kolo.chybyPodleDruhu, { uzDost: 0, nepatri: 0, zkazene: 2, prekypelo: 1 });
});

test("na začátku se nic nekazí, později může", () => {
  const kolo = new KoloHrnce();
  const vzdyNula = () => 0;   // „nejnešťastnější“ náhoda
  assert.equal(dalsiDoSupliku(kolo, 0, vzdyNula).zkazena, false);
  assert.equal(dalsiDoSupliku(kolo, PRVNI.kazeniOdSekundy, vzdyNula).zkazena, true);
});

test("zlaté suroviny jsou jen ve finále a vždycky potřebné a čerstvé", () => {
  const prvni = new KoloHrnce();
  for (let i = 0; i < 300; i++) assert.equal(dalsiDoSupliku(prvni, 30).zlata, false);

  const finale = new KoloHrnce();
  finale.dalsiChod();
  finale.dalsiChod();
  let zlatych = 0;
  for (let i = 0; i < 500; i++) {
    const obsah = dalsiDoSupliku(finale, 30);
    if (!obsah.zlata) continue;
    zlatych++;
    assert.equal(obsah.zkazena, false);
    assert.ok(finale.zbyva(obsah.surovina) > 0, `zlatá ${obsah.surovina} není potřeba`);
  }
  assert.ok(zlatych > 0, "ve finále nevykoukla žádná zlatá");
});

test("simulace: hráč, který ťuká naslepo, nedojde ani do druhého chodu", () => {
  // naslepo = hodí do hrnce všechno, co vykoukne
  let doslo = 0;
  for (let hra = 0; hra < 200; hra++) {
    const kolo = new KoloHrnce();
    for (let s = 0; s < PRVNI.delka && !kolo.prohra && !kolo.hotovo; s++) {
      const { surovina, zkazena } = dalsiDoSupliku(kolo, s);
      kolo.vhod(surovina, zkazena);
    }
    if (kolo.hotovo && !kolo.prohra) doslo++;
  }
  assert.ok(doslo < 20, `naslepo prošel ${doslo} z 200 her – hra je moc lehká`);
});
