# Hyperclip

A small Chrome extension that adds one-click **copy buttons** to websites, so you paste a ready-made link or snippet
instead of assembling it by hand. Manifest V3, plain JavaScript, no dependencies.

It asks for one permission, `clipboardWrite`, runs only on the two sites below and makes no network requests.

## thecodinglove.com

Three buttons below every GIF:

| Button | Copies |
| ------ | ------ |
| Copy GIF URL | `https://thecodinglove.com/content/053/KJlyCIr.gif` |
| Copy for Gitea | A Markdown heading linking to the post, followed by the GIF as an image |
| Copy for Skirnir | Only the linked Markdown heading, padded with blank lines |

## github.com

On issue and pull request pages, a click on the number in the header (`#728`) copies the number and the title.
The number is qualified by the repository name, and pull requests get a `PR ` prefix:

```text
shop#728 Fix login redirect
PR shop#731 Add coupon field
```

Hovering the number shows what a click would copy, and a small "Copied" toast confirms it.

Issue pages get a row of pills below the title:

| Pill | Copies (issue 728 of `acme/shop`) |
| ---- | --------------------------------- |
| **Ref** | `acme/shop#728` |
| **728** | `shop#728 Fix login redirect`, the same as the header number |
| **M** | `[shop#728 · Fix login redirect](https://github.com/acme/shop/issues/728)` |
| **Link** | `/link acme/shop#728` |
| **Ask-Me** | `/ask-me acme/shop#728` |
| **Plan-Create** | `/plan-create acme/shop#728` |
| **Plan-Implement** | `/plan-implement acme/shop#728` |
| **Plan-Create and implement** | `/plan-create-and-implement acme/shop#728` |
| **Concept** | `/concept shop#728` |
| **Concept with mockup** | `/concept shop#728 mockup` |

Pull request pages get buttons right behind the number, also in the sticky header and on the "Files changed" tab:

| Button | Copies (pull request 731 of `acme/shop`) |
| ------ | ---------------------------------------- |
| **Ref** | `acme/shop#731` |
| **M** | `[shop#731](https://github.com/acme/shop/pull/731)` |
| **PR** | `shop#731 PR Add coupon field` |
| **test** | `/test-pr shop#731` |
| **Link** | `/link acme/shop#731` |

The slash commands are meant to be pasted into a coding agent; to use your own, edit `COMMANDS`, `LINK_COMMAND` and
`TEST_COMMAND` in `scripts/sites/github.js`.

Copied titles lose invisible characters (bidi overrides, zero-width and control characters), and inside a Markdown
link `\`, `[`, `]` and `<` are escaped, so a title cannot end the link early or start raw HTML.

## Install

Hyperclip is not in the Chrome Web Store, so you load it as an unpacked extension. The build needs
[Node.js](https://nodejs.org/) 18 or newer; there is nothing to `npm install`.

1. Clone this repository and run `npm run publish`. It copies the extension files into `publish/`.
2. Open `chrome://extensions`, enable **Developer mode** and click **Load unpacked** on the `publish/` folder.
3. Reload any open thecodinglove.com or GitHub tab.

Without Node.js: download `hyperclip-<version>.zip` from the latest
[release](https://github.com/NoSpoonLabs/Hyperclip/releases), unzip it and load that folder in step 2.

After a code change, run `npm run publish` again and click the reload icon of the extension.

## How it works

One content script per site (`scripts/sites/`) finds the elements, attaches the copy behavior and keeps watching the
page with a `MutationObserver`, because both sites load content dynamically. Copying uses the Clipboard API with an
`execCommand("copy")` fallback.

- **thecodinglove.com:** the GIF URL comes from the `<object>` fallback of each `<video>`, or from the video source
  with `.webm` / `.mp4` swapped for `.gif`. Title and permalink come from the post's `<h1>`. Only `http:` / `https:`
  URLs are copied; for any other URL the button copies nothing and shows "Failed ✗".
- **github.com:** only `/<owner>/<repo>/issues/<n>` and `/<owner>/<repo>/pull/<n>` pages, and only the page's own
  number, never a reference to another issue. GitHub's class names are hashed, so the number is found by its text
  and the title through fallbacks (`.markdown-title`, page heading, document title). Without a title nothing is
  copied. Repository and number are read from the URL at click time.

## Development

[AGENTS.md](AGENTS.md) has the commands, the project structure and the conventions, for humans and coding agents.

## Known limitations

- **GitHub pages:** only issue and pull request detail pages are covered, not lists, commits or file links.
- **GitHub markup:** the script depends on the number being rendered as `#<n>` inside a `<span>`, and the pills on
  the `issue-header` test id. If GitHub changes either, the number stops being clickable or the pills do not appear.
- **thecodinglove.com:** the `.mp4` -> `.gif` fallback assumes the GIF lives next to the video file.
- **Tests:** `npm run check` covers syntax, versions and the build. The buttons are tested by hand on the live sites.

## License

[MIT](LICENSE)

## Disclaimer

Not affiliated with or endorsed by thecodinglove.com, GitHub or Microsoft. Clippy is a Microsoft character; the
paperclip icon with its eyes is only a loose homage.
