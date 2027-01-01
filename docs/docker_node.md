Running a Node in Docker
------------------------

This is the simplest way to run a node with the chat. Everything it needs is built into one image, and everything
that is the node's own (its identity, accounts, messages and files) is kept apart from it, so that the node can be
updated without losing anything.

It needs Docker (<https://docs.docker.com/engine/install/>), `git` and about 5 GB of disk. Linux, Windows and macOS
are all fine, although it has only been used on x86-64 so far.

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
blocking it.)

Setting it up
-------------

Open <http://localhost:13031/home.html> in a browser on the same machine. If the machine has no screen then make
a tunnel to it from one that does, and open the same address there:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
ssh -L 13031:localhost:13031 <user>@<machine>
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Choose "A new node" and have a pen and paper ready, as it will give you three things:

* Twelve words, which can restore the node's identity. Anyone who has them can take the node over.
* A master password, which is for admin and also unlocks the node after a restart.
* Admin's PIN, which you sign in with (along with the master password).

Then make an unlock key or two (in "Unlock keys") and add the people who will use the node (in "People").

Letting others reach it
-----------------------

Other devices need to reach the node by HTTPS, as without it what is sent can be read on the way and browsers do
not allow the use of the camera or microphone. A web server on the same machine can provide this. As an example,
with Caddy (<https://caddyserver.com>) and a domain name that points to the machine, this is all that its
`Caddyfile` needs (it obtains and renews the certificate by itself):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
node.example.org {
   reverse_proxy localhost:13031
}
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Only do this after the node has been set up. People can then use https://node.example.org/chat.html in a browser,
or the desktop app (see "Installing the Desktop App").

After a restart
---------------

A node is always locked when it starts, as what opens it is not kept anywhere on the machine, so nobody can sign in
until it is unlocked. Open its home page, sign in, then enter one of the unlock keys (each works only once). If
there are none left then admin can use the master password instead.

Updating it
-----------

Build a new image from the latest source then replace the container. The node's data stays in `ciyam-data`:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
git pull
docker build -f docker/Dockerfile -t ciyam-server .
docker stop -t 20 ciyam-server
docker rm ciyam-server
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Then repeat the `docker run` command from "Starting the node" and unlock it. The settings in `ciyam_server.sio` are
the node's own from when it was first started, so any new ones in a later version need to be added by hand.

Backing it up
-------------

Stop the node first so that nothing is being written. This makes `ciyam-data.tar.gz` in the current directory:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
docker stop -t 20 ciyam-server
docker run --rm --entrypoint tar -v ciyam-data:/data:ro -v "$PWD":/backup ciyam-server \
 -czf /backup/ciyam-data.tar.gz -C /data .
docker start ciyam-server
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Keep the backup somewhere private, as the node's keys are in it.

To restore it (on another machine for example) build the image, put the backup into a new volume, then use the
`docker run` command from "Starting the node":

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
docker run --rm --entrypoint tar -v ciyam-data:/data -v "$PWD":/backup:ro ciyam-server \
 -xzf /backup/ciyam-data.tar.gz -C /data
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Never run two copies of the same node at once.

Calls between networks
----------------------

Calls work as they are between people on the same network. For others the node has a relay, which is started if
these are added to the `docker run` command (before the final `ciyam-server`) using the machine's public address:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
 -p 3478:3478/udp -p 3478:3478/tcp -p 49160-49200:49160-49200/udp \
 -e CIYAM_TURN_SECRET=$( openssl rand -hex 32 ) -e CIYAM_TURN_IP_ADDR=<public address> \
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
