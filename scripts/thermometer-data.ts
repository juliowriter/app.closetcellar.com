/** Placeholder thermometers (Dec 2026 models): all battery, temperature + humidity; differ by case color and shape. */
import type { CatalogAttrs } from "../src/domain/types";

export const THERMOMETERS: { name: string; price: number; cost: number; attrs: CatalogAttrs }[] = [
  { name: "Thermometer — black, square", price: 99, cost: 35, attrs: { caseColor: "Black", shape: "square" } },
  { name: "Thermometer — white, rectangular", price: 99, cost: 35, attrs: { caseColor: "White", shape: "rectangular" } },
  { name: "Thermometer — brushed brass, round", price: 129, cost: 50, attrs: { caseColor: "Brushed brass", shape: "round" } },
];

const BATTERY = { en: "Battery thermometer with temperature and humidity", pt: "Termômetro a pilha com temperatura e umidade", es: "Termómetro a pilas con temperatura y humedad" };
const WITH_COOLING = { en: "Temperature and humidity control with the cooling system", pt: "Controle de temperatura e umidade junto com o climatizador", es: "Control de temperatura y humedad con la unidad de enfriamiento" };
const OLD_DIGITAL = { en: "Digital temperature display", pt: "Display digital de temperatura", es: "Pantalla digital de temperatura" };
const OLD_HUMIDITY = { en: "Temperature and humidity display", pt: "Display de temperatura e umidade", es: "Pantalla de temperatura y humedad" };

const map = (from: Record<string, string>, to: Record<string, string>) =>
  Object.fromEntries(Object.keys(to).map((l) => [l, { [from[l]]: to[l] }])) as Record<string, Record<string, string>>;

/** Per package code and language: old "What's included" line → new line. */
export const THERMO_COPY: Record<string, Record<string, Record<string, string>>> = {
  display: map(OLD_DIGITAL, BATTERY),
  display_plus: map(OLD_HUMIDITY, BATTERY),
  climate: map(OLD_HUMIDITY, WITH_COOLING),
};
