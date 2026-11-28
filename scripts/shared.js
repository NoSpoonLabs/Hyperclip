// Code shared by all site scripts.
// Content scripts listed in the same manifest entry share one global scope, so this is
// exposed as `globalThis.hyperclip` and picked up by the site scripts that are loaded after it.
(() => {
  // Control and format characters: bidi overrides, zero-width and tag characters, C0/C1 controls.
  // ZWNJ and ZWJ (U+200C, U+200D) stay, emoji sequences and some scripts need them.
  const INVISIBLE_CHARS = /(?![\u200C\u200D])[\p{Cc}\p{Cf}]/gu;

  // Fallback for pages where the async Clipboard API is denied (e.g. missing focus or permission policy).
  function copyWithTextarea(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();

    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      textarea.remove();
    }
  }

  globalThis.hyperclip = {
    // Copies `text` to the clipboard. Resolves to true on success, false otherwise.
    async copyText(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return copyWithTextarea(text);
      }
    },

    // Collapses runs of whitespace (line breaks and indentation of the page's markup) into single spaces.
    // Invisible characters are dropped, so a hostile title cannot smuggle hidden text into the clipboard.
    normalizeText(text) {
      return text.replace(/\s+/g, " ").replace(INVISIBLE_CHARS, "").replace(/ {2,}/g, " ").trim();
    },

    // Escapes text for a Markdown link text: brackets would end it early, "<" could start raw HTML or an autolink.
    escapeLinkText(text) {
      return text.replace(/[\\[\]<]/g, "\\$&");
    },
  };
})();
