# Review instructions

Failure in this repository means the extension does more than the README promises, or copies the wrong text:
a new permission, a network request, a script that runs on another website, or a button whose text differs from
the format the README shows. That is always Important.

- A claim about behaviour needs a file and a line as evidence.
- If a bug is part of a pattern, say so and name every place, so every case gets fixed.
- When `manifest.json` changes, check the permissions, the `matches` of every content script and that every file
  the extension needs is listed: the build copies only what the manifest references.
- When a content script changes what a button copies, check the text against the examples of the README.
  `npm run check` proves that the extension builds, not that a button copies the right text.
- A new dependency is Important: the project is dependency-free on purpose.
- Skip `publish/`, `icons/*.png` and what `npm run check` and CI already check: script syntax, the version fields,
  secrets, absolute local paths.
- Style and naming are a Nit. Report five of those at most.
