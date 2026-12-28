// Testy pravidel minihry Mňam!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { HODNOTY, KoloHousenky, SMOOTHIE, delkaKroku, type Jidlo } from "../src/housenka/pravidla.ts";

/** Položí jídlo přímo před Tečku (doprava) */
function polozPred(kolo: KoloHousenky, surovina: Jidlo["surovina"], zkazena = false, vzdalenost = 1) {
  const hlava = kolo.telo[0];
  kolo.jidla.push({ id: 999 + vzdalenost, bod: { x: hlava.x + vzdalenost, y: hlava.y }, surovina, zkazena, zbyvaMs: 9999 });
}

test("Tečka jde rovně o políčko a z okraje vyjede na druhé straně", () => {
  const kolo = new KoloHousenky(SMOOTHIE);
  const start = { ...kolo.telo[0] };
  kolo.krok();
  assert.deepEqual(kolo.telo[0], { x: start.x + 1, y: start.y });
  for (let i = 0; i < HODNOTY.pole.sloupce - 1; i++) kolo.krok();
  assert.deepEqual(kolo.telo[0], start, "po celém kole dokola je zpátky");
});

test("otočit se rovnou dozadu nejde", () => {
  const kolo = new KoloHousenky(SMOOTHIE);
  kolo.zatoc("vlevo");
  kolo.krok();
  assert.equal(kolo.smer, "vpravo");
  kolo.zatoc("dolu");
  kolo.krok();
  assert.equal(kolo.smer, "dolu");
});

test("snězená surovina z receptu přidá body a vagónek", () => {
  const kolo = new KoloHousenky(SMOOTHIE);
  polozPred(kolo, "jahoda");
  const [udalost] = kolo.krok();
  assert.equal(udalost.druh, "snedla");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.telo.length, 2);
  assert.deepEqual(kolo.vagonky, ["jahoda"]);
  assert.equal(kolo.zbyva("jahoda"), (SMOOTHIE.jahoda ?? 0) - 1);
});

test("zkažené, nepatřící a surovina navíc stojí srdíčko a nepřidají vagónek", () => {
  const kolo = new KoloHousenky({ jahoda: 1 });
  polozPred(kolo, "jahoda", true, 1);
  polozPred(kolo, "mrkev", false, 2);
  polozPred(kolo, "jahoda", false, 3);
  polozPred(kolo, "jahoda", false, 4);
  kolo.krok(); kolo.krok(); kolo.krok();
  assert.deepEqual(kolo.chybyPodleDruhu, { kousnuti: 0, uzDost: 0, nepatri: 1, zkazene: 1 });
  assert.equal(kolo.telo.length, 2);   // jen jedna správná jahoda
  kolo.krok();
  assert.equal(kolo.chybyPodleDruhu.uzDost, 1);
  assert.equal(kolo.prohra, true);
});

test("kousnutí do ocasu stojí srdíčko a ocas za kousnutím upadne", () => {
  const kolo = new KoloHousenky({ jahoda: 9 });
  for (let i = 1; i <= 5; i++) polozPred(kolo, "jahoda", false, i);
  for (let i = 0; i < 5; i++) kolo.krok();   // 5 vagónků v řadě
  assert.equal(kolo.vagonky.length, 5);
  // otočka do čtverce: dolů, vlevo, nahoru = kousne se do vlastního těla
  kolo.zatoc("dolu"); kolo.krok();
  kolo.zatoc("vlevo"); kolo.krok();
  kolo.zatoc("nahoru");
  const udalosti = kolo.krok();
  const kousnuti = udalosti.find((u) => u.druh === "kousla");
  assert.ok(kousnuti, "měla se kousnout");
  assert.equal(kolo.chybyPodleDruhu.kousnuti, 1);
  assert.ok(kolo.vagonky.length < 5, "kus ocasu upadl");
  assert.equal(kolo.telo.length, kolo.vagonky.length + 1);
});

test("na ubruse leží vždycky aspoň jedno potřebné čerstvé jídlo", () => {
  for (let hra = 0; hra < 50; hra++) {
    const kolo = new KoloHousenky(SMOOTHIE);
    kolo.obnovJidla(0, 30);
    assert.equal(kolo.jidla.length, HODNOTY.pocetJidel);
    assert.ok(kolo.jidla.some((j) => !j.zkazena && kolo.zbyva(j.surovina) > 0));
  }
});

test("jídlo nikdy neleží na Tečce ani těsně před ní", () => {
  const kolo = new KoloHousenky(SMOOTHIE);
  for (let i = 0; i < 200; i++) {
    kolo.jidla = [];
    kolo.obnovJidla(0, 0);
    const hlava = kolo.telo[0];
    for (const j of kolo.jidla) assert.ok(Math.abs(j.bod.x - hlava.x) + Math.abs(j.bod.y - hlava.y) >= 3);
  }
});

test("staré jídlo zmizí a místo něj přibude nové", () => {
  const kolo = new KoloHousenky(SMOOTHIE);
  kolo.obnovJidla(0, 0);
  const { zmizela, pribyla } = kolo.obnovJidla(HODNOTY.zivotnostJidla.od + 1, 0);
  assert.equal(zmizela.length, HODNOTY.pocetJidel);
  assert.equal(pribyla.length, HODNOTY.pocetJidel);
});

test("během kola se Tečka zrychluje", () => {
  assert.equal(delkaKroku(0), HODNOTY.krok.od);
  assert.equal(delkaKroku(HODNOTY.delkaKola), HODNOTY.krok.do);
});

test("hvězdy: bez chyby a s časem 3, nedokončeno 0", () => {
  const kolo = new KoloHousenky({ jahoda: 1 });
  assert.equal(kolo.hvezdy(60), 0);
  polozPred(kolo, "jahoda");
  kolo.krok();
  assert.equal(kolo.hvezdy(30), 3);
  assert.equal(kolo.hvezdy(5), 2);
});
