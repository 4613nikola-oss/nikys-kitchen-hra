// Minihra Žbluňk! (v kódu Hrnec): ze skříněk kuchyňské linky vykukují suroviny a ty ťukáš
// na ty z receptu, než se schovají. Hlídáš srdíčka (chyby), zkažené suroviny a hrnec, který
// občas překypí – pak musíš ťuknout na Tečku, ať ho přiklopí.
// Kolo má tři chody (polévka → omeleta s tajným receptem → pizza na rychlost), mezi nimi je přestávka.
// Pravidla a čísla obtížnosti jsou v src/hrnec/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { vytvorHrnec, type Hrnec as KresbaHrnce } from "../hrnec/kresbaHrnce";
import {
  HODNOTY, KoloHrnce, dalsiDoSupliku, dalsiPrekypeniZa, dobaVSupliku, intervalSupliku,
  type DruhChyby, type ObsahSupliku, type Vysledek,
} from "../hrnec/pravidla";
import { vytvorSuplik, type Suplik } from "../hrnec/suplik";
import { NAVRH, PRESAH, STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU } from "../styl";
import { klicSuroviny, nactiObrazkySurovin } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVarovani, ukazVelkyNapis } from "../ui/efekty";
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
const HRNEC = { x: 320, y: 455 };
const TECKA = { x: 600, y: 330, velikost: 150 };
const POKLICKA = { x: HRNEC.x, y: 315 };   // kam Tečka skočí, když přiklápí hrnec
const BUBLINA = { x: 290, y: 262, sirka: 400 };
const OCASEK_BUBLINY = { x: TECKA.x - 60, y: TECKA.y - 10 };   // míří Tečce na tvář
const VAROVANI_Y = 435;
const LINKA = {
  deskaY: 598,                     // pracovní deska nad skříňkami
  sloupce: [140, 360, 580],
  radky: [698, 858],
  skrinka: { sirka: 196, vyska: 142 },
};
const ZRYCHLENI_V_SEKUNDE = 25;            // kdy se v každém chodu ukáže „rychleji!“
const PRESTAVKA_PRED_PREDELEM = 900;       // ms – chvilka na oslavu, než se ukáže další chod
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi", "premysli"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };   // terakota pro červený záblesk
const KLIC_NAVODU = "hra-hrnec-navod-videno";

type TextyHrnce = Texty["hrnec"];

export class Hrnec extends Phaser.Scene {
  private t!: TextyHrnce;
  private kolo!: KoloHrnce;
  private hrnec!: KresbaHrnce;
  private lista!: Lista;
  private recept!: KartaReceptu;
  private skrinky: Suplik[] = [];
  private skonceno = false;
  /** Na mobilu a tabletu je hra svižnější (prstem se ťuká rychleji než myší) */
  private prstem = false;
  /** Hra běží (ne když je otevřený návod nebo přestávka mezi chody) */
  private bezi = false;

  // čas – počítá se zvlášť pro každý chod
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private doDalsiSkrinky = 0;
  private zrychleniUkazano = false;
  private zkazenaUkazana = false;
  /** Za kolik ms se tajný recept schová (0 = už je schovaný, nebo se neschovává) */
  private doSkrytiReceptu = 0;

  // překypění
  private doPrekypeni = 0;
  private kypi = false;
  private zbyvaNaPoklicku = 0;
  private schovejVarovani?: () => void;

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;

  constructor() {
    super("Hrnec");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, 96);
  }

  create() {
    this.t = texty(nactiJazyk()).hrnec;
    this.kolo = new KoloHrnce();
    this.skonceno = false;
    this.prstem = hrajeSePrstem();
    this.bezi = false;
    this.zkazenaUkazana = false;
    this.zacniCasChodu();

    vycentrujKameru(this, "nahore");
    this.lista = vytvorListu(this, this.t, HODNOTY.zivoty, {
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.vytvorRecept();
    this.hrnec = vytvorHrnec(this, HRNEC.x, HRNEC.y);
    this.vytvorTecku();
    this.vytvorLinku();
    this.obnovListu();
    this.rekni(this.t.start, "ahoj");

    // návod se sám ukáže jen napoprvé; jinak se hraje hned
    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else this.otevriNavod();
  }

  /** Phaser volá každý snímek (asi 60× za sekundu); `delta` = ms od minulého snímku */
  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;

    this.otvirejSkrinky(delta, uplynulo);
    this.hlidejPrekypeni(delta);
    this.hlidejTajnyRecept(delta);
    this.hlidejCas(uplynulo);
  }

  /** Návod přes hru; čas, skříňky i hrnec mezitím stojí */
  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  /** Kroky návodu z textů, ke každému obrázek */
  private navod(): Navod {
    const { nadpis, kroky, zacit } = this.t.navod;
    const obrazky = [
      () => this.add.image(0, 0, klicSuroviny("rajce")),
      () => vytvorObrazekSuroviny(this, 0, 0, "mrkev", true),
      () => this.add.image(0, 0, klicTecky("jejda", TECKA.velikost)).setScale(0.7),
      () => vytvorObrazekSrdce(this),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  /** Karta s receptem právě vařeného chodu */
  private vytvorRecept() {
    this.recept = vytvorKartuReceptu(this, this.t.recepty[this.kolo.chod.nazev], this.kolo.recept);
  }

  /** Tečka sedí u hrnce; ťuknutím ho přiklopí, když kypí */
  private vytvorTecku() {
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(9);
    this.tecka.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.tuknutiNaTecku());
  }

  /** Kuchyňská linka: pracovní deska a pod ní 2 × 3 skříňky.
   *  Linka sahá přes okraje návrhu, takže na širokém i vysokém okně vede až k jeho okrajům. */
  private vytvorLinku() {
    const { deskaY, sloupce, radky, skrinka } = LINKA;
    const sirka = NAVRH.sirka + 2 * PRESAH;
    const vyskaLinky = NAVRH.vyska - deskaY + PRESAH;
    this.add.rectangle(STRED.x, deskaY + vyskaLinky / 2, sirka, vyskaLinky, BARVY.drevo).setStrokeStyle(4, BARVY.inkoust);
    this.add.rectangle(STRED.x, deskaY + 4, sirka, 26, BARVY.inkoust);
    this.add.rectangle(STRED.x, deskaY, sirka, 26, BARVY.zelena).setStrokeStyle(4, BARVY.inkoust);

    this.skrinky = radky.flatMap((y) => sloupce.map((x) => vytvorSuplik(this, x, y, skrinka.sirka, skrinka.vyska)));
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  private obnovRecept() {
    this.recept.obnov((surovina) => this.kolo.mame(surovina));
  }

  // ——— Co se děje každý snímek ———

  /** Co chvíli otevře náhodnou volnou skříňku; ke konci častěji a na kratší dobu */
  private otvirejSkrinky(delta: number, uplynulo: number) {
    this.doDalsiSkrinky -= delta;
    if (this.doDalsiSkrinky > 0) return;
    const { chod } = this.kolo;
    this.doDalsiSkrinky = intervalSupliku(chod, uplynulo, this.prstem);

    const volne = this.skrinky.filter((s) => !s.obsazeny());
    if (volne.length === 0) return;
    const skrinka = Phaser.Utils.Array.GetRandom(volne);
    const obsah = dalsiDoSupliku(this.kolo, uplynulo);
    skrinka.otevri(obsah, dobaVSupliku(chod, uplynulo, this.prstem), (obrazek) => this.vhod(obrazek, obsah));

    if (obsah.zkazena && !this.zkazenaUkazana) {
      this.zkazenaUkazana = true;
      this.rekni(this.t.varovaniZkazene, "jejda");
    }
  }

  private hlidejPrekypeni(delta: number) {
    if (!this.kypi) {
      this.doPrekypeni -= delta;
      if (this.doPrekypeni <= 0) this.zacniKypet();
      return;
    }
    this.zbyvaNaPoklicku -= delta;
    if (this.zbyvaNaPoklicku <= 0) this.prekypelo();
  }

  /** Tajný recept je vidět jen chvilku na začátku chodu (počítá se jen čas, kdy hra běží) */
  private hlidejTajnyRecept(delta: number) {
    if (this.doSkrytiReceptu <= 0) return;
    this.doSkrytiReceptu -= delta;
    if (this.doSkrytiReceptu <= 0) this.recept.skryj(this.t.skrytyRecept);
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
      ukazVelkyNapis(this, LINKA.deskaY, this.t.zrychluje, BARVY_TEXTU.terakota);
    }
    if (zbyva === 0) this.skonci();
  }

  // ——— Překypění a poklička ———

  private zacniKypet() {
    this.kypi = true;
    this.zbyvaNaPoklicku = HODNOTY.casNaPoklicku;
    this.hrnec.zacniKypet();
    this.tecka.setTexture(klicTecky("jejda", TECKA.velikost));
    this.schovejVarovani = ukazVarovani(this, HRNEC.x, VAROVANI_Y, this.t.prekypi, HODNOTY.casNaPoklicku);
  }

  private prestanKypet() {
    this.kypi = false;
    this.hrnec.prestanKypet();
    this.schovejVarovani?.();
    this.doPrekypeni = dalsiPrekypeniZa(this.kolo.chod) * 1000;
  }

  private tuknutiNaTecku() {
    if (this.skonceno || !this.bezi) return;
    if (this.kypi) this.priklopit();
    else this.rekni(this.t.ted, "premysli");
  }

  /** Hráč ťukl na Tečku včas: skočí na hrnec jako poklička */
  private priklopit() {
    this.prestanKypet();
    this.kolo.zachranenoPoklickou();
    this.obnovListu();
    ukazBody(this, POKLICKA.x, POKLICKA.y - 60, HODNOTY.bodyPoklicka);
    this.rekni(this.t.poklicka, "slavi");
    if (chceOmezitPohyb()) return;
    this.tweens.chain({
      targets: this.tecka,
      tweens: [
        { x: POKLICKA.x, y: POKLICKA.y, scale: 1.2, duration: 220, ease: "Quad.out" },
        { scaleY: 0.85, duration: 90, yoyo: true },
        { x: TECKA.x, y: TECKA.y, scale: 1, duration: 300, delay: 350, ease: "Quad.inOut" },
      ],
    });
  }

  private prekypelo() {
    this.prestanKypet();
    ukazCitoslovce(this, HRNEC.x, this.hrnec.hladina.y - 40, "ŠŠŠ!", BARVY.bila);
    this.kolo.chyba("prekypelo");
    this.ukazChybu(this.t.prekypelo);
  }

  // ——— Hra ———

  /** Hráč ťukl na surovinu ve skříňce: letí do hrnce a pravidla řeknou, jestli to bylo dobře */
  private vhod(obrazek: Phaser.GameObjects.Container, obsah: ObsahSupliku) {
    if (this.skonceno || !this.bezi) { obrazek.destroy(); return; }

    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.vhod(obsah.surovina, obsah.zkazena, obsah.zlata);
    const { hladina } = this.hrnec;
    const citoslovce = obsah.zlata && vysledek === "spravne"
      ? this.t.zlata
      : Phaser.Utils.Array.GetRandom(this.t.citoslovce);
    this.tweens.add({
      targets: obrazek, x: hladina.x, y: hladina.y, scale: 0.4, duration: chceOmezitPohyb() ? 1 : 280, ease: "Quad.in",
      onComplete: () => {
        obrazek.destroy();
        this.hrnec.zhoupni(BARVY.horcice);
        // citoslovce vyskočí vlevo nebo vpravo u hrnce, ať nezakryje bublinu Tečky
        const strana = Phaser.Math.RND.sign();
        ukazCitoslovce(this, hladina.x + strana * Phaser.Math.Between(120, 160), hladina.y + 20, citoslovce);
      },
    });

    this.zareaguj(vysledek, this.kolo.body - bodyPred);
    this.obnovListu();
    this.obnovRecept();
    if (this.kolo.hotovo) this.dokonciChod();
  }

  private zareaguj(vysledek: Vysledek, body: number) {
    if (vysledek !== "spravne") {
      this.ukazChybu(this.t[vysledek]);   // pravidla (kolo.vhod) chybu už započítala
      return;
    }
    this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");
    ukazBody(this, HRNEC.x, this.hrnec.hladina.y - 40, body);
    if (this.kolo.kombo >= HODNOTY.komboOd) {
      ukazVelkyNapis(this, HRNEC.y + 40, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
    }
  }

  /** Ukáže chybu, kterou už započítala pravidla: srdíčko pukne, záblesk, třesení, Tečka „jejda“ */
  private ukazChybu(hlaska: string) {
    this.lista.nastavZivoty(this.kolo.zivoty);
    this.obnovListu();
    this.rekni(hlaska, "jejda");
    ukazBody(this, HRNEC.x, this.hrnec.hladina.y - 40, HODNOTY.bodyChyba);
    if (!chceOmezitPohyb()) {
      this.cameras.main.shake(260, 0.012);
      this.cameras.main.flash(180, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
    }
    if (this.kolo.prohra) this.skonci();
  }

  // ——— Chody ———

  /** Nový chod začíná: čas od nuly, hrnec v klidu, tajný recept je chvilku vidět */
  private zacniCasChodu() {
    const { chod } = this.kolo;
    this.uplynuloMs = 0;
    this.zbyvaSekund = chod.delka;
    this.doDalsiSkrinky = 0;
    this.zrychleniUkazano = false;
    this.kypi = false;
    this.doPrekypeni = chod.prvniPrekypeni * 1000;
    this.doSkrytiReceptu = chod.receptSkryty ? HODNOTY.ukazatSkrytyReceptMs : 0;
  }

  /** Zastaví skříňky a hrnec (přestávka nebo konec) */
  private zastavKuchyn() {
    if (this.kypi) { this.hrnec.prestanKypet(); this.schovejVarovani?.(); this.kypi = false; }
    this.skrinky.forEach((skrinka) => skrinka.zavri());
  }

  /** Chod je uvařený: bonus za čas, oslava, přestávka a další chod (nebo konec) */
  private dokonciChod() {
    if (this.skonceno || this.kolo.prohra) return;
    if (this.kolo.vsechnoHotovo) { this.skonci(); return; }

    this.bezi = false;
    this.zastavKuchyn();
    this.kolo.pripoctiBonus(this.zbyvaSekund);
    this.obnovListu();
    this.tecka.setTexture(klicTecky("slavi", TECKA.velikost));
    ukazVelkyNapis(this, LINKA.deskaY, this.t.chody.hotovo);

    this.time.delayedCall(PRESTAVKA_PRED_PREDELEM, () => {
      const zivotyPred = this.kolo.zivoty;
      this.kolo.dalsiChod();
      const { nazev } = this.kolo.chod;
      ukazPredelChodu(this, {
        nadpis: doplnText(this.t.chody.nadpis, { n: this.kolo.cisloChodu }),
        nazev: this.t.chody.nazvy[nazev],
        popis: this.t.chody.popisy[nazev],
        pokracovat: this.t.chody.pokracovat,
      }, () => this.zacniDalsiChod(this.kolo.zivoty > zivotyPred));
    });
  }

  /** Po přestávce: nový recept, čas od začátku, případně srdíčko zpátky */
  private zacniDalsiChod(srdickoZpatky: boolean) {
    this.recept.znic();
    this.vytvorRecept();
    this.zacniCasChodu();
    this.lista.nastavZivoty(this.kolo.zivoty);
    this.obnovListu();
    const { nazev } = this.kolo.chod;
    this.rekni(srdickoZpatky ? this.t.chody.srdicko : this.t.chody.start[nazev], "radost");
    this.bezi = true;
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    this.zastavKuchyn();
    this.tecka.disableInteractive();

    if (this.kolo.vsechnoHotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy();
    this.obnovListu();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", TECKA.velikost));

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

  /** „Co se pokazilo: 2× zkažená · 1× překypělo“ (prázdné, když nic) */
  private coSePokazilo(): string {
    const druhy = Object.entries(this.kolo.chybyPodleDruhu) as [DruhChyby, number][];
    const seznam = druhy.filter(([, pocet]) => pocet > 0)
      .map(([druh, pocet]) => doplnText(this.t.druhyChyb[druh], { n: pocet }))
      .join(" · ");
    return seznam ? doplnText(this.t.konecCoSePokazilo, { seznam }) : "";
  }

  /** Rada podle nejčastější chyby; když nebyla chyba a hra není dohraná, došel čas */
  private tipNaPriste(): string {
    const chyba = this.kolo.nejcastejsiChyba();
    if (chyba) return this.t.tipy[chyba];
    return this.kolo.vsechnoHotovo ? "" : this.t.tipy.cas;
  }

  // ——— Tečka mluví ———

  private rekni(text: string, nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.bublina?.destroy();
    this.bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, OCASEK_BUBLINY, BUBLINA.sirka).setDepth(3);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
  }
}
