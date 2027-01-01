#!/bin/bash
# Copyright (c) 2026-2027 CIYAM Developers
#
# Distributed under the MIT/X11 software license, please refer to the file license.txt
# in the root project directory or http://www.opensource.org/licenses/mit-license.php.

# NOTE: Keeps what is the node's own on the volume mounted at "/ciyam/data", so that a new container (from a newer image,
# say) carries on as the same node. Run by "entrypoint.sh" before the server starts, and only when there is such a volume.
#
# What belongs to a node has names not known beforehand (".web_access_<pin>", "<name>.key", "ciyam_<pin>.keys") and is
# written beside the programs, so it is not the node's files that are linked to but the image's: the server runs in
# "data/node", where each program and script is a link into "/ciyam/release" and everything else is a file of the node's.
#
#   /ciyam/data/node      what the server runs in ("/ciyam/src" is made a link to it)
#   /ciyam/data/html      the pages, copied from the image, and people's files ("/var/www/html" likewise)
#   /ciyam/data/home      the "backup", "opened" and "shared" folders ("/home/$CIYAM_USER" likewise)
#   /ciyam/data/irc       the rooms and messages, as last stored ("@irc_vars_dir")
#   /ciyam/data/replaced  a file found where the image has one of its own, moved here (by date) rather than lost
#
# Nothing of the image's is changed or removed, only what those links point to - so a start that is cut short at any point is
# simply done again by the next.
#
# Usage: keep_data.sh

data=/ciyam/data
release=/ciyam/release
image_html=/var/lib/ciyam/pages
image_home=/var/lib/ciyam/home

node=$data/node
html=$data/html
home=$data/home

pages=$data/.pages

user_home=/home/$CIYAM_USER

# NOTE: The settings a node starts with - copied from the image once, and the node's own from then on.
settings="ciyam.pem autoscript.sio manuscript.sio ciyam_server.sio"

fail( )
{
 echo "Error: $1 - the node's data could not be kept, so it is not started."

 exit 1
}

# NOTE: Tells this container from another that has used the volume since, whose pages and links would not be right for it.
if [ ! -s /ciyam/.container ]; then
 cat /proc/sys/kernel/random/uuid > /ciyam/.container || fail "Unable to name this container"
fi

# NOTE: Once per container - after a restart it is all in place, as are any pages put there since.
if [ "$( readlink /ciyam/src )" = "$node" ] && [ "$( readlink "$WEBDIR" )" = "$html" ] \
 && [ "$( readlink "$user_home" )" = "$home" ] && cmp -s /ciyam/.container $data/.container; then
 exit 0
fi

if [ -f $release/Meta.dat ]; then
 fail "An image with Meta keeps records in MariaDB, which '$data' does not hold"
fi

# NOTE: From here on the volume is no container's until all is in place - or one that used it before, started again after this one was cut
# short, would take what it finds as its own (found by review: its links were gone, so its server was too).
rm -f /ciyam/data/.container || fail "Unable to take '$data' over"

is_new=

if [ ! -d $node ]; then
 is_new=1
fi

# NOTE: The node's keys are among the files here, so nobody but the user it runs as can look.
mkdir -p $node/.files $html $home $data/irc && chmod 700 $data || fail "Unable to make the folders in '$data'"

# NOTE: Each is made whole under another name first, so none is ever there in part or not yet changed.
for name in $settings; do
 if [ ! -e $node/$name ]; then
  cp -p $release/$name $data/.setting.new || fail "Unable to copy '$name'"

  # NOTE: Has the rooms and messages stored on the volume rather than in "/tmp/ciyam", so none are lost with a container.
  if [ "$name" = "ciyam_server.sio" ]; then
   sed -i "s|^# <system_variables>\$| <system_variables>@irc_vars_dir=$data/irc|" $data/.setting.new

   grep -q "^ <system_variables>@irc_vars_dir=$data/irc\$" $data/.setting.new || fail "Unable to set where messages are stored"
  fi

  mv $data/.setting.new $node/$name || fail "Unable to copy '$name'"
 fi
done

# NOTE: Everything else in the image is linked to. The identity saved when the image was built is not, as it is not the
# node's, and the links the image has itself ("ciyam_server.log" to ".files") are copied as they are.
skip=( -name .files -o -name html -o -name "ciyam_server.sid*" )

for name in $settings; do
 skip+=( -o -name "$name" )
done

replaced=$data/replaced/$( date +%Y%m%d-%H%M%S )

while IFS= read -r name; do
 if [ -e "$release/$name" ]; then
  case " $settings .files html " in
   *" $name "*)
    ;;
   *)
    mkdir -p $replaced && mv "$node/$name" $replaced/ || fail "Unable to move '$name'"

    echo "(kept data: '$name' is now the image's, the one found moved to '$replaced')" ;;
  esac
 fi
done < <( find $node -mindepth 1 -maxdepth 1 -not -type l -not -name "ciyam_server.sid*" -printf "%f\n" )

find $node -mindepth 1 -maxdepth 1 -type l -lname "$release/*" -delete || fail "Unable to remove the prior links"

find $release -mindepth 1 -maxdepth 1 -not -type l -not \( "${skip[@]}" \) -exec ln -sfn -t $node {} + || fail "Unable to link the programs"

find $release -mindepth 1 -maxdepth 1 -type l -not \( "${skip[@]}" \) -exec cp -Pf -t $node {} + || fail "Unable to copy the links"

# NOTE: Straight to the folder, as "http_handler.cpp" follows one link only when it checks that a file is inside "html".
ln -sfn $html $node/html || fail "Unable to link 'html'"

# NOTE: The pages are the image's, so are replaced each time - and any that an earlier image had but this one does not are
# removed. People's files are never in the list of pages, so are never touched.
( cd $image_html && find . -type f | sort ) > $pages.new || fail "Unable to list the pages"

if [ -f $pages ]; then
 while IFS= read -r name; do
  rm -f "/ciyam/data/html/$name"
 done < <( comm -23 $pages $pages.new )
fi

cp -a $image_html/. $html/ && mv $pages.new $pages || fail "Unable to copy the pages"

cp -a --update=none $image_home/. $home/ || fail "Unable to copy '$image_home'"

ln -sfn $home "$user_home" || fail "Unable to link '$user_home'"
ln -sfn $html "$WEBDIR" || fail "Unable to link '$WEBDIR'"
ln -sfn $node /ciyam/src || fail "Unable to link '/ciyam/src'"

cp /ciyam/.container $data/.container || fail "Unable to say which container this is"

if [ "$is_new" = "1" ]; then
 echo "(kept data: a new node, kept in '$data')"
else
 echo "(kept data: carrying on as the node in '$data')"
fi
