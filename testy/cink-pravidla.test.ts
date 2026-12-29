// Testy pravidel minihry Cink!. Spuštění: docker compose run --rm --no-deps hra npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHODY, HODNOTY, KoloCink, type Nabidka } from "../src/cink/pravidla.ts";

const [NAKUP, SEZONA, SMENA] = CHODY;

/** Položí na stánek konkrétní zboží */
function poloz(kolo: KoloCink, stanek: number, nabidka: Partial<Nabidka> & Pick<Nabidka, "surovina">) {
  kolo.nabidky[stanek] = { id: 900 + stanek, cena: 1, platidlo: "mince", puvod: "trh", zbyvaMs: 9999, ...nabidka };
}

test("hra má tři chody, celkem aspoň 2,5 minuty", () => {
  assert.equal(CHODY.length, 3);
  assert.ok(CHODY.reduce((s, chod) => s + chod.delka, 0) >= 150);
});

test("v žádném chodu není zboží zároveň na seznamu i chyták", () => {
  for (const chod of CHODY) {
    for (const chytak of chod.chytaky) assert.ok(!(chytak in chod.seznam), `${chod.nazev}: ${chytak}`);
  }
});

test("v každém chodu je čím zaplatit celý seznam i za běžnou cenu", () => {
  for (const chod of CHODY) {
    const kusu = Object.values(chod.seznam).reduce((s, n) => s + (n ?? 0), 0);
    const naPlaceni = chod.penize + Object.values(chod.zahonek).reduce((s, n) => s + (n ?? 0), 0);
    assert.ok(naPlaceni >= kusu * HODNOTY.cena.od, chod.nazev);
  }
});

test("koupě potřebného: zaplatí, přidá do košíku a dá body", () => {
  const kolo = new KoloCink();
  poloz(kolo, 0, { surovina: "rajce", cena: 2 });
  assert.equal(kolo.kup(0), "spravne");
  assert.equal(kolo.mam("mince"), NAKUP.penize - 2);
  assert.equal(kolo.vKosiku("rajce"), 1);
  assert.equal(kolo.body, HODNOTY.bodySpravne);
  assert.equal(kolo.nabidky[0], null);
});

test("zbytečný nákup stojí peníze i body", () => {
  const kolo = new KoloCink();
  kolo.body = 20;
  poloz(kolo, 0, { surovina: "banan", cena: 2 });
  assert.equal(kolo.kup(0), "nepatri");
  assert.equal(kolo.mam("mince"), NAKUP.penize - 2);
  assert.equal(kolo.body, 20 + HODNOTY.bodyChyba);
  assert.equal(kolo.chybyPodleDruhu.nepatri, 1);
});

test("když už je něčeho dost, je to chyba navíc", () => {
  const kolo = new KoloCink();
  poloz(kolo, 0, { surovina: "syr" });
  kolo.kup(0);
  poloz(kolo, 0, { surovina: "syr" });
  assert.equal(kolo.kup(0), "uzDost");
});

test("na co Tečka nemá, to nekoupí a nic se nestane", () => {
  const kolo = new KoloCink();
  kolo.penezenka.set("mince", 1);
  poloz(kolo, 0, { surovina: "rajce", cena: 2 });
  assert.equal(kolo.kup(0), "nemasNa");
  assert.equal(kolo.mam("mince"), 1);
  assert.ok(kolo.nabidky[0]);
});

test("prázdný stánek: nic", () => {
  const kolo = new KoloCink();
  assert.equal(kolo.kup(1), "nic");
});

test("prohra, když už není čím zaplatit zbytek seznamu", () => {
  const kolo = new KoloCink();
  assert.equal(kolo.prohra, false);
  kolo.penezenka.set("mince", kolo.zbyvaKusu - 1);
  assert.equal(kolo.prohra, true);
});

test("stánky se zaplní a aspoň jeden má potřebné zboží", () => {
  const kolo = new KoloCink();
  const zmenene = kolo.obnovNabidky(16, 0, () => 0.99);
  assert.equal(zmenene.length, HODNOTY.pocetStanku);
  assert.ok(kolo.nabidky.some((n) => n && n.surovina in NAKUP.seznam));
});

test("staré zboží zmizí a přijde nové", () => {
  const kolo = new KoloCink();
  kolo.obnovNabidky(16, 0);
  const pred = kolo.nabidky.map((n) => n!.id);
  kolo.obnovNabidky(NAKUP.vydrzNabidky.od + 10, 1);
  const po = kolo.nabidky.map((n) => n!.id);
  assert.ok(pred.every((id, i) => id !== po[i]));
});

test("sezóna: potřebné zboží je z farmy za 1, nebo z dovozu za 3; farma dá bonus", () => {
  const kolo = new KoloCink([SEZONA]);
  kolo.obnovNabidky(16, 0);
  for (const n of kolo.nabidky) {
    if (n && n.surovina in SEZONA.seznam) {
      assert.ok((n.puvod === "farma" && n.cena === 1) || (n.puvod === "dovoz" && n.cena === 3));
    }
  }
  poloz(kolo, 0, { surovina: "jahoda", puvod: "farma" });
  kolo.kup(0);
  assert.equal(kolo.body, HODNOTY.bodySpravne + HODNOTY.bonusFarma);
  poloz(kolo, 0, { surovina: "jahoda", puvod: "dovoz", cena: 3 });
  kolo.kup(0);
  assert.equal(kolo.dovozu, 1);
});

test("směna: peníze nejsou, platí se úrodou ze záhonku", () => {
  const kolo = new KoloCink([SMENA]);
  assert.equal(kolo.mam("mince"), 0);
  assert.equal(kolo.mam("mrkev"), SMENA.zahonek.mrkev);
  kolo.obnovNabidky(16, 0);
  assert.ok(kolo.nabidky.every((n) => n && n.platidlo !== "mince"));
  poloz(kolo, 0, { surovina: "jahoda", platidlo: "mrkev", cena: 2 });
  assert.equal(kolo.kup(0), "spravne");
  assert.equal(kolo.mam("mrkev"), (SMENA.zahonek.mrkev ?? 0) - 2);
});

test("další chod: nová peněženka a prázdný košík; hvězda za každý chod", () => {
  const kolo = new KoloCink();
  for (const [surovina, kolik] of Object.entries(NAKUP.seznam)) {
    for (let i = 0; i < (kolik ?? 0); i++) { poloz(kolo, 0, { surovina: surovina as Nabidka["surovina"] }); kolo.kup(0); }
  }
  assert.ok(kolo.hotovo);
  assert.equal(kolo.hvezdy(), 1);
  kolo.dalsiChod();
  assert.equal(kolo.mam("mince"), SEZONA.penize);
  assert.equal(kolo.zbyvaKusu, 7);
});

test("bonus za ušetřené peníze a zbylý čas", () => {
  const kolo = new KoloCink();
  kolo.pripoctiBonus(10);
  assert.equal(kolo.body, 10 * HODNOTY.bonusZaSekundu + NAKUP.penize * HODNOTY.bonusZaUsetrene);
});
