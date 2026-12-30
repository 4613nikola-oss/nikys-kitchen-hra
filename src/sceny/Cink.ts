// Minihra Cink!: Tečka nakupuje na trhu. Na třech stáncích se střídá zboží s cenou;
// ťuknutím na stánek (nebo klávesou 1, 2, 3 či šipkami) ho koupíš. Kupuje se podle seznamu,
// co tam není, je vyhozená útrata. Kolo má tři chody: nákup → letní trh (farma vs. dovoz) →
// směna (platí se úrodou ze záhonku). Pravidla jsou v src/cink/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { klicIkony, nactiIkony } from "../ikony";
import { NAVRH, PRESAH, STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVelkyNapis } from "../ui/efekty";
import { vytvorKartuReceptu, type KartaReceptu } from "../ui/kartaReceptu";
import { ukazKonecKola } from "../ui/konecKola";
import { vytvorListu, type Lista } from "../ui/lista";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { ukazPredelChodu } from "../ui/predelChodu";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { HODNOTY, KoloCink, type DruhChyby, type Nabidka, type Platidlo, type Vysledek } from "../cink/pravidla";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const PENEZENKA_Y = 254;
const PENEZENKA = { vyska: 50, okraj: 18, meritkoUrody: 0.6 };   // bílý rámeček s penězi nebo úrodou
const DLAZBA_Y = 285;                                  // horní hrana dlážděného náměstí
const STANEK = { y: 535, sirka: 206, rozestup: 228, markyzaY: -165, markyzaVyska: 56, pruhy: 6, pultY: 70, pultVyska: 56 };
const ZBOZI = { y: -22, meritko: 1.1 };                // poloha zboží na stánku (od středu stánku)
const CEDULKA = { y: 72, sirka: 112, vyska: 58, popisekY: -17, cenaY: 9 };   // cedulka s nápisem CENA a cenou
const PUVOD_Y = -96;                                   // štítek Z FARMY / DOVOZ
const ODPOCET = { y: 124, sirka: 160, vyska: 12 };     // ubývající čas zboží
const KOSIK = { x: 600, y: 850, sirka: 150, hloubka: 64 };
const TECKA = { x: 90, y: 848, velikost: 130 };
const BUBLINA = { x: 340, y: 800, sirka: 330 };
const VELIKOST_OBRAZKU = 96;
const VELIKOST_IKONY = 40;
const PRESTAVKA_PRED_PREDELEM = 900;
const DOBA_BUBLINY = 2600;
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };
const KLIC_NAVODU = "hra-cink-navod-videno";
// klávesy pro stánky zleva doprava: 1, 2, 3 a šipky vlevo, dolů, vpravo
const KLAVESY_STANKU = [["ONE", "LEFT"], ["TWO", "DOWN"], ["THREE", "RIGHT"]] as const;

type TextyCink = Texty["cink"];

/** Jeden stánek na obrazovce: co je vidět, mění se se zbožím */
interface Stanek {
  kontejner: Phaser.GameObjects.Container;
  zbozi: Phaser.GameObjects.Image;
  cenaText: Phaser.GameObjects.Text;
  cenaIkona: Phaser.GameObjects.Image;
  cedulka: Phaser.GameObjects.Container;
  puvod: Phaser.GameObjects.Text;
  odpocet: Phaser.GameObjects.Rectangle;
  /** id zboží, které stánek právě ukazuje (aby se nepřekreslovalo zbytečně) */
  idZbozi: number;
  /** jestli na zboží stačí peníze nebo úroda (null = zatím nezjištěno) */
  mamNa: boolean | null;
}

export class Cink extends Phaser.Scene {
  private t!: TextyCink;
  private kolo!: KoloCink;
  private lista!: Lista;
  private seznam!: KartaReceptu;
  private stanky: Stanek[] = [];
  private penezenka!: Phaser.GameObjects.Container;
  private kosik!: Phaser.GameObjects.Container;
  private skonceno = false;
  private bezi = false;

  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private farmaUkazana = false;
  private dovozUkazan = false;
  private drahoUkazano = false;
  private drazsichNakupu = 0;     // kolikrát hráč koupil za vyšší cenu, i když to bývá levněji

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Cink");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, VELIKOST_OBRAZKU);
    nactiIkony(this, ["mince"], VELIKOST_IKONY);
  }

  create() {
    this.t = texty(nactiJazyk()).cink;
    this.kolo = new KoloCink();
    this.stanky = [];
    this.skonceno = false;
    this.bezi = false;
    this.farmaUkazana = false;
    this.dovozUkazan = false;
    this.drahoUkazano = false;
    this.drazsichNakupu = 0;
    this.zacniCasChodu();

    vycentrujKameru(this, "nahore");
    this.vytvorNamesti();
    this.lista = vytvorListu(this, this.t, 0, {     // srdíčka tu nejsou – hlídají se peníze
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.vytvorSeznam();
    this.penezenka = this.add.container(STRED.x, PENEZENKA_Y);
    this.obnovPenezenku();
    this.vytvorStanky();
    this.vytvorKosik();
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
    this.obnovListu();
    this.ovladaniKlavesnici();
    this.rekni(hrajeSePrstem() ? this.t.start : this.t.startKlavesy, "ahoj");

    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;
    for (const i of this.kolo.obnovNabidky(delta, uplynulo)) this.ukazZbozi(i);
    this.posunOdpocty();
    this.hlidejCas(uplynulo);
  }

  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  private navod(): Navod {
    const { nadpis, zacit } = this.t.navod;
    const kroky = hrajeSePrstem() ? this.t.navod.kroky : this.t.navod.krokyKlavesy;
    const obrazky = [
      () => this.add.image(0, 0, klicIkony("mince", VELIKOST_IKONY)).setScale(1.6),
      () => this.add.image(0, 0, klicSuroviny("rajce")),
      () => this.add.image(0, 0, klicSuroviny("jahoda")),
      () => this.add.image(0, 0, klicSuroviny("mrkev")),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  /** Dlážděné náměstí – sahá přes okraje návrhu až k okrajům okna */
  private vytvorNamesti() {
    const sirka = NAVRH.sirka + 2 * PRESAH;
    const vyska = NAVRH.vyska - DLAZBA_Y + PRESAH;
    this.add.rectangle(STRED.x, DLAZBA_Y + vyska / 2, sirka, vyska, BARVY.mata);
    this.add.rectangle(STRED.x, DLAZBA_Y, sirka, 6, BARVY.inkoust);
  }

  private vytvorSeznam() {
    this.seznam = vytvorKartuReceptu(this, this.t.seznamy[this.kolo.chod.nazev], this.kolo.seznam);
  }

  /** „V peněžence: (mince) 12“, ve směně „Na výměnu: (mrkev) 5 (rajče) 4“ */
  private obnovPenezenku() {
    this.penezenka.removeAll(true);
    const smena = this.kolo.chod.penize === 0;
    const polozky: [Platidlo, number][] = [...this.kolo.penezenka.entries()];
    const popis = this.add.text(0, 0, smena ? this.t.uroda : this.t.penezenka, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(1, 0.5);
    this.penezenka.add(popis);
    let x = 16;
    for (const [platidlo, kolik] of polozky) {
      const ikona = this.ikonaPlatidla(platidlo).setPosition(x + 20, 0).setScale(platidlo === "mince" ? 1 : PENEZENKA.meritkoUrody);
      const pocet = this.add.text(x + 46, 0, String(kolik), {
        fontFamily: PISMA.komiks, fontSize: "36px", color: kolik > 0 ? BARVY_TEXTU.inkoust : BARVY_TEXTU.terakota,
      }).setOrigin(0, 0.5);
      this.penezenka.add([ikona, pocet]);
      x += 46 + pocet.width + 24;
    }
    // bílý rámeček kolem všeho, ať je hned vidět, čím můžeš platit; celé na střed obrazovky
    const levy = -popis.width - PENEZENKA.okraj;
    const pravy = x - 24 + PENEZENKA.okraj;
    const stred = (levy + pravy) / 2;
    this.penezenka.addAt(this.add.rectangle(stred, 0, pravy - levy, PENEZENKA.vyska, BARVY.bila)
      .setRounded(14).setStrokeStyle(4, BARVY.inkoust), 0);
    this.penezenka.setX(STRED.x - stred);
  }

  private ikonaPlatidla(platidlo: Platidlo): Phaser.GameObjects.Image {
    return platidlo === "mince"
      ? this.add.image(0, 0, klicIkony("mince", VELIKOST_IKONY))
      : this.add.image(0, 0, klicSuroviny(platidlo));
  }

  /** Tři stánky s pruhovanou markýzou, pultem, zbožím a cedulkou s cenou */
  private vytvorStanky() {
    for (let i = 0; i < HODNOTY.pocetStanku; i++) {
      const x = STRED.x + (i - (HODNOTY.pocetStanku - 1) / 2) * STANEK.rozestup;
      this.stanky.push(this.vytvorStanek(x, i));
    }
  }

  private vytvorStanek(x: number, index: number): Stanek {
    const { sirka, markyzaY, markyzaVyska, pruhy, pultY, pultVyska } = STANEK;
    const prvky: Phaser.GameObjects.GameObject[] = [];
    // tyčky markýzy
    prvky.push(this.add.rectangle(-sirka / 2 + 12, (markyzaY + pultY) / 2, 10, pultY - markyzaY, BARVY.drevo).setStrokeStyle(3, BARVY.inkoust));
    prvky.push(this.add.rectangle(sirka / 2 - 12, (markyzaY + pultY) / 2, 10, pultY - markyzaY, BARVY.drevo).setStrokeStyle(3, BARVY.inkoust));
    // pruhovaná markýza s obloučky
    const sirkaPruhu = sirka / pruhy;
    for (let p = 0; p < pruhy; p++) {
      const barva = p % 2 === 0 ? BARVY.terakota : BARVY.bila;
      const px = -sirka / 2 + sirkaPruhu * (p + 0.5);
      prvky.push(this.add.rectangle(px, markyzaY, sirkaPruhu, markyzaVyska, barva));
      prvky.push(this.add.arc(px, markyzaY + markyzaVyska / 2, sirkaPruhu / 2, 0, 180, false, barva));
    }
    prvky.push(this.add.rectangle(0, markyzaY, sirka, markyzaVyska).setStrokeStyle(4, BARVY.inkoust));
    // pult
    prvky.push(this.add.rectangle(0, pultY + pultVyska / 2, sirka, pultVyska, BARVY.drevo).setStrokeStyle(4, BARVY.inkoust));

    const zbozi = this.add.image(0, ZBOZI.y, klicSuroviny("rajce")).setScale(ZBOZI.meritko).setVisible(false);
    const puvod = this.add.text(0, PUVOD_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "22px", color: BARVY_TEXTU.bila, padding: { x: 8, y: 2 },
    }).setOrigin(0.5).setAngle(-5).setVisible(false);

    const cenaIkona = this.add.image(-22, CEDULKA.cenaY, klicIkony("mince", VELIKOST_IKONY)).setScale(0.8);
    const cenaText = this.add.text(4, CEDULKA.cenaY, "", {
      fontFamily: PISMA.komiks, fontSize: "30px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0, 0.5);
    const popisek = this.add.text(0, CEDULKA.popisekY, this.t.cena, {
      fontFamily: PISMA.text, fontStyle: "800", fontSize: "14px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5);
    const cedulka = this.add.container(0, CEDULKA.y, [
      this.add.rectangle(0, 0, CEDULKA.sirka, CEDULKA.vyska, BARVY.bila).setRounded(10).setStrokeStyle(3, BARVY.inkoust),
      popisek, cenaIkona, cenaText,
    ]).setVisible(false);

    const odpocetPozadi = this.add.rectangle(0, ODPOCET.y, ODPOCET.sirka, ODPOCET.vyska, BARVY.bila).setStrokeStyle(3, BARVY.inkoust);
    const odpocet = this.add.rectangle(-ODPOCET.sirka / 2, ODPOCET.y, ODPOCET.sirka, ODPOCET.vyska, BARVY.horcice).setOrigin(0, 0.5);

    // číslo stánku pro hru klávesnicí
    const cislo = this.add.text(-sirka / 2 + 6, pultY + pultVyska / 2, String(index + 1), {
      fontFamily: PISMA.komiks, fontSize: "26px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0, 0.5).setVisible(!hrajeSePrstem());

    const kontejner = this.add.container(x, STANEK.y, [...prvky, zbozi, puvod, cedulka, odpocetPozadi, odpocet, cislo]);
    kontejner.setSize(sirka, pultY + pultVyska - markyzaY + markyzaVyska).setInteractive({ useHandCursor: true });
    kontejner.on("pointerup", () => this.kup(index));
    return { kontejner, zbozi, cenaText, cenaIkona, cedulka, puvod, odpocet, idZbozi: 0, mamNa: null };
  }

  /** Košík vpravo dole – sem letí koupené zboží */
  private vytvorKosik() {
    const { x, y, sirka, hloubka } = KOSIK;
    const ucho = this.add.arc(0, -10, sirka / 2 - 16, 180, 360, false).setStrokeStyle(8, BARVY.inkoust);
    const telo = this.add.rectangle(0, hloubka / 2 - 10, sirka, hloubka, BARVY.drevo).setRounded(14).setStrokeStyle(5, BARVY.inkoust);
    const proplet = this.add.graphics().lineStyle(3, BARVY.inkoust, 0.5);
    for (let i = 1; i < 5; i++) proplet.lineBetween(-sirka / 2 + (sirka / 5) * i, 2 - 10, -sirka / 2 + (sirka / 5) * i, hloubka - 14);
    this.kosik = this.add.container(x, y, [ucho, telo, proplet]).setDepth(2);
  }

  /** Překreslí stánek podle zboží, které na něm teď je */
  private ukazZbozi(index: number) {
    const stanek = this.stanky[index];
    const nabidka = this.kolo.nabidky[index];
    if (!nabidka) {
      stanek.idZbozi = 0;
      stanek.zbozi.setVisible(false);
      stanek.cedulka.setVisible(false);
      stanek.puvod.setVisible(false);
      return;
    }
    if (nabidka.id === stanek.idZbozi) return;
    stanek.idZbozi = nabidka.id;
    stanek.zbozi.setTexture(klicSuroviny(nabidka.surovina)).setVisible(true);
    stanek.cenaText.setText(String(nabidka.cena));
    stanek.cenaIkona.setTexture(nabidka.platidlo === "mince" ? klicIkony("mince", VELIKOST_IKONY) : klicSuroviny(nabidka.platidlo))
      .setScale(nabidka.platidlo === "mince" ? 0.8 : 0.46);
    stanek.cedulka.setVisible(true);
    this.ukazPuvod(stanek, nabidka);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: stanek.zbozi, scale: { from: 0.2, to: ZBOZI.meritko }, duration: 220, ease: "Back.out" });
    }
  }

  /** Štítek Z FARMY (zelený) nebo DOVOZ (červený); běžné zboží ho nemá */
  private ukazPuvod(stanek: Stanek, nabidka: Nabidka) {
    if (nabidka.puvod === "trh") { stanek.puvod.setVisible(false); return; }
    const farma = nabidka.puvod === "farma";
    stanek.puvod.setText(farma ? this.t.farma : this.t.dovoz)
      .setBackgroundColor(farma ? BARVY_TEXTU.zelena : BARVY_TEXTU.terakota).setVisible(true);
    if (farma && !this.farmaUkazana) { this.farmaUkazana = true; this.rekni(this.t.farmaHlaska, "radost"); }
  }

  /** Proužek pod stánkem ukazuje, jak dlouho tam zboží ještě bude */
  private posunOdpocty() {
    const { vydrzNabidky } = this.kolo.chod;
    this.stanky.forEach((stanek, i) => {
      const nabidka = this.kolo.nabidky[i];
      const podil = nabidka ? Phaser.Math.Clamp(nabidka.zbyvaMs / vydrzNabidky.od, 0, 1) : 0;
      stanek.odpocet.setScale(podil, 1);
      this.ukazJestliMamNa(stanek, nabidka);
    });
  }

  /** Na co nemáš, má cedulku vybledlou a cenu červeně – hned vidíš, co si můžeš dovolit */
  private ukazJestliMamNa(stanek: Stanek, nabidka: Nabidka | null) {
    const mamNa = !nabidka || this.kolo.mam(nabidka.platidlo) >= nabidka.cena;
    if (mamNa === stanek.mamNa) return;      // text se překresluje jen při změně
    stanek.mamNa = mamNa;
    stanek.cedulka.setAlpha(mamNa ? 1 : 0.55);
    stanek.cenaText.setColor(mamNa ? BARVY_TEXTU.inkoust : BARVY_TEXTU.terakota);
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  private obnovSeznam() {
    this.seznam.obnov((surovina) => this.kolo.vKosiku(surovina));
  }

  // ——— Ovládání a hra ———

  private ovladaniKlavesnici() {
    const klavesnice = this.input.keyboard;
    if (!klavesnice) return;
    KLAVESY_STANKU.forEach((klavesy, i) => {
      for (const klavesa of klavesy) klavesnice.on(`keydown-${klavesa}`, () => this.kup(i));
    });
  }

  /** Hráč koupil, co je na stánku */
  private kup(index: number) {
    if (this.skonceno || !this.bezi) return;
    const nabidka = this.kolo.nabidky[index];
    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.kup(index);
    if (vysledek === "nic") return;
    const stanek = this.stanky[index];
    const x = stanek.kontejner.x;
    const y = STANEK.y + ZBOZI.y;

    if (vysledek === "nemasNa") {
      this.rekni(this.t.nemasNa, "jejda");
      if (!chceOmezitPohyb()) this.tweens.add({ targets: stanek.cedulka, x: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => stanek.cedulka.setX(0) });
      return;
    }

    this.ukazPlatbu(nabidka!, x, STANEK.y + CEDULKA.y);
    this.poslatDoKosiku(nabidka!.surovina, x, y, vysledek === "spravne");
    this.ukazZbozi(index);
    this.obnovPenezenku();
    this.obnovSeznam();
    this.zareaguj(vysledek, this.kolo.body - bodyPred, nabidka!, x, y);
    this.obnovListu();
    if (this.kolo.hotovo) this.dokonciChod();
    else if (this.kolo.prohra) this.skonci();
  }

  /** Z cedulky vyletí „−2 (mince)“ k peněžence a ta cinkne – je vidět, kolik peněz ubylo */
  private ukazPlatbu(nabidka: Nabidka, x: number, y: number) {
    const ikona = this.ikonaPlatidla(nabidka.platidlo).setScale(nabidka.platidlo === "mince" ? 0.8 : 0.46).setPosition(24, 0);
    const castka = this.add.text(-6, 0, `−${nabidka.cena}`, {
      fontFamily: PISMA.komiks, fontSize: "34px", color: BARVY_TEXTU.terakota, stroke: BARVY_TEXTU.bila, strokeThickness: 6,
    }).setOrigin(1, 0.5);
    const platba = this.add.container(x, y, [castka, ikona]).setDepth(6);
    this.tweens.add({
      targets: platba, x: STRED.x, y: PENEZENKA_Y, alpha: 0.2, duration: chceOmezitPohyb() ? 1 : 520, ease: "Quad.in",
      onComplete: () => {
        platba.destroy();
        if (!chceOmezitPohyb()) this.tweens.add({ targets: this.penezenka, scale: { from: 1.15, to: 1 }, duration: 200, ease: "Back.out" });
      },
    });
  }

  /** Koupené zboží přeletí do košíku; zbytečné zmizí s „pufnutím“ */
  private poslatDoKosiku(surovina: Surovina, x: number, y: number, spravne: boolean) {
    const letici = this.add.image(x, y, klicSuroviny(surovina)).setScale(ZBOZI.meritko).setDepth(6);
    if (!spravne) {
      this.tweens.add({ targets: letici, scale: 1.6, alpha: 0, duration: chceOmezitPohyb() ? 1 : 260, onComplete: () => letici.destroy() });
      return;
    }
    this.tweens.add({
      targets: letici, x: KOSIK.x, y: KOSIK.y, scale: 0.4, duration: chceOmezitPohyb() ? 1 : 380, ease: "Quad.in",
      onComplete: () => {
        letici.destroy();
        if (!chceOmezitPohyb()) this.tweens.add({ targets: this.kosik, scaleY: { from: 0.88, to: 1 }, duration: 220, ease: "Back.out" });
      },
    });
  }

  private zareaguj(vysledek: Exclude<Vysledek, "nic" | "nemasNa">, body: number, nabidka: Nabidka, x: number, y: number) {
    if (vysledek !== "spravne") {
      this.rekni(this.t[vysledek], "jejda");
      ukazBody(this, x, y - 40, HODNOTY.bodyChyba);
      if (!chceOmezitPohyb()) this.cameras.main.flash(160, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
      return;
    }
    ukazCitoslovce(this, x, y - 70, Phaser.Utils.Array.GetRandom(this.t.citoslovce));
    ukazBody(this, x, y - 20, body);
    if (this.kolo.kombo >= HODNOTY.komboOd) {
      ukazVelkyNapis(this, STRED.y + 120, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
    }
    const drazsi = nabidka.puvod === "trh" && nabidka.cena > HODNOTY.cena.od;
    if (drazsi) this.drazsichNakupu++;
    if (drazsi && !this.drahoUkazano) {
      this.drahoUkazano = true;      // poprvé koupeno dráž → připomenout, že to bývá i levněji
      this.rekni(doplnText(this.t.draho, { cena: nabidka.cena, levne: HODNOTY.cena.od }), "ahoj");
    } else if (nabidka.puvod === "dovoz" && !this.dovozUkazan) {
      this.dovozUkazan = true;
      this.rekni(this.t.dovozHlaska, "jejda");
    } else if (Math.random() < 0.3) {
      this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");
    } else {
      this.nalada("radost");
    }
  }

  private hlidejCas(uplynulo: number) {
    const zbyva = Math.max(0, Math.ceil(this.kolo.chod.delka - uplynulo));
    if (zbyva !== this.zbyvaSekund) {
      this.zbyvaSekund = zbyva;
      this.obnovListu();
    }
    if (zbyva === 0) this.skonci();
  }

  // ——— Chody ———

  private zacniCasChodu() {
    this.uplynuloMs = 0;
    this.zbyvaSekund = this.kolo.chod.delka;
  }

  private dokonciChod() {
    if (this.skonceno) return;
    if (this.kolo.vsechnoHotovo) { this.skonci(); return; }

    this.bezi = false;
    this.kolo.pripoctiBonus(this.zbyvaSekund);
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky("slavi", TECKA.velikost));
    ukazVelkyNapis(this, STRED.y, this.t.chody.hotovo);

    this.time.delayedCall(PRESTAVKA_PRED_PREDELEM, () => {
      this.kolo.dalsiChod();
      const { nazev } = this.kolo.chod;
      ukazPredelChodu(this, {
        nadpis: doplnText(this.t.chody.nadpis, { n: this.kolo.cisloChodu }),
        nazev: this.t.chody.nazvy[nazev],
        popis: this.t.chody.popisy[nazev],
        pokracovat: this.t.chody.pokracovat,
      }, () => this.zacniDalsiChod());
    });
  }

  private zacniDalsiChod() {
    this.seznam.znic();
    this.vytvorSeznam();
    this.obnovPenezenku();
    this.stanky.forEach((_, i) => this.ukazZbozi(i));
    this.zacniCasChodu();
    this.obnovListu();
    this.rekni(this.t.chody.start[this.kolo.chod.nazev], "radost");
    this.bezi = true;
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;

    if (this.kolo.vsechnoHotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy();
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", TECKA.velikost));

    let nadpis = this.t.konecCas;
    if (this.kolo.vsechnoHotovo) nadpis = this.t.konecHotovo;
    else if (this.kolo.prohra) nadpis = this.t.konecPenize;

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
    if (this.kolo.dovozu > 1) return this.t.tipy.dovoz;
    if (this.drazsichNakupu > 2) return this.t.tipy.draho;
    return this.kolo.vsechnoHotovo ? "" : this.t.tipy.cas;
  }

  // ——— Tečka mluví ———

  private nalada(nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.navratNalady?.remove();
    this.navratNalady = this.time.delayedCall(900, () => {
      if (!this.skonceno) this.tecka.setTexture(klicTecky("ahoj", TECKA.velikost));
    });
  }

  private rekni(text: string, nalada: Nalada) {
    this.nalada(nalada);
    this.bublina?.destroy();
    this.schovaniBubliny?.remove();
    const ocasek = { x: TECKA.x + 50, y: TECKA.y - 30 };
    const bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, ocasek, BUBLINA.sirka).setDepth(3);
    this.bublina = bublina;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
    this.schovaniBubliny = this.time.delayedCall(DOBA_BUBLINY, () => bublina.destroy());
  }
}
