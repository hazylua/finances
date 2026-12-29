import { createInstance, type TFunction } from "i18next";

import en from "./locales/en.json" with { type: "json" };

declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

export const LOCALE = "en";

const instance = createInstance();
void instance.init({
  lng: LOCALE,
  fallbackLng: "en",
  resources: { en: { translation: en } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

export const t: TFunction = instance.t;
