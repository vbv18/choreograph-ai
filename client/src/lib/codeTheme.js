// GitHub syntax theme for react-syntax-highlighter.
// Colours live in index.css, so code follows the app theme.
const keyword = { color: "var(--syntax-keyword)" };
const string = { color: "var(--syntax-string)" };
const title = { color: "var(--syntax-title)" };
const number = { color: "var(--syntax-number)" };
const tag = { color: "var(--syntax-tag)" };
const variable = { color: "var(--syntax-variable)" };
const comment = { color: "var(--color-code-muted)" };

export const codeTheme = {
  hljs: {
    color: "var(--color-code-ink)",
    background: "var(--color-code)",
    overflowX: "auto",
  },
  "hljs-keyword": keyword,
  "hljs-type": keyword,
  "hljs-doctag": keyword,
  "hljs-template-tag": keyword,
  "hljs-string": string,
  "hljs-regexp": string,
  "hljs-title": title,
  "hljs-section": number,
  "hljs-number": number,
  "hljs-literal": number,
  "hljs-attr": number,
  "hljs-attribute": number,
  "hljs-meta": number,
  "hljs-selector-class": number,
  "hljs-selector-id": number,
  "hljs-name": tag,
  "hljs-selector-tag": tag,
  "hljs-selector-pseudo": tag,
  "hljs-quote": tag,
  "hljs-built_in": variable,
  "hljs-symbol": variable,
  "hljs-variable": variable,
  "hljs-template-variable": variable,
  "hljs-comment": comment,
  "hljs-emphasis": { fontStyle: "italic" },
  "hljs-strong": { fontWeight: "bold" },
};
