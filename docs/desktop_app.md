Installing the Desktop App
--------------------------

The desktop app shows the pages of a node in a window of its own. Compared with using a browser it stays running
in the tray when its window is closed, so calls and messages still reach you, and it can sign you in by itself
when it starts.

It is a `.deb` package for Ubuntu 24.04 or later and Linux Mint 22 (which is based on it). You will also need the
address of a node, and its admin to have added you to it.

Getting the package
-------------------

If you were not given one then it can be built on Linux in about two minutes. This needs Node.js 22.12 or later
(the version that comes with the system may be older, so see "On Linux" in `apps/desktop/README.md` for how to get
it) and `ar` (which is in the `binutils` package), but not root:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
git clone https://github.com/ciyam/ciyam.git
cd ciyam/apps/desktop
./build_deb.sh
cd dist
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

If you were given one then check it before installing it. The files `SHA256SUMS` and `SHA256SUMS.asc` should have
come with it. The public key that it is signed with is at <https://ciyam.org/pubkey.txt> (and is only added once):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
gpg --import pubkey.txt
gpg --verify SHA256SUMS.asc SHA256SUMS
sha256sum -c SHA256SUMS
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The first of the two checks should say "Good signature" and the second "OK". A warning that the key is not
certified just means that `gpg` has not been told to trust it, so check that the fingerprint shown is this one:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
88D3 914B F7FE FFF4 DA21  BA6A 8F6B 0F01 6487 B480
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

(this key is for 2027, and expires at the end of it - the source's own `apps/desktop/README.md` gives it as well)

Installing it
-------------

From the directory that the package is in (its name ends in `_arm64` if it was built on an ARM computer):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
sudo apt install ./ciyam-desktop_<version>_amd64.deb
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The app is then in the menu as "CIYAM" (under Internet), or can be started with the command `ciyam-desktop`. It is
installed in `/opt/ciyam-desktop`.

Using it for the first time
---------------------------

Enter the address of the node just as you would in a browser (such as `node.example.org`) and then sign in with
your PIN and password. Choose to have both remembered if you want it to sign you in by itself from then on.

To the node the app is a new device, even if you already use the same node in a browser on the same computer. To
read encrypted messages it needs your keys, which are brought across from a browser or phone that has them. In the
app open "My account" and choose "Get them from another device" (under "Your keys"), then on the one that has them
choose "Add another device" (also in "My account"). Each then shows the other a code.

Closing the window leaves the app running in the tray. To stop it use "Quit" in the tray's menu, which also signs
you out.

Updating it
-----------

The app does not look for new versions. To update it use "Quit" first, then install the newer package in the same
way. The node and your sign in are kept.

Removing it
-----------

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
sudo apt remove ciyam-desktop
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Your own data stays in `~/.config/CIYAM` and can be deleted if it is no longer wanted.

Further information
-------------------

The file `apps/desktop/README.md` has more about using the app, including having more than one node open at once,
running it from its source and how a package is signed.
