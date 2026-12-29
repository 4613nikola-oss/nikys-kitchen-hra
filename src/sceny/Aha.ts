// Minihra Aha! (pexeso): na stole leží karty rubem nahoru. Dvojici tvoří obrázek suroviny
// a karta s krátkou pravdivou informací o ní. Po nalezené dvojici se poprvé ukáže okno
// „AHA!“ s celou informací (čas mezitím stojí).
// Kolo má tři chody: ovoce (nakouknutí na začátku) → do salátu (víc karet) → velký mix
// (Tečka občas prohodí dvě zakryté karty). Hraje se ťuknutím, myší i šipkami s Enterem.
// Pravidla jsou v src/aha/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { NAVRH, PRESAH, STRED, vycentrujKameru } from "../obrazovka";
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
import { HODNOTY, KoloAha, type Karta } from "../aha/pravidla";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const NAPOVEDA_Y = 140;
const STUL_Y = 165;                                       // horní hrana dřevěného stolu
const MRIZKA = { horni: 176, dolni: 840, mezera: 12 };    // karty se vycentrují mezi horní a dolní
const KARTA = { sirka: 150, vyska: 156, zaobleni: 14, stin: 5, sirkaTextu: 128 };
const TECKA = { x: 78, y: 895, velikost: 90 };
const BUBLINA = { x: 400, y: 892, sirka: 480 };
const NAKOUKNUTI_Y = 215;                                 // nápis nad kartami (v 1. chodu jsou jen dvě řady)
const VELIKOST_OBRAZKU = 96;

// Časy (ms)
const POLOVINA_OTOCENI = 130;            // karta se „zúží“ na nulu a pak rozšíří zpátky
const ZAKRYT_PO = 1000;                  // jak dlouho jsou vidět dvě nepatřící karty
const PRED_INFORMACI = 450;              // chvilka na radost, než se ukáže okno AHA!
const PRESTAVKA_PRED_PREDELEM = 900;     // oslava, než se ukáže další chod
const DOBA_MICHANI = 650;
const DOBA_BUBLINY = 2600;

const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const KLIC_NAVODU = "hra-aha-navod-videno";

type TextyAha = Texty["aha"];

/** Jedna karta na stole: rub a líc jsou ve stejném kontejneru, ukazuje se vždycky jen jedno */
interface KartaNaStole {
  id: number;
  kontejner: Phaser.GameObjects.Container;
  plocha: Phaser.GameObjects.Rectangle;
  rub: Phaser.GameObjects.Text;
  lic: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible;
}

export class Aha extends Phaser.Scene {
  private t!: TextyAha;
  private kolo!: KoloAha;
  private lista!: Lista;
  private karty: KartaNaStole[] = [];
  private skonceno = false;
  /** Hra běží (ne když je otevřený návod, okno AHA!, přestávka nebo nakouknutí) */
  private bezi = false;
  /** Karty se právě prohazují – na chvilku nejde nic otočit */
  private michaSe = false;
  private zakryti?: Phaser.Time.TimerEvent;

  // čas – počítá se zvlášť pro každý chod
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private doMichani = 0;

  // ovládání klávesnicí: rámeček kolem vybrané karty (ukáže se po první šipce)
  private vybrana = 0;
  private ramecek!: Phaser.GameObjects.Rectangle;

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Aha");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, VELIKOST_OBRAZKU);
  }

  create() {
    this.t = texty(nactiJazyk()).aha;
    this.kolo = new KoloAha();
    this.karty = [];
    this.skonceno = false;
    this.bezi = false;
    this.michaSe = false;
    this.vybrana = 0;
    this.zacniCasChodu();

    vycentrujKameru(this);
    this.vytvorStul();
    // srdíčka tu nejsou (0) – kdo fakt ještě nezná, nemá být trestaný
    this.lista = vytvorListu(this, this.t, 0, {
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.add.text(STRED.x, NAPOVEDA_Y, this.t.napoveda, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.zelena,
      align: "center", wordWrap: { width: NAVRH.sirka - 80 },
    }).setOrigin(0.5);
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
    this.ramecek = this.add.rectangle(0, 0, KARTA.sirka + 14, KARTA.vyska + 14)
      .setStrokeStyle(6, BARVY.terakota).setRounded(KARTA.zaobleni + 4).setVisible(false).setDepth(4);
    this.vytvorKarty();
    this.obnovListu();
    this.ovladaniKlavesnici();

    // návod se sám ukáže jen napoprvé; jinak se hned začne
    if (navodUzVidel(KLIC_NAVODU)) this.zacniChod();
    else ukazNavod(this, this.navod(), () => this.zacniChod());
  }

  /** Phaser volá každý snímek (asi 60× za sekundu); `delta` = ms od minulého snímku */
  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    this.hlidejCas(this.uplynuloMs / 1000);
    this.hlidejMichani(delta);
  }

  /** Návod přes hru; čas mezitím stojí */
  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  /** Kroky návodu z textů, ke každému obrázek */
  private navod(): Navod {
    const { nadpis, zacit } = this.t.navod;
    const kroky = hrajeSePrstem() ? this.t.navod.kroky : this.t.navod.krokyKlavesy;
    const mala = (prvek: Phaser.GameObjects.Container) => prvek.setScale(0.55);
    const obrazky = [
      () => mala(this.nakresliKartu(0, 0, { id: 0, surovina: "citron", druh: "obrazek", stav: "licem" }, true).kontejner),
      () => mala(this.nakresliKartu(0, 0, { id: 0, surovina: "citron", druh: "fakt", stav: "licem" }, true).kontejner),
      () => mala(this.nakresliKartu(0, 0, { id: 0, surovina: "citron", druh: "obrazek", stav: "rubem" }, false).kontejner),
      () => this.add.star(0, 0, 5, 18, 40, BARVY.horcice).setStrokeStyle(4, BARVY.inkoust),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  /** Dřevěný stůl – sahá přes okraje návrhu až k okrajům okna */
  private vytvorStul() {
    const sirka = NAVRH.sirka + 2 * PRESAH;
    const vyska = NAVRH.vyska - STUL_Y + PRESAH;
    this.add.rectangle(STRED.x, STUL_Y + vyska / 2, sirka, vyska, BARVY.drevo);
    this.add.rectangle(STRED.x, STUL_Y, sirka, 6, BARVY.inkoust);
  }

  /** Rozloží karty chodu na stůl (rubem nahoru) */
  private vytvorKarty() {
    this.karty.forEach((k) => k.kontejner.destroy());
    this.karty = this.kolo.karty.map((karta, i) => {
      const { x, y } = this.poloha(i);
      const naStole = this.nakresliKartu(x, y, karta, false);
      naStole.kontejner.setSize(KARTA.sirka, KARTA.vyska).setInteractive({ useHandCursor: true });
      naStole.kontejner.on("pointerup", () => this.tukni(this.indexKarty(karta.id)));
      return naStole;
    });
    this.vybrana = Math.min(this.vybrana, this.karty.length - 1);
    this.posunRamecek();
  }

  /** Kde leží karta na políčku `index` (karty jsou vycentrované na stole) */
  private poloha(index: number): { x: number; y: number } {
    const { sloupce } = HODNOTY;
    const radky = this.kolo.radky;
    const krokX = KARTA.sirka + MRIZKA.mezera;
    const krokY = KARTA.vyska + MRIZKA.mezera;
    const vyskaMrizky = radky * krokY - MRIZKA.mezera;
    const prvniY = (MRIZKA.horni + MRIZKA.dolni) / 2 - vyskaMrizky / 2 + KARTA.vyska / 2;
    const prvniX = STRED.x - ((sloupce - 1) * krokX) / 2;
    return { x: prvniX + (index % sloupce) * krokX, y: prvniY + Math.floor(index / sloupce) * krokY };
  }

  /**
   * Nakreslí kartu: rub = zelený s otazníkem, líc = obrázek (bílý) nebo informace (žlutá).
   * `licem` = má být hned vidět líc (do návodu).
   */
  private nakresliKartu(x: number, y: number, karta: Karta, licem: boolean): KartaNaStole {
    const { sirka, vyska, zaobleni, stin } = KARTA;
    const lic = karta.druh === "obrazek"
      ? this.add.image(0, 0, klicSuroviny(karta.surovina))
      : this.add.text(0, 0, this.t.karty[karta.surovina], {
        fontFamily: PISMA.text, fontStyle: "700", fontSize: "20px", color: BARVY_TEXTU.inkoust,
        align: "center", wordWrap: { width: KARTA.sirkaTextu }, lineSpacing: 2,
      }).setOrigin(0.5);
    const rub = this.add.text(0, 0, "?", {
      fontFamily: PISMA.komiks, fontSize: "84px", color: BARVY_TEXTU.papir,
    }).setOrigin(0.5);
    const plocha = this.add.rectangle(0, 0, sirka, vyska, BARVY.zelena).setRounded(zaobleni).setStrokeStyle(4, BARVY.inkoust);
    const kontejner = this.add.container(x, y, [
      this.add.rectangle(stin, stin, sirka, vyska, BARVY.inkoust).setRounded(zaobleni),
      plocha, rub, lic,
    ]).setDepth(2);
    const naStole = { id: karta.id, kontejner, plocha, rub, lic };
    this.ukazStranu(naStole, karta, licem);
    return naStole;
  }

  /** Přebarví kartu podle toho, jestli je vidět líc, rub, nebo je nalezená */
  private ukazStranu(naStole: KartaNaStole, karta: Karta, licem: boolean) {
    naStole.rub.setVisible(!licem);
    naStole.lic.setVisible(licem);
    let barva: number = BARVY.zelena;
    if (licem) barva = karta.druh === "obrazek" ? BARVY.bila : BARVY.horcice;
    if (licem && karta.stav === "nalezena") barva = BARVY.mata;
    naStole.plocha.setFillStyle(barva);
  }

  /** Otočí kartu s animací (karta se zúží, vymění stranu a zase rozšíří) */
  private otocKartu(index: number, licem: boolean, poOtoceni?: () => void) {
    const naStole = this.karty[index];
    const karta = this.kolo.karty[index];
    if (chceOmezitPohyb()) {
      this.ukazStranu(naStole, karta, licem);
      poOtoceni?.();
      return;
    }
    this.tweens.add({
      targets: naStole.kontejner, scaleX: 0, duration: POLOVINA_OTOCENI, ease: "Quad.in",
      onComplete: () => {
        this.ukazStranu(naStole, karta, licem);
        this.tweens.add({ targets: naStole.kontejner, scaleX: 1, duration: POLOVINA_OTOCENI, ease: "Quad.out", onComplete: poOtoceni });
      },
    });
  }

  private indexKarty(id: number): number {
    return this.karty.findIndex((k) => k.id === id);
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  // ——— Klávesnice ———

  /** Šipky vybírají kartu, Enter nebo mezerník ji otočí (hra jde hrát i bez myši) */
  private ovladaniKlavesnici() {
    const klavesnice = this.input.keyboard;
    if (!klavesnice) return;
    const posun = (dx: number, dy: number) => {
      if (!this.bezi) return;
      if (this.ramecek.visible) {
        const { sloupce } = HODNOTY;
        const sloupec = Phaser.Math.Clamp((this.vybrana % sloupce) + dx, 0, sloupce - 1);
        const radek = Phaser.Math.Clamp(Math.floor(this.vybrana / sloupce) + dy, 0, this.kolo.radky - 1);
        this.vybrana = radek * sloupce + sloupec;
      }
      this.ramecek.setVisible(true);
      this.posunRamecek();
    };
    klavesnice.on("keydown-LEFT", () => posun(-1, 0));
    klavesnice.on("keydown-RIGHT", () => posun(1, 0));
    klavesnice.on("keydown-UP", () => posun(0, -1));
    klavesnice.on("keydown-DOWN", () => posun(0, 1));
    // Pozor: tyhle posluchače musí být přidané dřív než ty v návodu a okně AHA! –
    // Enter, který okno zavírá, tak nejdřív dojde sem (hra ještě stojí) a kartu neotočí.
    const otoc = () => { if (this.ramecek.visible) this.tukni(this.vybrana); };
    klavesnice.on("keydown-ENTER", otoc);
    klavesnice.on("keydown-SPACE", otoc);
  }

  private posunRamecek() {
    const { x, y } = this.poloha(this.vybrana);
    this.ramecek.setPosition(x, y);
  }

  // ——— Hra ———

  /** Hráč chce otočit kartu na políčku `index` */
  private tukni(index: number) {
    if (this.skonceno || !this.bezi || this.michaSe || index < 0) return;
    // dvě nepatřící karty ještě čekají na zakrytí? zakryjí se hned, ať se nemusí čekat
    if (this.kolo.cekaNaZakryti) this.zakryjNepatrici();

    const tah = this.kolo.otoc(index);
    if (tah.vysledek === "nic") return;
    this.vybrana = index;
    this.posunRamecek();

    this.otocKartu(index, true, () => {
      if (tah.vysledek === "dvojice") this.nalezenaDvojice(index, tah.novaInformace);
    });
    if (tah.vysledek === "vedle") {
      this.rekni(Phaser.Utils.Array.GetRandom(this.t.vedle), "jejda");
      this.zakryti = this.time.delayedCall(ZAKRYT_PO, () => this.zakryjNepatrici());
    }
  }

  private zakryjNepatrici() {
    this.zakryti?.remove();
    this.zakryti = undefined;
    for (const index of this.kolo.zakryj()) this.otocKartu(index, false);
  }

  /** Obě karty dvojice zezelenají, body, kombo; poprvé okno AHA! s celou informací */
  private nalezenaDvojice(index: number, novaInformace: boolean) {
    const karta = this.kolo.karty[index];
    const druhaIndex = this.kolo.karty.findIndex((k) => k.surovina === karta.surovina && k.id !== karta.id);
    for (const i of [index, druhaIndex]) {
      this.ukazStranu(this.karty[i], this.kolo.karty[i], true);
      if (!chceOmezitPohyb()) {
        this.tweens.add({ targets: this.karty[i].kontejner, scale: { from: 1.12, to: 1 }, duration: 260, ease: "Back.out" });
      }
    }
    const { x, y } = this.poloha(index);
    ukazCitoslovce(this, x, y - 60, Phaser.Utils.Array.GetRandom(this.t.citoslovce));
    const body = HODNOTY.bodyDvojice + (this.kolo.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0);
    ukazBody(this, x, y, body);
    this.obnovListu();
    if (this.kolo.kombo >= HODNOTY.komboOd) {
      ukazVelkyNapis(this, STRED.y, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
    }
    this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");

    if (!novaInformace) {
      if (this.kolo.hotovo) this.dokonciChod();
      return;
    }
    // okno AHA! – čas mezitím stojí; po zavření případně konec chodu
    this.bezi = false;
    this.time.delayedCall(PRED_INFORMACI, () => {
      ukazPredelChodu(this, {
        nadpis: this.t.informace.nadpis,
        nazev: this.t.suroviny[karta.surovina],
        popis: this.t.vic[karta.surovina],
        pokracovat: this.t.informace.pokracovat,
      }, () => {
        if (this.kolo.hotovo) this.dokonciChod();
        else this.bezi = true;
      });
    });
  }

  // ——— Čas a míchání ———

  /** Odpočet celých sekund chodu */
  private hlidejCas(uplynulo: number) {
    const zbyva = Math.max(0, Math.ceil(this.kolo.chod.delka - uplynulo));
    if (zbyva !== this.zbyvaSekund) {
      this.zbyvaSekund = zbyva;
      this.obnovListu();
    }
    if (zbyva === 0) this.skonci();
  }

  /** Ve chodu s mícháním Tečka co chvíli prohodí dvě zakryté karty */
  private hlidejMichani(delta: number) {
    const { michaniKazdych } = this.kolo.chod;
    if (michaniKazdych === 0 || this.michaSe) return;
    this.doMichani -= delta;
    if (this.doMichani > 0) return;
    this.doMichani = michaniKazdych * 1000;

    const prohozene = this.kolo.zamichej();
    if (!prohozene) return;
    const [a, b] = prohozene;
    [this.karty[a], this.karty[b]] = [this.karty[b], this.karty[a]];
    this.michaSe = true;
    ukazVelkyNapis(this, STRED.y, this.t.zamichanoNapis, BARVY_TEXTU.terakota);
    this.rekni(this.t.zamichano, "radost");

    const hotovo = () => { this.michaSe = false; };
    for (const index of [a, b]) {
      const { x, y } = this.poloha(index);
      const { kontejner } = this.karty[index];
      kontejner.setDepth(5);
      this.tweens.add({
        targets: kontejner, x, y, duration: chceOmezitPohyb() ? 1 : DOBA_MICHANI, ease: "Cubic.inOut",
        onComplete: () => { kontejner.setDepth(2); hotovo(); },
      });
    }
  }

  // ——— Chody ———

  /** Nový chod začíná: čas od nuly */
  private zacniCasChodu() {
    this.uplynuloMs = 0;
    this.zbyvaSekund = this.kolo.chod.delka;
    this.doMichani = this.kolo.chod.michaniKazdych * 1000;
  }

  /** Začátek chodu: případně nakouknutí na všechny karty, pak se hraje */
  private zacniChod(uvodniHlaska?: string) {
    const { nakouknutiMs, nazev } = this.kolo.chod;
    const hlaska = uvodniHlaska ?? (this.kolo.cisloChodu === 1
      ? (hrajeSePrstem() ? this.t.start : this.t.startKlavesy)
      : this.t.chody.start[nazev]);
    this.rekni(hlaska, "ahoj");
    if (nakouknutiMs === 0) { this.bezi = true; return; }

    ukazVelkyNapis(this, NAKOUKNUTI_Y, this.t.nakouknuti);
    this.karty.forEach((_, i) => this.otocKartu(i, true));
    this.time.delayedCall(nakouknutiMs, () => {
      this.karty.forEach((_, i) => this.otocKartu(i, false));
      this.time.delayedCall(2 * POLOVINA_OTOCENI, () => { this.bezi = true; });
    });
  }

  /** Všechny dvojice nalezené: bonus za čas, oslava, přestávka a další chod (nebo konec) */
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
      }, () => {
        this.vytvorKarty();
        this.zacniCasChodu();
        this.obnovListu();
        this.zacniChod();
      });
    });
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    this.zakryti?.remove();

    if (this.kolo.vsechnoHotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy();
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", TECKA.velikost));

    this.time.delayedCall(800, () => ukazKonecKola(this, {
      nadpis: this.kolo.vsechnoHotovo ? this.t.konecHotovo : this.t.konecCas,
      hodnoceni: this.t.konecHvezdy[hvezdy],
      souhrn: doplnText(this.t.konecSouhrn, { body: this.kolo.body, tahy: this.kolo.tahy }),
      coSePokazilo: "",
      tip: this.kolo.vsechnoHotovo ? "" : this.t.tipy.cas,
      hvezdy,
      popisZnovu: this.t.znovu,
      popisMenu: this.t.menu,
      poZnovu: () => this.scene.restart(),
      poMenu: () => this.scene.start("Uvod"),
    }));
  }

  // ——— Tečka mluví ———

  /** Tečka se na chvilku zatváří a pak se vrátí do klidu */
  private nalada(nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.navratNalady?.remove();
    this.navratNalady = this.time.delayedCall(900, () => {
      if (!this.skonceno) this.tecka.setTexture(klicTecky("ahoj", TECKA.velikost));
    });
  }

  /** Bublina vedle Tečky dole pod kartami; po chvíli sama zmizí */
  private rekni(text: string, nalada: Nalada) {
    this.nalada(nalada);
    this.bublina?.destroy();
    this.schovaniBubliny?.remove();
    const ocasek = { x: TECKA.x + 40, y: TECKA.y - 10 };
    const bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, ocasek, BUBLINA.sirka).setDepth(3);
    this.bublina = bublina;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
    this.schovaniBubliny = this.time.delayedCall(DOBA_BUBLINY, () => bublina.destroy());
  }
}
