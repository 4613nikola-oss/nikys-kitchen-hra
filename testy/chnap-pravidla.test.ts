// Testy pravidel minihry Chňap!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHODY, HODNOTY, KoloChnap, dalsiHod, hody, intervalHodu, posunLet, rychlostLetu,
  type Chod, type Recept,
} from "../src/chnap/pravidla.ts";

const [PRVNI, DRUHY, TRETI] = CHODY;

/** Kolo s jedním chodem a vlastním malým receptem (ať se testy dají číst) */
function koloSReceptem(recept: Recept, chod: Chod = PRVNI): KoloChnap {
  return new KoloChnap([{ ...chod, recept }]);
}

test("hra má tři chody, každý je těžší než předchozí", () => {
  assert.equal(CHODY.length, 3);
  for (let i = 1; i < CHODY.length; i++) {
    assert.ok(CHODY[i].interval.od < CHODY[i - 1].interval.od, `${CHODY[i].nazev}: hází stejně často jako předchozí`);
    assert.ok(CHODY[i].rychlost.od >= CHODY[i - 1].rychlost.do, `${CHODY[i].nazev}: letí pomaleji než konec předchozího`);
  }
  const celkem = CHODY.reduce((soucet, chod) => soucet + chod.delka, 0);
  assert.ok(celkem >= 170, `celá hra trvá jen ${celkem} s`);
});

test("v žádném chodu není surovina zároveň v receptu i chyták", () => {
  for (const chod of CHODY) {
    for (const chytak of chod.chytaky) assert.ok(!(chytak in chod.recept), `${chod.nazev}: ${chytak}`);
  }
});

test("druhý chod otočí pravidla: ovoce je chyták, zelenina se chytá", () => {
  assert.ok("jahoda" in PRVNI.recept && DRUHY.chytaky.includes("jahoda"));
  assert.ok(PRVNI.chytaky.includes("mrkev") && "mrkev" in DRUHY.recept);
});

test("chycená surovina z receptu přidá body a ubere z receptu", () => {
  const kolo = new KoloChnap();
  assert.equal(kolo.chyt("jahoda", false), "spravne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.zbyva("jahoda"), (PRVNI.recept.jahoda ?? 0) - 1);
});

test("zlatá surovina dá bonus navíc", () => {
  const kolo = koloSReceptem({ jahoda: 2 });
  kolo.chyt("jahoda", false, true);
  assert.equal(kolo.body, HODNOTY.bodySpravne + HODNOTY.bonusZlata);
});

test("chytit zkaženou, nepatřící nebo surovinu navíc je chyba", () => {
  const kolo = koloSReceptem({ jahoda: 1 });
  assert.equal(kolo.chyt("jahoda", true), "zkazene");
  assert.equal(kolo.chyt("mrkev", false), "nepatri");
  kolo.chyt("jahoda", false);
  assert.equal(kolo.chyt("jahoda", false), "uzDost");
  assert.equal(kolo.chyby, 3);
  assert.equal(kolo.prohra, true);
});

test("na zem smí spadnout jen to, co recept nepotřebuje", () => {
  const kolo = koloSReceptem({ jahoda: 1 });
  assert.equal(kolo.spadla("mrkev", false), false);   // nepatří – v pořádku
  assert.equal(kolo.spadla("jahoda", true), false);   // zkažená – v pořádku
  assert.equal(kolo.spadla("jahoda", false), true);   // potřebná – chyba
  assert.equal(kolo.chybyPodleDruhu.spadlo, 1);
  kolo.chyt("jahoda", false);
  assert.equal(kolo.spadla("jahoda", false), false);  // už je jí dost – v pořádku
});

test("od třetí chycené v řadě je bonus za kombo, chyba kombo ukončí", () => {
  const kolo = koloSReceptem({ jahoda: 5 });
  for (let i = 0; i < 3; i++) kolo.chyt("jahoda", false);
  assert.equal(kolo.body, 3 * HODNOTY.bodySpravne + HODNOTY.bonusKombo);
  kolo.spadla("jahoda", false);
  assert.equal(kolo.kombo, 0);
});

test("další chod: prázdná miska, nový recept a jedno srdíčko zpátky", () => {
  const kolo = new KoloChnap([{ ...PRVNI, recept: { jahoda: 1 } }, { ...DRUHY, recept: { mrkev: 1 } }]);
  kolo.chyt("mrkev", false);              // chyba: −1 srdíčko
  kolo.chyt("jahoda", false);
  assert.equal(kolo.hotovo, true);
  assert.equal(kolo.vsechnoHotovo, false);
  kolo.dalsiChod();
  assert.equal(kolo.cisloChodu, 2);
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
  assert.equal(kolo.chyt("jahoda", false), "nepatri");   // teď je ovoce špatně
  kolo.chyt("mrkev", false);
  assert.equal(kolo.vsechnoHotovo, true);
});

test("srdíček nikdy není víc než na začátku", () => {
  const kolo = new KoloChnap();
  kolo.dalsiChod();
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
});

test("hvězda za každý hotový chod", () => {
  const kolo = new KoloChnap([{ ...PRVNI, recept: { jahoda: 1 } }, { ...DRUHY, recept: { mrkev: 1 } }]);
  assert.equal(kolo.hvezdy(), 0);
  kolo.chyt("jahoda", false);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.hvezdy(), 1);
  kolo.chyt("mrkev", false);
  assert.equal(kolo.hvezdy(), 2);
});

test("během chodu Tečka hází častěji a rychleji", () => {
  for (const chod of CHODY) {
    assert.ok(intervalHodu(chod, chod.delka) < intervalHodu(chod, 0));
    assert.equal(rychlostLetu(chod, 0), chod.rychlost.od);
    assert.equal(rychlostLetu(chod, chod.delka), chod.rychlost.do);
  }
});

test("v prvním chodu jen jedna surovina naráz, později občas dvě", () => {
  const vzdyNula = () => 0;
  assert.equal(hody(new KoloChnap(), PRVNI.delka, "obe", vzdyNula).length, 1);
  const kolo = new KoloChnap();
  kolo.dalsiChod();
  assert.equal(hody(kolo, DRUHY.dvojhodOdSekundy - 1, "obe", vzdyNula).length, 1);
  assert.equal(hody(kolo, DRUHY.dvojhodOdSekundy, "obe", vzdyNula).length, 2);
});

test("dvě suroviny po sobě: druhá vyletí později a jinam", () => {
  const kolo = new KoloChnap();
  kolo.dalsiChod();
  kolo.dalsiChod();
  const { rozestupDvojhodu } = HODNOTY.let;
  for (const smer of ["obe", "doprava"] as const) {
    for (let i = 0; i < 300; i++) {
      const dvojice = hody(kolo, TRETI.delka, smer);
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

test("zlaté suroviny jsou jen ve finále a vždycky potřebné a čerstvé", () => {
  const prvni = new KoloChnap();
  for (let i = 0; i < 300; i++) assert.equal(dalsiHod(prvni, 30).zlata, false);

  const finale = new KoloChnap();
  finale.dalsiChod();
  finale.dalsiChod();
  let zlatych = 0;
  for (let i = 0; i < 500; i++) {
    const hod = dalsiHod(finale, 30);
    if (!hod.zlata) continue;
    zlatych++;
    assert.equal(hod.zkazena, false);
    assert.ok(finale.zbyva(hod.surovina) > 0, `zlatá ${hod.surovina} není potřeba`);
  }
  assert.ok(zlatych > 0, "ve finále nepřiletěla žádná zlatá");
});

test("prstem je hra rychlejší než myší", () => {
  assert.ok(intervalHodu(PRVNI, 30, true) < intervalHodu(PRVNI, 30, false));
  assert.ok(rychlostLetu(PRVNI, 30, true) > rychlostLetu(PRVNI, 30, false));
});

test("na začátku se nic nekazí, později může", () => {
  const kolo = new KoloChnap();
  const vzdyNula = () => 0;
  assert.equal(dalsiHod(kolo, 0, "obe", vzdyNula).zkazena, false);
  assert.equal(dalsiHod(kolo, PRVNI.kazeniOdSekundy, "obe", vzdyNula).zkazena, true);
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

test("simulace: hráč, který chytá všechno naslepo, nedojde ani do druhého chodu", () => {
  let doslo = 0;
  for (let hra = 0; hra < 200; hra++) {
    const kolo = new KoloChnap();
    for (let s = 0; s < PRVNI.delka && !kolo.prohra && !kolo.hotovo; s++) {
      const { surovina, zkazena } = dalsiHod(kolo, s);
      kolo.chyt(surovina, zkazena);
    }
    if (kolo.hotovo && !kolo.prohra) doslo++;
  }
  assert.ok(doslo < 20, `naslepo prošel ${doslo} z 200 her – hra je moc lehká`);
});

test("simulace: hráč, který nechytá nic, prohraje (potřebné suroviny spadnou)", () => {
  const kolo = new KoloChnap();
  for (let s = 0; s < PRVNI.delka && !kolo.prohra; s++) {
    const { surovina, zkazena } = dalsiHod(kolo, s);
    kolo.spadla(surovina, zkazena);
  }
  assert.equal(kolo.prohra, true);
});
