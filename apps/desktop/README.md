# CIYAM desktop app

A node's own pages, unchanged, in a window of their own (Electron). The first time it is opened it asks for the node's address;
after that it opens the node's Home at once. Links to other sites open in the system's browser, and the node's pages may use the
camera, microphone, alerts, full screen and sharing the screen - nothing else, and nothing for any other site.

The pages come from the node each time, as in a browser, so a change to them needs nothing done to the app.

## Installing it

On Ubuntu, Linux Mint or Debian, from the folder the `.deb` is in (`_arm64` in its name if it was built on an ARM computer):

    sudo apt install ./ciyam-desktop_<version>_amd64.deb

**CIYAM** is then in the menu, under Internet, and `ciyam-desktop` starts it from a terminal, with the same options as below. It is installed
in `/opt/ciyam-desktop` (named by `productName` under `build` in `package.json`), and Chromium's sandbox is set up with it.
`sudo apt remove ciyam-desktop` takes it off, leaving your own data (see "Its data" below).

A newer version is installed the same way over the old one, keeping the node chosen and the sign in - it doesn't look for one itself.
**Quit** the app first (closing its window leaves it in the tray), or the old version goes on running until you do.

To check a `.deb` before installing it, with `SHA256SUMS` and its signature `SHA256SUMS.asc` beside it - the first needs the signer's
public key (https://ciyam.org/pubkey.txt), added once with `gpg --import pubkey.txt`:

    gpg --verify SHA256SUMS.asc SHA256SUMS
    sha256sum -c SHA256SUMS

The key's fingerprint, for 2027, is `88D3 914B F7FE FFF4 DA21  BA6A 8F6B 0F01 6487 B480`.

## Building the .deb

On Linux, with Node.js 22.12 or later (see "On Linux" below) and `ar` (`sudo apt install binutils`):

    cd apps/desktop
    ./build_deb.sh

It takes about two minutes, needs no root, and leaves the `.deb` (about 100 MB) and `SHA256SUMS` in `dist`. What it is built with comes
at the versions in `package-lock.json`, each checked as it is fetched.

npm says that `inflight`, `rimraf`, `glob` and `boolean` are no longer supported. `electron-builder` still asks for them, and there is nothing to
do about it. They are only used for the build, and none of them is in the `.deb`.

It should say "found 0 vulnerabilities". As more are reported it may not, and `npm audit fix` can't help where `electron-builder` asks for an older
version - the newer one is named under `overrides` in `package.json` instead, and the package built and tried again. Not `npm audit fix --force`, which
puts in a much older `electron-builder`.

It replaces `node_modules`, so quit the app first if it is running from here, and afterwards set its sandbox up again to run it from
here (see "The sandbox" below). The installed app needs neither.

To sign the sum, as `SHA256SUMS.asc`:

    gpg --armor --detach-sign dist/SHA256SUMS

For a new version, change `version` in `package.json` first (and in `package-lock.json`, with `npm install --package-lock-only`).

## Running it from here

Needs Node.js 22.12 or later (`node --version`).

    cd apps/desktop
    npm install
    npm start

Electron's own files are fetched the first time it starts. `npm start -- --node=<address>` opens that node without asking (and keeps it), and
`--user-data-dir=<folder>` keeps the app's data there instead of its usual place.

### On Linux

**Node.js** - a distribution's own `nodejs` may be older than 22.12. nvm (https://github.com/nvm-sh/nvm) gives a current one
without touching the system's, kept in your home folder and needing no `sudo`. To install nvm (the version in the address is the
latest when this was written - nvm's page gives the current one):

    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh | bash

(or `wget -qO- <the same address> | bash` without `curl`). It adds itself to your shell's start up (`~/.bashrc` for bash), so open
a new terminal, or `source ~/.bashrc`, and `command -v nvm` should then say `nvm`. Then:

    nvm install 22
    node --version

nvm makes that Node.js the one used in each new terminal. If `nvm` isn't found in a new terminal, see "Troubleshooting on Linux" on
nvm's page.

**The sandbox** - Chromium's sandbox needs its helper owned by root, which `npm install` can't do. Where the system asks for it
(Ubuntu 24.04 and those based on it), the app stops at once with "The SUID sandbox helper binary was found, but is not configured
correctly". Set the helper up once, from `apps/desktop`:

    sudo chown root:root node_modules/electron/dist/chrome-sandbox
    sudo chmod 4755 node_modules/electron/dist/chrome-sandbox

Again after any `npm install` that replaces Electron, and after `build_deb.sh`. Not `--no-sandbox` - the pages would run without it. The
`.deb` needs none of this.

**Sharing the screen** - under Wayland the system asks which screen or window to share; under X11 the app offers each as a button.

## Using it

- **The node's address** as it is typed in a browser - `node.example.org` (https is taken as read), or `localhost:13031` for a node on
  the same machine (http). **Change node…** goes back to the first page - in the sign in, in About (the logo at the top of the
  rail), in the tray's menu, and in the CIYAM menu (Alt shows it).
- **Notifications** are on in the app unless turned off (My account, Notifications). Clicking one brings the window back, and a
  call ringing brings it up and flashes it on the taskbar, even from the tray.
- **The tray's icon** has a dot on it while a message or invitation waits, and its tip says how many - so with more than one node open
  you can see which it is.
- **On Windows, run from here,** the app adds a **CIYAM** entry to your Start menu the first time - Windows takes the name and icon
  of its notifications from it ("Electron" without one). Remove it by hand if you like; an install makes its own.
- **A new device** - the app keeps its own storage, apart from any browser's, so to the node it is a new device: sign in once with
  the PIN and password, as in a new browser. Encrypted messages need the keys brought across: on **My account**, **Get them from
  another device** under Your keys, answered by **Add another device** in a browser or phone that has them.
- **As it starts** the app signs in as the account last signed in there, if its password is remembered ("Remember on this device" in the
  sign in). Signed out of by hand, it stays signed out until the app is next started.
- **A lost connection** - the computer woken, or the WiFi gone for a while - is waited for and taken up again by itself, still signed in.
- **Closing the window** keeps the app running in the tray, so calls and messages still reach you; the first time, it says so.
  **Keep running when closed** (in the CIYAM menu and the tray's) turns it off. Where a Linux desktop shows no tray icons, the
  window is minimised instead. Starting the app again brings it back too.
- **Quit** (the CIYAM menu, the tray, or `--quit` given to another start) signs out first, so the session doesn't stay open on
  the node, then quits. Changing node signs out of the old one.
- **F5** reloads the page, as in a browser, bringing whatever it lists up to date (Ctrl+F5 past what the browser keeps).
- **Its data** - the node chosen, the settings and the pages' storage - is kept in `~/.config/CIYAM` on Linux and
  `%APPDATA%\CIYAM` on Windows.

### More than one node at once

Give each its own folder with `--user-data-dir` - its own node, sign in and settings - and start the app once for each:

    npm start -- --user-data-dir=$HOME/.config/CIYAM/one --node=one.example.org
    npm start -- --user-data-dir=$HOME/.config/CIYAM/two --node=two.example.org

The folder is made if it isn't there, and `--node` is only needed the first time. Use `$HOME` rather than `~`, which the shell leaves as
it is after an `=`. Each window and tray says who is signed in and the node's domain. `--quit` needs the same `--user-data-dir`, to quit that one.
