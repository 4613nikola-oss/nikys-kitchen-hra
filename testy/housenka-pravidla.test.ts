// Testy pravidel minihry Mňam!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHODY, HODNOTY, KoloHousenky, delkaKroku, type Chod, type Jidlo, type Recept } from "../src/housenka/pravidla.ts";

const [PRVNI, DRUHY] = CHODY;

/** Kolo s jedním chodem bez slánek a s vlastním malým receptem */
function koloSReceptem(recept: Recept, chod: Chod = PRVNI): KoloHousenky {
  return new KoloHousenky([{ ...chod, recept, pocetSlanek: 0 }]);
}

/** Položí jídlo přímo před Tečku (doprava) */
function polozPred(kolo: KoloHousenky, surovina: Jidlo["surovina"], zkazena = false, vzdalenost = 1, zlata = false) {
  const hlava = kolo.telo[0];
  kolo.jidla.push({ id: 999 + vzdalenost, bod: { x: hlava.x + vzdalenost, y: hlava.y }, surovina, zkazena, zlata, zbyvaMs: 9999 });
}

test("hra má tři chody, každý rychlejší, celkem aspoň 2,5 minuty", () => {
  assert.equal(CHODY.length, 3);
  for (let i = 1; i < CHODY.length; i++) assert.ok(CHODY[i].krok.od < CHODY[i - 1].krok.od);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
});

test("v žádném chodu není surovina zároveň v receptu i chyták", () => {
  for (const chod of CHODY) {
    for (const chytak of chod.chytaky) assert.ok(!(chytak in chod.recept), `${chod.nazev}: ${chytak}`);
  }
});

test("Tečka jde rovně o políčko a z okraje vyjede na druhé straně", () => {
  const kolo = koloSReceptem(PRVNI.recept);
  const start = { ...kolo.telo[0] };
  kolo.krok();
  assert.deepEqual(kolo.telo[0], { x: start.x + 1, y: start.y });
  for (let i = 0; i < HODNOTY.pole.sloupce - 1; i++) kolo.krok();
  assert.deepEqual(kolo.telo[0], start, "po celém kole dokola je zpátky");
});

test("otočit se rovnou dozadu nejde", () => {
  const kolo = koloSReceptem(PRVNI.recept);
  kolo.zatoc("vlevo");
  kolo.krok();
  assert.equal(kolo.smer, "vpravo");
  kolo.zatoc("dolu");
  kolo.krok();
  assert.equal(kolo.smer, "dolu");
});

test("snězená surovina z receptu přidá body a vagónek, zlatá bonus navíc", () => {
  const kolo = koloSReceptem({ jahoda: 3 });
  polozPred(kolo, "jahoda");
  const [udalost] = kolo.krok();
  assert.equal(udalost.druh, "snedla");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.telo.length, 2);
  assert.deepEqual(kolo.vagonky, ["jahoda"]);
  assert.equal(kolo.zbyva("jahoda"), 2);
  polozPred(kolo, "jahoda", false, 1, true);
  kolo.krok();
  assert.equal(kolo.body, 2 * HODNOTY.bodySpravne + HODNOTY.bonusZlata);
});

test("zkažené, nepatřící a surovina navíc stojí srdíčko a nepřidají vagónek", () => {
  const kolo = koloSReceptem({ jahoda: 1 });
  polozPred(kolo, "jahoda", true, 1);
  polozPred(kolo, "mrkev", false, 2);
  polozPred(kolo, "jahoda", false, 3);
  polozPred(kolo, "jahoda", false, 4);
  kolo.krok(); kolo.krok(); kolo.krok();
  assert.deepEqual(kolo.chybyPodleDruhu, { kousnuti: 0, slanka: 0, uzDost: 0, nepatri: 1, zkazene: 1 });
  assert.equal(kolo.telo.length, 2);   // jen jedna správná jahoda
  kolo.krok();
  assert.equal(kolo.chybyPodleDruhu.uzDost, 1);
  assert.equal(kolo.prohra, true);
});

test("kousnutí do ocasu stojí srdíčko a ocas za kousnutím upadne", () => {
  const kolo = koloSReceptem({ jahoda: 9 });
  for (let i = 1; i <= 5; i++) polozPred(kolo, "jahoda", false, i);
  for (let i = 0; i < 5; i++) kolo.krok();   // 5 vagónků v řadě
  assert.equal(kolo.vagonky.length, 5);
  // otočka do čtverce: dolů, vlevo, nahoru = kousne se do vlastního těla
  kolo.zatoc("dolu"); kolo.krok();
  kolo.zatoc("vlevo"); kolo.krok();
  kolo.zatoc("nahoru");
  const udalosti = kolo.krok();
  assert.ok(udalosti.find((u) => u.druh === "kousla"), "měla se kousnout");
  assert.equal(kolo.chybyPodleDruhu.kousnuti, 1);
  assert.ok(kolo.vagonky.length < 5, "kus ocasu upadl");
  assert.equal(kolo.telo.length, kolo.vagonky.length + 1);
});

test("slánky jsou jen od druhého chodu; náraz stojí srdíčko a slánka zmizí", () => {
  const kolo = new KoloHousenky();
  assert.equal(kolo.slanky.length, 0);
  kolo.dalsiChod();
  assert.equal(kolo.slanky.length, DRUHY.pocetSlanek);
  const hlava = kolo.telo[0];
  for (const s of kolo.slanky) assert.ok(Math.abs(s.x - hlava.x) + Math.abs(s.y - hlava.y) >= HODNOTY.odstupOdTecky);

  kolo.slanky = [{ x: hlava.x + 1, y: hlava.y }];
  const udalosti = kolo.krok();
  assert.ok(udalosti.find((u) => u.druh === "slanka"));
  assert.equal(kolo.chybyPodleDruhu.slanka, 1);
  assert.equal(kolo.slanky.length, 0);
});

test("další chod: Tečka sama uprostřed, prázdný ubrus, srdíčko zpátky", () => {
  const kolo = new KoloHousenky([{ ...PRVNI, recept: { jahoda: 1 } }, { ...DRUHY, recept: { mrkev: 1 } }]);
  polozPred(kolo, "mrkev", false, 1);
  polozPred(kolo, "jahoda", false, 2);
  kolo.krok(); kolo.krok();
  assert.equal(kolo.hotovo, true);
  assert.equal(kolo.zivoty, HODNOTY.zivoty - 1);
  kolo.dalsiChod();
  assert.equal(kolo.cisloChodu, 2);
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
  assert.equal(kolo.telo.length, 1);
  assert.equal(kolo.vagonky.length, 0);
  assert.equal(kolo.jidla.length, 0);
  assert.equal(kolo.hvezdy(), 1);
});

test("na ubruse leží vždycky aspoň jedno potřebné čerstvé jídlo", () => {
  for (let hra = 0; hra < 50; hra++) {
    const kolo = new KoloHousenky();
    kolo.obnovJidla(0, 30);
    assert.equal(kolo.jidla.length, HODNOTY.pocetJidel);
    assert.ok(kolo.jidla.some((j) => !j.zkazena && kolo.zbyva(j.surovina) > 0));
  }
});

test("jídlo nikdy neleží na Tečce, těsně před ní ani na slánce", () => {
  const kolo = new KoloHousenky();
  kolo.dalsiChod();
  for (let i = 0; i < 200; i++) {
    kolo.jidla = [];
    kolo.obnovJidla(0, 0);
    const hlava = kolo.telo[0];
    for (const j of kolo.jidla) {
      assert.ok(Math.abs(j.bod.x - hlava.x) + Math.abs(j.bod.y - hlava.y) >= HODNOTY.odstupOdTecky);
      assert.ok(!kolo.slanky.some((s) => s.x === j.bod.x && s.y === j.bod.y));
    }
  }
});

test("staré jídlo zmizí a místo něj přibude nové", () => {
  const kolo = new KoloHousenky();
  kolo.obnovJidla(0, 0);
  const { zmizela, pribyla } = kolo.obnovJidla(PRVNI.zivotnostJidla.od + 1, 0);
  assert.equal(zmizela.length, HODNOTY.pocetJidel);
  assert.equal(pribyla.length, HODNOTY.pocetJidel);
});

test("během chodu se Tečka zrychluje", () => {
  for (const chod of CHODY) {
    assert.equal(delkaKroku(chod, 0), chod.krok.od);
    assert.equal(delkaKroku(chod, chod.delka), chod.krok.do);
  }
});
