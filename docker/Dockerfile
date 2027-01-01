# Copyright (c) 2026-2027 CIYAM Developers
#
# Distributed under the MIT/X11 software license, please refer to the file license.txt
# in the root project directory or http://www.opensource.org/licenses/mit-license.php.

# NOTE: Builds just enough CIYAM to serve the web session (CWS) API and the chat
# prototype. The full development guide in "linux_lubuntu.txt" also sets up Apache,
# MariaDB and the Meta application - none of that is needed here, because
# "ciyam_server" carries its own HTTP listener on port 13031.
#
# The target definition in "makefile.sio.xrep" declares "ciyam_server" with
# <libfcgi>false and <mysqldb>false, so neither the CIYAM fork of fcgi nor any
# MySQL client library is required. Only "test_fcgi" needs fcgi, and nothing here
# needs it at all.
#
# Build from the repository root:
#   docker build -f docker/Dockerfile -t ciyam-server .
#
# NOTE: "--build-arg CIYAM_META=1" adds MariaDB and the Meta application's storage (2026-11-05), so a web session can
# "attach storage Meta" and use the "storage-modules" and "storage-instances" endpoints - for trying those and the
# Software Manufacturing work. Empty, the build is as before. "rebuild-container.sh -meta" builds one.

# NOTE: Ubuntu 26.04 since 2026-10-02, as the CIYAM nodes - its OpenSSL 3.5 offers ML-KEM, the
# post-quantum key exchange, for TLS.
FROM ubuntu:26.04

ENV DEBIAN_FRONTEND=noninteractive
ENV WEBDIR=/var/www/html
ENV CIYAM_USER=root
ENV CIYAM_GROUP=root

# NOTE: The MySQL headers are needed even though "ciyam_server" declares
# <mysqldb>false - that flag only governs whether the MySQL libraries are linked.
# The "base" library it depends on still compiles "sql_db.cpp", which includes
# <mysql/mysql.h>, so the development headers have to be present to build at all.
# NOTE: "curl" is how the server sends to ntfy - "send_ntfy_message( )" in "class_base.cpp" runs it.
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential make ca-certificates openssl dos2unix curl \
      libssl-dev zlib1g-dev libpng-dev libhpdf-dev \
      libreadline-dev libncurses-dev \
      libmysqlclient-dev libmysqlcppconn-dev \
      nodejs \
 && rm -rf /var/lib/apt/lists/*

# NOTE: With Meta, "mariadb-server" - its "mariadb" client is what "create_db" prefers, and the MySQL client library above
# talks to it over the Unix socket the same; "procps" for the "pkill" in "meta_setup.sh".
ARG CIYAM_META=
RUN if [ -n "$CIYAM_META" ]; then \
       apt-get update && apt-get install -y --no-install-recommends mariadb-server procps && rm -rf /var/lib/apt/lists/*; \
    fi

# NOTE: "--build-arg CIYAM_CPP_OPTS=-g" builds with debug information, as a development system is built, so a
# crash's core dump gives a stack with source lines - and adds gdb to read one. Empty, the build is as before.
ARG CIYAM_CPP_OPTS=
RUN if [ -n "$CIYAM_CPP_OPTS" ]; then \
       apt-get update && apt-get install -y --no-install-recommends gdb && rm -rf /var/lib/apt/lists/*; \
    fi

# NOTE: The build links with "-ltermcap", which no longer ships as its own library
# on Ubuntu - the symbols live in libtinfo, which "libncurses-dev" provides (26.04 has
# no separate "libtinfo-dev"). The folder is named after the processor ("x86_64-linux-gnu").
RUN lib_dir="/usr/lib/$( gcc -print-multiarch )" && if [ ! -e "$lib_dir/libtermcap.so" ]; then \
      ln -s "$lib_dir/libtinfo.so" "$lib_dir/libtermcap.so"; \
    fi

# NOTE: Only these two trees are needed to build and serve. Copying them rather
# than the whole repository keeps ".git" and the test corpus out of the image.
#
# "/ciyam/src", the web root and the user's home are links to where the image has them, so that a
# container with a volume for the node's data can have them be folders there instead, with the
# image's own always left as they are ("keep_data.sh").
RUN mkdir -p /ciyam/release /var/lib/ciyam/pages /var/lib/ciyam/home "$( dirname "$WEBDIR" )" \
 && ln -s /ciyam/release /ciyam/src \
 && ln -s /var/lib/ciyam/pages "$WEBDIR" \
 && ln -s /var/lib/ciyam/home "/home/$CIYAM_USER"
COPY src/ /ciyam/release/
COPY webui/ /ciyam/webui/

# NOTE: A Windows checkout with core.autocrlf=true leaves CRLF terminators, which
# make every shell script fail with "bad interpreter". dos2unix skips binaries.
RUN find /ciyam -type f -not -path "*/fonts/*" -exec dos2unix -q {} + 2>/dev/null || true

# NOTE: A COPY from Windows also makes every file executable, which "test_bundle"
# records (for "test.png" and "test.jpg"). In git only ".sh" files and the scripts
# without an extension are executable, so every other file is put back to 644.
RUN find /ciyam -type f -name "*.*" -not -name "*.sh" -exec chmod 644 {} +

WORKDIR /ciyam/src

# NOTE: "config" bootstraps itself - it copies the ".default" files, builds the
# "xrep" and "xvars" tools using "makefile.tools", then generates the real makefile.
RUN mkdir -p /tmp/ciyam "$WEBDIR" /ciyam/src/.files \
 && ./config

# NOTE: The server watches "<user_home_path>/backup" and ".../shared" ("backup.cin", "shared.cin"), and the default
# "ciyam_server.sio" has "/home/$USER" - with no "$USER" in the container every start logged "system variable not found
# for '/home//shared' notifier" (2026-10-10). It is set to the path "at_init" uses, "/home/$CIYAM_USER", and the
# folders made.
RUN sed -i "s|^\( *\)<user_home_path>.*|\1<user_home_path>/home/$CIYAM_USER|" ciyam_server.sio \
 && grep -q "^ *<user_home_path>/home/$CIYAM_USER$" ciyam_server.sio \
 && mkdir -p "/home/$CIYAM_USER/backup" "/home/$CIYAM_USER/opened" "/home/$CIYAM_USER/shared"

# NOTE: "irc_backup_variables" copies the rooms and messages into "backup" each hour, but only over a file already there.
RUN mkdir -p "/home/$CIYAM_USER/backup/.ciyam" && touch "/home/$CIYAM_USER/backup/.ciyam/irc_variables.cin"

# NOTE: The node takes the call relay's settings from the "CIYAM_TURN_" variables "entrypoint.sh" gives it only when
# "ciyam_server.sio" has no "turn" section (2026-11-19). The default has one, its attributes commented out, so the
# section itself is commented out too.
RUN sed -i "s|^\( *\)<turn/>$|#\1<turn/>|; s|^\( *\)</turn>$|#\1</turn>|" ciyam_server.sio \
 && ! grep -qE "^ *</?turn/?>" ciyam_server.sio

# NOTE: Stops "set_password" being run when the admin password is first set. That
# script uses "sudo chpasswd" to set a *Linux* account password, which is neither
# possible nor meaningful in a container - there is no sudo, and the container user
# is not a login account. Without this the bootstrap fails part way through and the
# system identity is left locked, which blocks every non-admin session and the
# "system_variable" tool along with it.
#
# The file name is read both in "class_base.cpp" and in the "set_password" script,
# and is keyed on CIYAM_USER. Confirmed on 2026-09-20 as the supported way
# to run where the Linux account password cannot be set.
RUN touch "/ciyam/src/.${CIYAM_USER}_password_protected"

# NOTE: IRC only runs if the "irc_store_or_restore" autoscript entry is active, and
# "autoscript.sio.default" ships it commented out so that a new development
# environment starts minimal. The "install" script uncomments every entry; only this
# one and its backup are enabled here, because "auto_update" and "ciyam_ddns_ip_updates"
# have no place in a container. Confirmed on 2026-09-20 (the backup since 2026-12-31).
COPY docker/enable_autoscript.sh /usr/local/bin/enable_autoscript.sh
RUN chmod +x /usr/local/bin/enable_autoscript.sh && dos2unix -q /usr/local/bin/enable_autoscript.sh && /usr/local/bin/enable_autoscript.sh /ciyam/src/autoscript.sio irc_store_or_restore irc_backup_variables

# NOTE: Building named targets rather than "make all" for two reasons - the rest of
# the tree is the IDE, the storage modules and the test tools, none of which serve
# CWS; and "all" includes "test_fcgi", which would need the CIYAM fork of fcgi that
# is deliberately not installed here.
#
# "ciyam_server" loads "ciyam_base.so" dynamically at run time, so the shared library
# is a separate target and has to be named explicitly alongside the executable.
#
# "ciyam_client" is needed too - starting a web session spawns it as a child process
# to run "web_session.cin" (see the system( ) call in "ciyam_web_session.cpp"), so
# without it every session start fails with "Was unable to start a web session".
#
# With Meta, its module "Meta.so" too ("modules.lst" names it, so "config" made it a target), which "storage_init Meta"
# loads - and the tools "init Meta Meta" runs as it installs the package types: "unbundle" (the "135410" procedure in
# "Meta_Package_Type.cpp"), "bundle", and "construct", which "install_package" runs to regenerate "ciyam_class.cpp".
RUN make ciyam_base.so ciyam_client ciyam_server $( [ -n "$CIYAM_META" ] && echo Meta.so bundle unbundle construct )

# NOTE: With Meta, its storage is made here - before the identity is erased, in the order "linux_lubuntu.txt" does it, as
# "init" runs its own server, which needs the identity "config" made. The Meta storage is not encrypted with the identity
# (the "c_meta_storage_name" exception to "ods_use_encrypted" in "ciyam_base.cpp"), so the new identity the entrypoint's
# bootstrap makes can still read it. Left out: Apache, FCGI and its UI ("setup Meta meta", "install_fcgi"), "reconstruct_meta"
# and the guide's "Meta_tests.sio" step.
COPY docker/start_mariadb.sh /usr/local/bin/start_mariadb.sh
COPY docker/meta_setup.sh /usr/local/bin/meta_setup.sh
RUN chmod +x /usr/local/bin/start_mariadb.sh /usr/local/bin/meta_setup.sh \
 && dos2unix -q /usr/local/bin/start_mariadb.sh /usr/local/bin/meta_setup.sh \
 && if [ -n "$CIYAM_META" ]; then /usr/local/bin/meta_setup.sh; fi

# NOTE: "config" creates a system identity, but the seeded "admin" bootstrap that the
# entrypoint performs expects to create one itself - so it is erased here, exactly as
# "tests/test_node_init.sh" does before running its own bootstrap.
RUN ./save_identity && ./erase_identity

# NOTE: Static files are served from "g_html_dir" in "http_handler.cpp", which is
# the fixed relative path "html" - not <web_root>, which belongs to the Meta
# application's storage. The source comment expects "html" to be a soft link, so
# that is what it is made here - straight to the folder, as only the one link is
# followed when checking that a file is inside it.
RUN ln -sfn /var/lib/ciyam/pages /ciyam/src/html

# NOTE: Both the harness and the chat prototype are published into the web root, with
# the ".list" command lists (webcmdlists) the console and the harness can run, and the
# apps' manifest and icons for installing them (2026-12-10).
RUN set -e; \
    for ext in js css png html form list webmanifest; do \
       cp -f /ciyam/webui/*."$ext" "$WEBDIR"/ 2>/dev/null || true; \
    done; \
    if [ -d /ciyam/webui/fonts ]; then cp -a /ciyam/webui/fonts "$WEBDIR"/; fi; \
    ls -1 "$WEBDIR" | head -40

# 12021 CIYAM peer protocol, 13031 web session (CWS) and static files
EXPOSE 12021 13031

# NOTE: coturn, the relay for calls between networks (2026-11-15) - a call's media goes through it when the two browsers
# cannot reach each other directly. Started only when "CIYAM_TURN_SECRET" is given ("entrypoint.sh"). Its own layer, here,
# so adding it kept the cached build of everything above.
RUN apt-get update && apt-get install -y --no-install-recommends coturn && rm -rf /var/lib/apt/lists/*

# 3478 TURN (UDP and TCP), and the UDP ports it relays a call's media through
EXPOSE 3478/udp 3478/tcp 49160-49200/udp

# NOTE: A volume at "/ciyam/data" keeps all that is the node's own - its identity, accounts, messages and files - so a new
# container, from a newer image say, carries on as the same node ("keep_data.sh"):
#   docker run -d --init --name ciyam-server -p 13031:13031 -v ciyam-data:/ciyam/data ciyam-server
#
# No VOLUME is declared deliberately, as without one named a "docker rm" followed by "docker run" is to start clean and
# bootstrap a new PIN (a "docker restart" keeps the container's filesystem and therefore the accounts either way).
COPY docker/keep_data.sh /usr/local/bin/keep_data.sh
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/keep_data.sh /usr/local/bin/entrypoint.sh \
 && dos2unix -q /usr/local/bin/keep_data.sh /usr/local/bin/entrypoint.sh

ENTRYPOINT [ "/usr/local/bin/entrypoint.sh" ]
