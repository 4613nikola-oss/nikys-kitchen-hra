// Minihra Haló!: Tečkino bistro. K pultu chodí zákazníci (ve druhém chodu volají po telefonu)
// s objednávkou v bublině. Ťukáním na regál nandáš jídlo na podnos a tlačítkem PODAT ho zákazníkovi podáš
// (PODAT zezelená, když podnos sedí; v bublině se odškrtává, co už je na podnosu).
// U prvního zákazníka hráče provede Tečka krok za krokem a čas mezitím stojí.
// Na počítači i klávesami: 1–6 regál, Q W E zákazníci, X vysypat podnos.
// Pravidla jsou v src/halo/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { castJidla } from "../krup/pravidla";
import { KoloHalo, maNavic, prubeh, sedi, type Cast, type DruhChyby, type Objednavka, type Udalost } from "../halo/pravidla";
import { nahodnyVzhled, vytvorTelefon, vytvorZakaznika, type KreslenyZakaznik, type NaladaZakaznika } from "../halo/kresbaZakaznika";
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
const POCITADLO = { x: 680, y: 98 };
const MISTA_X = [135, 360, 585];
// bublina s objednávkou: nahoře co chce, dole proužek trpělivosti
const OBJEDNAVKA = { y: 196, sirka: 206, vyska: 132, ocasek: 18, obsahY: -12, radek: 26, trpelivostY: 46 };
const ODSKRTNUTO = { dx: 24, dy: -24, polomer: 13 };     // zelené kolečko s fajfkou u hotové položky
const ZAKAZNIK = { y: 352, telefonY: 350, prichod: 40 };    // telefon stojí na pultu
const DOTYK = { y: 300, sirka: 220, vyska: 330 };        // kam se dá ťuknout, když chceš zákazníka obsloužit
const PULT = { y: 462, vyska: 60, sirka: 700 };
const TRPELIVOST = { sirka: 160, vyska: 12 };
const PODAT = { sirka: 196, vyska: 48, stin: 5, pulz: 1.08 };   // tlačítko PODAT na pultu u každého zákazníka
const ZARE_REGALU = { okraj: 18, od: 0.35, do: 0.9 };    // zelená záře za jídlem, na které má hráč ťuknout (průvodce)
const PODNOS = { x: 290, y: 556, sirka: 440, vyska: 104, mista: [-153, -51, 51, 153], polomerTalirku: 42, meritko: 0.62, popisekY: -52 };
const VYSYPAT = { x: 612, y: 556, sirka: 168, vyska: 60, klavesaY: 44 };
const REGAL = { y: 676, prvniX: 70, rozestup: 116, dlazdice: 104, meritko: 0.8 };
const IKONA_OBJEDNAVKY = { meritko: 0.72, sirka: 80, sirkaSPoctem: 112 };   // ve snídani jsou nejvýš dva kousky
const TECKA = { x: 95, y: 800, velikost: 130 };
const BUBLINA = { x: 410, y: 900, sirka: 460 };
const VELIKOST_OBRAZKU = 96;
const MRACI_SE_POD = 0.3;                // pod jakým podílem trpělivosti se zákazník mračí
const ZLUTA_POD = 0.6;
const DOBA_ZLOSTI = 900;                 // ms, jak dlouho se zákazník po špatném podnosu mračí
const PRESTAVKA_PRED_PREDELEM = 900;
const DOBA_BUBLINY = 2800;
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };
const KLIC_NAVODU = "hra-halo-navod-videno";
const KLAVESY_REGALU = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX"];
const KLAVESY_MIST = ["Q", "W", "E"];

type TextyHalo = Texty["halo"];

type StavPodat = "skryto" | "ceka" | "sedi";

/** Tlačítko PODAT: bílé, a když podnos sedí s objednávkou, zezelená a pulzuje */
interface TlacitkoPodat {
  kontejner: Phaser.GameObjects.Container;
  plocha: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  stav: StavPodat;
  pulz?: Phaser.Tweens.Tween;
}

/** Co je vidět na jednom místě u pultu */
interface MistoNaObrazovce {
  id: number | null;                       // který zákazník tu je (z pravidel)
  postava?: Phaser.GameObjects.Container;
  kresleny?: KreslenyZakaznik;             // jen u lidí, telefon náladu nemá
  objednavka?: Phaser.GameObjects.Container;
  obsahObjednavky?: Phaser.GameObjects.Container;   // překreslí se, když se změní podnos (odškrtávání)
  trpelivost?: Phaser.GameObjects.Rectangle;
  nalada: NaladaZakaznika;
  zlobiSeDo: number;                       // čas hry, do kdy se mračí kvůli špatnému podnosu
  podat: TlacitkoPodat;
}

export class Halo extends Phaser.Scene {
  private t!: TextyHalo;
  private kolo!: KoloHalo;
  private lista!: Lista;
  private mista: MistoNaObrazovce[] = [];
  private naPodnosu!: Phaser.GameObjects.Container;
  private pocitadlo!: Phaser.GameObjects.Text;
  private regal: Phaser.GameObjects.Image[] = [];
  private zare: Phaser.GameObjects.Rectangle[] = [];
  private regalKontejner!: Phaser.GameObjects.Container;
  /** průvodce u prvního zákazníka: čas stojí a Tečka radí krok za krokem */
  private ucim = false;
  private radaPruvodce = "";
  private skonceno = false;
  private bezi = false;
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  /** které rady už Tečka řekla – aby je neopakovala pořád */
  private rekla = new Set<string>();

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Halo");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, VELIKOST_OBRAZKU);
  }

  create() {
    this.t = texty(nactiJazyk()).halo;
    this.kolo = new KoloHalo();
    this.mista = [];
    this.regal = [];
    this.skonceno = false;
    this.bezi = false;
    this.rekla = new Set();
    this.ucim = this.kolo.chod.druh === "obrazky";
    this.radaPruvodce = "";
    this.zacniCasChodu();

    vycentrujKameru(this, "nahore");
    this.lista = vytvorListu(this, this.t, 0, {     // bez srdíček – kdo odejde, ten chybí v počtu
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.pocitadlo = this.add.text(POCITADLO.x, POCITADLO.y, "", {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.zelena,
    }).setOrigin(1, 0.5);
    this.vytvorPult();
    this.vytvorPodnos();
    this.vytvorRegal();
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
    this.ovladaniKlavesnici();
    this.obnovListu();
    this.rekni(hrajeSePrstem() ? this.t.start : this.t.startKlavesy, "ahoj");

    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    // během průvodce čas stojí: první zákazník počká a další nepřijdou
    const beh = this.ucim ? 0 : delta;
    this.uplynuloMs += beh;
    for (const udalost of this.kolo.obnov(beh)) this.zareagujNaUdalost(udalost);
    this.mista.forEach((_, i) => this.posunTrpelivost(i));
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
      () => vytvorZakaznika(this, 0, -8, nahodnyVzhled(() => 0.4)).kontejner.setScale(0.55),
      () => this.add.image(0, 0, klicSuroviny("vejce")),
      () => this.vytvorTalirek(0, 0, "chleba").setScale(1.1),
      () => vytvorTelefon(this, 0, -16).setScale(0.6),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  /** Dřevěný pult se třemi místy: u každého zákazníka tlačítko PODAT (na počítači i s písmenem klávesy) */
  private vytvorPult() {
    this.add.rectangle(STRED.x + 6, PULT.y + 6, PULT.sirka, PULT.vyska, BARVY.inkoust).setRounded(16).setDepth(1);
    this.add.rectangle(STRED.x, PULT.y, PULT.sirka, PULT.vyska, BARVY.drevo).setRounded(16).setStrokeStyle(5, BARVY.inkoust).setDepth(1);
    MISTA_X.forEach((x, i) => {
      const dotyk = this.add.zone(x, DOTYK.y, DOTYK.sirka, DOTYK.vyska).setInteractive({ useHandCursor: true });
      dotyk.on("pointerup", () => this.obsluz(i));
      this.mista.push({ id: null, nalada: "ceka", zlobiSeDo: 0, podat: this.vytvorPodat(x, i) });
    });
  }

  private vytvorPodat(x: number, i: number): TlacitkoPodat {
    const { sirka, vyska } = PODAT;
    const stin = this.add.rectangle(PODAT.stin, PODAT.stin, sirka, vyska, BARVY.inkoust).setRounded(14);
    const plocha = this.add.rectangle(0, 0, sirka, vyska, BARVY.bila).setRounded(14).setStrokeStyle(4, BARVY.inkoust);
    const popis = hrajeSePrstem() ? this.t.podat : `${this.t.podat} · ${KLAVESY_MIST[i]}`;
    const text = this.add.text(0, 0, popis, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5);
    const kontejner = this.add.container(x, PULT.y, [stin, plocha, text]).setDepth(2).setVisible(false);
    kontejner.setSize(sirka, vyska).setInteractive({ useHandCursor: true });
    const tlacitko: TlacitkoPodat = { kontejner, plocha, text, stav: "skryto" };
    kontejner.on("pointerover", () => plocha.setFillStyle(tlacitko.stav === "sedi" ? BARVY.zelenaHover : BARVY.mata));
    kontejner.on("pointerout", () => plocha.setFillStyle(tlacitko.stav === "sedi" ? BARVY.zelena : BARVY.bila));
    kontejner.on("pointerup", () => this.obsluz(i));
    return tlacitko;
  }

  /** PODAT: schované, když tu nikdo není; zelené a pulzující, když podnos sedí */
  private nastavPodat(i: number) {
    const zakaznik = this.kolo.mista[i];
    const stav: StavPodat = !zakaznik ? "skryto" : sedi(zakaznik.objednavka, this.kolo.podnos) ? "sedi" : "ceka";
    const tlacitko = this.mista[i].podat;
    if (stav === tlacitko.stav) return;
    tlacitko.stav = stav;
    tlacitko.kontejner.setVisible(stav !== "skryto");
    tlacitko.plocha.setFillStyle(stav === "sedi" ? BARVY.zelena : BARVY.bila);
    tlacitko.text.setColor(stav === "sedi" ? BARVY_TEXTU.bila : BARVY_TEXTU.inkoust);
    tlacitko.pulz?.remove();
    tlacitko.pulz = undefined;
    tlacitko.kontejner.setScale(1);
    if (stav === "sedi" && !chceOmezitPohyb()) {
      tlacitko.pulz = this.tweens.add({ targets: tlacitko.kontejner, scale: PODAT.pulz, duration: 420, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }

  /** Po každé změně podnosu nebo zákazníků: odškrtat bubliny, přebarvit PODAT, poradit (průvodce) */
  private obnovStav() {
    this.mista.forEach((_, i) => { this.nakresliObsahObjednavky(i); this.nastavPodat(i); });
    this.pruvodce();
  }

  /** Průvodce u prvního zákazníka: co udělat teď (ťuknout na jídlo, nebo na PODAT) */
  private pruvodce() {
    if (!this.ucim) return;
    const i = this.kolo.mista.findIndex((z) => z !== null);
    const zakaznik = i >= 0 ? this.kolo.mista[i] : null;
    if (!zakaznik) { this.zvyrazniRegal([]); return; }
    const { objednavka } = zakaznik;
    const { podnos } = this.kolo;
    let rada: string;
    if (sedi(objednavka, podnos)) {
      rada = hrajeSePrstem() ? this.t.krok2 : this.t.krok2Klavesy;
      this.zvyrazniRegal([]);
    } else if (maNavic(objednavka, podnos)) {
      rada = this.t.krokNavic;
      this.zvyrazniRegal([]);
    } else {
      rada = hrajeSePrstem() ? this.t.krok1 : this.t.krok1Klavesy;
      const chybi = prubeh(objednavka, podnos).filter((p) => p.ma < p.chce).map((p) => p.klic);
      this.zvyrazniRegal(this.kolo.chod.regal.flatMap((jidlo, r) => (chybi.includes(jidlo) ? [r] : [])));
    }
    if (rada !== this.radaPruvodce) {
      this.rekni(rada, "ahoj", true);
      this.radaPruvodce = rada;
    }
  }

  private zvyrazniRegal(indexy: number[]) {
    this.zare.forEach((zare, i) => zare.setVisible(indexy.includes(i)));
  }

  /** Podnos se čtyřmi talířky a tlačítko na vysypání */
  private vytvorPodnos() {
    const { x, y, sirka, vyska } = PODNOS;
    this.add.rectangle(x + 6, y + 6, sirka, vyska, BARVY.inkoust).setRounded(26);
    this.add.rectangle(x, y, sirka, vyska, BARVY.mata).setRounded(26).setStrokeStyle(5, BARVY.inkoust);
    this.add.text(x, y + PODNOS.popisekY, this.t.podnos, {
      fontFamily: PISMA.komiks, fontSize: "24px", color: BARVY_TEXTU.zelena, backgroundColor: BARVY_TEXTU.papir, padding: { x: 8, y: 0 },
    }).setOrigin(0.5);
    for (const dx of PODNOS.mista) {
      this.add.circle(x + dx, y, PODNOS.polomerTalirku, BARVY.bila).setStrokeStyle(3, BARVY.inkoust);
    }
    this.naPodnosu = this.add.container(x, y);
    vytvorTlacitko(this, VYSYPAT.x, VYSYPAT.y, this.t.vysypat, () => this.vysyp(), {
      sirka: VYSYPAT.sirka, vyska: VYSYPAT.vyska, barva: BARVY.bila, barvaHover: BARVY.ruzova, barvaTextu: BARVY_TEXTU.inkoust,
    });
    if (!hrajeSePrstem()) {
      this.add.text(VYSYPAT.x, VYSYPAT.y + VYSYPAT.klavesaY, this.t.vysypatKlavesa, {
        fontFamily: PISMA.text, fontSize: "18px", color: BARVY_TEXTU.tlumeny,
      }).setOrigin(0.5, 0);
    }
  }

  /** Talířek s jídlem (na podnosu a v návodu) */
  private vytvorTalirek(x: number, y: number, jidlo: Surovina): Phaser.GameObjects.Container {
    const talirek = this.add.circle(0, 0, PODNOS.polomerTalirku, BARVY.bila).setStrokeStyle(3, BARVY.inkoust);
    const obrazek = this.add.image(0, 0, klicSuroviny(jidlo)).setScale(PODNOS.meritko);
    return this.add.container(x, y, [talirek, obrazek]);
  }

  /** Regál se šesti jídly; mění se s chodem */
  private vytvorRegal() {
    this.regalKontejner = this.add.container(0, REGAL.y);
    this.kolo.chod.regal.forEach((jidlo, i) => {
      const x = REGAL.prvniX + i * REGAL.rozestup;
      const d = REGAL.dlazdice;
      const zare = this.add.rectangle(x, 0, d + ZARE_REGALU.okraj, d + ZARE_REGALU.okraj, BARVY.zelena).setRounded(24).setVisible(false);
      if (chceOmezitPohyb()) zare.setAlpha(ZARE_REGALU.do);
      else this.tweens.add({ targets: zare, alpha: { from: ZARE_REGALU.od, to: ZARE_REGALU.do }, duration: 500, yoyo: true, repeat: -1 });
      const stin = this.add.rectangle(x + 5, 5, d, d, BARVY.inkoust).setRounded(18);
      const plocha = this.add.rectangle(x, 0, d, d, BARVY.bila).setRounded(18).setStrokeStyle(4, BARVY.inkoust);
      const obrazek = this.add.image(x, 0, klicSuroviny(jidlo)).setScale(REGAL.meritko);
      const prvky: Phaser.GameObjects.GameObject[] = [zare, stin, plocha, obrazek];
      if (!hrajeSePrstem()) {
        prvky.push(this.add.text(x - d / 2 + 10, -d / 2 + 4, String(i + 1), {
          fontFamily: PISMA.komiks, fontSize: "24px", color: BARVY_TEXTU.inkoust,
        }));
      }
      plocha.setInteractive({ useHandCursor: true });
      plocha.on("pointerover", () => plocha.setFillStyle(BARVY.mata));
      plocha.on("pointerout", () => plocha.setFillStyle(BARVY.bila));
      plocha.on("pointerup", () => this.pridej(i));
      this.regalKontejner.add(prvky);
      this.regal[i] = obrazek;
      this.zare[i] = zare;
    });
  }

  private obnovRegal() {
    this.regalKontejner.destroy();
    this.regal = [];
    this.zare = [];
    this.vytvorRegal();
  }

  private obnovPodnos() {
    this.naPodnosu.removeAll(true);
    this.kolo.podnos.forEach((jidlo, i) => {
      this.naPodnosu.add(this.add.image(PODNOS.mista[i], 0, klicSuroviny(jidlo)).setScale(PODNOS.meritko));
    });
    this.obnovStav();
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
    this.pocitadlo.setText(doplnText(this.t.obslouzeno, { n: this.kolo.obslouzeno, cil: this.kolo.chod.cil }));
  }

  // ——— Zákazníci ———

  private prisel(i: number) {
    const zakaznik = this.kolo.mista[i];
    if (!zakaznik) return;
    this.odejdi(i, false);
    const misto = this.mista[i];
    const x = MISTA_X[i];
    misto.id = zakaznik.id;
    misto.nalada = "ceka";
    misto.zlobiSeDo = 0;
    if (this.kolo.chod.druh === "telefon") {
      misto.postava = vytvorTelefon(this, x, ZAKAZNIK.telefonY);
      misto.kresleny = undefined;
      ukazCitoslovce(this, x, ZAKAZNIK.telefonY - 70, this.t.halo, BARVY.horcice);
      if (!chceOmezitPohyb()) {
        this.tweens.add({ targets: misto.postava, angle: { from: -6, to: 6 }, duration: 70, yoyo: true, repeat: 5, onComplete: () => misto.postava?.setAngle(0) });
      }
    } else {
      misto.kresleny = vytvorZakaznika(this, x, ZAKAZNIK.y, nahodnyVzhled());
      misto.postava = misto.kresleny.kontejner;
    }
    this.vytvorObjednavku(i, x);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: misto.postava, y: { from: misto.postava.y + ZAKAZNIK.prichod, to: misto.postava.y }, alpha: { from: 0, to: 1 }, duration: 260, ease: "Back.out" });
      this.tweens.add({ targets: misto.objednavka, scale: { from: 0.6, to: 1 }, duration: 220, ease: "Back.out" });
    }
    if (this.kolo.chod.druh === "telefon") this.radaPoprve("telefon", this.t.telefonHlaska);
    this.obnovStav();
  }

  /** Zákazník odchází: spokojený nahoru, nespokojený dolů, null = jen uklidit (bez pohybu) */
  private odejdi(i: number, spokojeny: boolean | null) {
    const misto = this.mista[i];
    const { postava, objednavka } = misto;
    misto.id = null;
    misto.postava = undefined;
    misto.kresleny = undefined;
    misto.objednavka = undefined;
    misto.obsahObjednavky = undefined;
    misto.trpelivost = undefined;
    objednavka?.destroy();
    if (!postava) return;
    if (spokojeny === null || chceOmezitPohyb()) { postava.destroy(); return; }
    this.tweens.add({
      targets: postava, y: postava.y + (spokojeny ? -30 : 40), alpha: 0, duration: 380, ease: "Quad.in",
      onComplete: () => postava.destroy(),
    });
  }

  /** Bublina s objednávkou: nahoře co zákazník chce (odškrtává se), dole proužek trpělivosti */
  private vytvorObjednavku(i: number, x: number) {
    const { sirka, vyska, ocasek } = OBJEDNAVKA;
    const g = this.add.graphics().fillStyle(BARVY.bila).lineStyle(4, BARVY.inkoust);
    g.fillRoundedRect(-sirka / 2, -vyska / 2, sirka, vyska, 22).strokeRoundedRect(-sirka / 2, -vyska / 2, sirka, vyska, 22);
    g.fillTriangle(-ocasek, vyska / 2 - 3, ocasek, vyska / 2 - 3, 0, vyska / 2 + ocasek + 6);
    g.lineBetween(-ocasek, vyska / 2, 0, vyska / 2 + ocasek + 6).lineBetween(ocasek, vyska / 2, 0, vyska / 2 + ocasek + 6);
    const obsah = this.add.container(0, OBJEDNAVKA.obsahY);
    const y = OBJEDNAVKA.trpelivostY;
    const pozadi = this.add.rectangle(0, y, TRPELIVOST.sirka, TRPELIVOST.vyska, BARVY.papir).setStrokeStyle(3, BARVY.inkoust);
    const trpelivost = this.add.rectangle(-TRPELIVOST.sirka / 2, y, TRPELIVOST.sirka, TRPELIVOST.vyska, BARVY.zelena).setOrigin(0, 0.5);
    const misto = this.mista[i];
    misto.objednavka = this.add.container(x, OBJEDNAVKA.y, [g, obsah, pozadi, trpelivost]).setDepth(2);
    misto.obsahObjednavky = obsah;
    misto.trpelivost = trpelivost;
  }

  /** Obsah bubliny podle toho, co už je na podnosu: hotové položky mají zelenou fajfku */
  private nakresliObsahObjednavky(i: number) {
    const misto = this.mista[i];
    const zakaznik = this.kolo.mista[i];
    const obsah = misto.obsahObjednavky;
    if (!obsah || !zakaznik) return;
    obsah.removeAll(true);
    const polozky = prubeh(zakaznik.objednavka, this.kolo.podnos);
    if (zakaznik.objednavka.druh === "jidla" && this.kolo.chod.druh === "obrazky") {
      obsah.add(this.obrazkyObjednavky(polozky));
    } else {
      obsah.add(this.radkyObjednavky(zakaznik.objednavka, polozky));
    }
  }

  private obrazkyObjednavky(polozky: { klic: string; chce: number; ma: number }[]): Phaser.GameObjects.GameObject[] {
    const sirky = polozky.map((p) => (p.chce > 1 ? IKONA_OBJEDNAVKY.sirkaSPoctem : IKONA_OBJEDNAVKY.sirka));
    let x = -sirky.reduce((s, w) => s + w, 0) / 2;
    const prvky: Phaser.GameObjects.GameObject[] = [];
    polozky.forEach((p, i) => {
      const vpravo = x + sirky[i];
      const hotovo = p.ma >= p.chce;
      if (p.chce > 1) {
        // „2×“, a když je na podnosu teprve jeden, tak „1/2“
        const popis = p.ma > 0 && !hotovo ? `${p.ma}/${p.chce}` : `${p.chce}×`;
        prvky.push(this.add.text(x + 2, 0, popis, {
          fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: p.ma > 0 ? BARVY_TEXTU.zelena : BARVY_TEXTU.inkoust,
        }).setOrigin(0, 0.5));
      }
      const ix = vpravo - IKONA_OBJEDNAVKY.sirka / 2;
      prvky.push(this.add.image(ix, 0, klicSuroviny(p.klic as Surovina)).setScale(IKONA_OBJEDNAVKY.meritko));
      if (hotovo) prvky.push(this.vytvorFajfku(ix + ODSKRTNUTO.dx, ODSKRTNUTO.dy));
      x = vpravo;
    });
    return prvky;
  }

  /** Zelené kolečko s bílou fajfkou – tahle položka už je na podnosu */
  private vytvorFajfku(x: number, y: number): Phaser.GameObjects.Container {
    const r = ODSKRTNUTO.polomer;
    const kolecko = this.add.circle(0, 0, r, BARVY.zelena).setStrokeStyle(2, BARVY.bila);
    const fajfka = this.add.graphics().lineStyle(4, BARVY.bila).beginPath()
      .moveTo(-r * 0.45, 0).lineTo(-r * 0.1, r * 0.35).lineTo(r * 0.5, -r * 0.35).strokePath();
    return this.add.container(x, y, [kolecko, fajfka]);
  }

  /** Napsaná objednávka (telefon, přání): každý řádek zvlášť, hotový řádek s fajfkou a zeleně */
  private radkyObjednavky(objednavka: Objednavka, polozky: { klic: string; chce: number; ma: number }[]): Phaser.GameObjects.GameObject[] {
    const nazev = (klic: string) => (objednavka.druh === "jidla" ? this.t.jidla[klic as Surovina] : this.t.casti[klic as Cast]);
    const prvniY = -((polozky.length - 1) * OBJEDNAVKA.radek) / 2;
    const prvky: Phaser.GameObjects.GameObject[] = [];
    polozky.forEach((p, i) => {
      const y = prvniY + i * OBJEDNAVKA.radek;
      const hotovo = p.ma >= p.chce;
      const text = this.add.text(hotovo ? 12 : 0, y, `${p.chce}× ${nazev(p.klic)}`, {
        fontFamily: PISMA.text, fontStyle: "700", fontSize: "20px", color: hotovo ? BARVY_TEXTU.zelena : BARVY_TEXTU.inkoust,
      }).setOrigin(0.5);
      prvky.push(text);
      if (hotovo) prvky.push(this.vytvorFajfku(text.x - text.width / 2 - 14, y).setScale(0.75));
    });
    return prvky;
  }

  /** Proužek trpělivosti v bublině: zelený → žlutý → červený; pod třetinou se zákazník mračí */
  private posunTrpelivost(i: number) {
    const misto = this.mista[i];
    if (!misto.trpelivost || this.kolo.mista[i] === null) return;
    const podil = this.kolo.podilTrpelivosti(i);
    misto.trpelivost.setScale(podil, 1).setFillStyle(podil > ZLUTA_POD ? BARVY.zelena : podil > MRACI_SE_POD ? BARVY.horcice : BARVY.terakota);
    const nalada: NaladaZakaznika = podil < MRACI_SE_POD || this.time.now < misto.zlobiSeDo ? "zlost" : "ceka";
    if (nalada !== misto.nalada) {
      misto.nalada = nalada;
      misto.kresleny?.nastavNaladu(nalada);
      if (podil < MRACI_SE_POD) this.radaPoprve("dochazi", this.t.dochazi);
    }
  }

  private zareagujNaUdalost({ misto: i, co }: Udalost) {
    if (co === "prisel") { this.prisel(i); return; }
    const x = MISTA_X[i];
    this.mista[i].kresleny?.nastavNaladu("zlost");
    ukazCitoslovce(this, x, ZAKAZNIK.y - 80, this.t.odesel, BARVY.ruzova);
    if (!chceOmezitPohyb()) this.cameras.main.flash(120, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
    this.odejdi(i, false);
    this.rekni(this.t.odeselHlaska, "jejda");
    this.obnovStav();
  }

  // ——— Ovládání a hra ———

  private ovladaniKlavesnici() {
    const klavesnice = this.input.keyboard;
    if (!klavesnice) return;
    KLAVESY_REGALU.forEach((klavesa, i) => {
      klavesnice.on(`keydown-${klavesa}`, () => this.pridej(i));
      klavesnice.on(`keydown-NUMPAD_${klavesa}`, () => this.pridej(i));
    });
    KLAVESY_MIST.forEach((klavesa, i) => klavesnice.on(`keydown-${klavesa}`, () => this.obsluz(i)));
    klavesnice.on("keydown-X", () => this.vysyp());
    klavesnice.on("keydown-BACKSPACE", () => this.vysyp());
  }

  private pridej(i: number) {
    if (this.skonceno || !this.bezi) return;
    if (this.kolo.pridej(i) === "plno") { this.rekni(this.t.plno, "jejda"); return; }
    this.obnovPodnos();
    const obrazek = this.regal[i];
    if (obrazek && !chceOmezitPohyb()) {
      this.tweens.add({ targets: obrazek, scale: { from: REGAL.meritko * 1.2, to: REGAL.meritko }, duration: 160, ease: "Back.out" });
    }
  }

  private vysyp() {
    if (this.skonceno || !this.bezi) return;
    if (this.kolo.vysyp()) this.obnovPodnos();
  }

  private obsluz(i: number) {
    if (this.skonceno || !this.bezi) return;
    const podnos = [...this.kolo.podnos];
    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.obsluz(i);
    const x = MISTA_X[i];
    const misto = this.mista[i];
    switch (vysledek) {
      case "nikdo":
        return;
      case "prazdnyPodnos":
        this.rekni(this.t.prazdnyPodnos, "ahoj");
        return;
      case "spatne":
        this.obnovPodnos();
        ukazCitoslovce(this, x, ZAKAZNIK.y - 80, this.t.spatne, BARVY.ruzova);
        misto.kresleny?.nastavNaladu("zlost");
        misto.nalada = "zlost";
        misto.zlobiSeDo = this.time.now + DOBA_ZLOSTI;
        if (misto.postava && !chceOmezitPohyb()) {
          const postava = misto.postava;
          this.tweens.add({ targets: postava, x: { from: x - 8, to: x + 8 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => postava.setX(x) });
        }
        this.rekni(this.vysvetliChybu(podnos), "jejda");
        return;
      case "obslouzeno":
        this.obnovPodnos();
        misto.kresleny?.nastavNaladu("radost");
        ukazCitoslovce(this, x, ZAKAZNIK.y - 80, Phaser.Utils.Array.GetRandom(this.t.citoslovce));
        ukazBody(this, x + 60, ZAKAZNIK.y - 30, this.kolo.body - bodyPred);
        this.odejdi(i, true);
        this.obnovStav();
        if (this.ucim) {
          // průvodce skončil: teď už čas běží a přicházejí další zákazníci
          this.ucim = false;
          this.zvyrazniRegal([]);
          this.rekni(this.t.krok3, "radost");
        } else {
          this.nalada("radost");
        }
        this.obnovListu();
        if (this.kolo.hotovo) this.dokonciChod();
    }
  }

  /** V přáních Tečka řekne, co je co (ryba = bílkovina…), jinak jen ať se hráč podívá do bubliny */
  private vysvetliChybu(podnos: Surovina[]): string {
    if (this.kolo.chod.druh !== "prani") return this.t.spatneHlaska;
    const seznam = [...new Set(podnos)].map((jidlo) => `${this.t.jidla[jidlo]} = ${this.t.casti[castJidla(jidlo)]}`).join(", ");
    return doplnText(this.t.coJeCo, { seznam });
  }

  private radaPoprve(klic: string, text: string) {
    if (this.rekla.has(klic)) return;
    this.rekla.add(klic);
    this.rekni(text, "ahoj");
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
    this.mista.forEach((_, i) => this.odejdi(i, null));
    this.obnovPodnos();
    this.obnovRegal();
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

  /** Tečka něco řekne; naporad = bublina zůstane, dokud Tečka neřekne něco jiného (průvodce) */
  private rekni(text: string, nalada: Nalada, naporad = false) {
    if (!naporad) this.radaPruvodce = "";     // průvodce se pak ozve znovu při dalším kroku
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
