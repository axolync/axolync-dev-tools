# axolync-dev-tools

Shared helpers for testing, CI and building Axolync projects.

- **Public.** Nothing private goes in here: no secrets, no product code, and nothing about any particular project.
- **Development only.** Install it as a dev dependency. It never ships in an app.
- **No runtime dependencies.** It needs Node 22 or newer, and nothing else.

## Getting it

A project uses the checkout of this repo that sits beside it. Add these two lines to its `package.json`:

```json
{
  "scripts": {
    "preinstall": "node -e \"require('fs').existsSync('../axolync-dev-tools')||require('child_process').execSync('git clone -q --depth 1 https://github.com/axolync/axolync-dev-tools ../axolync-dev-tools',{stdio:'inherit'})\""
  },
  "devDependencies": {
    "axolync-dev-tools": "file:../axolync-dev-tools"
  }
}
```

- **With a checkout beside the project,** npm links to it, on whatever branch it is. Your changes work right away.
- **Without one,** as on a CI machine, the `preinstall` line clones the latest `master` there first.
- If the project's `package.json` is in a subfolder, use `../../axolync-dev-tools` in all three places.

There are no releases. Every project runs what is on `master`.

## Working on it

```sh
npm ci
npm test
```
