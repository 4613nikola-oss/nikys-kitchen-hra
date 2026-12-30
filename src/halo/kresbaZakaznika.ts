// Kresba zákazníka v Haló!: hlava, vlasy, ramena a obličej, který se mění podle nálady.
// Vzhled se vybírá náhodně (pleť, účes, vlasy, oblečení, brýle), ať u pultu stojí pokaždé někdo jiný.
// A telefon pro objednávky, které přijdou po telefonu.
import * as Phaser from "phaser";
import { BARVY, BARVY_LIDI } from "../styl";

export type Uces = "kratke" | "dlouhe" | "drdol" | "kudrny" | "zadne";
const UCESY: readonly Uces[] = ["kratke", "dlouhe", "drdol", "kudrny", "zadne"];

export interface Vzhled {
  kuze: number;
  uces: Uces;
  vlasy: number;
  obleceni: number;
  bryle: boolean;
}

export type NaladaZakaznika = "ceka" | "radost" | "zlost";

export interface KreslenyZakaznik {
  kontejner: Phaser.GameObjects.Container;
  nastavNaladu: (nalada: NaladaZakaznika) => void;
}

const HLAVA = { y: -20, polomer: 40 };
const RAMENA = { y: 62, sirka: 124, vyska: 70 };
const OBRYS = 4;

function vyber<T>(seznam: readonly T[], nahoda: () => number): T {
  return seznam[Math.min(seznam.length - 1, Math.floor(nahoda() * seznam.length))];
}

export function nahodnyVzhled(nahoda: () => number = Math.random): Vzhled {
  return {
    kuze: vyber(BARVY_LIDI.kuze, nahoda),
    uces: vyber(UCESY, nahoda),
    vlasy: vyber(BARVY_LIDI.vlasy, nahoda),
    obleceni: vyber(BARVY_LIDI.obleceni, nahoda),
    bryle: nahoda() < 0.3,
  };
}

/** Vlasy za hlavou (dlouhé) – kreslí se před hlavou, aby byly vzadu */
function vlasyVzadu(scena: Phaser.Scene, vzhled: Vzhled): Phaser.GameObjects.GameObject[] {
  if (vzhled.uces !== "dlouhe") return [];
  const { y, polomer } = HLAVA;
  return [scena.add.rectangle(0, y + 22, polomer * 2 + 14, polomer * 2 + 10, vzhled.vlasy).setRounded(30).setStrokeStyle(OBRYS, BARVY.inkoust)];
}

/** Vlasy na hlavě */
function vlasyNahore(scena: Phaser.Scene, vzhled: Vzhled): Phaser.GameObjects.GameObject[] {
  const { y, polomer } = HLAVA;
  const kresba = scena.add.graphics().fillStyle(vzhled.vlasy).lineStyle(OBRYS, BARVY.inkoust);
  switch (vzhled.uces) {
    case "zadne":
      return [];
    case "kudrny":
      for (const [dx, dy] of [[-30, -18], [-14, -34], [6, -38], [24, -28], [34, -10]]) {
        kresba.fillCircle(dx, y + dy, 16).strokeCircle(dx, y + dy, 16);
      }
      return [kresba];
    case "drdol":
      kresba.fillCircle(0, y - polomer - 6, 15).strokeCircle(0, y - polomer - 6, 15);
      break;
  }
  // čepička vlasů přes horní polovinu hlavy
  kresba.slice(0, y, polomer + 2, Math.PI, 0, false).fillPath();
  kresba.beginPath().arc(0, y, polomer + 2, Math.PI, 0, false).strokePath();
  return [kresba];
}

export function vytvorZakaznika(scena: Phaser.Scene, x: number, y: number, vzhled: Vzhled): KreslenyZakaznik {
  const { y: hy, polomer } = HLAVA;
  const ramena = scena.add.rectangle(0, RAMENA.y, RAMENA.sirka, RAMENA.vyska, vzhled.obleceni).setRounded(30).setStrokeStyle(OBRYS, BARVY.inkoust);
  const krk = scena.add.rectangle(0, hy + polomer + 4, 26, 22, vzhled.kuze).setStrokeStyle(OBRYS, BARVY.inkoust);
  const hlava = scena.add.circle(0, hy, polomer, vzhled.kuze).setStrokeStyle(OBRYS, BARVY.inkoust);
  const oci = [scena.add.circle(-14, hy - 2, 5, BARVY.inkoust), scena.add.circle(14, hy - 2, 5, BARVY.inkoust)];
  const tvare = [scena.add.circle(-24, hy + 12, 6, BARVY.ruzova, 0.8), scena.add.circle(24, hy + 12, 6, BARVY.ruzova, 0.8)];
  const prvky: Phaser.GameObjects.GameObject[] = [...vlasyVzadu(scena, vzhled), ramena, krk, hlava, ...tvare, ...oci];
  if (vzhled.bryle) {
    const bryle = scena.add.graphics().lineStyle(3, BARVY.inkoust);
    bryle.strokeCircle(-14, hy - 2, 11).strokeCircle(14, hy - 2, 11).lineBetween(-3, hy - 2, 3, hy - 2);
    prvky.push(bryle);
  }
  prvky.push(...vlasyNahore(scena, vzhled));
  const pusa = scena.add.graphics();
  const oboci = scena.add.graphics();
  prvky.push(pusa, oboci);

  const nastavNaladu = (nalada: NaladaZakaznika) => {
    pusa.clear().lineStyle(4, BARVY.inkoust);
    oboci.clear();
    const py = hy + 18;
    if (nalada === "radost") {
      pusa.fillStyle(BARVY.inkoust).slice(0, py - 4, 13, 0, Math.PI, false).fillPath();
    } else if (nalada === "zlost") {
      pusa.beginPath().arc(0, py + 10, 11, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340), false).strokePath();
      oboci.lineStyle(4, BARVY.inkoust).lineBetween(-22, hy - 18, -8, hy - 12).lineBetween(22, hy - 18, 8, hy - 12);
    } else {
      pusa.lineBetween(-9, py, 9, py);
    }
  };
  nastavNaladu("ceka");
  return { kontejner: scena.add.container(x, y, prvky), nastavNaladu };
}

/** Starý červený telefon se sluchátkem – objednávka po telefonu */
export function vytvorTelefon(scena: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const podstava = scena.add.rectangle(0, 40, 130, 74, BARVY.terakota).setRounded(22).setStrokeStyle(OBRYS, BARVY.inkoust);
  const cisla = scena.add.circle(0, 42, 24, BARVY.bila).setStrokeStyle(OBRYS, BARVY.inkoust);
  const stred = scena.add.circle(0, 42, 7, BARVY.inkoust);
  const sluchatko = scena.add.graphics().fillStyle(BARVY.terakota).lineStyle(OBRYS, BARVY.inkoust);
  sluchatko.fillRoundedRect(-72, -14, 144, 24, 12).strokeRoundedRect(-72, -14, 144, 24, 12);
  sluchatko.fillRoundedRect(-78, -22, 40, 34, 12).strokeRoundedRect(-78, -22, 40, 34, 12);
  sluchatko.fillRoundedRect(38, -22, 40, 34, 12).strokeRoundedRect(38, -22, 40, 34, 12);
  return scena.add.container(x, y, [podstava, cisla, stred, sluchatko]);
}
