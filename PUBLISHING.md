# Publishing

Nothing here is on npm yet. People install from GitHub:

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

That works because the root `package.json` has the same `exports` as `packages/pog-client` and builds on install (`prepare`).
Keep the two `exports` blocks the same. Pin a version with a tag: `...pog-performance-of-game#v0.3.0`.

## Release POG-client to npm

The package name is `performance-of-game` (`performance-of-game-server` is meant for POG-server). Check that it is still free with
`npm view performance-of-game`: a 404 means it is.

```sh
npm login
npm test && npm run test:browser
cd packages/pog-client
npm pack --dry-run        # only dist/, README.md, LICENSE, CHANGELOG.md, package.json
npm publish
```

`prepublishOnly` type-checks, runs the unit tests and builds; a failure stops the publish. After the first publish, change
the install line in the READMEs and `docs/getting-started.md` to `npm install performance-of-game`.

## Versions

Before 1.0, a minor version may break things; the changelog says what. From 1.0: patch for fixes, minor for additions,
major for anything that breaks a caller.

## Before announcing

- Set a social preview image for the repository (Settings → General → Social preview).
- Turn on Discussions if you want questions kept apart from bugs.
- Good places: the Three.js forum (Showcase), the Phaser Discord and forum, r/threejs, r/phaser.
