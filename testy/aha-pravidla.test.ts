// Testy pravidel minihry Aha! (pexeso). Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHODY, HODNOTY, KoloAha, patriKSobe, type Karta } from "../src/aha/pravidla.ts";

/** Najde indexy obou karet dvojice dané suroviny */
function dvojice(kolo: KoloAha, surovina: Karta["surovina"]): [number, number] {
  const indexy = kolo.karty.map((k, i) => (k.surovina === surovina ? i : -1)).filter((i) => i >= 0);
  return [indexy[0], indexy[1]];
}

/** Dvě karty, které k sobě nepatří */
function nepatrici(kolo: KoloAha): [number, number] {
  const prvni = kolo.karty[0];
  const druha = kolo.karty.findIndex((k) => !patriKSobe(prvni, k) && k !== prvni);
  return [0, druha];
}

/** Najde všechny dvojice chodu */
function dohraj(kolo: KoloAha) {
  for (const surovina of new Set(kolo.karty.map((k) => k.surovina))) {
    const [a, b] = dvojice(kolo, surovina);
    kolo.otoc(a);
    kolo.otoc(b);
  }
}

test("hra má tři chody, každý s víc dvojicemi, celkem aspoň 2,5 minuty", () => {
  assert.equal(CHODY.length, 3);
  for (let i = 1; i < CHODY.length; i++) assert.ok(CHODY[i].pocetDvojic > CHODY[i - 1].pocetDvojic);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
});

test("každý chod má dost surovin a karty se vejdou do řádků po čtyřech", () => {
  for (const chod of CHODY) {
    assert.ok(chod.suroviny.length >= chod.pocetDvojic, chod.nazev);
    assert.equal((chod.pocetDvojic * 2) % HODNOTY.sloupce, 0, chod.nazev);
  }
});

test("na stole je ke každé surovině jeden obrázek a jedna informace", () => {
  const kolo = new KoloAha();
  assert.equal(kolo.karty.length, CHODY[0].pocetDvojic * 2);
  for (const surovina of new Set(kolo.karty.map((k) => k.surovina))) {
    const druhy = kolo.karty.filter((k) => k.surovina === surovina).map((k) => k.druh).sort();
    assert.deepEqual(druhy, ["fakt", "obrazek"]);
  }
  assert.ok(kolo.karty.every((k) => k.stav === "rubem"));
});

test("dvojice zůstane otočená a dá body", () => {
  const kolo = new KoloAha();
  const [a, b] = dvojice(kolo, kolo.karty[0].surovina);
  assert.equal(kolo.otoc(a).vysledek, "prvni");
  const tah = kolo.otoc(b);
  assert.equal(tah.vysledek, "dvojice");
  assert.equal(tah.novaInformace, true);
  assert.equal(kolo.karty[a].stav, "nalezena");
  assert.equal(kolo.body, HODNOTY.bodyDvojice);
});

test("nepatřící karty čekají na zakrytí a pak se zakryjí; nic se neodečítá", () => {
  const kolo = new KoloAha();
  const [a, b] = nepatrici(kolo);
  kolo.otoc(a);
  assert.equal(kolo.otoc(b).vysledek, "vedle");
  assert.ok(kolo.cekaNaZakryti);
  // třetí kartu otočit nejde, dokud se ty dvě nezakryjí
  const treti = kolo.karty.findIndex((_, i) => i !== a && i !== b);
  assert.equal(kolo.otoc(treti).vysledek, "nic");
  assert.deepEqual(kolo.zakryj().sort(), [a, b].sort());
  assert.equal(kolo.karty[a].stav, "rubem");
  assert.equal(kolo.body, 0);
  assert.equal(kolo.tahy, 1);
});

test("stejnou kartu ani nalezenou nejde otočit znovu", () => {
  const kolo = new KoloAha();
  kolo.otoc(0);
  assert.equal(kolo.otoc(0).vysledek, "nic");
  const [, b] = dvojice(kolo, kolo.karty[0].surovina);
  kolo.otoc(b);
  assert.equal(kolo.otoc(b).vysledek, "nic");
});

test("dvojice po sobě dávají kombo bonus, vedle kombo ukončí", () => {
  const kolo = new KoloAha();
  const suroviny = [...new Set(kolo.karty.map((k) => k.surovina))];
  for (const s of suroviny.slice(0, 2)) {
    const [a, b] = dvojice(kolo, s);
    kolo.otoc(a);
    kolo.otoc(b);
  }
  assert.equal(kolo.body, 2 * HODNOTY.bodyDvojice + HODNOTY.bonusKombo);
  const zbyle = kolo.karty.map((k, i) => (k.stav === "rubem" ? i : -1)).filter((i) => i >= 0);
  const prvni = kolo.karty[zbyle[0]];
  const vedle = zbyle.find((i) => !patriKSobe(prvni, kolo.karty[i]) && i !== zbyle[0])!;
  kolo.otoc(zbyle[0]);
  kolo.otoc(vedle);
  assert.equal(kolo.kombo, 0);
});

test("informace se ukáže celá jen poprvé v kole", () => {
  // dva chody se stejnou surovinou
  const chod = { ...CHODY[0], suroviny: ["citron", "jahoda"] as const, pocetDvojic: 2 };
  const kolo = new KoloAha([chod, chod]);
  dohraj(kolo);
  kolo.dalsiChod();
  const [a, b] = dvojice(kolo, "citron");
  kolo.otoc(a);
  assert.equal(kolo.otoc(b).novaInformace, false);
});

test("míchání prohodí dvě zakryté karty a otočené nechá na místě", () => {
  const kolo = new KoloAha([CHODY[2]]);
  const [a, b] = dvojice(kolo, kolo.karty[0].surovina);
  kolo.otoc(a);
  kolo.otoc(b);
  const pred = kolo.karty.map((k) => k.id);
  const prohozene = kolo.zamichej();
  assert.ok(prohozene);
  const [x, y] = prohozene;
  assert.ok(![a, b].includes(x) && ![a, b].includes(y));
  assert.equal(kolo.karty[x].id, pred[y]);
  assert.equal(kolo.karty[y].id, pred[x]);
});

test("když nejsou dvě zakryté karty, míchat se nedá", () => {
  const kolo = new KoloAha([CHODY[0]]);
  dohraj(kolo);
  assert.equal(kolo.zamichej(), null);
});

test("hotový chod = hvězda, všechny tři = vsechnoHotovo", () => {
  const kolo = new KoloAha();
  assert.equal(kolo.hvezdy(), 0);
  dohraj(kolo);
  assert.ok(kolo.hotovo);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.karty.length, CHODY[1].pocetDvojic * 2);
  dohraj(kolo);
  kolo.dalsiChod();
  dohraj(kolo);
  assert.ok(kolo.vsechnoHotovo);
  assert.equal(kolo.hvezdy(), 3);
});

test("bonus za ušetřený čas", () => {
  const kolo = new KoloAha();
  kolo.pripoctiBonus(10);
  assert.equal(kolo.body, 10 * HODNOTY.bonusZaSekundu);
});
