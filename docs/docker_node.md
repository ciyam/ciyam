Running a Node in Docker
------------------------

This is the simplest way to run a node with the chat. Everything it needs is built into one image, and everything
that is the node's own (its identity, accounts, messages and files) is kept apart from it, so that the node can be
updated without losing anything.

It needs Docker 28 or later (<https://docs.docker.com/engine/install/>), `git` and about 5 GB of disk. It has only
been used on x86-64 so far.

The commands are for a Linux terminal. On Linux they need `sudo` in front of each `docker` unless your user is in
the `docker` group. On Windows use Docker Desktop and run them in a WSL terminal such as Ubuntu (turned on for it in
Docker Desktop under Settings, Resources, WSL integration), as they do not work in PowerShell.

Note that a node in Docker serves its own people only, as it does not connect to other nodes yet.

Building the image
------------------

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
git clone https://github.com/ciyam/ciyam.git
cd ciyam
docker build -f docker/Dockerfile -t ciyam-server .
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The build takes about ten minutes.

Starting the node
-----------------

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
docker run -d --init --name ciyam-server --restart unless-stopped \
 -p 127.0.0.1:13031:13031 -v ciyam-data:/ciyam/data ciyam-server
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The `-v ciyam-data:/ciyam/data` part is what keeps the node's data. Without it the node is lost when its container
is removed.

The `127.0.0.1` part means that only this machine can reach the node, which matters as whoever sets up a new node
first owns it. (Without it Docker opens the port to everyone, even if a firewall such as `ufw` is meant to be
blocking it, and before version 28 the same network could still reach it.)

Setting it up
-------------

Open <http://localhost:13031/home.html> in a browser on the same machine. If the machine has no screen then make
a tunnel to it from one that does, and open the same address there:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
ssh -L 13031:localhost:13031 <user>@<machine>
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Choose "A new node" and have a pen and paper ready, as you will end up with three things to keep:

* Twelve words, which can restore the node's identity. Anyone who has them can take the node over.
* A master password of your choice, which is admin's and can also unlock the node after a restart.
* Admin's PIN, which you sign in with (along with the master password).

Then make an unlock key or two (in "Unlock keys") and add the people who will use the node (in "People").

Letting others reach it
-----------------------

Other devices need to reach the node by HTTPS, as without it what is sent can be read on the way and browsers do
not allow the use of the camera or microphone. A web server on the same machine can provide this. As an example,
with Caddy (<https://caddyserver.com>) and a domain name that points to the machine, this is all that its
`Caddyfile` needs (it obtains and renews the certificate by itself, for which ports 80 and 443 must be open):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
node.example.org {
   reverse_proxy localhost:13031
}
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Only do this after the node has been set up. People can then use https://node.example.org/chat.html in a browser,
or the desktop app (see "Installing the Desktop App"). Home will still say "Unencrypted connection", as it is told
of the last step only (from the web server to the node, on the same machine).

After a restart
---------------

A node is always locked when it starts, as what opens it is not kept anywhere on the machine, and nothing on it can
be used until it is unlocked. Open its home page, sign in, then enter one of the unlock keys (each works only once).

If there are none left then admin can use the master password instead. Only do that on the machine itself (or by
the tunnel above), as it is the node's most important secret.

Updating it
-----------

Make a backup first (see below). Then build a new image from the latest source and replace the container. The node's
data stays in `ciyam-data`:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
git pull
docker build -f docker/Dockerfile -t ciyam-server .
docker stop -t 20 ciyam-server
docker rm ciyam-server
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Then repeat the same `docker run` command that you started it with (including anything you had added to it, such as
for calls) and unlock it.

The node's settings are its own from when it was first started, so any new ones in a later version need to be added
by hand to `/ciyam/data/node/ciyam_server.sio` in the container.

Backing it up
-------------

Stop the node first so that nothing is being written. This makes `ciyam-data.tar.gz` in the current directory:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
docker stop -t 20 ciyam-server
docker run --rm --entrypoint sh -v ciyam-data:/data:ro -v "$PWD":/backup ciyam-server \
 -c "umask 077 && tar -czf /backup/ciyam-data.tar.gz -C /data ."
docker start ciyam-server
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Then unlock it. Keep the backup somewhere private, as the node's keys are in it (on Linux only root can read it).

To restore it, such as on another machine, build the image then put the backup into a new volume. There must not be
a `ciyam-data` volume there already, as the files of the two would be mixed:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
docker run --rm --entrypoint tar -v ciyam-data:/data -v "$PWD":/backup:ro ciyam-server \
 -xzf /backup/ciyam-data.tar.gz -C /data
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Then use the same `docker run` command that the node was started with and unlock it. Never run two copies of the
same node at once.

Calls between networks
----------------------

Calls work as they are between people on the same network. For others the node has a relay, which is started if
these are added to the `docker run` command (before the final `ciyam-server`) using the machine's public IP address
(not its name):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
 -p 3478:3478/udp -p 3478:3478/tcp -p 49160-49200:49160-49200/udp \
 -e CIYAM_TURN_SECRET=$( openssl rand -hex 32 ) -e CIYAM_TURN_IP_ADDR=<public IP address> \
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

These ports need to be open in the firewall (and forwarded by the router if the machine is behind one).

If something is wrong
---------------------

The node says how it started in its log, including whether it is new or locked:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
docker logs ciyam-server
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

For a node to test with (rather than for people to use) add `-e CIYAM_TEST_SETUP=1` to a `docker run` command that
has no volume. It is set up as it starts, with the password "none" and admin's PIN in its log.
