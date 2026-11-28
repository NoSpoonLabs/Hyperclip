// github.com: copy links and buttons for the issue / pull request of the current page.
// - The number in the page header (e.g. "#1123") copies "<repo>#<number> <title>" on issues and
//   "PR <repo>#<number> <title>" on pull requests, e.g. "efcore#1123 ASP.NET Core 2.3 end of support - April 13, 2027".
// - Pull request pages get the buttons of NUMBER_BUTTONS behind that number.
// - Issue pages get a row of pills below the title: "Ref", the number, "M" and the slash commands of COMMANDS.
// The owner is left out of every reference except "Ref" and the commands with "{fullReference}"; the link URL
// carries it.
(() => {
  const { copyText, normalizeText, escapeLinkText } = globalThis.hyperclip;

  const MARK_ATTR = "data-hyperclip-number";
  const COMMAND_ATTR = "data-hyperclip-command"; // on a command pill, holds the slash command template
  const NUMBER_PILL_ATTR = "data-hyperclip-number-pill"; // on the pill that copies "<repo>#<number> <title>"
  const MARKDOWN_PILL_ATTR = "data-hyperclip-markdown-pill"; // on the pill that copies the Markdown link with title
  const ROW_CLASS = "hyperclip-command-row";
  const PILL_CLASS = "hyperclip-command-pill";
  const NUMBER_BUTTON_CLASS = "hyperclip-number-button"; // the buttons behind a pull request number
  const NUMBER_BUTTON_ATTR = "data-hyperclip-button"; // on such a button, holds its kind
  const FULL_REFERENCE_PILL_ATTR = "data-hyperclip-full-reference-pill"; // on the pill that copies "<owner>/<repo>#<n>"
  const LINK_COMMAND = "/link {fullReference}"; // offered on issues and pull requests
  const TEST_COMMAND = "/test-pr {reference}";
  const NUMBER_BUTTONS = [
    { kind: "full", label: "Ref", ariaLabel: "Copy owner/repo#number" },
    { kind: "markdown", label: "M", ariaLabel: "Copy Markdown link" },
    { kind: "title", label: "PR", ariaLabel: "Copy reference with PR and title" },
    { kind: "test", label: "test", ariaLabel: "Copy /test-pr command" },
    { kind: "link", label: "Link", ariaLabel: "Copy /link command" },
  ];
  const BUTTON_SELECTOR = `.${PILL_CLASS}, .${NUMBER_BUTTON_CLASS}`;
  const ISSUE_HEADER_SELECTOR = '[data-testid="issue-header"]';
  const COMMANDS = [
    { label: "Link", command: LINK_COMMAND },
    { label: "Ask-Me", command: "/ask-me {fullReference}" },
    { label: "Plan-Create", command: "/plan-create {fullReference}" },
    { label: "Plan-Implement", command: "/plan-implement {fullReference}" },
    { label: "Plan-Create and implement", command: "/plan-create-and-implement {fullReference}" },
    { label: "Concept", command: "/concept {reference}" },
    { label: "Concept with mockup", command: "/concept {reference} mockup" },
  ];
  const TOAST_CLASS = "hyperclip-toast";
  const TOAST_MS = 1500; // how long the toast stays visible
  const TOAST_GAP = 8; // distance between number and toast / toast and viewport edge, in px
  const SCAN_THROTTLE_MS = 200;
  const MAX_TITLE_DEPTH = 3; // how many parents above the number are searched for the title

  // The issue / PR of the current page, or null on any other page.
  // `exact` is false on sub pages such as /files or /commits.
  function pageInfo() {
    const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/(issues|pull)\/(\d+)(\/.*)?$/);
    if (!match) return null;
    const [, owner, repo, kind, number, rest] = match;
    return { owner, repo, kind, number, exact: !rest || rest === "/" };
  }

  // "repo#123": the number qualified by its repo, without the owner.
  const reference = (info) => `${info.repo}#${info.number}`;

  // "owner/repo#123": the fully qualified reference, which GitHub resolves from any repository.
  const fullReference = (info) => `${info.owner}/${reference(info)}`;

  // "repo#123" on issues, "PR repo#123" on pull requests.
  const labelledReference = (info) => (info.kind === "pull" ? `PR ${reference(info)}` : reference(info));

  // "[repo#123](https://github.com/owner/repo/pull/123)", or with " · <title>" in the link text.
  // The URL is rebuilt from its parts, so it never carries a sub page, query or #anchor of the current page.
  function markdownLink(info, title) {
    const text = title ? `${reference(info)} · ${title}` : reference(info);
    const url = `${location.origin}/${info.owner}/${info.repo}/${info.kind}/${info.number}`;
    return `[${escapeLinkText(text)}](${url})`;
  }

  // A slash command template with its placeholder filled in at click time: "{reference}" becomes
  // "<repo>#<number>", "{fullReference}" becomes "<owner>/<repo>#<number>".
  const fillCommand = (template, info) =>
    template.replace("{fullReference}", fullReference(info)).replace("{reference}", reference(info));

  // True if the element shows exactly this page's number, e.g. "#1123".
  const isOwnNumber = (el, info) => normalizeText(el.textContent) === `#${info.number}`;

  // --- Title lookup -------------------------------------------------------------------------------------------
  // GitHub's class names are hashed, so the title is found by what stays stable. Three strategies, in order
  // of preference:

  // 1. The .markdown-title element near the number. Issue header, PR header and both sticky headers nest it
  //    at different depths, so walk up a few parents.
  function titleNearNumber(numberEl) {
    let scope = numberEl.parentElement;
    for (let depth = 0; depth < MAX_TITLE_DEPTH && scope; depth++, scope = scope.parentElement) {
      const title = scope.querySelector(".markdown-title");
      if (title) return normalizeText(title.textContent);
    }
    return null;
  }

  // 2. The page heading, which ends with the number (also as screen-reader text: "Title - #123").
  function titleFromHeading(info) {
    const suffix = new RegExp(`[\\s-]*#${info.number}$`);
    for (const heading of document.querySelectorAll("h1")) {
      const text = normalizeText(heading.textContent);
      if (suffix.test(text)) return text.replace(suffix, "");
    }
    return null;
  }

  // 3. The document title. Only reliable on the main page: sub pages are titled "Files changed", "Commits", ...
  function titleFromDocument(info) {
    if (!info.exact) return null;
    const author = info.kind === "pull" ? "(?: by \\S+)?" : "";
    const match = document.title.match(new RegExp(`^(.+?)${author} · (?:Issue|Pull Request) #${info.number}(?: · |$)`));
    return match ? normalizeText(match[1]) : null;
  }

  const findTitle = (el, info) => titleNearNumber(el) || titleFromHeading(info) || titleFromDocument(info);

  // `format(title)`, or null if no title is found (a click would copy something half-empty).
  function withTitle(el, info, format) {
    const title = findTitle(el, info);
    return title ? format(title) : null;
  }

  // "<reference> <title>", copied by the header number and the number pill.
  const titledReference = (el, info) => withTitle(el, info, (title) => `${labelledReference(info)} ${title}`);

  // The issue / PR of the current page, or null if `el` is no longer in the page or the page is not of `kind`
  // (any kind if omitted). Repo and number are read from the URL at click time, not from the element.
  function currentInfo(el, kind) {
    const info = pageInfo();
    return info && el.isConnected && (!kind || info.kind === kind) ? info : null;
  }

  // The text to copy for a marked element, or null if it no longer is this page's issue / PR number
  // (the user navigated away, or React reused the element).
  function getCopyText(numberEl) {
    const info = currentInfo(numberEl);
    return info && isOwnNumber(numberEl, info) ? titledReference(numberEl, info) : null;
  }

  // --- Marking the number -------------------------------------------------------------------------------------

  // Marks the page's own number as clickable and drops marks that went stale. Cheap enough to run often.
  function scan() {
    const info = pageInfo();

    for (const el of document.querySelectorAll(`[${MARK_ATTR}]`)) {
      if (!info || !isOwnNumber(el, info)) el.removeAttribute(MARK_ATTR);
    }
    scanCommandRow(info);
    if (!info) return;

    // Every code token on a /files tab is a span: the includes() check skips them before any normalizing.
    const ownNumber = `#${info.number}`;
    for (const el of document.querySelectorAll("span")) {
      if (el.hasAttribute(MARK_ATTR) || el.childElementCount || !el.textContent.includes(ownNumber)) continue;
      // Only the page's own number, never a link or a reference to another issue
      if (!isOwnNumber(el, info) || el.closest("a")) continue;
      // Only mark it if there is a title to copy, otherwise a click would do nothing useful
      if (titledReference(el, info)) el.setAttribute(MARK_ATTR, "1");
    }
    scanNumberButtons(info);
  }

  // --- Buttons behind the number on pull request pages --------------------------------------------------------
  // Placed right behind every marked number, in the order of NUMBER_BUTTONS, so they show in the header and in the
  // sticky header. On pull requests the number sits outside the <h1>, so the buttons do not end up in the heading
  // text that titleFromHeading reads.

  function createButton(className, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    return button;
  }

  function createNumberButton({ kind, label, ariaLabel }) {
    const button = createButton(NUMBER_BUTTON_CLASS, label);
    button.setAttribute(NUMBER_BUTTON_ATTR, kind);
    button.setAttribute("aria-label", ariaLabel);
    return button;
  }

  // The marked number a button belongs to: the closest preceding sibling that is not a button itself.
  function numberOfButton(button) {
    let el = button.previousElementSibling;
    while (el && el.classList.contains(NUMBER_BUTTON_CLASS)) el = el.previousElementSibling;
    return el && el.hasAttribute(MARK_ATTR) ? el : null;
  }

  // Adds missing buttons and drops the ones whose number is gone (navigation without reload, React re-rendering).
  function scanNumberButtons(info) {
    const onPull = info && info.kind === "pull";

    for (const button of document.querySelectorAll(`.${NUMBER_BUTTON_CLASS}`)) {
      if (!onPull || !numberOfButton(button)) button.remove();
    }
    if (!onPull) return;

    for (const number of document.querySelectorAll(`[${MARK_ATTR}]`)) {
      let previous = number;
      for (const spec of NUMBER_BUTTONS) {
        let button = previous.nextElementSibling;
        if (!button || button.getAttribute(NUMBER_BUTTON_ATTR) !== spec.kind) {
          button = createNumberButton(spec);
          previous.after(button);
        }
        previous = button;
      }
    }
  }

  function getNumberButtonText(button) {
    const info = currentInfo(button, "pull");
    if (!info) return null;

    const kind = button.getAttribute(NUMBER_BUTTON_ATTR);
    if (kind === "full") return fullReference(info);
    if (kind === "markdown") return markdownLink(info);
    if (kind === "test") return fillCommand(TEST_COMMAND, info);
    if (kind === "link") return fillCommand(LINK_COMMAND, info);
    return withTitle(button, info, (title) => `${reference(info)} PR ${title}`);
  }

  // --- Command row on issue pages -----------------------------------------------------------------------------
  // GitHub's issue header region (title and actions) has a stable test id. The row is appended as its last child,
  // so it sits between the title and the "Open" / "Closed" state line, and React's own children keep their order.

  function createCommandRow(number) {
    const row = document.createElement("div");
    row.className = ROW_CLASS;
    row.dataset.hyperclipIssue = number;

    // The attribute tells getPillText what the pill copies
    const addPill = (label, attr, value = "") => {
      const pill = createButton(PILL_CLASS, label);
      pill.setAttribute(attr, value);
      row.appendChild(pill);
    };
    addPill("Ref", FULL_REFERENCE_PILL_ATTR);
    addPill(number, NUMBER_PILL_ATTR);
    addPill("M", MARKDOWN_PILL_ATTR);
    for (const { label, command } of COMMANDS) addPill(label, COMMAND_ATTR, command);
    return row;
  }

  // Adds the row on issue pages and removes rows that belong to another issue (navigation without reload).
  function scanCommandRow(info) {
    const wanted = info && info.kind === "issues" && info.exact ? info.number : null;

    for (const row of document.querySelectorAll(`.${ROW_CLASS}`)) {
      if (row.dataset.hyperclipIssue !== wanted) row.remove();
    }
    if (!wanted) return;

    const header = document.querySelector(ISSUE_HEADER_SELECTOR);
    if (header && !header.querySelector(`.${ROW_CLASS}`)) header.appendChild(createCommandRow(wanted));
  }

  function getPillText(pill) {
    const info = currentInfo(pill, "issues");
    if (!info) return null;

    if (pill.hasAttribute(NUMBER_PILL_ATTR)) return titledReference(pill, info);
    if (pill.hasAttribute(FULL_REFERENCE_PILL_ATTR)) return fullReference(info);
    if (pill.hasAttribute(MARKDOWN_PILL_ATTR)) return withTitle(pill, info, (title) => markdownLink(info, title));
    return fillCommand(pill.getAttribute(COMMAND_ATTR), info);
  }

  const getButtonText = (button) =>
    button.classList.contains(NUMBER_BUTTON_CLASS) ? getNumberButtonText(button) : getPillText(button);

  // --- Feedback toast -----------------------------------------------------------------------------------------
  // One fixed-position element on <body>. Ancestors with overflow: hidden (e.g. the sticky header) cannot clip
  // it, and it does not inherit the header's large font.
  let toast = null;
  let toastTimer = null;

  function showToast(anchor, ok) {
    if (!toast || !toast.isConnected) {
      toast = document.createElement("div");
      toast.className = TOAST_CLASS;
      toast.setAttribute("role", "status");
      (document.body || document.documentElement).appendChild(toast);
    }

    const icon = document.createElement("span");
    icon.className = `${TOAST_CLASS}-icon`;
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = ok ? "✓" : "✗";
    toast.replaceChildren(icon, ok ? "Copied" : "Copy failed");
    toast.dataset.state = ok ? "ok" : "fail";

    // Prefer below the number, flip above when there is no room. Keep it inside the viewport horizontally.
    const rect = anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = toast;
    const fitsBelow = rect.bottom + TOAST_GAP + height <= window.innerHeight;
    const centered = rect.left + rect.width / 2 - width / 2;
    const left = Math.min(Math.max(centered, TOAST_GAP), window.innerWidth - width - TOAST_GAP);
    toast.style.left = `${left}px`;
    toast.style.top = `${fitsBelow ? rect.bottom + TOAST_GAP : rect.top - TOAST_GAP - height}px`;
    toast.dataset.placement = fitsBelow ? "below" : "above";

    toast.setAttribute("data-visible", "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.removeAttribute("data-visible"), TOAST_MS);
  }

  // --- Events -------------------------------------------------------------------------------------------------

  const closestMarked = (e) => e.target.closest && e.target.closest(`[${MARK_ATTR}]`);
  const closestButton = (e) => e.target.closest && e.target.closest(BUTTON_SELECTOR);

  // One delegated listener instead of one per element: it survives React replacing elements, and the text is
  // resolved at click time. Capture phase, so GitHub's own handlers cannot swallow the click.
  document.addEventListener(
    "click",
    async (e) => {
      const button = closestButton(e);
      if (button) {
        e.preventDefault();
        e.stopPropagation();
        const text = getButtonText(button);
        if (text) showToast(button, await copyText(text));
        return;
      }

      const el = closestMarked(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();

      const text = getCopyText(el);
      if (!text) {
        el.removeAttribute(MARK_ATTR);
        return;
      }
      showToast(el, await copyText(text));
    },
    true
  );

  // Show what a click would copy as the native tooltip
  document.addEventListener("mouseover", (e) => {
    const button = closestButton(e);
    const buttonText = button && getButtonText(button);
    if (buttonText) button.title = `Copy "${buttonText}"`;

    const el = closestMarked(e);
    const text = el && getCopyText(el);
    if (text) el.title = `Copy "${text}"`;
  });

  // GitHub navigates without page reloads and renders its headers via React, so keep scanning. Throttle instead
  // of debounce, so constant DOM activity cannot postpone the scan forever.
  let scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    setTimeout(() => {
      scanScheduled = false;
      runScan();
    }, SCAN_THROTTLE_MS);
  }

  // Drops the mutation records of the scan's own buttons and rows, so they do not trigger another scan that
  // finds nothing to do. The scan is synchronous, so no other records can be pending at that point.
  function runScan() {
    scan();
    observer.takeRecords();
  }

  // Observe the document itself, not <body>: Turbo replaces the <body> element on navigation,
  // which would orphan the observer.
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document, { childList: true, subtree: true });
  for (const type of ["turbo:render", "turbo:load", "soft-nav:end", "pjax:end"]) {
    document.addEventListener(type, scheduleScan);
  }
  window.addEventListener("popstate", scheduleScan);

  runScan();
})();
