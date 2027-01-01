#!/bin/bash
# Copyright (c) 2026-2027 CIYAM Developers
#
# Distributed under the MIT/X11 software license, please refer to the file license.txt
# in the root project directory or http://www.opensource.org/licenses/mit-license.php.

#Test RPC password.
secs=$EPOCHSECONDS
secs=$((secs - 2))

pass_hash=$(echo -n "test" | sha256sum | head -c 64)

echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash

salted_hash=$(echo -n "$secs$pass_hash" | sha256sum | head -c 64)
printf "$secs-$salted_hash" >/tmp/ciyam/rpc_password.tmp

echo "Check usage of salted RPC password hash value."
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

echo "Check repeated usage of salted RPC password hash value fails."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

secs=$((secs + 1))
salted_hash=$(echo -n "$secs$pass_hash" | sha256sum | head -c 64)
printf "$secs-$salted_hash" >/tmp/ciyam/rpc_password.tmp

echo "Check usage of salted RPC password hash value for next second works."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

secs=$((secs + 64))
salted_hash=$(echo -n "$secs$pass_hash" | sha256sum | head -c 64)
printf "$secs-$salted_hash" >/tmp/ciyam/rpc_password.tmp

echo "Check usage of salted RPC password hash value for > one minute fails."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

secs=$((secs - 75))
salted_hash=$(echo -n "$secs$pass_hash" | sha256sum | head -c 64)
printf "$secs-$salted_hash" >/tmp/ciyam/rpc_password.tmp

echo "Check usage of salted RPC password hash value prior ten seconds works."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

echo "Check repeated usage of salted RPC password hash value for prior ten seconds fails."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

secs=$((secs + 1))
salted_hash=$(echo -n "$secs$pass_hash" | sha256sum | head -c 64)
printf "$secs-$salted_hash" >/tmp/ciyam/rpc_password.tmp

echo "Check usage of salted RPC password hash value for next prior second works."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

secs=$((secs + 9))
salted_hash=$(echo -n "$secs$pass_hash" | sha256sum | head -c 64)
printf "$secs-$salted_hash" >/tmp/ciyam/rpc_password.tmp

echo "Check usage of salted RPC password hash value for original time stamp used still fails."
echo -n $pass_hash >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/rpc_password.tmp "-exec=variable *devt*"

echo "Use the 'password' bash script to generate the password hash and salted password hash file."
./password -- "test" >/tmp/ciyam/.rpc_password_hash
./ciyam_client -tls -quiet -no_stderr -rpc_unlock=@/tmp/ciyam/pwd.tmp "-exec=variable *devt*"

# Simple API tests.
curl -s "localhost:13031/system"
curl -s "localhost:13031/ip-addr"
curl -s "localhost:13031/system?format=text"
curl -s "localhost:13031/system?format=json"
curl -s -4 "localhost:13031/ip-addr?format=text"
curl -s "localhost:13031/ip-addr?format=json"
curl -s -4 "localhost:13031/ip-addr?format=json"
curl -s "localhost:13031/ip-addr"
curl -s -4 "localhost:13031/ip-addr?format=xxxx"
curl -s "localhost:13031/post-limit"
curl -s "localhost:13031/post-limit?format=json"
curl -s "localhost:13031/post-limit?format=json&verbose=true"
curl -s -d "testing..." "localhost:13031/echo"
curl -s -d "testing..." "localhost:13031/echo?format=json"
curl -s -i -d "testing..." -H "X-Request-ID: unique-id" "localhost:13031/echo" | grep "X-Request-ID"

# Simple replacement tests.
curl -s -d $'plain\nGET /echo?opt=value HTTP/1.1' -X POST "localhost:13031/echo" -H 'Content-Type: application/ciyam'
curl -s -d $'plain\nPOST /echo?opt=value HTTP/1.1\n\ntesting...' -X POST "localhost:13031/echo" -H 'Content-Type: application/ciyam'
curl -s -d $'plain\nPOST /echo?opt=value&format=json HTTP/1.1\n\ntesting...' -X POST "localhost:13031/echo" -H 'Content-Type: application/ciyam'
echo ""

# Basic file upload API tests.
filename=$(curl -s -F "file=@test.jpg" localhost:13031/upload)
sha256sum test.jpg
echo `cat $filename`
rm -f $filename
filename=$(curl -s -F "file=@test.png" localhost:13031/upload)
sha256sum test.png
echo `cat $filename`
rm -f $filename

# Basic web session API tests.
../tests/store_web_user_files.sh
echo -n "12345" > .web_access_admin
echo -n "f2ca1bb6c7e907d06dafe4687e579fce76b37e4e93b7605022da52e6ccc26fd2" > .web_access_12345
touch cws_force_admin_update
device=$(curl -s -X POST "localhost:13031/cws/devices?access=12345")
unique=$(curl -s -X POST "localhost:13031/cws/sessions?access=12345&device=$device")
checked=$(echo -n "f2ca1bb6c7e907d06dafe4687e579fce76b37e4e93b7605022da52e6ccc26fd2$device" | sha256sum | head -c 64)
session=$(echo -n "$checked$unique" | sha256sum | head -c 20)
curl -s -X GET "localhost:13031/cws/status?access=12345&device=bad_device&session=$session"
curl -s -X GET "localhost:13031/cws/status?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/status?access=12345&device=$device&session=bad_session"
curl -s -X GET "localhost:13031/cws/status?access=12345&device=$device&session=$session"
curl -s -X POST "localhost:13031/cws/unlock-keys?access=12345&device=$device&session=$session"
echo "Reserve a new access token and suggest the username 'test-1'."
new_access=$(curl -s -X POST "localhost:13031/cws/users?access=12345&device=$device&options=nominated%3D88888%3Atest-1&session=$session")
echo "Prepare to activate the newly reserved access token."
curl -s -X POST "localhost:13031/cws?access=$new_access"
echo "Attempt to use 'test_1' rather than 'test-1' username."
new_passwd=$(echo -n "test_1:password" | base64)
curl -s -X POST "localhost:13031/cws/devices?access=$new_access&passwd=$new_passwd"
new_passwd=$(echo -n "test-1:password" | base64)
echo "Activates the access token using the nominated 'test-1' username."
new_device=$(curl -s -X POST "localhost:13031/cws/devices?access=$new_access&passwd=$new_passwd")
new_unique=$(curl -s -X POST "localhost:13031/cws/sessions?access=$new_access&device=$new_device")
new_checked=$(echo -n "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8$new_device" | sha256sum | head -c 64)
new_session=$(echo -n "$new_checked$new_unique" | sha256sum | head -c 20)
curl -s "localhost:13031/cws/help?access=$new_access&device=$new_device&session=bad_session"
curl -s "localhost:13031/cws/help?access=$new_access&device=$new_device&session=$new_session"
echo "Check for messages and attempt to create a non-special message and then create a new room."
summary=$(curl -s "localhost:13031/cws/messages?access=$new_access&device=$new_device&session=$new_session" | tail -n 1)
echo ${summary#* }
./system_variable set @irc_allow 1
summary=$(curl -s "localhost:13031/cws/messages?access=$new_access&device=$new_device&session=$new_session" | tail -n 1)
echo ${summary#* }
message=$(curl -s -X POST "localhost:13031/cws/messages/0000001?access=$new_access&device=$new_device&options=text%3Dtesting...&session=$new_session" | tail -n 1)
echo ${message#* }
room_info=$(curl -s -X POST "localhost:13031/cws/messages/0000000?access=$new_access&device=$new_device&options=for%3Dadmin%3Btext%3DTesting&session=$new_session")
echo ${room_info%-*}
echo "Now check for messages as 'admin' and join the room created by 'test-1'."
curl -s "localhost:13031/cws/messages?access=12345&device=$device&session=$session" | tail -n 2
curl -s "localhost:13031/cws/messages/0000001?access=12345&device=$device&session=$session" | cut -d " " -f 2- | sed -E "s/\-[0-9a-f]{32}/-NEW-ROOM-UUID-VALUE/g"
new_room_num=${room_info%-*}
new_room_uuid=${room_info#*-}
message=$(curl -s "localhost:13031/cws/messages/$new_room_num?access=12345&device=$device&options=from%3D$new_room_uuid&session=$session" | cut -d " " -f 2-)
echo ${message#* }
echo "Now rename the new room to Updated and display the entrance information for the room."
curl -s -X PATCH "localhost:13031/cws/messages/0000003?access=$new_access&device=$new_device&options=name%3DUpdated&session=$new_session"
curl -s "localhost:13031/cws/messages?access=$new_access&device=$new_device&session=$new_session" | grep 0000003
echo "Now will perform structured I/O queries for enums/lists and views after attaching to the Meta storage."
curl -s -X POST "localhost:13031/cws/storages/meta?access=$new_access&device=$new_device&session=$new_session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/enums?access=$new_access&device=$new_device&session=$new_session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/lists?access=$new_access&device=$new_device&session=$new_session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/views?access=$new_access&device=$new_device&session=$new_session"
curl -s -X DELETE "localhost:13031/cws/sessions/$new_session?access=$new_access&device=$new_device"
echo "Now will list all standard access tokens and then remove the previously activated new user access token."
curl -s "localhost:13031/cws/users?access=12345&device=$device&session=$session"
curl -s -X DELETE "localhost:13031/cws/users/$new_access?access=12345&device=$device&session=$session"
curl -s -X POST "localhost:13031/cws/storages/meta?access=12345&device=$device&session=$session"
echo "Finally will perform admin structured I/O queries for enums/lists and views after attaching to the Meta storage."
curl -s "localhost:13031/cws/help?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/99/enums?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/enums?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/enums/575?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/lists?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/lists/601010?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/views?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-modules/100/views/601020?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/100100?access=12345&device=$device&options=fields%3dUsername%2cUser_Hash&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/100100/guest?access=12345&device=$device&options=fields%3dUsername%2cUser_Hash&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100/guests-bool?access=12345&device=$device&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100/guests-bool?access=12345&device=$device&options=key%3dguests_xool&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100/guests-bool?access=12345&device=$device&options=key%3dguests_bool&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100?access=12345&device=$device&options=num%3D-4%3Bpath%3DWorkgroup%3Dguests%2CName%3Dint%3Bfields%3DName%2CId&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100?access=12345&device=$device&options=num%3D%2B4%3Bpath%3DWorkgroup%3Dguests%2CName%3Dint%3Bfields%3DName%2CId&session=$session"
curl -s -X GET "localhost:13031/cws/storage-instances/100/102100?access=12345&device=$device&options=num%3D%2B4%3Bpath%3DWorkgroup%3Dguests%2CName%3Dint%3Bquery%3DName%3D*e*%3Bfields%3DName%2CId&session=$session"
curl -s -X DELETE "localhost:13031/cws/sessions/$session?access=12345&device=$device"
curl -s -X GET "localhost:13031/cws/status?access=12345&device=$device&session=$session"
rm -f .web_access_12345 .web_access_admin .web_device_admin
../tests/restore_web_user_files.sh
