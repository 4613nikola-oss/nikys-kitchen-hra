// Minihra Mňam!: Tečka se kutálí po kostkovaném ubruse a jí suroviny z receptu.
// Každá snězená se jí připojí za záda jako vagónek. Když se kousne do ocasu, ocas upadne
// a stojí to srdíčko. Ovládá se tahem prstu (myši) nebo šipkami / WASD.
// Tři chody: ovocné smoothie → salát se slánkami → zelené smoothie se zlatými surovinami.
// Na začátku každého chodu se Tečka rozjede až po prvním pokynu – hráč má čas se rozkoukat.
// Pravidla a čísla obtížnosti jsou v src/housenka/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import {
  HODNOTY, KoloHousenky, delkaKroku,
  type Bod, type DruhChyby, type Smer, type Udalost,
} from "../housenka/pravidla";
import { NAVRH, PRESAH, STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { ukazBody, ukazCitoslovce, ukazVelkyNapis } from "../ui/efekty";
import { vytvorKartuReceptu, type KartaReceptu } from "../ui/kartaReceptu";
import { ukazKonecKola } from "../ui/konecKola";
import { vytvorListu, type Lista } from "../ui/lista";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { vytvorObrazekSuroviny } from "../ui/obrazekSuroviny";
import { ukazPredelChodu } from "../ui/predelChodu";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorObrazekSrdce } from "../ui/srdicka";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const BUNKA = 52;                                        // velikost políčka ubrusu (px)
const UBRUS = {
  x: (NAVRH.sirka - HODNOTY.pole.sloupce * BUNKA) / 2,   // levý horní roh
  y: 290,
  stin: 8,
};
const STUL_Y = 272;                                      // horní hrana stolu pod ubrusem
const NAPOVEDA_Y = 250;
const VELIKOST_TECKY = 64;
const VAGONEK = { polomer: 23, velikostSuroviny: 0.4 };
const VELIKOST_JIDLA = 0.5;
const BLIKANI_OD_MS = 1500;                              // jídlo, které brzy zmizí, bliká
const TAH_PRSTEM = 30;                                   // px – od kolika je pohyb prstem tah
const ZRYCHLENI_V_SEKUNDE = 25;                          // kdy se v každém chodu ukáže „rychleji!“
const PRESTAVKA_PRED_PREDELEM = 900;                     // ms – chvilka na oslavu, než se ukáže další chod
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };           // terakota pro červený záblesk
const KLIC_NAVODU = "hra-housenka-navod-videno";

type TextyHousenky = Texty["housenka"];

/** Odkud kam se článek těla během kroku posouvá (skok = přejezd přes okraj ubrusu) */
interface Presun {
  z: Bod;
  na: Bod;
  skok: boolean;
}

/** Střed políčka v bodech návrhu */
function stredPolicka(bod: Bod): { x: number; y: number } {
  return { x: UBRUS.x + bod.x * BUNKA + BUNKA / 2, y: UBRUS.y + bod.y * BUNKA + BUNKA / 2 };
}

const klicBodu = (bod: Bod) => `${bod.x},${bod.y}`;

export class Housenka extends Phaser.Scene {
  private t!: TextyHousenky;
  private kolo!: KoloHousenky;
  private lista!: Lista;
  private recept!: KartaReceptu;
  private skonceno = false;
  /** Hra běží (ne když je otevřený návod nebo přestávka mezi chody) */
  private bezi = false;
  /** Tečka se rozjede až po prvním pokynu */
  private rozjeto = false;

  // čas – počítá se zvlášť pro každý chod
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private doKroku = 0;
  private delkaTohotoKroku = 1;
  private zrychleniUkazano = false;
  private zkazenaUkazana = false;

  // co je vidět
  private tecka!: Phaser.GameObjects.Image;
  private vagonky: Phaser.GameObjects.Container[] = [];
  private presuny: Presun[] = [];
  private jidla = new Map<number, Phaser.GameObjects.Container>();
  private slanky = new Map<string, Phaser.GameObjects.Container>();
  private napoveda!: Phaser.GameObjects.Text;
  private navratNalady?: Phaser.Time.TimerEvent;
  private zacatekTahu?: { x: number; y: number };

  constructor() {
    super("Housenka");
  }

  preload() {
    nactiTecku(this, NALADY, VELIKOST_TECKY);
    nactiObrazkySurovin(this, 96);
  }

  create() {
    this.t = texty(nactiJazyk()).housenka;
    this.kolo = new KoloHousenky();
    this.skonceno = false;
    this.bezi = false;
    this.zkazenaUkazana = false;
    this.vagonky = [];
    this.jidla.clear();
    this.slanky.clear();
    this.zacatekTahu = undefined;

    vycentrujKameru(this, "nahore");
    this.vytvorStulAUbrus();
    this.lista = vytvorListu(this, this.t, HODNOTY.zivoty, {
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.napoveda = this.add.text(STRED.x, NAPOVEDA_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "28px", color: BARVY_TEXTU.zelena, align: "center",
      wordWrap: { width: NAVRH.sirka - 80 },
    }).setOrigin(0.5);
    this.tecka = this.add.image(0, 0, klicTecky("ahoj", VELIKOST_TECKY)).setDepth(4);
    this.nastavOvladani();
    this.pripravChod();

    // návod se sám ukáže jen napoprvé
    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else this.otevriNavod();
  }

  /** Phaser volá každý snímek (asi 60× za sekundu); `delta` = ms od minulého snímku */
  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi || !this.rozjeto) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;

    this.doKroku -= delta;
    if (this.doKroku <= 0) this.udelejKrok(uplynulo);
    if (this.skonceno || !this.bezi) return;
    this.posunTelo();
    this.obnovJidla(delta);
    this.blikejJidla();
    this.hlidejCas(uplynulo);
  }

  /** Návod přes hru; Tečka i čas mezitím stojí */
  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  private navod(): Navod {
    const { nadpis, zacit } = this.t.navod;
    const kroky = hrajeSePrstem() ? this.t.navod.kroky : this.t.navod.krokyKlavesy;
    const obrazky = [
      () => this.add.image(0, 0, klicTecky("radost", VELIKOST_TECKY)).setScale(1.3),
      () => vytvorObrazekSuroviny(this, 0, 0, "listy", true),
      () => this.vytvorVagonek("jahoda", 0, 0).setScale(1.5),
      () => vytvorObrazekSrdce(this),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  /** Dřevěný stůl (sahá až k okrajům okna) a na něm kostkovaný ubrus se stínem a obrysem */
  private vytvorStulAUbrus() {
    const vyskaStolu = NAVRH.vyska - STUL_Y + PRESAH;
    this.add.rectangle(STRED.x, STUL_Y + vyskaStolu / 2, NAVRH.sirka + 2 * PRESAH, vyskaStolu, BARVY.drevo)
      .setStrokeStyle(4, BARVY.inkoust);

    const { sloupce, radky } = HODNOTY.pole;
    const sirka = sloupce * BUNKA;
    const vyska = radky * BUNKA;
    const stredX = UBRUS.x + sirka / 2;
    const stredY = UBRUS.y + vyska / 2;
    this.add.rectangle(stredX + UBRUS.stin, stredY + UBRUS.stin, sirka, vyska, BARVY.inkoust);
    this.add.rectangle(stredX, stredY, sirka, vyska, BARVY.bila);
    const kostky = this.add.graphics().fillStyle(BARVY.ruzova);
    for (let y = 0; y < radky; y++) {
      for (let x = 0; x < sloupce; x++) {
        if ((x + y) % 2 === 1) kostky.fillRect(UBRUS.x + x * BUNKA, UBRUS.y + y * BUNKA, BUNKA, BUNKA);
      }
    }
    this.add.rectangle(stredX, stredY, sirka, vyska).setStrokeStyle(5, BARVY.inkoust);
  }

  /** Vagónek: mátové kolečko a v něm snězená surovina */
  private vytvorVagonek(surovina: Surovina, x: number, y: number): Phaser.GameObjects.Container {
    return this.add.container(x, y, [
      this.add.circle(0, 0, VAGONEK.polomer, BARVY.mata).setStrokeStyle(3, BARVY.inkoust),
      this.add.image(0, 0, klicSuroviny(surovina)).setScale(VAGONEK.velikostSuroviny),
    ]).setDepth(3);
  }

  /** Slánka: bílá baňka s tmavým víčkem a dírkami (pozná se tvarem) */
  private vytvorSlanku(bod: Bod): Phaser.GameObjects.Container {
    const { x, y } = stredPolicka(bod);
    return this.add.container(x, y, [
      this.add.rectangle(0, 6, 28, 30, BARVY.bila).setRounded(8).setStrokeStyle(3, BARVY.inkoust),
      this.add.rectangle(0, -13, 24, 12, BARVY.inkoust).setRounded(4),
      this.add.circle(-5, -14, 2, BARVY.bila),
      this.add.circle(5, -14, 2, BARVY.bila),
      this.add.circle(0, -11, 2, BARVY.bila),
    ]).setDepth(2);
  }

  // ——— Chody ———

  /** Postaví chod: recept, Tečka uprostřed, slánky, první jídlo; čeká na první pokyn */
  private pripravChod() {
    this.recept?.znic();
    this.recept = vytvorKartuReceptu(this, this.t.recepty[this.kolo.chod.nazev], this.kolo.recept);
    this.uklidUbrus();

    this.rozjeto = false;
    this.uplynuloMs = 0;
    this.zbyvaSekund = this.kolo.chod.delka;
    this.doKroku = 0;
    this.zrychleniUkazano = false;

    const hlava = this.kolo.telo[0];
    const { x, y } = stredPolicka(hlava);
    this.tecka.setPosition(x, y).setTexture(klicTecky("ahoj", VELIKOST_TECKY));
    this.presuny = [{ z: hlava, na: hlava, skok: false }];
    for (const bod of this.kolo.slanky) this.slanky.set(klicBodu(bod), this.vytvorSlanku(bod));
    this.obnovJidla(0);
    this.napoveda.setText(hrajeSePrstem() ? this.t.start : this.t.startKlavesy);
    this.lista.nastavZivoty(this.kolo.zivoty);
    this.obnovListu();
  }

  /** Z ubrusu zmizí vagónky, jídlo i slánky */
  private uklidUbrus() {
    this.vagonky.forEach((v) => v.destroy());
    this.vagonky = [];
    this.jidla.forEach((j) => j.destroy());
    this.jidla.clear();
    this.slanky.forEach((s) => s.destroy());
    this.slanky.clear();
  }

  /** Recept chodu je hotový: bonus za čas, oslava, přestávka a další chod (nebo konec) */
  private dokonciChod() {
    if (this.skonceno || this.kolo.prohra) return;
    if (this.kolo.vsechnoHotovo) { this.skonci(); return; }

    this.bezi = false;
    this.kolo.pripoctiBonus(this.zbyvaSekund);
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky("slavi", VELIKOST_TECKY));
    ukazVelkyNapis(this, STRED.y, this.t.chody.hotovo);

    this.time.delayedCall(PRESTAVKA_PRED_PREDELEM, () => {
      const zivotyPred = this.kolo.zivoty;
      this.kolo.dalsiChod();
      const { nazev } = this.kolo.chod;
      ukazPredelChodu(this, {
        nadpis: doplnText(this.t.chody.nadpis, { n: this.kolo.cisloChodu }),
        nazev: this.t.chody.nazvy[nazev],
        popis: this.t.chody.popisy[nazev],
        pokracovat: this.t.chody.pokracovat,
      }, () => {
        this.pripravChod();
        if (this.kolo.zivoty > zivotyPred) this.napoveda.setText(this.t.chody.srdicko);
        this.bezi = true;
      });
    });
  }

  // ——— Ovládání ———

  private nastavOvladani() {
    const klavesy: [string, Smer][] = [
      ["UP", "nahoru"], ["W", "nahoru"], ["DOWN", "dolu"], ["S", "dolu"],
      ["LEFT", "vlevo"], ["A", "vlevo"], ["RIGHT", "vpravo"], ["D", "vpravo"],
    ];
    for (const [klavesa, smer] of klavesy) {
      this.input.keyboard?.on(`keydown-${klavesa}`, () => this.pokyn(smer));
    }
    // tah prstem nebo myší: rozhoduje, kterým směrem se táhlo víc
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (u: Phaser.Input.Pointer) => { this.zacatekTahu = { x: u.x, y: u.y }; });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => { this.zacatekTahu = undefined; });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (u: Phaser.Input.Pointer) => {
      if (!u.isDown || !this.zacatekTahu) return;
      const dx = u.x - this.zacatekTahu.x;
      const dy = u.y - this.zacatekTahu.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < TAH_PRSTEM) return;
      if (Math.abs(dx) > Math.abs(dy)) this.pokyn(dx > 0 ? "vpravo" : "vlevo");
      else this.pokyn(dy > 0 ? "dolu" : "nahoru");
      this.zacatekTahu = { x: u.x, y: u.y };   // další tah se měří odsud – jde zatáčet bez zvednutí prstu
    });
  }

  /** Hráč chce jet daným směrem; první pokyn Tečku rozjede */
  private pokyn(smer: Smer) {
    if (this.skonceno || !this.bezi) return;
    this.kolo.zatoc(smer);
    if (!this.rozjeto) {
      this.rozjeto = true;
      this.napoveda.setText(this.t.napovedy[this.kolo.chod.nazev]);
    }
  }

  // ——— Co se děje každý snímek ———

  /** Tečka se posune o políčko; podle toho, co se stalo, se přidají nebo uberou vagónky */
  private udelejKrok(uplynulo: number) {
    const predtim = this.kolo.telo.map((b) => ({ ...b }));
    const udalosti = this.kolo.krok();
    this.delkaTohotoKroku = delkaKroku(this.kolo.chod, uplynulo);
    this.doKroku += this.delkaTohotoKroku;
    if (this.doKroku <= 0) this.doKroku = this.delkaTohotoKroku;

    const rostla = udalosti.some((u) => u.druh === "snedla" && u.vysledek === "spravne");
    if (rostla) {
      const pozice = stredPolicka(predtim[0]);
      this.vagonky.unshift(this.vytvorVagonek(this.kolo.vagonky[0], pozice.x, pozice.y));
    }
    this.spocitejPresuny(predtim, rostla);
    for (const udalost of udalosti) this.zareaguj(udalost);
  }

  /** Odkud kam se který článek těla během kroku posune */
  private spocitejPresuny(predtim: Bod[], rostla: boolean) {
    this.presuny = this.kolo.telo.map((na, i) => {
      // když Tečka roste, tělo stojí a jen hlava popojede; jinak každý článek jede na místo předchozího
      const z = rostla && i > 0 ? na : (predtim[i] ?? na);
      const skok = Math.abs(z.x - na.x) > 1 || Math.abs(z.y - na.y) > 1;
      return { z, na, skok };
    });
  }

  /** Plynulý pohyb mezi políčky (při přejezdu přes okraj článek přeskočí) */
  private posunTelo() {
    const kolik = Phaser.Math.Clamp(1 - this.doKroku / this.delkaTohotoKroku, 0, 1);
    const objekty: Phaser.GameObjects.Components.Transform[] = [this.tecka, ...this.vagonky];
    objekty.forEach((objekt, i) => {
      const presun = this.presuny[i];
      if (!presun) return;
      const z = stredPolicka(presun.z);
      const na = stredPolicka(presun.na);
      if (presun.skok) objekt.setPosition(na.x, na.y);
      else objekt.setPosition(Phaser.Math.Linear(z.x, na.x, kolik), Phaser.Math.Linear(z.y, na.y, kolik));
    });
  }

  /** Staré jídlo zmizí, nové se objeví (s „vyskočením“) */
  private obnovJidla(delta: number) {
    const { zmizela, pribyla } = this.kolo.obnovJidla(delta, this.uplynuloMs / 1000);
    for (const jidlo of zmizela) this.odeberJidlo(jidlo.id, false);
    for (const jidlo of pribyla) {
      const { x, y } = stredPolicka(jidlo.bod);
      const obrazek = vytvorObrazekSuroviny(this, x, y, jidlo.surovina, jidlo.zkazena, jidlo.zlata)
        .setScale(VELIKOST_JIDLA).setDepth(2);
      if (!chceOmezitPohyb()) {
        this.tweens.add({ targets: obrazek, scale: { from: 0, to: VELIKOST_JIDLA }, duration: 200, ease: "Back.out" });
      }
      this.jidla.set(jidlo.id, obrazek);
      if (jidlo.zkazena && !this.zkazenaUkazana) {
        this.zkazenaUkazana = true;
        this.napoveda.setText(this.t.varovaniZkazene);
      }
    }
  }

  /** Jídlo, které brzy zmizí, bliká (bez animací je jen průhlednější) */
  private blikejJidla() {
    for (const jidlo of this.kolo.jidla) {
      const obrazek = this.jidla.get(jidlo.id);
      if (!obrazek) continue;
      if (jidlo.zbyvaMs > BLIKANI_OD_MS) { obrazek.setAlpha(1); continue; }
      const pruhledne = chceOmezitPohyb() || Math.floor(jidlo.zbyvaMs / 150) % 2 === 0;
      obrazek.setAlpha(pruhledne ? 0.5 : 1);
    }
  }

  private odeberJidlo(id: number, snedeno: boolean) {
    const obrazek = this.jidla.get(id);
    if (!obrazek) return;
    this.jidla.delete(id);
    if (chceOmezitPohyb()) { obrazek.destroy(); return; }
    this.tweens.add({
      targets: obrazek, scale: snedeno ? 0 : 0.1, alpha: 0, duration: snedeno ? 120 : 200, onComplete: () => obrazek.destroy(),
    });
  }

  /** Odpočet celých sekund chodu; v polovině „rychleji!“ */
  private hlidejCas(uplynulo: number) {
    const zbyva = Math.max(0, Math.ceil(this.kolo.chod.delka - uplynulo));
    if (zbyva !== this.zbyvaSekund) {
      this.zbyvaSekund = zbyva;
      this.obnovListu();
    }
    if (uplynulo >= ZRYCHLENI_V_SEKUNDE && !this.zrychleniUkazano) {
      this.zrychleniUkazano = true;
      ukazVelkyNapis(this, STRED.y, this.t.zrychluje, BARVY_TEXTU.terakota);
    }
    if (zbyva === 0) this.skonci();
  }

  // ——— Hra ———

  private zareaguj(udalost: Udalost) {
    const hlava = stredPolicka(this.kolo.telo[0]);
    if (udalost.druh === "kousla") {
      this.upadniVagonky(udalost.odpadlo.length);
      ukazCitoslovce(this, hlava.x, hlava.y - 50, this.t.au, BARVY.ruzova);
      this.ukazChybu(this.t.kousnuti, hlava);
      return;
    }
    if (udalost.druh === "slanka") {
      this.odletiSlanka(udalost.bod);
      ukazCitoslovce(this, hlava.x, hlava.y - 50, this.t.hepci, BARVY.bila);
      this.ukazChybu(this.t.slanka, hlava);
      return;
    }

    this.odeberJidlo(udalost.jidlo.id, true);
    if (udalost.vysledek !== "spravne") {
      this.ukazChybu(this.t[udalost.vysledek], hlava);
      return;
    }
    const citoslovce = udalost.jidlo.zlata ? this.t.zlata : Phaser.Utils.Array.GetRandom(this.t.citoslovce);
    ukazCitoslovce(this, hlava.x, hlava.y - 50, citoslovce);
    const body = HODNOTY.bodySpravne
      + (this.kolo.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0)
      + (udalost.jidlo.zlata ? HODNOTY.bonusZlata : 0);
    ukazBody(this, hlava.x, hlava.y - 40, body);
    this.nalada("radost");
    if (this.kolo.kombo >= HODNOTY.komboOd) {
      ukazVelkyNapis(this, STRED.y + 60, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
    }
    this.recept.obnov((s) => this.kolo.mame(s));
    this.obnovListu();
    if (this.kolo.hotovo) this.dokonciChod();
  }

  /** Ocas za kousnutím upadne: vagónky spadnou a zmizí */
  private upadniVagonky(pocet: number) {
    const odpadle = this.vagonky.splice(this.vagonky.length - pocet, pocet);
    for (const vagonek of odpadle) {
      if (chceOmezitPohyb()) { vagonek.destroy(); continue; }
      this.tweens.add({
        targets: vagonek, y: vagonek.y + 60, angle: Phaser.Math.Between(-90, 90), alpha: 0, duration: 450, ease: "Quad.in",
        onComplete: () => vagonek.destroy(),
      });
    }
    this.presuny = this.presuny.slice(0, this.kolo.telo.length);
  }

  /** Tečka vrazila do slánky: slánka odletí a zmizí */
  private odletiSlanka(bod: Bod) {
    const slanka = this.slanky.get(klicBodu(bod));
    if (!slanka) return;
    this.slanky.delete(klicBodu(bod));
    if (chceOmezitPohyb()) { slanka.destroy(); return; }
    this.tweens.add({
      targets: slanka, y: slanka.y - 80, angle: 200, alpha: 0, duration: 500, ease: "Quad.out", onComplete: () => slanka.destroy(),
    });
  }

  /** Chybu už započítala pravidla: srdíčko pukne, záblesk, třesení, Tečka „jejda“ */
  private ukazChybu(hlaska: string, kde: { x: number; y: number }) {
    this.lista.nastavZivoty(this.kolo.zivoty);
    this.obnovListu();
    this.napoveda.setText(hlaska);
    this.nalada("jejda");
    ukazBody(this, kde.x, kde.y - 40, HODNOTY.bodyChyba);
    if (!chceOmezitPohyb()) {
      this.cameras.main.shake(260, 0.012);
      this.cameras.main.flash(180, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
    }
    if (this.kolo.prohra) this.skonci();
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  private nalada(nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, VELIKOST_TECKY));
    this.navratNalady?.remove();
    this.navratNalady = this.time.delayedCall(700, () => {
      if (!this.skonceno) this.tecka.setTexture(klicTecky("ahoj", VELIKOST_TECKY));
    });
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    if (this.kolo.vsechnoHotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy();
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", VELIKOST_TECKY));

    let nadpis = this.t.konecCas;
    if (this.kolo.vsechnoHotovo) nadpis = this.t.konecHotovo;
    else if (this.kolo.prohra) nadpis = this.t.konecZivoty;

    this.time.delayedCall(800, () => ukazKonecKola(this, {
      nadpis,
      hodnoceni: this.t.konecHvezdy[hvezdy],
      souhrn: doplnText(this.t.konecSouhrn, { body: this.kolo.body, chyby: this.kolo.chyby }),
      coSePokazilo: this.coSePokazilo(),
      tip: this.tipNaPriste(),
      hvezdy,
      popisZnovu: this.t.znovu,
      popisMenu: this.t.menu,
      poZnovu: () => this.scene.restart(),
      poMenu: () => this.scene.start("Uvod"),
    }));
  }

  private coSePokazilo(): string {
    const druhy = Object.entries(this.kolo.chybyPodleDruhu) as [DruhChyby, number][];
    const seznam = druhy.filter(([, pocet]) => pocet > 0)
      .map(([druh, pocet]) => doplnText(this.t.druhyChyb[druh], { n: pocet }))
      .join(" · ");
    return seznam ? doplnText(this.t.konecCoSePokazilo, { seznam }) : "";
  }

  private tipNaPriste(): string {
    const chyba = this.kolo.nejcastejsiChyba();
    if (chyba) return this.t.tipy[chyba];
    return this.kolo.vsechnoHotovo ? "" : this.t.tipy.cas;
  }
}
