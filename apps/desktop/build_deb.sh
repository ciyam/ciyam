#!/bin/bash
# Copyright (c) 2026-2027 CIYAM Developers
#
# Distributed under the MIT/X11 software license, please refer to the file license.txt
# in the root project directory or http://www.opensource.org/licenses/mit-license.php.

# NOTE: Builds the desktop app's ".deb" into "dist", with its SHA-256 sum beside it to be signed ("README.md", "Building the .deb"). On
# Linux, for the kind of processor it is run on. Everything it is made with is at the versions in "package-lock.json" - fetched from npm,
# Electron's own releases and "electron-builder"'s, each checked against a sum from npm - so this needs the internet, but no root.

cd "$( dirname "$0" )" || exit 1

# NOTE: What is in the package is to be read by everyone it is installed for, whatever the builder's own files are made with.
umask 022

fail( )
{
   echo "Error: $1"

   exit 1
}

[ "$( uname -s )" = "Linux" ] || fail "The .deb is to be built on Linux."

command -v npm >/dev/null || fail "Node.js is needed, 22.12 or later - see README.md."

node -e 'var v = process.versions.node.split( "." ).map( Number ); process.exit( ( v[ 0 ] > 22 ) || ( ( v[ 0 ] === 22 ) && ( v[ 1 ] >= 12 ) ) ? 0 : 1 )' \
 || fail "Node.js 22.12 or later is needed, and this is $( node --version ) - see README.md."

# NOTE: The one thing the package is put together with that isn't fetched.
command -v ar >/dev/null || fail "'ar' is needed:  sudo apt install binutils"

# NOTE: What the app is run with from here is replaced, which would break one that is running.
pgrep -f "$( pwd )/node_modules/electron/dist/" >/dev/null && fail "The app is running from here - quit it first."

npm ci --no-fund || fail "What it is built with couldn't be installed."

# NOTE: Electron fetched by its own package, which checks it against the sums inside that package - "electron-builder" would only check it
# against a list fetched from the same place ("electronDist" in "package.json").
node node_modules/electron/install.js || fail "Electron couldn't be fetched, or isn't what it should be."

rm -rf dist

npx --no-install electron-builder --linux deb || fail "The .deb wasn't built."

cd dist || exit 1

sha256sum -- *.deb > SHA256SUMS || fail "Its SHA-256 sum couldn't be made."

echo ""
echo "Built in $( pwd ):"
echo ""
cat SHA256SUMS
echo ""
echo "To sign the sum, as SHA256SUMS.asc:  gpg --armor --detach-sign '$( pwd )/SHA256SUMS'"
