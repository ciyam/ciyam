Check usage of salted RPC password hash value.
@system_is_for_devt 1
Check repeated usage of salted RPC password hash value fails.
Error: Incorrect or invalid password.
Check usage of salted RPC password hash value for next second works.
@system_is_for_devt 1
Check usage of salted RPC password hash value for > one minute fails.
Error: Incorrect or invalid password.
Check usage of salted RPC password hash value prior ten seconds works.
@system_is_for_devt 1
Check repeated usage of salted RPC password hash value for prior ten seconds fails.
Error: Incorrect or invalid password.
Check usage of salted RPC password hash value for next prior second works.
@system_is_for_devt 1
Check usage of salted RPC password hash value for original time stamp used still fails.
Error: Incorrect or invalid password.
Use the 'password' bash script to generate the password hash and salted password hash file.
@system_is_for_devt 1
CIYAM 0.0.0 (NONE)
::1
CIYAM 0.0.0 (NONE){"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}127.0.0.1{"ip_addr":"::1"}{"ip_addr":"127.0.0.1"}::1
Error: Invalid format value 'xxxx'.
100000000
{"post_limit":"100000000"}{"post_limit":"100.0 MB"}testing...
{"data":"testing..."}X-Request-ID: unique-id
opt=value
testing...
{"data":"testing..."}
1d61b80f62329e91c240c021684641607e623ac0aff3da17271b3e279afa06ae  test.jpg
1d61b80f62329e91c240c021684641607e623ac0aff3da17271b3e279afa06ae
10a898cf6a78ae9d351613a1e8a9362304311c41b4b27e44b34c5c98dc6be405  test.png
10a898cf6a78ae9d351613a1e8a9362304311c41b4b27e44b34c5c98dc6be405
Error: Invalid device identity 'bad_device'.
[adm]@admin
Error: This web session is not valid (or has expired).
[adm]@admin
Error: invalid attempt to create unlock key for unencrypted identity
Reserve a new access token and suggest the username 'test-1'.
Prepare to activate the newly reserved access token.
88888 @none test-1
Attempt to use 'test_1' rather than 'test-1' username.
Error: Username must be 'test-1' for this account.
Activates the access token using the nominated 'test-1' username.
Error: This web session is not valid (or has expired).
quit
attach storage <name>
create message <room> [for=<name,>;]text=<text>
create storage-instance <id>/<cid> fv_pairs=<field=value[,...]>
delete device <ident>
delete message <room>
delete javascript
delete stylesheet
delete webcmdlist
delete user-keys
delete user-file <name_or_unix_time>
delete storage-instance <id>/<cid>/<key>
employ unlock-key <key>
retain javascript
retain stylesheet
retain webcmdlist
retain user-keys
review users
review devices
review messages <room> [[from=<unix_time>;]extra={NONE|PEEK|TIME|KEYID|ENTIRE|ENHANCED}]
review setting <name>
review storages
review javascript[s] [<name>]
review stylesheet[s] [<name>]
review webcmdlist[s] [<name>]
review user-keys
review user-files
review storage-modules [<id>/enums|lists|views[/<item_id>]]
review storage-strings <id>
review storage-instances <id>/<cid>[/<key>] [[key=<key>;][num=[-|+]<num>;][path=<path>;][query=<query>;][fields=<fields>]]
update user *** display=<hex_data>|password=<password>
update message <room> name=<name>|owner=<user>|posts={ANY|OWN|NONE|REACT}|closes=<unix_time>|expiry=<seconds>
update storage-instance <id>/<cid>/<key> fv_pairs=<field=value[,...]>|execute=<method_and_args>
Check for messages and attempt to create a non-special message and then create a new room.
IRC usage is not currently available.
admin #0000001 1/1 Admin
Normal messages for this room are disallowed.
0000003
Now check for messages as 'admin' and join the room created by 'test-1'.
0000000000000 admin #0000001 2/2 Admin
0000000000000 admin #0000002 0/0 General
test-1+1
test-1 : joined
test-1 : invite 0000003-NEW-ROOM-UUID-VALUE Testing
: joined
Now rename the new room to Updated and display the entrance information for the room.
[okay]
0000000000000 test-1 #0000003 3/3 Updated
Now will perform structured I/O queries for enums/lists and views after attaching to the Meta storage.
[okay]
id=575,name=enum_add_packages
id=906,name=enum_app_auto_days
id=905,name=enum_app_generate_type
id=900,name=enum_app_list_row_limit
id=903,name=enum_app_print_row_limit
id=902,name=enum_app_text_limit
id=901,name=enum_app_text_rows
id=904,name=enum_app_text_trunc_limit
id=907,name=enum_app_type
id=950,name=enum_archive_standard_size
id=570,name=enum_arg_type
id=580,name=enum_cascade_op
id=520,name=enum_class_extra
id=515,name=enum_class_type
id=511,name=enum_date_precision
id=801,name=enum_field_action_create_access_restriction
id=800,name=enum_field_action_create_type
id=802,name=enum_field_action_type
id=522,name=enum_field_alignment
id=530,name=enum_field_extra
id=600,name=enum_field_type
id=635,name=enum_font_size
id=514,name=enum_fraction_limit
id=505,name=enum_int_type
id=639,name=enum_label_source_child
id=688,name=enum_list_direction
id=687,name=enum_list_display_row_limit
id=698,name=enum_list_field_label_class
id=692,name=enum_list_field_label_source
id=691,name=enum_list_field_link_restrict
id=697,name=enum_list_field_link_type
id=696,name=enum_list_field_notes_truncation
id=695,name=enum_list_field_print_type
id=690,name=enum_list_field_restrict
id=694,name=enum_list_field_switch_type
id=693,name=enum_list_field_trigger_option
id=699,name=enum_list_field_view_parent_extra
id=682,name=enum_list_pdf_list_type
id=681,name=enum_list_print_restrict
id=680,name=enum_list_restrict
id=686,name=enum_list_search_opt_limit
id=685,name=enum_list_style
id=689,name=enum_list_text_match_highlight
id=850,name=enum_model_type
id=560,name=enum_modifier_affect_extra
id=540,name=enum_modifier_affect_scope
id=550,name=enum_modifier_affect_type
id=506,name=enum_numeric_type
id=638,name=enum_orientation
id=654,name=enum_pdf_font_type
id=960,name=enum_peerchain_peer_type
id=955,name=enum_peerchain_status
id=970,name=enum_persistence_type
id=500,name=enum_primitive
id=650,name=enum_procedure_arg_primitive
id=640,name=enum_procedure_arg_type
id=585,name=enum_relationship_extra
id=507,name=enum_round_type
id=610,name=enum_source_parent_type
id=620,name=enum_source_type
id=510,name=enum_string_domain
id=630,name=enum_test_field_type
id=512,name=enum_time_precision
id=535,name=enum_uom
id=655,name=enum_view_access_restrict
id=657,name=enum_view_change_restrict
id=661,name=enum_view_field_access_scope
id=662,name=enum_view_field_change_scope
id=664,name=enum_view_field_child_list_extra_option
id=678,name=enum_view_field_date_precision_option
id=674,name=enum_view_field_enum_at
id=679,name=enum_view_field_enum_option
id=676,name=enum_view_field_fk_trigger_behaviour
id=675,name=enum_view_field_fk_trigger_option
id=663,name=enum_view_field_link_restrict
id=677,name=enum_view_field_mandatory_option
id=670,name=enum_view_field_new_source
id=660,name=enum_view_field_restrict
id=672,name=enum_view_field_trigger_behaviour
id=673,name=enum_view_field_trigger_for_state
id=671,name=enum_view_field_trigger_option
id=658,name=enum_view_pdf_view_type
id=513,name=enum_zero_padding
id=602900,cid=127100,name=602900_name,class=Application
id=601620,cid=106100,name=601620_name,class=Class
id=601300,cid=103100,name=601300_name,class=Enum
id=601420,cid=104100,name=601420_name,class=Enum_Item
id=601720,cid=107100,name=601720_name,class=Field
id=601820,cid=108100,name=601820_name,class=Index
id=603210,cid=129100,name=603210_name,class=Initial_Record
id=603310,cid=130100,name=603310_name,class=Initial_Record_Value
id=602810,cid=122100,name=602810_name,class=List
id=602860,cid=124100,name=602860_name,class=List_Field
id=601500,cid=105100,name=601500_name,class=Model
id=601920,cid=109100,name=601920_name,class=Modifier
id=602020,cid=110100,name=602020_name,class=Modifier_Affect
id=602950,cid=126100,name=602950_name,class=Module
id=601520,cid=136100,name=601520_name,class=Package
id=601550,cid=137100,name=601550_name,class=Package_Option
id=602260,cid=116100,name=602260_name,class=Permission
id=602120,cid=111100,name=602120_name,class=Procedure
id=602220,cid=112100,name=602220_name,class=Procedure_Arg
id=602320,cid=113100,name=602320_name,class=Relationship
id=602321,cid=113100,name=602321_name,class=Relationship
id=602530,cid=115100,name=602530_name,class=Specification
id=602540,cid=115100,name=602540_name,class=Specification
id=602550,cid=115100,name=602550_name,class=Specification
id=602420,cid=114100,name=602420_name,class=Specification_Type
id=601220,cid=102100,name=601220_name,class=Type
id=601010,cid=100100,name=601010_name,class=User
id=602620,cid=118100,name=602620_name,class=View
id=602720,cid=120100,name=602720_name,class=View_Field
id=602910,cid=127100,name=602910_name,class=Application
id=601610,cid=106100,name=601610_name,class=Class
id=601310,cid=103100,name=601310_name,class=Enum
id=601410,cid=104100,name=601410_name,class=Enum_Item
id=601710,cid=107100,name=601710_name,class=Field
id=601810,cid=108100,name=601810_name,class=Index
id=603200,cid=129100,name=603200_name,class=Initial_Record
id=603300,cid=130100,name=603300_name,class=Initial_Record_Value
id=602800,cid=122100,name=602800_name,class=List
id=602850,cid=124100,name=602850_name,class=List_Field
id=601510,cid=105100,name=601510_name,class=Model
id=601910,cid=109100,name=601910_name,class=Modifier
id=602010,cid=110100,name=602010_name,class=Modifier_Affect
id=602960,cid=126100,name=602960_name,class=Module
id=601530,cid=136100,name=601530_name,class=Package
id=601560,cid=137100,name=601560_name,class=Package_Option
id=602250,cid=116100,name=602250_name,class=Permission
id=602100,cid=111100,name=602100_name,class=Procedure
id=602200,cid=112100,name=602200_name,class=Procedure_Arg
id=602300,cid=113100,name=602300_name,class=Relationship
id=602500,cid=115100,name=602500_name,class=Specification
id=603100,cid=128100,name=603100_name,class=Specification_Field_Action
id=602400,cid=114100,name=602400_name,class=Specification_Type
id=601210,cid=102100,name=601210_name,class=Type
id=602610,cid=118100,name=602610_name,class=View
id=602710,cid=120100,name=602710_name,class=View_Field
Session terminated.
Now will list all standard access tokens and then remove the previously activated new user access token.
88888 test-1?
[okay]
admin
Finally will perform admin structured I/O queries for enums/lists and views after attaching to the Meta storage.
quit
attach storage <name>
create user [secret|nominated=[[!]<pin>:][<username>]]
create message <room> [for=<name,>;]text=<text>
create storage-instance <id>/<cid> fv_pairs=<field=value[,...]>
create unlock-key [encrypted=<prefix>-<xor_hash>]
delete user <pin>
delete device <ident>
delete message <room>
delete javascript
delete stylesheet
delete webcmdlist
delete user-keys
delete user-file <name_or_unix_time>
delete storage-instance <id>/<cid>/<key>
employ unlock-key <key>
retain javascript
retain stylesheet
retain webcmdlist
retain user-keys
review logs [<name> [lines=10]]
review users [extra=DISPLAY]
review devices
review messages <room> [[from=<unix_time>;]extra={NONE|PEEK|TIME|KEYID|ENTIRE|ENHANCED}]
review setting[s] [<name>]
review storages
review javascript[s] [<name>]
review stylesheet[s] [<name>]
review webcmdlist[s] [<name>]
review user-keys
review user-files
review storage-modules [<id>/enums|lists|views[/<item_id>]]
review storage-strings <id>
review storage-instances <id>/<cid>[/<key>] [[key=<key>;][num=[-|+]<num>;][path=<path>;][query=<query>;][fields=<fields>]]
update user <pin> keys={REPLACE|RESTORE}|display=<hex_data>|password=<password>
update message <room> name=<name>|owner=<user>|posts={ANY|OWN|NONE|REACT}|closes=<unix_time>|expiry=<seconds>
update setting <name> value=<value>
update storage-instance <id>/<cid>/<key> fv_pairs=<field=value[,...]>|execute=<method_and_args>
100 Meta
Error: Unknonwn module id '99' for storage 'Meta'.
id=575,name=enum_add_packages
id=906,name=enum_app_auto_days
id=905,name=enum_app_generate_type
id=900,name=enum_app_list_row_limit
id=903,name=enum_app_print_row_limit
id=902,name=enum_app_text_limit
id=901,name=enum_app_text_rows
id=904,name=enum_app_text_trunc_limit
id=907,name=enum_app_type
id=950,name=enum_archive_standard_size
id=570,name=enum_arg_type
id=580,name=enum_cascade_op
id=520,name=enum_class_extra
id=515,name=enum_class_type
id=511,name=enum_date_precision
id=801,name=enum_field_action_create_access_restriction
id=800,name=enum_field_action_create_type
id=802,name=enum_field_action_type
id=522,name=enum_field_alignment
id=530,name=enum_field_extra
id=600,name=enum_field_type
id=635,name=enum_font_size
id=514,name=enum_fraction_limit
id=505,name=enum_int_type
id=639,name=enum_label_source_child
id=688,name=enum_list_direction
id=687,name=enum_list_display_row_limit
id=698,name=enum_list_field_label_class
id=692,name=enum_list_field_label_source
id=691,name=enum_list_field_link_restrict
id=697,name=enum_list_field_link_type
id=696,name=enum_list_field_notes_truncation
id=695,name=enum_list_field_print_type
id=690,name=enum_list_field_restrict
id=694,name=enum_list_field_switch_type
id=693,name=enum_list_field_trigger_option
id=699,name=enum_list_field_view_parent_extra
id=682,name=enum_list_pdf_list_type
id=681,name=enum_list_print_restrict
id=680,name=enum_list_restrict
id=686,name=enum_list_search_opt_limit
id=685,name=enum_list_style
id=689,name=enum_list_text_match_highlight
id=850,name=enum_model_type
id=560,name=enum_modifier_affect_extra
id=540,name=enum_modifier_affect_scope
id=550,name=enum_modifier_affect_type
id=506,name=enum_numeric_type
id=638,name=enum_orientation
id=654,name=enum_pdf_font_type
id=960,name=enum_peerchain_peer_type
id=955,name=enum_peerchain_status
id=970,name=enum_persistence_type
id=500,name=enum_primitive
id=650,name=enum_procedure_arg_primitive
id=640,name=enum_procedure_arg_type
id=585,name=enum_relationship_extra
id=507,name=enum_round_type
id=610,name=enum_source_parent_type
id=620,name=enum_source_type
id=510,name=enum_string_domain
id=630,name=enum_test_field_type
id=512,name=enum_time_precision
id=535,name=enum_uom
id=655,name=enum_view_access_restrict
id=657,name=enum_view_change_restrict
id=661,name=enum_view_field_access_scope
id=662,name=enum_view_field_change_scope
id=664,name=enum_view_field_child_list_extra_option
id=678,name=enum_view_field_date_precision_option
id=674,name=enum_view_field_enum_at
id=679,name=enum_view_field_enum_option
id=676,name=enum_view_field_fk_trigger_behaviour
id=675,name=enum_view_field_fk_trigger_option
id=663,name=enum_view_field_link_restrict
id=677,name=enum_view_field_mandatory_option
id=670,name=enum_view_field_new_source
id=660,name=enum_view_field_restrict
id=672,name=enum_view_field_trigger_behaviour
id=673,name=enum_view_field_trigger_for_state
id=671,name=enum_view_field_trigger_option
id=658,name=enum_view_pdf_view_type
id=513,name=enum_zero_padding
<id>575
<name>enum_add_packages
<values/>
 <value/>
  <data>0
  <name>enum_add_packages_none
 </value>
 <value/>
  <data>1
  <name>enum_add_packages_standard
 </value>
 <value/>
  <data>2
  <name>enum_add_packages_standard_user
 </value>
 <value/>
  <data>3
  <name>enum_add_packages_standard_user_group
 </value>
</values>

id=602900,cid=127100,name=602900_name,class=Application
id=601620,cid=106100,name=601620_name,class=Class
id=601300,cid=103100,name=601300_name,class=Enum
id=601420,cid=104100,name=601420_name,class=Enum_Item
id=601720,cid=107100,name=601720_name,class=Field
id=603800,cid=139100,name=603800_name,class=Global_Archive
id=603900,cid=140100,name=603900_name,class=Global_Blacklist_Entry
id=603960,cid=145100,name=603960_name,class=Global_Peerchain_Entry
id=603980,cid=150100,name=603980_name,class=Global_Repository_Entry
id=601820,cid=108100,name=601820_name,class=Index
id=603210,cid=129100,name=603210_name,class=Initial_Record
id=603310,cid=130100,name=603310_name,class=Initial_Record_Value
id=602810,cid=122100,name=602810_name,class=List
id=602860,cid=124100,name=602860_name,class=List_Field
id=601500,cid=105100,name=601500_name,class=Model
id=601920,cid=109100,name=601920_name,class=Modifier
id=602020,cid=110100,name=602020_name,class=Modifier_Affect
id=602950,cid=126100,name=602950_name,class=Module
id=601520,cid=136100,name=601520_name,class=Package
id=601550,cid=137100,name=601550_name,class=Package_Option
id=603500,cid=135100,name=603500_name,class=Package_Type
id=602260,cid=116100,name=602260_name,class=Permission
id=602120,cid=111100,name=602120_name,class=Procedure
id=602220,cid=112100,name=602220_name,class=Procedure_Arg
id=602320,cid=113100,name=602320_name,class=Relationship
id=602321,cid=113100,name=602321_name,class=Relationship
id=602530,cid=115100,name=602530_name,class=Specification
id=602540,cid=115100,name=602540_name,class=Specification
id=602550,cid=115100,name=602550_name,class=Specification
id=602410,cid=114100,name=602410_name,class=Specification_Type
id=602420,cid=114100,name=602420_name,class=Specification_Type
id=601220,cid=102100,name=601220_name,class=Type
id=601000,cid=100100,name=601000_name,class=User
id=601010,cid=100100,name=601010_name,class=User
id=602620,cid=118100,name=602620_name,class=View
id=602720,cid=120100,name=602720_name,class=View_Field
id=601100,cid=101100,name=601100_name,class=Workgroup
<id>601010
<cid>100100
<name>601010_name
<type>child
<extra>no_erase
<actions>
<modifiers>
<view>601020
<class>User
<bclass>
<order>forward
<pclass>101100
<pfield>300100
<pfldnm>Workgroup
<module>Meta
<columns/>
 <column/>
  <name>field_user_username
  <field>100101
  <ftype>string
  <extra>hpassword_salt+max_size=30
  <modifiers>
  <unique>true
  <indexed>true
 </column>
 <column/>
  <name>field_user_description
  <field>100104
  <ftype>string
  <extra>max_size=100
  <modifiers>
  <unique>false
  <indexed>true
 </column>
 <column/>
  <name>field_user_active
  <field>100102
  <ftype>bool
  <extra>
  <modifiers>
  <unique>false
  <indexed>false
 </column>
</columns>
<parents/>
</parents>
<restricts/>
 <restrict/>
  <name>field_user_active
  <field>100102
  <ftype>bool
  <extra>
  <mandatory>true
  <operations>checked:1
 </restrict>
</restricts>

id=602910,cid=127100,name=602910_name,class=Application
id=601610,cid=106100,name=601610_name,class=Class
id=601310,cid=103100,name=601310_name,class=Enum
id=601410,cid=104100,name=601410_name,class=Enum_Item
id=601710,cid=107100,name=601710_name,class=Field
id=603850,cid=139100,name=603850_name,class=Global_Archive
id=603950,cid=140100,name=603950_name,class=Global_Blacklist_Entry
id=603970,cid=145100,name=603970_name,class=Global_Peerchain_Entry
id=603990,cid=150100,name=603990_name,class=Global_Repository_Entry
id=601810,cid=108100,name=601810_name,class=Index
id=603200,cid=129100,name=603200_name,class=Initial_Record
id=603300,cid=130100,name=603300_name,class=Initial_Record_Value
id=602800,cid=122100,name=602800_name,class=List
id=602850,cid=124100,name=602850_name,class=List_Field
id=601510,cid=105100,name=601510_name,class=Model
id=601910,cid=109100,name=601910_name,class=Modifier
id=602010,cid=110100,name=602010_name,class=Modifier_Affect
id=602960,cid=126100,name=602960_name,class=Module
id=601530,cid=136100,name=601530_name,class=Package
id=601560,cid=137100,name=601560_name,class=Package_Option
id=603550,cid=135100,name=603550_name,class=Package_Type
id=602250,cid=116100,name=602250_name,class=Permission
id=602100,cid=111100,name=602100_name,class=Procedure
id=602200,cid=112100,name=602200_name,class=Procedure_Arg
id=602300,cid=113100,name=602300_name,class=Relationship
id=602500,cid=115100,name=602500_name,class=Specification
id=603100,cid=128100,name=603100_name,class=Specification_Field_Action
id=602400,cid=114100,name=602400_name,class=Specification_Type
id=601210,cid=102100,name=601210_name,class=Type
id=601020,cid=100100,name=601020_name,class=User
id=602610,cid=118100,name=602610_name,class=View
id=602710,cid=120100,name=602710_name,class=View_Field
id=601110,cid=101100,name=601110_name,class=Workgroup
<id>601020
<cid>100100
<name>601020_name
<type>admin
<extra>
<modifiers>
<class>User
<bclass>
<module>Meta
<fields/>
 <field/>
  <name>field_user_username
  <field>100101
  <ftype>string
  <extra>hpassword_salt+max_size=30
  <mandatory>true
  <modifiers>
 </field>
 <field/>
  <name>field_user_active
  <field>100102
  <ftype>bool
  <extra>
  <mandatory>true
  <modifiers>
 </field>
 <field/>
  <name>field_user_password
  <field>100103
  <ftype>string
  <extra>new_only+hpassword+encrypted+max_size=200
  <mandatory>true
  <modifiers>
 </field>
 <field/>
  <name>field_user_new_password
  <field>100109
  <ftype>string
  <extra>non_new+admin_only+hpassword+encrypted+max_size=200
  <mandatory>false
  <modifiers>100:relegate
 </field>
 <field/>
  <name>field_user_description
  <field>100104
  <ftype>string
  <extra>max_size=100
  <mandatory>true
  <modifiers>
 </field>
 <field/>
  <name>field_user_email
  <field>100105
  <ftype>string
  <extra>mailto
  <mandatory>false
  <modifiers>100:relegate
 </field>
 <field/>
  <name>field_user_workgroup
  <field>300100
  <ftype>@class
  <extra>max_size=100+user_group
  <mandatory>false
  <modifiers>
  <pclass>101100
  <pfield>101101
  <pfname>field_workgroup_name
  <pextra>
 </field>
</fields>

[admin =1.0 275 100:100100] admin,d82494f05d6917ba02f7aaa29689ccb444bb73f20380876cb05d1f37537b7892
[guest =1.0 0 100:100100] guest,c42b78633724b8bb7da3bda18b87f3ff4802ca85af7c6418001d509cf220bc61
[guest =1.0 0 100:100100] guest,c42b78633724b8bb7da3bda18b87f3ff4802ca85af7c6418001d509cf220bc61
[bool =1.0 12547 100:102100]
[date =1.0 12803 100:102100]
[datetime =1.0 13315 100:102100]
[foreign-key:foreign_key =1.0 143363 100:102100]
[guests-bool:guests_bool =1.0 12547 100:102100]
[guests-date:guests_date =1.0 12803 100:102100]
[guests-datetime:guests_datetime =1.0 13315 100:102100]
[guests-foreign-key:guests_foreign_key =1.0 143363 100:102100]
[guests-int:guests_int =1.0 14339 100:102100]
[guests-numeric:guests_numeric =1.0 77827 100:102100]
[guests-string:guests_string =1.0 143363 100:102100]
[guests-time:guests_time =1.0 274435 100:102100]
[int =1.0 14339 100:102100]
[numeric =1.0 77827 100:102100]
[string =1.0 143363 100:102100]
[time =1.0 274435 100:102100]
[unknown]
Error: invalid key replacement value 'guests_xool'
[guests-bool:guests_bool =1.0 12547 100:102100]
[guests-int:guests_int =1.0 14339 100:102100] int,T005
[guests-foreign-key:guests_foreign_key =1.0 143363 100:102100] foreign_key,T007
[guests-datetime:guests_datetime =1.0 13315 100:102100] datetime,T001
[guests-date:guests_date =1.0 12803 100:102100] date,T002
[guests-int:guests_int =1.0 14339 100:102100] int,T005
[guests-numeric:guests_numeric =1.0 77827 100:102100] numeric,T004
[guests-string:guests_string =1.0 143363 100:102100] string,T000
[guests-time:guests_time =1.0 274435 100:102100] time,T003
[guests-numeric:guests_numeric =1.0 77827 100:102100] numeric,T004
[guests-time:guests_time =1.0 274435 100:102100] time,T003
Session terminated.
Error: This web session is not valid (or has expired).
