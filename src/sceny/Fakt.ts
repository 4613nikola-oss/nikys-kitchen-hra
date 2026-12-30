// Minihra Fakt?!: Tečka ukáže kartu s výrokem o jídle a hráč řekne, jestli je to pravda.
// Odpovídá se tlačítky, odsunutím karty (doprava = pravda, doleva = nepravda) nebo šipkami.
// Po odpovědi Tečka vysvětlí, jak to je. Pravidla jsou v src/fakt/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { HODNOTY, KoloFakt, type DruhChyby, type Vyrok } from "../fakt/pravidla";
import { STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVelkyNapis } from "../ui/efekty";
import { ukazKonecKola } from "../ui/konecKola";
import { vytvorListu, type Lista } from "../ui/lista";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { ukazPredelChodu } from "../ui/predelChodu";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const POCITADLO_Y = 146;
const KARTA = { x: STRED.x, y: 385, sirka: 540, vyska: 330, obrazekY: -88, textY: 30, verdiktY: 122, sirkaTextu: 470 };
const RAZITKO = { x: 165, y: -120, uhel: 10 };             // razítko PRAVDA!/NEPRAVDA! v rohu karty, ať nezakryje výrok
const ODSUNUTI = { naOdpoved: 130, uhel: 18, kam: 620 };   // px tahu prstem, náklon karty, kam karta odletí
const ODPOCET = { y: 578, sirka: 300, vyska: 14 };
const TLACITKA = { y: 655, sirka: 290, vyska: 88, odStredu: 165 };
const TECKA = { x: 95, y: 790, velikost: 130 };
const BUBLINA = { x: 410, y: 885, sirka: 460 };
const VELIKOST_OBRAZKU = 96;
/** Jak dlouho zůstane karta s vysvětlením, než přijde další (ms) */
/** Po odpovědi: známý fakt zodpovězený správně jde dál sám, jinak se čeká na ťuknutí (ms) */
const PAUZA = { znamy: 1400, preskocitPo: 600 };
const POKRACUJ_Y = 722;              // „Ťukni kamkoli – další karta“
const KLIC_POZNANYCH = "hra-fakt-poznane";   // které fakty už hráč viděl (v prohlížeči)
const PRESTAVKA_PRED_PREDELEM = 900;
const DOBA_BUBLINY = 3200;
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi", "premysli"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };
const KLIC_NAVODU = "hra-fakt-navod-videno";
const ZELENA_HOVER = 0x2e3e26;

type TextyFakt = Texty["fakt"];

export class Fakt extends Phaser.Scene {
  private t!: TextyFakt;
  private kolo!: KoloFakt;
  private lista!: Lista;
  private skonceno = false;
  private bezi = false;
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  /** po odpovědi: karta ukazuje výsledek a čeká se na další */
  private cekame = false;
  private cekameOd = 0;        // kdy začalo čekání (this.time.now)
  private poznane = new Set<string>();
  private pokracuj!: Phaser.GameObjects.Text;
  private blikaniPokracuj?: Phaser.Tweens.Tween;
  private dalsiKartaZa?: Phaser.Time.TimerEvent;
  /** výrok, který je právě na kartě (zůstává i po odpovědi, kvůli vysvětlení) */
  private naKarte: Vyrok | null = null;

  private pocitadlo!: Phaser.GameObjects.Text;
  private karta!: Phaser.GameObjects.Container;
  private obrazek!: Phaser.GameObjects.Image;
  private textKarty!: Phaser.GameObjects.Text;
  private razitko!: Phaser.GameObjects.Text;
  /** po odpovědi pod výrokem: „Je to pravda.“ / „Není to pravda.“ */
  private verdikt!: Phaser.GameObjects.Text;
  private odpocetPozadi!: Phaser.GameObjects.Rectangle;
  private odpocet!: Phaser.GameObjects.Rectangle;

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Fakt");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, VELIKOST_OBRAZKU);
  }

  create() {
    this.t = texty(nactiJazyk()).fakt;
    this.kolo = new KoloFakt();
    this.skonceno = false;
    this.bezi = false;
    this.cekame = false;
    this.zacniCasChodu();

    vycentrujKameru(this, "nahore");
    this.lista = vytvorListu(this, this.t, 0, {     // bez srdíček – kdo fakt nezná, nemá být trestaný
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.pocitadlo = this.add.text(STRED.x, POCITADLO_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "38px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5);
    this.vytvorKartu();
    this.vytvorOdpocet();
    this.vytvorTlacitka();
    this.pokracuj = this.add.text(STRED.x + 50, POKRACUJ_Y, hrajeSePrstem() ? this.t.pokracuj : this.t.pokracujKlavesy, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5).setVisible(false);
    this.input.on("pointerup", () => this.zkusPreskocit());
    this.nactiPoznane();
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
    this.ovladaniKlavesnici();
    this.obnovPocitadlo();
    this.obnovListu();
    this.rekni(hrajeSePrstem() ? this.t.start : this.t.startKlavesy, "ahoj");

    const zacni = () => { this.bezi = true; this.ukazDalsiKartu(); };
    if (navodUzVidel(KLIC_NAVODU)) zacni();
    else ukazNavod(this, this.navod(), zacni);
  }

  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    if (!this.cekame) this.uplynuloMs += delta;      // během vysvětlení čas chodu stojí
    if (!this.cekame && this.kolo.odpocitej(delta)) this.vyhodnot("pozde");
    this.posunOdpocet();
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
    const obrazky = ["mrkev", "jahoda", "banan", "brokolice"] as const;
    return {
      klicUlozeni: KLIC_NAVODU, nadpis, zacit,
      kroky: kroky.map((text, i) => ({ text, obrazek: () => this.add.image(0, 0, klicSuroviny(obrazky[i])) })),
    };
  }

  // ——— Stavba obrazovky ———

  /** Papírová karta s obrázkem a výrokem; dá se odsunout prstem nebo myší */
  private vytvorKartu() {
    const { x, y, sirka, vyska } = KARTA;
    const stin = this.add.rectangle(8, 8, sirka, vyska, BARVY.inkoust).setRounded(24);
    const plocha = this.add.rectangle(0, 0, sirka, vyska, BARVY.bila).setRounded(24).setStrokeStyle(5, BARVY.inkoust);
    this.obrazek = this.add.image(0, KARTA.obrazekY, klicSuroviny("mrkev"));
    this.textKarty = this.add.text(0, KARTA.textY, "", {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "32px", color: BARVY_TEXTU.inkoust,
      align: "center", wordWrap: { width: KARTA.sirkaTextu },
    }).setOrigin(0.5);
    this.razitko = this.add.text(RAZITKO.x, RAZITKO.y, "", {
      fontFamily: PISMA.komiks, fontSize: "46px", color: BARVY_TEXTU.bila, padding: { x: 14, y: 2 },
    }).setOrigin(0.5).setAngle(RAZITKO.uhel).setVisible(false);
    this.verdikt = this.add.text(0, KARTA.verdiktY, "", {
      fontFamily: PISMA.text, fontStyle: "800", fontSize: "26px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5).setVisible(false);
    this.karta = this.add.container(x, y, [stin, plocha, this.obrazek, this.textKarty, this.verdikt, this.razitko]).setVisible(false);

    this.karta.setSize(sirka, vyska).setInteractive({ draggable: true, useHandCursor: true });
    this.input.dragDistanceThreshold = 10;
    this.karta.on("drag", (_ukazatel: Phaser.Input.Pointer, dragX: number) => {
      if (!this.muzeOdpovedet()) return;
      this.karta.setX(dragX).setAngle(((dragX - x) / ODSUNUTI.naOdpoved) * (ODSUNUTI.uhel / 2));
    });
    this.karta.on("dragend", () => {
      const posun = this.karta.x - x;
      if (this.muzeOdpovedet() && Math.abs(posun) >= ODSUNUTI.naOdpoved) { this.odpovez(posun > 0); return; }
      this.tweens.add({ targets: this.karta, x, angle: 0, duration: 180, ease: "Back.out" });
    });
  }

  /** Ubývající čas na kartu – jen v bleskovce */
  private vytvorOdpocet() {
    const { y, sirka, vyska } = ODPOCET;
    this.odpocetPozadi = this.add.rectangle(STRED.x, y, sirka, vyska, BARVY.bila).setStrokeStyle(3, BARVY.inkoust);
    this.odpocet = this.add.rectangle(STRED.x - sirka / 2, y, sirka, vyska, BARVY.horcice).setOrigin(0, 0.5);
    this.ukazOdpocet();
  }

  private ukazOdpocet() {
    const viditelny = this.kolo.chod.casNaKartu !== null;
    this.odpocetPozadi.setVisible(viditelny);
    this.odpocet.setVisible(viditelny);
  }

  private vytvorTlacitka() {
    const { y, sirka, vyska, odStredu } = TLACITKA;
    vytvorTlacitko(this, STRED.x - odStredu, y, this.t.nepravda, () => this.odpovez(false), {
      sirka, vyska, barva: BARVY.terakota, barvaHover: BARVY.terakotaHover, barvaTextu: BARVY_TEXTU.bila,
    });
    vytvorTlacitko(this, STRED.x + odStredu, y, this.t.pravda, () => this.odpovez(true), {
      sirka, vyska, barva: BARVY.zelena, barvaHover: ZELENA_HOVER, barvaTextu: BARVY_TEXTU.bila,
    });
  }

  private obnovPocitadlo() {
    this.pocitadlo.setText(doplnText(this.t.spravneZ, { n: this.kolo.spravne, z: this.kolo.chod.cil }));
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  private posunOdpocet() {
    const casNaKartu = this.kolo.chod.casNaKartu;
    if (casNaKartu === null) return;
    const podil = this.kolo.karta ? Phaser.Math.Clamp(this.kolo.zbyvaNaKartu / casNaKartu, 0, 1) : 0;
    this.odpocet.setScale(podil, 1);
  }

  // ——— Karty a odpovědi ———

  private ukazDalsiKartu() {
    if (this.skonceno) return;
    this.dalsiKartaZa?.remove();
    this.dalsiKartaZa = undefined;
    this.cekame = false;
    const vyrok = this.kolo.dalsiKarta();
    this.naKarte = vyrok;
    const texty = this.t.vyroky[vyrok.id];
    if (vyrok.obrazek) this.obrazek.setTexture(klicSuroviny(vyrok.obrazek)).setVisible(true);
    else this.obrazek.setVisible(false);
    this.textKarty.setText(texty.text).setY(vyrok.obrazek ? KARTA.textY : 0);
    this.razitko.setVisible(false);
    this.verdikt.setVisible(false);
    this.karta.setPosition(KARTA.x, KARTA.y).setAngle(0).setAlpha(1).setVisible(true);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.karta, scale: { from: 0.6, to: 1 }, alpha: { from: 0, to: 1 }, duration: 220, ease: "Back.out" });
    }
  }

  private muzeOdpovedet(): boolean {
    return this.bezi && !this.skonceno && !this.cekame && this.kolo.karta !== null;
  }

  private odpovez(pravda: boolean) {
    if (!this.muzeOdpovedet()) { this.zkusPreskocit(); return; }
    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.odpovez(pravda);
    if (vysledek === "nic") return;
    this.vyhodnot(vysledek, this.kolo.body - bodyPred, pravda);
  }

  /** Ukáže, jak to je: razítko na kartě, body, vysvětlení od Tečky; pak další karta */
  private vyhodnot(vysledek: "spravne" | DruhChyby, body = 0, odpoved?: boolean) {
    const karta = this.naKarte;
    this.cekame = true;
    this.cekameOd = this.time.now;
    // na hráče se čeká, když odpověděl špatně nebo fakt vidí poprvé; jinak jde karta dál sama
    const cekatNaHrace = vysledek !== "spravne" || !karta || !this.poznane.has(karta.id);
    if (karta) this.zapamatujPoznany(karta.id);
    const proc = karta ? this.t.vyroky[karta.id].proc : "";
    this.ukazRazitko(vysledek === "spravne");
    if (karta) this.verdikt.setText(karta.pravda ? this.t.jePravda : this.t.neniPravda).setVisible(true);

    if (vysledek === "spravne") {
      ukazCitoslovce(this, KARTA.x - 185, KARTA.y - 150, Phaser.Utils.Array.GetRandom(this.t.citoslovce));
      ukazBody(this, KARTA.x - 60, KARTA.y - 190, body);
      if (this.kolo.kombo >= HODNOTY.komboOd) ukazVelkyNapis(this, KARTA.y + 230, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
      this.rekni(proc, "radost", cekatNaHrace);
    } else {
      if (!chceOmezitPohyb()) {
        this.cameras.main.flash(160, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
        this.tweens.add({ targets: this.karta, x: { from: KARTA.x - 10, to: KARTA.x + 10 }, duration: 60, yoyo: true, repeat: 2,
          onComplete: () => this.karta.setX(KARTA.x) });
      }
      this.rekni(`${vysledek === "pozde" ? this.t.pozde : this.t.spatne} ${proc}`, "jejda", true);
    }
    this.obnovPocitadlo();
    this.obnovListu();

    const smer = odpoved === undefined ? 0 : odpoved ? 1 : -1;
    if (cekatNaHrace) this.ukazPokracuj(true);
    else this.dalsiKartaZa = this.time.delayedCall(PAUZA.znamy, () => this.odhodKartu(smer));
  }

  /** „Ťukni kamkoli – další karta“ jemně bliká, dokud hráč neťukne */
  private ukazPokracuj(ukaz: boolean) {
    this.blikaniPokracuj?.remove();
    this.blikaniPokracuj = undefined;
    this.pokracuj.setVisible(ukaz).setAlpha(1);
    if (ukaz && !chceOmezitPohyb()) {
      this.blikaniPokracuj = this.tweens.add({ targets: this.pokracuj, alpha: 0.35, duration: 600, yoyo: true, repeat: -1 });
    }
  }

  private nactiPoznane() {
    try { this.poznane = new Set(JSON.parse(localStorage.getItem(KLIC_POZNANYCH) ?? "[]") as string[]); }
    catch { this.poznane = new Set(); }
  }

  private zapamatujPoznany(id: string) {
    if (this.poznane.has(id)) return;
    this.poznane.add(id);
    try { localStorage.setItem(KLIC_POZNANYCH, JSON.stringify([...this.poznane])); } catch { /* nevadí, jen se nezapamatuje */ }
  }

  /** Razítko hodnotí odpověď hráče: SPRÁVNĚ! (zeleně), nebo VEDLE! (červeně) */
  private ukazRazitko(spravne: boolean) {
    this.razitko.setText(spravne ? this.t.razitkoSpravne : this.t.razitkoVedle)
      .setBackgroundColor(spravne ? BARVY_TEXTU.zelena : BARVY_TEXTU.terakota).setVisible(true);
    if (!chceOmezitPohyb()) this.tweens.add({ targets: this.razitko, scale: { from: 1.8, to: 1 }, duration: 200, ease: "Back.out" });
  }

  /** Během vysvětlení jde další kartu přivolat dřív (tlačítkem nebo klávesou) */
  private zkusPreskocit() {
    if (!this.cekame || this.skonceno || !this.bezi) return;
    if (this.time.now - this.cekameOd < PAUZA.preskocitPo) return;   // ať ťuknutí na odpověď hned kartu nepřeskočí
    this.dalsiKartaZa?.remove();
    this.odhodKartu(0);
  }

  /** Karta odletí (na stranu odpovědi, nebo dolů) a přijde další – nebo je chod hotový */
  private odhodKartu(smer: number) {
    if (this.skonceno) return;
    this.dalsiKartaZa = undefined;
    this.ukazPokracuj(false);
    this.bublina?.destroy();
    const dal = () => (this.kolo.hotovo ? this.dokonciChod() : this.ukazDalsiKartu());
    if (chceOmezitPohyb()) { this.karta.setVisible(false); dal(); return; }
    this.tweens.add({
      targets: this.karta,
      x: KARTA.x + smer * ODSUNUTI.kam, y: smer === 0 ? KARTA.y + 120 : KARTA.y, angle: smer * ODSUNUTI.uhel,
      alpha: 0, duration: 260, ease: "Quad.in",
      onComplete: dal,
    });
    this.cekame = true;
  }

  private ovladaniKlavesnici() {
    const klavesnice = this.input.keyboard;
    if (!klavesnice) return;
    for (const klavesa of ["LEFT", "A"]) klavesnice.on(`keydown-${klavesa}`, () => this.odpovez(false));
    for (const klavesa of ["RIGHT", "D"]) klavesnice.on(`keydown-${klavesa}`, () => this.odpovez(true));
    for (const klavesa of ["SPACE", "ENTER"]) klavesnice.on(`keydown-${klavesa}`, () => this.zkusPreskocit());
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
    this.karta.setVisible(false);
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
    this.zacniCasChodu();
    this.ukazOdpocet();
    this.obnovPocitadlo();
    this.obnovListu();
    this.rekni(this.t.chody.start[this.kolo.chod.nazev], "radost");
    this.bezi = true;
    this.ukazDalsiKartu();
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    this.dalsiKartaZa?.remove();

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
    if (chyba) return this.t.tipy[chyba];
    return this.kolo.vsechnoHotovo ? "" : this.t.tipy.cas;
  }

  // ——— Tečka mluví ———

  private nalada(nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.navratNalady?.remove();
    this.navratNalady = this.time.delayedCall(1200, () => {
      if (!this.skonceno) this.tecka.setTexture(klicTecky("ahoj", TECKA.velikost));
    });
  }

  /** Tečka promluví; `naporad` = bublina zůstane, dokud hráč neťukne na další kartu */
  private rekni(text: string, nalada: Nalada, naporad = false) {
    this.nalada(nalada);
    this.bublina?.destroy();
    this.schovaniBubliny?.remove();
    const ocasek = { x: TECKA.x + 55, y: TECKA.y + 45 };
    const bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, ocasek, BUBLINA.sirka).setDepth(3);
    this.bublina = bublina;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
    if (!naporad) this.schovaniBubliny = this.time.delayedCall(DOBA_BUBLINY, () => bublina.destroy());
  }
}
