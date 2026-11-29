# Dağcılık / Mountaineering

A bilingual (Turkish + English) static website about mountaineering: featured peaks in Türkiye, safety rules, a gear list and a contact form.

## Run

No build step. Open `index.html` in a browser, or serve the folder:

```sh
npx serve .
# or
python -m http.server 8000
```

## Structure

```
index.html      Page markup (Turkish text by default)
css/style.css   Styles, responsive layout
js/i18n.js      Translations (tr, en) and peak data
js/main.js      Language switching, peak cards, mobile menu, form
```

## Adding text in both languages

1. Add the key to both `tr` and `en` in `js/i18n.js`.
2. Use it in HTML: `<p data-i18n="your.key">Türkçe metin</p>`.

The chosen language is saved in `localStorage`; on the first visit it follows the browser language and falls back to Turkish.

## Notes

- The contact form only validates in the browser. To actually receive messages, connect it to a backend or a form service.
- Peak elevations and seasons are general information. Check current conditions and permit rules before any climb.
