// Testy pravidel minihry Křup!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASTI, CHODY, HODNOTY, KoloKrup, castJidla, type Kousek } from "../src/krup/pravidla.ts";
import type { Surovina } from "../src/suroviny.ts";

/** Dá na prkénko konkrétní kousek */
function naPrkenko(kolo: KoloKrup, jidlo: Surovina, zlate = false) {
  const kousek: Kousek = { id: 999, jidlo, zlate, zbyvaMs: 3000, vydrzMs: 3000 };
  kolo.kousek = kousek;
}

/** Složí celý talíř správně */
function slozTalir(kolo: KoloKrup) {
  const vzor: Record<string, Surovina> = { zelenina: "mrkev", bilkovina: "vejce", priloha: "chleba" };
  for (const cast of CASTI) {
    while (kolo.zbyva(cast) > 0) { naPrkenko(kolo, vzor[cast]); assert.equal(kolo.poloz(cast), "spravne"); }
  }
}

test("hra má tři chody, celkem aspoň 2,5 minuty", () => {
  assert.equal(CHODY.length, 3);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
});

test("talíř je vždy z poloviny zelenina a ovoce, ze čtvrtiny bílkoviny a přílohy", () => {
  for (const { objednavka, nazev } of CHODY) {
    assert.equal(objednavka.zelenina, objednavka.bilkovina + objednavka.priloha, nazev);
    assert.equal(objednavka.bilkovina, objednavka.priloha, nazev);
  }
});

test("v každém chodu je jídlo do všech tří částí a každé má na talíři místo", () => {
  for (const chod of CHODY) {
    for (const cast of CASTI) assert.ok(chod.jidla.some((j) => castJidla(j) === cast), `${chod.nazev}: ${cast}`);
  }
});

test("správně položený kousek přibude na talíř a dá body", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "brokolice");
  assert.equal(kolo.poloz("zelenina"), "spravne");
  assert.equal(kolo.na("zelenina"), 1);
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.kousek, null);
});

test("špatná část stojí srdíčko a kousek na talíř nepřibude", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "vejce");
  assert.equal(kolo.poloz("priloha"), "spatnaCast");
  assert.equal(kolo.zivoty, HODNOTY.zivoty - 1);
  assert.equal(kolo.na("priloha"), 0);
  assert.equal(kolo.chybyPodleDruhu.spatnaCast, 1);
});

test("na plnou část už nic nepatří – srdíčko; odložit je správně", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "kure");
  kolo.poloz("bilkovina");
  naPrkenko(kolo, "ryba");
  assert.equal(kolo.poloz("bilkovina"), "plno");
  assert.equal(kolo.zivoty, HODNOTY.zivoty - 1);
  naPrkenko(kolo, "syr");
  const pred = kolo.body;
  assert.equal(kolo.poloz("odlozit"), "odlozeno");
  assert.equal(kolo.body, pred + HODNOTY.bodyOdlozeno);
});

test("odložit potřebný kousek je škoda, ale srdíčko nestojí", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "ryze");
  assert.equal(kolo.poloz("odlozit"), "skoda");
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
  assert.equal(kolo.chybyPodleDruhu.pustene, 1);
});

test("složený talíř dá bonus, po novém talíři se skládá další", () => {
  const kolo = new KoloKrup();
  slozTalir(kolo);
  assert.ok(kolo.talirHotovy);
  assert.equal(kolo.hotoveTalire, 1);
  assert.ok(kolo.body >= HODNOTY.bonusTalir);
  assert.equal(kolo.poloz("zelenina"), "nic");          // na hotový talíř už nic
  kolo.novyTalir();
  assert.equal(kolo.na("zelenina"), 0);
  assert.equal(kolo.cisloTalire, 2);
});

test("chod je hotový po všech talířích, další chod vrátí srdíčko", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "syr"); kolo.poloz("priloha");     // jedna chyba
  for (let i = 0; i < CHODY[0].talire; i++) { slozTalir(kolo); kolo.novyTalir(); }
  assert.ok(kolo.hotovo);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.chod.nazev, "sport");
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
  assert.equal(kolo.hotoveTalire, 0);
});

test("kousek po čase propadne; potřebný se počítá jako puštěný", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "mrkev");
  const zmena = kolo.obnov(3500, 1);
  assert.equal(zmena.propadl?.potrebny, true);
  assert.equal(kolo.kousek, null);
  assert.equal(kolo.chybyPodleDruhu.pustene, 1);
  assert.equal(kolo.zivoty, HODNOTY.zivoty);
});

test("po pauze přijde nový kousek, nejdřív do části, která chybí", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "listy"); kolo.poloz("zelenina");                       // po položení je chvilka pauza
  assert.equal(kolo.obnov(HODNOTY.mezeraMs - 100, 0).novy, undefined);
  // nic není plné → vždy potřebný kousek
  const novy = kolo.obnov(200, 0, () => 0.1).novy;
  assert.ok(novy);
  assert.ok(kolo.zbyva(castJidla(novy.jidlo)) > 0);
});

test("když je část plná, chodí i kousky, které je třeba odložit", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "vejce"); kolo.poloz("bilkovina");      // bílkoviny plné
  kolo.obnov(HODNOTY.mezeraMs, 0);
  kolo.kousek = null;
  const novy = kolo.obnov(HODNOTY.mezeraMs, 0, () => 0.95).novy;   // 0,95 > šance na potřebné
  assert.ok(novy);
  assert.equal(castJidla(novy.jidlo), "bilkovina");
});

test("stejné jídlo nepřijde dvakrát po sobě", () => {
  const kolo = new KoloKrup();
  let posledni: Surovina | null = null;
  for (let i = 0; i < 40; i++) {
    const novy = kolo.obnov(HODNOTY.mezeraMs + 1, 0).novy!;
    assert.notEqual(novy.jidlo, posledni);
    posledni = novy.jidlo;
    kolo.kousek = null;
  }
});

test("zlatý kousek dá bonus navíc", () => {
  const kolo = new KoloKrup();
  naPrkenko(kolo, "jahoda", true);
  kolo.poloz("zelenina");
  assert.equal(kolo.body, HODNOTY.bodySpravne + HODNOTY.bonusZlate);
});

test("tři chyby = konec", () => {
  const kolo = new KoloKrup();
  for (let i = 0; i < HODNOTY.zivoty; i++) { naPrkenko(kolo, "chleba"); kolo.poloz("zelenina"); }
  assert.ok(kolo.prohra);
  assert.equal(kolo.nejcastejsiChyba(), "spatnaCast");
});
