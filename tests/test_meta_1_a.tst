storage_init ciyam
session_variable @dump_minimal 1
storage_bulk_start read
storage_bulk_start read
Error: storage is already bulk locked for read by this session
storage_bulk_start write
Error: storage is already bulk locked for read by this session
storage_bulk_finish
storage_bulk_start write
storage_bulk_start write
Error: storage is already bulk locked for write by this session
storage_bulk_start read
Error: storage is already bulk locked for write by this session
storage_bulk_finish
storage_lock_create view test
1
storage_lock_create view test
2
storage_lock_create view test
3
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            view      
storage_lock_modify 2 review
storage_lock_modify 3 review
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            review    
3        test:                                                            review    
storage_lock_modify 3 obtain
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            review    
3        test:                                                            obtain    
storage_lock_modify 2 obtain
Error: unable to transform lock due to locking conflict
storage_lock_modify 3 update
Error: unable to transform lock due to locking conflict
storage_lock_modify 2 view
storage_lock_modify 3 update
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            update    
storage_lock_modify 2 review
Error: unable to transform lock due to locking conflict
storage_lock_modify 3 obtain
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            obtain    
storage_lock_modify 2 review
storage_lock_modify 3 destroy
Error: unable to transform lock due to locking conflict
storage_lock_modify 2 view
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            obtain    
storage_lock_modify 3 destroy
storage_lock_modify 2 review
Error: unable to transform lock due to locking conflict
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            destroy   
storage_lock_modify 3 obtain
storage_lock_create review test abc
4
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            obtain    
4        test:abc                                                         review    
storage_lock_modify 3 update
Error: unable to transform lock due to locking conflict
storage_lock_modify 4 view
storage_lock_modify 3 update
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            update    
4        test:abc                                                         view      
storage_lock_modify 4 review
Error: unable to transform lock due to locking conflict
storage_lock_create review test def
Error: unable to obtain lock due to locking conflict
storage_lock_modify 3 obtain
storage_lock_create review test def
5
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            obtain    
4        test:abc                                                         view      
5        test:def                                                         review    
storage_lock_modify 4 review
storage_lock_modify 4 update
Error: unable to transform lock due to locking conflict
storage_lock_modify 3 view
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            view      
4        test:abc                                                         review    
5        test:def                                                         review    
storage_lock_modify 4 update
storage_lock_modify 5 update
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            view      
4        test:abc                                                         update    
5        test:def                                                         update    
storage_lock_modify 3 obtain
Error: unable to transform lock due to locking conflict
storage_lock_modify 4 review
storage_lock_modify 3 obtain
Error: unable to transform lock due to locking conflict
storage_lock_modify 5 review
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            view      
4        test:abc                                                         review    
5        test:def                                                         review    
storage_lock_modify 3 obtain
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            obtain    
4        test:abc                                                         review    
5        test:def                                                         review    
storage_lock_modify 3 update
Error: unable to transform lock due to locking conflict
storage_lock_remove 5
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            obtain    
4        test:abc                                                         review    
storage_lock_modify 3 update
Error: unable to transform lock due to locking conflict
storage_lock_remove 4
storage_lock_modify 3 update
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            view      
3        test:                                                            update    
storage_lock_modify 2 update
Error: unable to transform lock due to locking conflict
storage_lock_remove 3
storage_lock_modify 2 update
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            view      
2        test:                                                            update    
storage_lock_modify 1 obtain
Error: unable to transform lock due to locking conflict
storage_lock_modify 2 review
storage_lock_modify 1 obtain
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
1        test:                                                            obtain    
2        test:                                                            review    
storage_lock_remove 1
storage_lock_modify 2 destroy
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
2        test:                                                            destroy   
storage_lock_modify 2 create
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
2        test:                                                            create    
storage_lock_create link test
Error: unable to obtain lock due to locking conflict
storage_lock_modify 2 destroy
storage_lock_create link test
Error: unable to obtain lock due to locking conflict
storage_lock_modify 2 update
storage_lock_create link test
6
storage_lock_create link test
7
storage_lock_modify 2 destroy
Error: unable to transform lock due to locking conflict
storage_lock_remove 7
storage_lock_modify 2 destroy
Error: unable to transform lock due to locking conflict
storage_lock_remove 6
storage_lock_modify 2 destroy
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
2        test:                                                            destroy   
storage_lock_modify 2 view
storage_dump_locks
handle   key (class_id:instance)                                          type
-------- ---------------------------------------------------------------- ----------
2        test:                                                            view      
storage_lock_remove 2
storage_variable >test1 aaa
storage_variable test2 bbb
storage_variable >test3 ccc
storage_variable test4 ddd
storage_variable >test5 eee
storage_variable >
test1 aaa
test3 ccc
test5 eee
storage_variable <
storage_variable test1 xxx
storage_variable >
test1 aaa
test3 ccc
test5 eee
storage_variable <
test1 aaa
storage_variable test3 yyy
storage_variable >
test1 aaa
test3 ccc
test5 eee
storage_variable <
test1 aaa
test3 ccc
storage_variable test5 zzz
storage_variable >
test1 aaa
test3 ccc
test5 eee
storage_variable <
test1 aaa
test3 ccc
test5 eee
storage_variable >test?
test1 xxx
test3 yyy
test5 zzz
storage_variable >
test1 xxx
test3 yyy
test5 zzz
storage_variable <
storage_variable *
test1 xxx
test2 bbb
test3 yyy
test4 ddd
test5 zzz
storage_variable test1 aaa
storage_variable test3 ccc
storage_variable test5 eee
storage_variable *
test1 aaa
test2 bbb
test3 ccc
test4 ddd
test5 eee
storage_variable <
test1 xxx
test3 yyy
test5 zzz
storage_variable >test?
test1 aaa
test3 ccc
test5 eee
storage_variable >
test1 aaa
test3 ccc
test5 eee
storage_variable <
storage_variable *
test1 aaa
test2 bbb
test3 ccc
test4 ddd
test5 eee
session_variable @attached_file_path .
object_create 100 100100
1
object_op_update 1 guest
object_execute 1 get Workgroup
guests
object_execute 1 set "Workgroup crap"
Error: Workgroup record 'crap' was not found.
object_execute 1 set "Workgroup ?crap"
okay
object_execute 1 get Workgroup
guests
object_op_cancel 1
object_destroy 1
pf Meta Enum_Item "" Label,Enum.Name,Enum.Id
[guests_primitive00001 =1.0 259 100:104100] string,primitive,E000
[guests_primitive00002 =1.0 259 100:104100] datetime,primitive,E000
[guests_primitive00003 =1.0 259 100:104100] date,primitive,E000
[guests_primitive00004 =1.0 259 100:104100] time,primitive,E000
[guests_primitive00005 =1.0 259 100:104100] numeric,primitive,E000
[guests_primitive00006 =1.0 259 100:104100] int,primitive,E000
[guests_primitive00007 =1.0 259 100:104100] bool,primitive,E000
[primitive00001 =1.0 259 100:104100] string,primitive,E000
[primitive00002 =1.0 259 100:104100] datetime,primitive,E000
[primitive00003 =1.0 259 100:104100] date,primitive,E000
[primitive00004 =1.0 259 100:104100] time,primitive,E000
[primitive00005 =1.0 259 100:104100] numeric,primitive,E000
[primitive00006 =1.0 259 100:104100] int,primitive,E000
[primitive00007 =1.0 259 100:104100] bool,primitive,E000
pf Meta Enum_Item "" Label,@order,@level,Enum,Enum.Name,Enum.@group,@owner
[guests_primitive00001 =1.0 259 100:104100] string,guests_primitive00001,,guests_primitive,primitive,guests,
[guests_primitive00002 =1.0 259 100:104100] datetime,guests_primitive00002,,guests_primitive,primitive,guests,
[guests_primitive00003 =1.0 259 100:104100] date,guests_primitive00003,,guests_primitive,primitive,guests,
[guests_primitive00004 =1.0 259 100:104100] time,guests_primitive00004,,guests_primitive,primitive,guests,
[guests_primitive00005 =1.0 259 100:104100] numeric,guests_primitive00005,,guests_primitive,primitive,guests,
[guests_primitive00006 =1.0 259 100:104100] int,guests_primitive00006,,guests_primitive,primitive,guests,
[guests_primitive00007 =1.0 259 100:104100] bool,guests_primitive00007,,guests_primitive,primitive,guests,
[primitive00001 =1.0 259 100:104100] string,primitive00001,,primitive,primitive,,
[primitive00002 =1.0 259 100:104100] datetime,primitive00002,,primitive,primitive,,
[primitive00003 =1.0 259 100:104100] date,primitive00003,,primitive,primitive,,
[primitive00004 =1.0 259 100:104100] time,primitive00004,,primitive,primitive,,
[primitive00005 =1.0 259 100:104100] numeric,primitive00005,,primitive,primitive,,
[primitive00006 =1.0 259 100:104100] int,primitive00006,,primitive,primitive,,
[primitive00007 =1.0 259 100:104100] bool,primitive00007,,primitive,primitive,,
pc guest 20120102 100 105100 guest_model "105101=Sample,300500=guests,105102=0.1,105103=2012,105104=M001,105112=0,105118=0"
guest_model
pf 100 105100 guest_model "105101,105102,105103,105104,105105,105106,105107,105108,105109,105110,105111,105112,105113,105114,105118"
[guest_model =1.0 768 100:105100] Sample,0.1,2012,M001,M001C100,M001S1000,M001L100,M001V100,,,,2,0,,0
pc guest 20120102 100 136100 guest_standard "136101=Standard,136107=Standard,302810=Standard,302800=guest_model"
guest_standard
pe guest 20120102 100 136100 "-v=@async=false,@message=Installing Standard Package..." guest_standard =1.0 -136410
pc guest 20120102 100 136100 guest_user "136101=User,136107=User,302810=User,302800=guest_model"
guest_user
pe guest 20120102 100 136100 "-v=@async=false,@message=Installing User Package..." guest_user =1.0 -136410
pf 100 106100 "106104 " 106101,106102,106104 -min
System_Information,System_Information,M001C100
User,User,M001C200
Peer_Node,Peer_Nodes,M001C201
Peer_Node_Item,Peer_Node_Items,M001C202
Peer_Node_User,Peer_Node_User,M001C203
Peer_Node_Data,Peer_Node_Data,M001C204
Contact,Contacts,M001C205
Contact_Group_Member,Contact_Group_Members,M001C206
Core_Peer,Core_Peers,M001C207
pf 100 107100 "107110 " 107101,107110 -min
Name,M001C100F100
Not_Backup_Prepare_Or_Restore,M001C100F101
Not_Executing_Procedure,M001C100F102
Prepare_Backup_Needed,M001C100F103
Prepare_in_Progress,M001C100F104
Preparing_Or_Completing,M001C100F105
Variable_Expression,M001C100F106
Expression_Results,M001C100F107
Restore_In_Progress,M001C100F108
Restore_Needed,M001C100F109
Secure_Identity,M001C100F110
Status,M001C100F111
Status_,M001C100F112
Raw_Sync_Status,M001C100F113
System_Checksum,M001C100F114
Complete_Restore_Needed,M001C100F115
Raw_Sync_Status_Has_Ellipsis,M001C100F116
Sync_Status,M001C100F117
Vendor,M001C100F118
Version,M001C100F119
Identity,M001C100F120
Message,M001C100F121
Actions,M001C100F122
Backup,M001C100F123
Backup_Details,M001C100F124
Backup_File_Name,M001C100F125
Backup_In_Progress,M001C100F126
Backup_Needed,M001C100F127
Backup_Prepare_Or_Restore,M001C100F128
Blockchain_Backup_Height,M001C100F129
Blockchain_Hashes,M001C100F130
Can_Create_Unlock_Key,M001C100F131
Check_Is_Connected,M001C100F132
Check_Is_Connecting,M001C100F133
Check_Is_Waiting,M001C100F134
Check_Preparing_Backup,M001C100F135
Check_Preparing_Restore,M001C100F136
Check_Is_Disconnecting,M001C100F137
Dummy_0,M001C100F138
Dummy_1,M001C100F139
Dummy_Asterisk,M001C100F140
Dummy_Connected,M001C100F141
Dummy_Connecting,M001C100F142
Dummy_Disconnecting,M001C100F143
Dummy_Hash,M001C100F144
Dummy_Preparing_Backup,M001C100F145
Dummy_Completing_Restore,M001C100F146
Dummy_Tilda,M001C100F147
Dummy_Waiting,M001C100F148
Ellipsis,M001C100F149
Error,M001C100F150
Executing_Procedure,M001C100F151
Exists,M001C100F152
Hash_Prefixed_Identity,M001C100F153
Initial_Backup_Hash,M001C100F154
Initial_Hub_Hash,M001C100F155
Initial_Shared_Hash,M001C100F156
Tilda_Prefixed_Identity,M001C100F157
Dummy_Self,M001C200F100
Name,M001C200F101
Username,M001C200F102
User_Password_Change,M001C200F103
Actions,M001C200F104
Active,M001C200F105
Change_Password_Time,M001C200F106
Storage,M001C200F107
Submit_File_Prefix,M001C200F108
Submit_File_Suffix,M001C200F109
Unique,M001C200F110
Unix_Time_Stamp,M001C200F111
User_Hash,M001C200F112
Password,M001C200F113
Password_Change_After,M001C200F114
Password_Hash,M001C200F115
PIN,M001C200F116
Class_Id,M001C200F117
Created_On,M001C200F118
Global_User_Name,M001C200F119
Handle,M001C200F120
Dummy_0,M001C200F121
Dummy_1,M001C200F122
Dummy_Bool_1,M001C200F123
Email,M001C200F124
Email_Failure,M001C200F125
Email_Address,M001C200F126
Has_Changed_Handle,M001C200F127
Has_Global_User,M001C200F128
Has_Password,M001C200F129
Hide_Email_Address,M001C200F130
Is_In_Restore,M001C200F131
Initial_Or_For_Peer,M001C200F132
Is_For_Peer,M001C200F133
Is_Peer_Uid,M001C200F134
Normal_And_Using_Global_User,M001C200F135
Not_Is_In_Restore,M001C200F136
Not_Initial_Or_For_Peer,M001C200F137
Ntfy_Topic_Name,M001C200F138
Unix_Now,M001C200F139
Permissions,M001C200F140
Reset_Password,M001C200F141
Rescue_Password,M001C200F142
Is_Self_Or_Admin,M001C200F143
Key,M001C200F144
Must_Change_Password,M001C200F145
Using_Global_User,M001C200F146
No_Email,M001C200F147
Read_Access_Only,M001C200F148
Primary_External_Contact,M001C201F100
Primary_External_User,M001C201F101
Current_User,M001C201F102
Owner,M001C201F103
Actions,M001C201F104
Active,M001C201F105
Active_And_New,M001C201F106
Active_And_Not_Activated,M001C201F107
Active_And_Not_New,M001C201F108
Active_And_Verified,M001C201F109
Active_Not_New_And_Ext_Contact,M001C201F110
Alias,M001C201F111
Alias_And_Identity,M001C201F112
Backup_Identity,M001C201F113
Channel_Information,M001C201F114
Closed,M001C201F115
Owner_Active_And_New,M001C201F116
Owner_Active_And_Received,M001C201F117
Owner_Active_Not_Received,M001C201F118
Owner_And_Verified_Checksum,M001C201F119
Owner_Is_Current_User,M001C201F120
Owner_Key,M001C201F121
Owner_Needs_To_Check_Peer,M001C201F122
Peer_Information,M001C201F123
Peer_Node_Files_Area,M001C201F124
Peer_Node_Items,M001C201F125
Closing,M001C201F126
Identity,M001C201F127
Marked,M001C201F128
Not_Connecting,M001C201F129
Not_Dummy_Domain,M001C201F130
Not_Dummy_Owner_Active_And_New,M001C201F131
Null,M001C201F132
Opened,M001C201F133
Opened_Files,M001C201F134
Opened_User_Name,M001C201F135
Opening,M001C201F136
Description,M001C201F137
Disconnecting,M001C201F138
Disconnecting_Chain_Id,M001C201F139
Dummy_1,M001C201F140
Dummy_Domain,M001C201F141
Dummy_Domain_Name,M001C201F142
Dummy_Int_1,M001C201F143
Dummy_tilda,M001C201F144
EC_Public_Key,M001C201F145
Dummy_Owner_Active_Not_Received,M001C201F146
Dummy_Owner_Active_Received,M001C201F147
Dummy_null,M001C201F148
Error,M001C201F149
Files_Approved,M001C201F150
Files_To_Submit,M001C201F151
Files_Waiting,M001C201F152
Unverified_Checksum,M001C201F153
Unverified_Checksum_And_Not_New,M001C201F154
User_Is_Primary_External,M001C201F155
Verified_Checksum,M001C201F156
Key,M001C201F157
Lock_Files_Pending,M001C201F158
Height_Fetched,M001C201F159
Height_Received,M001C201F160
Height_Submitted,M001C201F161
Host_And_Port_Info,M001C201F162
Files_Pending,M001C201F163
Files_Pending_Locked,M001C201F164
Files_Received,M001C201F165
Files_Reviewing,M001C201F166
Host_Name,M001C201F167
Hub_Identity,M001C201F168
Core_Peer_Type,M001C201F169
Port_Number,M001C201F170
Primary_External_Contact_Found,M001C201F171
Protocol_Handler,M001C201F172
QR_Code,M001C201F173
QR_Code_Scanned,M001C201F174
QR_Code_Text,M001C201F175
Receive_Chain_Id,M001C201F176
Receive_Error,M001C201F177
Receive_Checksum,M001C201F178
Receive_Initial_Block_Hash,M001C201F179
Receive_Syncing,M001C201F180
Shared_Identity,M001C201F181
Shared_Secret,M001C201F182
Status,M001C201F183
Status_,M001C201F184
Submit_Chain_Id,M001C201F185
Submit_Checksum,M001C201F186
Submit_Error,M001C201F187
Submit_File_Name,M001C201F188
Submit_File_Name_Exists,M001C201F189
Submit_File_Prefix,M001C201F190
Submit_File_Suffix,M001C201F191
Connect_Info_1,M001C201F192
Connect_Info_2,M001C201F193
Connect_Information,M001C201F194
Connected,M001C201F195
Connecting,M001C201F196
Connection_Busy,M001C201F197
Connected_Or_Busy,M001C201F198
Submit_Initial_Block_Hash,M001C201F199
Submit_Syncing,M001C201F200
Syncing,M001C201F201
Unlock_Files_Pending,M001C201F202
Current_User_Name,M001C201F203
Current_Username,M001C201F204
Demo_Blockchain,M001C201F205
Demo_Blockchain_0,M001C201F206
Demo_Blockchain_1,M001C201F207
Current_Uid,M001C201F208
Peer_Node,M001C202F100
Original_Name,M001C202F101
Submitting,M001C202F102
Item_Name,M001C202F103
Item_Size_Info,M001C202F104
Name_And_Size,M001C202F105
Opened_Directory,M001C202F106
Identity_Directory,M001C202F107
Identity_Path,M001C202F108
Ignoring,M001C202F109
A0,M001C202F110
A1,M001C202F111
A2,M001C202F112
Actions,M001C202F113
Change,M001C202F114
File,M001C202F115
Folder,M001C202F116
Peer_Node,M001C203F100
User,M001C203F101
Active,M001C203F102
Address,M001C203F103
Peer_Node_Alias,M001C203F104
Dummy_1,M001C203F105
External,M001C203F106
Identity,M001C203F107
Is_Not_Primary_External_User,M001C203F108
Is_Not_Primary_Peer_User,M001C203F109
Is_Primary_External_User,M001C203F110
Is_Primary_Peer_User,M001C203F111
Key,M001C203F112
Local,M001C203F113
Name,M001C203F114
Peer_Node_Identity,M001C203F115
Primary_External_User_Key,M001C203F116
Primary_Peer_User_Key,M001C203F117
Submit_File_Name,M001C203F118
Peer_Node,M001C204F100
Identity,M001C204F101
Identity_And_Type,M001C204F102
Identity_Null,M001C204F103
Included_Datachain,M001C204F104
Storage,M001C204F105
Actions,M001C204F106
Current_Uid,M001C204F107
Type,M001C204F108
Description,M001C204F109
Has_Data_Key_Variable,M001C204F110
Name,M001C204F111
Owner_Key,M001C204F112
Peer_Node_Not_Dummy,M001C204F113
Member,M001C205F100
Peer_Node,M001C205F101
Peer_Node_User,M001C205F102
Local_User,M001C205F103
Owner,M001C205F104
Active,M001C205F105
Address,M001C205F106
Creating_For_Local_User,M001C205F107
Creating_For_Peerchain_User,M001C205F108
Dummy_1,M001C205F109
Group,M001C205F110
Local,M001C205F111
Local_Identity,M001C205F112
Type,M001C205F113
Local_User_Name,M001C205F114
Member_Keys,M001C205F115
Members,M001C205F116
Group_Contact_Address,M001C205F117
Group_Contact_Key,M001C205F118
Group_Member_Keys,M001C205F119
Name,M001C205F120
Non_Group,M001C205F121
Identity,M001C205F122
Key,M001C205F123
Not_Local,M001C205F124
Peer_Node_Alias,M001C205F125
Peer_Node_Identity,M001C205F126
Peer_Node_User_Key,M001C205F127
Contact,M001C206F100
Group,M001C206F101
Actions,M001C207F100
Active,M001C207F101
Active_And_Verified,M001C207F102
Auto_Reconnect,M001C207F103
Auto_Reconnect_Off,M001C207F104
Auto_Reconnect_Secs,M001C207F105
Auto_Reconnect_Value,M001C207F106
Blockchain_Hashes,M001C207F107
Blockchain_Is_Fetching,M001C207F108
Blockchain_Is_Not_Fetching,M001C207F109
Chain_Id,M001C207F110
Checksum_Non_Null,M001C207F111
Checksum_Null,M001C207F112
Connecting,M001C207F113
Import_Needed,M001C207F114
Shared_Details,M001C207F115
Importing_For_Identity,M001C207F116
Inactive,M001C207F117
Description,M001C207F118
Dummy_0,M001C207F119
Dummy_1,M001C207F120
Dummy_Host_Name,M001C207F121
Error,M001C207F122
Export_In_Progress,M001C207F123
Export_Needed,M001C207F124
Exporting_For_Identity,M001C207F125
Fetching_And_Not_Reconnecting,M001C207F126
Host_And_Port_Info,M001C207F127
Lot_Number,M001C207F128
Initial_Backup_Hash,M001C207F129
Initial_Hub_Hash,M001C207F130
Initial_Shared_Hash,M001C207F131
Local_Checksum,M001C207F132
Use_Next_Lot,M001C207F133
Host_Name,M001C207F134
Identity,M001C207F135
Identity_For_Peer,M001C207F136
Identity_From_Peer,M001C207F137
Identity_And_Lot,M001C207F138
Core_Peer_Type,M001C207F139
Core_Peer_Type_Info,M001C207F140
Core_Peer_Type_Name,M001C207F141
Port_Number,M001C207F142
Private_Identity,M001C207F143
QR_Code,M001C207F144
QR_Code_Scanned,M001C207F145
QR_Code_Text,M001C207F146
Reconnect_Not_Pending,M001C207F147
Reconnect_Pending,M001C207F148
Remote_Checksum,M001C207F149
Remote_Hub_Checksum,M001C207F150
Remote_Identity,M001C207F151
Shared_Secret,M001C207F152
Shared_Secret_Hash,M001C207F153
Connection_Type,M001C207F154
Connection_Type_Name,M001C207F155
Status,M001C207F156
Status_,M001C207F157
Status_Name,M001C207F158
Sync_Status,M001C207F159
System_Secret,M001C207F160
Verified_Checksum,M001C207F161
Verified_Checksum_And_Auto_Off,M001C207F162
Waiting_For_Verification,M001C207F163
Will_Auto_Connect,M001C207F164
Unverified_Checksum,M001C207F165
Unverified_With_Checksum,M001C207F166
pf 100 103100 "103104 " 103101,103104 -min
primitive,E000
primitive,E000
Peer_Status,E100
System_Status,E101
Currency,E102
Day_Type,E103
Customary_Event,E104
Month,E105
Day_Of_Month,E106
Day_Number,E107
Day_Set,E108
Date_Cycle,E109
Day_Of_Week,E110
Minutes,E111
Occurrence,E112
Orientation,E113
Peer_Connection,E200
Core_Peer_Type,E201
Datachain_Type,E202
Peer_Node_Status,E203
Change_Password_Seconds,E204
Change_Type,E205
Contact_Type,E206
pf 100 102100 "102111 " 102101,102111 -min
string,T000
string,T000
datetime,T001
datetime,T001
date,T002
date,T002
time,T003
time,T003
numeric,T004
numeric,T004
int,T005
int,T005
bool,T006
bool,T006
foreign_key,T007
foreign_key,T007
bytes,T100
str001,T101
str002,T102
str003,T103
str004,T104
str005,T105
str010,T106
str015,T107
str020,T108
str025,T109
str030,T110
str040,T111
str050,T112
str060,T113
str080,T114
str100,T115
str125,T116
str150,T117
str200,T118
year,T119
duration,T120
filename,T121
0..10,T122
1..10,T123
0..100,T124
1..100,T125
0..1000,T126
1..1000,T127
0..10000,T128
1..10000,T129
0..100000,T130
1..100000,T131
std_date,T132
std_time,T133
std_datetime,T134
std_time_stamp,T135
std_numeric,T136
std_percentage,T137
std_money,T138
std_money_amount,T139
std_crypto,T140
std_crypto_amount,T141
