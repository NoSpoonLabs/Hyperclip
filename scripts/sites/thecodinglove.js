// thecodinglove.com: adds three copy buttons below every post GIF (served as <video> with a GIF fallback).
(() => {
  const { copyText, normalizeText, escapeLinkText } = globalThis.hyperclip;

  const BUTTON_CLASS = "hyperclip-button";
  const GROUP_CLASS = "hyperclip-button-group";
  const MARK_ATTR = "data-hyperclip-buttons";
  const FEEDBACK_MS = 1500; // how long "Copied ✓" / "Failed ✗" stays on the button
  const SCAN_DEBOUNCE_MS = 200;

  // The GIF URL: prefer the <object> fallback, otherwise derive it from the webm/mp4 source.
  // Returns null if the video has neither.
  function getGifUrl(video) {
    const object = video.querySelector('object[data$=".gif"], object[type="image/gif"]');
    if (object && object.data) return object.data;

    const source = video.querySelector("source[src]");
    return source ? source.src.replace(/\.(webm|mp4)(\?.*)?$/i, ".gif") : null;
  }

  // The URL if it is an http(s) URL, otherwise null (a missing value or e.g. a javascript: URL).
  function httpUrl(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  }

  // The http(s) URL as a Markdown link target, or null. Characters that could end the target are percent-encoded.
  function markdownUrl(value) {
    const url = httpUrl(value);
    return url && url.replace(/[()<> ]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  }

  // The post's title and permalink, read from the <h1> of the surrounding article
  // (falling back to the first <h1> on the page, and to the current URL). Null if the permalink is not http(s).
  function getPost(video) {
    const scope = video.closest("article") || document;
    const heading = scope.querySelector("h1") || document.querySelector("h1");
    const title = heading ? escapeLinkText(normalizeText(heading.textContent)) : "";
    const link = heading && heading.querySelector("a[href]");
    const href = markdownUrl(link ? link.href : location.href);
    return href ? { title, href } : null;
  }

  // Markdown formats. The blank lines are part of the format: they are what the target tools expect.
  // `title` is already escaped and the URLs are already safe as link targets.
  const formats = {
    // Gitea: a linked heading followed by the GIF as an image
    gitea: ({ title, href }, gifUrl) => `\n### [${title}](${href})\n![${title}](${gifUrl})`,
    // Skirnir: only the linked heading, padded with blank lines
    skirnir: ({ title, href }) => `\n\n### [${title}](${href})\n`,
  };

  // A button that copies `getText()` when clicked and briefly shows whether that worked.
  // A null text copies nothing and shows the failure, rather than copying something wrong.
  function createButton(label, getText) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = BUTTON_CLASS;
    button.textContent = label;

    button.addEventListener("click", async (e) => {
      // Do not let surrounding links or handlers react to the click
      e.preventDefault();
      e.stopPropagation();

      const text = getText();
      const ok = text !== null && (await copyText(text));
      button.textContent = ok ? "Copied ✓" : "Failed ✗";
      button.classList.toggle("hyperclip-ok", ok);
      button.classList.toggle("hyperclip-fail", !ok);

      setTimeout(() => {
        button.textContent = label;
        button.classList.remove("hyperclip-ok", "hyperclip-fail");
      }, FEEDBACK_MS);
    });

    return button;
  }

  function addButtons(video) {
    if (video.hasAttribute(MARK_ATTR)) return;
    const gifUrl = getGifUrl(video);
    if (!gifUrl) return;
    video.setAttribute(MARK_ATTR, "1");

    const urlButton = createButton("Copy GIF URL", () => httpUrl(gifUrl));
    urlButton.title = gifUrl;
    const giteaButton = createButton("Copy for Gitea", () => {
      const post = getPost(video);
      const gifTarget = markdownUrl(gifUrl);
      return post && gifTarget ? formats.gitea(post, gifTarget) : null;
    });
    const skirnirButton = createButton("Copy for Skirnir", () => {
      const post = getPost(video);
      return post ? formats.skirnir(post) : null;
    });

    const group = document.createElement("div");
    group.className = GROUP_CLASS;
    group.append(urlButton, giteaButton, skirnirButton);
    video.insertAdjacentElement("afterend", group);
  }

  function scan() {
    for (const video of document.querySelectorAll("video")) addButtons(video);
  }

  scan();

  // Cover dynamically loaded content (infinite scroll, navigation)
  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(scan, SCAN_DEBOUNCE_MS);
  }).observe(document.body, { childList: true, subtree: true });
})();
