# Publishing

Nothing here is on npm yet. People install from GitHub:

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

That works because installing builds the code (`prepare`). Pin a version with a tag: `...pog-performance-of-game#v0.3.0`.

## Release to npm

POG-client and POG-server are one npm package, `performance-of-game`, published from the root. They share a message format, so
they must have the same version. The two folders under `packages/` are private and are not published by themselves. Check
that the name is still free with `npm view performance-of-game`: a 404 means it is.

```sh
npm login
npm test && npm run test:browser && npm run test:builds && npm run test:colyseus
npm pack --dry-run        # must list both packages/*/dist folders, and the READMEs, LICENSE, CHANGELOG.md, package.json
npm publish
```

`prepublishOnly` type-checks and runs the unit tests; a failure stops the publish. After the first publish, change the install
line in the READMEs and `docs/getting-started.md` to `npm install performance-of-game`.

## Versions

Before 1.0, a minor version may break things; the changelog says what. From 1.0: patch for fixes, minor for additions,
major for anything that breaks a caller.

## Before announcing

- Set a social preview image for the repository (Settings → General → Social preview).
- Turn on Discussions if you want questions kept apart from bugs.
- Good places: the Three.js forum (Showcase), the Phaser Discord and forum, r/threejs, r/phaser.
