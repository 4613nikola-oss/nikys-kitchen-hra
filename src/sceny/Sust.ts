// Minihra Šust!: Tečka hospodaří na šesti záhoncích. Ťuknutím na záhonek zasadíš, zaliješ,
// odeženeš slimáka nebo sklidíš – podle toho, co je zrovna potřeba. Na počítači i klávesami 1–6.
// Ve třetím chodu (sucho) má konev vodu jen na pár zalití – natáčí se tlačítkem u studny (mezerník).
// Pravidla jsou v src/sust/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { HODNOTY, KoloSust, type DruhChyby, type Udalost, type Vysledek } from "../sust/pravidla";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVelkyNapis } from "../ui/efekty";
import { vytvorKartuReceptu, type KartaReceptu } from "../ui/kartaReceptu";
import { ukazKonecKola } from "../ui/konecKola";
import { vytvorListu, type Lista } from "../ui/lista";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { vytvorObrazekSuroviny } from "../ui/obrazekSuroviny";
import { ukazPredelChodu } from "../ui/predelChodu";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const ZAHONY = { sloupce: 3, x: [135, 360, 585], y: [348, 560], sirka: 205, vyska: 185 };
const RECEPT_Y = 172;                        // karta se sklizní (viz ui/kartaReceptu.ts)
const ODPOCET = { y: 72, sirka: 150, vyska: 12 };   // od středu záhonku
const STITEK = { x: 72, y: -62, meritko: 0.36 };    // malý obrázek: co na záhonku roste
// Panel s konví (jen v suchu): nápis, kapky = kolik zalití zbývá, tlačítko „Natočit“ u studny
const KONEV = {
  x: 450, y: 712, sirka: 500, vyska: 78, stin: 6,
  popisekX: -230, kapkyX: -98, rozestupKapek: 36, meritkoKapky: 0.8, prazdnaKapka: 0.22,
  tlacitkoX: 145, tlacitkoSirka: 180, tlacitkoVyska: 56,
  klavesaY: 54,                                  // nápověda „mezerník“ pod tlačítkem
};
const TECKA = { x: 95, y: 785, velikost: 130 };
const BUBLINA = { x: 410, y: 885, sirka: 460 };
const VELIKOST_OBRAZKU = 96;
const PRESTAVKA_PRED_PREDELEM = 900;
const DOBA_BUBLINY = 2600;
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };
const KLIC_NAVODU = "hra-sust-navod-videno";
const KLAVESY = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX"];

type TextySust = Texty["sust"];

/** Co je na jednom záhonku vidět */
interface ZahonNaObrazovce {
  kontejner: Phaser.GameObjects.Container;
  obsah: Phaser.GameObjects.Container;      // rostlinka, úroda, kapka, slimák – překreslí se při změně
  klicek?: Phaser.GameObjects.Container;    // rostoucí rostlinka (zvětšuje se podle růstu)
  odpocetPozadi: Phaser.GameObjects.Rectangle;
  odpocet: Phaser.GameObjects.Rectangle;
}

/** Panel s konví a studnou */
interface PanelKonve {
  kontejner: Phaser.GameObjects.Container;
  kapky: Phaser.GameObjects.Container[];
  tlacitko: Phaser.GameObjects.Container;
  popisTlacitka: Phaser.GameObjects.Text;
}

export class Sust extends Phaser.Scene {
  private t!: TextySust;
  private kolo!: KoloSust;
  private lista!: Lista;
  private sklizen!: KartaReceptu;
  private zahony: ZahonNaObrazovce[] = [];
  private skonceno = false;
  private bezi = false;
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  /** které rady už Tečka řekla (žízeň, slimák, zralé) – aby je neopakovala pořád */
  private rekla = new Set<string>();
  private konev!: PanelKonve;
  /** kolik kapek konev naposledy ukazovala a jaký popis mělo tlačítko – překresluje se jen při změně */
  private ukazanaVoda = -1;
  private ukazanyPopis = "";
  /** kolikrát hráč chtěl zalévat s prázdnou konví (pro tip na konci) */
  private bezVody = 0;

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Sust");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, VELIKOST_OBRAZKU);
  }

  create() {
    this.t = texty(nactiJazyk()).sust;
    this.kolo = new KoloSust();
    this.zahony = [];
    this.skonceno = false;
    this.bezi = false;
    this.rekla = new Set();
    this.ukazanaVoda = -1;
    this.ukazanyPopis = "";
    this.bezVody = 0;
    this.zacniCasChodu();

    vycentrujKameru(this, "nahore");
    this.lista = vytvorListu(this, this.t, 0, {     // bez srdíček – o úrodu přijdeš, ale nic dalšího
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.vytvorSklizen();
    for (let i = 0; i < HODNOTY.pocetZahonu; i++) this.zahony.push(this.vytvorZahon(i));
    this.konev = this.vytvorKonev();
    this.obnovKonev();
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
    this.ovladaniKlavesnici();
    this.obnovListu();
    this.rekni(hrajeSePrstem() ? this.t.start : this.t.startKlavesy, "ahoj");

    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    for (const udalost of this.kolo.obnov(delta)) this.zareagujNaUdalost(udalost);
    if (this.kolo.obnovStudnu(delta)) this.konevJePlna();
    this.zahony.forEach((_, i) => this.posunZahon(i));
    this.obnovKonev();
    this.hlidejCas(this.uplynuloMs / 1000);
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
      () => this.add.image(0, 0, klicSuroviny("mrkev")),
      () => this.vytvorKapku(0, 0).setScale(1.4),
      () => this.vytvorSlimaka(0, 0).setScale(1.4),
      () => this.add.image(0, 0, klicSuroviny("rajce")),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  private vytvorSklizen() {
    this.sklizen = vytvorKartuReceptu(this, this.t.seznamy[this.kolo.chod.nazev], this.kolo.sklizen);
  }

  /** Záhonek: hnědá hlína s brázdami, číslo (na počítači) a místo pro rostlinku */
  private vytvorZahon(i: number): ZahonNaObrazovce {
    const { sirka, vyska } = ZAHONY;
    const x = ZAHONY.x[i % ZAHONY.sloupce];
    const y = ZAHONY.y[Math.floor(i / ZAHONY.sloupce)];
    const brazdy = this.add.graphics().lineStyle(4, BARVY.inkoust, 0.18);
    for (const by of [-40, 0, 40]) brazdy.lineBetween(-sirka / 2 + 22, by, sirka / 2 - 22, by);
    const prvky: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(7, 7, sirka, vyska, BARVY.inkoust).setRounded(20),
      this.add.rectangle(0, 0, sirka, vyska, BARVY.hlina).setRounded(20).setStrokeStyle(5, BARVY.inkoust),
      brazdy,
    ];
    if (!hrajeSePrstem()) {
      prvky.push(this.add.text(-sirka / 2 + 14, -vyska / 2 + 8, String(i + 1), {
        fontFamily: PISMA.komiks, fontSize: "28px", color: BARVY_TEXTU.bila, stroke: BARVY_TEXTU.inkoust, strokeThickness: 5,
      }));
    }
    const obsah = this.add.container(0, 0);
    const odpocetPozadi = this.add.rectangle(0, ODPOCET.y, ODPOCET.sirka, ODPOCET.vyska, BARVY.bila).setStrokeStyle(3, BARVY.inkoust);
    const odpocet = this.add.rectangle(-ODPOCET.sirka / 2, ODPOCET.y, ODPOCET.sirka, ODPOCET.vyska, BARVY.horcice).setOrigin(0, 0.5);
    const kontejner = this.add.container(x, y, [...prvky, obsah, odpocetPozadi, odpocet]);
    kontejner.setSize(sirka, vyska).setInteractive({ useHandCursor: true });
    kontejner.on("pointerup", () => this.tukni(i));
    const zahon: ZahonNaObrazovce = { kontejner, obsah, odpocetPozadi, odpocet };
    this.nakresliZahon(zahon, i);
    return zahon;
  }

  /** Překreslí, co na záhonku je: prázdno (+), klíček, kapku, slimáka, nebo zralou úrodu */
  private nakresliZahon(zahon: ZahonNaObrazovce, i: number) {
    zahon.obsah.removeAll(true);
    zahon.klicek = undefined;
    const stav = this.kolo.zahony[i];
    if (stav.stav === "prazdny") {
      zahon.obsah.add(this.add.text(0, 0, "+", {
        fontFamily: PISMA.komiks, fontSize: "64px", color: BARVY_TEXTU.papir,
      }).setOrigin(0.5).setAlpha(0.75));
      return;
    }
    const plodina = stav.plodina!;
    if (stav.stav === "zrale") {
      const uroda = vytvorObrazekSuroviny(this, 0, -6, plodina, false, stav.zlata);
      zahon.obsah.add(uroda);
      if (!chceOmezitPohyb()) {
        this.tweens.add({ targets: uroda, y: -14, duration: 420, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      }
      return;
    }
    const klicek = this.vytvorKlicek(stav.zizni);
    zahon.klicek = klicek;
    zahon.obsah.add([klicek, this.add.image(STITEK.x, STITEK.y, klicSuroviny(plodina)).setScale(STITEK.meritko)]);
    if (stav.zizni) zahon.obsah.add(this.vytvorKapku(-48, -48));
    if (stav.slimakTu) zahon.obsah.add(this.vytvorSlimaka(44, 30));
    this.posunZahon(i);
  }

  /** Klíček: stonek a dva lístky (žíznící je seschlý) */
  private vytvorKlicek(zizni: boolean): Phaser.GameObjects.Container {
    const barva = zizni ? BARVY.suche : BARVY.listi;
    const stonek = this.add.rectangle(0, 18, 8, 44, barva).setStrokeStyle(3, BARVY.inkoust);
    const levy = this.add.ellipse(-20, -6, 40, 22, barva).setStrokeStyle(3, BARVY.inkoust).setAngle(zizni ? 35 : -25);
    const pravy = this.add.ellipse(20, -10, 40, 22, barva).setStrokeStyle(3, BARVY.inkoust).setAngle(zizni ? -35 : 25);
    return this.add.container(0, 0, [stonek, levy, pravy]);
  }

  /** Panel s konví: bílá cedulka se stínem, kapky vody a tlačítko u studny. Vidět jen v suchu. */
  private vytvorKonev(): PanelKonve {
    const k = KONEV;
    const stin = this.add.rectangle(k.stin, k.stin, k.sirka, k.vyska, BARVY.inkoust).setRounded(18);
    const plocha = this.add.rectangle(0, 0, k.sirka, k.vyska, BARVY.bila).setRounded(18).setStrokeStyle(4, BARVY.inkoust);
    const popisek = this.add.text(k.popisekX, 0, this.t.konev, {
      fontFamily: PISMA.komiks, fontSize: "28px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0, 0.5);
    const pocet = this.kolo.chody.reduce((nejvic, chod) => Math.max(nejvic, chod.konev ?? 0), 0);
    const kapky = Array.from({ length: pocet }, (_, i) =>
      this.vytvorKapku(k.kapkyX + i * k.rozestupKapek, 4, false).setScale(k.meritkoKapky));
    const tlacitko = vytvorTlacitko(this, k.tlacitkoX, 0, this.t.natocit, () => this.natocVodu(), {
      sirka: k.tlacitkoSirka, vyska: k.tlacitkoVyska, barva: BARVY.voda, barvaHover: BARVY.vodaHover, barvaTextu: BARVY_TEXTU.inkoust,
    });
    // tlačítko = [stín, plocha, text] (viz ui/tlacitko.ts) – popis se mění při natáčení
    const popisTlacitka = tlacitko.list[2] as Phaser.GameObjects.Text;
    const prvky: Phaser.GameObjects.GameObject[] = [stin, plocha, popisek, ...kapky, tlacitko];
    if (!hrajeSePrstem()) {
      prvky.push(this.add.text(k.tlacitkoX, k.klavesaY, this.t.natocitKlavesa, {
        fontFamily: PISMA.text, fontSize: "18px", color: BARVY_TEXTU.tlumeny,
      }).setOrigin(0.5, 0));
    }
    const kontejner = this.add.container(k.x, k.y, prvky).setDepth(2);
    return { kontejner, kapky, tlacitko, popisTlacitka };
  }

  /** Kapky ukazují, kolik zalití v konvi zbývá; během natáčení se plní jedna po druhé */
  private obnovKonev() {
    const { konev, natoceni } = this.kolo.chod;
    this.konev.kontejner.setVisible(konev !== null);
    if (konev === null) return;
    const natacise = this.kolo.natacise > 0;
    const voda = natacise ? Math.floor(konev * (1 - this.kolo.natacise / natoceni)) : this.kolo.voda;
    if (voda !== this.ukazanaVoda) {
      this.ukazanaVoda = voda;
      this.konev.kapky.forEach((kapka, i) => kapka.setVisible(i < konev).setAlpha(i < voda ? 1 : KONEV.prazdnaKapka));
    }
    const popis = natacise ? this.t.natacise : this.t.natocit;
    if (popis !== this.ukazanyPopis) {
      this.ukazanyPopis = popis;
      this.konev.popisTlacitka.setText(popis);
    }
  }

  private natocVodu() {
    if (this.skonceno || !this.bezi) return;
    if (this.kolo.natocVodu()) this.obnovKonev();
  }

  private konevJePlna() {
    const { x, y } = this.konev.kontejner;
    ukazCitoslovce(this, x + KONEV.tlacitkoX, y - 50, this.t.plna, BARVY.voda);
    this.obnovKonev();
  }

  /** Hráč chtěl zalít, ale konev je prázdná (nebo se zrovna natáčí) */
  private chybiVoda(i: number) {
    this.bezVody++;
    const { kontejner } = this.zahony[i];
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: kontejner, angle: { from: -2, to: 2 }, duration: 60, yoyo: true, repeat: 1, onComplete: () => kontejner.setAngle(0) });
    }
    if (this.kolo.natacise > 0) { this.rekni(this.t.pockej, "ahoj"); return; }
    this.rekni(this.t.nemasVodu, "jejda");
    const { tlacitko } = this.konev;
    if (!chceOmezitPohyb() && !this.tweens.isTweening(tlacitko)) {
      this.tweens.add({ targets: tlacitko, scale: { from: 1, to: 1.12 }, duration: 160, yoyo: true, repeat: 2, onComplete: () => tlacitko.setScale(1) });
    }
  }

  /** Modrá kapka – rostlinka má žízeň (hybe = poskakuje) */
  private vytvorKapku(x: number, y: number, hybe = true): Phaser.GameObjects.Container {
    const kapka = this.add.graphics();
    kapka.fillStyle(BARVY.voda).lineStyle(3, BARVY.inkoust);
    kapka.beginPath().moveTo(0, -20).lineTo(13, 2).arc(0, 6, 14, Phaser.Math.DegToRad(-30), Phaser.Math.DegToRad(210)).closePath();
    kapka.fillPath().strokePath();
    const odlesk = this.add.circle(-5, 4, 4, BARVY.bila, 0.8);
    const prvek = this.add.container(x, y, [kapka, odlesk]);
    if (hybe && !chceOmezitPohyb()) this.tweens.add({ targets: prvek, y: y - 8, duration: 300, yoyo: true, repeat: -1 });
    return prvek;
  }

  /** Slimák s ulitou a tykadly */
  private vytvorSlimaka(x: number, y: number): Phaser.GameObjects.Container {
    const telo = this.add.ellipse(0, 10, 64, 20, 0xc9b38a).setStrokeStyle(3, BARVY.inkoust);
    const ulita = this.add.circle(-6, -4, 17, BARVY.drevo).setStrokeStyle(3, BARVY.inkoust);
    const spirala = this.add.circle(-6, -4, 7).setStrokeStyle(3, BARVY.inkoust);
    const tykadla = this.add.graphics().lineStyle(3, BARVY.inkoust).lineBetween(24, 6, 28, -12).lineBetween(30, 6, 38, -10);
    const oci = [this.add.circle(28, -13, 3, BARVY.inkoust), this.add.circle(38, -11, 3, BARVY.inkoust)];
    const prvek = this.add.container(x, y, [telo, tykadla, ...oci, ulita, spirala]);
    if (!chceOmezitPohyb()) this.tweens.add({ targets: prvek, angle: { from: -5, to: 5 }, duration: 260, yoyo: true, repeat: -1 });
    return prvek;
  }

  /** Každý snímek: klíček roste a proužek ukazuje, kolik času zbývá do uvadnutí, snědení nebo shnití */
  private posunZahon(i: number) {
    const zahon = this.zahony[i];
    if (!zahon) return;
    const stav = this.kolo.zahony[i];
    zahon.klicek?.setScale(0.45 + 0.55 * this.kolo.podilRustu(i));
    const { chod } = this.kolo;
    let limit = 0;
    if (stav.stav === "zrale") limit = chod.zrale;
    else if (stav.slimakTu && chod.slimak !== null) limit = chod.slimak;
    else if (stav.zizni) limit = chod.zizen;
    const ukaz = limit > 0;
    zahon.odpocetPozadi.setVisible(ukaz);
    zahon.odpocet.setVisible(ukaz);
    if (ukaz) {
      zahon.odpocet.setScale(Phaser.Math.Clamp(stav.zbyva / limit, 0, 1), 1)
        .setFillStyle(stav.stav === "zrale" ? BARVY.horcice : BARVY.terakota);
    }
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  // ——— Ovládání a hra ———

  private ovladaniKlavesnici() {
    const klavesnice = this.input.keyboard;
    if (!klavesnice) return;
    KLAVESY.forEach((klavesa, i) => {
      klavesnice.on(`keydown-${klavesa}`, () => this.tukni(i));
      klavesnice.on(`keydown-NUMPAD_${klavesa}`, () => this.tukni(i));
    });
    klavesnice.on("keydown-SPACE", () => this.natocVodu());
  }

  private tukni(i: number) {
    if (this.skonceno || !this.bezi) return;
    const plodina = this.kolo.zahony[i].plodina;
    const zlata = this.kolo.zahony[i].zlata;
    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.tukni(i);
    this.zareaguj(vysledek, i, this.kolo.body - bodyPred, plodina, zlata);
    this.nakresliZahon(this.zahony[i], i);
    this.obnovListu();
  }

  private zareaguj(vysledek: Vysledek, i: number, body: number, plodina: Surovina | null, zlata: boolean) {
    const { kontejner } = this.zahony[i];
    const { x, y } = kontejner;
    switch (vysledek) {
      case "zasazeno":
        if (!chceOmezitPohyb()) this.tweens.add({ targets: kontejner, scale: { from: 0.94, to: 1 }, duration: 180, ease: "Back.out" });
        if (!this.rekla.has("zasazeno")) { this.rekla.add("zasazeno"); this.rekni(Phaser.Utils.Array.GetRandom(this.t.zasazeno), "radost"); }
        return;
      case "zalito":
        ukazCitoslovce(this, x, y - 70, this.t.zalito, BARVY.voda);
        ukazBody(this, x + 50, y - 30, body);
        if (this.kolo.chod.konev !== null && this.kolo.voda === 0) this.radaPoprve("dosla", this.t.dosla);
        return;
      case "nemasVodu":
        this.chybiVoda(i);
        return;
      case "odehnano":
        ukazCitoslovce(this, x, y - 70, this.t.odehnano);
        ukazBody(this, x + 50, y - 30, body);
        return;
      case "sklizeno": {
        ukazCitoslovce(this, x, y - 70, zlata ? this.t.zlata : Phaser.Utils.Array.GetRandom(this.t.citoslovce));
        ukazBody(this, x + 50, y - 30, body);
        if (plodina) this.poslatDoSklizne(plodina, x, y);
        this.sklizen.obnov((p) => this.kolo.mame(p));
        this.nalada("radost");
        if (this.kolo.hotovo) this.dokonciChod();
        return;
      }
      case "dost":
        this.rekni(this.t.dost, "ahoj");
        return;
      case "roste":
        if (!chceOmezitPohyb()) this.tweens.add({ targets: kontejner, angle: { from: -2, to: 2 }, duration: 60, yoyo: true, repeat: 1, onComplete: () => kontejner.setAngle(0) });
    }
  }

  /** Sklizená úroda přeletí nahoru na kartu se sklizní */
  private poslatDoSklizne(plodina: Surovina, x: number, y: number) {
    const letici = this.add.image(x, y, klicSuroviny(plodina)).setDepth(6);
    this.tweens.add({
      targets: letici, x: STRED.x, y: RECEPT_Y, scale: 0.4, alpha: 0.4, duration: chceOmezitPohyb() ? 1 : 420, ease: "Quad.in",
      onComplete: () => letici.destroy(),
    });
  }

  /** Něco se na záhonku stalo samo: žízeň, slimák, zralá úroda, nebo o rostlinku přišel */
  private zareagujNaUdalost({ zahon: i, co }: Udalost) {
    this.nakresliZahon(this.zahony[i], i);
    const { x, y } = this.zahony[i].kontejner;
    switch (co) {
      case "zizen": this.radaPoprve("zizen", this.t.zizenHlaska); return;
      case "slimak": this.radaPoprve("slimak", this.t.slimakHlaska); return;
      case "zrale":
        if (!chceOmezitPohyb()) this.tweens.add({ targets: this.zahony[i].kontejner, scale: { from: 1.06, to: 1 }, duration: 260, ease: "Back.out" });
        this.radaPoprve("zrale", this.t.zraleHlaska);
        return;
      default:
        this.prisloVnivec(co, x, y);
    }
  }

  private radaPoprve(klic: string, text: string) {
    if (this.rekla.has(klic)) return;
    this.rekla.add(klic);
    this.rekni(text, "ahoj");
  }

  private prisloVnivec(druh: DruhChyby, x: number, y: number) {
    ukazCitoslovce(this, x, y - 60, this.t.ojej, BARVY.ruzova);
    if (!chceOmezitPohyb()) this.cameras.main.flash(120, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
    this.rekni(this.t[druh], "jejda");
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
    this.sklizen.znic();
    this.vytvorSklizen();
    this.zahony.forEach((zahon, i) => this.nakresliZahon(zahon, i));
    this.ukazanaVoda = -1;
    this.obnovKonev();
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

    const nadpis = this.kolo.vsechnoHotovo ? this.t.konecHotovo : this.t.konecCas;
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
    if (chyba === "uvadlo" && this.bezVody > 0) return this.t.tipy.voda;
    if (chyba) return this.t.tipy[chyba];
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
    const ocasek = { x: TECKA.x + 55, y: TECKA.y + 45 };
    const bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, ocasek, BUBLINA.sirka).setDepth(3);
    this.bublina = bublina;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
    this.schovaniBubliny = this.time.delayedCall(DOBA_BUBLINY, () => bublina.destroy());
  }
}
