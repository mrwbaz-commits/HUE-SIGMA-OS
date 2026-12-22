const localePattern = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-[0-9]{3})?$/;
const placeholderPattern = /\{([a-zA-Z][a-zA-Z0-9_]*)\}/g;

export function createI18n({ catalogs, defaultLocale, locale = defaultLocale } = {}) {
  if (!catalogs || typeof catalogs !== "object" || Array.isArray(catalogs)) {
    throw new TypeError("Translation catalogs are required.");
  }
  if (!localePattern.test(defaultLocale) || !isCatalog(catalogs[defaultLocale])) {
    throw new TypeError("The default locale must have a valid translation catalog.");
  }

  for (const [localeId, messages] of Object.entries(catalogs)) {
    if (!localePattern.test(localeId) || !isCatalog(messages)) {
      throw new TypeError(`Translation catalog "${localeId}" is invalid.`);
    }
  }

  let activeLocale = defaultLocale;
  const service = {
    get locale() {
      return activeLocale;
    },
    get availableLocales() {
      return Object.keys(catalogs);
    },
    setLocale(nextLocale) {
      if (!Object.hasOwn(catalogs, nextLocale)) {
        throw new RangeError(`Translation catalog "${nextLocale}" is not available.`);
      }
      activeLocale = nextLocale;
    },
    t(key, values = {}) {
      const activeMessages = catalogs[activeLocale];
      const fallbackMessages = catalogs[defaultLocale];
      const message = Object.hasOwn(activeMessages, key)
        ? activeMessages[key]
        : fallbackMessages[key];
      if (typeof message !== "string") {
        throw new RangeError(`Translation key "${key}" is not defined.`);
      }
      return message.replace(placeholderPattern, (_, name) => {
        if (!Object.hasOwn(values, name)) {
          throw new RangeError(`Translation key "${key}" requires value "${name}".`);
        }
        return String(values[name]);
      });
    },
  };
  service.setLocale(locale);
  return Object.freeze(service);
}

function isCatalog(value) {
  return value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.values(value).every((message) => typeof message === "string");
}
