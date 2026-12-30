// Testy pravidel minihry Fakt?!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHODY, HODNOTY, KoloFakt, VYROKY, type IdVyroku } from "../src/fakt/pravidla.ts";

test("hra má tři chody, celkem aspoň 2,5 minuty", () => {
  assert.equal(CHODY.length, 3);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
});

test("v každém chodu jsou pravdivé i nepravdivé výroky a dost karet na cíl", () => {
  for (const chod of CHODY) {
    const pravdy = chod.vyroky.filter((id) => VYROKY[id].pravda).length;
    assert.ok(pravdy >= 3 && chod.vyroky.length - pravdy >= 3, chod.nazev);
    assert.ok(chod.vyroky.length >= chod.cil, chod.nazev);
  }
});

test("žádný výrok se neopakuje ve dvou chodech", () => {
  const vsechny = CHODY.flatMap((c) => c.vyroky);
  assert.equal(new Set(vsechny).size, vsechny.length);
});

test("správná odpověď přidá body, špatná nic nebere", () => {
  const kolo = new KoloFakt();
  const karta = kolo.dalsiKarta();
  assert.equal(kolo.odpovez(karta.pravda), "spravne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  const druha = kolo.dalsiKarta();
  assert.equal(kolo.odpovez(!druha.pravda), "spatne");
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.chyby, 1);
  assert.equal(kolo.kombo, 0);
});

test("špatně zodpovězená karta se brzy vrátí", () => {
  const kolo = new KoloFakt();
  const karta = kolo.dalsiKarta();
  kolo.odpovez(!karta.pravda);
  const dalsi: IdVyroku[] = [];
  for (let i = 0; i < 5; i++) { const k = kolo.dalsiKarta(); dalsi.push(k.id); kolo.odpovez(k.pravda); }
  assert.ok(dalsi.includes(karta.id));
});

test("bez odpovědi na kartu nejde odpovědět znovu", () => {
  const kolo = new KoloFakt();
  assert.equal(kolo.odpovez(true), "nic");
});

test("chod je hotový po cíli správných odpovědí; další chod začíná od nuly", () => {
  const kolo = new KoloFakt();
  for (let i = 0; i < CHODY[0].cil; i++) { const k = kolo.dalsiKarta(); kolo.odpovez(k.pravda); }
  assert.ok(kolo.hotovo);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.chod.nazev, "myty");
  assert.equal(kolo.spravne, 0);
  assert.ok(!kolo.hotovo);
});

test("když balíček dojde, zamíchá se znovu a stejná karta nejde dvakrát po sobě", () => {
  const kolo = new KoloFakt();
  let posledni: IdVyroku | null = null;
  for (let i = 0; i < 40; i++) {
    const k = kolo.dalsiKarta();
    assert.notEqual(k.id, posledni);
    posledni = k.id;
    kolo.karta = null;      // přeskočit bez odpovědi
  }
});

test("v bleskovce karta po čase propadne a počítá se jako pozdě", () => {
  const kolo = new KoloFakt();
  kolo.dalsiChod(); kolo.dalsiChod();
  kolo.dalsiKarta();
  assert.equal(kolo.odpocitej(1000), false);
  assert.equal(kolo.odpocitej(CHODY[2].casNaKartu!), true);
  assert.equal(kolo.karta, null);
  assert.equal(kolo.chybyPodleDruhu.pozde, 1);
  assert.equal(kolo.nejcastejsiChyba(), "pozde");
});

test("v bleskovce rychlá odpověď dá bonus", () => {
  const kolo = new KoloFakt();
  kolo.dalsiChod(); kolo.dalsiChod();
  const k = kolo.dalsiKarta();
  kolo.odpovez(k.pravda);
  assert.equal(kolo.body, HODNOTY.bodySpravne + HODNOTY.bonusZaRychlost);
});

test("v prvních chodech čas na kartu neběží", () => {
  const kolo = new KoloFakt();
  kolo.dalsiKarta();
  assert.equal(kolo.odpocitej(999999), false);
  assert.ok(kolo.karta);
});
