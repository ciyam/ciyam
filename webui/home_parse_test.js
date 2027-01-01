// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Exercises "home_parse.js" against fixed inputs and prints a deterministic transcript. No
// server and no browser are needed. The "/system" and "/uptime" replies are real ones from the
// development container and three clients, 2026-10-07 and 2026-10-08.
//
// Run with:  node home_parse_test.js
// Compare against "home_parse_test.tst" - see "run_chat_tests.sh".

// NOTE: In the browser the page loads "chat_parse.js" first; the helpers it uses from there are globals,
// and made so here.
const chat_parse = require( "./chat_parse.js" );

global.visible_rooms = chat_parse.visible_rooms;
global.is_dm_name = chat_parse.is_dm_name;
global.person_name = chat_parse.person_name;
global.dm_request_text = chat_parse.dm_request_text;

const account_parse = require( "./account_parse.js" );

global.counted = account_parse.counted;
global.bytes_text = account_parse.bytes_text;
global.upload_problem = account_parse.upload_problem;
global.user_file_url = account_parse.user_file_url;
global.file_is_picture = account_parse.file_is_picture;

const hp = require( "./home_parse.js" );

var failures = 0;

function check( label, actual, expected )
{
   var ok = ( JSON.stringify( actual ) === JSON.stringify( expected ) );

   if( !ok )
      ++failures;

   console.log( ( ok ? "ok   " : "FAIL " ) + label );

   if( !ok )
   {
      console.log( "       expected: " + JSON.stringify( expected ) );
      console.log( "       actual:   " + JSON.stringify( actual ) );
   }
}

function heading( text )
{
   console.log( "" );
   console.log( "== " + text + " " + "=".repeat( Math.max( 0, 60 - text.length ) ) );
}

// --------------------------------------------------------------------
heading( "/system - the node's state" );

check( "ready over plain HTTP", hp.parse_system( "CIYAM 0.0.0 (NONE)" ),
 { state: "ready", version: "0.0.0", cipher: "", group: "", security: "none" } );

check( "locked", hp.parse_system( ":CIYAM: 0.0.0 (NONE)" ).state, "locked" );
check( "new - no identity yet", hp.parse_system( "*CIYAM* 0.0.0 (NONE)" ).state, "new" );
check( "a server older than the cipher - no security said", hp.parse_system( "CIYAM 0.0.0" ),
 { state: "ready", version: "0.0.0", cipher: "", group: "", security: "" } );
check( "a trailing line break", hp.parse_system( "CIYAM 0.0.0 (NONE)\n" ).state, "ready" );
check( "not a node", hp.parse_system( "<html>Not Found</html>" ).state, "" );
check( "nothing", hp.parse_system( "" ).state, "" );
check( "another name", hp.parse_system( "CIYAMX 0.0.0" ).state, "" );

// --------------------------------------------------------------------
heading( "/system - the connection's security" );

check( "Chrome 154 - ML-KEM", hp.parse_system( "CIYAM 0.0.0 TLS_AES_128_GCM_SHA256 (X25519MLKEM768)" ),
 { state: "ready", version: "0.0.0", cipher: "TLS_AES_128_GCM_SHA256", group: "X25519MLKEM768", security: "quantum" } );
check( "OpenSSL 3.5's curl - ML-KEM", hp.parse_system( "CIYAM 0.0.0 TLS_AES_256_GCM_SHA384 (X25519MLKEM768)" ).security, "quantum" );
check( "an older curl - X25519 alone", hp.parse_system( "CIYAM 0.0.0 TLS_AES_256_GCM_SHA384 (x25519)" ),
 { state: "ready", version: "0.0.0", cipher: "TLS_AES_256_GCM_SHA384", group: "x25519", security: "encrypted" } );
check( "ML-KEM alone, any case", hp.parse_system( "CIYAM 0.0.0 TLS_AES_256_GCM_SHA384 (mlkem768)" ).security, "quantum" );
check( "a cipher with no group", hp.parse_system( "CIYAM 0.0.0 TLS_AES_256_GCM_SHA384" ).security, "encrypted" );
check( "locked, over HTTPS", hp.parse_system( ":CIYAM: 0.0.0 TLS_AES_128_GCM_SHA256 (X25519MLKEM768)" ).security, "quantum" );

check( "the pill - none", hp.security_text( "none" ), { pill: "Unencrypted connection", heading: "Connection: not encrypted" } );
check( "the pill - encrypted", hp.security_text( "encrypted" ), { pill: "Encrypted connection", heading: "Connection: encrypted" } );
check( "the pill - quantum", hp.security_text( "quantum" ),
 { pill: "Quantum-resistant connection", heading: "Connection: encrypted, quantum-resistant" } );
check( "the pill - not said", hp.security_text( "" ), { pill: "", heading: "" } );

check( "the master password is warned against over plain HTTP", hp.warns_master_password( "none" ), true );
check( "not over TLS", hp.warns_master_password( "encrypted" ), false );
check( "not over ML-KEM", hp.warns_master_password( "quantum" ), false );
check( "nor when the node did not say", hp.warns_master_password( "" ), false );

// --------------------------------------------------------------------
heading( "arriving" );

check( "ready - the sign in", hp.arriving_screen( "ready" ), "signin" );
check( "locked - Unlock", hp.arriving_screen( "locked" ), "unlock" );
check( "new - Set up", hp.arriving_screen( "new" ), "setup" );
check( "no answer - unreachable", hp.arriving_screen( "" ), "unreachable" );

// --------------------------------------------------------------------
heading( "unlock keys" );

check( "as the node gives it", hp.normalise_unlock_key( "NUJ5M-mk4eV-hWNWY" ), "NUJ5M-mk4eV-hWNWY" );
check( "with spaces, as the docs show it", hp.normalise_unlock_key( " NUJ5M mk4eV  hWNWY " ), "NUJ5M-mk4eV-hWNWY" );
check( "with no separators", hp.normalise_unlock_key( "NUJ5Mmk4eVhWNWY" ), "NUJ5M-mk4eV-hWNWY" );
check( "a hyphen inside a group", hp.normalise_unlock_key( "a-b_c-D3f9z-___-x" ), "a-b_c-D3f9z-___-x" );
check( "case is kept", hp.normalise_unlock_key( "nuj5m-MK4Ev-HwnwY" ), "nuj5m-MK4Ev-HwnwY" );
check( "too short", hp.normalise_unlock_key( "NUJ5M-mk4eV-hWNW" ), "" );
check( "a character base64 does not have", hp.normalise_unlock_key( "NUJ5M-mk4eV-hWN+Y" ), "" );
check( "the master password is not a key", hp.normalise_unlock_key( "need_to_use_a_very_good_password" ), "" );
check( "nothing", hp.normalise_unlock_key( "" ), "" );

check( "keys - asked of the node", hp.c_home_keys_request, "system_variable @num_unlock_keys" );
check( "keys - the node's count", [ hp.parse_key_count( "3" ), hp.parse_key_count( "3\n" ), hp.parse_key_count( "0" ) ], [ 3, 3, 0 ] );
check( "keys - no answer is not none", [ hp.parse_key_count( null ), hp.parse_key_count( "" ) ], [ null, null ] );
check( "keys - not a count", [ hp.parse_key_count( "lots" ), hp.parse_key_count( "-2" ), hp.parse_key_count( "Error: Not permitted." ) ],
 [ null, null, null ] );

// --------------------------------------------------------------------
heading( "admin's Overview" );

check( "people - admin not counted", hp.people_summary( [
 { pin: "72237", name: "admin", you: true, status: "admin" },
 { pin: "20401", name: "verify-a", you: false, status: "active" },
 { pin: "20405", name: "verify-e", you: false, status: "active" },
 { pin: "20303", name: "", you: false, status: "unclaimed" } ] ), { active: 2, unclaimed: 1 } );
check( "people - nobody", hp.people_summary( [ ] ), { active: 0, unclaimed: 0 } );

check( "uptime - as the node gives it", hp.parse_uptime( "41m 45s" ), "41m 45s" );
check( "uptime - weeks", hp.parse_uptime( "1w 0d 3h 4m 5s\n" ), "1w 0d 3h 4m 5s" );
check( "uptime - an error", hp.parse_uptime( "Error: something" ), "" );
check( "the node's line - its version and how long it has been up", [ hp.node_line( "0.0.0", "11 minutes" ), hp.node_line( "0.0.0", "" ) ],
 [ "Home node · CIYAM 0.0.0 · up 11 minutes", "Home node · CIYAM 0.0.0" ] );
check( "uptime in words - minutes, no seconds (2026-10-11)", hp.uptime_words( "41m 45s" ), "41 minutes" );
// NOTE: The wait before "Check again" on a node someone else is setting up (2026-11-12) - five minutes at first, then none.
check( "the wait before Check again - minutes and seconds, nothing once it is over", [ 300, 299.2, 61, 9, 0, -3 ].map( hp.setup_retry_wait_text ),
 [ "You can check again in 5:00.", "You can check again in 5:00.", "You can check again in 1:01.", "You can check again in 0:09.", "", "" ] );
check( "uptime in words - an hour and seconds is the hour", hp.uptime_words( "1h 0m 5s" ), "1 hour" );
check( "uptime in words - under a minute, just started", hp.uptime_words( "45s" ), "just started" );
check( "uptime in words - the two largest, a nothing skipped", hp.uptime_words( "1w 0d 3h 4m 5s" ), "1 week 3 hours" );
check( "uptime in words - one of each", hp.uptime_words( "1d 1h 1m 1s" ), "1 day 1 hour" );
check( "uptime in words - just started", hp.uptime_words( "0s" ), "just started" );
check( "uptime in words - an error", hp.uptime_words( "Error: something" ), "" );

// --------------------------------------------------------------------
heading( "logs" );

check( "the log names", hp.parse_log_names( "script\nserver\nupdate\n" ), [ "script", "server", "update" ] );
check( "the log names - blank lines and repeats", hp.parse_log_names( "\r\nserver\r\n\r\nserver\n" ), [ "server" ] );
check( "the log names - an error is not a name", hp.parse_log_names( "Error: Logs can only be viewed by the administrator." ), [ ] );

check( "a log's lines", hp.parse_log_lines( "one\r\ntwo\nthree\n" ), [ "one", "two", "three" ] );
check( "a log with no last break", hp.parse_log_lines( "one\ntwo" ), [ "one", "two" ] );
check( "an empty log", hp.parse_log_lines( "" ), [ ] );
check( "a blank line inside is kept", hp.parse_log_lines( "one\n\ntwo\n" ), [ "one", "", "two" ] );
check( "an empty log - the node's [none]", hp.parse_log_lines( "[none]" ), [ ] );
check( "the last 200 lines asked for", hp.log_options( 200 ), "lines=200" );
check( "every line asked for", hp.log_options( 0 ), "lines=0" );

check( "people - codes waiting", hp.people_note( { active: 6, unclaimed: 2 } ), "2 codes not yet claimed" );
check( "people - one code", hp.people_note( { active: 6, unclaimed: 1 } ), "1 code not yet claimed" );
check( "people - all claimed", hp.people_note( { active: 6, unclaimed: 0 } ), "Every code claimed" );

check( "people waiting - one", hp.people_waiting_text( { active: 4, unclaimed: 1 } ), "1 person hasn't used their code yet." );
check( "people waiting - two", hp.people_waiting_text( { active: 4, unclaimed: 2 } ), "2 people haven't used their code yet." );
check( "people waiting - none", hp.people_waiting_text( { active: 4, unclaimed: 0 } ), "Everyone you added has set up their account." );

// NOTE: "@sid_secure" (2026-10-12) - no unlock keys without a secure identity.
check( "secure - asked of the node", hp.c_home_secure_request, "system_variable @sid_secure" );
check( "secure - '1' is held encrypted", [ hp.parse_secure( "1" ), hp.parse_secure( "1\n" ) ], [ true, true ] );
check( "secure - nothing is not - a development or demo node", hp.parse_secure( "" ), false );
check( "secure - '[okay]', how the node answers a variable with nothing in it, is not either", hp.parse_secure( "[okay]\n" ), false );
check( "secure - no answer, or anything else, is not known", [ hp.parse_secure( null ), hp.parse_secure( "Error: Not permitted." ) ], [ null, null ] );
check( "secure - not, said plainly", /no unlock keys/.test( hp.c_home_keys_unavailable ), true );

check( "keys - none left", /^None left\. .*make a few\.$/.test( hp.keys_note( 0 ) ), true );
check( "keys - one left", /^1 unlock key left\./.test( hp.keys_note( 1 ) ), true );
check( "keys - three left", /^3 unlock keys left\./.test( hp.keys_note( 3 ) ), true );
check( "keys - the node not saying", hp.keys_note( null ), "The node did not say how many unlock keys it holds." );

check( "a key too soon after another, said plainly", /a few seconds apart/.test(
 hp.key_error_text( "Error: *** attempt to create another unlock key too quickly ***" ) ), true );
check( "any other refusal as it came", hp.key_error_text( "Error: Only the administrator can do that." ), "Only the administrator can do that." );

check( "an error line", hp.log_line_kind( "[2026-10-07 13:20:10] [000005] [general] :: Error: unable to open file" ), "error" );
check( "a failure", hp.log_line_kind( "backup failed" ), "error" );
check( "a warning", hp.log_line_kind( "Warning: '/home/root/backup.img' was not found." ), "warn" );
check( "an ordinary line", hp.log_line_kind( "[2026-10-07 13:20:10] [000000] [general] :: (responding with 698 bytes)" ), "" );
check( "a word holding 'error' is not one", hp.log_line_kind( "terrors and mirrors" ), "" );

// NOTE: A real server log, the rebuilt container of 2026-10-09 - two starts, the second with errors after it.
var server_log = [
   "[2026-10-08 09:00:00] [000000] [general] server starting (pid :::::::::: 1)",
   "[2026-10-08 09:10:00] [000004] [general] session error: from the run before",
   "[2026-10-09 00:52:06] [000000] [general] server starting (pid :::::::::: 1)",
   "[2026-10-09 00:52:06] [000000] [general] rpc_core listener started on tcp port 11011",
   "[2026-10-09 00:52:14] [000003] [general] session error: system variable not found for '/home//shared' notifier",
   "[2026-10-09 00:53:00] [000003] [general] warning: something to watch",
   "[2026-10-09 00:56:38] [000005] [general] session error: \\ https://ntfy/upJW5R65MZ36PA" ];

check( "a log line's time and words", hp.log_line_parts( server_log[ 4 ] ),
 { time: "2026-10-09 00:52:14", text: "session error: system variable not found for '/home//shared' notifier" } );
check( "a line of another shape - all words", hp.log_line_parts( "just text" ), { time: "", text: "just text" } );
check( "problems since the restart - not before it", hp.log_problems( server_log ),
 { errors: 2, warnings: 1, latest: server_log[ 6 ], since_start: true } );
check( "no start among the lines read", hp.log_problems( server_log.slice( 3 ) ).since_start, false );
check( "no lines", hp.log_problems( [ ] ), { errors: 0, warnings: 0, latest: "", since_start: false } );

// NOTE: "Show them" shows these lines - the same the count is made of (2026-10-12).
var with_failed = server_log.concat( [ "[2026-10-09 01:00:00] [000006] [general] connection failed to peer",
 "[2026-10-09 01:00:01] [000006] [general] an errors_seen counter is not a problem" ] );
check( "the problem lines - since the restart, errors and warnings, 'failed' among them",
 hp.problem_lines( with_failed ), { lines: [ server_log[ 4 ], server_log[ 5 ], server_log[ 6 ], with_failed[ 7 ] ], since_start: true } );
check( "and exactly what is counted", hp.problem_lines( with_failed ).lines.length,
 hp.log_problems( with_failed ).errors + hp.log_problems( with_failed ).warnings );
check( "no start read - every problem line read", hp.problem_lines( server_log.slice( 3 ) ).lines.length, 3 );
check( "in words - both", hp.log_problems_text( hp.log_problems( server_log ) ), "2 errors and 1 warning since the restart" );
check( "in words - none", hp.log_problems_text( { errors: 0, warnings: 0, since_start: true } ), "No errors or warnings since the restart" );
check( "in words - one, no start read", hp.log_problems_text( { errors: 1, warnings: 0, since_start: false } ), "1 error in the log's latest lines" );

// NOTE: An unlock with a key - the line as the rebuilt node wrote it, 2026-10-15.
var unlocked_log = server_log.concat( [ "[2026-10-15 10:14:35] [000001] [general] *** system identity unlock occurred ***" ] );
check( "an unlock with a key since the restart - when, by the node's clock", hp.last_key_unlock( unlocked_log ),
 { time: "2026-10-15 10:14:35", this_run: true } );
check( "- one before the last restart", hp.last_key_unlock( unlocked_log.concat( [ server_log[ 2 ] ] ) ), { time: "2026-10-15 10:14:35", this_run: false } );
check( "- none read", hp.last_key_unlock( server_log ), null );
check( "- as the node writes it since 2026-11-05", hp.last_key_unlock( server_log.concat(
 [ "[2026-11-05 10:14:35] [000001] [general] *** system identity unlock has occurred ***" ] ) ), { time: "2026-11-05 10:14:35", this_run: true } );
check( "- the change of identity is not an unlock", hp.last_key_unlock( server_log.concat(
 [ "[2026-11-05 10:14:35] [000001] [general] *** system identity change has occurred ***" ] ) ), null );
check( "- in words", [ hp.key_unlock_text( hp.last_key_unlock( unlocked_log ) ),
 hp.key_unlock_text( { time: "2026-10-15 10:14:35", this_run: false } ), hp.key_unlock_text( null ) ],
 [ "Unlocked with a key since the last restart at 2026-10-15 10:14 (the node's clock). The log does not say which key - if you did not"
 + " use one, someone else holds one of your keys.", "Last unlocked with a key at 2026-10-15 10:14 (the node's clock), before the last restart.", "" ] );

var listed = [
   { kind: "room", room: "0000001", name: "Administration", total: 120 },
   { kind: "room", room: "0000002", name: "General", total: 2471 },
   { kind: "room", room: "0000003", name: "Busy", total: 3000 },
   { kind: "room", room: "0000004", name: "", total: 2400 },
   { kind: "room", room: "0000006", name: "Nearly", total: 2399 },
   { kind: "chat", room: "0000005", name: "not a room", total: 2999 } ];

check( "rooms filling - at 80% or more, fullest first", hp.rooms_filling( listed ).map( function( r ) { return r.name + " " + r.percent; } ),
 [ "Busy 100", "General 82", "#0000004 80" ] );
check( "rooms filling - none", hp.rooms_filling( listed.slice( 0, 1 ) ), [ ] );
check( "rooms filling - in words", [ hp.rooms_filling_text( [ ] ), hp.rooms_filling_text( [ 1 ] ), hp.rooms_filling_text( [ 1, 2 ] ) ],
 [ "No room is filling up", "1 room is filling up", "2 rooms are filling up" ] );
check( "a filling room", hp.room_filling_line( hp.rooms_filling( listed )[ 1 ] ), "General - 2,471 of 3,000 messages (82%)" );
check( "a full room", hp.room_filling_line( hp.rooms_filling( listed )[ 0 ] ), "Busy - full, 3,000 of 3,000 messages - the oldest make way for new ones" );

var log = [ "one alpha", "two beta", "three alpha", "four gamma", "five alpha" ];

check( "the log - the last lines", hp.log_view( log, "", 2 ), { lines: [ "four gamma", "five alpha" ], total: 5 } );
check( "the log - filtered, any case", hp.log_view( log, "ALPHA", 2 ), { lines: [ "three alpha", "five alpha" ], total: 3 } );
check( "the log - fewer than asked", hp.log_view( log, "beta", 10 ), { lines: [ "two beta" ], total: 1 } );
check( "the log - nothing matches", hp.log_view( log, "delta", 10 ), { lines: [ ], total: 0 } );
check( "the log - no count is the default", hp.log_view( log, "", 0 ).lines.length, 5 );

// --------------------------------------------------------------------
heading( "apps and sections" );

function keys( list ) { return list.map( function( item ) { return item.key; } ); }

check( "a member's apps", keys( hp.home_apps( false, false, false ) ), [ "home", "chat", "account" ] );
check( "admin's - the console too", keys( hp.home_apps( true, false, false ) ), [ "home", "chat", "account", "console" ] );
check( "anyone's on a development system", keys( hp.home_apps( false, true, false ) ), [ "home", "chat", "account", "console" ] );
check( "no console on a phone", keys( hp.home_apps( true, true, true ) ), [ "home", "chat", "account" ] );
check( "the pages", hp.home_apps( true, false, false ).map( function( app ) { return app.page; } ),
 [ "home.html", "chat.html", "account.html", "console.html" ] );

check( "admin's accounts app is My account too - People is in Home (2026-10-11)", hp.home_apps( true, false, false )[ 2 ].title, "My account" );
check( "a member's is My account", hp.home_apps( false, false, false )[ 2 ].title, "My account" );
check( "the tabs the apps reuse", hp.home_apps( true, false, false ).map( function( app ) { return app.tab; } ),
 [ "ciyam-home", "ciyam-chat", "ciyam-accounts", "ciyam-console" ] );

check( "admin's sections - People since 2026-10-11, Health and Alerts since 2026-10-12", keys( hp.home_sections( true ) ),
 [ "overview", "health", "people", "keys", "alerts", "logs" ] );
check( "a member has none", hp.home_sections( false ), [ ] );
check( "a copy, not the list itself", hp.home_sections( true ) !== hp.home_sections( true ), true );

check( "admin opens on the Overview", hp.home_section( true, "" ), "overview" );
check( "admin asking for the logs", hp.home_section( true, "#logs" ), "logs" );
check( "admin asking for something not theirs", hp.home_section( true, "#settings" ), "overview" );
check( "a member opens on Home", hp.home_section( false, "" ), "home" );
check( "a member asking for an admin section", hp.home_section( false, "#keys" ), "home" );
check( "a person's files on My account since 2026-12-01 - not Home's", [ hp.home_section( false, "#files" ), hp.home_section( true, "#files" ) ],
 [ "home", "overview" ] );

check( "the roles", [ hp.role_text( true ), hp.role_text( false ) ], [ "Administrator", "Member" ] );

// --------------------------------------------------------------------
heading( "a member's Home" );

// NOTE: Rooms as "parse_room_entry( )" gives them; Administration ("0000001") is not a member's to count.
var rooms = [
 { room: "0000001", unread: 4, total: 9, name: "Administration" },
 { room: "0000004", unread: 2, total: 30, name: "Book club" },
 { room: "0000007", unread: 1, total: 3, name: "/admin/verify-a" },
 { room: "0000009", unread: 0, total: 12, name: "Garden" } ];

var invitations = [
 { room: "0000011", token: "t1", name: "/bob/verify-a", inviter: "bob", unique: "1759900000002" },
 { room: "0000012", token: "t2", name: "Recipes", inviter: "carol", unique: "1759900000001" } ];

check( "the chat's summary - a member", hp.chat_summary( rooms, invitations, false ),
 { unread: 3, rooms: 2, requests: 1, invitations: 1, badge: 5 } );
check( "the badge is the chat's own count", hp.chat_summary( rooms, invitations, false ).badge,
 chat_parse.unread_elsewhere( rooms, invitations, "", false ) );
check( "admin counts Administration too", hp.chat_summary( rooms, [ ], true ).unread, 7 );
check( "nothing at all", hp.chat_summary( [ ], [ ], false ), { unread: 0, rooms: 0, requests: 0, invitations: 0, badge: 0 } );

check( "the Chat tile's line", hp.chat_summary_text( hp.chat_summary( rooms, invitations, false ) ),
 "3 unread in 2 rooms · 1 message request · 1 room invitation" );
check( "one of each, singular", hp.chat_summary_text( { unread: 1, rooms: 1, requests: 0, invitations: 0 } ), "1 unread in 1 room" );
check( "requests only, plural", hp.chat_summary_text( { unread: 0, rooms: 0, requests: 2, invitations: 0 } ), "2 message requests" );
check( "nothing new", hp.chat_summary_text( { unread: 0, rooms: 0, requests: 0, invitations: 0 } ), "Nothing new" );

check( "needs you - a request and an invitation", hp.needs_you( invitations, "verify-a" ), [
 { kind: "request", text: "bob wants to message you.", detail: "Message request", inviter: "bob", room: "0000011" },
 { kind: "invitation", text: "carol invited you to Recipes", detail: "Room invitation", inviter: "carol", room: "0000012" } ] );
check( "- by their display names", hp.needs_you( invitations, "verify-a", false, { bob: "Bobby", carol: "Cara" } ).map(
 function( item ) { return item.text; } ), [ "Bobby wants to message you.", "Cara invited you to Recipes" ] );
check( "needs you - nothing", hp.needs_you( [ ], "verify-a" ), [ ] );
check( "needs you - keys not set up, first", hp.needs_you( invitations, "verify-a", true ).map( function( item ) { return item.kind; } ),
 [ "keys", "request", "invitation" ] );
check( "- said as such", hp.needs_you( [ ], "verify-a", true ), [ { kind: "keys", text: "Set up your keys",
 detail: "So people can send you encrypted messages and room keys", inviter: "", room: "" } ] );

check( "a device shortened", hp.short_device( "6034a59f4554116a" ), "6034a5…116a" );

// NOTE: People's search and pages (2026-10-28).
const folk = [ { name: "admin", pin: "10301", status: "admin" }, { name: "verify-a", pin: "20401", status: "active" },
 { name: "Verify-b", pin: "20402", status: "active" }, { name: "", pin: "31415", status: "unclaimed" } ];

function pins_of( people )
{
   return people.map( function( p ) { return p.pin; } );
}

check( "people matching - nothing typed, everyone", hp.people_matching( folk, "  " ).length, 4 );
check( "- a name, case aside", pins_of( hp.people_matching( folk, "VERIFY" ) ), [ "20401", "20402" ] );
check( "- a PIN, or part of one", pins_of( hp.people_matching( folk, "314" ) ), [ "31415" ] );
check( "- the name waiting for one unclaimed (2026-11-30)", pins_of( hp.people_matching( [ { pin: "20101", name: "", nominated: "dave",
 suggested: false, status: "unclaimed" }, { pin: "20202", name: "", status: "unclaimed" } ], "dav" ) ), [ "20101" ] );
check( "- the status as shown", pins_of( hp.people_matching( folk, "not yet" ) ), [ "31415" ] );
check( "- every word found", [ hp.people_matching( folk, "verify active" ).length, hp.people_matching( folk, "verify admin" ).length ], [ 2, 0 ] );

// NOTE: The disabled (2026-11-09) - listed only with Show inactive ticked, and found by the status as shown.
const with_gone = folk.concat( [ { name: "gone", pin: "52020", status: "inactive" } ] );

check( "people shown - the inactive left out", pins_of( hp.people_shown( with_gone, false ) ), [ "10301", "20401", "20402", "31415" ] );
check( "- listed with Show inactive", hp.people_shown( with_gone, true ).length, 5 );
check( "- nobody", [ hp.people_shown( null, false ), hp.people_shown( [ ], true ) ], [ [ ], [ ] ] );
check( "- found as inactive or disabled", [ pins_of( hp.people_matching( with_gone, "inactive" ) ),
 pins_of( hp.people_matching( with_gone, "disabled" ) ) ], [ [ "52020" ], [ "52020" ] ] );
check( "- not counted as active on the Overview", hp.people_summary( with_gone ), { active: 2, unclaimed: 1 } );

check( "a page of people", [ hp.people_page( 57, 2, 10 ), hp.people_page( 57, 6, 10 ), hp.people_page( 0, 1, 10 ) ], [
 { page: 2, pages: 6, from: 10, to: 20 }, { page: 6, pages: 6, from: 50, to: 57 }, { page: 1, pages: 1, from: 0, to: 0 } ] );
check( "- held within the pages there are", [ hp.people_page( 21, 9, 10 ).page,
 hp.people_page( 21, 0, 10 ).page, hp.people_page( 21, "x" ).page ], [ 3, 1, 1 ] );

check( "the count over the list", [ hp.people_count_text( 8, 8, false, hp.people_page( 8, 1 ) ),
 hp.people_count_text( 57, 57, false, hp.people_page( 57, 2 ) ), hp.people_count_text( 57, 3, true, hp.people_page( 3, 1 ) ),
 hp.people_count_text( 57, 23, true, hp.people_page( 23, 2 ) ), hp.people_count_text( 57, 0, true, hp.people_page( 0, 1 ) ),
 hp.people_count_text( 1, 1, false, hp.people_page( 1, 1 ) ) ],
 [ "8 people", "11–20 of 57 people", "3 of 57 match", "11–20 of 23 matching", "No one matches", "1 person" ] );

// NOTE: The node's refusals of "keys=REPLACE|RESTORE" - its words as "0592816e" has them, "upddate" and all.
check( "keys - none to back up", hp.user_keys_problem_text( "Current keys (20101) not found for user upddate." ),
 "There are no keys on the node to back up yet - they are set up on My account." );
check( "keys - no backup to restore", hp.user_keys_problem_text( "Restore keys (20101) not found for user upddate." ),
 "There is no backup of these keys to restore - none has been made yet." );
check( "keys - any other refusal as the node says it", hp.user_keys_problem_text( "User key replace/restore is only available to the administrator." ),
 "User key replace/restore is only available to the administrator." );
check( "a short one kept", hp.short_device( "abc" ), "abc" );
check( "the devices", hp.device_rows( [
 { device: "6034a59f4554116a", session: "s1", active: true, current: true },
 { device: "e5f6a7b8c9d0e1f2b8c9", session: "s2", active: true, current: false },
 { device: "c9d0e1f2a3b4f203", session: "s3", active: false, current: false },
 { device: "a3b4c5d6e7f80912", session: "00000000000000000000", active: false, current: false, signed_out: true } ] ), [
 { label: "This device", title: "6034a59f4554116a", state: "Signed in now", active: true, current: true },
 { label: "e5f6a7…b8c9", title: "e5f6a7b8c9d0e1f2b8c9", state: "Signed in now", active: true, current: false },
 { label: "c9d0e1…f203", title: "c9d0e1f2a3b4f203", state: "Not signed in", active: false, current: false },
 { label: "a3b4c5…0912", title: "a3b4c5d6e7f80912", state: "Signed out", active: false, current: false } ] );

function row( label, current, active ) { return { label: label, title: label, state: "", active: active, current: current }; }

var many = [ row( "off-1", false, false ), row( "on-1", false, true ), row( "here", true, true ), row( "off-2", false, false ),
 row( "on-2", false, true ), row( "on-3", false, true ), row( "on-4", false, true ) ];

check( "devices shown - this browser, then signed in, four in all",
 hp.devices_shown( many, 0 ).rows.map( function( r ) { return r.label; } ), [ "here", "on-1", "on-2", "on-3" ] );
check( "and how many more", hp.devices_shown( many, 0 ).more, 3 );
check( "the signed out last, when there is room", hp.devices_shown( many, 10 ).rows.map( function( r ) { return r.label; } ),
 [ "here", "on-1", "on-2", "on-3", "on-4", "off-1", "off-2" ] );
check( "a few - all of them, none more", hp.devices_shown( [ row( "here", true, true ) ], 0 ), { rows: [ row( "here", true, true ) ], more: 0 } );
check( "none", hp.devices_shown( [ ], 0 ), { rows: [ ], more: 0 } );
check( "more - three", hp.more_devices_text( 3 ), "and 3 more devices" );
check( "more - one", hp.more_devices_text( 1 ), "and 1 more device" );
check( "more - none", hp.more_devices_text( 0 ), "" );

// --------------------------------------------------------------------
heading( "health" );

var some_problems = hp.log_problems( server_log );
var some_filling = hp.rooms_filling( [ { room: "0000002", name: "General", kind: "room", total: 2760 },
 { room: "0000009", name: "Family", kind: "room", total: 3000 }, { room: "0000010", name: "Quiet", kind: "room", total: 12 } ] );
var issues = hp.health_issues( { secure: true, keys: 0, problems: some_problems, filling: some_filling } );
check( "what needs you - problems first, then the rest", issues.map( function( i ) { return i.key + " " + i.level; } ),
 [ "log problem", "room:0000009 problem", "room:0000002 warn", "keys warn" ] );
check( "- the log's, counted since the restart, its latest line and time", [ issues[ 0 ].title, issues[ 0 ].detail, issues[ 0 ].target ],
 [ "2 errors since the restart", "00:56:38 session error: \\ https://ntfy/upJW5R65MZ36PA", "problems" ] );
check( "- a full room, and one filling", [ issues[ 1 ].title, issues[ 2 ].title ], [ "Family is full", "General is 92% full" ] );
check( "- no unlock keys left - to make one", [ issues[ 3 ].title, issues[ 3 ].action, issues[ 3 ].target ], [ "No unlock keys left", "Make a key", "keys" ] );
check( "nothing wrong - nothing", hp.health_issues( { secure: true, keys: 3, problems: hp.log_problems( [ ] ), filling: [ ] } ), [ ] );
check( "warnings alone - a warning", hp.health_issues( { secure: true, keys: 2,
 problems: { errors: 0, warnings: 2, latest: "x", since_start: true }, filling: [ ] } )
 .map( function( i ) { return i.title + " " + i.level; } ), [ "2 warnings since the restart warn" ] );
check( "no keys on a node without a secure identity - not a problem", hp.health_issues( { secure: false, keys: 0, problems: null, filling: null } ), [ ] );
check( "what the node did not say raises nothing", hp.health_issues( { secure: null, keys: null, problems: null, filling: null } ), [ ] );
check( "the fullest rooms - filling or not, rooms only, as many as asked", hp.rooms_fullest( [ { room: "0000003", name: "", kind: "room", total: 13 },
 { room: "0000002", name: "General", kind: "room", total: 300 }, { room: "x", name: "bob", kind: "direct", total: 5000 },
 { room: "0000004", name: "Quiet", kind: "room", total: 1 } ], 2 ),
 [ { room: "0000002", name: "General", total: 300, percent: 10 }, { room: "0000003", name: "#0000003", total: 13, percent: 0 } ] );
check( "the heading", [ hp.health_heading( [ 1 ] ), hp.health_heading( [ 1, 2, 3 ] ) ], [ "1 thing needs you", "3 things need you" ] );
check( "the node's kind", [ hp.node_kind_text( true, false ), hp.node_kind_text( false, true ), hp.node_kind_text( false, false ),
 hp.node_kind_text( null, null ) ],
 [ "Development - raw protocol open to admin", "Demo", "Standard", "Not reported" ] );
check( "a flag - '1' or nothing", [ hp.parse_flag( "1" ), hp.parse_flag( "" ), hp.parse_flag( "[okay]" ), hp.parse_flag( null ) ],
 [ true, false, false, null ] );

// --------------------------------------------------------------------
heading( "alerts" );

check( "the ntfy server's example - this page's machine, ntfy's https port", hp.ntfy_server_example( "antares.local" ), "https://antares.local:8443" );
check( "- with no machine, a placeholder", hp.ntfy_server_example( "" ), "https://<address>:8443" );
check( "the test - its title quoted whole", hp.c_home_ntfy_test_request.indexOf( '"-title=Test alert"' ) > 0, true );

// --------------------------------------------------------------------
heading( "setting up a new node" );

// NOTE: Real answers from a node left new (2026-10-12) - the first request's, then a second first request's.
check( "refused - the PIN held by another's setup, or gone", [ hp.setup_refused( "Error: This web session is not valid (or has expired)." ),
 hp.setup_refused( "Error: Invalid device identity 'x'." ), hp.setup_refused( "0123abcd" ), hp.setup_refused( null ) ], [ true, false, false, false ] );
check( "Enter in the password - on to typing it again, once long enough", [ hp.setup_password_enter( "new", "lantern-orbit", "", true ),
 hp.setup_password_enter( "new", "short", "", false ) ], [ { focus: "setup_password_confirm", problem: "", make: false },
 { focus: "", problem: "short", make: false } ] );
check( "Enter in typing it again - makes the words, once they match", [ hp.setup_password_enter( "confirm", "lantern-orbit", "lantern-orbit", true ),
 hp.setup_password_enter( "confirm", "lantern-orbit", "lantern-orbiT", true ) ],
 [ { focus: "", problem: "", make: true }, { focus: "", problem: "different", make: false } ] );
// NOTE: As the node gave them, through Home's admin request (2026-10-15).
check( "a node time, in UTC, as a unique", [ hp.node_time_unique( "2026-10-15 04:03:42" ), hp.node_time_unique( "soon" ) ],
 [ String( Date.UTC( 2026, 9, 15, 4, 3, 42 ) / 1000 ) + "000", "" ] );
var web_sessions = hp.parse_web_sessions( [
 "session              pin   device          init_request        last_request        username (ip_addr)",
 "-------------------- ----- --------------- ------------------- ------------------- ------------------",
 "0b9a4a69a7b862a80ad2 78826 3d53733e6a18ddb 2026-10-15 02:53:06 2026-10-15 02:53:36 admin (172.19.0.1)",
 "46c3509973a39671fcaa 20401 98706f1ff38d2dd 2026-10-15 03:49:54 2026-10-15 03:50:44 verify-a (172.19.0.1)",
 "aca181264ee1390b64ea 78826 a072581bd278fd1 2026-10-15 04:03:40 2026-10-15 04:03:42 admin (172.19.0.1)",
 "b93df46259379c5535d9 31324 0123456789abcde 2026-10-15 01:00:00 2026-10-15 01:00:05  (10.0.0.9)" ].join( "\n" ) );
check( "the web sessions - a line each, the heading and rule passed over", web_sessions.length, 4 );
check( "- each read whole", web_sessions[ 1 ], { session: "46c3509973a39671fcaa", pin: "20401", device: "98706f1ff38d2dd", since: "2026-10-15 03:49:54",
 last: "2026-10-15 03:50:44", name: "verify-a", address: "172.19.0.1" } );
check( "- one with no username", [ web_sessions[ 3 ].name, web_sessions[ 3 ].address ], [ "", "10.0.0.9" ] );
var at_four = Date.UTC( 2026, 9, 15, 4, 4, 0 );
var by_person = hp.sessions_summary( web_sessions, at_four, "aca181264ee1390b64ea" );
check( "by person, the most recently seen first - yours marked",
 by_person.people.map( function( p ) { return p.name + ":" + p.count + ( p.yours ? ":you" : "" ); } ), [ "admin:2:you", "verify-a:1", ":1" ] );
check( "- idle an hour or more counted - since 02:53 and 01:00", [ by_person.total, by_person.idle ], [ 4, 2 ] );
check( "- said in a line", [ hp.sessions_line( by_person ), hp.sessions_line( hp.sessions_summary( [ ], at_four, "" ) ) ],
 [ "4 sessions open · 2 idle an hour or more.", "No sessions open." ] );
// NOTE: As the node answers since commit "af67621d" - the PIN, and the start of the session and the device, X'd out.
var redacted = hp.parse_web_sessions( [
 "session              pin   device          init_request        last_request        username (ip_addr)",
 "-------------------- ----- --------------- ------------------- ------------------- ------------------",
 "XXXXXXXXXX7b862a80ad XXXXX XXXXXXXXXX18ddb 2026-10-15 02:53:06 2026-10-15 02:53:36 admin (172.19.0.1)",
 "XXXXXXXXXX9973a39671 XXXXX XXXXXXXXXX8d2dd 2026-10-15 03:49:54 2026-10-15 03:50:44 verify-a (172.19.0.1)",
 "XXXXXXXXXX4ee1390b64 XXXXX XXXXXXXXXX278fd 2026-10-15 04:03:40 2026-10-15 04:03:42 admin (172.19.0.1)",
 "XXXXXXXXXX5c00000000 XXXXX XXXXXXXXXXd0001 2026-10-15 04:00:00 2026-10-15 04:00:05 verify-a (10.0.0.4)",
 "XXXXXXXXXX59379c5535 XXXXX XXXXXXXXXXabcde 2026-10-15 01:00:00 2026-10-15 01:00:05  (10.0.0.9)" ].join( "\n" ) );
var redacted_by_person = hp.sessions_summary( redacted, at_four, "4f2a5b11115c00000000" );
check( "redacted - each line still read", [ redacted.length, redacted[ 3 ].pin, redacted[ 3 ].session, redacted[ 3 ].name ],
 [ 5, "XXXXX", "XXXXXXXXXX5c00000000", "verify-a" ] );
check( "this session known by the end of it, the start redacted", [ hp.is_same_session( "XXXXXXXXXX5c00000000", "4f2a5b11115c00000000" ),
 hp.is_same_session( "XXXXXXXXXX5c00000000", "4f2a5b11115c00000001" ), hp.is_same_session( "XXXXXXXXXXXXXXXXXXXX", "4f2a5b11115c00000000" ),
 hp.is_same_session( "0b9a4a69a7b862a80ad2", "0b9a4a69a7b862a80ad2" ), hp.is_same_session( "0b9a4a69a7b862a80ad2", "" ) ],
 [ true, false, false, true, false ] );
check( "redacted - grouped by name, yours marked", redacted_by_person.people.map( function( p )
 { return p.name + ":" + p.count + ( p.yours ? ":you" : "" ); } ), [ "admin:2", "verify-a:2:you", ":1" ] );
check( "the Overview's figure - how many open, how many idle; or not reported", [ hp.sessions_stat( by_person ),
 hp.sessions_stat( hp.sessions_summary( [ web_sessions[ 2 ] ], at_four, "" ) ), hp.sessions_stat( null ) ], [ { value: "4", note: "2 idle an hour or more",
 reported: true }, { value: "1", note: "None idle", reported: true }, { value: "Not reported", note: "Waiting on the node", reported: false } ] );
check( "the schedule - when next, the name, the rest as given", hp.parse_schedule( "2026-10-15 04:03:43 irc_store_or_restore 5s [@irc_alter]\n"
 + "2026-10-15 04:03:46 hub_check 5s [@generate_hub_block]" ), [ { next: hp.node_time_unique( "2026-10-15 04:03:43" ), name: "irc_store_or_restore",
 detail: "5s [@irc_alter]" }, { next: hp.node_time_unique( "2026-10-15 04:03:46" ), name: "hub_check", detail: "5s [@generate_hub_block]" } ] );
check( "what listens - named, the peer port's chains counted", hp.parse_listeners( "11011 rpc_core\n12021 rpc_peer (1461bcf13,31fcb1641,6ba75e11d)\n"
 + "13031 web_rest\n9999 something_new" ), [ { port: "11011", service: "rpc_core", name: "Core protocol", chains: 0 }, { port: "12021", service: "rpc_peer",
 name: "Peers", chains: 3 }, { port: "13031", service: "web_rest", name: "Web", chains: 0 }, { port: "9999", service: "something_new", name: "something_new",
 chains: 0 } ] );
check( "the still-alive token - twelve hex of the hash of the PIN and the suggestion", hp.setup_alive_token( "12345", "abcd",
 function( s ) { return s === "12345abcd" ? "0123456789ABCDEF0123" : "wrong"; } ), "0123456789ab" );
check( "the answer - all X's kept it waiting, an address did not, anything else says nothing", [ hp.setup_alive_answer( "XXXXXXXXXX" ),
 hp.setup_alive_answer( "172.17.0.1\n" ), hp.setup_alive_answer( "::1" ), hp.setup_alive_answer( "" ), hp.setup_alive_answer( "<html>" ) ],
 [ "kept", "gone", "gone", "unknown", "unknown" ] );
check( "the second refused - a PIN the node never gave (it restarted)", hp.setup_pin_gone( "Error: User credentials are either invalid or incorrect." ), true );
check( "the second refused - its PIN gone", [ hp.setup_pin_gone( "Error: System is currently locked for administration." ),
 hp.setup_pin_gone( "Error: This web session is not valid (or has expired)." ), hp.setup_pin_gone( "Error: Invalid device identity 'x'." ) ],
 [ true, true, false ] );
check( "the first request's answer - admin's PIN and the node's suggestion", hp.setup_reply( "32364 4651a055cc23e9ca17aa2582cb586c68\n" ),
 { pin: "32364", suggested: "4651a055cc23e9ca17aa2582cb586c68" } );
check( "a second first request - refused, not an answer", hp.setup_reply( "Error: This web session is not valid (or has expired)." ), null );
check( "nothing - not an answer", [ hp.setup_reply( "" ), hp.setup_reply( null ), hp.setup_reply( "32364" ) ], [ null, null, null ] );

check( "kept for the tab - read back", hp.setup_kept( JSON.stringify( { pin: "32364", suggested: "4651a055cc23e9ca17aa2582cb586c68" } ) ),
 { pin: "32364", suggested: "4651a055cc23e9ca17aa2582cb586c68" } );
check( "kept for the tab - and nothing else from it",
 hp.setup_kept( JSON.stringify( { pin: "32364", suggested: "4651a055cc23e9ca17aa2582cb586c68", words: "x" } ) ),
 { pin: "32364", suggested: "4651a055cc23e9ca17aa2582cb586c68" } );
check( "kept for the tab - anything else is nothing",
 [ hp.setup_kept( null ), hp.setup_kept( "{" ), hp.setup_kept( JSON.stringify( { pin: "1", suggested: "x" } ) ) ],
 [ null, null, null ] );

var crypto = require( "crypto" );
var sha = function( text ) { return crypto.createHash( "sha256" ).update( text ).digest( "hex" ); };
var pops = [ { t: 1012.5, x: 120, y: 40, hit: true }, { t: 1630.25, x: 300, y: 210, hit: false } ];
var mine = hp.randomness_hex( pops, "00ff", sha, 32 );
check( "the person's randomness - hex, as long as asked", /^[0-9a-f]{32}$/.test( mine ), true );
check( "- the same pops and browser numbers, the same", hp.randomness_hex( pops, "00ff", sha, 32 ), mine );
check( "- a pop a millisecond later, different", hp.randomness_hex( [ { t: 1013.5, x: 120, y: 40, hit: true }, pops[ 1 ] ], "00ff", sha, 32 ) !== mine, true );
check( "- other browser numbers, different", hp.randomness_hex( pops, "00fe", sha, 32 ) !== mine, true );
check( "- longer than one hash when asked", /^[0-9a-f]{100}$/.test( hp.randomness_hex( pops, "00ff", sha, 100 ) ), true );
check( "- a pop's colour counts too", hp.randomness_hex( [ { t: 1012.5, x: 120, y: 40, hit: true, c: "f53d3d" }, pops[ 1 ] ], "00ff", sha, 32 ) !== mine,
 true );
check( "a bubble's colour - the hue from two bytes, how vivid and light from the third", [ hp.bubble_colour( [ 0, 0, 255 ] ),
 hp.bubble_colour( [ 0, 120, 0 ] ) ], [ { rgb: "rgb(245, 61, 61)", hex: "f53d3d" }, { rgb: "rgb(52, 178, 52)", hex: "34b234" } ] );
check( "- any three bytes, a colour", [ [ 255, 255, 255 ], [ 1, 103, 17 ], [ 0, 59, 240 ], [ 0, 239, 128 ] ].every( function( b )
 { return /^[0-9a-f]{6}$/.test( hp.bubble_colour( b ).hex ); } ), true );

var setup_words = [ "orbit", "lemon", "canvas", "dutch", "ribbon", "wealth", "glide", "spare", "trophy", "marine", "elbow", "quiz" ];
var setup_list = setup_words.concat( [ "oyster", "fringe", "legal", "thumb", "cancel", "sponsor", "dust", "wagon" ] );
var seq = [ 0.95, 0.10, 0.40, 0.70, 0.20, 0.55, 0.85, 0.30, 0.65, 0.05, 0.45, 0.75 ];
var next = function( ) { var v = seq.shift( ); seq.push( v ); return v; };
var three = hp.word_choices( setup_words, 4, setup_list, next );
check( "checking a word - three choices, the right one among them", three.length === 3 && three.indexOf( "ribbon" ) >= 0, true );
check( "- the others are not the person's other words",
 three.filter( function( w ) { return w !== "ribbon"; } ).every( function( w ) { return setup_words.indexOf( w ) < 0; } ), true );
check( "- no word twice", three[ 0 ] !== three[ 1 ] && three[ 1 ] !== three[ 2 ] && three[ 0 ] !== three[ 2 ], true );

// NOTE: Asking together (2026-11-25).
var cws = "http://node.local/cws";
var with_session = "?access=20401&device=0123456789abcde&format=text&session=abcdef0123456789abcd";

check( "asking together - a read's part: its resource, options and request, decoded; the node's own request with no resource", [
 hp.batch_part( cws + "/logs/server" + with_session + "&options=" + encodeURIComponent( "lines=1000" ), cws ),
 hp.batch_part( cws + with_session + "&request=" + encodeURIComponent( "system_variable @sid_secure" ), cws ),
 hp.batch_part( cws + "/messages/0000001" + with_session + "&options=" + encodeURIComponent( "from=0;extra=ENTIRE" ), cws ),
 hp.batch_part( cws + "/users?access=20401&device=0123456789abcde&format=text&session=abcdef0123456789abcd", cws ) ],
 [ "logs/server\tlines=1000\t", "\t\tsystem_variable @sid_secure", "messages/0000001\tfrom=0;extra=ENTIRE\t", "users\t\t" ] );
check( "- none for one that can't be: another place, no session, a batch, a password or payload, a line break, bad escapes", [
 hp.batch_part( "http://other.local/cws/users" + with_session, cws ), hp.batch_part( cws + "/users?access=20401&format=text", cws ),
 hp.batch_part( cws + "/batch" + with_session, cws ), hp.batch_part( cws + "/devices" + with_session + "&passwd=x", cws ),
 hp.batch_part( cws + "/messages/0000003" + with_session + "&payload=hi", cws ),
 hp.batch_part( cws + with_session + "&request=" + encodeURIComponent( "a\nb" ), cws ), hp.batch_part( cws + "users" + with_session, cws ),
 hp.batch_part( cws + "/users" + with_session + "&options=%E0%A4%A", cws ), hp.batch_part( null, cws ) ],
 [ "", "", "", "", "", "", "", "", "" ] );

check( "- whose read it is: the account, device and session; none without a session", [ hp.batch_owner( cws + "/users" + with_session ),
 hp.batch_owner( cws + "/users?access=20401&device=0123456789abcde&format=text" ), hp.batch_owner( null ) ],
 [ "20401/0123456789abcde/abcdef0123456789abcd", "", "" ] );

var boundary = "0f".repeat( 16 );

check( "- a batch's answers in order, an answer with lines of its own or a refusal kept as it is", hp.parse_batch( "one\ntwo lines\n" + boundary
 + "\nError: Not allowed.\n" + boundary + "\n", boundary, 3 ), [ "one\ntwo lines", "Error: Not allowed.", "" ] );
check( "- none if not that many: refused whole, a node without batches, nothing", [ hp.parse_batch( "Error: Invalid batch request.", boundary, 2 ),
 hp.parse_batch( "a\n" + boundary + "\nb", boundary, 3 ), hp.parse_batch( null, boundary, 2 ), hp.parse_batch( "a", boundary, 1 ) ],
 [ null, null, null, null ] );

heading( "files" );

var listed = hp.parse_user_files( "1764300000 report.pdf\nnotes.txt\n1764400000 photo of us.jpg\nabout.txt\n" );

check( "a person's files - newest first, the time taken off the name; those with none after, by name", listed, [
 { name: "1764400000 photo of us.jpg", shown: "photo of us.jpg", time: 1764400000, private: false },
 { name: "1764300000 report.pdf", shown: "report.pdf", time: 1764300000, private: false },
 { name: "about.txt", shown: "about.txt", time: null, private: false }, { name: "notes.txt", shown: "notes.txt", time: null, private: false } ] );
check( "- none, nothing, a refusal", [ hp.parse_user_files( "[none]" ), hp.parse_user_files( "" ), hp.parse_user_files( null ),
 hp.parse_user_files( "Error: This web session is not valid (or has expired)." ) ], [ [ ], [ ], [ ], null ] );
check( "- a line ending CR LF, and a name starting with a short number kept whole", hp.parse_user_files( "12 rules.txt\r\n" ),
 [ { name: "12 rules.txt", shown: "12 rules.txt", time: null, private: false } ] );
check( "- one in their private folder marked, with or without its time; \"private\" alone an ordinary name",
 hp.parse_user_files( "private/1764500000 tax.pdf\nprivate/keys.txt\nprivate\n" ), [
 { name: "private/1764500000 tax.pdf", shown: "tax.pdf", time: 1764500000, private: true },
 { name: "private/keys.txt", shown: "keys.txt", time: null, private: true },
 { name: "private", shown: "private", time: null, private: false } ] );
check( "- one prefixed with a unique (the Unix time and three digits more) - its time the seconds",
 hp.parse_user_files( "1764800000123 scan.pdf\nprivate/1764800000001 scan.pdf\n" ), [
 { name: "1764800000123 scan.pdf", shown: "scan.pdf", time: 1764800000, private: false },
 { name: "private/1764800000001 scan.pdf", shown: "scan.pdf", time: 1764800000, private: true } ] );

check( "searched by the name shown, each word, case aside", [ hp.files_matching( listed, "PHOTO us" ).length,
 hp.files_matching( listed, "txt" ).length, hp.files_matching( listed, "1764" ).length, hp.files_matching( listed, "  " ).length ], [ 1, 2, 0, 4 ] );

var by_hash = { name: "4f2a", shown: "4f2a", original: "Holiday.jpg" };

check( "a file sent in a message is listed, searched and sorted by the name it was sent with", [ hp.file_shown_name( by_hash ),
 hp.file_shown_name( { shown: "notes.txt" } ), hp.files_matching( [ by_hash ], "holiday" ).length, hp.files_matching( [ by_hash ], "4f2a" ).length,
 hp.c_files_sort_columns.name( by_hash ) ], [ "Holiday.jpg", "notes.txt", 1, 0, "Holiday.jpg" ] );

var one_page = { page: 1, pages: 1, from: 0, to: 4 };

check( "counted as People are", [ hp.files_count_text( 1, 1, false, one_page ), hp.files_count_text( 4, 4, false, one_page ),
 hp.files_count_text( 23, 23, false, { page: 2, pages: 3, from: 10, to: 20 } ), hp.files_count_text( 4, 2, true, one_page ),
 hp.files_count_text( 4, 0, true, one_page ), hp.files_count_text( 40, 23, true, { page: 2, pages: 3, from: 10, to: 20 } ) ],
 [ "1 file", "4 files", "11–20 of 23 files", "2 of 4 match", "No file matches", "11–20 of 23 matching" ] );

var detailed = hp.parse_user_files( "1764600000 2048 1764300000 report.pdf\n1764700000 5 notes.txt\n1764650000 1048576 private/big.zip\n",
 true );

check( "with details - the size, and when it changed where the name doesn't say when it was uploaded", detailed, [
 { name: "notes.txt", shown: "notes.txt", time: 1764700000, private: false, bytes: 5 },
 { name: "private/big.zip", shown: "big.zip", time: 1764650000, private: true, bytes: 1048576 },
 { name: "1764300000 report.pdf", shown: "report.pdf", time: 1764300000, private: false, bytes: 2048 } ] );

check( "filtered - private, not private, all", [ "private", "open", "" ].map( function( which )
 { return hp.files_filtered( detailed, which ).map( function( file ) { return file.shown; } ).join( "|" ); } ),
 [ "big.zip", "notes.txt|report.pdf", "notes.txt|big.zip|report.pdf" ] );

var twice = hp.parse_user_files( "1764600000 5 1764600000 notes.txt\n1764700000 9 private/1764700000 notes.txt\n1764650000 3 other.txt\n", true );

check( "an upload's name already there - each of that name, newest first, private ones too; none for a new name", [
 hp.files_named( twice, "notes.txt" ).map( function( file ) { return file.name; } ), hp.files_named( twice, "new.txt" ), hp.files_named( null, "x" ) ],
 [ [ "private/1764700000 notes.txt", "1764600000 notes.txt" ], [ ], [ ] ] );

var one_second = "1764900000 1 1764900000001 a.txt\n1764900000 2 1764900000002 a.txt\n1764900000 3 1764900000 a.txt\n"
 + "1764900000 4 1764900000000 a.txt\n";

check( "- two in the same second, the later 'unix_unique' first (the old prefix the earliest), in the list too", [
 hp.files_named( hp.parse_user_files( one_second, true ), "a.txt" ).map( function( file ) { return file.bytes; } ),
 hp.parse_user_files( one_second, true ).map( function( file ) { return file.bytes; } ) ], [ [ 2, 1, 4, 3 ], [ 2, 1, 4, 3 ] ] );
check( "- the same file: upload it again, or skip (Enter skips)", hp.upload_clash_dialog( "a.pdf", true, "2026-11-29 14:38" ), { title: "a.pdf is already here",
 text: "The same file, uploaded 2026-11-29 14:38.", yes: "Upload it again", no: "Skip", focus: "no" } );
check( "- a different one: replace it, keep both, or skip (Enter skips)", hp.upload_clash_dialog( "a.pdf", false, "2026-11-29 14:38" ), {
 title: "There's already a file called a.pdf", text: "Uploaded 2026-11-29 14:38, and not the same as this one.", yes: "Replace it",
 other: "Keep both", no: "Skip", focus: "no" } );
check( "whether a name starts with when it was uploaded - a file kept at a name of its own doesn't", [ "1764600000 notes.txt",
 "private/1764600000 notes.txt", "profile.webp", "private/keys.txt", "12 rules.txt", "1764600000", "1764600000123 notes.txt" ]
 .map( function( name ) { return hp.file_prefixed( { name: name } ); } ), [ true, true, false, false, false, false, true ] );
check( "a digest as hex", hp.bytes_hex( new Uint8Array( [ 0, 15, 16, 255 ] ).buffer ), "000f10ff" );
check( "the files sent in messages, by name - how many each; the latest's room and label (2026-12-16) where the node gives them",
 hp.parse_attached_files( "abc.txt 2\r\ndef 1\nodd line\nnone.png 0\nghi 3 0000012\njkl 1 0000013 6e6f7465\n" ), { "abc.txt": { count: 2,
 room: "", label: "" }, "def": { count: 1, room: "", label: "" }, "ghi": { count: 3, room: "0000012", label: "" },
 "jkl": { count: 1, room: "0000013", label: "6e6f7465" } } );
check( "a picture's kind from its first bytes - PNG, JPEG, GIF, WebP; anything else none", [ [ 0x89, 0x50, 0x4e, 0x47, 0x0d ], [ 0xff, 0xd8, 0xff, 0xe0 ],
 [ 0x47, 0x49, 0x46, 0x38, 0x39 ], [ 0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50 ], [ 0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41 ],
 [ 0x25, 0x50, 0x44, 0x46 ], [ ], null ].map( function( b ) { return hp.picture_type_of( b ); } ),
 [ "image/png", "image/jpeg", "image/gif", "image/webp", "", "", "", "" ] );
check( "File info - an upload: its name, size in full, when, and who can open it", hp.file_info_rows( { name: "notes.txt", stored: "notes.txt",
 size: "132 kB", bytes: 135168, when: "2026-12-16 01:21", uses: 0, room: "", private: true, sealed: false } ), [ [ "Name", "notes.txt" ],
 [ "Size", "132 kB (135,168 bytes)" ], [ "Uploaded", "2026-12-16 01:21" ], [ "Source", "Uploaded" ], [ "Who can open it", "Only you" ] ] );
check( "- a message's attachment, sealed: where it was sent, and the name it's kept by", hp.file_info_rows( { name: "Fozzie.png",
 stored: "f4b2", size: "50 bytes", bytes: 50, when: "today", uses: 2, room: "Lunch", private: false, sealed: true } ), [ [ "Name", "Fozzie.png" ],
 [ "Size", "50 bytes" ], [ "Uploaded", "today" ], [ "Source", "Message attachment" ], [ "Sent in", "2 messages, the latest in Lunch" ],
 [ "Who can open it", "Only those with the room's key - it's encrypted" ], [ "Kept as", "f4b2" ] ] );
check( "- one message, its room not known; not sealed", hp.file_info_rows( { name: "a.txt", stored: "a.txt", size: "1 kB", bytes: 1000,
 when: "x", uses: 1, room: "", private: false, sealed: false } ).slice( 3 ), [ [ "Source", "Message attachment" ], [ "Sent in", "1 message" ],
 [ "Who can open it", "Anyone signed in here" ] ] );
check( "- one whose name isn't known here: said so, and the name it's kept by", hp.file_info_rows( { name: "", stored: "f4b2", size: "1 kB",
 bytes: 1000, when: "x", uses: 1, room: "", private: false, sealed: true } ).filter( function( row ) { return /Name|Kept/.test( row[ 0 ] ); } ),
 [ [ "Name", "Not known on this device" ], [ "Kept as", "f4b2" ] ] );
check( "a file kept by its hash listed by its first twelve - the rest as they are", [ "b3c96ce71b155429f2fe572c6b6200bda880027a620c8525bf0dcf276dcd7115",
 "b3c96ce71b155429f2fe572c6b6200bda880027a620c8525bf0dcf276dcd7115.png", "b3c96ce71b15.png", "notes.txt", "" ].map( hp.short_file_name ),
 [ "b3c96ce71b15\u2026", "b3c96ce71b15\u2026.png", "b3c96ce71b15.png", "notes.txt", "" ] );
check( "- none, nothing, a refusal", [ hp.parse_attached_files( "" ), hp.parse_attached_files( null ),
 hp.parse_attached_files( "Error: This web session is not valid (or has expired)." ) ], [ { }, { }, null ] );

check( "what they use, together", [ hp.files_used_text( detailed ), hp.files_used_text( [ ] ) ], [ "3 files, 1.1 MB", "0 files, 0 bytes" ] );

heading( "sorting a list by its headers" );

var sorted_by = function( sort ) { return hp.list_sorted( detailed, sort, hp.c_files_sort_columns ).map( function( file ) { return file.shown; } ); };

check( "files: newest first to begin with; by name; by size, largest first", [ sorted_by( hp.c_files_sort_default ),
 sorted_by( { key: "name", descending: false } ), sorted_by( { key: "size", descending: true } ) ], [ [ "notes.txt", "big.zip", "report.pdf" ],
 [ "big.zip", "notes.txt", "report.pdf" ], [ "big.zip", "report.pdf", "notes.txt" ] ] );
check( "a header chosen: the same again turns it round; another starts its own way", [
 hp.sort_chosen( { key: "when", descending: true }, "when", hp.c_files_sort_first_descending ),
 hp.sort_chosen( { key: "when", descending: true }, "name", hp.c_files_sort_first_descending ),
 hp.sort_chosen( { key: "name", descending: false }, "size", hp.c_files_sort_first_descending ) ],
 [ { key: "when", descending: false }, { key: "name", descending: false }, { key: "size", descending: true } ] );
check( "compared: text case aside, numbers in it by size; numbers; lists by their first difference", [ hp.values_compared( "file 9", "File 10" ),
 hp.values_compared( 10, 9 ), hp.values_compared( [ 1, "b" ], [ 1, "a" ] ), hp.values_compared( "a", "A" ) ], [ -1, 1, 1, 0 ] );
check( "ties keep the order they came in; an unknown column leaves it", [ hp.list_sorted( [ { v: 1, n: "x" }, { v: 1, n: "y" } ], { key: "v" },
 { v: function( i ) { return i.v; } } ).map( function( i ) { return i.n; } ), hp.list_sorted( [ 3, 1 ], { key: "nope" }, { } ) ], [ [ "x", "y" ], [ 3, 1 ] ] );

var crowd = [ { name: "zoe", pin: "20103", status: "active" }, { name: "", pin: "20109", status: "unclaimed" },
 { name: "admin", pin: "admin", status: "admin" }, { name: "amy", pin: "20107", status: "inactive" }, { name: "", pin: "20104", status: "unclaimed" },
 { name: "bob", pin: "20105", status: "active" } ];
var people_by = function( sort ) { return hp.list_sorted( crowd, sort, hp.c_people_sort_columns ).map( function( p ) { return p.name || p.pin; } ); };

check( "people: admin, then by name, then those unclaimed by PIN - as always; by PIN; by status", [ people_by( hp.c_people_sort_default ),
 people_by( { key: "pin", descending: false } ), people_by( { key: "status", descending: false } ) ], [
 [ "admin", "amy", "bob", "zoe", "20104", "20109" ], [ "zoe", "20104", "bob", "amy", "20109", "admin" ],
 [ "admin", "bob", "zoe", "20104", "20109", "amy" ] ] );

heading( "everyone's files (admin)" );

var usage = hp.parse_files_usage( "5000000000 50000000000\n2048 2 tester-1\n1048576 3 admin\n2048 1 bob\n" );

check( "the disk, then each person - the most first, then by name", usage, { free: 5000000000, size: 50000000000, people: [
 { user: "admin", bytes: 1048576, files: 3 }, { user: "bob", bytes: 2048, files: 1 }, { user: "tester-1", bytes: 2048, files: 2 } ],
 bytes: 1052672, files: 6 } );
check( "- the disk not known; nobody's files; not an answer", [ hp.parse_files_usage( "0 0" ), hp.parse_files_usage( "Error: Only the ..." ) ],
 [ { free: null, size: null, people: [ ], bytes: 0, files: 0 }, null ] );
check( "Health's lines - everyone's files, the disk", [ hp.files_usage_text( usage ), hp.files_usage_text( hp.parse_files_usage( "0 0" ) ),
 hp.files_disk_text( usage ), hp.files_disk_text( null ) ], [ "6 files, 1.1 MB - 3 people", "Nobody has uploaded a file yet",
 "5 GB free of 50 GB on the disk.", "How much room the disk has isn't known." ] );
check( "a disk filling up, or nearly full, needs admin; one with room, or not known, doesn't", [ { free: 4, size: 100 }, { free: 1, size: 100 }, usage,
 null ].map( function( files ) { return hp.health_issues( { files: files } ).map( function( issue ) { return issue.level + ": " + issue.title; } ); } ),
 [ [ "warn: The disk is filling up" ], [ "problem: The disk is nearly full" ], [ ], [ ] ] );
check( "the disk: ok, under a tenth free, under a fiftieth, not known", [ usage, { free: 4, size: 100 }, { free: 1, size: 100 }, { free: null, size: null },
 null ].map( hp.files_disk_state ), [ "ok", "warn", "problem", "quiet", "quiet" ] );

console.log( "" );
console.log( failures === 0 ? "All checks passed." : ( failures + " check(s) FAILED." ) );

process.exit( failures === 0 ? 0 : 1 );
