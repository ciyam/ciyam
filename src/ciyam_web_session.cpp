// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

#ifdef PRECOMPILE_H
#  include "precompile.h"
#endif
#pragma hdrstop

#ifndef HAS_PRECOMPILED_STD_HEADERS
#  include <cctype>
#  include <cstdlib>
#  include <cstring>
#  include <map>
#  include <set>
#  include <atomic>
#  include <memory>
#  include <string>
#  include <fstream>
#  include <sstream>
#  include <stdexcept>
#endif

#ifdef __GNUG__
#  include <sys/statvfs.h>
#endif

#include "ciyam_web_session.h"

#include "sio.h"
#include "sha1.h"
#include "regex.h"
#include "base64.h"
#include "sha256.h"
#include "threads.h"
#include "date_time.h"
#include "utilities.h"
#include "ciyam_base.h"
#include "class_base.h"
#include "fs_iterator.h"
#include "crypt_stream.h"
#include "ciyam_variables.h"

using namespace std;

extern string g_html_dir;

extern string g_none_tag;
extern string g_none_var;

extern string g_cws_admin_token;
extern string g_cws_admin_device;

extern string g_web_session_check;

extern string g_temporary_directory;

extern string g_cws_username_for_prefix;

void reset_password_with_words( const string& pin, const string& credentials );

namespace
{

#include "ciyam_constants.h"

const char c_omit_edits = '~';
const char c_peek_status = '?';
const char c_with_deletes = '@';

const char c_block_prefix = '~';
const char c_paired_prefix = '~';

const size_t c_cws_helpers = 5;

const size_t c_helper_seconds = 5;

const size_t c_cws_max_devices = 10;

const size_t c_cws_seed_reserve = 120;

const size_t c_cws_secret_length = 12;

const size_t c_cws_device_length = 15;
const size_t c_cws_device_replen = 7;

const size_t c_cws_session_length = 20;

const size_t c_cws_max_sessions_allowed = 1000;
const size_t c_cws_max_sessions_default = 100;

// NOTE: How long a session must have been idle before a new one (other than for "admin") can replace it when
// the maximum number of sessions already exist (2026-11-17: "at least 10 minutes" - see ISS-039).
const int64_t c_cws_session_idle_seconds = 600;

// NOTE: How often, and how many times, to look for the last session's script having ended ("wait_for_last_script").
const size_t c_cws_last_script_checks = 80;
const size_t c_cws_last_script_wait_ms = 25;

// NOTE: A person's own key for their alerts - a random value kept on the node (persistent), from which their ntfy topic is made
// ("ntfy_topic"). Not their name: the topic made from it would then be known to anyone who knew the identity (2026-11-17).
constexpr const char* c_cws_alerts_key_prefix = "@cws_alerts_key_";

// NOTE: How often one person may ring another in a conversation - a call rings for 45 seconds, so a ring now and then is plenty, and
// nobody can flood another's phone with them.
const int64_t c_cws_ring_seconds = 20;

// NOTE: How long the node keeps a call ringing for the one called, so every page of theirs rings and not the chat alone (2026-12-21) - as
// long as a caller may ring (85 seconds with the other's phone rung too), unless the caller clears it sooner.
const int64_t c_cws_ringing_seconds = 90;

constexpr const char* c_cws_request_ring_options_room = "room";

// NOTE: How recently one of a person's sessions must have made a request for them to be in the chat now - a call then rings there and
// not on their phone, and a message sends their phone nothing (2026-12-09: a phone rang on and on as the chat was open in a browser).
// The chat asks every 4 seconds while in front, and a phone's page stops as the app is left.
const int64_t c_cws_current_session_seconds = 30;

// NOTE: How long a group call's LiveKit token lasts - asked for as the call is joined, it is needed only to get in (LiveKit
// keeps a participant connected once joined).
const int64_t c_cws_call_seconds = 600;

constexpr const char* c_cws_request_call_options_room = "room";

// NOTE: An answer to a key exchange left for the device it is for (2026-11-18: Give keys in one scan) - kept in
// memory only, for at most ten minutes, handed over once; no more than a hundred waiting at once.
const int64_t c_cws_handover_seconds = 600;

const size_t c_cws_handover_most = 100;
const size_t c_cws_handover_most_each = 3;
const size_t c_cws_handover_answer_max = 200;

constexpr const char* c_cws_request_handover_options_id = "id";
constexpr const char* c_cws_request_handover_options_for = "for";
constexpr const char* c_cws_request_handover_options_answer = "answer";

// NOTE: Who has just added whom as a contact (2026-12-03: the contact card) - told by the one adding, asked by the other's open
// card so it can close once each has the other's. Kept in memory only, for five minutes, and only told to the one added; no more
// than five hundred at once, and twenty from anyone.
const int64_t c_cws_added_seconds = 300;

const size_t c_cws_added_most = 500;
const size_t c_cws_added_most_each = 20;

constexpr const char* c_cws_request_added_options_name = "name";
constexpr const char* c_cws_request_added_options_within = "within";

// NOTE: Who is typing in which room (2026-12-14) - told by the browser while its message box has words (at most every few
// seconds), and taken back by a post or the box emptied. Kept in memory only, one room for each person, and let go after
// "c_cws_typing_seconds" - so marked for the others (a "!" after the member's count) only while the typing goes on.
const int64_t c_cws_typing_seconds = 6;

constexpr const char* c_cws_request_typing_options_room = "room";

// NOTE: Who of several people has a picture, and when it last changed (2026-12-04: pictures where people are listed) - so a page
// fetches each once, and again only once it has changed, and asks nothing of anyone without one. A picture is "profile.webp" or
// "profile.jpg" among its owner's files, which anyone signed in can read.
const size_t c_cws_pictures_most = 200;

constexpr const char* c_cws_request_pictures_options_names = "names";

const char* const c_cws_picture_files[ ] = { "profile.webp", "profile.jpg" };

// NOTE: Who of several people has a display name, and what it is (2026-12-21) - wherever people are listed, as for their pictures (at
// most "c_cws_pictures_most" at once).
constexpr const char* c_cws_request_displays_options_names = "names";

// NOTE: Several reads asked in one request ("batch", 2026-11-25) - for a page on a slow phone connection, where each request is a
// round trip (Home's opening asked nine, one after another: 5.5 s over slow 4G). Each part is a line of "payload" - its resource,
// options and request, separated by tabs - and is answered as it would have been alone, in order, the answers separated by a line
// of the "boundary" the page chose (random, so no answer can hold it). Reads only, with a session, and not many at once.
const size_t c_cws_batch_most = 16;

const size_t c_cws_batch_boundary_max = 64;
const size_t c_cws_batch_boundary_min = 16;

constexpr const char* c_cws_request_batch_options_boundary = "boundary";

// NOTE: A browser's accounts moved to a new phone (2026-11-23) - a meeting place on the node for the two, under an id made from the
// secret in the old phone's code, which the node never sees. Opened by the old phone signed in; from then on neither need be (the
// new phone has no session, and the old one's ends as the new one signs in): each answers with a secret of its own, of which the
// node keeps only the hash. Kept in memory only - two minutes until a new phone answers, then ten - one for each account opening
// one, and no more than twenty at once.
const int64_t c_cws_move_seconds = 600;
const int64_t c_cws_move_open_seconds = 120;

const size_t c_cws_move_most = 20;
const size_t c_cws_move_bundle_max = 8000;
const size_t c_cws_move_report_max = 2000;

constexpr const char* c_cws_request_move_options_id = "id";
constexpr const char* c_cws_request_move_options_key = "key";
constexpr const char* c_cws_request_move_options_owner = "owner";
constexpr const char* c_cws_request_move_options_proof = "proof";
constexpr const char* c_cws_request_move_options_bundle = "bundle";
constexpr const char* c_cws_request_move_options_report = "report";

// NOTE: How long a call relay's credentials last - asked for before each call, so a call outlasts them only if it goes on
// for longer than this (coturn checks them again as an allocation is refreshed). They end on the hour after it, so all of
// a person's credentials asked for within one hour are the same - and coturn's allocations to a single set of credentials
// ("user-quota") are a limit on each person, not on each request (found by review, 2026-11-15).
const int64_t c_cws_relay_seconds = 43200;
const int64_t c_cws_relay_rounding = 3600;

const size_t c_cws_relay_secret_max = 64;
const size_t c_cws_relay_secret_min = 16;

const size_t c_save_data_delay = 250;

const size_t c_admin_lock_attempts = 10;
const size_t c_admin_retry_timeout = 100;

const size_t c_default_log_tail_lines = 10;

const size_t c_min_passwd_retry_seconds = 3;

const size_t c_unlock_key_file_name_len = 8;

const size_t c_max_token_create_attempts = 10;

constexpr const char* c_force = "force";

constexpr const char* c_cws_own = "***";

constexpr const char* c_invalid = "00000";

constexpr const char* c_js_suffix = ".js";
constexpr const char* c_css_suffix = ".css";
constexpr const char* c_keys_suffix = ".keys";
constexpr const char* c_list_suffix = ".list";

constexpr const char* c_keys_guard_marker = "A";
constexpr const char* c_keys_guard_prefix = "UK#:";

const size_t c_keys_guard_max_rounds = 1000000;

constexpr const char* c_username_suffix = "@";

constexpr const char* c_device_map_file = ".devices";
constexpr const char* c_device_names_file = ".device_names";

const size_t c_device_name_max_length = 40;

constexpr const char* c_irc_keyid_prefix = "@irc_keyid_";
constexpr const char* c_irc_times_prefix = "@irc_times_";

constexpr const char* c_web_helper_prefix = "@web_helper_";
constexpr const char* c_web_session_prefix = "@web_session_";

constexpr const char* c_error_output_prefix = "Error: ";

constexpr const char* c_ciyam_storages_file = ".ciyam_storages";

constexpr const char* c_ext_unlock_iterations = "33333";

constexpr const char* c_web_demo_pin_1 = "10101";
constexpr const char* c_web_demo_pin_2 = "10201";
constexpr const char* c_web_demo_pin_3 = "10301";

constexpr const char* c_web_lock_suffix = ".lock";

constexpr const char* c_web_command_suffix = ".command";
constexpr const char* c_web_message_suffix = ".message";
constexpr const char* c_web_session_suffix = ".session";
constexpr const char* c_web_started_suffix = ".started";
constexpr const char* c_web_storage_suffix = ".storage";

constexpr const char* c_cws_artifacts_link = ".ciyam";

constexpr const char* c_cws_uri_suffix_call = "call";
constexpr const char* c_cws_uri_suffix_help = "help";
constexpr const char* c_cws_uri_suffix_logs = "logs";
constexpr const char* c_cws_uri_suffix_move = "move";
constexpr const char* c_cws_uri_suffix_ring = "ring";
constexpr const char* c_cws_uri_suffix_added = "added";
constexpr const char* c_cws_uri_suffix_batch = "batch";
constexpr const char* c_cws_uri_suffix_relay = "relay";
constexpr const char* c_cws_uri_suffix_users = "users";
constexpr const char* c_cws_uri_suffix_alerts = "alerts";
constexpr const char* c_cws_uri_suffix_status = "status";
constexpr const char* c_cws_uri_suffix_typing = "typing";
constexpr const char* c_cws_uri_suffix_devices = "devices";
constexpr const char* c_cws_uri_suffix_version = "version";
constexpr const char* c_cws_uri_suffix_displays = "displays";
constexpr const char* c_cws_uri_suffix_handover = "handover";
constexpr const char* c_cws_uri_suffix_messages = "messages";
constexpr const char* c_cws_uri_suffix_pictures = "pictures";
constexpr const char* c_cws_uri_suffix_sessions = "sessions";
constexpr const char* c_cws_uri_suffix_settings = "settings";
constexpr const char* c_cws_uri_suffix_storages = "storages";
constexpr const char* c_cws_uri_suffix_user_keys = "user-keys";
constexpr const char* c_cws_uri_suffix_user_files = "user-files";
constexpr const char* c_cws_uri_suffix_javascripts = "javascripts";
constexpr const char* c_cws_uri_suffix_stylesheets = "stylesheets";
constexpr const char* c_cws_uri_suffix_unlock_keys = "unlock-keys";
constexpr const char* c_cws_uri_suffix_webcmdlists = "webcmdlists";
constexpr const char* c_cws_uri_suffix_storage_modules = "storage-modules";
constexpr const char* c_cws_uri_suffix_storage_strings = "storage-strings";

constexpr const char* c_cws_uri_suffix_logs_prefix = "logs/";
constexpr const char* c_cws_uri_suffix_users_prefix = "users/";
constexpr const char* c_cws_uri_suffix_devices_prefix = "devices/";
constexpr const char* c_cws_uri_suffix_messages_prefix = "messages/";
constexpr const char* c_cws_uri_suffix_sessions_prefix = "sessions/";
constexpr const char* c_cws_uri_suffix_settings_prefix = "settings/";
constexpr const char* c_cws_uri_suffix_storages_prefix = "storages/";
constexpr const char* c_cws_uri_suffix_user_files_prefix = "user-files/";
constexpr const char* c_cws_uri_suffix_javascripts_prefix = "javascripts/";
constexpr const char* c_cws_uri_suffix_stylesheets_prefix = "stylesheets/";
constexpr const char* c_cws_uri_suffix_unlock_keys_prefix = "unlock-keys/";
constexpr const char* c_cws_uri_suffix_webcmdlists_prefix = "webcmdlists/";
constexpr const char* c_cws_uri_suffix_storage_modules_prefix = "storage-modules/";
constexpr const char* c_cws_uri_suffix_storage_strings_prefix = "storage-strings/";
constexpr const char* c_cws_uri_suffix_storage_instances_prefix = "storage-instances/";

constexpr const char* c_cws_uri_suffix_enums_extra = "/enums";
constexpr const char* c_cws_uri_suffix_lists_extra = "/lists";
constexpr const char* c_cws_uri_suffix_views_extra = "/views";

constexpr const char* c_cws_uri_suffix_enums_extra_prefix = "/enums/";
constexpr const char* c_cws_uri_suffix_lists_extra_prefix = "/lists/";
constexpr const char* c_cws_uri_suffix_views_extra_prefix = "/views/";

constexpr const char* c_cws_request_logs_review_options_lines = "lines";

constexpr const char* c_cws_request_users_create_options_secret = "secret";
constexpr const char* c_cws_request_users_create_options_nomimated = "nominated";

constexpr const char* c_cws_request_users_review_options_extra = "extra";

constexpr const char* c_cws_request_users_update_options_keys = "keys";
constexpr const char* c_cws_request_users_update_options_display = "display";
constexpr const char* c_cws_request_users_update_options_password = "password";

constexpr const char* c_cws_request_devices_delete_options_block = "block";

constexpr const char* c_cws_request_devices_update_options_name = "name";

constexpr const char* c_cws_request_messages_create_options_for = "for";
constexpr const char* c_cws_request_messages_create_options_file = "file";
constexpr const char* c_cws_request_messages_create_options_text = "text";
constexpr const char* c_cws_request_messages_create_options_alert = "alert";
constexpr const char* c_cws_request_messages_create_options_label = "label";

constexpr const char* c_cws_request_messages_review_options_from = "from";
constexpr const char* c_cws_request_messages_review_options_extra = "extra";

constexpr const char* c_cws_request_messages_update_options_for = "for";
constexpr const char* c_cws_request_messages_update_options_name = "name";
constexpr const char* c_cws_request_messages_update_options_owner = "owner";
constexpr const char* c_cws_request_messages_update_options_posts = "posts";
constexpr const char* c_cws_request_messages_update_options_closes = "closes";
constexpr const char* c_cws_request_messages_update_options_expiry = "expiry";

constexpr const char* c_cws_request_settings_update_options_value = "value";

constexpr const char* c_cws_request_user_files_review_options_hash = "hash";
constexpr const char* c_cws_request_user_files_review_options_usage = "usage";
constexpr const char* c_cws_request_user_files_review_options_details = "details";
constexpr const char* c_cws_request_user_files_review_options_attached = "attached";

constexpr const char* c_cws_request_user_files_update_options_private = "private";

constexpr const char* c_cws_request_unlock_keys_create_options_encrypted = "encrypted";

// NOTE: This help is only intended for the "test_web_session.html" page which translates this more "user friendly" syntax into HTTP requests.
constexpr const char* c_cws_help_request_output = "quit\n"
 "attach storage <name>\ncreate message <room> [for=<name,>;]text=<text>\ncreate storage-instance <id>/<cid> fv_pairs=<field=value[,...]>\n"
 "delete device <ident>\ndelete message <room>\ndelete javascript\ndelete stylesheet\ndelete webcmdlist\ndelete user-keys\n"
 "delete user-file <name_or_unix_time>\ndelete storage-instance <id>/<cid>/<key>\nemploy unlock-key <key>\n"
 "retain javascript\nretain stylesheet\nretain webcmdlist\nretain user-keys\nreview users\nreview devices\n"
 "review messages <room> [[from=<unix_time>;]extra={NONE|PEEK|TIME|KEYID|ENTIRE|ENHANCED}]\nreview setting <name>\nreview storages\nreview javascript[s] [<name>]\n"
 "review stylesheet[s] [<name>]\nreview webcmdlist[s] [<name>]\nreview user-keys\nreview user-files\nreview storage-modules [<id>/enums|lists|views[/<item_id>]]\n"
 "review storage-strings <id>\nreview storage-instances <id>/<cid>[/<key>] [[key=<key>;][num=[-|+]<num>;][path=<path>;][query=<query>;][fields=<fields>]]\n"
 "update user *** display=<hex_data>|password=<password>\nupdate message <room> name=<name>|owner=<user>|posts={ANY|OWN|NONE|REACT}|closes=<unix_time>|expiry=<seconds>\n"
 "update storage-instance <id>/<cid>/<key> fv_pairs=<field=value[,...]>|execute=<method_and_args>";

constexpr const char* c_cws_help_request_admin_output = "quit\n"
 "attach storage <name>\ncreate user [secret|nominated=[[!]<pin>:][<username>]]\n"
 "create message <room> [for=<name,>;]text=<text>\ncreate storage-instance <id>/<cid> fv_pairs=<field=value[,...]>\n"
 "create unlock-key [encrypted=<prefix>-<xor_hash>]\ndelete user <pin>\ndelete device <ident>\ndelete message <room>\ndelete javascript\n"
 "delete stylesheet\ndelete webcmdlist\ndelete user-keys\ndelete user-file <name_or_unix_time>\ndelete storage-instance <id>/<cid>/<key>\n"
 "employ unlock-key <key>\nretain javascript\nretain stylesheet\nretain webcmdlist\nretain user-keys\nreview logs [<name> [lines=10]]\n"
 "review users [extra=DISPLAY]\nreview devices\nreview messages <room> [[from=<unix_time>;]extra={NONE|PEEK|TIME|KEYID|ENTIRE|ENHANCED}]\n"
 "review setting[s] [<name>]\nreview storages\nreview javascript[s] [<name>]\nreview stylesheet[s] [<name>]\nreview webcmdlist[s] [<name>]\n"
 "review user-keys\nreview user-files\nreview storage-modules [<id>/enums|lists|views[/<item_id>]]\nreview storage-strings <id>\n"
 "review storage-instances <id>/<cid>[/<key>] [[key=<key>;][num=[-|+]<num>;][path=<path>;][query=<query>;][fields=<fields>]]\n"
 "update user <pin> keys={REPLACE|RESTORE}|display=<hex_data>|password=<password>\n"
 "update message <room> name=<name>|owner=<user>|posts={ANY|OWN|NONE|REACT}|closes=<unix_time>|expiry=<seconds>\n"
 "update setting <name> value=<value>\nupdate storage-instance <id>/<cid>/<key> fv_pairs=<field=value[,...]>|execute=<method_and_args>";

constexpr const char* c_web_session_script = "web_session.cin";

constexpr const char* c_web_session_none_response = "[none]";
constexpr const char* c_web_session_okay_response = "[okay]";

constexpr const char* c_web_session_unknown_response = "[unknown]";

constexpr const char* c_web_session_users_keys_replace = "REPLACE";
constexpr const char* c_web_session_users_keys_restore = "RESTORE";

constexpr const char* c_web_session_users_extra_display = "DISPLAY";

constexpr const char* c_web_session_default_message_for = "ALL";
constexpr const char* c_web_session_special_message_for = "IRC";

constexpr const char* c_web_session_messages_extra_none = "NONE";
constexpr const char* c_web_session_messages_extra_peek = "PEEK";
constexpr const char* c_web_session_messages_extra_time = "TIME";
constexpr const char* c_web_session_messages_extra_keyid = "KEYID";
constexpr const char* c_web_session_messages_extra_entire = "ENTIRE";
constexpr const char* c_web_session_messages_extra_enhanced = "ENHANCED";

constexpr const char* c_web_session_entrance_room_number = "0000000";

constexpr const char* c_web_session_meta_message_prefix = "_/ ";

constexpr const char* c_web_session_prompt_message_prefix = "_? ";
constexpr const char* c_web_session_default_message_prefix = "_  ";
constexpr const char* c_web_session_private_message_prefix = "_! ";

constexpr const char c_web_session_prompt_marker = 'P';
constexpr const char c_web_session_encrypted_marker = 'X';
// NOTE: The kind of a message with a file attached ("_@ ", or "_@X" sealed - "ATTACHED" in "prefixes.cin", 2026-12-16).
constexpr const char c_web_session_attached_kind = '@';

constexpr const char* c_web_session_attachment_index = ".attached";

// NOTE: A message deleted, as its room's edits keep it ("DELETED_NORMAL_ENCODED_MESSAGE" and the private one in "prefixes.cin").
constexpr const char* c_web_session_deleted_normal_message = "XyAgICA";
constexpr const char* c_web_session_deleted_private_message = "XyEgICA";

// NOTE: An attached file's label ("label=", 2026-12-16) - its name as the sender's own files show it, in hex: as it is for a room that
// isn't encrypted (the name is in the message there too), sealed with the room's key for one that is.
constexpr size_t c_web_session_attachment_label_max = 2048;

constexpr const char* c_web_session_dummy_uuid = "00000000000000000000000000000000";
constexpr const char* c_web_session_dummy_pwd_hash = "0000000000000000000000000000000000000000000000000000000000000000";

constexpr const char* c_storage_attribute_id = "id";
constexpr const char* c_storage_attribute_user_info = "user_info";

constexpr const char* c_storage_module_enums_id_prefix = "enums.id=";
constexpr const char* c_storage_module_lists_id_prefix = "lists.id=";
constexpr const char* c_storage_module_views_id_prefix = "views.id=";

constexpr const char* c_storage_module_enums_available_query = "enums.*.@id,name";
constexpr const char* c_storage_module_lists_available_admin_query = "lists.*.@id,@cid,name,class";
constexpr const char* c_storage_module_views_available_admin_query = "views.*.@id,@cid,name,class";
constexpr const char* c_storage_module_lists_available_non_admin_query = "lists.*.@id,@cid,name,class,~!type=admin";
constexpr const char* c_storage_module_views_available_non_admin_query = "views.*.@id,@cid,name,class,~!type=admin";

constexpr const char* c_storage_module_instance_options_key = "key";
constexpr const char* c_storage_module_instance_options_num = "num";
constexpr const char* c_storage_module_instance_options_path = "path";
constexpr const char* c_storage_module_instance_options_query = "query";
constexpr const char* c_storage_module_instance_options_fields = "fields";
constexpr const char* c_storage_module_instance_options_execute = "execute";
constexpr const char* c_storage_module_instance_options_fv_pairs = "fv_pairs";

constexpr const char* c_sanctioned_command_system_schedule = "system_schedule";
constexpr const char* c_sanctioned_command_system_listeners = "system_listeners";
constexpr const char* c_sanctioned_command_system_web_sessions = "system_web_sessions";

constexpr const char* c_sanctioned_variable_sid_secure = "system_variable @sid_secure";
constexpr const char* c_sanctioned_variable_utm_web_reset = "system_variable @utm_web_reset";
constexpr const char* c_sanctioned_variable_num_unlock_keys = "system_variable @num_unlock_keys";
constexpr const char* c_sanctioned_variable_system_is_for_demo = "system_variable @system_is_for_demo";
constexpr const char* c_sanctioned_variable_system_is_for_devt = "system_variable @system_is_for_devt";

mutex g_mutex;

// NOTE: For the attachment indexes (".attached") - a line added while another request rewrites one would be lost (found by review).
mutex g_attachment_mutex;

string g_cws_artifacts_dir;

string g_cws_device_map_file;
string g_cws_device_names_file;

bool g_cws_admin_locked = false;

int64_t g_helper_check_tm_val = 0;
int64_t g_devices_check_tm_val = 0;
int64_t g_device_names_check_tm_val = 0;

atomic< size_t > g_cws_active_commands;

set< string > g_cws_access_tokens;

set< string > g_cws_session_requests;

set< string > g_cws_sanctioned_requests;

map< string, string > g_cws_device_names;
map< string, string > g_cws_known_devices;

map< string, unique_ptr< sio_graph > > g_model_meta_data;

map< string, map< string, int64_t > > g_cws_access_devices;

// NOTE: The rooms each person's phone has been sent a message alert for since they were last in the chat - one a room until they
// are back, as any request of theirs clears it ("update_session_info").
map< string, set< string > > g_cws_message_alerts;

struct session_info
{
   string access;
   string device;

   string user_key;
   string username;

   string ip_addr;

   int64_t init_request;
   int64_t last_request;
};

map< string, unique_ptr< session_info > > g_session_info;

struct session_request
{
   session_request( const string& session )
    :
    session( session )
   {
      guard g( g_mutex );

      g_cws_session_requests.insert( session );
   }

   ~session_request( )
   {
      guard g( g_mutex );

      g_cws_session_requests.erase( session );
   }

   string session;
};

// NOTE: A host name (or IPv4 address) with an optional ":<port>" - nothing that a shell would treat specially.
inline bool is_host_and_port( const string& s )
{
   string::size_type colon = s.find( ':' );

   string host( s.substr( 0, colon ) );

   if( host.empty( ) || ( host.length( ) > 253 )
    || ( host.find_first_not_of( "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-" ) != string::npos )
    || ( host[ 0 ] == '-' ) || ( host[ 0 ] == '.' ) )
      return false;

   if( colon == string::npos )
      return true;

   string port( s.substr( colon + 1 ) );

   return !port.empty( ) && ( port.length( ) <= 5 )
    && ( port.find_first_not_of( "0123456789" ) == string::npos ) && ( atoi( port.c_str( ) ) <= 65535 );
}

// NOTE: LiveKit's address as a browser connects to it - "wss://" (or "https://") then a host with an optional port and
// an optional path. It is handed to every caller's browser, so nothing that would need quoting or escaping.
inline bool is_livekit_url( const string& s )
{
   string rest;

   if( s.find( "wss://" ) == 0 )
      rest = s.substr( 6 );
   else if( s.find( "https://" ) == 0 )
      rest = s.substr( 8 );
   else
      return false;

   string::size_type slash = rest.find( '/' );

   if( !is_host_and_port( rest.substr( 0, slash ) ) )
      return false;

   return ( slash == string::npos ) || ( rest.find_first_not_of(
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~/", slash ) == string::npos );
}

// NOTE: A LiveKit API key - letters and digits (as LiveKit makes them, such as "APIxxxxxxxxxxxx") or '-' and '_'.
inline bool is_livekit_api_key( const string& s )
{
   return !s.empty( ) && ( s.length( ) <= 128 ) && ( s.find_first_not_of(
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" ) == string::npos );
}

inline string escaped_json( const string& s )
{
   string str( escaped( s, "/\"", '\\', c_json_escape_specials ) );

   // NOTE: Any other control character (such as the ESC of an ANSI colour in a message) is not
   // allowed as it is in a JSON string so is given as "\u00XX" instead.
   string retval;

   for( size_t i = 0; i < str.size( ); i++ )
   {
      unsigned char c = str[ i ];

      if( c >= 0x20 )
         retval += str[ i ];
      else
      {
         retval += "\\u00";
         retval += "0123456789abcdef"[ c >> 4 ];
         retval += "0123456789abcdef"[ c & 0x0f ];
      }
   }

   return retval;
}

// NOTE: A message goes in before its room is joined, so the joining being refused (such as while the rooms are being stored) says nothing
// against the message. The refusal by the lock is not taken so, as either can be refused by that.
bool only_join_was_busy( const string& response )
{
   return response.find( string( c_error_output_prefix ) + "Script 'irc_join' is busy" ) == 0;
}

bool has_error_prefix( const string& s )
{
   bool retval = false;

   const char* p = c_error_output_prefix;

   size_t err_plen = CONST_LENGTH( c_error_output_prefix );

   if( s.length( ) > err_plen )
   {
      size_t i = 0;

      for( ; i < err_plen; i++ )
      {
         if( s[ i ] != *( p + i ) )
            break;
      }

      if( i == err_plen )
         retval = true;
   }

   return retval;
}

bool has_const_char_prefix( const string& s, const char* p, size_t plen )
{
   bool retval = false;

   if( s.length( ) > plen )
   {
      size_t i = 0;

      for( ; i < plen; i++ )
      {
         if( s[ i ] != *( p + i ) )
            break;
      }

      if( i == plen )
         retval = true;
   }

   return retval;
}

#define HAS_CONST_CHAR_PREFIX( s, p ) has_const_char_prefix( s, p, CONST_LENGTH( p ) )

// NOTE: How many files a folder of someone's files holds, and their bytes - added to "files" and "bytes".
void add_user_files( const string& folder, size_t& files, int64_t& bytes )
{
   if( !dir_exists( folder ) )
      return;

   file_filter ff;

   fs_iterator fs( folder, &ff );

   while( fs.has_next( ) )
   {
      if( fs.get_name( ) == c_web_session_attachment_index )
         continue;

      ++files;

      bytes += file_size( fs.get_full_name( ) );
   }
}

// NOTE: An attachment's stored name - its SHA-256 as hex and, unless it was sealed, a short extension (2026-12-15).
bool is_attachment_name( const string& name )
{
   string::size_type pos = name.find( '.' );

   string hash( name.substr( 0, pos ) );

   if( ( hash.length( ) != 64 ) || ( hash.find_first_not_of( "0123456789abcdef" ) != string::npos ) )
      return false;

   if( pos == string::npos )
      return true;

   string extension( name.substr( pos + 1 ) );

   return !extension.empty( ) && ( extension.length( ) <= 8 )
    && ( extension.find_first_not_of( "0123456789abcdefghijklmnopqrstuvwxyz" ) == string::npos );
}

// NOTE: Which of a person's files their messages use - a hidden file in their folder, a line for each message as
// "<stored name> <room> <unique>" (2026-12-15). Hidden, so never served ("(0)" refuses one) nor listed.
void add_attachment_use( const string& user_files, const string& name, const string& room, const string& unique, const string& label )
{
   guard g( g_attachment_mutex );

   ofstream outf( ( user_files + '/' + c_web_session_attachment_index ).c_str( ), ios::out | ios::app );

   outf << name << ' ' << room << ' ' << unique;

   if( !label.empty( ) )
      outf << ' ' << label;

   outf << '\n';
}

// NOTE: Whether a label is as kept - hex, of whole bytes, and not too long.
bool is_attachment_label( const string& label )
{
   if( label.empty( ) || ( label.length( ) > c_web_session_attachment_label_max ) || ( label.length( ) % 2 ) )
      return false;

   return label.find_first_not_of( "0123456789abcdef" ) == string::npos;
}

// NOTE: The lines kept - those "drop" says to keep - and the names on the rest, which are then deleted if no line left uses them
// (and "delete_unused" is set).
void prune_attachment_uses( const string& user_files,
 bool ( *drop )( const string& name, const string& room, const string& unique, const string& arg ), const string& arg, bool delete_unused )
{
   guard g( g_attachment_mutex );

   string index( user_files + '/' + c_web_session_attachment_index );

   if( !file_exists( index ) )
      return;

   vector< string > lines;

   split( buffer_file( index ), lines, '\n' );

   string kept;

   set< string > dropped, still_used;

   for( size_t i = 0; i < lines.size( ); i++ )
   {
      vector< string > parts;

      split( lines[ i ], parts, ' ' );

      // NOTE: Three parts, or four with a label (2026-12-16).
      if( parts.size( ) < 3 )
         continue;

      if( drop( parts[ 0 ], parts[ 1 ], parts[ 2 ], arg ) )
         dropped.insert( parts[ 0 ] );
      else
      {
         kept += lines[ i ] + '\n';

         still_used.insert( parts[ 0 ] );
      }
   }

   if( dropped.empty( ) )
      return;

   if( kept.empty( ) )
      file_remove( index );
   else
      write_file( index, kept );

   if( delete_unused )
   {
      for( set< string >::iterator i = dropped.begin( ); i != dropped.end( ); ++i )
      {
         if( !still_used.count( *i ) && is_attachment_name( *i ) )
            file_remove( user_files + '/' + *i );
      }
   }
}

bool is_message_use( const string&, const string& room, const string& unique, const string& arg )
{
   return ( room + ' ' + unique ) == arg;
}

bool is_file_use( const string& name, const string&, const string&, const string& arg )
{
   return name == arg;
}

// NOTE: A deleted message's file goes with it, once none of its sender's other messages uses it.
void remove_attachment_use( const string& user_files, const string& room, const string& unique )
{
   prune_attachment_uses( user_files, is_message_use, room + ' ' + unique, true );
}

// NOTE: A message gone without its sender deleting it here (2026-12-16) - no longer kept for its room (the oldest dropped from a full
// room, then purged as the node stores the rooms, or the room gone), or deleted (an edit to spaces). Not one that has expired: that
// is only left out of a read, and is back if the room's expiry is made longer (found by review).
bool is_message_gone( const string&, const string& room, const string& unique, const string& )
{
   string keyed( "@keyed_irc_" + room );

   if( get_system_variable( keyed + ':' + unique ).empty( ) )
      return true;

   string edited( get_system_variable( keyed + "_ME:" + unique ) );

   string edited_message( edited.substr( edited.find( ' ' ) + 1 ) );

   if( !edited.empty( ) && ( ( edited_message == c_web_session_deleted_normal_message )
    || ( edited_message == c_web_session_deleted_private_message ) ) )
      return true;

   return false;
}

// NOTE: The unique of the last message "user" sent in "room" with the file "name" attached, or "" - as the node keeps it, a line for each
// message as "<unique> <user> <message>", the message in base64 (2026-12-30).
string attached_message_unique( const string& room, const string& user, const string& name )
{
   string retval;

   vector< string > lines;

   split( get_system_variable( "@keyed_irc_" + room ), lines, '\n' );

   for( size_t i = lines.size( ); i > 0; i-- )
   {
      vector< string > parts;

      split( lines[ i - 1 ], parts, ' ' );

      if( ( parts.size( ) < 3 ) || ( parts[ 1 ] != user ) )
         continue;

      if( base64::valid_characters( parts[ 2 ], true ) && ( base64::decode( parts[ 2 ], true ).find( name ) != string::npos ) )
      {
         retval = parts[ 0 ];

         break;
      }
   }

   return retval;
}

// NOTE: The uses of a person's files by messages now gone, taken away - and a file no message uses any longer deleted - so a file is
// not kept for ever by a message its sender didn't delete (2026-12-16). Only while IRC is up: until its rooms are restored after a
// restart, every message would look gone.
void prune_gone_attachments( const string& user_files )
{
   if( has_system_variable( e_special_var_irc_allow ) )
      prune_attachment_uses( user_files, is_message_gone, "", true );
}

// NOTE: A file deleted from Your files - what used it then says so ("File removed").
void forget_attachment( const string& user_files, const string& name )
{
   prune_attachment_uses( user_files, is_file_use, name, false );
}

// NOTE: How many messages use each attached file, as "<name> <messages> <room>" - the room of its latest message, and that message's
// label after it if it had one (2026-12-16).
map< string, string > attachment_uses( const string& user_files )
{
   guard g( g_attachment_mutex );

   map< string, size_t > counts;
   map< string, string > latest;

   string index( user_files + '/' + c_web_session_attachment_index );

   if( file_exists( index ) )
   {
      vector< string > lines;

      split( buffer_file( index ), lines, '\n' );

      for( size_t i = 0; i < lines.size( ); i++ )
      {
         vector< string > parts;

         split( lines[ i ], parts, ' ' );

         if( ( parts.size( ) < 3 ) || parts[ 0 ].empty( ) )
            continue;

         ++counts[ parts[ 0 ] ];

         latest[ parts[ 0 ] ] = parts[ 1 ] + ( ( parts.size( ) > 3 ) ? ' ' + parts[ 3 ] : string( ) );
      }
   }

   map< string, string > uses;

   for( map< string, size_t >::iterator i = counts.begin( ); i != counts.end( ); ++i )
      uses[ i->first ] = to_string( i->second ) + ' ' + latest[ i->first ];

   return uses;
}

// NOTE: Everyone's use of their files, for admin (2026-11-29): a first line "<free> <size>" for the disk they are kept on (in
// bytes, "0 0" where the node can't say), then "<bytes> <files> <user>" for each person with any (their private folder included).
string user_files_usage( const string& all_user_files )
{
   uint64_t free_bytes = 0;
   uint64_t size_bytes = 0;

#ifdef __GNUG__
   struct statvfs info;

   if( statvfs( ( dir_exists( all_user_files ) ? all_user_files : g_html_dir ).c_str( ), &info ) == 0 )
   {
      free_bytes = ( uint64_t )info.f_bavail * info.f_frsize;
      size_bytes = ( uint64_t )info.f_blocks * info.f_frsize;
   }
#endif

   string response( to_string( free_bytes ) + ' ' + to_string( size_bytes ) );

   if( dir_exists( all_user_files ) )
   {
      directory_filter df;

      fs_iterator folders( all_user_files, &df );

      // NOTE: The iterator's own root - made absolute, so not "all_user_files" as given (a relative path through a link).
      string root( folders.get_root( ) );

      while( folders.has_next( ) )
      {
         string user( folders.get_full_name( ) );

         if( ( user.length( ) <= root.length( ) + 1 ) || ( user.find( root + '/' ) != 0 ) )
            continue;

         user.erase( 0, root.length( ) + 1 );

         // NOTE: Only a person's own folder - not one inside it.
         if( user.find( '/' ) != string::npos )
            continue;

         size_t files = 0;
         int64_t bytes = 0;

         add_user_files( all_user_files + '/' + user, files, bytes );
         add_user_files( all_user_files + '/' + user + '/' + c_user_files_private_dir, files, bytes );

         if( files )
            response += '\n' + to_string( bytes ) + ' ' + to_string( files ) + ' ' + user;
      }
   }

   return response;
}

template< typename T > string as_json_array(
 const string& name, const T& array, bool multiline = false )
{
   string retval;

   if( name.empty( ) )
      retval = "   [\n   ";
   else
      retval = "{\n \"" + name + "\":\n [\n";

   for( size_t i = 0; i < array.size( ); i++ )
   {
      if( i > 0 )
      {
         if( !multiline )
            retval += ',';
         else
            retval += ",\n";
      }

      retval += "  \"" + escaped_json( array[ i ] ) + '"';
   }

   if( name.empty( ) )
      retval += "\n   ]";
   else
      retval += "\n ]\n}";

   return retval;
}

bool is_admin_sanctioned( const string& request_and_args )
{
   guard g( g_mutex );

   if( g_cws_sanctioned_requests.empty( ) )
   {
      g_cws_sanctioned_requests.insert( c_sanctioned_command_system_schedule );
      g_cws_sanctioned_requests.insert( c_sanctioned_command_system_listeners );
      g_cws_sanctioned_requests.insert( c_sanctioned_command_system_web_sessions );

      g_cws_sanctioned_requests.insert( c_sanctioned_variable_sid_secure );
      g_cws_sanctioned_requests.insert( c_sanctioned_variable_utm_web_reset );
      g_cws_sanctioned_requests.insert( c_sanctioned_variable_num_unlock_keys );
      g_cws_sanctioned_requests.insert( c_sanctioned_variable_system_is_for_demo );
      g_cws_sanctioned_requests.insert( c_sanctioned_variable_system_is_for_devt );
   }

   return g_cws_sanctioned_requests.count( request_and_args );
}

bool has_access_token( const string& access_token )
{
   guard g( g_mutex );

   return g_cws_access_tokens.count( access_token );
}

void add_access_token_if_new( const string& access_token )
{
   guard g( g_mutex );

   if( !g_cws_access_tokens.count( access_token ) )
   {
      g_cws_access_tokens.insert( access_token );

      TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) added access " + access_token );
   }
}

size_t get_num_access_devices( const string& access_token )
{
   guard g( g_mutex );

   return ( !g_cws_access_devices.count( access_token ) ? 0 : g_cws_access_devices[ access_token ].size( ) );
}

bool has_access_device( const string& access_token, const string& device_token, int64_t unix_tm_val )
{
   guard g( g_mutex );

   bool retval = false;

   if( g_cws_access_devices.count( access_token ) )
   {
      if( g_cws_access_devices[ access_token ].count( device_token ) )
      {
         g_cws_access_devices[ access_token ][ device_token ] = unix_tm_val;

         retval = true;
      }
   }

   return retval;
}

void remove_access_device_if_present( const string& access_token, const string& device_token )
{
   guard g( g_mutex );

   if( g_cws_access_devices.count( access_token )
    && g_cws_access_devices[ access_token ].count( device_token ) )
   {
      g_cws_access_devices[ access_token ].erase( device_token );

      TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) removed device " + device_token + " for access " + access_token );
   }
}

bool has_added_access_device( const string& access_token, const string& device_token, int64_t unix_tm_val )
{
   guard g( g_mutex );

   // NOTE: Need to check that the device has not already been added
   // (in case concurrent threads called "has_access_device" and are
   // now both calling this function to add the same device token).
   bool retval = g_cws_access_devices[ access_token ].count( device_token );

   if( !retval )
   {
      size_t num_devices = get_num_access_devices( access_token );

      if( num_devices >= c_cws_max_devices )
      {
         string oldest_device;

         // NOTE: Will only remove an existing device
         // if its last access is older than a number
         // of seconds before the current unix time.
         int64_t oldest_tm_val = ( unix_tm_val - 5 );

         const map< string, int64_t >& access_devices = g_cws_access_devices[ access_token ];

         map< string, int64_t >::const_iterator ci = access_devices.begin( );

         while( ci != access_devices.end( ) )
         {
            if( ci->second < oldest_tm_val )
            {
               oldest_device = ci->first;
               oldest_tm_val = ci->second;
            }

            ++ci;
         }

         if( !oldest_device.empty( ) )
         {
            remove_access_device_if_present( access_token, oldest_device );

            num_devices = get_num_access_devices( access_token );
         }
      }

      if( num_devices < c_cws_max_devices )
      {
         retval = true;

         g_cws_access_devices[ access_token ].insert( make_pair( device_token, unix_tm_val ) );

         TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) added device " + device_token + " for access " + access_token );
      }
   }

   return retval;
}

size_t max_sessions( )
{
   size_t maximum_sessions = from_string< size_t >( get_system_variable( e_special_var_cws_max_sessions ) );

   size_t prior_maximum_sessions = maximum_sessions;

   // NOTE: The "@cws_max_sessions" system variable can be
   // used to provide a maximum number of current sessions
   // - if not set (or zero) then will use the default and
   // will not allow more than a hard-coded maximum limit.
   if( !maximum_sessions )
      maximum_sessions = c_cws_max_sessions_default;
   else if( maximum_sessions > c_cws_max_sessions_allowed )
      maximum_sessions = c_cws_max_sessions_allowed;

   if( maximum_sessions != prior_maximum_sessions )
      set_system_variable( e_special_var_cws_max_sessions, to_string( maximum_sessions ) );

   return maximum_sessions;
}

void get_known_devices( const string& access, set< string >& known_devices )
{
   guard g( g_mutex );

   for( auto i = g_cws_known_devices.begin( ); i != g_cws_known_devices.end( ); ++i )
   {
      string pins( i->second );

      vector< string > all_pins;

      split( pins, all_pins );

      for( size_t j = 0; j < all_pins.size( ); j++ )
      {
         if( access == all_pins[ j ] )
         {
            known_devices.insert( i->first );

            break;
         }
      }
   }
}

void store_known_devices( )
{
   ofstream outf( g_cws_device_map_file );

   for( auto i = g_cws_known_devices.begin( ); i != g_cws_known_devices.end( ); ++i )
      outf << i->first << '=' << i->second << '\n';
}

// NOTE: A device's name is what its own browser says it is (such as "Chrome on Windows")
// so is limited to letters, digits, spaces and a few punctuation characters (and cannot
// start or end with a space).
bool is_device_name( const string& name )
{
   if( name.empty( ) || ( name.length( ) > c_device_name_max_length )
    || ( name[ 0 ] == ' ' ) || ( name[ name.length( ) - 1 ] == ' ' ) )
      return false;

   for( size_t i = 0; i < name.length( ); i++ )
   {
      char ch = name[ i ];

      if( !( ( ch >= '0' ) && ( ch <= '9' ) ) && !( ( ch >= 'A' ) && ( ch <= 'Z' ) )
       && !( ( ch >= 'a' ) && ( ch <= 'z' ) ) && ( string( " ()-./_" ).find( ch ) == string::npos ) )
         return false;
   }

   return true;
}

string get_device_name( const string& device )
{
   guard g( g_mutex );

   return ( !g_cws_device_names.count( device ) ? string( ) : g_cws_device_names[ device ] );
}

void set_device_name( const string& device, const string& name )
{
   guard g( g_mutex );

   g_cws_device_names[ device ] = name;

   // NOTE: Names of devices no longer known (other than the "admin" one) are dropped.
   for( auto i = g_cws_device_names.begin( ); i != g_cws_device_names.end( ); )
   {
      if( ( i->first != g_cws_admin_device ) && !g_cws_known_devices.count( i->first ) )
         i = g_cws_device_names.erase( i );
      else
         ++i;
   }

   ofstream outf( g_cws_device_names_file );

   for( auto i = g_cws_device_names.begin( ); i != g_cws_device_names.end( ); ++i )
      outf << i->first << '=' << i->second << '\n';
}

void init_session_info( const string& access, const string& device, const string& session, const string& ip_addr, int64_t now )
{
   guard g( g_mutex );

   size_t maximum_sessions = max_sessions( );

   if( device != g_cws_admin_device )
   {
      if( !g_cws_known_devices.count( device ) )
      {
         g_cws_known_devices.insert( make_pair( device, access ) );

         store_known_devices( );
      }
      else
      {
         string pins( g_cws_known_devices[ device ] );

         if( !pins.empty( ) )
         {
            vector< string > all_pins;

            split( pins, all_pins );

            bool found = false;

            for( size_t i = 0; i < all_pins.size( ); i++ )
            {
               string next_pin( all_pins[ i ] );

               if( access == next_pin )
               {
                  found = true;

                  break;
               }
               else if( next_pin.find( access ) == 1 )
                  throw runtime_error( "*** sessions disallowed for this device ***" );
            }

            if( !found )
            {
               if( !pins.empty( ) )
                  pins += ',';

               pins += access;

               g_cws_known_devices[ device ] = pins;

               store_known_devices( );
            }
         }
      }
   }

   if( !g_session_info.count( session ) )
   {
      // NOTE: If is an "admin" session then terminates
      // all old sessions (which includes "admin" ones)
      // in order to allow this new session. For other
      // users the oldest session is only replaced if
      // it has been idle long enough (as otherwise an
      // active session could be removed by anyone who
      // simply keeps on creating new sessions).
      while( g_session_info.size( ) >= maximum_sessions )
      {
         int64_t oldest = 0;

         string oldest_session;

         for( auto i = g_session_info.begin( ); i != g_session_info.end( ); ++i )
         {
            if( !oldest || ( i->second->last_request < oldest ) )
            {
               oldest_session = i->first;
               oldest = i->second->last_request;
            }
         }

         if( oldest_session.empty( ) )
            throw runtime_error( "unable to find the oldest session in init_session_info" );

         if( ( access != g_cws_admin_token ) && ( oldest > ( now - c_cws_session_idle_seconds ) ) )
            throw runtime_error( "*** maximum allowed sessions already exist ***" );

         TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) replacing idle session "
          + oldest_session + " (last request " + to_string( now - oldest ) + "s ago) for a new one" );

         g_session_info.erase( oldest_session );
      }
   }

   g_session_info[ session ].reset( new session_info );

   g_session_info[ session ]->access = access;
   g_session_info[ session ]->device = device;

   if( access == g_cws_admin_token )
      g_session_info[ session ]->username = c_admin;
   else
      g_session_info[ session ]->username = get_user_name( access );

   g_session_info[ session ]->ip_addr = ip_addr;

   g_session_info[ session ]->init_request = now;
   g_session_info[ session ]->last_request = now;
}

void remove_session_info( const string& session )
{
   guard g( g_mutex );

   if( g_session_info.count( session ) )
      g_session_info.erase( session );
}

bool has_session_info( const string& session )
{
   size_t maximum_sessions = max_sessions( );

   guard g( g_mutex );

   // NOTE: If the maximum number of sessions was
   // reduced then will terminate this session if
   // it is not the "admin" user.
   if( g_session_info.size( ) > maximum_sessions )
   {
      if( g_session_info.count( session )
       && ( g_session_info[ session ]->access != g_cws_admin_token ) )
         g_session_info.erase( session );
   }

   return g_session_info.count( session );
}

void update_session_info( const string& session, const string& ip_addr, int64_t now )
{
   guard g( g_mutex );

   if( g_session_info.count( session ) )
   {
      int64_t previous = g_session_info[ session ]->last_request;

      g_session_info[ session ]->ip_addr = ip_addr;
      g_session_info[ session ]->last_request = now;

      // NOTE: Back in the chat (so alerted again) only once a session asks twice within "c_cws_current_session_seconds" - a tab
      // left out of sight, which a browser lets ask only once a minute, never counts as back (found by review).
      if( now - previous <= c_cws_current_session_seconds )
         g_cws_message_alerts.erase( g_session_info[ session ]->username );
   }
}

void update_session_info( const string& session, const string& user_key )
{
   guard g( g_mutex );

   if( g_session_info.count( session ) )
      g_session_info[ session ]->user_key = user_key;
}

string get_session_info_user_key( const string& session )
{
   guard g( g_mutex );

   string retval;

   if( g_session_info.count( session ) )
      retval = g_session_info[ session ]->user_key;

   return retval;
}

void remove_session_for_device_if_present( const string& access_token, const string& device_token )
{
   guard g( g_mutex );

   string session;

   for( auto i = g_session_info.begin( ); i != g_session_info.end( ); i++ )
   {
      if( ( i->second->access == access_token ) && ( i->second->device == device_token ) )
      {
         session = i->first;

         break;
      }
   }

   if( !session.empty( ) )
      remove_session_info( session );
}

// NOTE: What a request asks for becomes part of command lines that the web session's script runs, where a line break, a quote or one of
// the script's own special characters would be taken as more than a value. So each may only have the characters it needs (2026-12-29) -
// letters and digits, with "p_others" as well.
bool has_only_chars( const string& value, const char* p_others )
{
   bool retval = true;

   for( size_t i = 0; i < value.length( ); i++ )
   {
      char ch = value[ i ];

      if( !( ( ch >= '0' ) && ( ch <= '9' ) ) && !( ( ch >= 'A' ) && ( ch <= 'Z' ) )
       && !( ( ch >= 'a' ) && ( ch <= 'z' ) ) && ( !ch || !strchr( p_others, ch ) ) )
      {
         retval = false;

         break;
      }
   }

   return retval;
}

// NOTE: As "has_only_chars" for what is given to a storage (its fields' values, a search or a method's arguments), being any words - so
// is instead refused for a control character, or one that the script would replace, or if starting with one that it would act upon.
bool is_storage_text( const string& value, bool allow_quotes )
{
   bool retval = true;

   if( !value.empty( ) && strchr( "@*~", value[ 0 ] ) )
      retval = false;

   for( size_t i = 0; retval && ( i < value.length( ) ); i++ )
   {
      unsigned char ch = value[ i ];

      if( ( ch < ' ' ) || ( ch == 0x7f ) || ( ch == '$' ) || ( ch == '%' )
       || ( !allow_quotes && ( ( ch == '"' ) || ( ch == '\\' ) ) ) )
         retval = false;
   }

   return retval;
}

// NOTE: The first of a "messages" request's options unable to be used in a command, or empty if none are. A message's own "text" is not
// one of these (as it is sent as base64) unless it is the name of a room being created.
string invalid_messages_option( map< string, string >& options, bool is_adding_room )
{
   string retval;

   for( auto i = options.begin( ); retval.empty( ) && ( i != options.end( ) ); ++i )
   {
      bool okay = true;

      if( i->first == c_cws_request_messages_create_options_for )
      {
         // NOTE: Can start with this (a message between just the sender and the one named).
         size_t skip = ( i->second[ 0 ] == c_paired_prefix ) ? 1 : 0;

         okay = has_only_chars( i->second.substr( skip ), "!#,-._" );
      }
      else if( i->first == c_cws_request_messages_review_options_from )
      {
         // NOTE: Can start with both of these (which are not then a part of the value).
         size_t skip = 0;

         if( i->second[ skip ] == c_omit_edits )
            ++skip;

         if( i->second[ skip ] == c_with_deletes )
            ++skip;

         okay = has_only_chars( i->second.substr( skip ), "+,-./=_" );
      }
      else if( i->first == c_cws_request_messages_update_options_name )
         okay = has_only_chars( i->second, " &'()+-" );
      else if( ( i->first == c_cws_request_messages_update_options_owner )
       || ( i->first == c_cws_request_messages_update_options_posts )
       || ( i->first == c_cws_request_messages_update_options_closes )
       || ( i->first == c_cws_request_messages_update_options_expiry ) )
         okay = has_only_chars( i->second, "-" );
      else if( is_adding_room && ( i->first == c_cws_request_messages_create_options_text ) )
         okay = has_only_chars( i->second, " #&'()+,-./=_" );

      if( !okay )
         retval = i->first;
   }

   return retval;
}

// NOTE: As above for the options of a "storage-instances" request.
string invalid_instance_option( map< string, string >& options )
{
   string retval;

   for( auto i = options.begin( ); retval.empty( ) && ( i != options.end( ) ); ++i )
   {
      bool okay = true;

      if( i->first == c_storage_module_instance_options_num )
         okay = has_only_chars( i->second, "+-" );
      else if( i->first == c_storage_module_instance_options_path )
         okay = has_only_chars( i->second, "+,-./:=_" );
      else if( i->first == c_storage_module_instance_options_fields )
         okay = has_only_chars( i->second, "+,-./:_" );
      else if( i->first == c_storage_module_instance_options_query )
         okay = is_storage_text( i->second, false );
      else if( i->first == c_storage_module_instance_options_fv_pairs )
         okay = is_storage_text( i->second, true );
      else if( i->first == c_storage_module_instance_options_execute )
      {
         string::size_type pos = i->second.find( ' ' );

         okay = has_only_chars( i->second.substr( 0, pos ), "-._" );

         if( okay && ( pos != string::npos ) )
            okay = is_storage_text( i->second.substr( pos + 1 ), true );
      }

      if( !okay )
         retval = i->first;
   }

   return retval;
}

// NOTE: Waits for the script of this account and device's last session to have ended (2026-12-29) - the last thing it does is to clear
// its "message" variable. One still ending as the next session's script starts would clear the message of that one (which then seems not
// to be running), or take a command meant for it. Once ended the "check" left for it is cleared, as the next script would otherwise start
// by taking that, and then clear a first command arriving just as it did. A script held up for longer than this is not waited for (it
// finds that its session has gone after its current command).
void wait_for_last_script( const string& message_var_name, const string& command_var_name )
{
   for( size_t i = 0; i < c_cws_last_script_checks; i++ )
   {
      if( !has_system_variable( message_var_name ) )
         break;

      msleep( c_cws_last_script_wait_ms );
   }

   if( !has_system_variable( message_var_name ) )
      set_system_variable( command_var_name, "" );
}

// NOTE: A person's "@web.<username>.<device>.*" variables let go for all but their "c_cws_max_devices" devices used most recently
// (2026-12-03) - each device keeps its place in every room it has read, and with each browser ever used they mounted up (thousands
// on a busy node, past what a listing of them can return). A device in a session now is always kept - and one let go that comes
// back just reads its rooms from the start again.
void prune_web_variables( const string& var_prefix, const string& username, const string& device )
{
   set< string > kept;

   kept.insert( device );

   // NOTE: Empty code block for scope purposes.
   {
      guard g( g_mutex );

      for( auto i = g_session_info.begin( ); i != g_session_info.end( ); ++i )
      {
         if( i->second->username == username )
            kept.insert( i->second->device );
      }
   }

   string prefix( var_prefix + username + '.' );

   vector< string > lines;

   split( get_system_variable( prefix + "*" ), lines, '\n' );

   map< string, int64_t > last_used;

   for( size_t i = 0; i < lines.size( ); i++ )
   {
      string::size_type space = lines[ i ].find( ' ' );

      if( ( lines[ i ].find( prefix ) != 0 ) || ( space == string::npos ) )
         continue;

      string name( lines[ i ].substr( prefix.length( ), space - prefix.length( ) ) );
      string value( lines[ i ].substr( space + 1 ) );

      string::size_type dot = name.find( '.' );

      if( dot != c_cws_device_length )
         continue;

      string var_device( name.substr( 0, dot ) );
      string var_suffix( name.substr( dot ) );

      int64_t when = 0;

      if( !value.empty( ) && ( value.find_first_not_of( "0123456789" ) == string::npos ) )
      {
         // NOTE: A room's place is the unique of the message last read (Unix time and three more digits).
         if( ( var_suffix.length( ) == 8 ) && ( var_suffix[ 1 ] == '0' )
          && ( var_suffix.find_first_not_of( "0123456789", 1 ) == string::npos ) && ( value.length( ) > 3 ) )
            when = from_string< int64_t >( value.substr( 0, value.length( ) - 3 ) );
         else if( var_suffix == c_web_started_suffix )
            when = from_string< int64_t >( value );
      }

      if( !last_used.count( var_device ) || ( when > last_used[ var_device ] ) )
         last_used[ var_device ] = when;
   }

   vector< pair< int64_t, string > > others;

   for( auto i = last_used.begin( ); i != last_used.end( ); ++i )
   {
      if( !kept.count( i->first ) )
         others.push_back( make_pair( i->second, i->first ) );
   }

   if( kept.size( ) + others.size( ) <= c_cws_max_devices )
      return;

   sort( others.rbegin( ), others.rend( ) );

   for( size_t i = 0; i < others.size( ); i++ )
   {
      if( kept.size( ) < c_cws_max_devices )
         kept.insert( others[ i ].second );
      else
      {
         set_system_variable( prefix + others[ i ].second + ".*", "" );

         TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) pruned device " + others[ i ].second + " for username " + username );
      }
   }
}

void remove_all_sessions_for_access( const string& access_token )
{
   vector< string > sessions;
   vector< string > usernames;
   vector< string > devices;

   // NOTE: Empty code block for scope purposes.
   {
      guard g( g_mutex );

      for( auto i = g_session_info.begin( ); i != g_session_info.end( ); )
      {
         if( i->second->access == access_token )
         {
            sessions.push_back( i->first );
            usernames.push_back( i->second->username );
            devices.push_back( i->second->device );

            i = g_session_info.erase( i );
         }
         else
            i++;
      }
   }

   string var_prefix( get_special_var_name( e_special_var_web ) + '.' );

   // NOTE: Each session is cleaned up as it would be when terminated
   // (including forcing its "web_session" script to finish).
   for( size_t i = 0; i < sessions.size( ); i++ )
   {
      string name_and_device( var_prefix + usernames[ i ] + '.' + devices[ i ] );

      set_system_variable( name_and_device + c_web_session_suffix, "" );
      set_system_variable( name_and_device + c_web_started_suffix, "" );
      set_system_variable( name_and_device + c_web_storage_suffix, "" );

      // NOTE: Its "message" is left for it to clear (2026-12-29) so that
      // a sign in straight after knows that it is still ending.
      if( has_system_variable( name_and_device + c_web_message_suffix ) )
         set_system_variable( name_and_device + c_web_command_suffix, g_web_session_check );

      file_remove( g_temporary_directory + '/' + sessions[ i ] + c_tmp_file_ext );

      remove_access_device_if_present( access_token, devices[ i ] );
   }
}

struct cws_active_command
{
   cws_active_command( bool lock_for_admin )
   {
      guard g( g_mutex );

      if( lock_for_admin )
      {
         for( size_t i = 0; i < c_admin_lock_attempts; i++ )
         {
            if( !g_cws_active_commands )
               break;

            msleep( c_admin_retry_timeout );
         }

         if( g_cws_active_commands )
            throw runtime_error( "timed out trying to lock for administration" );

         g_cws_admin_locked = true;
      }

      ++g_cws_active_commands;
   }

   ~cws_active_command( )
   {
      --g_cws_active_commands;
   }
};

// NOTE: The key for a person's alerts, made if they have none yet and "make" - or empty (2026-11-17: calls ringing a phone).
// None for a name with anything but letters, digits, "." "_" and "-" - a "*" or "?" would match other variables (found by review).
string get_alerts_key( const string& username, bool make )
{
   guard g( g_mutex );

   string key;

   if( !username.empty( ) && ( username.find_first_not_of(
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-" ) == string::npos ) )
   {
      string var_name( string( c_cws_alerts_key_prefix ) + username );

      key = get_system_variable( var_name );

      if( key.empty( ) && make )
      {
         sha256 hash( uuid( ).as_string( ) + uuid( ).as_string( ) );

         key = hash.get_digest_as_string( );

         set_system_variable( ">" + var_name, key );
      }
   }

   return key;
}

// NOTE: A person's alerts key let go, as their account is removed - otherwise someone later given the same name would get the old
// topic, which the first person's phone may still be subscribed to (found by review, 2026-11-17).
void remove_alerts_key( const string& username )
{
   if( !get_alerts_key( username, false ).empty( ) )
      set_system_variable( ">" + string( c_cws_alerts_key_prefix ) + username, "" );
}

// NOTE: The ntfy topic for an alerts key - worked out once ("ntfy_topic" hardens it, so many rounds), then remembered (found by
// review, 2026-11-17: every "alerts" and every ring hashed it again).
string alerts_topic( const string& key )
{
   static map< string, string > topics;

   guard g( g_mutex );

   if( !topics.count( key ) )
      topics[ key ] = ntfy_topic( key );

   return topics[ key ];
}

// NOTE: Whether "caller" may ring now in "room" - not if they rang there within "c_cws_ring_seconds" - taking the ring if so. Rings
// long past are let go as each is taken.
bool take_ring( const string& caller, const string& room, int64_t now )
{
   static map< string, int64_t > last_rings;

   guard g( g_mutex );

   string key( caller + ' ' + room );

   bool okay = !last_rings.count( key ) || ( now >= ( last_rings[ key ] + c_cws_ring_seconds ) );

   if( okay )
   {
      for( auto i = last_rings.begin( ); i != last_rings.end( ); )
      {
         if( now >= ( i->second + c_cws_ring_seconds ) )
            i = last_rings.erase( i );
         else
            ++i;
      }

      last_rings[ key ] = now;
   }

   return okay;
}

// NOTE: Whether one of "username"'s sessions made a request within "c_cws_current_session_seconds" - in the chat now.
bool has_current_session( const string& username, int64_t now )
{
   guard g( g_mutex );

   for( auto i = g_session_info.begin( ); i != g_session_info.end( ); ++i )
   {
      if( ( i->second->username == username ) && ( i->second->last_request >= ( now - c_cws_current_session_seconds ) ) )
         return true;
   }

   return false;
}

// NOTE: Message alerts sent apart from the request - each is a "curl" to the ntfy server, which may take seconds, and the post would
// otherwise wait for them all (and time out).
class cws_message_alerts : public thread
{
   public:
   cws_message_alerts( const vector< string >& keys, const string& sender )
    :
    keys( keys ),
    sender( sender )
   {
   }

   void on_start( )
   {
      string title( "Message" );
      string priority( "low" );
      string tags( "speech_balloon" );

      for( size_t i = 0; i < keys.size( ); i++ )
      {
         bool sent = true;

         try
         {
            send_ntfy_message( keys[ i ], "New message from " + sender, &title, &priority, &tags, &sent );
         }
         catch( exception& x )
         {
            TRACE_LOG( TRACE_INITIAL | TRACE_SESSION, string( "(web_session) message alert failed: " ) + x.what( ) );
         }
      }

      delete this;
   }

   private:
   vector< string > keys;

   string sender;
};

// NOTE: A message's alert, on their phone (2026-12-09: a "quieter" one than a call's, saying only who sent it) - to each of "people"
// but the sender who has set their phone up for alerts, is not in the chat now, and has had none for "room" since they last were.
void send_message_alerts( const string& sender, const string& room, const vector< string >& people, int64_t now )
{
   string server( get_ntfy_server( ) );

   if( server.empty( ) || ( server == g_none_var ) )
      return;

   vector< string > keys;

   for( size_t i = 0; i < people.size( ); i++ )
   {
      string person( people[ i ] );

      if( person.empty( ) || ( person == sender ) || has_current_session( person, now ) )
         continue;

      string key( get_alerts_key( person, false ) );

      if( key.empty( ) )
         continue;

      guard g( g_mutex );

      if( !g_cws_message_alerts[ person ].insert( room ).second )
         continue;

      keys.push_back( key );
   }

   if( !keys.empty( ) )
      ( new cws_message_alerts( keys, sender ) )->start( );
}

// NOTE: The answers to key exchanges waiting for their devices - by the id the device asks with (its one-off public key), each with
// who it is for and when it lapses.
struct handover
{
   string for_user;
   string left_by;
   string answer;

   int64_t until;
};

enum handover_result
{
   e_handover_result_left,
   e_handover_result_taken,
   e_handover_result_too_many
};

map< string, handover > g_cws_handovers;

// NOTE: Those lapsed let go - with "g_mutex" held.
void prune_handovers( int64_t now )
{
   for( auto i = g_cws_handovers.begin( ); i != g_cws_handovers.end( ); )
   {
      if( now >= i->second.until )
         i = g_cws_handovers.erase( i );
      else
         ++i;
   }
}

// NOTE: "answer" left under "id" for "for_user" by "left_by". One left again under the same id (the code scanned again) takes
// the other's place - but only by whoever left it, or the administrator, so someone who has seen another's code can't replace
// what was left for them (found by review, 2026-11-19). At most a hundred waiting, and three left by anyone but the administrator
// - so no one can take every place.
handover_result leave_handover( const string& id,
 const string& for_user, const string& answer, const string& left_by, bool is_admin, int64_t now )
{
   guard g( g_mutex );

   prune_handovers( now );

   handover_result result = e_handover_result_left;

   auto i = g_cws_handovers.find( id );

   if( i != g_cws_handovers.end( ) )
   {
      if( !is_admin && ( i->second.left_by != left_by ) )
         result = e_handover_result_taken;
   }
   else if( g_cws_handovers.size( ) >= c_cws_handover_most )
      result = e_handover_result_too_many;
   else if( !is_admin )
   {
      size_t num_left = 0;

      for( i = g_cws_handovers.begin( ); i != g_cws_handovers.end( ); ++i )
      {
         if( i->second.left_by == left_by )
            ++num_left;
      }

      if( num_left >= c_cws_handover_most_each )
         result = e_handover_result_too_many;
   }

   if( result == e_handover_result_left )
   {
      handover& left = g_cws_handovers[ id ];

      left.for_user = for_user;
      left.left_by = left_by;
      left.answer = answer;
      left.until = now + c_cws_handover_seconds;
   }

   return result;
}

// NOTE: The answer left under "id", if it is for "username" - handed over once, so it is then gone - or empty.
string take_handover( const string& id, const string& username, int64_t now )
{
   guard g( g_mutex );

   prune_handovers( now );

   string answer;

   auto i = g_cws_handovers.find( id );

   if( ( i != g_cws_handovers.end( ) ) && ( i->second.for_user == username ) )
   {
      answer = i->second.answer;

      g_cws_handovers.erase( i );
   }

   return answer;
}

// NOTE: When each was added - by the one added and then the one adding, so all who added one person are together.
map< pair< string, string >, int64_t > g_cws_added;

// NOTE: Those lapsed let go - with "g_mutex" held.
void prune_added( int64_t now )
{
   for( auto i = g_cws_added.begin( ); i != g_cws_added.end( ); )
   {
      if( now >= ( i->second + c_cws_added_seconds ) )
         i = g_cws_added.erase( i );
      else
         ++i;
   }
}

// NOTE: "by" has added "name" now (again, only its time renewed) - false if too many are kept already.
bool note_added( const string& by, const string& name, int64_t now )
{
   guard g( g_mutex );

   prune_added( now );

   pair< string, string > key( name, by );

   if( !g_cws_added.count( key ) )
   {
      if( g_cws_added.size( ) >= c_cws_added_most )
         return false;

      size_t num_by = 0;

      for( auto i = g_cws_added.begin( ); i != g_cws_added.end( ); ++i )
      {
         if( i->first.second == by )
            ++num_by;
      }

      if( num_by >= c_cws_added_most_each )
         return false;
   }

   g_cws_added[ key ] = now;

   return true;
}

// NOTE: Who has added "name" in the last "within" seconds, in order of name.
vector< string > added_within( const string& name, int64_t within, int64_t now )
{
   guard g( g_mutex );

   prune_added( now );

   vector< string > names;

   for( auto i = g_cws_added.lower_bound( make_pair( name, string( ) ) ); i != g_cws_added.end( ) && ( i->first.first == name ); ++i )
   {
      if( i->second >= ( now - within ) )
         names.push_back( i->first.second );
   }

   return names;
}

// NOTE: The shape "irc_join" gives a username - three to twelve of "a-z", "0-9" and "-", starting with a letter and not ending with
// a hyphen.
inline bool is_contact_name( const string& s )
{
   return ( s.length( ) >= 3 ) && ( s.length( ) <= 12 ) && ( s[ 0 ] >= 'a' ) && ( s[ 0 ] <= 'z' ) && ( s[ s.length( ) - 1 ] != '-' )
    && ( s.find_first_not_of( "abcdefghijklmnopqrstuvwxyz0123456789-" ) == string::npos );
}

// NOTE: The room each person is typing in, and when they last said so (2026-12-14) - one room each, as one box is typed in at a time.
map< string, pair< string, int64_t > > g_cws_typing;

// NOTE: "name" is typing in "room" now.
void note_typing( const string& name, const string& room, int64_t now )
{
   guard g( g_mutex );

   g_cws_typing[ name ] = make_pair( room, now );
}

// NOTE: "name" has stopped typing in "room" - posted there, or emptied the box.
void clear_typing( const string& name, const string& room )
{
   guard g( g_mutex );

   auto i = g_cws_typing.find( name );

   if( ( i != g_cws_typing.end( ) ) && ( i->second.first == room ) )
      g_cws_typing.erase( i );
}

// NOTE: Who is typing in "room" - those lapsed let go.
set< string > typing_in( const string& room, int64_t now )
{
   guard g( g_mutex );

   set< string > names;

   for( auto i = g_cws_typing.begin( ); i != g_cws_typing.end( ); )
   {
      if( now >= ( i->second.second + c_cws_typing_seconds ) )
         i = g_cws_typing.erase( i );
      else
      {
         if( i->second.first == room )
            names.insert( i->first );

         ++i;
      }
   }

   return names;
}

// NOTE: The call ringing for each person (2026-12-21) - who is calling, in which direct message, until when, and whether it was declined
// (kept so the caller is told). Only that someone calls is known here - the call itself is sealed between the two.
struct ringing_call
{
   string caller;
   string room;

   int64_t until;

   bool declined;
};

map< string, ringing_call > g_cws_ringing;

// NOTE: Rings lapsed let go - with "g_mutex" held.
void rings_lapsed( int64_t now )
{
   for( auto i = g_cws_ringing.begin( ); i != g_cws_ringing.end( ); )
   {
      if( now >= i->second.until )
         i = g_cws_ringing.erase( i );
      else
         ++i;
   }
}

// NOTE: "caller" ringing "callee" in "room" now - in place of any ring they had.
void ring_keep( const string& callee, const string& caller, const string& room, int64_t now )
{
   guard g( g_mutex );

   rings_lapsed( now );

   ringing_call& ringing( g_cws_ringing[ callee ] );

   ringing.caller = caller;
   ringing.room = room;
   ringing.until = now + c_cws_ringing_seconds;
   ringing.declined = false;
}

// NOTE: The call ringing for "callee" as "<room> <caller> <seconds left>", or "" for none (or one declined).
string ring_for( const string& callee, int64_t now )
{
   guard g( g_mutex );

   rings_lapsed( now );

   string ring;

   auto i = g_cws_ringing.find( callee );

   if( ( i != g_cws_ringing.end( ) ) && !i->second.declined )
      ring = i->second.room + ' ' + i->second.caller + ' ' + to_string( i->second.until - now );

   return ring;
}

// NOTE: Whether the ring "caller" began in "room" for "callee" is "ringing" or "declined" - or "" if cleared or lapsed.
string ring_state( const string& callee, const string& caller, const string& room, int64_t now )
{
   guard g( g_mutex );

   rings_lapsed( now );

   string state;

   auto i = g_cws_ringing.find( callee );

   if( ( i != g_cws_ringing.end( ) ) && ( i->second.caller == caller ) && ( i->second.room == room ) )
      state = i->second.declined ? "declined" : "ringing";

   return state;
}

// NOTE: The ring in "room" between "username" and "other" cleared by its caller (answered, ended or given up), or declined by the one
// called - kept for the caller to be told. One or the other: the two calling at once, the one who gives up their own call for the
// other's clears their ring, and doesn't decline the other's.
void ring_clear( const string& username, const string& other, const string& room )
{
   guard g( g_mutex );

   auto i = g_cws_ringing.find( other );

   if( ( i != g_cws_ringing.end( ) ) && ( i->second.caller == username ) && ( i->second.room == room ) )
   {
      g_cws_ringing.erase( i );

      return;
   }

   i = g_cws_ringing.find( username );

   if( ( i != g_cws_ringing.end( ) ) && ( i->second.caller == other ) && ( i->second.room == room ) )
      i->second.declined = true;
}

// NOTE: Where an old phone and a new one meet ("c_cws_move_open_seconds") - by the id made from the old phone's code. "owner" and
// "proof" are the hashes of the two phones' secrets, "key" the new phone's one-off public key.
struct move_place
{
   move_place( ) : is_taken( false ), is_contested( false ), until( 0 ) { }

   string opened_by;

   string owner;
   string key;
   string proof;

   string bundle;
   string report;

   bool is_taken;
   bool is_contested;

   int64_t until;
};

enum move_open_result
{
   e_move_open_result_opened,
   e_move_open_result_in_use,
   e_move_open_result_too_many
};

map< string, move_place > g_cws_moves;

bool is_move_hex( const string& value )
{
   return ( value.length( ) == 64 ) && ( value.find_first_not_of( "0123456789abcdef" ) == string::npos );
}

bool is_move_sealed( const string& value, size_t max_length )
{
   return !value.empty( ) && ( value.length( ) <= max_length ) && ( value.find_first_not_of( "0123456789abcdef." ) == string::npos );
}

string move_option( const map< string, string >& options, const char* name )
{
   map< string, string >::const_iterator i = options.find( name );

   return ( i == options.end( ) ) ? string( ) : i->second;
}

// NOTE: Those lapsed let go - with "g_mutex" held.
void prune_moves( int64_t now )
{
   for( auto i = g_cws_moves.begin( ); i != g_cws_moves.end( ); )
   {
      if( now >= i->second.until )
         i = g_cws_moves.erase( i );
      else
         ++i;
   }
}

// NOTE: A place opened by "opened_by" - any it opened before let go, as a phone shows one code at a time. One already open under
// the id for someone else is left as it is, so a photo of another's code can't be used to take their place.
move_open_result open_move( const string& id, const string& owner, const string& opened_by, int64_t now )
{
   guard g( g_mutex );

   prune_moves( now );

   auto found = g_cws_moves.find( id );

   if( ( found != g_cws_moves.end( ) ) && ( found->second.opened_by != opened_by ) )
      return e_move_open_result_in_use;

   for( auto i = g_cws_moves.begin( ); i != g_cws_moves.end( ); )
   {
      if( i->second.opened_by == opened_by )
         i = g_cws_moves.erase( i );
      else
         ++i;
   }

   if( g_cws_moves.size( ) >= c_cws_move_most )
      return e_move_open_result_too_many;

   move_place& place = g_cws_moves[ id ];

   place.opened_by = opened_by;
   place.owner = owner;
   place.until = now + c_cws_move_open_seconds;

   return e_move_open_result_opened;
}

// NOTE: What the two phones ask of a place, neither signed in. The old phone, with its secret ("owner"): how it stands (GET) -
// "waiting", "answered <key>", "moving", "taken", "contested" or "done <report>" (the place then gone) - and leaving what it moves
// (POST, "bundle"). The new phone: answering the code (POST, "key" and the hash of its secret as "proof"), collecting what was left
// for it (GET, its secret as "proof") - handed over once - and saying how it went (POST, "proof" and "report"). A second phone
// answering marks the place, and nothing more is handed over from it. Empty with no error - nothing (yet).
string move_request( bool is_post, const map< string, string >& options, int64_t now, string& error )
{
   string response;

   string id( move_option( options, c_cws_request_move_options_id ) );
   string key( move_option( options, c_cws_request_move_options_key ) );
   string owner( move_option( options, c_cws_request_move_options_owner ) );
   string proof( move_option( options, c_cws_request_move_options_proof ) );
   string bundle( move_option( options, c_cws_request_move_options_bundle ) );
   string report( move_option( options, c_cws_request_move_options_report ) );

   size_t num_options = options.size( );

   // FUTURE: These messages should be handled as server string messages.
   string invalid( "Invalid options for move." );
   string lapsed( "That code has lapsed - show a new one on the old device." );

   if( !is_move_hex( id ) || ( !owner.empty( ) && !is_move_hex( owner ) ) || ( !key.empty( ) && !is_move_hex( key ) )
    || ( !proof.empty( ) && !is_move_hex( proof ) ) || ( !bundle.empty( ) && !is_move_sealed( bundle, c_cws_move_bundle_max ) )
    || ( !report.empty( ) && !is_move_sealed( report, c_cws_move_report_max ) ) )
      error = invalid;
   else
   {
      guard g( g_mutex );

      prune_moves( now );

      auto i = g_cws_moves.find( id );

      if( i == g_cws_moves.end( ) )
         error = lapsed;
      else
      {
         move_place& place = i->second;

         if( !owner.empty( ) )
         {
            if( sha256( owner ).get_digest_as_string( ) != place.owner )
               error = lapsed;
            else if( !is_post && ( num_options == 2 ) )
            {
               if( place.is_contested )
                  response = "contested";
               else if( !place.report.empty( ) )
               {
                  response = "done " + place.report;

                  g_cws_moves.erase( i );
               }
               else if( place.is_taken )
                  response = "taken";
               else if( !place.bundle.empty( ) )
                  response = "moving";
               else if( !place.key.empty( ) )
                  response = "answered " + place.key;
               else
                  response = "waiting";
            }
            else if( is_post && ( num_options == 3 ) && !bundle.empty( ) )
            {
               if( place.key.empty( ) || place.is_contested || place.is_taken || !place.bundle.empty( ) )
                  // FUTURE: This message should be handled as a server string message.
                  error = "Nothing can be moved with that code now - start again on the old device.";
               else
                  place.bundle = bundle;
            }
            else
               error = invalid;
         }
         else if( is_post && ( num_options == 3 ) && !key.empty( ) && !proof.empty( ) )
         {
            if( place.key.empty( ) )
            {
               place.key = key;
               place.proof = proof;

               place.until = now + c_cws_move_seconds;
            }
            else if( ( place.key != key ) || ( place.proof != proof ) )
            {
               // NOTE: Not once the bundle is collected, so a late answer can't hide a move that finished.
               if( !place.is_taken )
                  place.is_contested = true;

               // FUTURE: This message should be handled as a server string message.
               error = "Another device answered this code first - start again on the old device.";
            }
         }
         else if( !proof.empty( ) && ( place.key.empty( ) || ( sha256( proof ).get_digest_as_string( ) != place.proof ) ) )
            error = lapsed;
         else if( !is_post && ( num_options == 2 ) && !proof.empty( ) )
         {
            if( place.is_contested )
               // FUTURE: This message should be handled as a server string message.
               error = "Another device answered this code too, so nothing was moved - start again on the old device.";
            else if( !place.bundle.empty( ) )
            {
               response = place.bundle;

               place.bundle.erase( );
               place.is_taken = true;
            }
         }
         else if( is_post && ( num_options == 3 ) && !proof.empty( ) && !report.empty( ) )
         {
            if( !place.is_taken || !place.report.empty( ) )
               error = invalid;
            else
               place.report = report;
         }
         else
            error = invalid;
      }
   }

   return response;
}

// NOTE: The other person in "room" if it is a direct message between "caller" and just one other - named "/<a>/<b>" (the two in
// order) with exactly the two as its members - or empty.
string ring_other_person( const string& caller, const string& room )
{
   string other;

   if( ( room.length( ) == 7 ) && ( room.find_first_not_of( "0123456789" ) == string::npos ) )
   {
      string name( get_system_variable( "@irc_names_" + room ) );
      string users( get_system_variable( "@irc_users_" + room ) );

      string::size_type pos = ( ( name.length( ) >= 3 ) && ( name[ 0 ] == '/' ) ) ? name.find( '/', 1 ) : string::npos;

      if( pos != string::npos )
      {
         string first( name.substr( 1, pos - 1 ) );
         string second( name.substr( pos + 1 ) );

         if( first == caller )
            other = second;
         else if( second == caller )
            other = first;

         if( ( other == caller ) || ( other.find( '/' ) != string::npos )
          || ( ( users != ( '@' + first + '@' + second ) ) && ( users != ( '@' + second + '@' + first ) ) ) )
            other.erase( );
      }
   }

   return other;
}

// NOTE: "str" from an address, URL-decoded - "%" and two hex digits as the character they stand for, anything else as it is.
string url_decoded( const string& str )
{
   string s;

   for( size_t i = 0; i < str.size( ); i++ )
   {
      if( ( str[ i ] == '%' ) && ( ( i + 2 ) < str.size( ) )
       && isxdigit( ( unsigned char )str[ i + 1 ] ) && isxdigit( ( unsigned char )str[ i + 2 ] ) )
      {
         s += ( char )( ( hex_nibble( str[ i + 1 ] ) << 4 ) | hex_nibble( str[ i + 2 ] ) );

         i += 2;
      }
      else
         s += str[ i ];
   }

   return s;
}

// NOTE: Whether "user" is one of "room"'s members - its "@irc_users_<room>" is each member's name after an '@'.
bool is_room_member( const string& user, const string& room )
{
   bool rc = false;

   if( !user.empty( ) && ( room.length( ) == 7 ) && ( room.find_first_not_of( "0123456789" ) == string::npos ) )
   {
      string users( get_system_variable( "@irc_users_" + room ) );

      rc = ( ( users + '@' ).find( '@' + user + '@' ) != string::npos );
   }

   return rc;
}

// NOTE: The LiveKit room a node's room has its group calls in - named by the node, from the room's number and the LiveKit
// secret, so a token is only ever for the room its member asked as, and LiveKit never learns the room's number.
string livekit_room_name( const string& secret, const string& room )
{
   unsigned char buffer[ c_sha256_digest_size ];

   hmac_sha256( secret, "ciyam call " + room, buffer );

   return lower( hex_encode( buffer, c_sha256_digest_size ) ).substr( 0, 32 );
}

// NOTE: A LiveKit access token (a JWT signed HS256 with the API secret) to join "livekit_room" - to publish and subscribe, and
// for "c_cws_call_seconds". The identity is the user's name and the device's first eight characters, so the same person on two
// devices is two participants (LiveKit lets an identity in only once), and the name shown is the user's name.
string livekit_token( const string& api_key, const string& secret,
 const string& livekit_room, const string& user, const string& device, int64_t now )
{
   string header( "{\"alg\":\"HS256\",\"typ\":\"JWT\"}" );

   string claims( "{\"iss\":\"" + escaped_json( api_key ) + "\",\"sub\":\"" + escaped_json( user + '#' + device.substr( 0, 8 ) )
    + "\",\"name\":\"" + escaped_json( user ) + "\",\"nbf\":" + to_string( now - 10 ) + ",\"exp\":" + to_string( now + c_cws_call_seconds )
    + ",\"video\":{\"room\":\"" + livekit_room + "\",\"roomJoin\":true,\"canPublish\":true,\"canSubscribe\":true,\"canPublishData\":true}}" );

   string body( base64::encode( header, true ) + '.' + base64::encode( claims, true ) );

   unsigned char buffer[ c_sha256_digest_size ];

   hmac_sha256( secret, body, buffer );

   return body + '.' + base64::encode( buffer, c_sha256_digest_size, true );
}

bool is_pin_token( const string& token )
{
   bool rc = true;

   for( size_t i = 0; i < token.length( ); i++ )
   {
      if( ( token[ i ] < '0' ) || ( token[ i ] > '9' ) )
      {
         rc = false;

         break;
      }
   }

   return rc;
}

string create_or_check_device( const string* p_device = 0, bool* p_locked = 0 )
{
   string device( p_device ? *p_device : uuid( ).as_string( ).substr( 0, c_cws_device_length ) );

   // NOTE: Creates the "admin" device file
   // if is not already found (which should
   // only occur before the system identity
   // has been created).
   if( g_cws_admin_device.empty( ) )
   {
      if( p_device )
         throw runtime_error( "unexpected 'create_or_check_device' call without admin device" );

      temp_umask tum( 077 );

      write_file( c_web_device_name_admin, device );

      g_cws_admin_device = device;
   }
   else
   {
      // NOTE: First removes a number of characters from the end
      // of the device string and then hashes the smaller string
      // with the system identity string in order to append back
      // the identical number of characters from the hash digest
      // (which ensures that this device string is verifiable by
      // repeating the same process).
      device.erase( c_cws_device_length - c_cws_device_replen );

      string identity( get_check_identity( ) );

      if( identity.empty( ) )
      {
         if( p_locked )
            *p_locked = true;
         else
            throw runtime_error( "system identity is not available" );
      }

      sha256 hash( device + identity );

      device += hash.get_digest_as_string( ).substr( 0, c_cws_device_replen );
   }

   return device;
}

bool verify_whether_device_is_valid( const string& access, const string& device, bool* p_is_blocked = 0 )
{
   guard g( g_mutex );

   bool retval = false;

   if( device.length( ) == c_cws_device_length )
   {
      if( device == g_cws_admin_device )
         retval = true;
      else
      {
         bool locked = false;

         // NOTE: Need to check known devices just
         // in case access using this PIN has been
         // specifically blocked.
         if( g_cws_known_devices.count( device ) )
         {
            string pins( g_cws_known_devices[ device ] );

            vector< string > all_pins;

            split( pins, all_pins );

            retval = true;

            for( size_t i = 0; i < all_pins.size( ); i++ )
            {
               string::size_type pos = all_pins[ i ].find( access );

               if( pos != string::npos )
               {
                  if( pos == 1 )
                  {
                     retval = false;

                     if( p_is_blocked )
                        *p_is_blocked = true;
                  }

                  break;
               }
            }
         }
         else
         {
            // NOTE: If the system identity is locked (and no identity
            // check file exists) will just have to assume any devices
            // are valid (which should not matter as very few commands
            // other than "unlock" will be able to be performed whilst
            // the system remains locked).
            string check( create_or_check_device( &device, &locked ) );

            if( locked || ( check == device ) )
               retval = true;
         }
      }
   }

   return retval;
}

string create_access_token(
 const string& file_prefix, printable_type ptype, const string* p_suffix = 0 )
{
   guard g( g_mutex );

   bool okay = false;

   string suffix( p_suffix ? *p_suffix : string( ) );

   string token_file_prefix( file_prefix );

   if( token_file_prefix.empty( ) )
      throw runtime_error( "unexpected empty file prefix" );

   if( token_file_prefix[ token_file_prefix.length( ) - 1 ] != '_' )
      token_file_prefix += '_';

   bool suffix_supplied = !suffix.empty( );

   size_t len = ( ptype == e_printable_type_numeric ) ? c_cws_access_length : c_cws_secret_length;

   for( size_t i = 0; i < c_max_token_create_attempts; i++ )
   {
      if( !suffix_supplied )
      {
         suffix = random_characters( len, 0, ptype );

         if( suffix.length( ) == c_cws_secret_length )
         {
            suffix[ 3 ] = '-';
            suffix[ 8 ] = '-';
         }
      }

      if( ( suffix == c_admin ) || ( suffix == c_invalid ) )
         continue;

      if( ptype == e_printable_type_numeric )
      {
         if( has_user_info( suffix ) )
            continue;

         okay = true;

         add_new_user_info( suffix );
      }
      else
      {
         string token_file( token_file_prefix + suffix );

         if( file_exists( token_file ) )
            continue;

         okay = true;

         file_touch( token_file, 0, true );
      }

      break;
   }

   if( !okay )
      throw runtime_error( "was unable to create an access token" );

   return suffix;
}

void remove_web_access( const string& token, const string& token_file )
{
   guard g( g_mutex );

   if( file_exists( token_file ) )
   {
      string old_token( opt_buffer_file( token_file ) );

      file_remove( token_file );

      if( !old_token.empty( )
       && ( old_token.length( ) < ( c_sha256_digest_size * 2 ) ) )
      {
         string old_token_file( token_file );

         replace( old_token_file, token, old_token );

         file_remove( old_token_file );
      }
   }
}

bool has_web_session_access_token( const string& token,
 const string& token_file, const string& credentials, string& pin )
{
   guard g( g_mutex );

   bool retval = false;

   temp_umask tum( 077 );

   if( token == c_admin )
   {
      if( !file_exists( token_file ) )
      {
         if( pin.empty( ) )
         {
            string force_pin( replaced( token_file, c_admin, c_force ) );

            if( file_exists( force_pin ) )
            {
               pin = opt_buffer_file( force_pin );

               file_remove( force_pin );
            }

            if( pin.empty( ) || !is_pin_token( pin ) )
            {
               pin = c_invalid;

               while( pin == c_invalid )
                  pin = random_characters( 5, 0, e_printable_type_numeric );
            }
         }

         ofstream outf( token_file.c_str( ), ios::out );

         outf << pin;

         outf.close( );

         if( outf.good( ) )
         {
            retval = true;

            g_cws_admin_token = pin;

            string token_pin_file( token_file.substr( 0, token_file.rfind( '_' ) ) + '_' + pin );

            file_touch( token_pin_file, 0, true );

            set_system_variable( e_special_var_utm_web_reset, c_false_value );
         }
      }
   }
   else
   {
      bool has_token = false;
      bool is_not_empty = false;

      bool is_pin = is_pin_token( token );

      has_token = file_exists( token_file );

      if( has_token )
         is_not_empty = file_size( token_file );

      if( is_pin && !has_token )
         has_token = has_user_info( token, &is_not_empty );

      if( is_pin && is_not_empty )
      {
         // NOTE: Credentials for an account which already has a password are a reset using the words its keys
         // were made from if they include a keys guard check (otherwise they are just ignored as before).
         if( !credentials.empty( ) && ( credentials.find( ':' ) != credentials.rfind( ':' ) ) )
            reset_password_with_words( token, credentials );

         retval = true;
      }
      else
      {
         if( !is_pin )
         {
            string prefix( c_web_access_prefix );

            string suffix;

            if( is_not_empty )
               suffix = buffer_file( token_file );

            if( has_token )
            {
               // NOTE: It is expected that a "create user" command (using the
               // "secret" option) had been issued previously so now create an
               // nameless access "PIN" (and also sets a system variable using
               // the name "@cws_token_<token>" to the PIN so any applications
               // can find it assuming they had recorded the "token" before).
               pin = create_access_token( prefix, e_printable_type_numeric, &suffix );

               file_remove( token_file );

               string cws_token_var_name(
                get_special_var_name( e_special_var_cws_token ) );

               set_system_variable( cws_token_var_name + '_' + token, pin );

               retval = true;
            }
         }
         else
         {
            if( credentials.empty( ) )
            {
               if( has_token )
               {
                  pin = token;

                  retval = true;
               }
            }
            else
            {
               string::size_type pos = credentials.find( ':' );

               if( pos == string::npos )
                  throw runtime_error( "requires 'passwd=<user>:<password>' (in base64) for credentials" );

               string name, password;

               name = credentials.substr( 0, pos );
               password = credentials.substr( pos + 1 );

               // NOTE: Credentials for a reset with words cannot claim an account that has no password
               // (such as one just reset) but its check is still verified and used up before refusing.
               if( password.find( ':' ) != string::npos )
                  reset_password_with_words( token, credentials );

               if( name == c_ciyam_tag )
                  // FUTURE: This message should be handled as a server string message.
                  throw runtime_error( "The user name '" + name + "' is reserved." );

               if( ( name != c_admin ) && has_user_name( name ) )
                  // FUTURE: This message should be handled as a server string message.
                  throw runtime_error( "The user name '" + name + "' has been taken." );

               string pwd_hash( sha256( password ).get_digest_as_string( ) );

               if( name != c_admin )
                  set_new_user_info( token, name, pwd_hash );
               else
               {
                  ofstream outf( token_file );

                  outf << pwd_hash;
               }

               retval = true;
            }
         }
      }
   }

   return retval;
}

const sio_graph& get_meta_data( const string& model_name )
{
   guard g( g_mutex );

   if( !g_model_meta_data.count( model_name ) )
   {
      string model_sio_file( model_name + ".fcgi.sio" );

      if( !file_exists( model_sio_file ) )
         throw runtime_error( "structured I/O file '" + model_sio_file + "' was not found" );

      ifstream inpf( model_sio_file.c_str( ) );

      sio_reader reader( inpf );

      g_model_meta_data.insert( make_pair( model_name, new sio_graph( reader ) ) );
   }

   return *g_model_meta_data[ model_name ];
}

void process_messages_response( string& response, bool needs_decoding,
 bool is_json_format, const string& room_from, map< string, string >& user_extras, const set< string >& typing_users )
{
   vector< string > messages;

   if( !response.empty( ) )
   {
      split( response, messages, '\n' );

      if( needs_decoding )
      {
         bool had_users = false;

         for( size_t i = 0; i < messages.size( ); i++ )
         {
            string next( messages[ i ] );

            if( !next.empty( ) )
            {
               string next_message( next );

               // NOTE: It is expected that the first line is the "web_session_join"
               // response which will include all of the current users for the room.
               if( i == 0 )
               {
                  string::size_type pos = next_message.rfind( '|' );

                  if( pos != string::npos )
                     next_message.erase( 0, pos + 1 );

                  if( !next_message.empty( ) )
                  {
                     had_users = true;

                     vector< string > user_info;

                     split( next_message, user_info, ' ' );

                     string updated_message;

                     for( size_t j = 0; j < user_info.size( ); j++ )
                     {
                        string next( user_info[ j ] );

                        string::size_type pos = next.find( '+' );

                        string name( next.substr( 0, pos ) );

                        // NOTE: A "!" after the count while this member is typing in the room ("typing_in( )"), before
                        // any extras - so a reader of the count as a number still gets it.
                        if( typing_users.count( name ) )
                           next += '!';

                        if( user_extras.count( name ) )
                           next += '.' + user_extras[ name ];

                        if( !updated_message.empty( ) )
                           updated_message += ' ';

                        updated_message += next;
                     }

                     next_message = updated_message;
                  }
               }
               else
               {
                  vector< string > parts;

                  split( next, parts, ' ' );

                  next_message = parts[ 0 ];

                  if( parts.size( ) > 1 )
                  {
                     next_message += ' ' + parts[ 1 ];

                     if( parts.size( ) > 2 )
                     {
                        string content( parts[ 2 ] );

                        if( !content.empty( ) )
                        {
                           if( base64::valid_characters( content, true ) )
                           {
                              string decoded( base64::decode( content, true ) );

                              // NOTE: Each message is one line with its "specials" escaped (so the same
                              // for both text and JSON) and with any "reactions" appended after a tab.
                              next_message += ' ' + escaped( decoded.substr( 1 ), 0, c_esc, "nrt\n\r\t" );
                           }
                        }

                        if( parts.size( ) > 3 )
                           next_message += '\t' + parts[ 3 ];
                     }
                  }
               }

               messages[ i ] = next_message;
            }
         }

         if( had_users && ( messages.size( ) == 1 ) )
         {
            string time_str( room_from );

            if( time_str.empty( ) )
               time_str = string( 13, '0' );

            messages.push_back( time_str + " (no new messages)" );
         }
      }

      if( !is_json_format )
         response = needs_decoding ? join( messages, '\n', '\0', false ) : join( messages, '\n' );
      else
         response = as_json_array( "all_messages", messages, true );
   }
}

void process_user_info_response( const string& session, string& response )
{
   if( !response.empty( ) && ( response[ 0 ] == '[' ) )
   {
      string::size_type pos = response.find( ']' );

      if( pos != string::npos )
      {
         pos = response.find( ' ' );

         string user_key;

         if( pos != string::npos )
            user_key = response.substr( 1, pos - 1 );

         pos = response.rfind( ' ' );

         if( pos != string::npos )
         {
            string username( response.substr( pos + 1 ) );

            response = username;

            update_session_info( session, user_key );
         }
      }
   }
}

string opt_prefix_uri( const string& key_ver_and_state )
{
   string opt_prefixed( key_ver_and_state );

   string::size_type pos = opt_prefixed.find( ' ' );

   if( pos != string::npos )
   {
      string key( opt_prefixed.substr( 0, pos ) );

      // NOTE: As keys can include underbars and upper case letters will prefix
      // with a URI version of the key with lower case and hyphens (followed by
      // a colon and the actual key value).
      if( key.find_first_of( "_ABCDEFGHIJKLMNOPQRSTUVWXYZ" ) != string::npos )
      {
         string uri_key;

         uri_key.reserve( key.size( ) + 1 );

         for( size_t i = 0; i < key.size( ); i++ )
         {
            char ch = key[ i ];

            if( ch == '_' )
               ch = '-';

            uri_key += tolower( ch );
         }

         uri_key += ':';

         opt_prefixed.insert( 0, uri_key );
      }
   }

   return opt_prefixed;
}

void get_field_values( const string& output, vector< string >& values )
{
   string field_info( output );

   string::size_type pos = field_info.find( ']' );

   if( pos != string::npos )
   {
      string key_ver_and_state( field_info.substr( 1, pos - 1 ) );

      key_ver_and_state = opt_prefix_uri( key_ver_and_state );

      values.push_back( key_ver_and_state );

      field_info.erase( 0, pos + 1 );

      if( !field_info.empty( ) && ( field_info[ 0 ] == ' ' ) )
         field_info.erase( 0, 1 );

      if( !field_info.empty( ) )
         split( field_info, values, ',' );
   }
}

string get_files_for_endpoint(
 const string& access, special_var names_var, const char* p_file_prefix,
 const char* p_file_extension, bool is_json_output, bool& use_none_response )
{
   string response;

   bool is_admin = ( access == g_cws_admin_token );

   string all_names( g_none_var );

   size_t file_prefix_len = 0;

   if( p_file_prefix )
      file_prefix_len = strlen( p_file_prefix );

   size_t file_extension_length = 0;

   if( p_file_extension )
      file_extension_length = strlen( p_file_extension );
   else
      throw runtime_error( "unexpected null file extension in 'get_files_for_endpoint'" );

   bool has_cached_files = has_system_variable( names_var );

   if( !has_cached_files )
      all_names = g_none_var;
   else
      all_names = get_system_variable( names_var );

   if( !has_cached_files )
   {
      set< string > names;

      file_filter ff;

      fs_iterator fs( g_cws_artifacts_dir, &ff );

      while( fs.has_next( ) )
      {
         string next( fs.get_name( ) );

         if( !p_file_prefix || ( next.find( p_file_prefix ) == 0 ) )
         {
            string::size_type pos = next.rfind( p_file_extension );

            if( pos == ( next.length( ) - file_extension_length ) )
            {
               next.erase( pos );

               if( file_prefix_len )
                  next.erase( 0, file_prefix_len );

               names.insert( next );
            }
         }
      }

      for( set< string >::iterator i = names.begin( ); i!= names.end( ); ++i )
         all_names += ' ' + *i;

      set_system_variable( names_var, all_names );
   }

   string::size_type pos = all_names.find( ' ' );

   // NOTE: Removes '@none' (which is
   // either the first name or is the
   // only name).
   if( pos != string::npos )
      all_names.erase( 0, pos + 1 );
   else if( all_names == g_none_var )
      all_names.erase( );

   if( !all_names.empty( ) )
   {
      vector< string > names;

      split( all_names, names, ' ' );

      string allowed_names;

      // NOTE: Replace own file with "***" then
      // filter any other access PIN names from
      // appearing (unless is "admin").
      for( size_t i = 0; i < names.size( ); i++ )
      {
         string next( names[ i ] );

         if( next == access )
            next = c_cws_own;

         if( !is_admin && is_pin_token( next ) )
            continue;

         if( !allowed_names.empty( ) )
            allowed_names += ' ';

         allowed_names += next;
      }

      all_names = allowed_names;
   }

   if( all_names.empty( ) )
      use_none_response = true;
   else
   {
      if( !is_json_output )
         response = replaced( all_names, " ", "\n" );
      else
      {
         vector< string > names;

         split( all_names, names, ' ' );

         response = as_json_array( ( !is_admin ? "files" : "all_files" ), names );
      }
   }

   return response;
}

}

void dump_session_info( ostream& os, bool full )
{
   guard g( g_mutex );

   if( !g_session_info.empty( ) )
   {
      os << "session              pin   device          init_request        last_request        username (ip_addr)\n";
      os << "-------------------- ----- --------------- ------------------- ------------------- ----------------------------------------------\n";
   }

   string redacted_pin( c_cws_access_length, 'X' );

   string redacted_prefix( ( c_cws_access_length * 2 ), 'X' );

   for( auto i = g_session_info.begin( ); i != g_session_info.end( ); i++ )
      os << ( !full ? redacted_prefix + i->first.substr( redacted_prefix.length( ) ) : i->first )
       << ' ' << ( !full ? redacted_pin : i->second->access )
       << ' ' << ( !full ? redacted_prefix + i->second->device.substr( redacted_prefix.length( ) ) : i->second->device )
       << ' ' << date_time( i->second->init_request ).as_string( true, false )
       << ' ' << date_time( i->second->last_request ).as_string( true, false )
       << ' ' << ( i->second->username.empty( ) ? g_none_tag : i->second->username ) << " (" << i->second->ip_addr << ")\n";
}

// NOTE: User keys can start with a guard line "UK#:<rounds>:<check>" where the "check" is the SHA-256
// of "user_keys_check" and the user's entropy which is then re-hashed once per round. As a hash cannot
// be reversed only the twelve words will produce the check for fewer rounds (whereas anyone could hash
// it on to more rounds).
//
// The guard can also be marked "UK#:<rounds>:<check>:A" (2026-11-23) for keys that were given by "admin" or
// after an "admin" reset of the user, so that it cannot be used to reset the user's password with the words.
bool get_keys_guard( const string& keys_data, size_t& rounds, string& check, bool* p_is_marked = 0 )
{
   bool retval = false;

   if( keys_data.find( c_keys_guard_prefix ) == 0 )
   {
      vector< string > parts;

      split( keys_data.substr( 0, keys_data.find( '\n' ) ), parts, ':' );

      bool is_marked = ( ( parts.size( ) == 4 ) && ( parts[ 3 ] == c_keys_guard_marker ) );

      if( p_is_marked )
         *p_is_marked = is_marked;

      if( ( ( parts.size( ) == 3 ) || is_marked ) && !parts[ 1 ].empty( ) && ( parts[ 1 ].length( ) <= 7 )
       && ( parts[ 1 ][ 0 ] != '0' ) && ( parts[ 1 ].find_first_not_of( "0123456789" ) == string::npos )
       && ( parts[ 2 ].length( ) == ( c_sha256_digest_size * 2 ) )
       && ( parts[ 2 ].find_first_not_of( "0123456789abcdef" ) == string::npos ) )
      {
         rounds = from_string< size_t >( parts[ 1 ] );
         check = parts[ 2 ];

         retval = ( rounds <= c_keys_guard_max_rounds );
      }
   }

   return retval;
}

// NOTE: Once keys are guarded they can only be replaced with the same guard, or one with fewer rounds
// whose check (when hashed on to the old rounds) matches (suggested 2026-10-27). They can only
// be erased with the latter, as the guard itself can be read by anyone holding the access key (so then
// a new guard could otherwise be created after erasing). A marked guard stays marked when replaced by
// the same guard so only one with fewer rounds (which needs the words) can remove the mark.
bool is_permitted_by_keys_guard( const string& file_name, const string& new_data, bool is_erase = false )
{
   bool retval = true;

   if( file_exists( file_name ) )
   {
      string old_data;

      buffer_file( old_data, file_name );

      size_t old_rounds = 0;
      string old_check;

      bool old_is_marked = false;

      if( get_keys_guard( old_data, old_rounds, old_check, &old_is_marked ) )
      {
         size_t new_rounds = 0;
         string new_check;

         bool new_is_marked = false;

         retval = false;

         if( get_keys_guard( new_data, new_rounds, new_check, &new_is_marked )
          && ( ( new_rounds < old_rounds )
          || ( !is_erase && ( new_rounds == old_rounds ) && ( new_is_marked || !old_is_marked ) ) ) )
         {
            for( size_t i = new_rounds; i < old_rounds; i++ )
            {
               sha256 hash( new_check );

               new_check = hash.get_digest_as_string( );
            }

            retval = ( new_check == old_check );
         }
      }
   }

   return retval;
}

// NOTE: A password reset by the twelve words an account's keys were made from (2026-11-22) with the credentials
// being "<user>:<password>:<rounds>:<check>" where the "rounds" and "check" are those of a keys guard for one
// round fewer than the guard of the account's keys (which only the words can produce). The user name is just
// ignored (as the PIN identifies the account). Once the check has been verified the keys guard becomes the one
// provided (so the same check cannot be used again even if the reset is then refused) after which the password
// is replaced and all sessions of the account are ended. A check for any other number of rounds is refused with
// the number the guard has (so the right one can then be provided). Not possible for "admin" (whose password is
// the system's), for a disabled account or for one without a password (which must be claimed instead).
void reset_password_with_words( const string& pin, const string& credentials )
{
   vector< string > parts;

   split( credentials, parts, ':' );

   if( parts.size( ) != 4 )
      throw runtime_error( "requires 'passwd=<user>:<password>:<rounds>:<check>' (in base64) for a reset" );

   if( pin == g_cws_admin_token )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Password cannot be reset with words for this account." );

   if( ( parts[ 1 ].length( ) != ( c_sha256_digest_size * 2 ) )
    || ( parts[ 1 ].find_first_not_of( "0123456789abcdef" ) != string::npos ) )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Invalid password hash for a password reset." );

   string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + pin + c_keys_suffix );

   string keys_data( opt_buffer_file( file_name ) );

   size_t old_rounds = 0;
   string old_check;

   bool is_marked = false;

   if( !get_keys_guard( keys_data, old_rounds, old_check, &is_marked ) )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "No keys guard exists for this account." );

   // NOTE: Keys given by "admin" (or after an "admin" reset) can only have their password reset by "admin"
   // (and if just reset by "admin" then the account needs to be claimed).
   if( is_marked )
   {
      if( get_user_pwd_hash( pin ).empty( ) )
         // FUTURE: This message should be handled as a server string message.
         throw runtime_error( "Account has no password to reset (it must be claimed)." );

      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Keys guard does not permit a password reset." );
   }

   size_t new_rounds = 0;
   string new_check;

   // NOTE: As only the first line is read by "get_keys_guard" the check cannot contain a line feed.
   if( ( parts[ 3 ].find( '\n' ) != string::npos )
    || !get_keys_guard( c_keys_guard_prefix + parts[ 2 ] + ':' + parts[ 3 ], new_rounds, new_check ) )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Invalid keys guard for a password reset." );

   // NOTE: Only one round fewer is accepted so that verifying the check requires just a single hash.
   if( new_rounds != ( old_rounds - 1 ) )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Keys guard has " + to_string( old_rounds ) + " rounds." );

   string given_check( new_check );

   sha256 hash( new_check );

   if( hash.get_digest_as_string( ) != old_check )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Incorrect words for this account." );

   string::size_type pos = keys_data.find( '\n' );

   write_file( file_name, c_keys_guard_prefix + to_string( new_rounds ) + ':' + given_check
    + ( ( pos == string::npos ) ? string( ) : keys_data.substr( pos ) ) );

   string old_pwd_hash( get_user_pwd_hash( pin ) );

   if( old_pwd_hash == c_web_session_dummy_pwd_hash )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "This account has been disabled." );

   if( old_pwd_hash.empty( ) )
      // FUTURE: This message should be handled as a server string message.
      throw runtime_error( "Account has no password to reset (it must be claimed)." );

   string pwd_hash( sha256( parts[ 1 ] ).get_digest_as_string( ) );

   replace_user_pwd_hash( pin, pwd_hash );

   remove_all_sessions_for_access( pin );

   clear_key( parts[ 1 ] );

   TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) password reset with words for " + get_user_name( pin ) );
}

// NOTE: Marks the guard of a user's keys (if they have one) so that it can no longer reset the password (as
// an "admin" reset does) until words are proven again by replacing the keys with a guard of fewer rounds.
void mark_keys_guard( const string& pin )
{
   guard g( g_mutex );

   string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + pin + c_keys_suffix );

   string keys_data( opt_buffer_file( file_name ) );

   size_t rounds = 0;
   string check;

   bool is_marked = false;

   if( get_keys_guard( keys_data, rounds, check, &is_marked ) && !is_marked )
   {
      string::size_type pos = keys_data.find( '\n' );

      write_file( file_name, c_keys_guard_prefix + to_string( rounds ) + ':' + check + ':' + c_keys_guard_marker
       + ( ( pos == string::npos ) ? string( ) : keys_data.substr( pos ) ) );
   }
}

bool ip_addr_belongs_to_a_web_session( const string& ip_addr )
{
   guard g( g_mutex );

   bool retval = false;

   for( auto i = g_session_info.begin( ); i != g_session_info.end( ); i++ )
   {
      if( ip_addr == i->second->ip_addr )
      {
         retval = true;

         break;
      }
   }

   return retval;
}

// NOTE: The parts of a batch ("c_cws_batch_most") each asked through "process_cws_request( )" - a GET each, with the batch's own
// credentials and session, so each is checked and answered as if asked alone. Not a batch in a batch, nor a request that makes a
// session or is asked without one. An error is answered as the node answers one ("Error: ..."), without its delay: if every part
// is refused - an expired session, say - the batch is refused with the first part's error, which is then delayed as any is.
bool process_cws_batch( http_request_type request_type, const cws_paramaters& cws_params, string& response, string& error )
{
   string boundary;

   string prefix( string( c_cws_request_batch_options_boundary ) + '=' );

   if( cws_params.options.find( prefix ) == 0 )
      boundary = cws_params.options.substr( prefix.length( ) );

   vector< string > parts;

   string::size_type from = 0;

   while( !cws_params.payload.empty( ) && ( from <= cws_params.payload.length( ) ) )
   {
      string::size_type pos = cws_params.payload.find( '\n', from );

      if( pos == string::npos )
         pos = cws_params.payload.length( );

      parts.push_back( cws_params.payload.substr( from, pos - from ) );

      from = pos + 1;
   }

   // NOTE: Refused as a lone request would be by what was found before it ("error") - and never with a password, which signs in
   // (a claim, or a reset by words) and has no place among reads (found by review, 2026-11-25).
   if( !error.empty( ) )
      return false;

   if( ( request_type != e_http_request_type_get ) || cws_params.session.empty( ) || !cws_params.passwd.empty( )
    || ( boundary.length( ) < c_cws_batch_boundary_min ) || ( boundary.length( ) > c_cws_batch_boundary_max )
    || !are_hex_nibbles( boundary, false ) || parts.empty( ) || ( parts.size( ) > c_cws_batch_most ) )
   {
      // FUTURE: This message should be handled as a server string message.
      error = "Invalid batch request.";

      return false;
   }

   vector< string > answers;

   string first_error;

   size_t refused = 0;

   for( size_t i = 0; i < parts.size( ); i++ )
   {
      string::size_type tab1 = parts[ i ].find( '\t' );
      string::size_type tab2 = ( tab1 == string::npos ) ? string::npos : parts[ i ].find( '\t', tab1 + 1 );

      string part_error;
      string part_response;

      if( tab2 == string::npos )
         // FUTURE: This message should be handled as a server string message.
         part_error = "Invalid batch part.";
      else
      {
         string resource( parts[ i ].substr( 0, tab1 ) );

         cws_paramaters part_params( cws_params );

         part_params.options = parts[ i ].substr( tab1 + 1, tab2 - tab1 - 1 );
         part_params.payload.erase( );
         part_params.request = parts[ i ].substr( tab2 + 1 );

         if( ( resource == c_cws_uri_suffix_batch ) || ( resource == c_cws_uri_suffix_move ) || ( resource == c_cws_uri_suffix_sessions )
          || HAS_CONST_CHAR_PREFIX( resource, c_cws_uri_suffix_sessions_prefix ) )
            // FUTURE: This message should be handled as a server string message.
            part_error = "Invalid batch part.";
         else
         {
            bool use_none_response = false;

            if( !process_cws_request( e_http_request_type_get, resource, part_params, use_none_response, part_response, part_error )
             && part_error.empty( ) )
               // FUTURE: This message should be handled as a server string message.
               part_error = "Unknown batch part.";
         }
      }

      if( !part_error.empty( ) )
      {
         if( first_error.empty( ) )
            first_error = part_error;

         ++refused;

         if( !cws_params.is_json_output )
            part_response = "Error: " + part_error;
         else
            part_response = "{\"error\":\"" + escaped_json( part_error ) + "\"}";
      }

      answers.push_back( part_response );
   }

   if( refused == parts.size( ) )
   {
      error = first_error;

      return false;
   }

   for( size_t i = 0; i < answers.size( ); i++ )
   {
      if( i > 0 )
         response += cws_params.is_json_output ? string( "," ) : '\n' + boundary + '\n';

      response += answers[ i ];
   }

   if( cws_params.is_json_output )
      response = '[' + response + ']';

   return true;
}

bool process_cws_request( http_request_type request_type, const string& uri_suffix,
 const cws_paramaters& cws_params, bool& use_none_response, string& response, string& error )
{
   if( uri_suffix == c_cws_uri_suffix_batch )
      return process_cws_batch( request_type, cws_params, response, error );

   bool found = false;

   int64_t now = unix_time( );

   bool use_unknown_response = false;

   string prefix( c_web_access_prefix );

   string access( cws_params.access );
   string device( cws_params.device );
   string passwd( cws_params.passwd );
   string ip_addr( cws_params.ip_addr );
   string options( cws_params.options );
   string payload( cws_params.payload );
   string request( cws_params.request );
   string session( cws_params.session );

   if( HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_sessions_prefix ) )
      session = uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_sessions_prefix ) );

   bool is_locked = false;

   bool is_identity_none = !has_identity( &is_locked );

   unique_ptr< session_request > up_session_request;

   // NOTE: Need to order request/response handling
   // per session (to make sure that any concurrent
   // requests do not end up mixing up responses as
   // the output file is determined via the session
   // identity.
   for( size_t i = 0; i < 50; i++ )
   {
      // NOTE: Empty code block for scope purposes.
      {
         guard g( g_mutex );

         if( !g_cws_session_requests.count( session ) )
         {
            up_session_request.reset( new session_request( session ) );

            break;
         }
      }

      msleep( 100 );
   }

   if( !up_session_request.get( ) )
      throw runtime_error( "unable to access session due to concurrent usage" );

   // NOTE: Empty code block for scope purposes.
   {
      guard g( g_mutex );

      int64_t now = unix_time( );

      // NOTE: Allows for a "html/.ciyam"
      // link to be used in order to have
      // artifacts (such as "javascripts"
      // and "stylesheets") being located
      // separately to other web files.
      if( g_cws_artifacts_dir.empty( ) )
      {
         string linked_artifacts( g_html_dir + '/' );

         linked_artifacts += c_cws_artifacts_link;

         if( !dir_exists( linked_artifacts, true ) )
            g_cws_artifacts_dir = g_html_dir;
         else
            g_cws_artifacts_dir = linked_artifacts;
      }

      if( g_cws_device_map_file.empty( ) )
         g_cws_device_map_file = g_cws_artifacts_dir + '/' + string( c_device_map_file );

      if( g_cws_device_names_file.empty( ) )
         g_cws_device_names_file = g_cws_artifacts_dir + '/' + string( c_device_names_file );

      if( !file_exists( g_cws_device_names_file ) )
      {
         g_device_names_check_tm_val = 0;

         g_cws_device_names.clear( );
      }
      else
      {
         int64_t new_tm_val = last_modification_time( g_cws_device_names_file );

         if( new_tm_val > g_device_names_check_tm_val )
         {
            g_device_names_check_tm_val = new_tm_val;

            g_cws_device_names.clear( );

            buffer_file_items( g_cws_device_names_file, g_cws_device_names );
         }
      }

      if( !is_identity_none )
      {
         if( !file_exists( g_cws_device_map_file ) )
         {
            g_devices_check_tm_val = 0;

            g_cws_known_devices.clear( );
         }
         else
         {
            int64_t new_tm_val = last_modification_time( g_cws_device_map_file );

            if( new_tm_val > g_devices_check_tm_val )
            {
               g_devices_check_tm_val = new_tm_val;

               g_cws_known_devices.clear( );

               buffer_file_items( g_cws_device_map_file, g_cws_known_devices );

               for( auto i = g_cws_known_devices.begin( ); i != g_cws_known_devices.end( ); ++i )
               {
                  string next_dev( i->first );
                  string next_pins( i->second );

                  vector< string > all_pins;

                  split( next_pins, all_pins );

                  for( size_t j = 0; j < all_pins.size( ); j++ )
                  {
                     string next_pin( all_pins[ j ] );

                     if( !next_pin.empty( ) && ( next_pin[ 0 ] == c_block_prefix ) )
                     {
                        next_pin.erase( 0, 1 );

                        remove_access_device_if_present( next_pin, next_dev );
                        remove_session_for_device_if_present( next_pin, next_dev );
                     }
                  }
               }
            }
         }
      }

      if( !is_locked && !is_identity_none && ( g_helper_check_tm_val < now ) )
      {
         g_helper_check_tm_val = ( now + c_helper_seconds );

         size_t num_found = 0;

         for( size_t i = 0; i < c_cws_helpers; i++ )
         {
            string next_helper( c_web_helper_prefix + to_string( i ) );

            if( has_any_session_variable( next_helper ) )
               ++num_found;
            else
            {
#ifndef SSL_SUPPORT
               string cmd( "./ciyam_client -quiet -no_prompt -no_stderr -exec=\"<web_helper.cin " + to_string( i ) + "\" > /dev/null &" );
#else
               string cmd( "./ciyam_client -tls -quiet -no_prompt -no_stderr -exec=\"<web_helper.cin " + to_string( i ) + "\" > /dev/null &" );
#endif
               int rc = system( cmd.c_str( ) );
               ( void )rc;
            }
         }

         // NOTE: If just started then
         // uses a small wait in order
         // to (hopefully) find one of
         // these helpers to begin the
         // first web session with.
         if( !num_found )
            msleep( 150 );
      }
   }

   string instance_module_id;
   string instance_mclass_id;

   string instance_record_key;

   map< string, string > option_parameters;

   if( !options.empty( ) )
   {
      vector< string > all_options;

      split( options, all_options, ';' );

      for( size_t i = 0; i < all_options.size( ); i++ )
      {
         string next_option( all_options[ i ] );

         string::size_type pos = next_option.find( '=' );

         string value;

         if( pos != string::npos )
            value = next_option.substr( pos + 1 );

         option_parameters[ next_option.substr( 0, pos ) ] = value;
      }
   }

   if( HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_instances_prefix ) )
   {
      string instance_info( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_storage_instances_prefix ) ) );

      string::size_type pos = instance_info.find( '/' );

      instance_module_id = upper( instance_info.substr( 0, pos ) );

      if( pos != string::npos )
      {
         instance_mclass_id = instance_info.substr( pos + 1 );

         pos = instance_mclass_id.find( '/' );

         if( pos != string::npos )
         {
            instance_record_key = instance_mclass_id.substr( pos + 1 );

            string key_replacement;

            if( option_parameters.count( c_storage_module_instance_options_key ) )
            {
               key_replacement = option_parameters[ c_storage_module_instance_options_key ];

               bool is_valid_key_replacement = true;

               if( key_replacement.length( ) != instance_record_key.length( ) )
                  is_valid_key_replacement = false;
               else
               {
                  for( size_t i = 0; i < key_replacement.length( ); i++ )
                  {
                     char rep_ch = key_replacement[ i ];
                     char src_ch = instance_record_key[ i ];

                     rep_ch = tolower( rep_ch );

                     if( rep_ch == '_' )
                        rep_ch = '-';

                     if( rep_ch != src_ch )
                     {
                        is_valid_key_replacement = false;

                        break;
                     }
                  }
               }

               if( is_valid_key_replacement )
                  instance_record_key = key_replacement;
               else
                  throw runtime_error( "invalid key replacement value '" + key_replacement + "'" );
            }

            instance_mclass_id.erase( pos );
         }

         to_upper( instance_mclass_id );
      }
   }

   bool is_json_output = cws_params.is_json_output;

   bool is_get_request = ( request_type == e_http_request_type_get );
   bool is_put_request = ( request_type == e_http_request_type_put );
   bool is_post_request = ( request_type == e_http_request_type_post );
   bool is_patch_request = ( request_type == e_http_request_type_patch );
   bool is_delete_request = ( request_type == e_http_request_type_delete );

   string request_args;

   if( !request.empty( ) && ( request[ 0 ] == '-' ) )
      request_args = request;
   else
   {
      string::size_type pos = request.find( ' ' );

      if( pos != string::npos )
      {
         request_args = request.substr( pos + 1 );

         request.erase( pos );
      }
   }

   string access_file( prefix + access ); // i.e. ".web_access_<token>"

   if( access.length( ) == c_cws_secret_length )
      access_file = prefix.substr( 0, 5 ) + access; // i.e. ".web_<secret>"

   string pin;

   string access_seed;

   access_seed.reserve( c_cws_seed_reserve );

   bool is_identity_reset = ( access.length( ) > c_cws_secret_length );

   // NOTE: Only permits an "identity reset" to occur
   // if the system identity has not yet been created
   // or if it is currently locked.
   if( error.empty( ) && !is_locked
    && is_identity_reset && !is_identity_none )
      // FUTURE: This message should be handled as a server string message.
      error = "System identity is not currently locked.";

   bool lock_for_admin = ( error.empty( )
    && ( access != c_admin ) && ( is_identity_none || is_identity_reset ) );

   cws_active_command active_command( lock_for_admin );

   // NOTE: An "identity reset" can be used
   // to either change the "admin password"
   // or create the system identity.
   if( error.empty( ) && is_identity_reset )
   {
      string demo_pin;

      // NOTE: The entropy can be provided either in its raw form or
      // already hashed (as is the system identity) so will compare
      // its hash (which for a hashed value is just the value).
      string entropy_hash( access );

      if( entropy_hash.length( ) < 64 )
         entropy_hash = sha256( access ).get_digest_as_string( );

      if( entropy_hash == sha256( c_demo_entropy_1 ).get_digest_as_string( ) )
         demo_pin = c_web_demo_pin_1;
      else if( entropy_hash == sha256( c_demo_entropy_2 ).get_digest_as_string( ) )
         demo_pin = c_web_demo_pin_2;
      else if( entropy_hash == sha256( c_demo_entropy_3 ).get_digest_as_string( ) )
         demo_pin = c_web_demo_pin_3;

      if( is_identity_none )
      {
         access_seed = access;

         access = c_admin;

         access_file = prefix + access;
      }
      else if( file_exists( c_ciyam_server_sid_chk_file ) )
      {
         string sid_chk_data( buffer_file( c_ciyam_server_sid_chk_file ) );

         sha256 hash( entropy_hash );

         if( hash.get_digest_as_string( ) == sid_chk_data )
         {
            access_seed = access;

            access = c_admin;

            access_file = prefix + access;

            remove_web_access( access, access_file );
         }
         else
            // FUTURE: This message should be handled as a server string message.
            error = "System identity mismatch (incorrect mnemonics?).";
      }

      if( access == c_admin )
         pin = demo_pin;
   }

   // NOTE: Only allow administration to occur
   // if using the correct "admin" access PIN.
   if( error.empty( )
    && g_cws_admin_locked && ( access != c_admin ) )
   {
      bool okay = true;

      if( g_cws_active_commands > 1 )
         okay = false;
      else
      {
         string admin_pin( opt_buffer_file( prefix + c_admin ) );

         if( access != admin_pin )
            okay = false;
         else if( !( is_locked || is_identity_none || is_identity_reset ) )
            g_cws_admin_locked = false;
      }

      if( !okay )
         // FUTURE: This message should be handled as a server string message.
         error = "System is currently locked for administration.";
   }

   if( is_locked && error.empty( )
    && !passwd.empty( ) && !g_cws_admin_locked )
      // FUTURE: This message should be handled as a server string message.
      error = "System is currently locked for administration.";

   bool admin_token_created = false;

   if( error.empty( ) && !access.empty( ) )
   {
      string old_admin_token( g_cws_admin_token );

      bool has_access_file = has_web_session_access_token( access, access_file, passwd, pin );

      if( !has_access_file )
         access.erase( );
      else if( pin.empty( ) )
         add_access_token_if_new( access );

      // NOTE: A new admin token - the first, or another after an abandoned setting up was let go (its access
      // file removed while the old token stayed here) - so the setting up's "still here" token is then the new
      // PIN's (otherwise a second setting up would never be kept waiting).
      if( !g_cws_admin_token.empty( ) && ( g_cws_admin_token != old_admin_token ) )
         admin_token_created = true;

      // NOTE: If is "admin locked" or the system identity is "unknown"
      // and the access token matches the "admin" PIN then will set the
      // identity (after first hardening the password that is then used
      // to encrypt the entropy provided in the "request" if internal).
      if( has_access_file && !request.empty( )
       && !passwd.empty( ) && ( is_identity_none || g_cws_admin_locked ) )
      {
         string admin_pin( buffer_file( prefix + c_admin ) );

         if( access == admin_pin )
         {
            guard g( g_mutex );

            string::size_type pos = passwd.find( ':' );

            if( pos != string::npos )
               passwd.erase( 0, pos + 1 );

            string dbl_hash;
            string hardened( passwd );

            if( request.length( ) == 136 )
            {
               dbl_hash = request.substr( 72 );

               string unique( uuid( ).as_string( ) );

               string prefix( c_ciyam_sid_external );

               prefix += unique.substr( 0, 25 - CONST_LENGTH( c_ciyam_sid_external ) );

               request = prefix + ':' + request.substr( 0, 72 );
            }
            else
            {
               harden_key_with_hash_rounds( hardened, hardened, hardened, c_key_rounds_multiplier );

               data_encrypt( request, request, hardened );
            }

            try
            {
               set_identity( request );

               // NOTE: Need to remove either the "extern"
               // or "extend" password type indicator file
               // to prevent ambiguity which can occcur if
               // swtiching between internal and external.
               if( passwd != hardened )
               {
                  set_identity( passwd, request.c_str( ) );

                  file_remove( c_web_extern_pass_admin );

                  file_touch( c_web_extend_pass_admin, 0, true );
               }
               else
               {
                  set_external_identity( request, dbl_hash );

                  file_remove( c_web_extend_pass_admin );

                  file_touch( c_web_extern_pass_admin, 0, true );
               }

               set_system_variable( e_special_var_web_admin_ip_addr, "" );
               set_system_variable( e_special_var_web_admin_pin_hash, "" );
            }
            catch( exception& x )
            {
               error = x.what( );
            }

            clear_key( hardened );

            g_cws_admin_locked = false;
         }

         clear_key( request );
      }
   }

   clear_key( passwd );

   string request_and_args;

   if( error.empty( ) && !request.empty( ) )
   {
      request_and_args = request;

      if( !request_args.empty( ) )
         request_and_args += ' ' + request_args;
   }

   // NOTE: A seed will only be needed when
   // no existing system identity is found.
   bool is_seed_needed = is_identity_none;

   // NOTE: Moving to a new phone, once the old phone has opened
   // the place is asked without a session ("move_request( )").
   if( error.empty( ) && access.empty( )
    && ( uri_suffix == c_cws_uri_suffix_move ) && ( is_get_request || is_post_request ) )
   {
      response = move_request( is_post_request, option_parameters, now, error );

      if( error.empty( ) )
      {
         found = true;

         if( response.empty( ) )
            use_none_response = is_get_request;
         else if( is_json_output )
            response = "{\"move\":\"" + response + "\"}";
      }
   }
   else if( !error.empty( ) || access.empty( ) )
   {
      if( error.empty( ) )
         // FUTURE: This message should be handled as a server string message.
         error = "This web session is not valid (or has expired).";
   }
   else if( !pin.empty( ) )
   {
      string seed;

      seed.reserve( c_cws_seed_reserve );

      if( !access_seed.empty( ) )
         seed = access_seed;
      else if( !is_seed_needed )
      {
         if( access == c_admin )
            seed = c_admin;
         else
         {
            seed = g_none_var;

            string name_or_suggestion( get_system_variable( g_cws_username_for_prefix + pin ) );

            // NOTE: A suggestion ('?' prefixed) or a nominated username is kept until the user has
            // been claimed - a username chosen with the suggestion seen is passed '!' prefixed (as
            // "<pin>:!<username>" to "ciyam.js") rather than relying upon it being cleared.
            if( !name_or_suggestion.empty( ) )
               seed += ' ' + name_or_suggestion;
         }
      }
      else
      {
         get_mnemonics_or_hex_seed( seed, "" );
         get_mnemonics_or_hex_seed( seed, seed );

         if( admin_token_created )
         {
            sha256 hash( pin + seed );

            string hash_token( hash.get_digest_as_string( ).substr( 0, 12 ) );

            set_system_variable( e_special_var_web_admin_ip_addr, ip_addr );
            set_system_variable( e_special_var_web_admin_pin_hash, hash_token );
         }
      }

      found = true;

      if( !is_json_output )
         response = pin + ' ' + seed;
      else
         response = "{\"pin\":\"" + pin + "\", \"seed\":\"" + seed + "\"}";

      clear_key( seed );
      clear_key( access_seed );
   }
   else if( !has_access_token( access ) )
      // FUTURE: This message should be handled as a server string message.
      error = "This web session is not valid (or has expired).";
   else if( device.empty( ) && ( uri_suffix == c_cws_uri_suffix_devices ) )
   {
      found = true;

      string new_device( create_or_check_device( ) );

      if( !is_json_output )
         response = new_device;
      else
         response = "{\"device\":\"" + new_device + "\"}";
   }
   else
   {
      if( !are_hex_nibbles( device, false ) || ( device.length( ) != c_cws_device_length ) )
         // FUTURE: This message should be handled as a server string message.
         error = "Invalid device identity '" + device + "'.";
      else if( !has_access_device( access, device, now ) )
      {
         bool is_blocked = false;

         if( !verify_whether_device_is_valid( access, device, &is_blocked ) )
         {
            // FUTURE: These messages should be handled as server string messages.
            if( is_blocked )
               error = "This device is no longer available.";
            else
               error = "Invalid device identity '" + device + "'.";
         }
         else
         {
            if( !has_added_access_device( access, device, now ) )
               // FUTURE: This message should be handled as a server string message.
               error = "Maximum devices have been already created for this account.";
         }
      }

      if( error.empty( ) )
      {
         string var_prefix( get_special_var_name( e_special_var_web ) + '.' );

         string username;

         if( access == g_cws_admin_token )
            username = c_admin;
         else
            username = get_user_name( access );

         if( username.empty( ) )
            throw runtime_error( "unexpected missing username for access token '" + access + "'" );

         string output_file_name( g_temporary_directory + '/' + var_prefix.substr( 1 ) + username + '.' + device );

         string web_lock_name( var_prefix + username + '.' + device + c_web_lock_suffix );

         string web_command_var_name( var_prefix + username + '.' + device + c_web_command_suffix );
         string web_message_var_name( var_prefix + username + '.' + device + c_web_message_suffix );
         string web_session_var_name( var_prefix + username + '.' + device + c_web_session_suffix );
         string web_started_var_name( var_prefix + username + '.' + device + c_web_started_suffix );
         string web_storage_var_name( var_prefix + username + '.' + device + c_web_storage_suffix );

         bool is_admin = ( access == g_cws_admin_token );

         if( is_post_request && ( uri_suffix == c_cws_uri_suffix_sessions ) )
         {
            string access_token( opt_buffer_file( access_file ) );

            if( access_token.empty( ) )
               access_token = get_user_pwd_hash( access );

            string unique( uuid( ).as_string( ) );

            if( !is_json_output )
               response = unique;
            else
               response = "{\"unique\":\"" + unique + "\"}";

            // NOTE: Force authentication retry attempts to be slow.
            if( !set_system_variable( web_lock_name, to_string( now ), string( "" ) ) )
            {
               int64_t was = from_string< int64_t >( get_system_variable( web_lock_name ) );

               if( now < ( was + c_min_passwd_retry_seconds ) )
                  // FUTURE: This message should be handled as a server string message.
                  error = "Web session is currently busy (try again shortly).";
               else
                  set_system_variable( web_lock_name, to_string( now ) );
            }

            // NOTE: A disabled user's password hash is all zeroes (and so usable by anyone) so
            // no session can be created for it (otherwise the session would still be accepted).
            if( error.empty( ) && ( access_token == c_web_session_dummy_pwd_hash ) )
               // FUTURE: This message should be handled as a server string message.
               error = "This account has been disabled.";

            // NOTE: If is not currently handling another session
            // request for the same device then the session value
            // is obtained from the leading characters of a hash.
            // The hash is itself obtained using a "checked" hash
            // (being the "access" token and "device" values) and
            // then combining its digest with the "unqiue" string
            // to determine a "combined" hash.
            if( error.empty( ) )
            {
               found = true;

               sha256 hash_checked( access_token + device );

               sha256 hash_combined( hash_checked.get_digest_as_string( ) + unique );

               string digest( hash_combined.get_digest_as_string( ) );

               string new_session( digest.substr( 0, c_cws_session_length ) );

               string old_session( get_system_variable( web_session_var_name ) );

               if( !old_session.empty( ) && ( new_session != old_session ) )
               {
                  remove_session_info( old_session );

                  TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) replacing "
                   "session " + old_session + " with device " + device + " for username " + username );
               }

               set_system_variable( web_session_var_name, new_session );

               init_session_info( access, device, new_session, ip_addr, now );

               // NOTE: This "command" will force the web session script to
               // check that the session identity it was given when started
               // matches what has just been set (and to terminate if not).
               set_system_variable( web_command_var_name, g_web_session_check );
            }
         }
         else
         {
            if( !has_session_info( session )
             || ( session != get_system_variable( web_session_var_name ) ) )
               // FUTURE: This message should be handled as a server string message.
               error = "This web session is not valid (or has expired).";
            else
            {
               if( has_system_variable( web_lock_name ) )
               {
                  wait_for_last_script( web_message_var_name, web_command_var_name );

                  string when_locked( get_system_variable( web_lock_name ) );

                  set_system_variable( web_lock_name, "" );
                  set_system_variable( web_message_var_name, "" );

                  set_system_variable( web_started_var_name, when_locked );

                  prune_web_variables( var_prefix, username, device );
               }

               if( uri_suffix == c_cws_uri_suffix_help )
               {
                  found = true;

                  string help_output( !is_admin ? c_cws_help_request_output : c_cws_help_request_admin_output );

                  if( !is_json_output )
                     response = help_output;
                  else
                     response = "{\"commands\":\"" + escaped_json( help_output ) + "\"}";
               }
               else if( uri_suffix == c_cws_uri_suffix_devices )
               {
                  found = true;

                  string variables( get_system_variable( var_prefix + username + ".*.session" ) );

                  replace( variables, var_prefix + username + ".", "" );

                  replace( variables, ".session", "" );

                  vector< string > lines;

                  if( !variables.empty( ) )
                     split( variables, lines, '\n' );

                  set< string > known_devices;

                  get_known_devices( access, known_devices );

                  for( size_t i = 0; i < lines.size( ); i++ )
                  {
                     string next_line( lines[ i ] );

                     string::size_type pos = next_line.find( ' ' );

                     string device_id( next_line.substr( 0, pos ) );

                     known_devices.erase( device_id );

                     if( pos != string::npos )
                     {
                        if( has_session_info( next_line.substr( pos + 1 ) ) )
                           lines[ i ] += '*';
                     }
                  }

                  // NOTE: Any known devices that do not have system variables are appended
                  // using a dummy session id so that the WebUI can determine this (if they
                  // are then removed the known device will no longer permit sessions to be
                  // created for this access PIN.
                  for( auto i = known_devices.begin( ); i != known_devices.end( ); ++i )
                     lines.push_back( *i + " 00000000000000000000" );

                  // NOTE: A device named by its own browser has its name appended (after a space).
                  for( size_t i = 0; i < lines.size( ); i++ )
                  {
                     string name( get_device_name( lines[ i ].substr( 0, lines[ i ].find( ' ' ) ) ) );

                     if( !name.empty( ) )
                        lines[ i ] += ' ' + name;
                  }

                  if( !is_json_output )
                     response = join( lines, '\n' );
                  else
                     response = as_json_array( "all_devices", lines, true );
               }
               else if( is_patch_request && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_devices_prefix ) )
               {
                  string target( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_devices_prefix ) ) );

                  string name( option_parameters[ c_cws_request_devices_update_options_name ] );

                  if( target != device )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Only your current device can be named.";
                  else if( !is_device_name( name ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid device name.";
                  else
                  {
                     found = true;

                     set_device_name( device, name );

                     if( !is_json_output )
                        response = "Device named.";
                     else
                        response = "{\"message\":\"Device named.\"}";
                  }
               }
               else if( is_delete_request && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_devices_prefix ) )
               {
                  string target( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_devices_prefix ) ) );

                  if( target == device )
                     // FUTURE: This message should be handled as a server string message.
                     error = "You cannot remove your current device.";
                  else
                  {
                     guard g( g_mutex );

                     found = true;

                     if( option_parameters.count( c_cws_request_devices_delete_options_block ) )
                     {
                        if( g_cws_known_devices.count( target ) )
                        {
                           string pins( g_cws_known_devices[ target ] );

                           vector< string > all_pins;

                           split( pins, all_pins );

                           string new_pins;

                           for( size_t i = 0; i < all_pins.size( ); i++ )
                           {
                              if( i > 0 )
                                 new_pins += ',';

                              if( all_pins[ i ] == access )
                                 new_pins += c_block_prefix;

                              new_pins += all_pins[ i ];
                           }

                           g_cws_known_devices[ target ] = new_pins;

                           store_known_devices( );
                        }
                     }

                     remove_access_device_if_present( access, target );

                     remove_session_for_device_if_present( access, target );

                     string target_prefix( var_prefix + username + '.' + target );

                     string target_message( get_system_variable( target_prefix + c_web_message_suffix ) );

                     set_system_variable( target_prefix + ".*", "" );

                     // NOTE: If its script is running then have it finish now (2026-12-29) as for signing out, rather than be left waiting
                     // (up to a minute) to take a command of the device's next session.
                     if( !target_message.empty( ) )
                     {
                        set_system_variable( target_prefix + c_web_message_suffix, target_message );
                        set_system_variable( target_prefix + c_web_command_suffix, g_web_session_check );
                     }
                  }
               }
               else if( is_delete_request && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_sessions_prefix ) )
               {
                  found = true;

                  if( !is_json_output )
                     response = "Session terminated.";
                  else
                     response = "{\"message\":\"Session terminated.\"}";

                  set_system_variable( web_session_var_name, "" );
                  set_system_variable( web_started_var_name, "" );
                  set_system_variable( web_storage_var_name, "" );

                  // NOTE: If it seems to be running then will force the
                  // "web_session" application protocol script to finish
                  // (as the command "@web_session_check" is harmless it
                  // will not matter if the script had already stopped).
                  // Its "message" is left for it to clear (2026-12-29), so
                  // that a sign in straight after knows it is still ending.
                  if( has_system_variable( web_message_var_name ) )
                     set_system_variable( web_command_var_name, g_web_session_check );

                  // NOTE: If an uploaded file was not deleted then will do that now.
                  file_remove( g_temporary_directory + '/' + session + c_tmp_file_ext );

                  TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) finished "
                   "session " + session + " with device " + device + " for username " + username );

                  remove_session_info( session );

                  // NOTE: In case the access device was a temporary
                  // one will remove it now (so it is recommended to
                  // always terminate each session explicitly).
                  remove_access_device_if_present( access, device );
               }
               else if( is_post_request && ( uri_suffix == c_cws_uri_suffix_unlock_keys ) )
               {
                  size_t valid_options = 0;

                  string encrypted_key_name;
                  string encrypted_sid_hash;

                  if( option_parameters.count( c_cws_request_unlock_keys_create_options_encrypted ) )
                  {
                     ++valid_options;

                     string value( option_parameters[ c_cws_request_unlock_keys_create_options_encrypted ] );

                     string::size_type pos = value.find( '-' );

                     if( pos != c_unlock_key_file_name_len )
                        --valid_options;
                     else
                     {
                        encrypted_key_name = value.substr( 0, c_unlock_key_file_name_len );
                        encrypted_sid_hash = value.substr( c_unlock_key_file_name_len + 1 );
                     }
                  }

                  if( option_parameters.size( ) > valid_options )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for unlock-key creation.";
                  else if( access != g_cws_admin_token )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Unlock keys can only be created by the administrator.";
                  else if( is_locked && !valid_options )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Unlock keys are not able to be generated whilst currently locked.";
                  else
                  {
                     if( valid_options )
                     {
                        if( !has_system_variable( e_special_var_sid_extern ) )
                           // FUTURE: This message should be handled as a server string message.
                           error = "External unlock keys are not usable for an internally generated identity.";
                        else
                        {
                           temp_umask tum( 077 );

                           string file_name( encrypted_key_name + c_key_suffix );

                           // NOTE: If is currently locked then will store the key
                           // in the temporary directory (providing an approach to
                           // ensure that unlock keys are not permanently stored).
                           if( is_locked )
                              file_name = g_temporary_directory + '/' + file_name;

                           ofstream outf( file_name.c_str( ) );

                           outf << encrypted_sid_hash;

                           outf.close( );

                           if( !outf.good( ) )
                              throw runtime_error( "unexpected error creating unlock key file '" + file_name + "'" );

                           found = true;
                        }
                     }
                     else
                     {
                        try
                        {
                           string unlock_key( create_unlock_sid_hash_key( false, false ) );

                           found = true;

                           if( !is_json_output )
                              response = unlock_key;
                           else
                              response = "{\"unlock_key\":\"" + escaped_json( unlock_key ) + "\"}";
                        }
                        catch( exception& x )
                        {
                           error = x.what( );
                        }
                     }
                  }
               }
               else if( is_get_request
                && ( uri_suffix == c_cws_uri_suffix_storage_modules )
                && get_system_variable( web_storage_var_name ).empty( ) )
               {
                  // FUTURE: This message should be handled as a server string message.
                  error = "No storage is currently attached to this session.";
               }
               else if( is_get_request
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_modules_prefix ) )
               {
                  string storage_name( get_system_variable( web_storage_var_name ) );

                  if( storage_name.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "No storage is currently attached to this session.";
                  else
                  {
                     string extra( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_storage_modules_prefix ) ) );

                     string::size_type pos = extra.find( '/' );

                     if( pos != string::npos )
                     {
                        string module_id( extra.substr( 0, pos ) );

                        extra.erase( 0, pos );

                        const sio_graph& graph( get_meta_data( storage_name ) );

                        const section_node& root_node( graph.get_root_node( ) );

                        string storage_module_id(
                         root_node.get_attribute_value( c_storage_attribute_id ) );

                        if( storage_module_id != upper( module_id ) )
                           // FUTURE: This message should be handled as a server string message.
                           error = "Unknonwn module id '" + module_id + "' for storage '" + storage_name + "'.";
                        else
                        {
                           if( extra == c_cws_uri_suffix_enums_extra )
                              response = get_attributes_for_name_query(
                               root_node, c_storage_module_enums_available_query, is_json_output );
                           else if( HAS_CONST_CHAR_PREFIX( extra, c_cws_uri_suffix_enums_extra_prefix ) )
                           {
                              extra = extra.substr( CONST_LENGTH( c_cws_uri_suffix_enums_extra_prefix ) );

                              extra = c_storage_module_enums_id_prefix + upper( extra );

                              ostringstream osstr;

                              if( !is_json_output )
                                 write_graph( graph, &osstr, &extra );
                              else
                              {
                                 const section_node* p_section_node
                                  = get_section_node_from_path( root_node, extra );

                                 convert_sio_to_json( *p_section_node, osstr );
                              }

                              response = osstr.str( );
                           }
                           else if( extra == c_cws_uri_suffix_lists_extra )
                           {
                              string query;

                              if( is_admin )
                                 query = c_storage_module_lists_available_admin_query;
                              else
                                 query = c_storage_module_lists_available_non_admin_query;

                              response = get_attributes_for_name_query( root_node, query, is_json_output );
                           }
                           else if( HAS_CONST_CHAR_PREFIX( extra, c_cws_uri_suffix_lists_extra_prefix ) )
                           {
                              extra = extra.substr( CONST_LENGTH( c_cws_uri_suffix_lists_extra_prefix ) );

                              extra = c_storage_module_lists_id_prefix + upper( extra );

                              ostringstream osstr;

                              if( !is_json_output )
                                 write_graph( graph, &osstr, &extra );
                              else
                              {
                                 const section_node* p_section_node
                                  = get_section_node_from_path( root_node, extra );

                                 convert_sio_to_json( *p_section_node, osstr );
                              }

                              response = osstr.str( );
                           }
                           else if( extra == c_cws_uri_suffix_views_extra )
                           {
                              string query;

                              if( is_admin )
                                 query = c_storage_module_views_available_admin_query;
                              else
                                 query = c_storage_module_views_available_non_admin_query;

                              response = get_attributes_for_name_query( root_node, query, is_json_output );
                           }
                           else if( HAS_CONST_CHAR_PREFIX( extra, c_cws_uri_suffix_views_extra_prefix ) )
                           {
                              extra = extra.substr( CONST_LENGTH( c_cws_uri_suffix_views_extra_prefix ) );

                              extra = c_storage_module_views_id_prefix + upper( extra );

                              ostringstream osstr;

                              if( !is_json_output )
                                 write_graph( graph, &osstr, &extra );
                              else
                              {
                                 const section_node* p_section_node
                                  = get_section_node_from_path( root_node, extra );

                                 convert_sio_to_json( *p_section_node, osstr );
                              }

                              response = osstr.str( );
                           }

                           if( !response.empty( ) )
                              found = true;
                        }
                     }
                  }
               }
               else if( is_get_request
                && get_system_variable( web_storage_var_name ).empty( )
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_strings_prefix ) )
               {
                  // FUTURE: This message should be handled as a server string message.
                  error = "No storage is currently attached to this session.";
               }
               else if( is_get_request
                && get_system_variable( web_storage_var_name ).empty( )
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_instances_prefix ) )
               {
                  // FUTURE: This message should be handled as a server string message.
                  error = "No storage is currently attached to this session.";
               }
               else if( ( is_get_request
                || is_patch_request || is_post_request || is_delete_request )
                && ( instance_module_id.empty( ) || instance_mclass_id.empty( ) )
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_instances_prefix ) )
               {
                  // FUTURE: This message should be handled as a server string message.
                  error = "Instance request requires an endpoint with module and class ids.";
               }
               else if( is_post_request
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_unlock_keys_prefix ) )
               {
                  string key( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_unlock_keys_prefix ) ) );

                  if( !has_system_variable( e_special_var_sid_locked ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Unlock key is not usuable when the system is not currently locked.";
                  else
                  {
                     try
                     {
                        string encrypted;

                        string prefix( c_ext_unlock_iterations );

                        if( has_system_variable( e_special_var_sid_extern ) )
                           prefix += " ";
                        else
                           prefix.erase( );

                        if( get_system_variable( e_special_var_blockchain_backup_identity ).empty( ) )
                           encrypted = buffer_file( c_ciyam_server_sid_file );

                        set_identity( prefix + key, encrypted.empty( ) ? 0 : encrypted.c_str( ) );

                        found = true;
                     }
                     catch( exception& x )
                     {
                        error = x.what( );
                     }
                  }
               }
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_javascripts ) )
               {
                  found = true;

                  response = get_files_for_endpoint( access, e_special_var_cws_scripts,
                   c_ciyam_prefix, c_js_suffix, is_json_output, use_none_response );
               }
               else if( is_put_request && ( uri_suffix == c_cws_uri_suffix_javascripts ) )
               {
                  string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_js_suffix );

                  if( payload.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Javascript data was not provided.";
                  else if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Javascript data cannot be saved whilst system is locked.";
                  else
                  {
                     found = true;

                     write_file( file_name, payload );

                     set_system_variable( e_special_var_cws_scripts, "" );

                     // NOTE: This delay is used to reduce possible I/O overloading.
                     msleep( c_save_data_delay );
                  }
               }
               else if( is_get_request && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_javascripts_prefix ) )
               {
                  string name( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_javascripts_prefix ) ) );

                  if( ( access != g_cws_admin_token ) && ( name != access )
                   && is_pin_token( name ) && ( name.length( ) == c_cws_access_length ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Javascript for '" + name + "' is unavailable.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + name + c_js_suffix );

                     if( !file_exists( file_name ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Javascript '" + file_name + "' was not found.";
                     else
                     {
                        found = true;

                        string script_data( opt_buffer_file( file_name ) );

                        replace( script_data, c_ciyam_prefix + name, c_ciyam_prefix + access );

                        if( !is_json_output )
                           response = script_data;
                        else
                           response = "{\"javascript\":\"" + escaped_json( script_data ) + "\"}";
                     }
                  }
               }
               else if( is_delete_request && ( uri_suffix == c_cws_uri_suffix_javascripts ) )
               {
                  if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Javascript data cannot be erased whilst the system is locked.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_js_suffix );

                     file_remove( file_name );

                     if( !file_exists( file_name ) )
                     {
                        found = true;

                        set_system_variable( e_special_var_cws_scripts, "" );
                     }
                     else
                        // FUTURE: This message should be handled as a server string message.
                        error = "Javascript could not be erased (contact the administrator).";
                  }
               }
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_stylesheets ) )
               {
                  found = true;

                  response = get_files_for_endpoint( access,
                   e_special_var_cws_ssheets, 0, c_css_suffix, is_json_output, use_none_response );
               }
               else if( is_put_request && ( uri_suffix == c_cws_uri_suffix_stylesheets ) )
               {
                  string file_name( g_cws_artifacts_dir + '/' + access + c_css_suffix );

                  if( payload.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Stylesheet data was not provided.";
                  else if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Stylesheet data cannot be saved whilst system is locked.";
                  else
                  {
                     found = true;

                     write_file( file_name, payload );

                     set_system_variable( e_special_var_cws_ssheets, "" );

                     // NOTE: This delay is used to reduce possible I/O overloading.
                     msleep( c_save_data_delay );
                  }
               }
               else if( is_get_request && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_stylesheets_prefix ) )
               {
                  string name( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_stylesheets_prefix ) ) );

                  if( ( access != g_cws_admin_token ) && ( name != access )
                   && is_pin_token( name ) && ( name.length( ) == c_cws_access_length ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Stylesheet for '" + name + "' is unavailable.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + name + c_css_suffix );

                     if( !file_exists( file_name ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Stylesheet '" + file_name + "' was not found.";
                     else
                     {
                        found = true;

                        string style_data( opt_buffer_file( file_name ) );

                        if( !is_json_output )
                           response = style_data;
                        else
                           response = "{\"stylesheet\":\"" + escaped_json( style_data ) + "\"}";
                     }
                  }
               }
               else if( is_delete_request && ( uri_suffix == c_cws_uri_suffix_stylesheets ) )
               {
                  if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Stylesheet data cannot be erased whilst the system is locked.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + access + c_css_suffix );

                     file_remove( file_name );

                     if( !file_exists( file_name ) )
                     {
                        found = true;

                        set_system_variable( e_special_var_cws_ssheets, "" );
                     }
                     else
                        // FUTURE: This message should be handled as a server string message.
                        error = "Stylesheet could not be erased (contact the administrator).";
                  }
               }
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_webcmdlists ) )
               {
                  found = true;

                  response = get_files_for_endpoint( access, e_special_var_cws_webcmds,
                   c_ciyam_prefix, c_list_suffix, is_json_output, use_none_response );
               }
               else if( is_put_request && ( uri_suffix == c_cws_uri_suffix_webcmdlists ) )
               {
                  string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_list_suffix );

                  if( payload.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Commands list data was not provided.";
                  else if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Commands list data cannot be saved whilst system is locked.";
                  else
                  {
                     found = true;

                     write_file( file_name, payload );

                     set_system_variable( e_special_var_cws_webcmds, "" );

                     // NOTE: This delay is used to reduce possible I/O overloading.
                     msleep( c_save_data_delay );
                  }
               }
               else if( is_get_request && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_webcmdlists_prefix ) )
               {
                  string name( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_webcmdlists_prefix ) ) );

                  if( ( access != g_cws_admin_token ) && ( name != access )
                   && is_pin_token( name ) && ( name.length( ) == c_cws_access_length ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Commands list for '" + name + "' is unavailable.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + name + c_list_suffix );

                     if( !file_exists( file_name ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Commands list '" + file_name + "' was not found.";
                     else
                     {
                        found = true;

                        string style_data( opt_buffer_file( file_name ) );

                        if( !is_json_output )
                           response = style_data;
                        else
                           response = "{\"webcmdlist\":\"" + escaped_json( style_data ) + "\"}";
                     }
                  }
               }
               else if( is_delete_request && ( uri_suffix == c_cws_uri_suffix_webcmdlists ) )
               {
                  if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Commands list data cannot be erased whilst the system is locked.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_list_suffix );

                     file_remove( file_name );

                     if( !file_exists( file_name ) )
                     {
                        found = true;

                        set_system_variable( e_special_var_cws_webcmds, "" );
                     }
                     else
                        // FUTURE: This message should be handled as a server string message.
                        error = "Commands list could not be erased (contact the administrator).";
                  }
               }
               // NOTE: Credentials for the call relay, for calls between networks - coturn's "TURN REST" ones: the
               // username is when they expire and whose they are, and the password a hash of it keyed by the secret
               // the relay was given, so nothing is kept for anyone and they stop working by themselves. Then where
               // the relay is, if it was told. "[none]" if this node has no relay.
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_relay ) )
               {
                  found = true;

                  // NOTE: Read once, then checked - decrypted only when encrypted (with a ':'), one from "CIYAM_TURN_SECRET" as
                  // given. Read twice, a setting being cleared in between could have credentials made from "@none" (found by review).
                  string secret( get_turn_secret( ) );

                  if( secret.empty( ) || ( secret == g_none_var ) )
                     use_none_response = true;
                  else
                  {
                     int64_t expires = ( ( ( now + c_cws_relay_seconds ) / c_cws_relay_rounding ) + 1 ) * c_cws_relay_rounding;

                     string relay_username( to_string( expires ) + ':' + username );

                     unsigned char buffer[ c_sha1_digest_size ];

                     hmac_sha1( secret, relay_username, buffer );

                     string relay_password( base64::encode( buffer, c_sha1_digest_size ) );

                     string relay_port( get_system_variable( e_special_var_system_setting_turn_port ) );

                     // NOTE: With "@ip_ext_addr" resolved - the setting holds that name unless set otherwise, and a phone
                     // given it has no relay at all.
                     string relay_address( get_turn_ip_addr( ) );

                     // NOTE: The port as a fourth line, after the address - an empty line for no address, so each keeps its place.
                     if( !is_json_output )
                        response = relay_username + '\n' + relay_password
                         + ( ( relay_address.empty( ) && relay_port.empty( ) ) ? "" : '\n' + relay_address )
                         + ( relay_port.empty( ) ? "" : '\n' + relay_port );
                     else
                        response = "{\"username\":\"" + escaped_json( relay_username ) + "\",\"credential\":\""
                         + relay_password + "\",\"address\":\"" + relay_address + "\",\"port\":\"" + relay_port + "\"}";
                  }
               }
               // NOTE: Joining a room's group call (2026-11-28, "Group Calls with LiveKit") - for a member of the room only, LiveKit's
               // address, a token to join the room's LiveKit room ("livekit_token( )"), and that room's name - the node's, not the
               // person's choice ("livekit_room_name( )"). "[none]" if this node has no LiveKit (its address, key or secret not set).
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_call ) )
               {
                  found = true;

                  string room;

                  if( option_parameters.count( c_cws_request_call_options_room ) )
                     room = option_parameters[ c_cws_request_call_options_room ];

                  // NOTE: Each read once, then checked - as the relay's secret (a setting cleared in between, found by review).
                  string url( get_livekit_url( ) );
                  string api_key( get_livekit_api_key( ) );
                  string secret( get_livekit_secret( ) );

                  if( url.empty( ) || ( url == g_none_var ) || api_key.empty( ) || ( api_key == g_none_var )
                   || secret.empty( ) || ( secret == g_none_var ) )
                     use_none_response = true;
                  else if( !is_room_member( username, room ) )
                  {
                     TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) call refused for " + username + " in room " + room );

                     // FUTURE: This message should be handled as a server string message.
                     error = "Only a member of the room can join its call.";
                  }
                  else
                  {
                     string livekit_room( livekit_room_name( secret, room ) );

                     string token( livekit_token( api_key, secret, livekit_room, username, device, now ) );

                     TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) call token for " + username + " in room " + room );

                     if( !is_json_output )
                        response = url + '\n' + token + '\n' + livekit_room;
                     else
                        response = "{\"url\":\"" + escaped_json( url ) + "\",\"token\":\"" + token
                         + "\",\"room\":\"" + livekit_room + "\"}";
                  }
               }
               // NOTE: The signed-in person's own ntfy topic, and the ntfy server - for their phone to subscribe to, so the
               // node can reach them with the chat closed (2026-11-17: a call ringing a phone). Made from a
               // key of their own, made the first time they ask. "[none]" if the node has no ntfy server.
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_alerts ) )
               {
                  found = true;

                  string server( get_ntfy_server( ) );

                  if( server.empty( ) || ( server == g_none_var ) )
                     use_none_response = true;
                  else
                  {
                     string key( get_alerts_key( username, true ) );

                     string topic( key.empty( ) ? string( ) : alerts_topic( key ) );

                     if( topic.empty( ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "No alerts are available for this account.";
                     else if( !is_json_output )
                        response = topic + '\n' + server;
                     else
                        response = "{\"topic\":\"" + topic + "\",\"server\":\"" + escaped_json( server ) + "\"}";
                  }
               }
               // NOTE: A call starting - the other person in a direct message rung on their own ntfy topic, so their phone rings
               // with the chat closed. Only in a direct message between just the two of them, no more often than each
               // "c_cws_ring_seconds", and saying only who is calling (the call itself is sealed between them). "[none]" if they
               // have never asked for their topic, so the caller can be told - or are in the chat now, where it rings instead
               // (2026-12-09: their phone rang on and on as they had the chat open).
               else if( is_post_request && ( uri_suffix == c_cws_uri_suffix_ring ) )
               {
                  string room;

                  if( option_parameters.count( c_cws_request_ring_options_room ) )
                     room = option_parameters[ c_cws_request_ring_options_room ];

                  string other( ring_other_person( username, room ) );

                  if( ( option_parameters.size( ) != 1 ) || other.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "A call can only ring someone in a direct message with them.";
                  else
                  {
                     found = true;

                     // NOTE: Kept for every page of theirs to ring (2026-12-21) - whether or not their phone is rung.
                     ring_keep( other, username, room, now );

                     string key( get_alerts_key( other, false ) );

                     if( key.empty( ) || has_current_session( other, now ) )
                        use_none_response = true;
                     else if( !take_ring( username, room, now ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Rung just now - wait a few seconds.";
                     else
                     {
                        string title( "Call" );
                        string priority( "urgent" );
                        string tags( "telephone_receiver" );

                        bool sent = true;

                        send_ntfy_message( key, username + " is calling", &title, &priority, &tags, &sent );

                        // NOTE: Sent, the answer is "[okay]" (an empty response).
                        if( !sent )
                           // FUTURE: This message should be handled as a server string message.
                           error = "This node has no ntfy server to ring with.";
                     }
                  }
               }
               // NOTE: A call ringing (2026-12-21) - with no options, the one ringing for this person, as "<room> <caller> <seconds
               // left>" (so every page of theirs rings, not the chat alone), or "[none]"; with "room", how the ring this person began
               // there is - "ringing" or "declined" (by the one called, from a page other than the chat), or "[none]".
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_ring ) )
               {
                  string room;

                  if( option_parameters.count( c_cws_request_ring_options_room ) )
                     room = option_parameters[ c_cws_request_ring_options_room ];

                  string other( room.empty( ) ? string( ) : ring_other_person( username, room ) );

                  if( !option_parameters.empty( ) && ( ( option_parameters.size( ) != 1 ) || other.empty( ) ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "A call can only ring someone in a direct message with them.";
                  else
                  {
                     found = true;

                     string ring( room.empty( ) ? ring_for( username, now ) : ring_state( other, username, room, now ) );

                     if( ring.empty( ) )
                        use_none_response = true;
                     else if( !is_json_output )
                        response = ring;
                     else if( !room.empty( ) )
                        response = "{\"state\":\"" + ring + "\"}";
                     else
                     {
                        vector< string > parts;

                        split( ring, parts, ' ' );

                        response = "{\"room\":\"" + parts[ 0 ] + "\",\"caller\":\"" + escaped_json( parts[ 1 ] ) + "\",\"left\":" + parts[ 2 ] + "}";
                     }
                  }
               }
               // NOTE: A call's ring in a direct message cleared by its caller (answered, ended or given up), or declined by the one
               // called (2026-12-21).
               else if( is_delete_request && ( uri_suffix == c_cws_uri_suffix_ring ) )
               {
                  string room;

                  if( option_parameters.count( c_cws_request_ring_options_room ) )
                     room = option_parameters[ c_cws_request_ring_options_room ];

                  string other( ring_other_person( username, room ) );

                  if( ( option_parameters.size( ) != 1 ) || other.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "A call can only ring someone in a direct message with them.";
                  else
                  {
                     found = true;

                     ring_clear( username, other, room );
                  }
               }
               // NOTE: A place for moving this browser's accounts to a new phone, opened under the id made from its code, with the
               // hash of the old phone's own secret ("move_request( )" - asked without a session from then on).
               else if( is_post_request && ( uri_suffix == c_cws_uri_suffix_move ) )
               {
                  string id( move_option( option_parameters, c_cws_request_move_options_id ) );
                  string owner( move_option( option_parameters, c_cws_request_move_options_owner ) );

                  if( ( option_parameters.size( ) != 2 ) || !is_move_hex( id ) || !is_move_hex( owner ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for move.";
                  else
                  {
                     move_open_result result = open_move( id, owner, username, now );

                     if( result == e_move_open_result_in_use )
                        // FUTURE: This message should be handled as a server string message.
                        error = "That code is already in use - show a new one.";
                     else if( result == e_move_open_result_too_many )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Too many moves are waiting - try again in a few minutes.";
                     else
                        found = true;
                  }
               }
               // NOTE: A key exchange's answer left for the device it is for, so that device needn't scan it (2026-11-18: Give
               // keys in one scan) - under the id the device asks with, for one person: the administrator may leave one
               // for anyone (Give keys), anyone else only for themselves (Add another device). The answer is sealed on the device that
               // made it, for the other alone - the node can neither open it nor make one the other would take (while the pages it
               // serves are as they are).
               else if( is_post_request && ( uri_suffix == c_cws_uri_suffix_handover ) )
               {
                  // NOTE: Counted before any is read, as reading a missing one adds it.
                  bool has_options = ( option_parameters.size( ) == 3 ) && option_parameters.count( c_cws_request_handover_options_id )
                   && option_parameters.count( c_cws_request_handover_options_for ) && option_parameters.count( c_cws_request_handover_options_answer );

                  string id( option_parameters[ c_cws_request_handover_options_id ] );
                  string for_user( option_parameters[ c_cws_request_handover_options_for ] );
                  string answer( option_parameters[ c_cws_request_handover_options_answer ] );

                  if( !has_options || ( id.length( ) != 64 ) || ( id.find_first_not_of( "0123456789abcdef" ) != string::npos )
                   || answer.empty( ) || ( answer.length( ) > c_cws_handover_answer_max )
                   || ( answer.find_first_not_of( "0123456789abcdef." ) != string::npos ) || for_user.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for handover.";
                  else if( ( access != g_cws_admin_token ) && ( for_user != username ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Only the administrator can leave keys for someone else.";
                  else
                  {
                     handover_result result = leave_handover( id, for_user, answer, username, access == g_cws_admin_token, now );

                     if( result == e_handover_result_taken )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Keys are already waiting to be collected with that code.";
                     else if( result == e_handover_result_too_many )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Too many are waiting to be collected - try again in a few minutes.";
                     else
                        found = true;
                  }
               }
               // NOTE: The answer left for this device's code, handed over once - "[none]" if there is none for this person (yet).
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_handover ) )
               {
                  bool has_options = ( option_parameters.size( ) == 1 ) && option_parameters.count( c_cws_request_handover_options_id );

                  string id( option_parameters[ c_cws_request_handover_options_id ] );

                  if( !has_options || ( id.length( ) != 64 ) || ( id.find_first_not_of( "0123456789abcdef" ) != string::npos ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for handover.";
                  else
                  {
                     found = true;

                     string answer( take_handover( id, username, now ) );

                     if( answer.empty( ) )
                        use_none_response = true;
                     else if( !is_json_output )
                        response = answer;
                     else
                        response = "{\"answer\":\"" + answer + "\"}";
                  }
               }
               // NOTE: This person has just added "name" as a contact (2026-12-03: the contact card) - for "name"'s open card to
               // ask about. Only ever told to the one added, so it says nothing to anyone else, and a claim not true closes no card:
               // a card closes only for the one whose code it has read.
               else if( is_post_request && ( uri_suffix == c_cws_uri_suffix_added ) )
               {
                  bool has_options = ( option_parameters.size( ) == 1 ) && option_parameters.count( c_cws_request_added_options_name );

                  string name( option_parameters[ c_cws_request_added_options_name ] );

                  if( !has_options || !is_contact_name( name ) || ( name == username ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for added.";
                  else if( !note_added( username, name, now ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Too many contacts added just now - try again in a few minutes.";
                  else
                     found = true;
               }
               // NOTE: Who has added this person in the last "within" seconds (at most "c_cws_added_seconds") - one name a line,
               // or "[none]".
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_added ) )
               {
                  bool has_options = ( option_parameters.size( ) == 1 ) && option_parameters.count( c_cws_request_added_options_within );

                  string within( option_parameters[ c_cws_request_added_options_within ] );

                  if( !has_options || within.empty( ) || ( within.length( ) > 6 ) || ( within.find_first_not_of( "0123456789" ) != string::npos ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for added.";
                  else
                  {
                     found = true;

                     vector< string > names( added_within( username,
                      min( from_string< int64_t >( within ), c_cws_added_seconds ), now ) );

                     if( names.empty( ) )
                        use_none_response = true;
                     else if( !is_json_output )
                     {
                        for( size_t i = 0; i < names.size( ); i++ )
                           response += ( i ? "\n" : "" ) + names[ i ];
                     }
                     else
                     {
                        response = "{\"added\":[";

                        for( size_t i = 0; i < names.size( ); i++ )
                           response += ( i ? ",\"" : "\"" ) + names[ i ] + "\"";

                        response += "]}";
                     }
                  }
               }
               // NOTE: This person is typing in "room" (POST), or has stopped (DELETE) - marked on the others' reads of the room
               // ("typing_in( )"). A room they are not in is never read with them on its member line, so is never marked.
               else if( ( is_post_request || is_delete_request ) && ( uri_suffix == c_cws_uri_suffix_typing ) )
               {
                  bool has_options = ( option_parameters.size( ) == 1 ) && option_parameters.count( c_cws_request_typing_options_room );

                  string typing_room( option_parameters[ c_cws_request_typing_options_room ] );

                  if( !has_options || ( typing_room.length( ) != 7 ) || ( typing_room.find_first_not_of( "0123456789" ) != string::npos )
                   || ( typing_room == c_web_session_entrance_room_number ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for typing.";
                  else
                  {
                     found = true;

                     if( is_post_request )
                        note_typing( username, typing_room, now );
                     else
                        clear_typing( username, typing_room );
                  }
               }
               // NOTE: The node's version (2026-12-04: for the apps' About) - its installed version and release, as the server
               // keeps them ("@version").
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_version ) )
               {
                  found = true;

                  response = get_system_variable( e_special_var_version );

                  if( is_json_output )
                     response = "{\"version\":\"" + escaped_json( response ) + "\"}";
               }
               // NOTE: Of "names" (separated by commas, at most "c_cws_pictures_most"), those with a picture - each a line of
               // their name, the picture's file and when it last changed (Unix seconds) - or "[none]".
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_pictures ) )
               {
                  bool has_options = ( option_parameters.size( ) == 1 ) && option_parameters.count( c_cws_request_pictures_options_names );

                  vector< string > names;

                  if( has_options )
                     split( option_parameters[ c_cws_request_pictures_options_names ], names, ',' );

                  bool is_okay = has_options && !names.empty( ) && ( names.size( ) <= c_cws_pictures_most );

                  for( size_t i = 0; is_okay && ( i < names.size( ) ); i++ )
                     is_okay = is_contact_name( names[ i ] );

                  if( !is_okay )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for pictures.";
                  else
                  {
                     found = true;

                     string web_user_files( g_html_dir + '/' + string( c_user_files_dir ) );

                     set< string > done;

                     size_t count = 0;

                     for( size_t i = 0; i < names.size( ); i++ )
                     {
                        if( done.count( names[ i ] ) )
                           continue;

                        done.insert( names[ i ] );

                        for( size_t j = 0; j < ARRAY_SIZE( c_cws_picture_files ); j++ )
                        {
                           string file_name( web_user_files + '/' + names[ i ] + '/' + c_cws_picture_files[ j ] );

                           if( file_exists( file_name ) )
                           {
                              string when( to_string( last_modification_time( file_name ) ) );

                              if( !is_json_output )
                                 response += ( count ? "\n" : "" ) + names[ i ] + ' ' + c_cws_picture_files[ j ] + ' ' + when;
                              else
                                 response += string( count ? "," : "" ) + "{\"name\":\"" + names[ i ] + "\",\"file\":\""
                                  + c_cws_picture_files[ j ] + "\",\"time\":" + when + "}";

                              ++count;

                              break;
                           }
                        }
                     }

                     if( !count )
                        use_none_response = true;
                     else if( is_json_output )
                        response = "{\"pictures\":[" + response + "]}";
                  }
               }
               // NOTE: Of "names" (separated by commas, at most "c_cws_pictures_most"), those with a display name - each a line of
               // their name and the display name's UTF-8 as hex (2026-12-21) - or "[none]".
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_displays ) )
               {
                  bool has_options = ( option_parameters.size( ) == 1 ) && option_parameters.count( c_cws_request_displays_options_names );

                  vector< string > names;

                  if( has_options )
                     split( option_parameters[ c_cws_request_displays_options_names ], names, ',' );

                  bool is_okay = has_options && !names.empty( ) && ( names.size( ) <= c_cws_pictures_most );

                  for( size_t i = 0; is_okay && ( i < names.size( ) ); i++ )
                     is_okay = is_contact_name( names[ i ] );

                  if( !is_okay )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid options '" + options + "' for displays.";
                  else
                  {
                     found = true;

                     set< string > done;

                     size_t count = 0;

                     for( size_t i = 0; i < names.size( ); i++ )
                     {
                        if( done.count( names[ i ] ) )
                           continue;

                        done.insert( names[ i ] );

                        string pin;

                        if( !has_user_name( names[ i ], &pin ) )
                           continue;

                        string display( get_user_display_name( pin ) );

                        if( display.empty( ) )
                           continue;

                        if( !is_json_output )
                           response += ( count ? "\n" : "" ) + names[ i ] + ' ' + display;
                        else
                           response += string( count ? "," : "" ) + "{\"name\":\"" + names[ i ] + "\",\"display\":\"" + display + "\"}";

                        ++count;
                     }

                     if( !count )
                        use_none_response = true;
                     else if( is_json_output )
                        response = "{\"displays\":[" + response + "]}";
                  }
               }
               // NOTE: A user's own keys (encrypted before they get here) which are only
               // ever available to their owner (so unlike "webcmdlists" there is no way
               // to fetch another's, not even for "admin", and "http_handler.cpp" won't
               // serve the files at all).
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_user_keys ) )
               {
                  string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_keys_suffix );

                  found = true;

                  if( !file_exists( file_name ) )
                     use_none_response = true;
                  else
                  {
                     string keys_data( opt_buffer_file( file_name ) );

                     if( !is_json_output )
                        response = keys_data;
                     else
                        response = "{\"user_keys\":\"" + escaped_json( keys_data ) + "\"}";
                  }
               }
               else if( is_put_request && ( uri_suffix == c_cws_uri_suffix_user_keys ) )
               {
                  string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_keys_suffix );

                  if( payload.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "User keys data was not provided.";
                  else if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "User keys data cannot be saved whilst system is locked.";
                  else if( !is_permitted_by_keys_guard( file_name, payload ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "User keys can only be replaced using the words they were set up with.";
                  else
                  {
                     // NOTE: Checked again whilst locked so that a guard marked meanwhile (by an "admin"
                     // reset or a password reset with words) cannot be overwritten by an older one.
                     // Empty code block for scope purposes.
                     {
                        guard g( g_mutex );

                        if( !is_permitted_by_keys_guard( file_name, payload ) )
                           // FUTURE: This message should be handled as a server string message.
                           error = "User keys can only be replaced using the words they were set up with.";
                        else
                        {
                           found = true;

                           // NOTE: Keeps a ".KEYS" backup of the old keys (so they can be restored if need be)
                           // but will not overwrite an existing backup (in case the key replacement was issued
                           // from a compromised device).
                           if( file_exists( file_name ) )
                           {
                              string original_keys( replaced( file_name, c_keys_suffix, upper( c_keys_suffix ) ) );

                              if( !file_exists( original_keys ) )
                                 file_rename( file_name, original_keys );
                           }

                           write_file( file_name, payload );
                        }
                     }

                     // NOTE: This delay is used to reduce possible I/O overloading.
                     if( found )
                        msleep( c_save_data_delay );
                  }
               }
               else if( is_delete_request && ( uri_suffix == c_cws_uri_suffix_user_keys ) )
               {
                  if( is_locked )
                     // FUTURE: This message should be handled as a server string message.
                     error = "User keys data cannot be erased whilst the system is locked.";
                  else if( !is_permitted_by_keys_guard(
                   g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_keys_suffix, payload, true ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "User keys can only be erased using the words they were set up with.";
                  else
                  {
                     string file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + access + c_keys_suffix );

                     file_remove( file_name );

                     if( !file_exists( file_name ) )
                        found = true;
                     else
                        // FUTURE: This message should be handled as a server string message.
                        error = "User keys could not be erased (contact the administrator).";
                  }
               }
               else if( ( is_get_request && ( uri_suffix == c_cws_uri_suffix_user_files ) )
                || ( ( is_get_request || is_patch_request || is_delete_request )
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_user_files_prefix ) ) )
               {
                  found = true;

                  set< string > file_names;

                  file_filter ff;

                  string web_user_files( g_html_dir + '/' + string( c_user_files_dir ) );

                  web_user_files += '/' + username;

                  if( dir_exists( web_user_files ) )
                  {
                     fs_iterator fs( web_user_files, &ff );

                     while( fs.has_next( ) )
                     {
                        string next( fs.get_name( ) );

                        if( next != c_web_session_attachment_index )
                           file_names.insert( next );
                     }
                  }

                  // NOTE: Those in their "private" folder too, which only they can read - as "private/<name>" (2026-11-29).
                  string private_prefix( string( c_user_files_private_dir ) + '/' );

                  if( dir_exists( web_user_files + '/' + c_user_files_private_dir ) )
                  {
                     fs_iterator fs( web_user_files + '/' + c_user_files_private_dir, &ff );

                     while( fs.has_next( ) )
                        file_names.insert( private_prefix + fs.get_name( ) );
                  }

                  if( is_get_request && ( uri_suffix != c_cws_uri_suffix_user_files ) )
                  {
                     // NOTE: One of the user's files, with "hash" - its SHA-256 (2026-11-29), so a page can tell whether a file it
                     // is about to upload is already there without fetching it.
                     string name( url_decoded( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_user_files_prefix ) ) ) );

                     if( !option_parameters.count( c_cws_request_user_files_review_options_hash ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User file review requires the 'hash' option.";
                     else if( !file_names.count( name ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User file '" + name + "' was not found.";
                     else
                     {
                        sha256 hash;

                        hash.update( web_user_files + '/' + name, true );

                        response = hash.get_digest_as_string( );

                        if( is_json_output )
                           response = "{\"hash\":\"" + response + "\"}";
                     }
                  }
                  else if( is_get_request && option_parameters.count( c_cws_request_user_files_review_options_attached ) )
                  {
                     // NOTE: Those attached to messages, as "<name> <messages> <room>" (2026-12-15), and a label if kept (2026-12-16) -
                     // not those of messages gone since ("prune_gone_attachments( )").
                     prune_gone_attachments( web_user_files );

                     map< string, string > uses( attachment_uses( web_user_files ) );

                     for( map< string, string >::iterator i = uses.begin( ); i != uses.end( ); ++i )
                     {
                        if( !response.empty( ) )
                           response += '\n';

                        response += i->first + ' ' + i->second;
                     }

                     if( response.empty( ) )
                        use_none_response = true;
                     else if( is_json_output )
                     {
                        vector< string > lines;

                        split( response, lines, '\n' );

                        response = as_json_array( "files", lines );
                     }
                  }
                  else if( is_get_request && option_parameters.count( c_cws_request_user_files_review_options_usage ) )
                  {
                     if( access != g_cws_admin_token )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Only the administrator can review everyone's use of files.";
                     else
                        response = user_files_usage( g_html_dir + '/' + string( c_user_files_dir ) );
                  }
                  else if( is_patch_request )
                  {
                     // NOTE: A file moved into or out of its owner's private folder ("private=1" or "0", 2026-11-29), and
                     // answered with its name as it is then - never over a file of the same name already there.
                     string name( url_decoded( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_user_files_prefix ) ) ) );

                     string value( option_parameters.count( c_cws_request_user_files_update_options_private )
                      ? option_parameters[ c_cws_request_user_files_update_options_private ] : string( ) );

                     if( ( value != c_true_value ) && ( value != c_false_value ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User file update requires 'private' to be either 1 or 0.";
                     else if( ( value == c_true_value ) && attachment_uses( web_user_files ).count( name ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User file '" + name + "' is attached to a message so cannot be made private.";
                     else if( !file_names.count( name ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User file '" + name + "' was not found.";
                     else
                     {
                        bool is_private = ( name.find( private_prefix ) == 0 );

                        string new_name( name );

                        if( ( value == c_true_value ) && !is_private )
                           new_name = private_prefix + name;
                        else if( ( value == c_false_value ) && is_private )
                           new_name.erase( 0, private_prefix.length( ) );

                        if( new_name != name )
                        {
                           string private_dir( web_user_files + '/' + c_user_files_private_dir );

                           if( file_names.count( new_name ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "User file '" + new_name + "' already exists.";
                           else
                           {
                              if( !dir_exists( private_dir ) )
                                 create_dir( private_dir );

                              if( !file_rename( web_user_files + '/' + name, web_user_files + '/' + new_name ) )
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "User file '" + name + "' could not be moved.";
                           }
                        }

                        if( error.empty( ) )
                        {
                           if( !is_json_output )
                              response = new_name;
                           else
                              response = "{\"file\":\"" + escaped_json( new_name ) + "\"}";
                        }
                     }
                  }
                  else if( is_delete_request )
                  {
                     // NOTE: Decoded - a browser sends a name's space as "%20", and every "prefixed" name has one (ISS-062).
                     string name_or_unix_time( url_decoded( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_user_files_prefix ) ) ) );

                     if( name_or_unix_time.empty( ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User file requires a name or prefix in order to perform a delete.";
                     else
                     {
                        bool removed = false;

                        bool is_unix_time = false;

                        // NOTE: "private/<name or unix time>" for one in their private folder.
                        string folder;

                        if( name_or_unix_time.find( private_prefix ) == 0 )
                           folder = private_prefix;

                        if( name_or_unix_time.substr( folder.length( ) ).find_first_not_of( "0123456789" ) == string::npos )
                        {
                           is_unix_time = true;

                           name_or_unix_time += ' ';
                        }

                        auto i = file_names.lower_bound( name_or_unix_time );

                        if( i != file_names.end( ) )
                        {
                           if( ( !is_unix_time && ( *i == name_or_unix_time ) )
                            || ( is_unix_time && ( i->find( name_or_unix_time ) == 0 ) ) )
                           {
                              removed = true;

                              file_remove( web_user_files + '/' + *i );

                              forget_attachment( web_user_files, *i );
                           }
                        }

                        if( !removed )
                           // FUTURE: This message should be handled as a server string message.
                           error = "User file matching '" + name_or_unix_time + "' was not found.";
                     }
                  }
                  else
                  {
                     // NOTE: With "details", each as "<modified> <bytes> <name>" - when it last changed (unix time) and
                     // its size (2026-11-29).
                     if( option_parameters.count( c_cws_request_user_files_review_options_details ) )
                     {
                        set< string > detailed;

                        for( set< string >::iterator i = file_names.begin( ); i != file_names.end( ); ++i )
                        {
                           string file_name( web_user_files + '/' + *i );

                           detailed.insert( to_string( last_modification_time( file_name ) )
                            + ' ' + to_string( file_size( file_name ) ) + ' ' + *i );
                        }

                        file_names = detailed;
                     }

                     string all_names( join( file_names, '\n' ) );

                     if( all_names.empty( ) )
                        use_none_response = true;
                     else
                     {
                        if( !is_json_output )
                           response = all_names;
                        else
                        {
                           vector< string > names;

                           split( all_names, names, '\n' );

                           response = as_json_array( "files", names );
                        }
                     }
                  }
               }
               else if( is_post_request && ( uri_suffix == c_cws_uri_suffix_users ) )
               {
                  if( access != g_cws_admin_token )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Users can only be maintained by the administrator.";
                  else
                  {
                     bool is_secret = false;
                     bool is_reset = false;

                     string pin, nominated_username;

                     size_t valid_options = 0;

                     if( option_parameters.count( c_cws_request_users_create_options_secret ) )
                     {
                        ++valid_options;

                        is_secret = true;
                     }

                     if( option_parameters.count( c_cws_request_users_create_options_nomimated ) )
                     {
                        ++valid_options;

                        string value( option_parameters[ c_cws_request_users_create_options_nomimated ] );

                        string::size_type pos = value.find( ':' );

                        if( pos != string::npos )
                        {
                           pin = value.substr( 0, pos );

                           value.erase( 0, pos + 1 );
                        }

                        // NOTE: A PIN prefixed with '!' resets an existing user so that it
                        // can be claimed again (with a new password) keeping its username.
                        if( !pin.empty( ) && ( pin[ 0 ] == '!' ) )
                        {
                           is_reset = true;

                           pin.erase( 0, 1 );
                        }

                        string check( value );

                        if( !check.empty( ) && ( check[ 0 ] == '?' ) )
                           check.erase( 0, 1 );

                        if( ( check == c_admin ) || ( check == c_ciyam_tag ) )
                           // FUTURE: This message should be handled as a server string message.
                           error = "Invalid attempt to nominate a reserved username.";
                        else
                        {
                           regex_chain rec( "^[a-z][-a-z0-9]+$&&^.*[a-z0-9]$&&^[-a-z0-9]{3,12}$" );

                           if( ( rec.search( check ) != 0 ) || ( check.find( "--" ) != string::npos ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Username must be 3 to 12 characters: a-z, 0-9 and single hyphens (starting with a letter).";
                           else
                              nominated_username = value;
                        }
                     }

                     if( option_parameters.size( ) > valid_options )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Invalid options '" + options + "' for user creation.";
                     else if( error.empty( ) )
                     {
                        if( is_reset )
                        {
                           string existing_username;

                           if( !pin.empty( ) && has_user_info( pin ) )
                              existing_username = get_user_name( pin );

                           if( is_secret || pin.empty( ) || nominated_username.empty( ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "A user reset requires both the access token and the username.";
                           else if( !has_user_info( pin ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Unknown access pin '" + pin + "' for user reset.";
                           else if( !existing_username.empty( ) && ( existing_username != nominated_username ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Username '" + nominated_username + "' does not match that of '" + pin + "'.";
                        }
                        else if( !pin.empty( ) )
                        {
                           if( has_user_info( pin ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Access token '" + pin + "' has already been allocated.";
                           else if( !is_pin_token( pin ) || ( pin.length( ) != c_cws_access_length ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Invalid nominated access token '" + pin + "' was provided.";
                        }

                        // NOTE: As a nominated username must be used when claimed it cannot be one already taken.
                        string check_username( nominated_username );

                        if( !check_username.empty( ) && ( check_username[ 0 ] == '?' ) )
                           check_username.erase( 0, 1 );

                        if( error.empty( ) && !is_reset && !check_username.empty( ) && has_user_name( check_username ) )
                           // FUTURE: This message should be handled as a server string message.
                           error = "Username '" + check_username + "' has already been taken.";

                        if( error.empty( ) )
                        {
                           found = true;

                           // NOTE: A reset also stops the guard of the user's keys from resetting the password
                           // (2026-11-23) and ends any sessions (as the password they were started with is gone).
                           if( is_reset )
                           {
                              remove_user_info_from_storage( pin );

                              mark_keys_guard( pin );

                              remove_all_sessions_for_access( pin );
                           }

                           temp_umask tum( 077 );

                           string token_prefix( prefix );

                           if( is_secret )
                              token_prefix.erase( c_cws_access_length );

                           string access_token( create_access_token( token_prefix,
                            ( !is_secret ? e_printable_type_numeric : e_printable_type_alpha_lower ), &pin ) );

                           if( !nominated_username.empty( ) )
                              set_system_variable( '>' + g_cws_username_for_prefix + access_token, nominated_username );

                           if( !is_json_output )
                              response = access_token;
                           else
                              response = "{\"token\":\"" + access_token + "\"}";
                        }
                     }
                  }
               }
               else if( is_patch_request
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_users_prefix ) )
               {
                  string pin( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_users_prefix ) ) );

                  if( ( pin != access ) && ( access != g_cws_admin_token ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Users can only be maintained by the administrator.";
                  else
                  {
                     string display, password;

                     size_t valid_options = 0;

                     bool is_keys_op = false;
                     bool is_replace = false;

                     bool is_display = false;
                     bool is_admin_key_op = false;

                     if( option_parameters.count( c_cws_request_users_update_options_keys ) )
                     {
                        if( access != g_cws_admin_token )
                           // FUTURE: This message should be handled as a server string message.
                           error = "User key replace/restore is only available to the administrator.";
                        else
                        {
                           ++valid_options;

                           string keys_op( option_parameters[ c_cws_request_users_update_options_keys ] );

                           is_keys_op = true;

                           if( pin == g_cws_admin_token )
                              is_admin_key_op = true;

                           if( keys_op == c_web_session_users_keys_replace )
                              is_replace = true;
                           else if( keys_op != c_web_session_users_keys_restore )
                              --valid_options;
                        }
                     }
                     else if( option_parameters.count( c_cws_request_users_update_options_display ) )
                     {
                        ++valid_options;

                        is_display = true;

                        display = option_parameters[ c_cws_request_users_update_options_display ];

                        if( !display.empty( ) && ( ( display.length( ) % 2 )
                         || ( display.length( ) > 100 ) || !are_hex_nibbles( display ) ) )
                           throw runtime_error( "invalid display option must be empty or 1-50 hex bytes" );

                        // NOTE: Kept in lower case so that the check of each being unique holds (2026-12-21: the same name was
                        // taken twice as "4D61..." and "4d61..."), and never another's username, nor the administrator's,
                        // ignoring case - else one person could pass for another.
                        display = lower( display );

                        if( !display.empty( ) )
                        {
                           string display_pin;
                           string as_name( lower( hex_decode( display ) ) );

                           if( ( as_name == c_admin ) || ( has_user_name( as_name, &display_pin ) && ( display_pin != pin ) ) )
                              throw runtime_error( "user display name '" + display + "' is another user's name" );
                        }
                     }
                     else if( option_parameters.count( c_cws_request_users_update_options_password ) )
                     {
                        ++valid_options;

                        password = option_parameters[ c_cws_request_users_update_options_password ];
                     }

                     if( !is_admin_key_op && !has_user_info( pin ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Unknown access pin '" + pin + "' for user update.";
                     else if( !valid_options || ( option_parameters.size( ) > valid_options ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Invalid options '" + options + "' for user upddate.";
                     else
                     {
                        found = true;

                        if( !is_keys_op )
                        {
                           if( is_display )
                              replace_user_display_name( pin, display );
                           else
                           {
                              string pwd_hash( password );

                              if( pwd_hash != c_web_session_dummy_pwd_hash )
                                 pwd_hash = sha256( password ).get_digest_as_string( );

                              replace_user_pwd_hash( pin, pwd_hash );

                              // NOTE: If the user is being disabled then will
                              // end all of their sessions now (so that a device
                              // already signed in cannot continue to be used).
                              if( pwd_hash == c_web_session_dummy_pwd_hash )
                                 remove_all_sessions_for_access( pin );
                           }
                        }
                        else
                        {
                           string keys_file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + pin + c_keys_suffix );
                           string save_file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + pin + upper( c_keys_suffix ) );

                           if( is_replace )
                           {
                              if( file_exists( keys_file_name ) )
                                 file_copy( keys_file_name, save_file_name );
                              else
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Current keys (" + pin + ") not found for user upddate.";
                           }
                           else
                           {
                              // NOTE: Restored keys have their guard marked (as a reset does) so that an older
                              // guard in the backup cannot then be used to reset the password with words.
                              if( file_exists( save_file_name ) )
                              {
                                 guard g( g_mutex );

                                 file_copy( save_file_name, keys_file_name );

                                 mark_keys_guard( pin );
                              }
                              else
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Restore keys (" + pin + ") not found for user upddate.";
                           }
                        }
                     }
                  }
               }
               else if( is_delete_request
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_users_prefix ) )
               {
                  if( access != g_cws_admin_token )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Users can only be maintained by the administrator.";
                  else
                  {
                     string pin( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_users_prefix ) ) );

                     if( !has_user_info( pin ) )
                        // FUTURE: This message should be handled as a server string message.
                        error = "Unknown user access '" + pin + "' for removal.";
                     else
                     {
                        found = true;

                        string removed_username( get_user_name( pin ) );

                        remove_user_info_from_storage( pin );

                        // NOTE: Their alerts key too - see "remove_alerts_key".
                        if( !removed_username.empty( ) )
                           remove_alerts_key( removed_username );
                     }
                  }
               }
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_logs ) )
               {
                  if( access != g_cws_admin_token )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Logs can only be viewed by the administrator.";
                  else
                  {
                     found = true;

                     vector< string > log_names;

                     string ciyam_prefix( c_ciyam_prefix );

                     if( file_exists( string( c_ciyam_script ) + c_log_file_ext, true ) )
                        log_names.push_back( replaced( c_ciyam_script, ciyam_prefix, "" ) );

                     if( file_exists( string( c_ciyam_server ) + c_log_file_ext, true ) )
                        log_names.push_back( replaced( c_ciyam_server, ciyam_prefix, "" ) );

                     if( file_exists( string( c_ciyam_update ) + c_log_file_ext, true ) )
                        log_names.push_back( replaced( c_ciyam_update, ciyam_prefix, "" ) );

                     if( !is_json_output )
                        response = join( log_names, '\n' );
                     else
                        response = as_json_array( "all_logs", log_names );
                  }
               }
               else if( is_get_request
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_logs_prefix ) )
               {
                  if( access != g_cws_admin_token )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Logs can only be viewed by the administrator.";
                  else
                  {
                     found = true;

                     string log( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_logs_prefix ) ) );

                     string lines( to_string( c_default_log_tail_lines ) );

                     if( option_parameters.count( c_cws_request_logs_review_options_lines ) )
                        lines = option_parameters[ c_cws_request_logs_review_options_lines ];

                     deque< string > log_lines;

                     string log_file_name( "ciyam_" + log + ".log" );

                     buffer_file_tail( log_file_name, log_lines, from_string< size_t >( lines ) );

                     if( log_lines.empty( ) )
                        use_none_response = true;
                     else
                     {
                        if( !is_json_output )
                           response = join( log_lines, '\n' );
                        else
                           response = as_json_array( "all_lines", log_lines );
                     }
                  }
               }
               else if( is_get_request && ( uri_suffix == c_cws_uri_suffix_users ) )
               {
                  string extra;

                  if( option_parameters.count( c_cws_request_users_review_options_extra ) )
                  {
                     extra = option_parameters[ c_cws_request_users_review_options_extra ];

                     if( extra != c_web_session_users_extra_display )
                        throw runtime_error( "invalid extra option '" + extra + "' for users endpoint" );

                  }

                  found = true;

                  string all_user_pins;

                  // NOTE: If "non-admin" access will
                  // only retrieve "own" information.
                  if( access != g_cws_admin_token )
                     all_user_pins = access;
                  else
                     all_user_pins = get_all_user_pins( );

                  if( all_user_pins.empty( ) )
                     use_none_response = true;
                  else
                  {
                     vector< string > values;

                     values.push_back( "" );
                     values.push_back( "" );

                     if( !extra.empty( ) )
                        values.push_back( "" );

                     vector< string > all_pins;

                     split( all_user_pins, all_pins, '\n' );

                     string all_user_info;

                     for( size_t i = 0; i < all_pins.size( ); i++ )
                     {
                        string next_pin( all_pins[ i ] );

                        string next_name( get_user_name( next_pin ) );

                        string next_display;

                        if( !extra.empty( ) )
                           next_display = get_user_display_name( next_pin );

                        if( !next_name.empty( ) )
                        {
                           string pwd_hash( get_user_pwd_hash( next_pin ) );

                           if( pwd_hash == c_web_session_dummy_pwd_hash )
                              next_name += '~';
                           else
                           {
                              string keys_file_name( g_cws_artifacts_dir + '/' + c_ciyam_prefix + next_pin + c_keys_suffix );

                              bool changed_keys = false;

                              if( !file_exists( keys_file_name ) )
                                 next_name += '?';
                              else
                              {
                                 string saved_file_name( keys_file_name );

                                 replace( saved_file_name, string( c_keys_suffix ), upper( c_keys_suffix ) );

                                 if( !file_exists( saved_file_name ) )
                                    changed_keys = true;
                                 else
                                 {
                                    int64_t keys_tm_val = last_modification_time( keys_file_name );
                                    int64_t saved_tm_val = last_modification_time( saved_file_name );

                                    if( keys_tm_val > saved_tm_val )
                                       changed_keys = true;
                                 }
                              }

                              if( changed_keys )
                                 next_name += '!';
                           }
                        }
                        else
                        {
                           next_name = get_system_variable( g_cws_username_for_prefix + next_pin );

                           if( !next_name.empty( ) )
                              next_name = '_' + next_name;
                        }

                        if( !is_json_output )
                        {
                           if( !all_user_info.empty( ) )
                              all_user_info += '\n';

                           all_user_info += next_pin + ' ' + next_name;

                           if( !extra.empty( ) && !next_display.empty( ) )
                              all_user_info += ' ' + next_display;
                        }
                        else
                        {
                           if( !all_user_info.empty( ) )
                              all_user_info += ",\n";

                           values[ 0 ] = next_pin;
                           values[ 1 ] = next_name;

                           if( !extra.empty( ) )
                              values[ 2 ] = next_display;

                           all_user_info += as_json_array( "", values );
                        }
                     }

                     if( !is_json_output )
                        response = all_user_info;
                     else
                        response = "{\n \"all_users\":\n  [\n" + all_user_info + "\n ]\n}";
                  }
               }
               else if( uri_suffix == c_cws_uri_suffix_settings )
               {
                  if( access != g_cws_admin_token )
                     // FUTURE: This message should be handled as a server string message.
                     error = "All settings can only be reviewed by the administrator.";
                  else
                  {
                     found = true;

                     string settings( get_system_variable( string( c_special_variable_system_setting_prefix ) + "*" ) );

                     replace( settings, c_special_variable_system_setting_prefix, "" );

                     replace( settings,
                      get_special_var_name( e_special_var_ip_ext_addr ), get_system_variable( e_special_var_ip_ext_addr ) );

                     if( !is_json_output )
                        response = settings;
                     else
                     {
                        vector< string > all_settings;

                        split( settings, all_settings, '\n' );

                        response = as_json_array( "all_settings", all_settings );
                     }
                  }
               }
               else if( uri_suffix == c_cws_uri_suffix_storages )
               {
                  found = true;

                  string storages( get_system_variable( e_special_var_storage ) );

                  if( file_exists( c_ciyam_storages_file ) )
                  {
                     storages = buffer_file( c_ciyam_storages_file );

                     // NOTE: Need to strip off the trailing LF (if exists).
                     if( !storages.empty( ) && ( storages[ storages.size( ) - 1 ] == '\n' ) )
                        storages.erase( storages.size( ) - 1 );
                  }

                  to_lower( storages );

                  if( !is_json_output )
                     response = storages;
                  else
                  {
                     vector< string > all_storages;

                     split( storages, all_storages, '\n' );

                     response = as_json_array( "all_storages", all_storages );
                  }
               }
               else if( ( is_get_request || is_patch_request )
                && HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_settings_prefix ) )
               {
                  string setting( uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_settings_prefix ) ) );

                  string var_name( string( c_special_variable_system_setting_prefix ) + setting );

                  // NOTE: Only a plain name - a wildcard ("*") would otherwise read or set every setting at once.
                  string value( ( setting.find_first_not_of( "abcdefghijklmnopqrstuvwxyz_" ) == string::npos )
                   ? get_system_variable( var_name ) : string( ) );

                  if( is_patch_request && ( access != g_cws_admin_token ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Settings can only be changed by the administrator.";
                  // NOTE: The relay's secret and LiveKit's, even encrypted, only for the administrator (2026-11-17).
                  else if( ( ( var_name == get_special_var_name( e_special_var_system_setting_turn_secret ) )
                   || ( var_name == get_special_var_name( e_special_var_system_setting_livekit_secret ) ) ) && ( access != g_cws_admin_token ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "This setting can only be read by the administrator.";
                  else if( value.empty( ) )
                     // FUTURE: This message should be handled as a server string message.
                     error = "Unknown setting name '" + setting + "'";
                  else
                  {
                     found = true;

                     if( is_patch_request )
                     {
                        size_t valid_options = 0;

                        string value;

                        if( option_parameters.count( c_cws_request_settings_update_options_value ) )
                        {
                           ++valid_options;

                           value = option_parameters[ c_cws_request_settings_update_options_value ];

                           if( value == g_none_var )
                              value.erase( );
                        }

                        if( option_parameters.size( ) > valid_options )
                           // FUTURE: This message should be handled as a server string message.
                           error = "Invalid options '" + options + "' for setting update.";
                        else
                        {
                           if( !value.empty( ) )
                           {
                              // NOTE: The ntfy server goes into the "curl" command line that "send_ntfy_message" runs
                              // as "https://<server>/<topic>" so only a host name and an optional port are accepted.
                              if( ( var_name == get_special_var_name( e_special_var_system_setting_ntfy_server ) ) && !is_host_and_port( value ) )
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Invalid ntfy server '" + value + "' (expecting a host name with an optional port).";
                              else if( var_name == get_special_var_name( e_special_var_system_setting_turn_port ) )
                              {
                                 string::size_type pos = value.find( ':' );

                                 string port( value.substr( 0, pos ) );

                                 string tls_port;

                                 if( pos != string::npos )
                                    tls_port = value.substr( pos + 1 );

                                 bool valid = true;

                                 check_port( port, &valid );

                                 // NOTE: Checked whenever there is a ':' - "3478:" would otherwise leave the chat with no relay.
                                 if( valid && ( pos != string::npos ) )
                                    check_port( tls_port, &valid );

                                 if( !valid )
                                    // FUTURE: This message should be handled as a server string message.
                                    error = "Invalid TURN port value(s) must be provided as <port>[:<tls_port>].";
                              }
                              else if( ( var_name == get_special_var_name( e_special_var_system_setting_turn_secret ) )
                               || ( var_name == get_special_var_name( e_special_var_system_setting_livekit_secret ) ) )
                                 value = encrypt_data( value, false, true );
                              else if( ( var_name == get_special_var_name( e_special_var_system_setting_livekit_url ) ) && !is_livekit_url( value ) )
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Invalid LiveKit URL '" + value + "' (expecting wss:// or https:// then a host with an optional port).";
                              else if( ( var_name == get_special_var_name( e_special_var_system_setting_livekit_api_key ) )
                               && !is_livekit_api_key( value ) )
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Invalid LiveKit API key (expecting letters, digits, '-' or '_').";
                              // NOTE: "@ip_ext_addr" too - the default, and better than an address as it follows any change.
                              else if( ( var_name == get_special_var_name( e_special_var_system_setting_turn_ip_addr ) )
                               && ( value != get_special_var_name( e_special_var_ip_ext_addr ) ) )
                              {
                                 bool rc = false;

                                 check_ip_address( value, &rc );

                                 if( !rc )
                                    // FUTURE: This message should be handled as a server string message.
                                    error = "Invalid TURN address value (must be an IPv4 or IPv6 address format).";
                              }
                           }

                           if( error.empty( ) )
                           {
                              set_system_variable( ">" + var_name, value );

                              // NOTE: An empty value first clears the persistent system variable
                              // then restores the "ciyam_server.sio" value (if it is not empty).
                              if( value.empty( ) )
                              {
                                 if( var_name == get_special_var_name( e_special_var_system_setting_ntfy_server ) )
                                    value = get_ntfy_server( false );
                                 else if( var_name == get_special_var_name( e_special_var_system_setting_turn_port ) )
                                    value = get_turn_port( false );
                                 else if( var_name == get_special_var_name( e_special_var_system_setting_livekit_url ) )
                                    value = get_livekit_url( false );
                                 else if( var_name == get_special_var_name( e_special_var_system_setting_livekit_api_key ) )
                                    value = get_livekit_api_key( false );
                                 else if( ( var_name == get_special_var_name( e_special_var_system_setting_turn_secret ) )
                                  || ( var_name == get_special_var_name( e_special_var_system_setting_livekit_secret ) ) )
                                 {
                                    // NOTE: Encrypted again - the variable holds the secret encrypted (the relay decrypts it),
                                    // so restoring it decrypted would leave nothing usable.
                                    try
                                    {
                                       string secret( ( var_name == get_special_var_name( e_special_var_system_setting_turn_secret ) )
                                        ? get_turn_secret( false ) : get_livekit_secret( false ) );

                                       // NOTE: None stays none - "@none" encrypted would be taken for a secret.
                                       if( !secret.empty( ) && ( secret != g_none_var ) )
                                          value = encrypt_data( secret, false, true );
                                    }
                                    catch( ... )
                                    {
                                       value.erase( );
                                    }
                                 }
                                 else if( var_name == get_special_var_name( e_special_var_system_setting_turn_ip_addr ) )
                                 {
                                    value = get_turn_ip_addr( false );

                                    // NOTE: As "@ip_ext_addr" rather than the address it resolves to, so that it will still
                                    // follow any change of address.
                                    if( value == get_system_variable( e_special_var_ip_ext_addr ) )
                                       value = get_special_var_name( e_special_var_ip_ext_addr );
                                 }

                                 if( value.empty( ) )
                                    value = g_none_var;

                                 set_system_variable( var_name, value );
                              }
                           }
                        }
                     }
                     else
                     {
                        if( !is_json_output )
                           response = value;
                        else
                           response = "{\"name\":\"" + setting + "\", \"value\":\"" + escaped_json( value ) + "\"}";
                     }
                  }
               }
               else
               {
                  bool is_messages_request = false;
                  bool is_user_info_request = false;
                  bool is_module_info_request = false;
                  bool is_module_strings_request = false;
                  bool is_instance_fetch_request = false;
                  bool is_instance_create_request = false;
                  bool is_instance_update_request = false;
                  bool is_instance_destroy_request = false;

                  string response_suffix;

                  string room( c_web_session_entrance_room_number );

                  string module_id;

                  if( HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storages_prefix ) )
                     is_user_info_request = true;
                  else if( ( uri_suffix == c_cws_uri_suffix_messages )
                   || HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_messages_prefix ) )
                  {
                     if( has_system_variable( e_special_var_irc_allow ) )
                     {
                        is_messages_request = true;

                        if( HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_messages_prefix ) )
                           room = uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_messages_prefix ) );

                        bool invalid_room = false;

                        if( room.length( ) != CONST_LENGTH( c_web_session_entrance_room_number ) )
                           invalid_room = true;
                        else if( ( room[ 0 ] != '0' )
                         || ( room.find_first_not_of( "0123456789" ) != string::npos ) )
                           invalid_room = true;

                        if( invalid_room )
                           // FUTURE: This message should be handled as a server string message.
                           error = "Invalid room number '" + room + "' for CWS 'messages' endpoint.";

                        // NOTE: An attached file ("file=", 2026-12-15) must be one of the sender's own and not private - not in
                        // the entrance room, where rooms are made, nor with a private message (2026-12-16) - "for=" anything but
                        // "ALL" or a message's unique (an edit).
                        if( error.empty( ) && is_post_request && option_parameters.count( c_cws_request_messages_create_options_file ) )
                        {
                           string name( option_parameters[ c_cws_request_messages_create_options_file ] );

                           string names( option_parameters.count( c_cws_request_messages_create_options_for )
                            ? option_parameters[ c_cws_request_messages_create_options_for ] : string( ) );

                           if( room == c_web_session_entrance_room_number )
                              // FUTURE: This message should be handled as a server string message.
                              error = "A file cannot be attached in the entrance room.";
                           else if( !names.empty( ) && ( names != c_web_session_default_message_for ) && !is_pin_token( names ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "A file cannot be attached to a private message.";
                           else if( !is_attachment_name( name )
                            || !file_exists( g_html_dir + '/' + string( c_user_files_dir ) + '/' + username + '/' + name ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Attached file '" + name + "' was not found.";
                           else if( option_parameters.count( c_cws_request_messages_create_options_label )
                            && !is_attachment_label( option_parameters[ c_cws_request_messages_create_options_label ] ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Invalid label for attached file '" + name + "'.";
                        }

                     }
                     else
                        // FUTURE: This message should be handled as a server string message.
                        error = "IRC usage is not currently available.";
                  }
                  else if( uri_suffix == c_cws_uri_suffix_storage_modules )
                     is_module_info_request = true;
                  else if( HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_strings_prefix ) )
                  {
                     is_module_strings_request = true;

                     module_id = uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_storage_strings_prefix ) );
                  }
                  else if( HAS_CONST_CHAR_PREFIX( uri_suffix, c_cws_uri_suffix_storage_instances_prefix ) )
                  {
                     if( is_get_request )
                        is_instance_fetch_request = true;
                     else if( is_post_request )
                        is_instance_create_request = true;
                     else if( is_patch_request )
                        is_instance_update_request = true;
                     else if( is_delete_request )
                        is_instance_destroy_request = true;
                  }
                  else if( !uri_suffix.empty( ) )
                  {
                     if( uri_suffix == c_cws_uri_suffix_status )
                        response_suffix = c_username_suffix;
                     else
                        // FUTURE: This message should be handled as a server string message.
                        error = "Invalid CWS endpoint suffix '" + uri_suffix + "'.";
                  }

                  // NOTE: Everything from the request that the commands below are made from is checked here, before any are.
                  if( error.empty( ) )
                  {
                     string invalid;

                     if( is_messages_request )
                        invalid = invalid_messages_option( option_parameters,
                         is_post_request && ( room == c_web_session_entrance_room_number ) );
                     else if( is_instance_fetch_request || is_instance_create_request
                      || is_instance_update_request || is_instance_destroy_request )
                        invalid = invalid_instance_option( option_parameters );

                     // FUTURE: These messages should be handled as server string messages.
                     if( !invalid.empty( ) )
                        error = "Invalid characters in the value for '" + invalid + "'.";
                     else if( !has_only_chars( module_id, "-_" ) || !has_only_chars( instance_module_id, "-_" )
                      || !has_only_chars( instance_mclass_id, "-_" ) || !has_only_chars( instance_record_key, "+-.:_" ) )
                        error = "Invalid characters in a storage identity or key.";
                  }

                  if( error.empty( ) )
                  {
                     string script_name( c_web_session_script );

                     if( response_suffix == c_username_suffix )
                        response_suffix += username;

                     bool running = has_system_variable( web_message_var_name );
                     bool was_running = running;

                     if( !running )
                     {
                        TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(web_session) starting "
                         "session " + session + " with device " + device + " for username " + username );

                        bool found_helper = false;

                        // NOTE: In order to reduce the initial connection time
                        // (and to reuse an existing process where possible) it
                        // is expected that a fixed number of "helper" sessions
                        // exist (each having a specific session variable name)
                        // so each of these are checked for availablility prior
                        // to creating a new process.
                        if( !is_locked )
                        {
                           guard g( g_mutex );

                           for( size_t i = 0; i < c_cws_helpers; i++ )
                           {
                              string next_helper( c_web_helper_prefix + to_string( i ) );
                              string next_session( c_web_session_prefix + to_string( i ) );

                              if( !has_system_variable( next_session )
                               && has_any_session_variable( next_helper ) )
                              {
                                 found_helper = true;

                                 set_system_variable( next_session,
                                  script_name + ' ' + device + ' ' + session + ' ' + username );

                                 break;
                              }
                           }
                        }

                        if( !found_helper )
                        {
#ifndef SSL_SUPPORT
                           string cmd( "./ciyam_client -quiet -no_prompt -no_stderr -exec=\"<"
#else
                           string cmd( "./ciyam_client -tls -quiet -no_prompt -no_stderr -exec=\"<"
#endif
                            + script_name + ' ' + device + ' ' + session + ' ' + username + "\" > /dev/null &" );

                           int rc = system( cmd.c_str( ) );
                           ( void )rc;
                        }

                        msleep( 50 );
                     }

                     // NOTE: Allows for a number of
                     // seconds to start the session
                     // script (which will result in
                     // an error if it's not found).
                     for( size_t i = 0; i < 25; i++ )
                     {
                        running = has_system_variable( web_message_var_name );

                        if( running )
                           break;

                        msleep( ( i < 3 ) ? 50 : 100 );
                     }

                     if( !running )
                     {
                        set_system_variable( web_session_var_name, "" );
                        set_system_variable( web_started_var_name, "" );

                        // FUTURE: This message should be handled as a server string message.
                        error = "Was unable to start a web session for '" + username + "'.";
                     }
                     else
                     {
                        found = true;

                        string room_from;

                        bool allowed_command = true;

                        bool is_adding_room = false;
                        bool is_special_request = false;

                        string storage_name;

                        vector< string > alert_people;

                        string attached_file;
                        string attached_label;
                        string deleted_unique;

                        map< string, string > user_room_extras;

                        set< string > typing_users;

                        if( is_user_info_request )
                        {
                           storage_name = uri_suffix.substr( CONST_LENGTH( c_cws_uri_suffix_storages_prefix ) );

                           // NOTE: Storage names begin with an upper case letter
                           // (but by convention the URL will be all lower case).
                           if( !storage_name.empty( ) )
                              storage_name[ 0 ] = toupper( storage_name[ 0 ] );
                        }

                        if( !request.empty( ) && !is_user_info_request )
                        {
                           bool is_admin_and_devt_or_okay = false;

                           if( access == g_cws_admin_token )
                           {
                              is_admin_and_devt_or_okay = has_system_variable( e_special_var_system_is_for_devt );

                              // NOTE: General usage of the application
                              // protocol is not permitted unless using
                              // a development environment but a number
                              // of simple requests can be sanctioned.
                              if( !is_admin_and_devt_or_okay
                               && is_admin_sanctioned( request_and_args ) )
                              {
                                 use_none_response = true;

                                 is_admin_and_devt_or_okay = true;
                              }
                           }

                           if( !is_admin_and_devt_or_okay )
                              allowed_command = false;
                           else
                           {
                              if( ( request[ 0 ] < 'a' ) || ( request[ 0 ] > 'z' ) )
                                 allowed_command = false;
                           }
                        }

                        if( !allowed_command )
                           response = "[bad]";
                        else
                        {
                           string web_session_commands;

                           if( !request.empty( ) || is_messages_request || is_user_info_request
                            || is_module_info_request || is_module_strings_request || is_instance_fetch_request
                            || is_instance_create_request || is_instance_update_request || is_instance_destroy_request )
                           {
                              if( is_messages_request )
                              {
                                 use_none_response = true;

                                 string extra;

                                 if( option_parameters.count( c_cws_request_messages_review_options_extra ) )
                                    extra = option_parameters[ c_cws_request_messages_review_options_extra ];

                                 bool add_all_user_extras = false;

                                 if( extra == c_web_session_messages_extra_entire )
                                    add_all_user_extras = true;

                                 if( extra == c_web_session_messages_extra_enhanced )
                                    add_all_user_extras = true;

                                 // NOTE: Who is typing in the room is marked with ENTIRE only (2026-12-14), and a post
                                 // takes its poster's typing back.
                                 if( room != c_web_session_entrance_room_number )
                                 {
                                    if( is_post_request && option_parameters.count( c_cws_request_messages_create_options_text ) )
                                       clear_typing( username, room );

                                    if( add_all_user_extras )
                                       typing_users = typing_in( room, now );
                                 }

                                 // NOTE: If the TIME/ENTIRE option is provided then
                                 // (provided the room is not the entrance) will get
                                 // any time values stored by "irc_fetch_messages".
                                 if( ( room != c_web_session_entrance_room_number )
                                  && ( add_all_user_extras || ( extra == c_web_session_messages_extra_time ) ) )
                                 {
                                    string all_room_times( get_system_variable( c_irc_times_prefix + room + "_*" ) );

                                    if( !all_room_times.empty( ) )
                                    {
                                       vector< string > room_times;

                                       split( all_room_times, room_times, '\n' );

                                       // NOTE: Each line is in the form:
                                       // @@irc_times_<room>_<user> <time_val>
                                       for( size_t i = 0; i < room_times.size( ); i++ )
                                       {
                                          string next_line( room_times[ i ] );

                                          string::size_type pos = next_line.find( ' ' );

                                          if( pos != string::npos )
                                          {
                                             string time_value( next_line.substr( pos + 1 ) );

                                             next_line.erase( pos );

                                             pos = next_line.rfind( '_' );

                                             if( pos != string::npos )
                                             {
                                                string user_name( next_line.substr( pos + 1 ) );

                                                user_room_extras[ user_name ] = time_value;
                                             }
                                          }
                                       }
                                    }
                                 }

                                 // NOTE: Set (or append to using "#") the user extra if the
                                 // KEYID (or the ENTIRE) option has been provided (assuming
                                 // the room is not the entrance).
                                 if( ( room != c_web_session_entrance_room_number )
                                  && ( add_all_user_extras || ( extra == c_web_session_messages_extra_keyid ) ) )
                                 {
                                    string all_room_keyids( get_system_variable( c_irc_keyid_prefix + room + "_*" ) );

                                    if( !all_room_keyids.empty( ) )
                                    {
                                       vector< string > room_keyids;

                                       split( all_room_keyids, room_keyids, '\n' );

                                       // NOTE: Each line is in the form:
                                       // @@irc_keyid_<room>_<user> <keyid_val>
                                       for( size_t i = 0; i < room_keyids.size( ); i++ )
                                       {
                                          string next_line( room_keyids[ i ] );

                                          string::size_type pos = next_line.find( ' ' );

                                          if( pos != string::npos )
                                          {
                                             string keyid_value( next_line.substr( pos + 1 ) );

                                             if( add_all_user_extras )
                                                keyid_value.insert( 0, "#" );

                                             next_line.erase( pos );

                                             pos = next_line.rfind( '_' );

                                             if( pos != string::npos )
                                             {
                                                string user_name( next_line.substr( pos + 1 ) );

                                                user_room_extras[ user_name ] += keyid_value;
                                             }
                                          }
                                       }
                                    }
                                 }

                                 // NOTE: For ENHANCED appends the user display name
                                 // (after a "*") to each of the user's room extras.
                                 if( extra == c_web_session_messages_extra_enhanced )
                                 {
                                    for( auto i = user_room_extras.begin( ); i != user_room_extras.end( ); ++i )
                                    {
                                       string user_name( i->first );

                                       string pin;

                                       if( has_user_name( user_name, &pin ) )
                                       {
                                          string display_name( get_user_display_name( pin ) );

                                          if( !display_name.empty( ) )
                                             i->second += '*' + display_name;
                                       }
                                    }
                                 }

                                 if( is_patch_request
                                  && option_parameters.count( c_cws_request_messages_update_options_for ) )
                                 {
                                    use_none_response = false;

                                    string room_invite( room );

                                    string names( option_parameters[ c_cws_request_messages_update_options_for ] );

                                    // NOTE: Names need to use a
                                    // dot separator rather than
                                    // a comma.
                                    replace( names, ",", "." );

                                    room_invite += '_' + string( c_web_session_dummy_uuid ) + '_' + names;

                                    request_and_args = "<web_session_add_room.cin \"" + room_invite + "\" \"" + username + "\"";
                                 }

                                 if( is_patch_request
                                  && option_parameters.count( c_cws_request_messages_update_options_name ) )
                                 {
                                    use_none_response = false;

                                    string name( option_parameters[ c_cws_request_messages_update_options_name ] );

                                    request_and_args = "<web_session_add_room.cin \"" + name + "\" \"" + username + "\" " + room;
                                 }

                                 if( is_patch_request
                                  && option_parameters.count( c_cws_request_messages_update_options_owner ) )
                                 {
                                    use_none_response = false;

                                    string room_assign( room );

                                    room_assign += '=' + option_parameters[ c_cws_request_messages_update_options_owner ];

                                    request_and_args = "<web_session_add_room.cin \"" + room_assign + "\" \"" + username + "\"";
                                 }

                                 if( is_patch_request
                                  && option_parameters.count( c_cws_request_messages_update_options_posts ) )
                                 {
                                    use_none_response = false;

                                    string room_assign( room );

                                    room_assign += "=@" + option_parameters[ c_cws_request_messages_update_options_posts ];

                                    request_and_args = "<web_session_add_room.cin \"" + room_assign + "\" \"" + username + "\"";
                                 }

                                 if( is_patch_request
                                  && option_parameters.count( c_cws_request_messages_update_options_closes ) )
                                 {
                                    use_none_response = false;

                                    string room_assign( room );

                                    room_assign += "=~" + option_parameters[ c_cws_request_messages_update_options_closes ];

                                    request_and_args = "<web_session_add_room.cin \"" + room_assign + "\" \"" + username + "\"";
                                 }

                                 if( is_patch_request
                                  && option_parameters.count( c_cws_request_messages_update_options_expiry ) )
                                 {
                                    use_none_response = false;

                                    string room_assign( room );

                                    room_assign += "=^" + option_parameters[ c_cws_request_messages_update_options_expiry ];

                                    request_and_args = "<web_session_add_room.cin \"" + room_assign + "\" \"" + username + "\"";
                                 }

                                 if( is_post_request
                                  && option_parameters.count( c_cws_request_messages_create_options_text ) )
                                 {
                                    string names;

                                    if( option_parameters.count( c_cws_request_messages_create_options_for ) )
                                    {
                                       names = option_parameters[ c_cws_request_messages_create_options_for ];

                                       // NOTE: Names need to use a
                                       // dot separator rather than
                                       // a comma.
                                       replace( names, ",", "." );

                                       string::size_type pos = names.find( '.' );

                                       string first( names.substr( 0, pos ) );

                                       if( first == c_web_session_special_message_for )
                                       {
                                          use_none_response = false;

                                          is_special_request = true;

                                          if( pos == string::npos )
                                             names.erase( );
                                          else
                                             names.erase( 0, pos + 1 );
                                       }
                                    }

                                    if( !is_special_request
                                     && ( room == c_web_session_entrance_room_number ) )
                                    {
                                       is_adding_room = true;

                                       string text( option_parameters[ c_cws_request_messages_create_options_text ] );

                                       bool is_private = false;

                                       if( !text.empty( ) && ( text[ 0 ] == '.' ) )
                                          is_private = true;

                                       request_and_args = "<web_session_add_room.cin \"" + text + "\" \"" + username + "\"";

                                       if( !names.empty( ) && ( !is_private || ( names == text.substr( 1 ) ) ) )
                                          request_and_args += " \"" + names + "\"";
                                    }
                                    else
                                    {
                                       if( names.empty( ) )
                                          names = c_web_session_default_message_for;

                                       string prefix( is_special_request ? c_web_session_meta_message_prefix : c_web_session_default_message_prefix );

                                       if( !is_special_request && ( names != c_web_session_default_message_for ) )
                                       {
                                          bool is_private = false;

                                          // NOTE: If is prefixed by '!' or is not an edit
                                          // then will prefix as private (as the send will
                                          // prevent changes between public and private it
                                          // must be explicitly provided here for edits).
                                          if( names[ 0 ] == '!' )
                                          {
                                             is_private = true;
                                             names.erase( 0, 1 );
                                          }
                                          else if( !is_pin_token( names ) )
                                             is_private = true;

                                          if( is_private )
                                             prefix = c_web_session_private_message_prefix;
                                       }

                                       // NOTE: A message its sender asks to alert for ("alert") - each member, or each named for a
                                       // private one, sent an alert once it is taken (an edit never), and only if the sender is a member
                                       // (found by review). Members are "@a@b...".
                                       if( !is_special_request && option_parameters.count( c_cws_request_messages_create_options_alert )
                                        && ( ( names == c_web_session_default_message_for ) || ( prefix == c_web_session_private_message_prefix ) )
                                        && is_room_member( username, room ) )
                                       {
                                          vector< string > members;

                                          split( get_system_variable( "@irc_users_" + room ), members, '@' );

                                          if( names == c_web_session_default_message_for )
                                             alert_people = members;
                                          else
                                          {
                                             vector< string > named;

                                             split( names, named, '.' );

                                             set< string > in_room( members.begin( ), members.end( ) );

                                             for( size_t i = 0; i < named.size( ); i++ )
                                             {
                                                if( in_room.count( named[ i ] ) )
                                                   alert_people.push_back( named[ i ] );
                                             }
                                          }
                                       }

                                       string text( option_parameters[ c_cws_request_messages_create_options_text ] );

                                       // NOTE: Text that is a prompt (such as a poll) starts with "P\r" so is sent with the
                                       // prompt prefix ("_? ") which replaces the "P\r" itself (only if is not private).
                                       if( !is_special_request && ( prefix == c_web_session_default_message_prefix )
                                        && ( text.size( ) > 1 ) && ( text[ 0 ] == c_web_session_prompt_marker ) && ( text[ 1 ] == '\r' ) )
                                       {
                                          prefix = c_web_session_prompt_message_prefix;

                                          text.erase( 0, 2 );
                                       }

                                       // NOTE: Text that has been encrypted by the client starts with "X\r" so is sent with
                                       // the encrypted form of its prefix ("_ X", "_!X" or "_?X") which replaces the "X\r" itself.
                                       if( !is_special_request && ( text.size( ) > 1 )
                                        && ( text[ 0 ] == c_web_session_encrypted_marker ) && ( text[ 1 ] == '\r' ) )
                                       {
                                          prefix[ prefix.size( ) - 1 ] = c_web_session_encrypted_marker;

                                          text.erase( 0, 2 );
                                       }

                                       // NOTE: The message edited - "for=<unique>", or "for=!<unique>" for a private one - or empty.
                                       string edited( ( !names.empty( ) && ( names[ 0 ] == '!' ) ) ? names.substr( 1 ) : names );

                                       if( ( names == c_web_session_default_message_for ) || edited.empty( ) || !is_pin_token( edited ) )
                                          edited.erase( );

                                       // NOTE: A file attached ("file=<stored name>", checked above) is kept as "<stored name>\r" before
                                       // the rest - sealed or not - so the node knows which messages use which file (2026-12-15). Its own
                                       // kind of message ("_@ ", or "_@X" sealed - 2026-12-16, until then "F\r" after an ordinary prefix),
                                       // so a file's message is known, and its stored name read, without opening it. Indexed once taken,
                                       // unless an edit (which keeps it).
                                       if( !is_special_request && option_parameters.count( c_cws_request_messages_create_options_file ) )
                                       {
                                          string name( option_parameters[ c_cws_request_messages_create_options_file ] );

                                          prefix[ 1 ] = c_web_session_attached_kind;

                                          text = name + '\r' + text;

                                          if( edited.empty( ) )
                                          {
                                             attached_file = name;

                                             if( option_parameters.count( c_cws_request_messages_create_options_label ) )
                                                attached_label = option_parameters[ c_cws_request_messages_create_options_label ];
                                          }
                                       }

                                       // NOTE: A message deleted - an edit to spaces - loses its place in the index (and its file, if unused).
                                       if( !is_special_request && !edited.empty( ) && !text.empty( ) && ( text.find_first_not_of( ' ' ) == string::npos ) )
                                          deleted_unique = edited;

                                       request_and_args = "run_script !irc_send_message \"@room=" + room + ",@names=" + names + ",@message="
                                        + base64::encode( prefix + text, true ) + "\"\n";
                                    }
                                 }

                                 if( is_delete_request )
                                 {
                                    use_none_response = false;

                                    string prefixed_room( "~" + room );

                                    request_and_args += "<web_session_join.cin \"" + username + "\" \"" + prefixed_room + "\"\n";
                                 }

                                 if( !is_patch_request && !is_delete_request
                                  && !is_adding_room && !is_special_request )
                                 {
                                    request_and_args += "IRC_ROOM=" + room + '\n';

                                    string from;

                                    if( option_parameters.count( c_cws_request_messages_review_options_from ) )
                                       from = option_parameters[ c_cws_request_messages_review_options_from ];

                                    string fetch_room_prefix( "_" );

                                    // NOTE: Uses an underbar prefix for the "room" to prevent any padding being
                                    // added (being only applicable for console usage such as "irc.cin"). Also a
                                    // "~" is added to the "fetch_room_prefix" (which will skip applying "edits"
                                    // to the fetched messages) if is provided as a "from" prefix.
                                    if( !from.empty( ) && ( from[ 0 ] == c_omit_edits ) )
                                    {
                                       from.erase( 0, 1 );

                                       fetch_room_prefix += string( 1, c_omit_edits );
                                    }

                                    // NOTE: A "@" (after any "~") is added to the "fetch_room_prefix" (which will include
                                    // deleted messages, otherwise skipped) if is provided as a "from" prefix - so that an
                                    // already displayed message is known to have been deleted.
                                    if( !from.empty( ) && ( from[ 0 ] == c_with_deletes ) )
                                    {
                                       from.erase( 0, 1 );

                                       fetch_room_prefix += string( 1, c_with_deletes );
                                    }

                                    string extra;

                                    if( option_parameters.count( c_cws_request_messages_review_options_extra ) )
                                       extra = option_parameters[ c_cws_request_messages_review_options_extra ];

                                    // NOTE: Will add a "?" to the "fetch_room_prefix" if a request flags that
                                    // the "last read point" should remain unchanged (which can be done either
                                    // using "from=1" or "extra=PEEK").
                                    if( ( from == "1" ) || ( extra == c_web_session_messages_extra_peek ) )
                                       fetch_room_prefix += string( 1, c_peek_status );

                                    string prefixed_join_room( room );

                                    if( room == c_web_session_entrance_room_number )
                                    {
                                       request_and_args += "<web_session_join.cin \"" + username + "\" \"" + room + "\"\n";

                                       // NOTE: If no "from" has been specified will instead use the relevant system variable values.
                                       if( from.empty( ) )
                                       {
                                          string all_start_point_vars( get_system_variable( var_prefix + username + "." + device + ".0*" ) );

                                          if( !all_start_point_vars.empty( ) )
                                          {
                                             vector< string > start_point_vars;

                                             split( all_start_point_vars, start_point_vars, '\n' );

                                             for( size_t i = 0; i < start_point_vars.size( ); i++ )
                                             {
                                                string next( start_point_vars[ i ] );

                                                string::size_type pos = next.find( ' ' );

                                                string name( next.substr( 0, pos ) );
                                                string tval( next.substr( pos + 1 ) );

                                                pos = name.rfind( '.' );

                                                if( !from.empty( ) )
                                                   from += ',';

                                                from += name.substr( pos + 1 ) + '=' + tval;
                                             }
                                          }
                                       }

                                       if( !from.empty( ) )
                                          request_and_args += "session_variable @irc_start_points " + from + '\n';
                                    }
                                    else
                                    {
                                       string extra_token;

                                       // NOTE: If "from" is the length of a room key id (eight) or of
                                       // a join token (32 or more) then treats it as being an "extra
                                       // token" (any other short value such as "0" is a time value).
                                       if( ( from.length( ) == 8 ) || ( from.length( ) >= 32 ) )
                                       {
                                          extra_token = from;

                                          from.erase( );
                                       }

                                       request_and_args += "<web_session_join.cin \"" + username + "\" \"" + room + "\"";

                                       if( !extra_token.empty( ) )
                                          request_and_args += "\"" + extra_token + "\"";

                                       request_and_args += '\n';

                                       // NOTE: If has just created a message then set
                                       // "from" to make sure that it will be fetched.
                                       if( from.empty( ) && is_post_request )
                                          from = to_string( now );

                                       if( from.empty( ) )
                                          from = get_system_variable( var_prefix + username + "." + device + "." + room );

                                       if( !from.empty( ) )
                                       {
                                          room_from = from;

                                          request_and_args += "session_variable @irc_start_point_" + room + ' ' + from + '\n';
                                       }
                                    }

                                    request_and_args += "run_script !irc_fetch_messages \"@room=" + fetch_room_prefix + room + "\"";
                                 }
                              }
                              else if( is_user_info_request )
                              {
                                 if( storage_name.empty( ) )
                                    storage_name = get_system_variable( e_special_var_storage );

                                 const section_node& root_node( get_meta_data( storage_name ).get_root_node( ) );

                                 string storage_user_info(
                                  root_node.get_attribute_value( c_storage_attribute_user_info ) );

                                 if( storage_user_info.empty( ) )
                                    throw runtime_error( "unexpected missing storage_user_info" );

                                 vector< string > all_storage_user_info;

                                 split( storage_user_info, all_storage_user_info );

                                 if( all_storage_user_info.size( ) < 3 )
                                    throw runtime_error( "unexpected missing needed storage_user_info parts" );

                                 string user_class_id( all_storage_user_info[ 0 ] );

                                 string user_field_id_username( all_storage_user_info[ 2 ] );

                                 string::size_type pos = user_field_id_username.find( '+' );

                                 if( pos != string::npos )
                                    user_field_id_username.erase( pos );

                                 string user_field_id_description( user_field_id_username );

                                 if( all_storage_user_info.size( ) > 5 )
                                 {
                                    user_field_id_description = all_storage_user_info[ 5 ];

                                    string::size_type pos = user_field_id_description.find( ';' );

                                    if( pos != string::npos )
                                       user_field_id_description.erase( pos );
                                 }

                                 // NOTE: Currently assumes that the
                                 // module name and storage name are
                                 // the same.
                                 string module( storage_name );

                                 string field_list( user_field_id_description );

                                 set_system_variable( web_storage_var_name, storage_name );

                                 request_and_args = "<web_session_instance_fetch.cin "
                                  + module + ' ' + user_class_id + " _none 1 "
                                  + field_list + ' ' + user_field_id_username + '=' + username;
                              }
                              else if( is_module_info_request )
                                 request_and_args = "<web_session_modules_fetch.cin";
                              else if( is_module_strings_request )
                                 request_and_args = "<web_session_modules_fetch.cin " + module_id;
                              else if( is_instance_fetch_request )
                              {
                                 string user_key = get_session_info_user_key( session );

                                 request_and_args = "<web_session_instance_fetch.cin "
                                  + instance_module_id + ' ' + instance_mclass_id + ' ' + user_key;

                                 if( instance_record_key.empty( ) )
                                 {
                                    string num( "0" );
                                    string path, query;
                                    string fields( "_none" );

                                    if( option_parameters.count( c_storage_module_instance_options_num ) )
                                       num = option_parameters[ c_storage_module_instance_options_num ];

                                    if( option_parameters.count( c_storage_module_instance_options_path ) )
                                       path = option_parameters[ c_storage_module_instance_options_path ];

                                    if( option_parameters.count( c_storage_module_instance_options_query ) )
                                       query = option_parameters[ c_storage_module_instance_options_query ];

                                    if( option_parameters.count( c_storage_module_instance_options_fields ) )
                                       fields = option_parameters[ c_storage_module_instance_options_fields ];

                                    use_none_response = true;

                                    request_and_args += ' ' + num + ' ' + fields;

                                    if( !path.empty( ) )
                                    {
                                       request_and_args += ' ' + path;

                                       if( !query.empty( ) )
                                          request_and_args += " \"" + query + "\"";
                                    }
                                    else if( !query.empty( ) )
                                       request_and_args += " \"\" \"" + query + "\"";
                                 }
                                 else
                                 {
                                    string fields( "_none" );

                                    if( option_parameters.count( c_storage_module_instance_options_fields ) )
                                       fields = option_parameters[ c_storage_module_instance_options_fields ];

                                    use_unknown_response = true;

                                    request_and_args += " 1 " + fields + " _key=" + instance_record_key;
                                 }
                              }
                              else if( is_instance_create_request )
                              {
                                 string user_key( get_session_info_user_key( session ) );

                                 string fields_and_values;

                                 if( option_parameters.count( c_storage_module_instance_options_fv_pairs ) )
                                    fields_and_values = option_parameters[ c_storage_module_instance_options_fv_pairs ];

                                 request_and_args = "<web_session_instance_request.cin " + instance_module_id + ' '
                                  + instance_mclass_id + ' ' + user_key + " @new \"" + escaped( fields_and_values, "\"" ) + "\"";
                              }
                              else if( is_instance_update_request )
                              {
                                 string user_key( get_session_info_user_key( session ) );

                                 string fields_and_values;

                                 if( option_parameters.count( c_storage_module_instance_options_fv_pairs ) )
                                    fields_and_values = option_parameters[ c_storage_module_instance_options_fv_pairs ];

                                 string method_and_args;

                                 if( option_parameters.count( c_storage_module_instance_options_execute ) )
                                    method_and_args = option_parameters[ c_storage_module_instance_options_execute ];

                                 if( !method_and_args.empty( ) && !fields_and_values.empty( ) )
                                    throw runtime_error( "unexpected field value pairs and method execute information" );

                                 if( !method_and_args.empty( ) )
                                 {
                                    string::size_type pos = method_and_args.find( ' ' );

                                    string method_id( method_and_args.substr( 0, pos ) );

                                    string method_args;

                                    if( pos != string::npos )
                                       method_args = " \"" + escaped( method_and_args.substr( pos + 1 ), "\"" ) + "\"";

                                    request_and_args = "<web_session_instance_request.cin " + instance_module_id + ' '
                                     + instance_mclass_id + ' ' + user_key + ' ' + instance_record_key + " @exec " + method_id + method_args;
                                 }
                                 else
                                    request_and_args = "<web_session_instance_request.cin " + instance_module_id + ' '
                                     + instance_mclass_id + ' ' + user_key + ' ' + instance_record_key + " \"" + escaped( fields_and_values, "\"" ) + "\"";
                              }
                              else if( is_instance_destroy_request )
                              {
                                 string user_key( get_session_info_user_key( session ) );

                                 request_and_args = "<web_session_instance_request.cin " + instance_module_id + ' '
                                  + instance_mclass_id + ' ' + user_key + ' ' + instance_record_key + " @kill";
                              }

                              update_session_info( session, ip_addr, now );

                              web_session_commands = request_and_args;
                           }
                           else
                           {
                              update_session_info( session, ip_addr, now );

                              web_session_commands = "=system_variable " + web_message_var_name;
                           }

                           string unique_for_commands( uuid( ).as_string( ) );

                           if( !web_session_commands.empty( ) )
                           {
                              file_remove( output_file_name );

                              string commands( '#' + unique_for_commands + '\n' + web_session_commands );

                              // NOTE: The session script joins the entrance room as it starts, and if that was refused (such as while the
                              // rooms are being stored) its error is still set, which would skip all but the first of these - a status then
                              // being answered with only "[okay]", so not whose session it is (2026-12-30).
                              if( !was_running )
                                 commands = "ERROR=\n" + commands;

                              set_system_variable( web_command_var_name, commands );
                           }

                           bool found_response = false;
                           bool only_fetch_failed = false;

                           // NOTE: Waits a few seconds for
                           // the commands to be processed.
                           for( size_t i = 0; i < 60; i++ )
                           {
                              if( file_exists( output_file_name ) )
                              {
                                 response = buffer_file( output_file_name );

                                 file_remove( output_file_name );

                                 string::size_type pos = response.find( '\n' );

                                 string first_line( response.substr( 0, pos ) );

                                 if( pos == string::npos )
                                    response.erase( );
                                 else
                                    response.erase( 0, pos + 1 );

                                 // NOTE: The first line of the response
                                 // should be the UUID that was "echoed"
                                 // as the first command. If it does not
                                 // match then will continue looping (as
                                 // it might still be executed after the
                                 // prior command output was removed).
                                 if( first_line != unique_for_commands )
                                 {
                                    response.erase( );

                                    TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, "(ignoring response due to incorrect UUID)" );

                                    msleep( 100 );

                                    continue;
                                 }

                                 found_response = true;

                                 response = trim( response, false, false, "\n" );

                                 pos = response.find( '\n' );

                                 // NOTE: A room is joined before its messages are fetched, so where only the fetch was refused (such as while
                                 // the rooms are being stored) the error follows the members - it is the answer, or the room looks empty.
                                 // Not where the first line is an error too, as then the message itself was refused.
                                 if( is_messages_request && !is_adding_room && !has_error_prefix( response )
                                  && ( pos != string::npos ) && has_error_prefix( response.substr( pos + 1 ) ) )
                                 {
                                    only_fetch_failed = true;

                                    response.erase( 0, pos + 1 );
                                 }

                                 if( !response.empty( ) && !has_error_prefix( response ) )
                                 {
                                    response += response_suffix;

                                    if( is_user_info_request )
                                       process_user_info_response( session, response );
                                    else if( !is_adding_room && is_messages_request )
                                       process_messages_response( response, !is_special_request, is_json_output, room_from, user_room_extras, typing_users );
                                 }

                                 break;
                              }

                              msleep( ( i < 10 ) ? 50 : 100 );
                           }

                           string user_files( g_html_dir + '/' + string( c_user_files_dir ) + '/' + username );

                           // NOTE: A message is taken even where its room could not be joined or fetched after.
                           if( found_response
                            && ( only_fetch_failed || only_join_was_busy( response ) || !has_error_prefix( response ) ) )
                           {
                              if( !alert_people.empty( ) )
                                 send_message_alerts( username, room, alert_people, now );

                              if( !deleted_unique.empty( ) )
                                 remove_attachment_use( user_files, room, deleted_unique );

                              // NOTE: Otherwise found in the answer below - without either, the file would outlive its message.
                              if( !attached_file.empty( ) && has_error_prefix( response ) )
                              {
                                 string unique( attached_message_unique( room, username, attached_file ) );

                                 if( !unique.empty( ) )
                                    add_attachment_use( user_files, attached_file, room, unique, attached_label );
                              }
                           }

                           if( !found_response || has_error_prefix( response ) )
                           {
                              if( !found_response )
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Timed out waiting for web session response.";
                              else
                              {
                                 error = response.substr( CONST_LENGTH( c_error_output_prefix ) );

                                 string::size_type pos = error.find( '\n' );

                                 if( pos && ( pos != string::npos ) )
                                    error.erase( pos );
                              }

                              response.erase( );
                           }
                           else
                           {
                              // NOTE: The message just taken is the sender's last line with that file in the answer (2026-12-15) - found by
                              // its stored name alone (a hash), as how its CRs are written there is not this code's to know.
                              if( !attached_file.empty( ) && !is_json_output )
                              {
                                 vector< string > lines;

                                 split( response, lines, '\n' );

                                 for( size_t i = lines.size( ); i > 0; i-- )
                                 {
                                    string::size_type pos = lines[ i - 1 ].find( ' ' );

                                    if( ( pos == string::npos ) || ( lines[ i - 1 ].find( attached_file ) == string::npos ) )
                                       continue;

                                    string unique( lines[ i - 1 ].substr( 0, pos ) );

                                    string rest( lines[ i - 1 ].substr( pos + 1 ) );

                                    string sender( rest.substr( 0, rest.find( ' ' ) ) );

                                    if( !sender.empty( ) && ( sender[ sender.length( ) - 1 ] == '*' ) )
                                       sender.erase( sender.length( ) - 1 );

                                    if( ( sender == username ) && is_pin_token( unique ) )
                                    {
                                       add_attachment_use( user_files, attached_file, room, unique, attached_label );

                                       break;
                                    }
                                 }
                              }

                              if( !response.empty( )
                               && !is_json_output && is_instance_fetch_request )
                              {
                                 vector< string > all_lines;

                                 split( response, all_lines, '\n' );

                                 response.erase( );

                                 for( size_t i = 0; i < all_lines.size( ); i++ )
                                 {
                                    string next_line( all_lines[ i ] );

                                    if( !response.empty( ) )
                                       response += '\n';

                                    if( next_line[ 0 ] == '[' )
                                    {
                                       string::size_type pos = next_line.find( ']' );

                                       string remainder;

                                       if( pos != string::npos )
                                       {
                                          remainder = next_line.substr( pos + 1 );

                                          string key_ver_and_state( next_line.substr( 1, pos - 1 ) );

                                          key_ver_and_state = opt_prefix_uri( key_ver_and_state );

                                          next_line = '[' + key_ver_and_state + ']' + remainder;
                                       }

                                       response += next_line;
                                    }
                                    else
                                       response += next_line;
                                 }
                              }

                              if( !response.empty( ) && is_json_output )
                              {
                                 if( is_adding_room )
                                    response = "{\"new_room\":\"" + escaped_json( response ) + "\"}";
                                 else if( is_module_info_request )
                                 {
                                    vector< string > modules;

                                    split( response, modules, '\n' );

                                    response = as_json_array( "all_modules", modules );
                                 }
                                 else if( is_module_strings_request )
                                 {
                                    vector< string > strings;

                                    split( response, strings, '\n' );

                                    response = as_json_array( "all_strings", strings );
                                 }
                                 else if( is_instance_fetch_request )
                                 {
                                    if( response[ 0 ] == '[' )
                                    {
                                       if( !instance_record_key.empty( ) )
                                       {
                                          vector< string > values;

                                          get_field_values( response, values );

                                          response = as_json_array( "values", values );
                                       }
                                       else
                                       {
                                          vector< string > records;

                                          split( response, records, '\n' );

                                          response = "{\n \"records\":\n  [\n";

                                          for( size_t i = 0; i < records.size( ); i++ )
                                          {
                                             string next_record( records[ i ] );

                                             if( !next_record.empty( ) && next_record[ 0 ] == '[' )
                                             {
                                                if( i > 0 )
                                                   response += ",\n";

                                                vector< string > values;

                                                get_field_values( next_record, values );

                                                response += as_json_array( "", values );
                                             }
                                          }

                                          response += "\n ]\n}";
                                       }
                                    }
                                 }
                                 else if( response[ 0 ] == '[' )
                                 {
                                    // NOTE: Is assuming that this is a status response.
                                    response = "{\"status\":\"" + escaped_json( response ) + "\"}";
                                 }
                              }
                           }
                        }
                     }
                  }
               }

               if( found && response.empty( ) )
               {
                  string use_response( c_web_session_okay_response );

                  if( use_none_response )
                     use_response = c_web_session_none_response;
                  else if( use_unknown_response )
                     use_response = c_web_session_unknown_response;

                  if( !is_json_output )
                     response = use_response;
                  else
                     response = "{\"response\":\"" + use_response + "\"}";
               }
            }
         }
      }
   }

   if( !error.empty( ) )
      found = false;

   return found;
}
