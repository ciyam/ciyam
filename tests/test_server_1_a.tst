version -protocol
0.1
1MB
session_list -min *
1* session_list <none> ::1 0:0 0:0 =2
trace_levels
10000 minimal
30000 initial
70000 details
f0000 verbose
trace_flags -list
00000 general
00001 locking
00002 objects
00004 queries
00008 session
00010 sockets
00020 various
test progress:test...
test...
arg_1 = test...
arg_2 = 
arg_3 = 
strings
already_existing_archive An archive with the path '@path' already exists.
and and
archive_exists Archive '@name' already exists.
archive_file_not_found Unable to retrieve file @hash from archival.
archive_not_found Archive '@name' not found.
at_height at height
at_height_suffix  at height
cannot_destroy Delete not permitted for this @class record.
cannot_link_to_self @class cannot be linked to itself.
cannot_recrypt Cannot recrypt the unencrypted file '@name'.
cannot_update Update not permitted for this @class record.
checking_at_height_prefix Checking at height 
checking_peer_status Checking peer status...
class_is_locked This @class is currently locked - retry again shortly.
copy_password_to_clipboard @clipboard:Password;@value
copy_unlock_key_to_clipboard @clipboard:Unlock Key;@value
current_height_prefix Currently at height 
currently_locked Currently locked (please try again later).
db_identity_mismatch DB identity mismatch with transaction log.
decrypting Decrypting
depth_must_not_be_zero Depth must not be equal to zero.
encrypting Encrypting
error @error.
exceeded_max_files Maximum files area item limit has been reached.
exceeded_maximum has exceeded the maximum size limit of @limit characters.
exceeded_time_limit_for_list Exceeded time limit for processing list items
external_service_unavailable External service @symbol does not appear to be currently available.
failed_connect_to_peer Failed trying to connect to '@host' using port number @port.
false False
field_and_original_mismatch @pfield is not compatible with the original's @field.
field_dep_must_be_changed @field1 must be changed as @field2 was changed.
field_has_invalid_value @field has not been set to a permitted value.
field_is_incorrect @field is incorrect.
field_mismatch @field1 does not match @field2.
field_must_be_between @field must be between @lvalue and @rvalue.
field_must_be_empty_for_root @field must be empty for the root folder.
field_must_be_empty_match @field2 must be empty when @field1 is empty.
field_must_be_eq_other @field1 must be equal to @field2.
field_must_be_eq_value @field1 must be equal to @value.
field_must_be_greater_or_equal @field must be greater than or equal to @field2.
field_must_be_gt_other @field1 must be greater than @field2.
field_must_be_gt_value @field1 must be greater than @value.
field_must_be_gteq_other @field1 must be greater than or equal to @field2.
field_must_be_gteq_value @field1 must be greater than or equal to @value.
field_must_be_lt_other @field1 must be less than @field2.
field_must_be_lt_value @field1 must be less than @value.
field_must_be_lteq_other @field1 must be less than or equal to @field2.
field_must_be_lteq_value @field1 must be less than or equal to @value.
field_must_be_neq_other @field1 must be not equal to @field2.
field_must_be_neq_value @field1 must be not equal to @value.
field_must_contain_no_more @field must contain no more than @limit items.
field_must_match_parents @field must match that of the @pfield.
field_must_not_be_changed @field must not be changed.
field_must_not_be_changed_if @field may not be changed if @tfield.
field_must_not_be_changed_non_default @field must not be changed unless it has its default value.
field_must_not_be_empty @field must not be empty.
field_must_not_be_zero @field must not be zero.
field_not_comaptible This @field1 cannot be used with this @field2.
field_types_must_match @field1 and @field2 types must match.
file_is_in_archive File '@file' is in archive '@archive'.
file_not_found File '@name' was not found.
files_area_item_size_mismatch Unexpected files area item size mismatch.
footer Copyright (c) 2012-2026 CIYAM Developers
found_another_record_1 Another @tfield @class already exists.
found_another_record_2 Another @tfield @class with the same @ofield already exists.
found_child_record Found @class for @field.
found_incorrect_hub_identity Found incorrect hub identity.
found_invalid_mnemonic Found invalid mnemonic word '@word'.
has_one_or_more_active_children This @class has one or more @cfield child @children.
home_group_stats Your @group currently has @num @type
home_stats You currently have @num @type
home_stats_extra  and @num @type
host_address_not_permitted Host '@host' address @address is not permitted.
incomplete_restore_files Incomplete or missing file set for restore.
incorrect_numeric_format must have no more than @wholes whole number(s) and no more than @decimals decimal(s).
incorrect_numeric_fraction_2 must only have .0 or .5 as a fraction (i.e. round to the nearest half).
incorrect_numeric_fraction_4 must only have .0, .25, .5 or .75 as a fraction (i.e. round to the nearest quarter).
incorrect_or_unsupported_peer_type Incorrect or unsupported Peer Type.
incorrect_password Incorrect or invalid password.
incorrect_shared_secret Found invalid/corrupt peer data (incorrect shared secret?).
index_duplicate This @field [val: @value] is already being used by another @class record.
invalid Invalid @field.
invalid_archive_path Invalid path '@name' for archive.
invalid_day_type @field1 is not valid for this @field2.
invalid_decryption Invalid cipher/password to decrypt file '@name'.
invalid_dom_for_yearly @field is not valid for this month.
invalid_duplicate_field_value @field must not contain duplicates.
invalid_dynamic_var_store Invalid attempt to store dynamic system variable '@name'.
invalid_file_hash Invalid file hash '@digest'.
invalid_file_tag Invalid file tag name '@name'.
invalid_filename is not a valid filename (cannot use '"', ':', '?', '*', '<', '>', '|', '/', '\' or extended ASCII characters).
invalid_identifier is not a valid identifier ([a-zA-Z][_0-9a-zA-Z]*).
invalid_label is not a valid label ([_0-9a-zA-Z]+).
invalid_list_recrypt Invalid recrypt attempted on encrypted list file '@name'.
invalid_own_identity @field must not be your own.
invalid_peer_handshake Invalid peer handshake.
invalid_read_only_var_store Invalid attempt to store read-only system variable '@variable'.
invalid_read_only_var_write Invalid attempt to change read-only system variable '@variable'.
invalid_seed_mnemonics Invalid seed mnemonics (incorrect words or word order?).
invalid_time_difference Invalid time difference (check system clocks).
invalid_type @field is not a valid @label.
is_no_encrypt_file Attempt to encrypt file flagged with 'no encrypt'.
is_not_blobs_only Attempt to recrypt recursively when not 'blobs only'.
key_invalid Key '@key' contains invalid characters.
linking_to_class_prohibited Linking to this @class is prohibited.
list_begin @item
list_extend , @item
list_finish  and @item
mapping_at_height_prefix Mapping at height 
mapping_for_height_prefix Mapping for height 
maximum_items_are_queued Maximum number of items for '@name' are already queued.
maximum_items_exceeded Maximum size for '@name' items may not be exceeded.
module_depends_reqd Module '@module' requires external dependencies to be loaded first.
module_is_loaded Module '@module' is already loaded.
module_not_exists Module '@module' does not appear to exist.
module_not_loaded Module '@module' is not currently loaded.
no_children_for_this_record No @children exist for this @class.
no_reply_email_text IMPORTANT: Remember, this is just a notification. Please do not reply to this email.
none (none)
or or
page Page
password_incorrect Password incorrect.
peer_terminated_connection Peer has unexpectedly terminated this connection.
permission_denied Permission denied.
polling_at_height_prefix Polling at height 
preparing Preparing
preparing_at_height_prefix Preparing at height 
processed_archive_files Processed @num archive files...
processed_files Processed @num files
processed_items Processed @num items
processed_records Processed @num records...
processed_tags Processed @num tags...
processing_prefix Processing: 
record_constrained This record cannot be deleted as it is being used by one or more @class records.
record_exists This @class already exists or is not able to be created.
record_not_found @class record '@key' was not found.
records record(s)
requested_peerchain_unavailable Requested peerchain is not available.
restored_num_log_ops Restored @num log operations...
restoring_extra_meta_records Restoring additional Meta records...
restoring_std_meta_records Restoring standard Meta records...
session_rpc_access_denied Session RPC access denied.
session_terminated Session was terminated by server.
skipping_unexpected_file_tag Skipping unexpected invalid tag file '@file'.
storage_backup_underway Application is being prepared for backup.
storage_restore_underway Application is being prepared for restore.
subtotal Subtotal
syncing Syncing
syncing_at_height_prefix Syncing at height 
syncing_for_height_prefix Syncing for height 
system_identity_is_locked System identity needs to be unlocked.
sytem_variable_is_in_use System variable '@name' is already in use.
tag_not_found Tag '@name' was not found.
tallying_for Tallying@extra - @value...
timed_out_connecting_to_peer Timed out trying to connect to '@host' using port number @port.
timed_out_waiting_for_verification Timed out waiting for peer verification.
timeout_connecting_to_peer Timeout occurred trying to connect to peer.
total Total
trimming_for Trimming@extra - @value...
true True
unable_to_create_using_external Unable to create @class for @symbol (external service not available?).
unable_to_determine_address Unable to determine address for domain name '@domain'.
unable_to_start_peerchain Unable to start peerchain using port number @port.
unexpected_blockchain_fork Unexpected blockchain fork detected.
unexpected_seed_mnemonics_num Unexpected number of seed mnemonics is not twelve.
unknown (unknown)
value_must_be_in_range must contain a value in the range @from to @to.
version_mismatch Version mismatch (found @found but expected @expected).
waiting_for_peer_hub_sync Waiting for peer hub sync
waiting_for_peer_verification Waiting for peer verification
waiting_for_verification Waiting for verification
string_message total
Total
string_message processed_items @num=999
Processed 999 items
string_message version_mismatch @found=0.1 @expected=1.0
Version mismatch (found 0.1 but expected 1.0).
encrypt -no_ssl -no_salt -pwd_and_data "pwd test_data_to_encrypt"
WHC7HAap9vD4fzBv7wSoama3S5o=
X
X.
.X
X
X.
.X
XY
XY.
.XY
X.Y.
XY
.XY
XY.
X.Y.
XYZ
XYZ.
.XYZ.
X.Y.Z.
XYZ
XYZ.
.XYZ.
X.Y.Z.
xxx
yyy
$TSX
$TSY
xxxyyy
$TSXyyy
xxx$yyy
$TSX$TSY
xxx
yyy
%TSX
%TSY
xxxyyy
%TSXyyy
%TSX%TSY
xxx%yyy
%xxx%yyy%
crypto_chain 5 abc
ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb
bf5d3affb73efd2ec6c36ad3112dd933efed63c4e1cbffcfa88e2759c144f2d8
eb48bdfa15fc43dbea3aabb1ee847b6e69232c0f0d9705935e50d60cce77877f
d75293db81814e1fd81644f9b40cea3d0d8095acb34538596001de2b7461f6f8
66f0b2d702f8bfc1f2f9b5d8d9d63e6ec6d28aaf389f25d23a6fe4c717824de1
crypto_chain 5 -hind abc
66f0b2d702f8bfc1f2f9b5d8d9d63e6ec6d28aaf389f25d23a6fe4c717824de1
crypto_chain 5 -b64 abc
ypeBEsobvcr6wjGzmiPcTaeG7/gUfE5yuYB3ha/uSLs=
v106/7c+/S7Gw2rTES3ZM+/tY8Thy//PqI4nWcFE8tg=
60i9+hX8Q9vqOqux7oR7bmkjLA8NlwWTXlDWDM53h38=
11KT24GBTh/YFkT5tAzqPQ2AlayzRThZYAHeK3Rh9vg=
ZvCy1wL4v8Hy+bXY2dY+bsbSiq84nyXSOm/kxxeCTeE=
crypto_chain 5 -b64 -hind abc
ZvCy1wL4v8Hy+bXY2dY+bsbSiq84nyXSOm/kxxeCTeE=
crypto_keys test
1Hri98tpTekszQQTBnKbBrMsecrjik4PX8
02b0dbb9b8c580f2cc7b45aaf10d8353cea7880903e1f07ce996614260c55db4a1
0f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
addr is: 1Hri98tpTekszQQTBnKbBrMsecrjik4PX8
pubkey is: 02b0dbb9b8c580f2cc7b45aaf10d8353cea7880903e1f07ce996614260c55db4a1
privkey is: 0f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
PWD is: abc
PWD now: ***
abcXXX
***XXX
*
a	b
1
ab:cd
2
ab/cd
@abc
-1
@abc-1
0
1
2
3
4
5

6
0
1
_a_c_y_z
_a_c_y_z
Meta
Meta
a\nb
X2FcXG5i
_a\nb
a\nb
abcdefghi
abcdefghi
defghi
ghi
i
abcdefgh
abcdefg
fghi
efghi
defghi
cdefghi
bcdefghi
defghi
abcdef
def
abc<def>ghi
def
abc
def
ghi
YWJjCmRlZgpnXFxo
abc
def
g\h
254
fe
255
ff
256
100
ff00000000000000
00000000000000ff
ff000000
000000ff
Empty...
4080
4100
4000
1
0
0
1
1
0
1
0
1
1
0
1
0
0
1
2
8
9
0
1
2
8
9
0
0
1
2
RESULT=@123=123
1
RESULT=@123<123
0
RESULT=@123<=123
1
RESULT=@123>123
0
RESULT=@123>=123
1
RESULT=@122=123
0
RESULT=@122<123
1
RESULT=@122<=123
1
RESULT=@122>123
0
RESULT=@122>=123
0
RESULT=@123=122
0
RESULT=@123<122
0
RESULT=@123<=122
0
RESULT=@123>122
1
RESULT=@123>=122
1
ifdef true
ifndef false
ifdef false
ifndef true
1234567890
31323334353637383930
1234567890
c775e7b757ede630cd0aa1113bd102661ab38829ca52a6422ab782862f268646
This is a test...
54686973206973206120746573742e2e2e
294f8d049ef8a3662b5c96ab4d20caa117
54686973206973206120746573742e2e2e
This is a test...
195039f3b50b840c211d5c146148d76ab6
54686973206973206120746573742e2e2e
This is a test...
6f6e650d74776f
(matched)
TEST=@filename:'
BAD
TEST=@filename:"
BAD
TEST=@filename:''
BAD
TEST=@filename:""
BAD
TEST=@filename:"'"
BAD
TEST=@filename:" "
BAD
TEST=@filename:"''"
BAD
TEST=@filename:"  "
BAD
TEST=@filename:'\"'
BAD
TEST=@filename:"\""
BAD
TEST=@filename:⚠️
⚠️
TEST=@filename:file.text
file.txt
TEST=@filename:~file.text
"~file.txt"
TEST=@filename:a file.text
"a file.txt"
TEST=@filename:ouch"rm -f *
"ouch'rm -f "
TEST=@filename:ouch"|rm -f *
"ouch'rm -f "
TEST=@filename:ouch"&rm -f *
"ouch'&rm -f "
TEST=@filename:ada | bob
"ada bob"
TEST=@filename:ada - bob
"ada - bob"
TEST=@filename:ada & bob
"ada & bob"
TEST=@filename:/etc/passwd
passwd
TEST=@filename:.hidden
hidden
TEST=@filename:../above
above
TEST=@filename:./sneaky/../../above
above
$SENSITIVE_VARIABLE abcdefghi
CIYAM_DUMMY_VARIABLE=$~SENSITIVE_VARIABLE
$CIYAM_DUMMY_VARIABLE...$SENSITIVE_VARIABLE
...*********
@ifeq x y false
@ifneq x y true
@ifeq y y true
@ifneq y y false
xxyyzz
xxyyxx
ab/cd/ef
ab:cd:ef
ab/cd/ef
(no history is available)
a
b
c
d
e
1	#a
2	#b
3	#c
4	#d
5	#e
1	#b
2	#c
3	#d
4	#e
1	#b
2	#c
3	#d
b
d
c
b
c
e
c
d
c
d
e
f
g
1	#b
2	#c
3	#d
4	#e
5	#f
6	#g
1	#b
2	#c
3	#d
b
c
d
e
f
g
1	#b
2	#c
3	#d
4	#e
5	#f
6	#g
1	#b
2	#f
3	#g
h
i
j
1	#b
2	#f
3	#g
4	#h
5	#i
6	#j
1	#b
2	#f
depth is 0 at line #1
Looping with aaa
Looping with bbb
Looping with ccc
Looping with ddd
NEXT
XXX YYY
CONT
CONT
CONT
DONE
NEXT
XX YYYY
CONT
CONT
CONT
CONT
DONE
NEXT
X YYYYY
CONT
CONT
CONT
CONT
CONT
DONE
depth is 1 at line #40
END
depth is 1 at line #67
depth is 2 at line #69
depth is 3 at line #71 TRUE
1	;
2	@depth
3	@label L1
4	TEST=aaa
5	;
6	@:LOOP
7	#Looping with $TEST
8	@skip
9	;
10	@:L1
11	@label L2
12	TEST=bbb
13	!!@:LOOP
14	;
15	@:L2
16	@label L3
17	TEST=ccc
18	!!@:LOOP
19	;
20	@:L3
21	@label L4
22	TEST=ddd
23	!!@:LOOP
24	;
25	@:L4
26	;
27	X=XXX
28	@:MAIN_LOOP
29	Y=YYY
30	;
31	@ifeq "$X" "XX"
32	Y=YYYY
33	@endif
34	;
35	@ifeq "$X" "X"
36	Y=YYYYY
37	@endif
38	;
39	@label NEXT
40	@ifndef $X
41	@depth
42	@label END
43	@endif
44	;
45	@label
46	@skip
47	@:NEXT
48	#$X $Y
49	X=@substr:1:$X
50	;
51	@:INNER_LOOP
52	@label CONT
53	@ifndef $Y
54	@label DONE
55	@endif
56	;
57	@label
58	@skip
59	@:CONT
60	Y=@substr:1:$Y
61	!!@:INNER_LOOP
62	@:DONE
63	;
64	!!@:MAIN_LOOP
65	@:END
66	;
67	@ifndef $XXX
68	@depth
69	@ifndef $YYY
70	@depth
71	@ifndef $ZZZ
72	@depth TRUE
73	@else
74	@depth FALSE
75	@endif
76	@endif
77	@endif
1	@ifndef $XXX
2	@depth
3	@ifndef $YYY
4	@depth
5	@ifndef $ZZZ
6	@depth TRUE
7	@else
8	@depth FALSE
9	@endif
10	@endif
11	@endif
one
two
three
1	#one
2	#two
3	#three
IDENT: 
OTHER: 
COMBINED: 
REVERSED: 
CIYAM_FISSILE: 1
IDENT: 
OTHER: 
COMBINED: 547200610
REVERSED: 016002745
CIYAM_FISSILE: 1
IDENT: abc123def
OTHER: aaa121aaa
COMBINED: 547200610
REVERSED: 016002745
CIYAM_FISSILE: 1
123 B
1.2 kB
12.3 kB
123.5 kB
1.2 MB
12.3 MB
123.5 MB
1.2 GB
apps
docker
docs
pics
src
tests
webui
webui/fonts
[test*.jpg]
test.jpg
test1.jpg
test2.jpg
[test?.jpg]
test1.jpg
test2.jpg
[test*.jpg,^test.jpg]
test1.jpg
test2.jpg
[test1.jpg,test2.jpg]
test1.jpg
test2.jpg
[test.jpg]
test.jpg
xxx
XXX
xxx
......xxx
......xxx......
xxxabcyyy
xxxabc   yyyzzz
TEST is ''
TEST is 'ba'
TEST is 'cba'
TEST is '9876543210'
TEST is 'lkjihgfedcba'
TEST is '0s'
TEST is '1s'
TEST is '10s'
TEST is '1m 40s'
TEST is '16m 40s'
TEST is '2h 46m 40s'
TEST is '1d 3h 46m 40s'
TEST is '11d 13h 46m 40s'
TEST is '115d 17h 46m 40s'
TEST is '1157d 9h 46m 40s'
TEST is '0m'
TEST is '<1m'
TEST is '<1m'
TEST is '~2m'
TEST is '~17m'
TEST is '~2h'
TEST is '<2d'
TEST is '<2w'
TEST is '~16w'
TEST is '~3y'
encode -text a
YQ==
decode -text $OUTPUT
a
encode -text ab
YWI=
decode -text $OUTPUT
ab
encode -text abc
YWJj
decode -text $OUTPUT
abc
encode -text abcd
YWJjZA==
decode -text $OUTPUT
abcd
encode -text abcde
YWJjZGU=
decode -text $OUTPUT
abcde
encode -text abcdef
YWJjZGVm
decode -text $OUTPUT
abcdef
encode -text abcdefg
YWJjZGVmZw==
decode -text $OUTPUT
abcdefg
encode -text abcdefg
YWJjZGVmZw==
decode -text $OUTPUT
abcdefg
encode -text abcdefgh
YWJjZGVmZ2g=
decode -text $OUTPUT
abcdefgh
decode -text YQ
Error: invalid base64 'YQ'
decode -text YQ=
Error: invalid base64 'YQ='
decode -text YQ==
a
decode -text YQ===
Error: invalid base64 'YQ==='
decode -text YQ====
Error: invalid base64 'YQ===='
encode -url -text a
YQ
decode -url -text $OUTPUT
a
encode -url -text ab
YWI
decode -url -text $OUTPUT
ab
encode -url -text abc
YWJj
decode -url -text $OUTPUT
abc
encode -url -text abcd
YWJjZA
decode -url -text $OUTPUT
abcd
encode -url -text abcde
YWJjZGU
decode -url -text $OUTPUT
abcde
encode -url -text abcdef
YWJjZGVm
decode -url -text $OUTPUT
abcdef
encode -url -text abcdefg
YWJjZGVmZw
decode -url -text $OUTPUT
abcdefg
encode -url -text abcdefg
YWJjZGVmZw
decode -url -text $OUTPUT
abcdefg
encode -url -text abcdefgh
YWJjZGVmZ2g
decode -url -text $OUTPUT
abcdefgh
=crypto_hash hello
2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
crypto_hash hello
2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
encode $OUTPUT
LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=
decode $OUTPUT
2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
crypto_hash hello
2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
encode -url $OUTPUT
LPJNul-wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ
decode -url $OUTPUT
2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
=crypto_hash -512 hello
9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043
crypto_hash -512 hello
9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043
encode $OUTPUT
m3HSJL1i83hdltRq0+o9czGb+8KJDKra4t/3JRlnPKcjI8PZm6XBHXx6zG4UuMXaDEZjR1wuXDre9G9zvN7AQw==
decode $OUTPUT
9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043
crypto_hash -512 hello
9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043
encode -url $OUTPUT
m3HSJL1i83hdltRq0-o9czGb-8KJDKra4t_3JRlnPKcjI8PZm6XBHXx6zG4UuMXaDEZjR1wuXDre9G9zvN7AQw
decode -url $OUTPUT
9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043
crypto_hash -x=0 hello
2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
crypto_hash -x=1 hello
ae3967e4aa96162198fb8b1f706cc8565388a7fe0a09d9ef9bae38fd6e77d34d
crypto_hash -x=2 hello
18efea3357c1d3a6e33e3bbe21343d99a42f495ffc25ddd0b71f1f3b2c639108
crypto_hash -x=3 hello
1dfcd445a59f40dedace74f327233b57e28930367a3946fbee06bf2c1c3b3cd9
crypto_hash -x=4 hello
88f860146206257be3d881b4c416ddcb859d7c1b0dde13f2b37cc0edf9d9177d
crypto_hash -x=5 hello
07781cb7e5585194923fe009856c4e5d12a9feb95ae61ace8f0eb8a514c6b896
crypto_hash -x=6 hello
3aeb3e00fb362d0cd8fccea1bfcf0ba1166f1464e08523a7fd7779ed5d25c1db
crypto_hash -x=7 hello
946a604e25667b21d26385a105530fc306bdc2f801b272ab7b6e9a1581548a04
crypto_hash -x=8 hello
e36135196abbc93049e6eacf2f9073ddadb6cb9c4e1e5adcab5c60ed1e40a8f0
crypto_hash -x=9 hello
ba9bd021f5af1c02b93f40cd31949855b080f9cf2ff8110cde95865fdf16d292
crypto_hash -x=9 hello -s=0
3d452bdd2b9bdb760acb5576495e84f3d907b9fcfa451240cbf7a7f03d3c434d
crypto_hash -x=9 hello -s=1
4a5874ab6fc048a0ba69a05814384f5f426e7902e7fa90b8ec51df7e1f93a82f
crypto_hash -x=9 hello -s=2
3989b359e25b503e18e4fc3b49e2099c5c3cf6c980bac3d8b1fa4b200139a6af
crypto_hash -x=9 hello -s=3
559b84a18f1b9e31bf71485a5ed8cba49d20042d950692c7d518cfaedaa63a2f
crypto_hash -x=9 hello -s=4
62aa30bc3e176557d12fb53839a149397928af912a9477f07a8b5b2eb8353bcb
crypto_hash -x=9 hello -s=5
ade14a0f9610a7cea12f1b549679e96fb51f21d7a305c902eb3d142643607a19
f27cd1fea825565194d3af3bd6a9627385726e50c895b0dcdafb3741e078102f
crypto_hmac abc @mnemonics.txt
f27cd1fea825565194d3af3bd6a9627385726e50c895b0dcdafb3741e078102f
5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843
crypto_hmac Jefe "what do ya want for nothing?"
5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843
crypto_hmac $CHARS_62$CHARS_62$CHARS_62 $CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62
b9660db3c2ed9051cc7b3ba882588905bf55d778e88cb91c61d9a4508eb03a6b
crypto_hmac -512 Jefe "what do ya want for nothing?"
164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737
crypto_hmac -512 $CHARS_62$CHARS_62$CHARS_62 $CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62$CHARS_62
896682c95c12da7ff126ac5f1a2c15f989843450eee6c403e0bd1cbcfc436cf3e4398ea9c88979e6e8a1225653eac18e57df5305bc4efd21320131250bc56de0
crypto_lamport xxx xxx
crypto_lamport -sign xxx
56163618a3e76d449835b7a58c378b8a530cea1c80457837dd97d61729656d8f
crypto_lamport -verify xxx
56163618a3e76d449835b7a58c378b8a530cea1c80457837dd97d61729656d8f
file_put xxx.key xxx.key
file_put xxx.pub xxx.pub
file_put xxx.sig xxx.sig
crypto_lamport -verify xxx.pub:xxx.sig
56163618a3e76d449835b7a58c378b8a530cea1c80457837dd97d61729656d8f
crypto_lamport -verify xxx.pub:xxx.key
0000000000000000000000000000000000000000000000000000000000000000
file_kill xxx.key
file_kill xxx.pub
file_kill xxx.sig
crypto_ed25519_create test
9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
67d3b5eaf0c0bf6b5a602d359daecc86a7a74053490ec37ae08e71360587c870
crypto_ed25519_sign $SECRET "$MESSAGE"
bG0RLBWvHG4Kd9mwtcJ5VMf54FwQf2SmkFq8HxM8w+sARD8LliPqVn58Odit7/gBFkyPuzNiFzEU0SKzZnxkBg==
crypto_ed25519_verify $PUBKEY "$MESSAGE" $SIGNATURE
crypto_ed25519_sign -hex $SECRET "$MESSAGE"
6c6d112c15af1c6e0a77d9b0b5c27954c7f9e05c107f64a6905abc1f133cc3eb00443f0b9623ea567e7c39d8adeff801164c8fbb3362173114d122b3667c6406
crypto_ed25519_verify $PUBKEY "$MESSAGE" $SIGNATURE
crypto_ed25519_create test_1
38a810ebdd0b91253efbaf708316ec74cb659ccc6bfdd915df06a4ab2b31f877
88faccfab2e9c2179ad4282fa06d91a48ea7735d66f71aa5459f105596b82c35
crypto_ed25519_create test_2
a109dbd832801329f8409bee2845024ad4cea9f033fa5c2bd177c6fd3e786587
d1dadf6166d6543e5108eba2cb89626a817bc7910d0fdb9f7599d3863791b905
crypto_ed25519_shared $SECRET_1 $PUBKEY_2
584ee887a81f1a3778676345a7e0f2317c86647444df0f01127ed58a7927bb7e
crypto_ed25519_shared $SECRET_2 $PUBKEY_1
584ee887a81f1a3778676345a7e0f2317c86647444df0f01127ed58a7927bb7e
(shared secret matches)
000000
000001
d25c8eaf817dce15bd4a188b2a9158c76c2c370a150c2a99c646c82bc8ced997
6e850e75dd6177f3c926ef900bba028ba6bbc94ba94d54f56afdcf7a90606b0f
(shared secret matches)
regex .* (test)
Error: invalid response '(test)' (could be confused with a protocol response)
regex -prefix=X .* (test)
X(test)
regex "(~[^,_]+)$" "~abc"
~abc
regex "(~[^,_]+)$" "~a,b"
regex "(~[^,_]+)$" "~a_b"
regex "(~[^,_]+)$" "~a,_"
regex "(~[^,_]+)$" "~a_,"
regex "(\\[\\+[0-9]+\\])$" "aaa [+0]"
[+0]
regex "(\\[\\+[0-9]+\\])$" "aaa [+10]"
[+10]
regex "(\\[\\+[0-9]+\\])$" "aaa [+100]"
[+100]
regex "(\\[\\+[0-9]+\\])$" "aaa [+1000]"
[+1000]
regex "^[@]?[a-b][a-b]+$" "@"
regex "^[@]?[a-b][a-b]+$" "a"
regex "^[@]?[a-b][a-b]+$" "@@"
regex "^[@]?[a-b][a-b]+$" "@a"
regex "^[@]?[a-b][a-b]+$" "@b"
regex "^[@]?[a-b][a-b]+$" "aa"
aa
regex "^[@]?[a-b][a-b]+$" "ab"
ab
regex "^[@]?[a-b][a-b]+$" "ba"
ba
regex "^[@]?[a-b][a-b]+$" "bb"
bb
regex "^[@]?[a-b][a-b]+$" "a@"
regex "^[@]?[a-b][a-b]+$" "b@"
regex "^[@]?[a-b][a-b]+$" "@aa"
@aa
regex "^[@]?[a-b][a-b]+$" "@ab"
@ab
regex "^[@]?[a-b][a-b]+$" "@ba"
@ba
regex "^[@]?[a-b][a-b]+$" "@bb"
@bb
regex "^[@]?[a-b][a-b]+$" "@@a"
regex "^[@]?[a-b][a-b]+$" "@@b"
regex "^[@]?[a-b][a-b]+$" "@a@"
regex "^[@]?[a-b][a-b]+$" "@b@"
regex "^[@]?[a-b][a-b]+$" "aaa"
aaa
regex "^[@]?[a-b][a-b]+$" "aab"
aab
regex "^[@]?[a-b][a-b]+$" "aba"
aba
regex "^[@]?[a-b][a-b]+$" "abb"
abb
regex "^[@]?[a-b][a-b]+$" "baa"
baa
regex "^[@]?[a-b][a-b]+$" "bab"
bab
regex "^[@]?[a-b][a-b]+$" "bba"
bba
regex "^[@]?[a-b][a-b]+$" "bbb"
bbb
regex "^[@]?[a-b][a-b]+$" "@aaa"
@aaa
regex "^[@]?[a-b][a-b]+$" "@aab"
@aab
regex "^[@]?[a-b][a-b]+$" "@aba"
@aba
regex "^[@]?[a-b][a-b]+$" "@abb"
@abb
regex "^[@]?[a-b][a-b]+$" "@baa"
@baa
regex "^[@]?[a-b][a-b]+$" "@bab"
@bab
regex "^[@]?[a-b][a-b]+$" "@bba"
@bba
regex "^[@]?[a-b][a-b]+$" "@bbb"
@bbb
regex "^[@]?[a-b][a-b]+$" "@aa@"
regex "^[@]?[a-b][a-b]+$" "@aa@"
regex "^[@]?[a-b][a-b]+$" "@ab@"
regex "^[@]?[a-b][a-b]+$" "@ab@"
regex "^[@]?[a-b][a-b]+$" "@ba@"
regex "^[@]?[a-b][a-b]+$" "@ba@"
regex "^[@]?[a-b][a-b]+$" "@bb@"
regex "^[@]?[a-b][a-b]+$" "@bb@"
regex "abc(def)?ghi" abcghi
regex "abc(def)?ghi" abcdefghi
def
regex "abc(def)?ghi" abcghijkl
regex -refs "abc(def)?ghi" abcghijkl
regex -input "abc(def)?ghi" abcghijkl
abcghijkl
regex -matched "abc(def)?ghi" abcghijkl
abcghi
regex "bc\\\.(.*)\\\." bc.abc123def.99.blk
abc123def
regex "bc\\\.(.*)\\\." bc.abc123def.zenith
abc123def
regex "^([a-z]{1}[a-z0-9]{0,8}[a-z]{1})" abc123def
abc
regex "([a-z]{1}[a-z0-9]{0,8}[a-z]{1})$" abc123def
def
regex "^([a-z]{1}[a-z0-9]{0,8}[a-z]{1})$" abc123def
abc123def
regex -matched "([a-b]*[0-9]{3,5}[a-z]{1})$" abcdef1234g
234g
regex -matched "([a-f]+[0-9]{3,5}[a-z]{1})$" abcdef1234g
f1234g
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" abc
abc
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" a-c
a-c
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" -b-
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" ---
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" a--
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" --c
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" abcd
abcd
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" -bcd
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" a-cd
a-cd
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" ab-d
ab-d
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" abc-
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" ab--
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" --cd
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" abcde
abcde
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" a-c-e
a-c-e
regex -chain "^[a-z][-a-z0-9]{2,29}$&&.*[^-]$&!^.*--.*$" a---e
regex "([a-z]+)" abc-def
abc
regex "([a-z]+)([-_.][a-z]+)" abc-def
abc-def
regex "([a-z]+)([-_.][a-z]+)" abc_def
abc_def
regex "([a-z]+)([-_.][a-z]+)" abc.def
abc.def
regex "([a-z]+)([-_.][a-z]+)" abc--def
regex "([a-z]+)([-_.][a-z]+)" abc__def
regex "([a-z]+)([-_.][a-z]+)" abc..def
regex "([a-z]+)([-_.][a-z]+)" abc-_def
regex "([a-z]+)([-_.][a-z]+)" abc-.def
regex "([a-z]+)([-_.][a-z]+)" abc_-def
regex "([a-z]+)([-_.][a-z]+)" abc_.def
regex "([a-z]+)([-_.][a-z]+)" abc.-def
regex "([a-z]+)([-_.][a-z]+)" abc._def
regex "([a-z]+)([-_.][a-z]+)([-_.][a-z]+)" abc-def-ghi
abc-def-ghi
regex "([a-z]+)([_.()][a-z]+)([_.()][a-z]+)" abc(def)ghi
abc(def)ghi
regex "([a-z]+)([_.()][a-z]+)([_.()][a-z]+)" ab(cdefg)hi
ab(cdefg)hi
regex "([a-z]+)([_.()][a-z]+)([_.()][a-z]+)" a(bcdefgh)i
a(bcdefgh)i
regex "([a-z]+)([_.()][a-z]+)([_.()][a-z]+)" (abcdefghi)
regex @peerchain_identity 012343210
012343210
regex @peerchain_identity abcdedbca
abcdedbca
regex @peerchain_identity abcd01234
abcd01234
regex @peerchain_identity abcdefg01
regex @peerchain_identity 0123456789
regex @peerchain_identity 1234567890
a0b1c2d3e4f5
A0B1C2D3E4F501
a0b1c2d3e4f50102
A0B1C2D3E4F50102
A0B1C2D3E4F5010203
a0b1c2d3e4f50102gg
soundex no
N000
soundex now
N000
soundex our
O600
soundex hour
H600
soundex know
K500
soundex ours
O620
soundex hours
H620
soundex nemonics
N552
soundex mnemonics
M555
soundex sycolagee
S242
soundex psychology
P224
soundex -skip no
N000
soundex -skip now
N000
soundex -skip hour
H600
soundex -skip know
N000
soundex -skip ours
O620
soundex -skip hours
H620
soundex -skip nemonics
N552
soundex -skip mnemonics
N552
soundex -skip sycolagee
S242
soundex -skip psychology
S242
session_variable test1 xxx
session_variable test2 yyy
session_variable test3 "y y"
session_variable -quoted test?
test1 xxx
test2 yyy
test3 "y y"
session_variable -p=-> test*
->test1 xxx
->test2 yyy
->test3 y y
session_variable "-p=-- " -quoted test*
-- test1 xxx
-- test2 yyy
-- test3 "y y"
session_rpc_unlock xxx
session_variable test?
test1 xxx
test2 yyy
test3 y y
session_rpc_password yyy
session_variable test?
Error: Session RPC access denied.
help *variable*

commands: *variable*
=========
session_variable|var [-p=<prefix>] [-s=<suffix>] [-keyed|-quoted|-sys_keyed] [-id=<session_id>|-num_found] <name_or_expr> [<[value]> [<[current]>]] (get/set a session variable or num matching sessions)

system_variable|variable [-p=<prefix>] [-s=<suffix>] [-quoted] <name_or_expr> [-has|{<[value]> [<[current]>] [<retries>]}] (get/has/set a system variable)
help !*variable*
session_variable
system_variable
session_rpc_unlock xxx
Error: Incorrect or invalid password.
session_variable test?
Error: Session RPC access denied.
session_rpc_unlock yyy
session_variable test?
test1 xxx
test2 yyy
test3 y y
session_variable test (okay)
Error: invalid response '(okay)' (could be confused with a protocol response)
session_variable test
session_variable test @increment
session_variable test
1
session_variable test @increment
session_variable test
2
session_variable test @increment
session_variable test
3
session_variable test @decrement
session_variable test
2
session_variable test @decrement
session_variable test
1
session_variable test @decrement
session_variable test
session_variable test xxx
session_variable test
xxx
session_variable test @null
session_variable test
session_variable test 111 ""
session_variable test 222 ""
session_variable test 333 ""
session_variable test
111
session_variable test 222 111
session_variable test 333 111
session_variable test
222
session_variable test 333 222
session_variable test
333
session_variable test "" 111
session_variable test
333
session_variable test "" 222
session_variable test
333
session_variable test "" 333
session_variable test
session_variable test_x 1
session_variable test_z 1
session_variable ?test_x
1
session_variable !test_x
session_variable ?test_y
session_variable !test_y
1
session_variable ?test_z
1
session_variable !test_z
session_variable test_x&test_y
session_variable test_x&test_z
1
session_variable test_y&test_z
session_variable test_x|test_y
1
session_variable test_x|test_z
1
session_variable test_y|test_z
1
session_variable @set aaa
session_variable @set aaa
aaa
session_variable @set bbb
session_variable @set bbb
bbb
session_variable @set ccc
session_variable @set ccc
ccc
session_variable @set aaa
aaa
session_variable @set bbb
bbb
session_variable @set ccc
ccc
session_variable @get aaa
session_variable @set
aaa
session_variable @get ccc
session_variable @set
ccc
session_variable @get abc
session_variable @set
bbb
session_variable @get xxx
session_variable @set
session_variable @set
aaa
bbb
ccc
session_variable @set ?a
0
session_variable @set ?aa
0
session_variable @set ?aaa
1
session_variable @set ?aaa,b
0
session_variable @set ?aaa,c
0
session_variable @set ?aaa,bb
0
session_variable @set ?aaa,cc
0
session_variable @set ?aaa,bbb
1
session_variable @set ?aaa,ccc
1
session_variable @set ?aaa,bbb,c
0
session_variable @set ?aaa,bbb,d
0
session_variable @set ?aaa,bbb,cc
0
session_variable @set ?aaa,bbb,dd
0
session_variable @set ?aaa,bbb,ccc
1
session_variable @set ?aaa,bbb,ddd
0
session_variable @deque @set
session_variable @deque
aaa
bbb
ccc
session_variable @deque @set
session_variable @deque
aaa
bbb
ccc
aaa
bbb
ccc
session_variable @deque "push_back yyy"
session_variable @deque "push_front xxx"
session_variable @deque
xxx
aaa
bbb
ccc
aaa
bbb
ccc
yyy
session_variable @deque pop_back
session_variable @deque pop_front
session_variable @deque
aaa
bbb
ccc
aaa
bbb
ccc
session_variable @deque "push_front eee"
session_variable @deque "push_front ddd"
session_variable @deque
ddd
eee
aaa
bbb
ccc
aaa
bbb
ccc
session_variable @set @deque
session_variable @set
aaa
bbb
ccc
ddd
eee
session_variable @set ""
session_variable @set aaa
session_variable @set abc
session_variable @set baa
session_variable @set bab
session_variable @set bac
session_variable @set bba
session_variable @set bbb
session_variable @set caa
session_variable @set cab
session_variable @set cac
session_variable @get a*
session_variable @set
aaa
abc
session_variable @get ba*
session_variable @set
baa
bab
bac
session_variable @get b?b
session_variable @set
bab
bbb
session_variable @set
aaa
abc
baa
bab
bac
bba
bbb
caa
cab
cac
session_variable @deque ""
session_variable @deque "take 1"
session_variable @deque "push_back aaa"
session_variable @deque "push_back bbb"
session_variable @deque "push_back ccc"
session_variable @deque "push_back ddd"
session_variable @deque "push_back eee"
session_variable @deque "push_back fff"
session_variable @deque "push_back ggg"
session_variable @deque "push_back hhh"
session_variable @deque
aaa
bbb
ccc
ddd
eee
fff
ggg
hhh
session_variable @deque "take 0"
session_variable @deque
aaa
bbb
ccc
ddd
eee
fff
ggg
hhh
session_variable @deque "take 2"
aaa
bbb
session_variable @deque
ccc
ddd
eee
fff
ggg
hhh
session_variable @deque "take -3"
ddd
eee
session_variable @deque
ccc
fff
ggg
hhh
session_variable @deque "take -2"
fff
ggg
session_variable @deque
ccc
hhh
session_variable @keyed_test:abc xxx
session_variable @keyed_test:def yyy
session_variable @keyed_test:ghi zzz
session_variable @keyed_test:abc
xxx
session_variable @keyed_test:def
yyy
session_variable @keyed_test:ghi
zzz
session_variable @keyed_test:abc 111
session_variable @keyed_test:def 222
session_variable @keyed_test:ghi 333
session_variable @keyed_test
abc 111
def 222
ghi 333
session_variable @keyed_test:abc
111
session_variable @keyed_test:def
222
session_variable @keyed_test:ghi
333
session_variable @keyed_test:abc ""
session_variable @keyed_test:abc
session_variable @keyed_test:def
222
session_variable @keyed_test:ghi
333
session_variable @keyed_test
def 222
ghi 333
session_variable @keyed_test:def ""
session_variable @keyed_test:abc
session_variable @keyed_test:def
session_variable @keyed_test:ghi
333
session_variable @keyed_test
ghi 333
session_variable @keyed_test ""
session_variable @keyed_test:abc
session_variable @keyed_test:def
session_variable @keyed_test:ghi
session_variable @queue_test abc
session_variable @queue_test def
session_variable @queue_test ghi
session_variable @queue_test
abc
session_variable @queue_test
def
session_variable @queue_test
ghi
session_variable @queue_test
args are "XXX"
arg $0 is "test_args.cin"
arg $1 is "XXX"
arg $2 is ""
arg $3 is ""
ARG0 is: "test_args.cin"
ARG1 is: "XXX"
ARG2 is: ""
ARG3 is: ""
args are "XXX YYY"
arg $0 is "test_args.cin"
arg $1 is "XXX"
arg $2 is "YYY"
arg $3 is ""
ARG0 is: "test_args.cin"
ARG1 is: "XXX"
ARG2 is: "YYY"
ARG3 is: ""
args are "XXX YYY ZZZ"
arg $0 is "test_args.cin"
arg $1 is "XXX"
arg $2 is "YYY"
arg $3 is "ZZZ"
ARG0 is: "test_args.cin"
ARG1 is: "XXX"
ARG2 is: "YYY"
ARG3 is: "ZZZ"
args are "XXX ZZZ"
arg $0 is "test_args.cin"
arg $1 is "XXX"
arg $2 is ""
arg $3 is "ZZZ"
ARG0 is: "test_args.cin"
ARG1 is: "XXX"
ARG2 is: ""
ARG3 is: "ZZZ"
args are "ZZZ"
arg $0 is "test_args.cin"
arg $1 is ""
arg $2 is ""
arg $3 is "ZZZ"
ARG0 is: "test_args.cin"
ARG1 is: ""
ARG2 is: ""
ARG3 is: "ZZZ"
Test $0...
args are "$1 $2 $3"
arg $0 is "test_args.cin"
arg $1 is "$1"
arg $2 is "$2"
arg $3 is "$3"
ARG0 is: "test_args.cin"
ARG1 is: "$1"
ARG2 is: "$2"
ARG3 is: "$3"
TEST=0
===> 0
found XXX0
TEST=1
is one
found XXX1
TEST=2
is two
found XXX2
TEST=3
is three
found XXX3
TEST=4
===> 4
found no XXXs
TEST=5
found all YYYs
TEST=6
not found YYY3
TEST=7
not found YYY2
TEST=8
not found YYY1
TEST=9
not found YYY0
TEST=10
000 < 0000
000 <= 0000
000 #= 0000
000 | 0000
000 & 0000
(000 and 0000 are != strings)
(000 and 0000 are == numerics)
TEST=11
0000 > 000
0000 >= 000
0000 #= 000
0000 | 000
0000 & 000
(0000 and 000 are != strings)
(0000 and 000 are == numerics)
TEST=12
0000 = 0000
0000 >= 0000
0000 #= 0000
0000 | 0000
0000 & 0000
(0000 and 0000 are == strings)
(0000 and 0000 are == numerics)
TEST=13
01 < 2
01 <= 2
01 #< 2
01 | 2
01 & 2
01 #| 2
01 #& 2
(01 and 2 are != strings)
(01 and 2 are != numerics)
TEST=13
02 < 1
02 <= 1
02 #> 1
02 | 1
02 & 1
02 #| 1
02 #& 1
(02 and 1 are != strings)
(02 and 1 are != numerics)
TEST=14
1 > 02
1 >= 02
1 #< 02
1 | 02
1 & 02
1 #| 02
1 #& 02
(1 and 02 are != strings)
(1 and 02 are != numerics)
TEST=14
2 > 01
2 >= 01
2 #> 01
2 | 01
2 & 01
2 #| 01
2 #& 01
(2 and 01 are != strings)
(2 and 01 are != numerics)
TEST=15
01 < 02
01 <= 02
01 #< 02
01 | 02
01 & 02
01 #| 02
01 #& 02
(01 and 02 are != strings)
(01 and 02 are != numerics)
TEST=15
02 > 01
02 >= 01
02 #> 01
02 | 01
02 & 01
02 #| 01
02 #& 01
(02 and 01 are != strings)
(02 and 01 are != numerics)
TEST=16
null = null
null >= null
null #= null
(null and null are == strings)
(null and null are == numerics)
utc_from_local UTC "2012-11-11 21:02"
2012-11-11 21:02
utc_to_local AEST "2013-10-05 15:00"
2013-10-06 01:00 AEST
utc_to_local AEST* "2013-10-05 15:00"
2013-10-06 01:00 AEST
utc_from_local AEST "2013-10-06 01:00"
2013-10-05 15:00
utc_from_local AEDT "2013-10-06 02:59"
Error: invalid DST '2013-10-06 02:59' for UTC conversion
utc_from_local AEDT "2013-10-06 03:00"
2013-10-05 16:00
utc_to_local AEST "2013-10-06 16:00"
2013-10-07 02:00 AEST
utc_to_local AEST* "2013-10-06 16:00"
2013-10-07 03:00 AEDT
utc_from_local AEST "2013-10-07 03:00"
2013-10-06 17:00
utc_from_local AEDT "2013-10-07 03:00"
2013-10-06 16:00
utc_to_local GMT "2014-03-30 01:00"
2014-03-30 01:00 GMT
utc_to_local GMT* "2014-03-30 01:00"
2014-03-30 02:00 BSST
utc_from_local BSST "2014-03-30 01:59"
Error: invalid DST '2014-03-30 01:59' for UTC conversion
utc_from_local BSST "2014-03-30 02:00"
2014-03-30 01:00
utc_to_local AEST "2014-04-05 15:00"
2014-04-06 01:00 AEST
utc_to_local AEST* "2014-04-05 15:00"
2014-04-06 02:00 AEDT
utc_from_local AEST "2014-04-06 02:00"
2014-04-05 16:00
utc_from_local AEDT "2014-04-06 01:59"
2014-04-05 14:59
utc_from_local AEDT "2014-04-06 02:00"
Error: invalid DST '2014-04-06 02:00' for UTC conversion
utc_to_local AEST "2014-04-05 16:00"
2014-04-06 02:00 AEST
utc_to_local AEST* "2014-04-05 16:00"
2014-04-06 02:00 AEST
utc_to_local GMT "2014-10-25 11:59"
2014-10-25 11:59 GMT
utc_to_local GMT* "2014-10-25 11:59"
2014-10-25 12:59 BSST
utc_from_local BSST "2014-10-25 12:59"
2014-10-25 11:59
utc_from_local BSST "2014-10-26 01:00"
Error: invalid DST '2014-10-26 01:00' for UTC conversion
utc_from_unix_time 0
1970-01-01 00:00:00
utc_to_unix_time "1970-01-01 00:00:00"
0
utc_from_unix_time 631152000
1990-01-01 00:00:00
utc_to_unix_time "1990-01-01 00:00:00"
631152000
utc_from_unix_time 946684800
2000-01-01 00:00:00
utc_to_unix_time "2000-01-01 00:00:00"
946684800
utc_from_unix_time 1000000000
2001-09-09 01:46:40
utc_to_unix_time "2001-09-09 01:46:40"
1000000000
utc_from_unix_time 1320195610
2011-11-02 01:00:10
utc_to_unix_time "2011-11-02 01:00:10"
1320195610
LIST_ITEMS is: ddd,ccc,bbb,aaa
TEST_ITEMS is: 
TEST_ALL_IN is: 
TEST_NOT_IN is: 
TEST_ITEMS is: aaa
TEST_ALL_IN is: aaa
TEST_NOT_IN is: 
TEST_ITEMS is: xxx,aaa
TEST_ALL_IN is: aaa
TEST_NOT_IN is: xxx
TEST_ITEMS is: aaa,ddd
TEST_ALL_IN is: aaa,ddd
TEST_NOT_IN is: 
TEST_ITEMS is: aaa,xxx,ddd
TEST_ALL_IN is: aaa,ddd
TEST_NOT_IN is: xxx
TEST_ITEMS is: www,xxx,yyy,zzz
TEST_ALL_IN is: 
TEST_NOT_IN is: www,xxx,yyy,zzz
TEST_ITEMS is: aaa,ddd,yyy,xxx
TEST_ALL_IN is: aaa,ddd
TEST_NOT_IN is: yyy,xxx
TEST_ITEMS is: xxx,ddd,yyy,aaa
TEST_ALL_IN is: ddd,aaa
TEST_NOT_IN is: xxx,yyy
TEST_ITEMS is: ddd,ccc,bbb,aaa
TEST_ALL_IN is: ddd,ccc,bbb,aaa
TEST_NOT_IN is: 
TEST_ITEMS is: aaa,bbb,ccc,ddd,xxx
TEST_ALL_IN is: aaa,bbb,ccc,ddd
TEST_NOT_IN is: xxx
