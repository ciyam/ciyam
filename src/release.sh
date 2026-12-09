#!/bin/bash
# Copyright (c) 2025-2026 CIYAM Developers
#
# Distributed under the MIT/X11 software license, please refer to the file license.txt
# in the root project directory or http://www.opensource.org/licenses/mit-license.php.

has_base=
all_modules=$*

if [ "$1" = "" ]; then
 echo "Usage: release.sh [module names]"

 exit
fi

if [ ! -f .app_name ]; then
 echo "Error: Missing '.app_name' file."

 exit 1
fi

app_name=$(<.app_name)
app_dir_name=${app_name,,}

if [ "$app_name" = "" ]; then
 echo "Error: Unexpected empty '.app_name' file."

 exit 1
fi

if [ ! -f $app_name.txt ]; then
 echo "Error: Missing application strings file '$app_name.txt'."

 exit 1
fi

app_version=$(grep "^version " $app_name.txt | sed 's/[^0-9.]//g')

if [ "$app_version" = "" ]; then
 echo "Error: Application strings file '$app_name.txt' is missing expected 'version' string."

 exit 1
fi

release_name=ciyam_$app_dir_name.$app_version

main_module=

while true
do
 if [ "$1" = "" ]; then
  break;
 fi

 if [ "$1" = "ciyam_base.so" ]; then
  has_base=1
 else
  if [ "$1" = "$app_name.so" ]; then
   main_module=${1%.*}
  fi
 fi

 shift
done

if [ "$main_module" = "" ]; then
 main_module=Meta
fi

if [ "$WEBDIR" = "" ]; then
 echo "Error: Missing WEBDIR environment variable."

 exit 1
fi

# NOTE: Check if the application server is running.
touch ciyam_server.cmd
sleep 1

if [ -f ciyam_server.cmd ]; then
 echo "Error: Application server needs to be running to create a release archive."

 exit 1
fi

if [ "$has_base" = "" ]; then
 echo "Error: Missing 'ciyam_base.so' target (need to make all?)."
else
 CIYAM_USER=$USER
 CIYAM_GROUP=$(id -gn)

 PASSWORD=

 SID_FILE_SIZE=$(stat -c%s ciyam_server.sid)

 if (( SID_FILE_SIZE > 32 )); then
  while true;
  do
   read -r -s -p "Enter password to unlock identity: " PASSWORD
   echo

   if [ "$PASSWORD" = "" ]; then
    exit
   fi

   ./ciyam_script unlock_identity "$PASSWORD"

   if [ ! -f .unlock_failed ]; then
    break;
   fi
  done
 fi

 if [ ! -d $release_name ]; then
  mkdir $release_name
  if [ ! -d $release_name ]; then
   echo "Error: Unable to create '$release_name' directory (incorrect perms?)."

   exit 1
  fi

  mkdir $release_name/html
  if [ ! -d $release_name/html ]; then
   echo "Error: Unable to create '$release_name/html' directory (incorrect umask?)."

   exit 1
  fi

  mkdir $release_name/html/fonts
  if [ ! -d $release_name/html/fonts ]; then
   echo "Error: Unable to create '$release_name/html/fonts' directory (incorrect perms?)."

   exit 1
  fi

  mkdir $release_name/ciyam
  if [ ! -d $release_name/ciyam ]; then
   echo "Error: Unable to create '$release_name/ciyam' directory (incorrect umask?)."

   exit 1
  fi
 fi

 echo -n "$app_version" > .ciyam_${app_dir_name}_version

 cp .ciyam_${app_dir_name}_version $release_name/ciyam/.version

 release=0

 if [ -f .ciyam_${app_dir_name}_release ]; then
  release=$(<.ciyam_${app_dir_name}_release)
  ((release++))
 fi

 echo -n "$release" > $release_name/ciyam/.release

 cp [l-t]*.sh $release_name/ciyam

 cp [a-z]*.cin $release_name/ciyam

 cp ciyam.fissile timezones.sio $release_name/ciyam

 cp ciyam.service.xrep ciyam_sftp.sh.xrep xrep $release_name/ciyam

 cp autoscript.sio.default ciyam_server.sio.default manuscript.sio.default $release_name/ciyam

 cp modules.lst packages.lst ciyam_demo_identities.lst $release_name/ciyam

 cp channel_readme.md mnemonics.txt ciyam_strings.txt module_strings.txt $release_name/ciyam

 cp add_user at_init at_term auto_loop auto_update backup_export backup_import check_ext_ip_addr $release_name/ciyam
 cp ciyam_backup ciyam_command ciyam_restore ciyam_script ciyam_update construct create_ciyam_pem $release_name/ciyam
 cp create_db drop_db export_files hub_check import_files init_identity init_web_access kill_current_pid_for_user $release_name/ciyam
 cp password prepare_for_import process_ciyam_logins resize_fs_img_files restore set_random_password shared_export shared_import $release_name/ciyam
 cp system_variable update unlock_identity $release_name/ciyam

 cp ext_request run_script run_temp script set_password $release_name/ciyam

 cp bundle unbundle ciyam_client ciyam_server ods_dump ods_fsed $all_modules $release_name/ciyam

 pushd ../docs > /dev/null
 ./genhtml
 popd  > /dev/null

 cp ../docs/*.html $release_name/html
 cp ../docs/document.css $release_name/html

 cp ../pics/name_small.png $release_name/html
 cp ../pics/logo-gryscl-128.png $release_name/html
 cp ../pics/background_texture.png $release_name/html

 cp ../webui/*.js $release_name/html
 cp ../webui/*.css $release_name/html
 cp ../webui/*.png $release_name/html
 cp ../webui/*.form $release_name/html
 cp ../webui/*.html $release_name/html
 cp ../webui/*.webmanifest $release_name/html

 cp ../webui/fonts/OFL.txt $release_name/html/fonts
 cp ../webui/fonts/*.woff2 $release_name/html/fonts

 ./unbundle -qq fonts -d $release_name/html/fonts

 if [ "$main_module" = "Meta" ]; then
  ./ods_fsed -quiet "-exec=export $main_module" $main_module

  mv $main_module $release_name/ciyam

  cp $main_module.cin $release_name/ciyam
  cp $main_module.sql $release_name/ciyam
  cp $main_module.txt $release_name/ciyam

  cp *.package.bun.gz $release_name/ciyam

  cp Meta_init_std.cin $release_name/ciyam

  cp $main_module.modules.lst $release_name/ciyam

  ./ciyam_command storage_backup -init $main_module

  if [ -f $main_module.backup.sql ]; then
   mv $main_module.backup.sql $release_name/ciyam
  fi

  cat Meta.log | tail -n +2 > $release_name/ciyam/$main_module.log.app
 else
  cp $main_module.sql $release_name/ciyam
  cp $main_module.txt $release_name/ciyam
  cp $main_module.map.new $release_name/ciyam
  cp $main_module.modules.lst $release_name/ciyam
  cp $main_module.demo_keys.lst $release_name/ciyam

  cp $main_module*.cin $main_module*.csv $main_module.*.vars.lst $main_module.init.lst $release_name/ciyam

  sed -e '1,/^### .<start generated/ d' manuscript.sio > $release_name/ciyam/manuscript.sio.generated

  if grep -q "^ <ods_use_encrypted>false$" ciyam_server.sio; then
   PASSWORD=
  fi

  if [ "$PASSWORD" = "" ]; then
   ./ods_fsed -quiet "-exec=export $main_module" $main_module
  else
   ./ciyam_script export_encrypted_ods_db $main_module "$PASSWORD"
  fi

  mv $main_module $release_name/ciyam

  rm -f $release_name/ciyam/Meta.so

  rm -f $release_name/ciyam/getmeta.cin
  rm -f $release_name/ciyam/modules.lst
  rm -f $release_name/ciyam/recreate_meta.cin
  rm -f $release_name/ciyam/meta_user_set_active.cin
  rm -f $release_name/ciyam/output_all_mapped_meta_data.cin

  rm -f $release_name/ciyam/$main_module.generate.*.cin

  ./ciyam_command storage_backup -init $main_module

  if [ -f $main_module.backup.sql ]; then
   mv $main_module.backup.sql $release_name/ciyam
  fi

  cat $main_module.log | tail -n +2 > $release_name/ciyam/$main_module.log.app
 fi

 rm -f $release_name/ciyam/x.cin
 rm -f $release_name/ciyam/xx.cin
 rm -f $release_name/ciyam/xxx.cin

 rm -f $release_name/ciyam/create_demo_*_application.cin

 cp ../install $release_name

 # NOTE: The existence of "env_vars.sh" is being used by the "install"
 # bash script to determine if it is in the release directory. It must
 # therefore not be removed or renamed without corresponding changes.
 echo "export CIYAM_APP_DIR=$app_dir_name" > $release_name/env_vars.sh
 echo "export CIYAM_APP_MOD=$main_module" >> $release_name/env_vars.sh

 chmod a+x $release_name/env_vars.sh

 sudo systemctl restart apache2

 cp -R $WEBDIR/$app_dir_name $release_name/$app_dir_name

 # NOTE: Remove files that should not be present.
 rm -f $release_name/$app_dir_name/*.log
 rm -f $release_name/$app_dir_name/*.sav
 rm -f $release_name/$app_dir_name/identity.txt
 rm -f $release_name/$app_dir_name/encrypted.txt

 # NOTE: Remove any symbolic links that were copied.
 find $release_name/$app_dir_name -type l -exec unlink {} \;

 rm -f ../$release_name.tar.gz

 tar -czvf ../$release_name.tar.gz $release_name

 rm -R $release_name
fi
