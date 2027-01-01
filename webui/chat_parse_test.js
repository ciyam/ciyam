// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Exercises "chat_parse.js" against fixed inputs and prints a deterministic
// transcript. No server and no browser are needed. Fixtures are taken from the real
// wire formats captured in "tests/test_node_1_b.tst" and from the design canvas.
//
// Run with:  node chat_parse_test.js
// Compare against "chat_parse_test.tst" - see "run_chat_tests.sh".

const cp = require( "./chat_parse.js" );
const ce = require( "./chat_emoji.js" );
const th = require( "./theme.js" );

var failures = 0;

function show( label, value )
{
   console.log( label + ": " + JSON.stringify( value ) );
}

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

heading( "member list and presence" );

var members = cp.parse_members( "admin+0 test-1+1 test-2+2" );

check( "three members parsed", members.length, 3 );
check( "offline member", members[ 0 ], { name: "admin", sessions: 0, online: false } );
check( "two sessions", members[ 2 ], { name: "test-2", sessions: 2, online: true } );
check( "hyphenated name kept", members[ 1 ].name, "test-1" );
// NOTE: The server's "extra=TIME" option (46797f3a) appends ".<time>" to each member - the chat asks
// for it for read markers since 2026-09-28. Names and counts must still read correctly.
check( "extra=TIME suffix tolerated", cp.parse_members( "admin+2.1790313275000 verify-a+0" ).map( function( m ) { return m.name + ":" + m.sessions; } ),
 [ "admin:2", "verify-a:0" ] );

check( "empty line yields none", cp.parse_members( "" ).length, 0 );
check( "extra=ENHANCED - a member's display name after a star", JSON.stringify( cp.parse_members( "maya+1.1797856917001#0a1b2c3d*4d617961c3b6"
 + " tom+0*zz bob+2!.1797856917001" ) ), JSON.stringify( [ { name: "maya", sessions: 1, online: true, display: "Mayaö", key_id: "0a1b2c3d",
 read: "1797856917001" }, { name: "tom", sessions: 0, online: false }, { name: "bob", sessions: 2, online: true, typing: true, read: "1797856917001" } ] ) );
check( "display names to and from the node's hex", [ cp.display_to_hex( "Maya Ö 🙂" ), cp.display_from_hex( "4d61796120c39620f09f9982" ),
 cp.display_from_hex( "4D61796120C39620F09F9982" ), cp.display_from_hex( "ff" ), cp.display_from_hex( "4d61e280ae" ), cp.display_from_hex( "204d" ),
 cp.display_from_hex( "61".repeat( 51 ) ), cp.display_from_hex( "" ), cp.display_from_hex( "4d6" ) ],
 [ "4d61796120c39620f09f9982", "Maya Ö 🙂", "Maya Ö 🙂", "", "", "", "", "", "" ] );
check( "what's wrong with a display name", [ cp.display_problem( "" ), cp.display_problem( "  Maya Chen  " ), cp.display_problem( "Ma\u202eya" ),
 cp.display_problem( "Ma\u200bya" ), cp.display_problem( "👨\u200d👩\u200d👧 Family" ), cp.display_problem( "a".repeat( 50 ) ),
 cp.display_problem( "a".repeat( 51 ) ), cp.display_problem( "ö".repeat( 26 ) ), cp.display_problem( "Admin" ) ],
 [ "", "", "It can't hold invisible or control characters.", "It can't hold invisible or control characters.", "", "",
 "Too long - at most 50 letters, fewer with accents or emoji.", "Too long - at most 50 letters, fewer with accents or emoji.",
 "That's a username - choose another." ] );
check( "the node's display names, and a person as shown", [ JSON.stringify( cp.displays_parse( "maya 4d617961\nann-b 416e6e\nBob 426f62\n"
 + "tom ff\ncy 4d61e280ae\n[none]" ) ), JSON.stringify( cp.displays_parse( "[none]" ) ), cp.person_name( "maya", { maya: "Maya" } ),
 cp.person_name( "tom", { maya: "Maya" } ), cp.person_name( "maya", null ), cp.person_name( "constructor", { } ) ],
 [ JSON.stringify( { maya: "Maya", "ann-b": "Ann" } ), "{}", "Maya", "tom", "maya", "constructor" ] );
check( "your own display name from your row of the users", [ cp.own_display_parse( "68080 da15931? 4d61796120c39620f09f9982\n" ),
 cp.own_display_parse( "68080 da15931?" ), cp.own_display_parse( "[none]" ), cp.own_display_parse( "Error: x y" ), cp.own_display_parse( "" ) ],
 [ "Maya Ö 🙂", "", null, null, null ] );
check( "typing and a conversation's title by display name", [ cp.typing_text( cp.parse_members( "maya+1!*4d617961 tom+1" ), "tom" ),
 cp.dm_title( "/maya/tom", "tom", { maya: "Maya" } ), cp.dm_title( "DM maya + tom + ann", "tom", { ann: "Ann" } ) ],
 [ "Maya is typing…", "Maya", "maya, Ann" ] );

var ordered = cp.apply_presence( members ).map( function( m ) { return m.name; } );

check( "online first then alphabetical", ordered, [ "test-1", "test-2", "admin" ] );

heading( "ordinary chat messages" );

var chat = cp.parse_message_line( "1757520000002 alice  hello everyone" );

check( "kind", chat.kind, "chat" );
check( "unique", chat.unique, "1757520000002" );
check( "sender", chat.sender, "alice" );
check( "leading marker space removed", chat.text, "hello everyone" );
check( "not edited", chat.edited, false );

var spaced = cp.parse_message_line( "1757520000003 jun-w  text with  a double space" );

check( "inner spacing preserved", spaced.text, "text with  a double space" );

heading( "edited messages" );

var edited = cp.parse_message_line( "1757520000123 alice*  corrected text" );

check( "edited flag", edited.edited, true );
check( "marker stripped from sender", edited.sender, "alice" );
check( "text", edited.text, "corrected text" );

heading( "system events" );

var joined = cp.parse_message_line( "1757520000001 test-1 :joined" );

check( "kind", joined.kind, "system" );
check( "verb", joined.event.verb, "joined" );
check( "sender", joined.sender, "test-1" );

// NOTE: The server emits a "room" keyword after the verb - see ISS-003.
var invite = cp.parse_message_line(
 "1757520000009 test-1 :invite room 0000002-9f3c1d8e4b7a2f60c5e3a91b8d7f4e11 Private (test-1 and test-2)" );

check( "invite verb", invite.event.verb, "invite" );
check( "invite room", invite.event.room, "0000002" );
check( "invite token", invite.event.token, "9f3c1d8e4b7a2f60c5e3a91b8d7f4e11" );
check( "invite room name", invite.event.name, "Private (test-1 and test-2)" );

var created = cp.parse_message_line(
 "1757520000007 test-1 :create 0000002-9f3c1d8e4b7a2f60c5e3a91b8d7f4e11 Project Room (draft)" );

check( "create verb", created.event.verb, "create" );
check( "create room", created.event.room, "0000002" );
check( "create name", created.event.name, "Project Room (draft)" );

var renamed = cp.parse_message_line(
 "1757520000140 admin :rename 'Administration' to 'Testing'" );

check( "rename verb", renamed.event.verb, "rename" );
check( "rename from", renamed.event.from_name, "Administration" );
check( "rename to", renamed.event.to_name, "Testing" );

var issued = cp.parse_message_line( "1757520000155 test-1 :issued (message sent to mira)" );

check( "issued verb", issued.event.verb, "issued" );
check( "issued kind", issued.event.issued_kind, "message" );
check( "issued has no room", issued.event.room, "" );
check( "issued recipients", issued.event.recipients, [ "mira" ] );

var issued_invite = cp.parse_message_line(
 "1757520000156 test-1 :issued (invite for 0000002 sent to test-2)" );

check( "issued invite kind", issued_invite.event.issued_kind, "invite" );
check( "issued invite room", issued_invite.event.room, "0000002" );
check( "issued invite recipients", issued_invite.event.recipients, [ "test-2" ] );

var issued_many = cp.parse_message_line(
 "1757520000157 alice :issued (message sent to jun-w,mira)" );

check( "several recipients", issued_many.event.recipients, [ "jun-w", "mira" ] );

heading( "entrance room listing" );

var room = cp.parse_message_line( "0000000000001 admin #0000001 2/7 Administration" );

check( "kind", room.kind, "room" );
check( "owner", room.owner, "admin" );
check( "room number", room.room, "0000001" );
check( "unread", room.unread, 2 );
check( "total", room.total, 7 );
check( "name", room.name, "Administration" );

var spaced_room = cp.parse_message_line( "0000000000001 alice #0000002 0/3 Private (test-1 and test-2)" );

check( "name with spaces", spaced_room.name, "Private (test-1 and test-2)" );

heading( "posting restrictions" );

var open_room = cp.parse_message_line( "0000000000001 admin #0000002 3/47 Ops Room" );
var own_room = cp.parse_message_line( "0000000000001 admin #0000003 3/47! Owner Only" );
var shut_room = cp.parse_message_line( "0000000000001 admin #0000004 0/12~ Locked Room" );

check( "unrestricted", open_room.posts, "any" );
check( "owner only marker", own_room.posts, "own" );
check( "locked marker", shut_room.posts, "none" );

check( "suffix stripped from total (own)", own_room.total, 47 );
check( "suffix stripped from total (none)", shut_room.total, 12 );
check( "name still parsed past a suffix", shut_room.name, "Locked Room" );
check( "locked convenience flag", shut_room.locked, true );
check( "not locked when owner only", own_room.locked, false );

heading( "room close times" );

var closing_room = cp.parse_message_line( "1793341887001 admin #0000002 0/5@1793341887 General" );
var closing_own = cp.parse_message_line( "0000000000001 admin #0000003 3/47!@1793341887 Owner Only" );
var closing_shut = cp.parse_message_line( "0000000000001 admin #0000004 0/12~@1793341887 Locked Room" );

check( "close time read", closing_room.closes, 1793341887 );
check( "total before a close time", closing_room.total, 5 );
check( "name past a close time", closing_room.name, "General" );
check( "posts open with a close time", closing_room.posts, "any" );
check( "owner only marker before a close time", closing_own.posts, "own" );
check( "locked marker before a close time", closing_shut.posts, "none" );
check( "total before a marker and a close time", closing_own.total, 47 );
check( "no close time, none read", open_room.closes, undefined );

heading( "room message expiry" );

var expiring_room = cp.parse_message_line( "0000000000001 admin #0000002 0/5^3600 General" );
var expiring_all = cp.parse_message_line( "0000000000001 admin #0000003 3/47!@1793341887^86400 Owner Only" );
var expiring_poll = cp.parse_message_line( "0000000000001 admin #0000005 2/9?^60 Lunch vote" );

check( "expiry read", expiring_room.expiry, 3600 );
check( "total before an expiry", expiring_room.total, 5 );
check( "name past an expiry", expiring_room.name, "General" );
check( "posts open with an expiry", expiring_room.posts, "any" );
check( "expiry after a marker and a close time", [ expiring_all.expiry, expiring_all.closes, expiring_all.posts, expiring_all.total ],
 [ 86400, 1793341887, "own", 47 ] );
check( "reactions only marker before an expiry", [ expiring_poll.posts, expiring_poll.expiry ], [ "react", 60 ] );
check( "no expiry, none read", open_room.expiry, undefined );
check( "a zero expiry is none", cp.parse_message_line( "0000000000001 admin #0000002 0/5^0 General" ).expiry, undefined );

var ev_expiry = cp.parse_system_event( ":expiry set to 3600" );
check( "expiry verb", [ ev_expiry.verb, ev_expiry.detail ], [ "expiry", "set to 3600" ] );
check( "- said as how long", cp.describe_event( ev_expiry ), "set messages to expire after 1 hour" );
check( "- a day", cp.describe_event( cp.parse_system_event( ":expiry set to 86400" ) ), "set messages to expire after 1 day" );
check( "- cleared", cp.describe_event( cp.parse_system_event( ":expiry set to 0" ) ), "stopped messages expiring" );
check( "- not as expected keeps its detail", cp.describe_event( cp.parse_system_event( ":expiry soon" ) ), "expiry soon" );

check( "expiry label, none", cp.expiry_label( 0 ), "Never" );
check( "expiry label, a week", cp.expiry_label( 7 * 86400 ), "After 7 days" );
check( "expiry choices", cp.expiry_choices( 0 ).map( function( c ) { return c.seconds; } ), [ 0, 3600, 86400, 604800, 2592000 ] );
check( "- the room's own put in its place", cp.expiry_choices( 7200 ).map( function( c ) { return c.label; } ),
 [ "Never", "After 1 hour", "After 2 hours", "After 1 day", "After 7 days", "After 30 days" ] );
check( "- one of them not repeated", cp.expiry_choices( 86400 ).length, 5 );

var expiry_owned = { owner: "alice", posts: "any" };
var expiry_now = new Date( 2026, 11, 14, 12, 0, 0 );

check( "the owner may change expiry", cp.can_change_expiry( "0000005", expiry_owned, "alice", false, false, expiry_now ), true );
check( "- admin too", cp.can_change_expiry( "0000005", expiry_owned, "admin", true, false, expiry_now ), true );
check( "- not a member", cp.can_change_expiry( "0000005", expiry_owned, "bob", false, false, expiry_now ), false );
check( "- nor in a direct message made in an ordinary room", cp.can_change_expiry( "0000005", expiry_owned, "alice", false, true, expiry_now ), false );

var expiry_dm = { owner: "alice", name: "/alice/bob" };

check( "- in the node's direct message, its owner", cp.can_change_expiry( "0000006", expiry_dm, "alice", false, true, expiry_now ), true );
check( "- and the other of the two", cp.can_change_expiry( "0000006", expiry_dm, "bob", false, true, expiry_now ), true );
check( "- not admin, not one of them", cp.can_change_expiry( "0000006", expiry_dm, "admin", true, true, expiry_now ), false );
check( "- nor that once closed", cp.can_change_expiry( "0000006",
 { owner: "alice", name: "/alice/bob", closes: Math.floor( expiry_now.getTime( ) / 1000 ) - 1 }, "bob", false, true, expiry_now ), false );
check( "- General can", cp.can_change_expiry( "0000002", expiry_owned, "admin", true, false, expiry_now ), true );
check( "- nor once closed", cp.can_change_expiry( "0000005", { owner: "alice", closes: Math.floor( expiry_now.getTime( ) / 1000 ) - 1 },
 "alice", false, false, expiry_now ), false );

var expiry_at = 1797000000;

check( "expired - older than the expiry", cp.is_expired( "1796996399000", 3600, false, expiry_at ), true );
check( "- not at the very time", cp.is_expired( "1796996400000", 3600, false, expiry_at ), false );
check( "- not when pinned", cp.is_expired( "1796996399000", 3600, true, expiry_at ), false );
check( "- not without an expiry", cp.is_expired( "1796996399000", 0, false, expiry_at ), false );
check( "- not without a unique", cp.is_expired( "", 3600, false, expiry_at ), false );

// NOTE: Two said before the hour and two since, one of them pinned.
var expiry_read = [ { unique: "1796990000000" }, { unique: "1796991000000" }, { unique: "1796997000000", pinned: true }, { unique: "1796998000000" } ];

check( "expired missing - fewer read than were unread", cp.expired_missing( [ { unique: "1796998000000" } ], 2 ), true );
check( "- as many read", cp.expired_missing( expiry_read, 3 ), false );
check( "- a pinned one not counted", cp.expired_missing( expiry_read, 4 ), true );
check( "- nothing read", cp.expired_missing( [ ], 1 ), true );
check( "- nothing unread", cp.expired_missing( [ ], 0 ), false );
check( "- one said since the entrance counted stands in for none", [ cp.expired_missing( expiry_read.slice( 3 ), 1 ),
 cp.expired_missing( cp.said_by( expiry_read.slice( 3 ), 1796997500000 ), 1 ) ], [ false, true ] );
check( "said by a time - the same second in", cp.said_by( expiry_read, 1796997000000 ).length, 3 );
check( "expired unread - of the last unread, those that have expired", cp.expired_unread( expiry_read, 3, 3600, expiry_at ), [ "1796991000000" ] );
check( "- all of them unread", cp.expired_unread( expiry_read, 9, 3600, expiry_at ), [ "1796990000000", "1796991000000" ] );
check( "- none expired", cp.expired_unread( expiry_read, 2, 3600, expiry_at ), [ ] );
check( "- none unread", cp.expired_unread( expiry_read, 0, 3600, expiry_at ), [ ] );
check( "- in any order", cp.expired_unread( expiry_read.slice( ).reverse( ), 3, 3600, expiry_at ), [ "1796991000000" ] );
check( "day line - a day's", cp.day_line( "1796990000000", false, new Date( 1796990000000 ) ), "Today" );
check( "- its expired", cp.day_line( "1796990000000", true, new Date( 1796990000000 ) ), "Expired \u00B7 Today" );
check( "- no day known", cp.day_line( "", true ), "Expired" );

// NOTE: Friday 6 November 2026, 17:00 local, against a fixed "now".
var close_at = Math.floor( new Date( 2026, 10, 6, 17, 0, 0 ).getTime( ) / 1000 );

check( "no close time, no state", cp.room_close_state( undefined, new Date( 2026, 10, 6, 12, 0, 0 ) ), "" );
check( "hours before, open", cp.room_close_state( close_at, new Date( 2026, 10, 6, 12, 0, 0 ) ), "open" );
check( "the last hour, closing", cp.room_close_state( close_at, new Date( 2026, 10, 6, 16, 30, 0 ) ), "closing" );
check( "at the time, closed", cp.room_close_state( close_at, new Date( 2026, 10, 6, 17, 0, 0 ) ), "closed" );
check( "after, closed", cp.room_close_state( close_at, new Date( 2026, 10, 7, 9, 0, 0 ) ), "closed" );

check( "label today", cp.room_close_label( close_at, new Date( 2026, 10, 6, 9, 0, 0 ) ), "Closes today 17:00" );
check( "label tomorrow", cp.room_close_label( close_at, new Date( 2026, 10, 5, 9, 0, 0 ) ), "Closes tomorrow 17:00" );
check( "label within the week", cp.room_close_label( close_at, new Date( 2026, 10, 2, 9, 0, 0 ) ), "Closes Fri 17:00" );
// NOTE: Dates as yyyy-mm-dd wherever the browser is (2026-10-31) - so the whole label is checked, not its shape.
check( "label past the week gives the date", cp.room_close_label( close_at, new Date( 2026, 9, 28, 9, 0, 0 ) ), "Closes 2026-11-06 17:00" );
check( "- a year on too", cp.room_close_label( close_at, new Date( 2025, 10, 6, 9, 0, 0 ) ), "Closes 2026-11-06 17:00" );
check( "label closed", cp.room_close_label( close_at, new Date( 2026, 10, 6, 18, 0, 0 ) ), "Closed" );
check( "label none", cp.room_close_label( undefined, new Date( 2026, 10, 6, 18, 0, 0 ) ), "" );

check( "input to seconds", cp.close_time_from_input( "2026-11-06T17:00" ), close_at );
check( "empty input", cp.close_time_from_input( "" ), null );
check( "a partial input", cp.close_time_from_input( "2026-11-06" ), null );

var close_entry = { owner: "alice", posts: "any", closes: close_at };
var before_close = new Date( 2026, 10, 6, 12, 0, 0 );
var after_close = new Date( 2026, 10, 6, 18, 0, 0 );

check( "posting before the close", cp.posting_status( "0000005", close_entry, "bob", false, before_close ).can_post, true );
check( "no posting once closed", cp.posting_status( "0000005", close_entry, "bob", false, after_close ).can_post, false );
check( "not for admin either", cp.posting_status( "0000005", close_entry, "admin", true, after_close ).can_post, false );
check( "not for the owner either", cp.posting_status( "0000005", close_entry, "alice", false, after_close ).closed, true );

check( "the owner may close", cp.can_close_room( "0000005", close_entry, "alice", false, false, before_close ), true );
check( "admin may close", cp.can_close_room( "0000005", close_entry, "admin", true, false, before_close ), true );
check( "a member may not", cp.can_close_room( "0000005", close_entry, "bob", false, false, before_close ), false );
check( "not General", cp.can_close_room( "0000002", close_entry, "alice", false, false, before_close ), false );
check( "not the Admin room", cp.can_close_room( "0000001", close_entry, "admin", true, false, before_close ), false );
check( "not a direct message", cp.can_close_room( "0000005", close_entry, "alice", false, true, before_close ), false );
check( "not once closed", cp.can_close_room( "0000005", close_entry, "alice", false, false, after_close ), false );
check( "with no close time yet", cp.can_close_room( "0000005", { owner: "alice" }, "alice", false, false, before_close ), true );

// NOTE: A poll's room opened again for another (2026-12-03, "@irc_prior_<room>").
var poll_entry = { owner: "alice", posts: "react", closes: close_at };

check( "another poll - by the owner or admin, once a poll's room has closed", [
 cp.can_poll_again( "0000005", poll_entry, "alice", false, false, after_close ), cp.can_poll_again( "0000005", poll_entry, "admin", true, false, after_close ),
 cp.can_poll_again( "0000005", poll_entry, "bob", false, false, after_close ), cp.can_poll_again( "0000005", poll_entry, "alice", false, false, before_close ),
 cp.can_poll_again( "0000005", close_entry, "alice", false, false, after_close ), cp.can_poll_again( "0000005", poll_entry, "alice", false, true, after_close ) ],
 [ true, true, false, false, false, false ] );
check( "who may be invited or asked to vote - everyone known but its maker, never admin", [
 cp.invitable_names( [ { name: "admin" }, { name: "alice" }, { name: "bob" }, { name: "" }, null ], "alice" ),
 cp.invitable_names( [ { name: "alice" }, { name: "admin" } ], "admin" ), cp.invitable_names( null, "alice" ) ], [ [ "bob" ], [ "alice" ], [ ] ] );
check( "- invited with where to read from: a new room's whole, an open room's from the next message, none without one", [
 cp.invitees_option( [ "bob", "carol" ], "0" ), cp.invitees_option( [ "bob" ], "1796912218001" ), cp.invitees_option( [ "bob", "carol" ], "" ),
 cp.invitees_option( [ "bob" ] ) ], [ "0#bob,carol", "1796912218001#bob", "bob,carol", "bob" ] );
check( "- the notice of it opened again: its close set to a time already passed, not one to come", [
 cp.is_reopen_notice( "set to " + close_at, String( close_at + 40 ) + "000" ), cp.is_reopen_notice( "set to " + close_at, String( close_at - 600 ) + "001" ),
 cp.is_reopen_notice( "set to REACT", String( close_at + 40 ) + "000" ) ], [ true, false, false ] );
check( "- the newest of a room's polls takes votes; none without one", [ cp.live_poll( [ "1796275897000", "1796275952000", "1796275901002" ] ),
 cp.live_poll( [ ] ) ], [ "1796275952000", "" ] );
check( "- a vote on one before it said plainly; any other refusal as the node said it", [
 cp.reaction_refused_text( "Error: Reactions must be to messages after prior close time." ),
 cp.reaction_refused_text( "Error: This room has been closed." ) ], [ "Voting on that poll has closed.", "This room has been closed." ] );

heading( "choosing a day and time" );

check( "a value from its parts", cp.when_value( 2026, 11, 6, 17, 5 ), "2026-11-06T17:05" );
check( "- and back", cp.when_parts( "2026-11-06T17:05" ), { year: 2026, month: 11, day: 6, hour: 17, minute: 5 } );
check( "- read as the close field's was", cp.close_time_from_input( cp.when_value( 2026, 11, 6, 17, 0 ) ), close_at );
check( "not a real day or time - none", [ cp.when_parts( "2026-02-30T10:00" ), cp.when_parts( "2026-13-01T10:00" ), cp.when_parts( "2026-11-06T24:00" ),
 cp.when_parts( "2026-11-06" ), cp.when_parts( "" ) ], [ null, null, null, null, null ] );
check( "a leap year's 29 February", [ cp.when_parts( "2028-02-29T09:00" ) !== null, cp.when_parts( "2027-02-29T09:00" ) ], [ true, null ] );
check( "shown yyyy-mm-dd", [ cp.when_label( "2026-11-06T17:05" ), cp.when_label( "" ) ], [ "2026-11-06 17:05", "" ] );
check( "a month's heading", cp.when_month_label( 2026, 11 ), "November 2026" );
check( "months on and back, over a year's end", [ cp.when_add_months( 2026, 12, 1 ), cp.when_add_months( 2026, 1, -1 ), cp.when_add_months( 2026, 10, 14 ) ],
 [ { year: 2027, month: 1 }, { year: 2025, month: 12 }, { year: 2027, month: 12 } ] );

var november = cp.when_month_grid( 2026, 11 );

check( "a month as six weeks", november.length, 42 );
check( "- from the Monday on or before the 1st (a Sunday)", [ november[ 0 ].text, november[ 0 ].outside, november[ 6 ].text, november[ 6 ].outside ],
 [ "2026-10-26", true, "2026-11-01", false ] );
check( "- to the end, the next month's days outside", [ november[ 35 ].text, november[ 35 ].outside, november[ 41 ].text ],
 [ "2026-11-30", false, "2026-12-06" ] );
check( "- a month starting on a Monday starts there", cp.when_month_grid( 2027, 2 )[ 0 ].text, "2027-02-01" );
check( "weekdays from Monday", cp.c_when_weekdays.join( " " ), "Mo Tu We Th Fr Sa Su" );

check( "a day on and back, over a month's and a year's end", [ cp.when_add_days( "2026-11-30", 1 ), cp.when_add_days( "2027-01-03", -7 ) ],
 [ "2026-12-01", "2026-12-27" ] );

var when_min = "2026-10-31T14:37", when_max = "2026-11-06T17:00";

check( "a day between the limits may be chosen", cp.when_day_allowed( "2026-11-02", when_min, when_max ), true );
check( "- the first and last days too, though only part of each is", [ cp.when_day_allowed( "2026-10-31", when_min, when_max ),
 cp.when_day_allowed( "2026-11-06", when_min, when_max ) ], [ true, true ] );
check( "- not one before or after", [ cp.when_day_allowed( "2026-10-30", when_min, when_max ), cp.when_day_allowed( "2026-11-07", when_min, when_max ) ],
 [ false, false ] );
check( "- with no latest, any day from the first", cp.when_day_allowed( "2030-01-01", when_min, "" ), true );
check( "a time before the first allowed", cp.when_range_problem( "2026-10-31T14:30", when_min, when_max ), cp.c_when_before );
check( "- after the last", cp.when_range_problem( "2026-11-06T17:05", when_min, when_max ), cp.c_when_after );
check( "- between, or right on either", [ cp.when_range_problem( "2026-11-01T09:00", when_min, when_max ),
 cp.when_range_problem( when_min, when_min, when_max ), cp.when_range_problem( when_max, when_min, when_max ),
 cp.when_range_problem( "2040-01-01T00:00", "", "" ) ],
 [ "", "", "", "" ] );
check( "first offered - the next whole hour", cp.when_first_offered( new Date( 2026, 9, 31, 14, 37 ) ), "2026-10-31T15:00" );
check( "- over midnight, the next day", cp.when_first_offered( new Date( 2026, 11, 31, 23, 10 ) ), "2027-01-01T00:00" );

heading( "who may post" );

var open_entry = { owner: "alice", posts: "any" };
var own_entry = { owner: "alice", posts: "own" };
var shut_entry = { owner: "alice", posts: "none" };

check( "entrance room never accepts posts",
 cp.posting_status( "0000000", null, "alice", false ).can_post, false );
check( "reserved room refused for a standard user",
 cp.posting_status( "0000001", open_entry, "bob", false ).can_post, false );
check( "reserved room allowed for admin",
 cp.posting_status( "0000001", open_entry, "admin", true ).can_post, true );
check( "open room allows anyone",
 cp.posting_status( "0000002", open_entry, "bob", false ).can_post, true );
check( "owner-only refuses a member",
 cp.posting_status( "0000002", own_entry, "bob", false ).can_post, false );
check( "owner-only allows the owner",
 cp.posting_status( "0000002", own_entry, "alice", false ).can_post, true );
check( "owner-only allows admin",
 cp.posting_status( "0000002", own_entry, "bob", true ).can_post, true );
check( "locked refuses the owner too",
 cp.posting_status( "0000002", shut_entry, "alice", false ).can_post, false );
check( "locked is flagged as locked",
 cp.posting_status( "0000002", shut_entry, "alice", false ).locked, true );
check( "a reason is always given when refused",
 cp.posting_status( "0000002", shut_entry, "alice", false ).reason.length > 0, true );

// NOTE: Reactions only (2026-10-31: "REACT", "?" after the total) - nothing posted, and no reacting by the owner.
var react_entry = cp.parse_message_line( "1761800000000 alice #0000005 2/9?@1793341887 Lunch vote" );

check( "reactions only read from the listing - with a close after it", [ react_entry.posts, react_entry.total, react_entry.closes, react_entry.name ],
 [ "react", 9, 1793341887, "Lunch vote" ] );
check( "- a member: no posting, reacting allowed", cp.posting_status( "0000005", { owner: "alice", posts: "react" }, "bob", false ),
 { can_post: false, locked: true, react_only: true, reason: "This room takes reactions only." } );
check( "- the owner: no reacting either", cp.posting_status( "0000005", { owner: "alice", posts: "react" }, "alice", false ),
 { can_post: false, locked: true, react_only: true, no_react: true, reason: "This room takes reactions only - and not from its owner." } );
check( "- admin, not the owner, as a member", cp.posting_status( "0000005", { owner: "alice", posts: "react" }, "admin", true ).no_react, undefined );
check( "- set, said", cp.describe_event( cp.parse_system_event( ":allows set to REACT" ) ), "set who may post to reactions only" );

check( "reserved room recognised", cp.is_reserved_room( "0000001" ), true );
check( "other room is not the reserved room", cp.is_reserved_room( "0000002" ), false );

heading( "no new messages" );

var none = cp.parse_message_line( "0000000000000 (no new messages)" );

check( "kind", none.kind, "none" );
check( "unique retained", none.unique, "0000000000000" );

heading( "whole responses" );

var fetch = cp.parse_fetch_response(
 "alice+1 jun-w+2 mira+0\n"
 + "1757520000001 alice :joined\n"
 + "1757520000002 alice  hello everyone\n"
 + "1757520000123 alice*  corrected text" );

check( "members", fetch.members.length, 3 );
check( "messages", fetch.messages.length, 3 );
check( "no rooms", fetch.rooms.length, 0 );
check( "has new", fetch.has_new, true );

var entrance = cp.parse_fetch_response(
 "admin+1 alice+0\n"
 + "0000000000001 admin #0000001 2/7 Administration\n"
 + "0000000000001 alice #0000002 0/3 Project Room (draft)" );

check( "entrance rooms", entrance.rooms.length, 2 );
check( "entrance has no messages", entrance.messages.length, 0 );

var empty = cp.parse_fetch_response( "alice+1 jun-w+2\n0000000000000 (no new messages)" );

check( "quiet poll has members", empty.members.length, 2 );
check( "quiet poll has no messages", empty.messages.length, 0 );
check( "quiet poll has_new false", empty.has_new, false );

var failed = cp.parse_fetch_response( "Error: Unknown room '0000009' (or not joined)." );

check( "error detected", failed.error, "Unknown room '0000009' (or not joined)." );
check( "error yields no members", failed.members.length, 0 );

heading( "polling start point" );

check( "one past the highest unique",
 cp.next_start_point( fetch.messages ), "1757520000124" );
check( "padded to 13 digits",
 cp.next_start_point( [ { unique: "0000000000001" } ] ), "0000000000002" );
check( "empty when nothing seen", cp.next_start_point( [ ] ), "" );
check( "looking again starts from the last seen", cp.peek_start_point( "1757520000124" ), "1757520000123" );
check( "- zero padded", cp.peek_start_point( "0000000000002" ), "0000000000001" );
check( "- and from the start with nothing seen", cp.peek_start_point( "" ), "" );

check( "a keyboard over the page - it goes in what is left", cp.keyboard_fit( 740, { top: 280.4, height: 420.6, scale: 1 } ), { top: 280, height: 421 } );
check( "- none, nor for the browser's own bars", [ cp.keyboard_fit( 740, { top: 0, height: 740, scale: 1 } ),
 cp.keyboard_fit( 740, { top: 0, height: 660, scale: 1 } ), cp.keyboard_fit( 660, { top: 0, height: 740, scale: 1 } ) ], [ null, null, null ] );
check( "- nor zoomed into", cp.keyboard_fit( 740, { top: 100, height: 420, scale: 1.14 } ), null );
check( "- never above the page, as it springs back", cp.keyboard_fit( 740, { top: -12, height: 420, scale: 1 } ), { top: 0, height: 420 } );

heading( "room ordering" );

var listed = cp.derive_room_list( [
 { room: "0000004", unread: 0 },
 { room: "0000001", unread: 2 },
 { room: "0000002", unread: 0 },
 { room: "0000007", unread: 5 } ] ).map( function( r ) { return r.room; } );

check( "unread first, then by number", listed, [ "0000001", "0000007", "0000002", "0000004" ] );

heading( "room name validation" );

check( "accepts a plain name", cp.is_valid_room_name( "Ledger Ops" ), true );
check( "accepts parentheses", cp.is_valid_room_name( "Private (test-1 and test-2)" ), true );
check( "accepts an apostrophe", cp.is_valid_room_name( "Jun's Room" ), true );
check( "rejects underscores", cp.is_valid_room_name( "Name_Not_Valid" ), false );
check( "rejects too short", cp.is_valid_room_name( "Ops" ), false );
check( "rejects a leading digit", cp.is_valid_room_name( "1st Room" ), false );
check( "rejects a trailing space", cp.is_valid_room_name( "Ledger Ops " ), false );
check( "rejects a double space", cp.is_valid_room_name( "Ledger  Ops" ), false );
check( "rejects doubled ampersands", cp.is_valid_room_name( "Dev && Ops" ), false );
check( "rejects empty parentheses", cp.is_valid_room_name( "Ledger () Ops" ), false );
check( "rejects reversed parentheses", cp.is_valid_room_name( "Ledger )x( Ops" ), false );
check( "rejects two open parentheses", cp.is_valid_room_name( "Ledger ((x) Ops" ), false );

// NOTE: Which rule, in plain words (2026-11-04: only "does not satisfy the room name rules" was said).
check( "the rule a name breaks, said", [ "", "Ops", "x".repeat( 51 ), "1st Room", "Name_Not_Valid", "Ledger Ops -", "Ledger  Ops", "Dev && Ops",
 "Ledger () Ops", "Ledger )x( Ops", "Ledger ((x) Ops", "Private (test-1 and test-2)", "  Ledger Ops  " ].map( cp.room_name_problem ), [
 "Give the room a name.", "At least 5 characters.", "At most 50 characters.", "Start it with a letter.",
 "Only letters, digits, spaces and - + & ( ) ' - not \"_\".", "End it with a letter, a digit or a closing bracket.", "Only one space between words.",
 "No && or '' together.", "No empty brackets.", "One pair of brackets at most, opened before it is closed.",
 "One pair of brackets at most, opened before it is closed.", "", "" ] );
check( "the room dialog's problems by part - each mode", [ cp.room_dialog_problems( "create", "", 0 ), cp.room_dialog_problems( "create", "Ledger Ops", 0 ),
 cp.room_dialog_problems( "rename", "Ops", 0 ), cp.room_dialog_problems( "invite", "", 0 ), cp.room_dialog_problems( "dm", "", 0 ),
 cp.room_dialog_problems( "dm", "", 2 ), cp.room_dialog_problems( "dm", "", 1 ) ], [ { name: "Give the room a name.", people: "" },
 { name: "", people: "" }, { name: "At least 5 characters.", people: "" }, { name: "", people: "Choose at least one person to invite." },
 { name: "", people: "Choose who to message." }, { name: "", people: "A direct message is with one person - for more, create a room." },
 { name: "", people: "" } ] );

heading( "username validation" );

check( "accepts a simple name", cp.is_valid_username( "alice" ), true );
check( "accepts an inner hyphen", cp.is_valid_username( "test-1" ), true );
check( "rejects capitals", cp.is_valid_username( "Alice" ), false );
check( "rejects too short", cp.is_valid_username( "al" ), false );
check( "rejects too long", cp.is_valid_username( "abcdefghijklm" ), false );
check( "rejects a trailing hyphen", cp.is_valid_username( "alice-" ), false );
check( "rejects a doubled hyphen", cp.is_valid_username( "al--ice" ), false );
check( "rejects a leading digit", cp.is_valid_username( "1alice" ), false );

heading( "sender colours" );

check( "stable for a given name",
 cp.sender_colour_index( "alice" ), cp.sender_colour_index( "alice" ) );
check( "within range", ( cp.sender_colour_index( "jun-w" ) >= 1 )
 && ( cp.sender_colour_index( "jun-w" ) <= 6 ), true );

show( "alice", cp.sender_colour_index( "alice" ) );
show( "jun-w", cp.sender_colour_index( "jun-w" ) );
show( "mira", cp.sender_colour_index( "mira" ) );
show( "admin", cp.sender_colour_index( "admin" ) );

heading( "helpers" );

check( "entrance room recognised", cp.is_entrance_room( "0000000" ), true );
check( "other room not entrance", cp.is_entrance_room( "0000001" ), false );

// NOTE: The absolute value depends on the local time zone, so only the shape
// is pinned here.
check( "time shape", /^\d\d:\d\d:\d\d$/.test( cp.unique_to_time( "1757520000002" ) ), true );
check( "time of a bad unique", cp.unique_to_time( "not-a-number" ), "" );

heading( "system events" );

// NOTE: The server emits eight verbs - joined, create, invite, issued, rename, assign,
// allows and remove. Enumerating them in the view meant a new one lost its detail, so
// these pin the two that were being dropped.
var ev = cp.parse_system_event( ":allows set to own" );
check( "allows verb", ev.verb, "allows" );
check( "allows keeps its detail", ev.detail, "set to own" );

ev = cp.parse_system_event( ":assign 'admin' to 'tester-1'" );
check( "assign verb", ev.verb, "assign" );
check( "assign names the old owner", ev.from_name, "admin" );
check( "assign names the new owner", ev.to_name, "tester-1" );

// NOTE: A room's close (2026-10-31: "_:closes set to <unix>") - and as it was posted before that, an owner change to "~<unix>".
var close_notice_at = Math.floor( new Date( 2026, 10, 7, 17, 0, 0 ).getTime( ) / 1000 );

ev = cp.parse_system_event( ":closes set to " + close_notice_at );
check( "closes verb", [ ev.verb, ev.detail ], [ "closes", "set to " + close_notice_at ] );
check( "- said with the day and time", cp.describe_event( ev ), "set the room to close 2026-11-07 17:00" );
check( "- the earlier form said the same", cp.describe_event( cp.parse_system_event( ":assign '' to '~" + close_notice_at + "'" ) ),
 "set the room to close 2026-11-07 17:00" );
check( "- a real owner change is not one", cp.describe_event( cp.parse_system_event( ":assign 'admin' to 'tester-1'" ) ),
 "handed the room from 'admin' to 'tester-1'" );
check( "- a close not as expected keeps its detail", cp.describe_event( cp.parse_system_event( ":closes soon" ) ), "closes soon" );

ev = cp.parse_system_event( ":remove" );
check( "a bare verb has no detail", ev.detail, "" );
check( "a bare verb still parses", ev.verb, "remove" );

heading( "invitations already sent" );

var receipts = cp.parse_fetch_response( [
 "admin+1 tester-1+0",
 "1790259222001 admin :issued (invite for 0000005 sent to tester-1)",
 "1790259222002 admin :issued (invite for 0000005 sent to tester-2,tester-3)",
 "1790259222003 admin :issued (invite for 0000006 sent to damon)",
 "1790259222004 admin :issued (message sent to tester-1)",
 "1790259222005 admin hello" ].join( "\n" ) ).messages;

var sent = cp.invited_to_room( receipts, "0000005" );

check( "single recipient found", sent[ "tester-1" ], true );
check( "every name in a list found", ( sent[ "tester-2" ] === true ) && ( sent[ "tester-3" ] === true ), true );
check( "another room ignored", sent[ "damon" ], undefined );
check( "a private message receipt ignored", Object.keys( cp.invited_to_room( receipts, "" ) ).length, 0 );
check( "nothing for an unknown room", Object.keys( cp.invited_to_room( receipts, "0000009" ) ).length, 0 );
check( "no messages is no invitations", Object.keys( cp.invited_to_room( [ ], "0000005" ) ).length, 0 );

heading( "pending invitations" );

// NOTE: As tester-1 sees Administration - its own invitations, two of them to the same room
// (the server accepts duplicates, ISS-017), one to a room since joined, and ordinary noise.
var inbox = cp.parse_fetch_response( [
 "admin+1 tester-1+0 damon+0",
 "1790259222001 admin :invite room 0000005-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa Design Review",
 "1790259222002 damon :invite room 0000006-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb Garden (Veg)",
 "1790259222003 admin :invite room 0000005-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa Design Review 2",
 "1790259222004 admin :invite room 0000007-cccccccccccccccccccccccccccccccc Old Room",
 "1790259222005 tester-1 :joined",
 "1790259222006 admin hello everyone" ].join( "\n" ) ).messages;

var member_of = [ { room: "0000001" }, { room: "0000007" } ];

// NOTE: As the server now answers once an invitation has been declined - the original
// becomes ":ignore", with an edited marker, and the decline is posted as ":reject".
var answered = cp.parse_fetch_response( [
 "admin+1 verify-a+1",
 "1790370000001 admin* :ignore (invite for 0000002 was processed)",
 "1790370000002 verify-a :reject (invite for 0000002 was rejected)" ].join( "\n" ) ).messages;

check( "ignore names its room", [ answered[ 0 ].event.verb, answered[ 0 ].event.room, answered[ 0 ].sender ], [ "ignore", "0000002", "admin" ] );
check( "reject names its room", [ answered[ 1 ].event.verb, answered[ 1 ].event.room ], [ "reject", "0000002" ] );
check( "an answered invitation is not pending", cp.pending_invitations( answered, [ ] ).length, 0 );

var pending = cp.pending_invitations( inbox, member_of );

check( "one per room, joined rooms left out", pending.map( function( p ) { return p.room; } ), [ "0000005", "0000006" ] );
check( "newest first, latest details win", pending[ 0 ], {
 room: "0000005", token: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "Design Review 2", inviter: "admin", unique: "1790259222003" } );
check( "inviter is the sender", pending[ 1 ].inviter, "damon" );
check( "a name with brackets kept", pending[ 1 ].name, "Garden (Veg)" );
check( "joining clears it", cp.pending_invitations( inbox, member_of.concat( [ { room: "0000005" }, { room: "0000006" } ] ) ).length, 0 );
check( "no messages, none pending", cp.pending_invitations( [ ], member_of ).length, 0 );

var odd = cp.parse_fetch_response( [
 "admin+1",
 "1790259222010 admin :invite room 0000001-dddddddddddddddddddddddddddddddd Administration",
 "1790259222011 admin :invite room 0000008" ].join( "\n" ) ).messages;

check( "never the reserved room, never without a token", cp.pending_invitations( odd, [ ] ).length, 0 );

// NOTE: Real lines, 2026-09-28 - since the server's change that day it no longer rewrites an
// answered invitation as ":ignore" (ISS-028), so the original ":invite" stays beside the decline.
var declined_inbox = cp.parse_fetch_response( [
 "admin+1 verify-a+1",
 "1790595024000 verify-a :invite room 0000010-eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee Admin Declines 3602",
 "1790595028000 admin :reject (invite for 0000010 was rejected)",
 "1790595030000 tester-1 :reject (invite for 0000011 was rejected)",
 "1790595031000 verify-a :invite room 0000011-ffffffffffffffffffffffffffffffff Shared Room" ].join( "\n" ) ).messages;

check( "the rooms this user declined", cp.declined_rooms( declined_inbox, "admin" ), { "0000010": true } );
check( "someone else's decline is not this user's", cp.declined_rooms( declined_inbox, "verify-e" ), { } );
check( "a declined invitation is not pending, with no :ignore", cp.pending_invitations( declined_inbox, [ ], "admin" ).map( function( p ) { return p.room; } ), [ "0000011" ] );
check( "another's decline leaves this user's invitation", cp.pending_invitations( declined_inbox, [ ], "admin" ).some( function( p ) { return p.room === "0000011"; } ), true );
check( "without 'me', declines are not counted", cp.pending_invitations( declined_inbox, [ ] ).length, 2 );

heading( "line breaks and backslashes" );

// NOTE: As the web session sends them since 2026-10-29 - one line a message, "\\", "\n", "\r" and "\t" escaped - for messages
// sent as "one<break>two", "double\\slash" (one backslash stored), "bs then nl\<break>next", "ends with\\" and "a<tab>b".
var multi = cp.parse_fetch_response( [
 "admin+1",
 "1790426390001 admin  one\\ntwo",
 "1790426391000 admin  double\\\\slash",
 "1790426392000 admin  bs then nl\\\\\\nnext",
 "1790426393000 admin  ends with\\\\",
 "1790426394000 admin  after",
 "1790426395000 admin  a\\tb" ].join( "\n" ) ).messages;

check( "six messages, one line each", multi.length, 6 );
check( "a line break comes back as one", multi[ 0 ].text, "one\ntwo" );
check( "a stored backslash comes back single", multi[ 1 ].text, "double\\slash" );
check( "backslash then break", multi[ 2 ].text, "bs then nl\\\nnext" );
check( "an ending backslash is only that", [ multi[ 3 ].text, multi[ 4 ].text ], [ "ends with\\", "after" ] );
check( "a tab comes back as one", multi[ 5 ].text, "a\tb" );
// NOTE: The server's three-character prefixes (2026-11-05) - the kind and then " " or "X", read back to the kind alone.
check( "the prefixes - ordinary, private, a system event, a prompt read as ordinary", [ cp.parse_message_line( "1793900000000 admin   hello" ).text,
 cp.parse_message_line( "1793900000001 admin ! a note" ).text, cp.parse_message_line( "1793900000001 admin ! a note" ).private,
 cp.parse_message_line( "1793900000002 test-1 : joined" ).event.verb, cp.parse_message_line( "1793900000003 admin ? lunch?" ).text ],
 [ "hello", "a note", true, "joined", "lunch?" ] );
check( "- encrypted, public and private, as the chat seals them", [ cp.parse_message_line( "1793900000004 admin  XAb" ).text,
 cp.parse_message_line( "1793900000005 admin !XAb" ).text, cp.parse_message_line( "1793900000005 admin !XAb" ).private ], [ "X\rAb", "X\rAb", true ] );
check( "- an invitation, \"invite <room>\" now (no \"room\")", cp.parse_message_line( "1793900000006 test-1 : invite 0000003-abc Lunch" ).event,
 { verb: "invite", detail: "0000003-abc Lunch", name: "Lunch", room: "0000003", token: "abc" } );
check( "a carriage return too - in an encrypted message, its \" X\" read back to \"X\\r\" (the server's prefixes, 2026-11-05)",
 cp.parse_message_line( "1790426396000 admin  XAb\\rCd" ).text, "X\rAb\rCd" );
check( "anything else after a backslash kept as it came", cp.unescape_message_text( "a\\qb" ), "a\\qb" );

check( "sending doubles a backslash", cp.escape_message_text( "a\\b \\\\ c" ), "a\\\\b \\\\\\\\ c" );
check( "sending leaves breaks alone", cp.escape_message_text( "one\ntwo" ), "one\ntwo" );
check( "sending keeps a ';' - the server splits on it otherwise", cp.escape_message_text( "a; b;c" ), "a\\; b\\;c" );
check( "after sending, a computer keeps the focus in the message box", cp.keeps_focus_after_send( false ), true );
check( "a phone lets it go, so its keyboard goes away", cp.keeps_focus_after_send( true ), false );
check( "a round trip keeps what was typed", cp.unescape_message_text( cp.escape_message_text( "C:\\temp\\x" ) ), "C:\\temp\\x" );

// NOTE: A carriage return marks a message's kind at its start (2026-10-20) - the chat never sends one.
check( "sending turns a CR, or a CR and line feed, into a line feed", cp.escape_message_text( "one\r\ntwo\rthree\nfour" ), "one\ntwo\nthree\nfour" );
check( "- so nothing typed can start 'X\\r'", cp.message_prefix( cp.escape_message_text( "X\r1234" ) ), "" );
check( "a message's kind from its start - a letter and a CR", [ cp.message_prefix( "X\rab12" ), cp.message_prefix( "Q\rzz" ),
 cp.message_prefix( "X ab12" ), cp.message_prefix( "XY\rab" ), cp.message_prefix( "" ) ], [ "X", "Q", "", "", "" ] );

// NOTE: An encrypted message as a QR code (2026-10-30) - Base45, RFC 9285's own examples first.
var b45_text = function( s ) { return cp.base45_encode( Array.from( Buffer.from( s, "utf8" ) ) ); };
var b45_back = function( s ) { var b = cp.base45_decode( s ); return ( b === null ) ? null : Buffer.from( b ).toString( "utf8" ); };

check( "Base45 - RFC 9285's examples", [ b45_text( "AB" ), b45_text( "Hello!!" ), b45_text( "base-45" ), b45_text( "ietf!" ) ],
 [ "BB8", "%69 VD92EX0", "UJCLQE7W581", "QED8WEX0" ] );
check( "- and back", [ b45_back( "BB8" ), b45_back( "%69 VD92EX0" ), b45_back( "UJCLQE7W581" ), b45_back( "QED8WEX0" ) ],
 [ "AB", "Hello!!", "base-45", "ietf!" ] );
check( "- not Base45: a value too big (RFC's 'GGW'), a lone character, one outside its 45", [ cp.base45_decode( "GGW" ),
 cp.base45_decode( "BB8A" ), cp.base45_decode( "bb8" ) ], [ null, null, null ] );

var sealed_kept = "X\r000102030405060708090a0b0c0d0e0f\r" + "ff00ab".repeat( 4 ) + "\r" + "f0e1d2c3b4a5968778695a4b3c2d1e0f";
var sealed_qr = cp.sealed_qr_text( sealed_kept );

check( "an encrypted message as a QR code's text - 'X:', then its bytes in Base45, only QR's alphanumeric characters", [
 sealed_qr.indexOf( "X:" ) === 0, /^[0-9A-Z $%*+\-.\/:]+$/.test( sealed_qr ), sealed_qr.length ], [ true, true, 2 + ( ( 16 + 12 + 16 ) / 2 ) * 3 ] );
check( "- read back exactly as kept", cp.sealed_from_qr( sealed_qr ), sealed_kept );
check( "- nothing for what is not one", [ cp.sealed_qr_text( "hello" ), cp.sealed_qr_text( "X\rzz\r00\r00" ), cp.sealed_from_qr( "hello" ),
 cp.sealed_from_qr( "X:BB8" ), cp.sealed_from_qr( "X:bb8" ) ], [ "", "", "", "", "" ] );
check( "a code scanned in to post - the message as kept, or why not", [ cp.scanned_message( " " + sealed_qr + "\n" ),
 cp.scanned_message( "https://example.com" ), cp.scanned_message( "X:BB8" ),
 cp.scanned_message( cp.sealed_qr_text( "X\r" + "00".repeat( 16 ) + "\r" + "ab".repeat( 1200 ) + "\r" + "00".repeat( 16 ) ) ) ], [
 { sealed: sealed_kept }, { problem: "That QR code isn't an encrypted message." }, { problem: "That QR code isn't an encrypted message." },
 { problem: "That encrypted message is too long to post - at most 2200 bytes." } ] );
check( "an encrypted message said so, not shown as its ciphertext", [ cp.message_unreadable_label( "X\r9f3c" ),
 cp.message_unreadable_label( "Q\rzz" ), cp.message_unreadable_label( "hello" ) ],
 [ "Encrypted message - this chat cannot read it yet", "A message of a kind this chat cannot show yet", "" ] );
check( "- and in the plain places, the pinned line and Home", [ cp.message_plain_text( "X\r9f3c" ),
 cp.message_plain_text( "\u001b[31mred\u001b[0m words" ) ], [ "Encrypted message - this chat cannot read it yet", "red words" ] );
// NOTE: A reply starts with the time stamp of the message it answers (2026-12-31).
check( "a reply - its stamp and its words", [ cp.reply_of( ">1798684200000 yes, both" ), cp.reply_of( ">1798684200000 two\nlines" ),
 cp.reply_of( ">1798684200000" ), cp.reply_of( ">1798684200000 " ) ],
 [ { unique: "1798684200000", words: "yes, both" }, { unique: "1798684200000", words: "two\nlines" },
 { unique: "1798684200000", words: "" }, { unique: "1798684200000", words: "" } ] );
check( "- anything else isn't one", [ "> quoted", ">179868420000 short", ">17986842000001 long", ">1798684200000yes", " >1798684200000 yes",
 "yes >1798684200000 no", "", null ].map( cp.reply_of ), [ null, null, null, null, null, null, null, null ] );
check( "- as sent, read back the same", [ cp.reply_text( "1798684200000", "yes" ), cp.reply_text( "1798684200000", "" ), cp.reply_text( "", "yes" ),
 cp.reply_of( cp.reply_text( "1798684200000", ">1798684200001 nested" ) ).words ],
 [ ">1798684200000 yes", ">1798684200000", "yes", ">1798684200001 nested" ] );
check( "- words typed that would read as one, not a reply, are kept", [ cp.reply_text( "", ">9781234567897 is the ISBN" ),
 cp.reply_of( cp.reply_text( "", ">9781234567897 is the ISBN" ) ), cp.reply_text( "", "> quoted" ) ], [ "> 9781234567897 is the ISBN", null, "> quoted" ] );
check( "- one with a room key is still seen to have it", cp.room_key_in_message( ">1798684200000 0000069#" + "ab12".repeat( 8 ) ),
 { room: "0000069", key: "ab12".repeat( 8 ) } );
check( "- its stamp not in the plain places, the pinned line and Home", [ cp.message_plain_text( ">1798684200000 \u001b[31mred\u001b[0m words" ),
 cp.message_plain_text( "hello" ), cp.message_plain_text( "F\r" + "0123456789abcdef".repeat( 4 ) + ".pdf\r9\rplan.pdf\r>1798684200000 the plan" ),
 cp.message_plain_text( "F\r" + "0123456789abcdef".repeat( 4 ) + ".pdf\r9\rplan.pdf\r>1798684200000" ) ],
 [ "red words", "hello", "\uD83D\uDCCE plan.pdf - the plan", "\uD83D\uDCCE plan.pdf" ] );
check( "- nor a room key whole", cp.message_plain_text( ">1798684200000 0000069#" + "ab12".repeat( 8 ) ).indexOf( "ab12".repeat( 8 ) ), -1 );
check( "- what it shows of the other, on one line", [ cp.reply_line( "one\n\ntwo  three" ), cp.reply_line( ">1798684200000 an answer" ),
 cp.reply_line( cp.poll_text( "Lunch?", [ "Pizza", "Sushi" ] ) ), cp.reply_line( "X\r9f3c", "opened words" ), cp.reply_line( "X\r9f3c", null ),
 cp.reply_line( "X\rF\r" + "0123456789abcdef".repeat( 4 ) + "\rsalt", "9\nplan.pdf\nthe plan" ), cp.reply_line( "x".repeat( 500 ) ).length ],
 [ "one two three", "an answer", "\uD83D\uDCCA Lunch?", "opened words", "Encrypted message - this chat cannot read it yet",
 "\uD83D\uDCCE plan.pdf - the plan", 200 ] );
check( "- a call only as one", cp.reply_line( "X\r9f3c", cp.group_call_message( "0a1b2c3d", 1798684200, "maya", "start" ) ), "A call" );
check( "- a private one answered to the same people", [ cp.reply_people( "maya", true, [ ], "sam" ), 
 cp.reply_people( "sam", true, [ "maya", "tom" ], "sam" ), cp.reply_people( "sam", true, [ "" ], "sam" ),
 cp.reply_people( "maya", false, [ ], "sam" ) ], [ [ "maya" ], [ "maya", "tom" ], [ ], [ ] ] );
check( "- not a deleted one, a system line, a key's note, or one of a kind not known", [ { kind: "chat", unique: "1", text: "hi" },
 { kind: "chat", unique: "1", text: "X\r9f3c" }, { kind: "chat", unique: "1", text: "  ", deleted: true }, { kind: "system", unique: "1", text: "hi" },
 { kind: "chat", unique: "1", text: "hi", pair: "maya" }, { kind: "chat", unique: "1", text: "Q\rzz" }, null ].map( cp.can_reply ),
 [ true, true, false, false, false, false, false ] );
// NOTE: Only a message that isn't encrypted is marked (2026-10-26) - not in the entrance room, nor one of only spaces.
check( "a message not encrypted is marked, as 'irc.cin' marks one", [ cp.is_unencrypted_message( "hello", "0000069", true ),
 cp.is_unencrypted_message( "X\r9f3c", "0000069", true ), cp.is_unencrypted_message( "Q\rzz", "0000069", true ),
 cp.is_unencrypted_message( "hello", "0000000", true ), cp.is_unencrypted_message( "  \n ", "0000069", true ),
 cp.is_unencrypted_message( "hi", "0000070", true ) ], [ true, false, false, false, false, true ] );
check( "- only where it could have been encrypted - a room with no key says so once instead",
 cp.is_unencrypted_message( "hello", "0000069", false ), false );

heading( "links in messages" );

// NOTE: Each piece as "words" or "[shown -> opened]", so a check reads as the message does.
function linked( text )
{
   return cp.message_links( text ).map( function( p ) { return p.url ? "[" + p.text + " -> " + p.url + "]" : p.text; } );
}

check( "an address in words becomes a link, the words either side kept", linked( "see https://ciyam.org/docs for more" ),
 [ "see ", "[https://ciyam.org/docs -> https://ciyam.org/docs]", " for more" ] );
check( "- a message with none is one piece of words, and nothing is none", [ linked( "no links here" ), linked( "" ) ],
 [ [ "no links here" ], [ ] ] );
check( "- http too, two in one message, and one at each end", linked( "http://a.example and https://b.example/x" ),
 [ "[http://a.example -> http://a.example/]", " and ", "[https://b.example/x -> https://b.example/x]" ] );
check( "- the full stop, comma or quote after one left out", [ linked( "Go to https://ciyam.org." ), linked( "https://a.example/x, then" ),
 linked( "\"https://a.example/q?x=1\"" ) ], [ [ "Go to ", "[https://ciyam.org -> https://ciyam.org/]", "." ],
 [ "[https://a.example/x -> https://a.example/x]", ", then" ], [ "\"", "[https://a.example/q?x=1 -> https://a.example/q?x=1]", "\"" ] ] );
check( "- a closing bracket only with its opening one, as Wikipedia's are", [ linked( "(see https://a.example/x)" ),
 linked( "https://en.wikipedia.org/wiki/Bit_(unit)" ) ], [ [ "(see ", "[https://a.example/x -> https://a.example/x]", ")" ],
 [ "[https://en.wikipedia.org/wiki/Bit_(unit) -> https://en.wikipedia.org/wiki/Bit_(unit)]" ] ] );
check( "- the query and the part after a '#' are its own", linked( "https://a.example/p?q=a&b=2#top" ),
 [ "[https://a.example/p?q=a&b=2#top -> https://a.example/p?q=a&b=2#top]" ] );
check( "not 'javascript:', 'data:', 'ftp:' nor a bare 'www.' - those stay words", [ linked( "javascript:alert(1)" ),
 linked( "data:text/html,<b>x</b>" ), linked( "ftp://a.example" ), linked( "www.a.example" ) ],
 [ [ "javascript:alert(1)" ], [ "data:text/html,<b>x</b>" ], [ "ftp://a.example" ], [ "www.a.example" ] ] );
check( "- nor one inside a longer word, nor one with no host", [ linked( "xhttps://a.example" ), linked( "https:// nothing" ) ],
 [ [ "xhttps://a.example" ], [ "https:// nothing" ] ] );
check( "- nor one with a name before its host, that reads as somewhere it is not", linked( "https://bank.example@other.example/" ),
 [ "https://bank.example@other.example/" ] );
check( "a look-alike international host shown as it is opened, in its 'xn--' form", linked( "https://аpple.com/" ),
 [ "[https://xn--pple-43d.com/ -> https://xn--pple-43d.com/]" ] );
check( "- as is one with a hidden right to left mark, or a host encoded in '%'", [ linked( "https://a.example/‮fdp.exe" ),
 linked( "https://%61.example/" ) ], [ [ "[https://a.example/%E2%80%AEfdp.exe -> https://a.example/%E2%80%AEfdp.exe]" ],
 [ "[https://a.example/ -> https://a.example/]" ] ] );
check( "- a host in capitals or a path in another script shown as typed", [ linked( "HTTPS://CIYAM.org" ),
 linked( "https://de.wikipedia.org/wiki/Köln" ) ], [ [ "[HTTPS://CIYAM.org -> https://ciyam.org/]" ],
 [ "[https://de.wikipedia.org/wiki/Köln -> https://de.wikipedia.org/wiki/K%C3%B6ln]" ] ] );
check( "an address stops at a space, a line break or a '<'", linked( "https://a.example/x<y\nhttps://b.example z" ),
 [ "[https://a.example/x -> https://a.example/x]", "<y\n", "[https://b.example -> https://b.example/]", " z" ] );

heading( "message size" );

check( "letters are a byte each", cp.message_bytes( "hello" ), 5 );
check( "an accented letter is two", cp.message_bytes( "é" ), 2 );
check( "an emoji is four", cp.message_bytes( "😀" ), 4 );
check( "a line break is one", cp.message_bytes( "a\nb" ), 3 );
check( "the limit is 2200 bytes", cp.c_max_message_bytes, 2200 );
check( "under what the server takes from the longest name", cp.c_max_message_bytes <= 2233 - ( 12 - 5 ), true );

heading( "room events in plain words" );

function said( line, label ) { return cp.describe_event( cp.parse_system_event( line ), label ); }

function known( room ) { return ( room === "0000005" ) ? "Design Review (#0000005)" : "#" + room; }

check( "joined", said( ":joined" ), "joined" );
check( "left", said( ":remove" ), "left the room" );
check( "created", said( ":create 0000004-abc Design Review" ), "created Design Review (#0000004)" );
check( "invited you", said( ":invite room 0000005-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa Design Review" ), "invited you to Design Review (#0000005)" );
check( "renamed", said( ":rename 'Old' to 'New'" ), "renamed the room from 'Old' to 'New'" );
check( "handed over", said( ":assign 'admin' to 'tester-1'" ), "handed the room from 'admin' to 'tester-1'" );
check( "posting set", said( ":allows set to own" ), "set who may post to the owner only" );
check( "posting locked", said( ":allows set to none" ), "set who may post to nobody - locked" );
check( "invitation sent", said( ":issued (invite for 0000005 sent to tester-1,tester-2)", known ), "invited tester-1, tester-2 to Design Review (#0000005)" );
check( "private message sent", said( ":issued (message sent to verify-a)" ), "sent a private message to verify-a" );
check( "answered", said( ":ignore (invite for 0000005 was processed)", known ), "invited you to Design Review (#0000005) - already answered" );
check( "declined", said( ":reject (invite for 0000004 was rejected)" ), "declined the invitation to #0000004" );
check( "an unknown verb keeps its words, without the colon", said( ":frobbed the widget" ), "frobbed the widget" );

heading( "rooms shown in the rail" );

var listed = [ { room: "0000001" }, { room: "0000004" }, { room: "0000005" } ];

check( "admin sees Administration", cp.visible_rooms( listed, true ).map( function( r ) { return r.room; } ), [ "0000001", "0000004", "0000005" ] );
check( "others do not", cp.visible_rooms( listed, false ).map( function( r ) { return r.room; } ), [ "0000004", "0000005" ] );
check( "the list itself is untouched", listed.length, 3 );

heading( "time-outs" );

// NOTE: The server's own words, seen on the container 2026-09-27.
check( "a time-out is recognised", cp.is_timeout_response( "Error: Timed out waiting for web session response." ), true );
check( "another error is not one", cp.is_timeout_response( "Error: Unknown room '0000009' (or not joined)." ), false );
check( "an answer is not one", cp.is_timeout_response( "admin+1\n1790520000000 admin  hello" ), false );
check( "nothing is not one", cp.is_timeout_response( null ), false );
check( "three in a row ends the session", cp.c_max_timeouts_in_row, 3 );

var after_rows = [
   { unique: "1790520000000", sender: "admin", text: "hello" },
   { unique: "1790520005000", sender: "admin", text: "did it arrive" },
   { unique: "1790520006000", sender: "verify-a", text: "same words" } ];

check( "sent after all - newer than the start point", cp.arrived_after_timeout( after_rows, { me: "admin", text: "did it arrive", after: "1790520001000" } ), true );
check( "the same words from before the send do not count", cp.arrived_after_timeout( after_rows, { me: "admin", text: "hello", after: "1790520001000" } ), false );
check( "someone else's words do not count", cp.arrived_after_timeout( after_rows, { me: "admin", text: "same words", after: "1790520001000" } ), false );
check( "not there - not sent", cp.arrived_after_timeout( after_rows, { me: "admin", text: "never arrived", after: "1790520001000" } ), false );
check( "an edit arrived if its message now reads so", cp.arrived_after_timeout( after_rows, { me: "admin", text: "hello", edit: "1790520000000" } ), true );
check( "an edit that did not take", cp.arrived_after_timeout( after_rows, { me: "admin", text: "hello again", edit: "1790520000000" } ), false );
check( "no start point yet - anything of mine counts", cp.arrived_after_timeout( after_rows, { me: "admin", text: "did it arrive", after: "" } ), true );

heading( "read markers" );

// NOTE: A real member line with "extra=TIME", 2026-09-28.
var readers = cp.parse_members( "admin+1.1790521522001 tester-1+1.1790521522001 verify-a+0.1790520461001 verify-e+0" );

check( "the read point is kept", readers.map( function( m ) { return m.name + ":" + ( m.read || "-" ); } ), [ "admin:1790521522001", "tester-1:1790521522001", "verify-a:1790520461001", "verify-e:-" ] );
check( "the session count is still right", readers.map( function( m ) { return m.sessions; } ), [ 1, 1, 0, 0 ] );
check( "a line without it has none", cp.parse_members( "admin+1 verify-a+0" )[ 0 ].read, undefined );

// NOTE: "extra=ENTIRE" (2026-11-11) - the read point, then "#" and the room key id they last read with.
var keyed = cp.parse_members( "admin+1.1790521522001#8e06abbc tester-1+0.#8E06ABBC verify-a+0.1790520461001 verify-e+0 bad+0.1790520461001#xyz" );

check( "room key ids - after the read point, or alone, in lower case", keyed.map( function( m ) { return m.name + ":" + ( m.read || "-" )
 + ":" + ( m.key_id || "-" ); } ), [ "admin:1790521522001:8e06abbc", "tester-1:-:8e06abbc", "verify-a:1790520461001:-", "verify-e:-:-",
 "bad:1790520461001:-" ] );

var in_room = [ "1790520461000", "1790520462000", "1790521522000" ];

check( "each marker under the last message before the read point",
 cp.seen_by( in_room, readers, "admin" ), { "1790521522000": [ "tester-1" ], "1790520461000": [ "verify-a" ] } );
check( "the user's own is left out", Object.keys( cp.seen_by( in_room, readers, "tester-1" ) ).sort( ).map( function( k ) { return k + ":" + cp.seen_by( in_room, readers, "tester-1" )[ k ].join( "," ); } ), [ "1790520461000:verify-a", "1790521522000:admin" ] );
// NOTE: Since 2026-09-30 a read point is the unique of the last message read, not a later time -
// so a member who has read exactly the last message is shown under it.
check( "a read point equal to a message's unique has read that message",
 cp.seen_by( in_room, [ { name: "bob", read: "1790521522000" } ], "admin" ), { "1790521522000": [ "bob" ] } );
check( "a read point before every message shows nothing", cp.seen_by( in_room, [ { name: "x", read: "1790000000000" } ], "admin" ), { } );
check( "a run of one person's messages - in order, within five minutes", [ cp.continues_run( "amy", "1790530000000", "amy", "1790530299000" ),
 cp.continues_run( "amy", "1790530000000", "amy", "1790530301000" ), cp.continues_run( "amy", "1790530000000", "bob", "1790530001000" ),
 cp.continues_run( "amy", "1790530000000", "amy", "1790529999000" ), cp.continues_run( "", "1790530000000", "", "1790530001000" ),
 cp.continues_run( "amy", "x", "amy", "1790530001000" ) ], [ true, false, false, false, false, false ] );
check( "a run of notices as one line", [ cp.notice_run( [ "tester-1", "tester-2", "verify-a" ], "joined" ).text,
 cp.notice_run( [ "amy", "bob" ], "left the room" ).text, cp.notice_run( [ "amy" ], "joined" ).text,
 cp.notice_run( [ "a", "b", "c", "d" ], "joined" ).text, cp.notice_run( [ "a", "b", "c", "d", "e", "a" ], "joined" ).text ],
 [ "tester-1, tester-2 and verify-a joined", "amy and bob left the room", "amy joined", "a, b, c and 1 other joined", "a, b, c and 2 others joined" ] );
check( "- the names shown, and how many others", cp.notice_run( [ "a", "b", "c", "d", "e" ], "joined", 2 ), { shown: [ "a", "b" ], others: 3,
 text: "a, b and 3 others joined" } );
check( "seen by, as initials - the first three, then how many more", [ cp.seen_chips( [ "amy", "bob" ] ), cp.seen_chips( [ "a", "b", "c", "d", "e" ] ),
 cp.seen_chips( [ ] ) ], [ { shown: [ "amy", "bob" ], more: 0, label: "Seen by amy and bob" },
 { shown: [ "a", "b", "c" ], more: 2, label: "Seen by a, b, c, d and e" }, { shown: [ ], more: 0, label: "" } ] );
check( "names under one message are sorted", cp.seen_by( in_room, [ { name: "zed", read: "1790530000000" }, { name: "amy", read: "1790530000000" } ], "admin" ), { "1790521522000": [ "amy", "zed" ] } );

heading( "reading only what is new" );

var held = [ { unique: "1", sender: "admin", text: "one" }, { unique: "2", sender: "admin", text: "two" } ];

check( "new ones are added after", cp.merge_new_messages( held, [ { unique: "3", sender: "admin", text: "three" } ] ).map( function( m ) { return m.unique; } ), [ "1", "2", "3" ] );
check( "one already held is not taken twice", cp.merge_new_messages( held, [ { unique: "2", sender: "admin", text: "two" } ] ).length, 2 );
check( "same unique, different entry - both kept", cp.merge_new_messages( held, [ { unique: "2", sender: "admin", text: "(issued)" } ] ).length, 3 );
check( "nothing held yet", cp.merge_new_messages( null, [ { unique: "1", sender: "admin", text: "one" } ] ).length, 1 );
check( "nothing new", cp.merge_new_messages( held, [ ] ), held );

var fresh_lines = function( lines ) { return cp.parse_fetch_response( [ "admin+1 verify-a+1" ].concat( lines ).join( "\n" ) ).messages; };

check( "an announcement takes the cheap read", cp.needs_full_read( fresh_lines( [ "1790520000000 admin  Maintenance on Sunday" ] ) ), false );
check( "nothing came back - read it whole", cp.needs_full_read( [ ] ), true );
check( "an invitation - read it whole", cp.needs_full_read( fresh_lines( [ "1790520000001 admin :invite room 0000006-7e8dc218f33200c07e43ead73911af9a Common room" ] ) ), true );
check( "an answered one - read it whole", cp.needs_full_read( fresh_lines( [ "1790520000002 admin :ignore (invite for 0000006 was processed)" ] ) ), true );
check( "a decline - read it whole", cp.needs_full_read( fresh_lines( [ "1790520000003 verify-a :reject (invite for 0000006 was rejected)" ] ) ), true );
check( "a join - read it whole", cp.needs_full_read( fresh_lines( [ "1790520000004 tester-1 :joined" ] ) ), true );

heading( "changing who may post" );

// NOTE: Verified 2026-09-28 - "posts=own" is refused, "posts=OWN" is "[okay]".
check( "the server's value is in capitals", [ cp.posts_request_value( "any" ), cp.posts_request_value( "own" ), cp.posts_request_value( "none" ),
 cp.posts_request_value( "react" ) ], [ "ANY", "OWN", "NONE", "REACT" ] );
check( "anything else is nothing", [ cp.posts_request_value( "all" ), cp.posts_request_value( "" ), cp.posts_request_value( null ) ], [ "", "", "" ] );

var owned = { room: "0000004", owner: "verify-a", posts: "any" };

check( "the owner may change it", cp.can_change_posting( "0000004", owned, "verify-a", false ), true );
check( "admin may", cp.can_change_posting( "0000004", owned, "admin", true ), true );
check( "another member may not", cp.can_change_posting( "0000004", owned, "verify-e", false ), false );
// NOTE: Leaving (2026-10-12).
check( "a member may leave a room", cp.can_leave_room( "0000004", { room: "0000004", owner: "admin" }, "verify-a" ), true );
check( "- General too, now", cp.can_leave_room( "0000002", { room: "0000002", owner: "admin" }, "verify-a" ), true );
check( "- not one they own", cp.can_leave_room( "0000004", { room: "0000004", owner: "verify-a" }, "verify-a" ), false );
check( "- never the Admin room, nor the entrance", [ cp.can_leave_room( "0000001", { room: "0000001", owner: "admin" }, "verify-a" ),
 cp.can_leave_room( "0000000", { room: "0000000", owner: "" }, "verify-a" ) ], [ false, false ] );
check( "- not one the listing does not have yet", cp.can_leave_room( "0000004", null, "verify-a" ), false );

check( "nobody for Administration", cp.can_change_posting( "0000001", { room: "0000001", owner: "admin" }, "admin", true ), false );
check( "nobody for the entrance", cp.can_change_posting( "0000000", { room: "0000000", owner: "admin" }, "admin", true ), false );
check( "nothing known, nothing changed", cp.can_change_posting( "0000004", null, "verify-a", false ), false );

heading( "emoji" );

var catalogue = ce.emoji_catalogue( );

var every = [ ].concat.apply( [ ], catalogue.map( function( c ) { return c.items; } ) );

function chars( list ) { return list.map( function( i ) { return i.char; } ); }

check( "eight categories, none empty", [ catalogue.length, catalogue.every( function( c ) { return c.items.length > 0; } ) ], [ 8, true ] );
check( "each entry has a name", every.every( function( i ) { return i.name !== ""; } ), true );
check( "no emoji is listed twice", every.length === new Set( chars( every ) ).size, true );
check( "none is longer than 16 bytes", every.every( function( i ) { return Buffer.byteLength( i.char, "utf8" ) <= 16; } ), true );
check( "at least 500 in all", every.length >= 500, true );
check( "code points become the character", ce.emoji_from_codes( "1F600" ), "😀" );
check( "with a variation selector", ce.emoji_from_codes( "2764 FE0F" ), "❤️" );
check( "a keycap", ce.emoji_from_codes( "0031 FE0F 20E3" ), "1️⃣" );

check( "search by the start of a word", chars( ce.search_emoji( catalogue, "thumb" ) ), [ ce.emoji_from_codes( "1F44D" ), ce.emoji_from_codes( "1F44E" ) ] );
check( "every word must match", chars( ce.search_emoji( catalogue, "heart red" ) ), [ ce.emoji_from_codes( "2764 FE0F" ) ] );
check( "extra words count", chars( ce.search_emoji( catalogue, "lol" ) ).indexOf( ce.emoji_from_codes( "1F602" ) ) >= 0, true );
check( "a name match comes before a keyword match", chars( ce.search_emoji( catalogue, "sun" ) )[ 0 ], ce.emoji_from_codes( "1F31E" ) );
check( "hyphenated names split", chars( ce.search_emoji( catalogue, "eyes heart" ) ), [ ce.emoji_from_codes( "1F60D" ) ] );
check( "nothing typed, nothing found", ce.search_emoji( catalogue, "  " ), [ ] );
check( "no match", ce.search_emoji( catalogue, "xyzzy" ), [ ] );

check( "autocomplete: a colon and two letters", ce.emoji_query_at( "nice :th", 8 ), { start: 5, query: "th" } );
check( "autocomplete: at the very start", ce.emoji_query_at( ":thumbs_up", 10 ), { start: 0, query: "thumbs_up" } );
check( "autocomplete: only up to the cursor", ce.emoji_query_at( "a :thu and more", 6 ), { start: 2, query: "thu" } );
check( "autocomplete: one letter is not enough", ce.emoji_query_at( "ok :p", 5 ), null );
check( "autocomplete: not a time", ce.emoji_query_at( "at 10:30", 8 ), null );
check( "autocomplete: not a link", ce.emoji_query_at( "see http://x", 12 ), null );
check( "autocomplete: not a smiley", ce.emoji_query_at( "hi :)", 5 ), null );
check( "autocomplete: not once a space is typed", ce.emoji_query_at( "a :thumbs up", 12 ), null );
check( "autocomplete: not glued to a word", ce.emoji_query_at( "word:thu", 8 ), null );
check( "autocomplete: after a line break", ce.emoji_query_at( "one\n:tad", 8 ), { start: 4, query: "tad" } );
check( "shortcode from a name", ce.emoji_shortcode( "thumbs up" ), ":thumbs_up:" );
check( "shortcode without the punctuation", ce.emoji_shortcode( "OK hand" ), ":ok_hand:" );
check( "shortcode keeps + and -", ce.emoji_shortcode( "1st place medal" ), ":1st_place_medal:" );
check( "suggestions: _ for a space", chars( ce.suggest_emoji( catalogue, "thumbs_up" ) ), [ ce.emoji_from_codes( "1F44D" ) ] );
check( "suggestions: at most eight", ce.suggest_emoji( catalogue, "heart" ).length, 8 );
check( "suggestions: as many as asked", ce.suggest_emoji( catalogue, "heart", 3 ).length, 3 );

check( "recent: newest first", ce.push_recent_emoji( [ "a", "b" ], "c" ), [ "c", "a", "b" ] );
check( "recent: once each", ce.push_recent_emoji( [ "a", "b", "c" ], "b" ), [ "b", "a", "c" ] );
check( "recent: capped", ce.push_recent_emoji( Array.from( { length: ce.c_emoji_recent_max }, function( _, i ) { return "e" + i; } ), "new" ).length, ce.c_emoji_recent_max );
check( "recent: read back", ce.parse_recent_emoji( "[\"\\ud83d\\ude00\",\"x\"]" ), [ "😀", "x" ] );
check( "recent: damaged is empty", ce.parse_recent_emoji( "{nope" ), [ ] );
check( "recent: stray entries dropped", ce.parse_recent_emoji( "[1,\"\",\"ok\"]" ), [ "ok" ] );

heading( "private messages" );

// NOTE: Real lines from the container, 2026-09-27: admin sent one message to the room, one to
// verify-a, and one to verify-a with admin's own name in "for" to keep a copy.
var sent_side = cp.parse_fetch_response( [
   "admin+1 verify-a+0 verify-e+0",
   "1790514104000 admin  public 3493",
   "1790514104001 admin :issued (message sent to verify-a)",
   "1790514104002 admin !private-to-a-and-me 3493",
   "1790514104002 admin :issued (message sent to verify-a,admin)"
].join( "\n" ) ).messages;

var received_side = cp.parse_fetch_response( [
   "admin+1 verify-a+0 verify-e+0",
   "1790514104000 admin  public 3493",
   "1790514104001 admin !private-to-a 3493",
   "1790514104002 admin !private-to-a-and-me 3493"
].join( "\n" ) ).messages;

check( "a public message is not private", [ received_side[ 0 ].private, received_side[ 0 ].text ], [ false, "public 3493" ] );
check( "a private one is, without its marker", [ received_side[ 1 ].private, received_side[ 1 ].text ], [ true, "private-to-a 3493" ] );
check( "the sender's copy and its receipt become one", sent_side.map( function( m ) { return m.kind + ( m.private ? "!" : "" ); } ), [ "chat", "system", "chat!" ] );
check( "the copy carries who it went to, less the sender", sent_side[ 2 ].recipients, [ "verify-a" ] );
check( "a receipt with no copy stays a notice", sent_side[ 1 ].event.recipients, [ "verify-a" ] );
// NOTE: Real, 2026-09-28 - verify-a sent a public message and edited it; the server now marks
// every edit with "!" (ISS-026). Fixed on 2026-09-28 - an edit keeps the original's
// prefix, so "!" on an edit is true again. Real lines after that fix:
var edited_public = cp.parse_message_line( "1790594242000 admin*  pub edited 1161" );
var edited_private = cp.parse_message_line( "1790594243000 admin* !priv edited 1161" );

check( "an edited public message is public", [ edited_public.edited, edited_public.private, edited_public.text ], [ true, false, "pub edited 1161" ] );
check( "the message box's faint words", [ cp.composer_faint( [ ], "Lounge", true ), cp.composer_faint( [ ], "Lounge", false ),
 cp.composer_faint( [ "maya", "nic" ], "Lounge", false ) ], [ "Message Lounge, or Alt-M to record", "Message Lounge", "Private message to maya, nic" ] );
// NOTE: The fourth a Mac's, the fifth a Russian keyboard's, and the last three a French keyboard's comma, a French Mac's, and AltGr.
check( "the key that records", [ [ "m", "KeyM" ], [ "M", "KeyM" ], [ "m", "Semicolon" ], [ "\u00b5", "KeyM" ], [ "\u044c", "KeyM" ], [ "r", "KeyR" ],
 [ ",", "KeyM" ], [ "\u221e", "KeyM" ], [ "m", "KeyM", true ] ].map( function( k )
 {
    return cp.is_voice_key( { altKey: true, key: k[ 0 ], code: k[ 1 ], ctrlKey: !!k[ 2 ], metaKey: false, shiftKey: false, repeat: false } );
 } ), [ true, true, true, true, true, false, false, false, false ] );
check( "- not without Alt, nor held down", [ cp.is_voice_key( { altKey: false, key: "m", code: "KeyM" } ),
 cp.is_voice_key( { altKey: true, key: "m", code: "KeyM", repeat: true } ) ], [ false, false ] );
check( "the message box, to everyone", cp.composer_mode( [ ], false, false ), { is_private: false, label: "", send: "Send", send_short: "Send" } );
check( "the message box, to named people", cp.composer_mode( [ "verify-a" ], false, false ), { is_private: true, label: "Private to", send: "Send privately", send_short: "Send" } );
check( "the message box, editing a public message", cp.composer_mode( [ ], true, false ), { is_private: false, label: "", send: "Save edit", send_short: "Save edit" } );
check( "the message box, editing a private one", cp.composer_mode( [ ], true, true ), { is_private: true, label: "Editing a private message", send: "Save edit", send_short: "Save edit" } );
check( "an edit decides, whoever is picked", cp.composer_mode( [ "verify-a" ], true, false ).is_private, false );
check( "a public message is edited as for=<unique>", cp.edit_for_value( "1790594242000", false ), "1790594242000" );
check( "a private one as for=!<unique>", cp.edit_for_value( "1790594243000", true ), "!1790594243000" );
check( "an edited private message stays private", [ edited_private.edited, edited_private.private, edited_private.text ], [ true, true, "priv edited 1161" ] );
check( "an edited one in the old form is unchanged", cp.parse_message_line( "1790520461000 verify-a*  edit probe" ).text, "edit probe" );
check( "a message starting ! in the old format is not private", cp.parse_message_line( "1790514104000 admin  !not private" ).private, false );
check( "and keeps its !", cp.parse_message_line( "1790514104000 admin  !not private" ).text, "!not private" );

check( "label on a received one", cp.private_label( received_side[ 1 ] ), { text: "Private to you", title: "Private - sent to you, not to the whole room" } );
check( "label on a sent copy", cp.private_label( sent_side[ 2 ] ), { text: "Private to verify-a", title: "Private - only you and verify-a can see this" } );
check( "the sender is added to for", cp.with_sender( [ "verify-a" ], "admin" ), [ "verify-a", "admin" ] );
check( "only once", cp.with_sender( [ "verify-a", "admin" ], "admin" ), [ "verify-a", "admin" ] );
check( "not when unknown", cp.with_sender( [ "verify-a" ], "" ), [ "verify-a" ] );

heading( "announcements" );

// NOTE: As the background read of Administration returns them to a standard account.
var admin_room = cp.parse_fetch_response( [
   "admin+1 verify-e+1",
   "1790435700000 admin  Announcement",
   "1790435793000 admin  Announcement 2\\nWelcome to the new chat!",
   "1790436690000 tester-1 :joined",
   "1790436716001 admin :invite room 0000006-7e8dc218f33200c07e43ead73911af9a Common room",
   "1790436800000 tester-1  not from admin",
   "1790436900000 admin*  Edited announcement"
].join( "\n" ) ).messages;

function ids( list ) { return list.map( function( m ) { return m.unique; } ); }

check( "admin's messages, newest first", ids( cp.pending_announcements( admin_room, [ ] ) ), [ "1790436900000", "1790435793000", "1790435700000" ] );
check( "a multi-line one keeps its lines", cp.pending_announcements( admin_room, [ ] )[ 1 ].text, "Announcement 2\nWelcome to the new chat!" );
check( "an edited one is still admin's", cp.pending_announcements( admin_room, [ ] )[ 0 ].text, "Edited announcement" );
check( "dismissed ones are left out", ids( cp.pending_announcements( admin_room, [ "1790435793000" ] ) ), [ "1790436900000", "1790435700000" ] );
check( "nothing read, nothing shown", cp.pending_announcements( null, null ), [ ] );
check( "admin's note to one person (a room key's) is not an announcement",
 cp.pending_announcements( [ cp.parse_message_line( "1794283798000 _admin_bob_ ! Xsealed" ) ], [ ] ), [ ] );

var five = [ "e", "d", "c", "b", "a" ].map( function( u ) { return { unique: u }; } );

function uniques( list ) { return list.map( function( m ) { return m.unique; } ); }

check( "a stack of five shows the newest two", [ uniques( cp.announcement_stack( five, false ).shown ), cp.announcement_stack( five, false ).more ], [ [ "e", "d" ], 3 ] );
check( "expanded, all of them", [ cp.announcement_stack( five, true ).shown.length, cp.announcement_stack( five, true ).more ], [ 5, 0 ] );
check( "two or fewer are never held back", [ cp.announcement_stack( five.slice( 0, 2 ), false ).more, cp.announcement_stack( [ ], false ).shown.length ], [ 0, 0 ] );
check( "three is collapsed", cp.announcement_stack( five.slice( 0, 3 ), false ).more, 1 );

check( "preview audience: everyone", cp.announcement_audience( [ ], "admin" ), "Everyone sees this at the top of every room until they dismiss it" );
check( "preview audience: named people", cp.announcement_audience( [ "verify-a", "tester-1" ], "admin" ), "Only verify-a, tester-1 will see this, marked as to them" );
check( "preview audience: admin's own copy left out", cp.announcement_audience( [ "verify-a", "admin" ], "admin" ), "Only verify-a will see this, marked as to them" );

check( "dismissed list read back", cp.parse_dismissed( "[\"1790435700000\",\"1790435793000\"]" ), [ "1790435700000", "1790435793000" ] );
check( "a damaged value is nothing dismissed", cp.parse_dismissed( "{oops" ), [ ] );
check( "nothing stored is nothing dismissed", cp.parse_dismissed( null ), [ ] );
check( "stray entries are dropped", cp.parse_dismissed( "[\"123\",42,\"x\"]" ), [ "123" ] );
check( "dismissing adds the id once", cp.add_dismissed( [ "1", "2" ], "2" ), [ "1", "2" ] );
check( "and keeps the newest", cp.add_dismissed( Array.from( { length: cp.c_max_dismissed }, function( _, i ) { return String( i ); } ), "new" ).slice( -2 ), [ String( cp.c_max_dismissed - 1 ), "new" ] );
check( "the list stays capped", cp.add_dismissed( Array.from( { length: cp.c_max_dismissed }, function( _, i ) { return String( i ); } ), "new" ).length, cp.c_max_dismissed );

heading( "unread while the rail is out of sight" );

var waiting = [ { room: "0000001", unread: 4 }, { room: "0000004", unread: 2 }, { room: "0000005", unread: 3 }, { room: "0000006", unread: 0 } ];
var invited = [ { room: "0000009" } ];

check( "the open room is not counted", cp.unread_elsewhere( waiting, [ ], "0000004", false ), 3 );
check( "each invitation counts one", cp.unread_elsewhere( waiting, invited, "0000004", false ), 4 );
check( "Administration counts for admin only", cp.unread_elsewhere( waiting, invited, "0000004", true ), 8 );
check( "nothing open counts every room", cp.unread_elsewhere( waiting, [ ], "", false ), 5 );
check( "no rooms, no count", cp.unread_elsewhere( null, null, "", false ), 0 );
check( "badge for none", cp.badge_text( 0 ), "" );
check( "badge for some", cp.badge_text( 7 ), "7" );
check( "badge capped", cp.badge_text( 140 ), "99+" );
check( "a page's title - with what waits", cp.page_title( "CIYAM Chat", 3 ), "(3) CIYAM Chat" );
check( "a page's title - nothing waiting, the title alone", cp.page_title( "CIYAM Chat", 0 ), "CIYAM Chat" );
check( "a page's title - capped as the badge is", cp.page_title( "CIYAM Home", 250 ), "(99+) CIYAM Home" );

heading( "signing in - what it is doing" );

// NOTE: 2026-10-25 - the password is hardened before it is sent, and a refusal tried once more the other way after a gap,
// so the sign in says what it is doing rather than seem stuck.
check( "securing the password - how far, for the bar", [ cp.sign_in_progress( "securing", 0 ), cp.sign_in_progress( "securing", 0.456 ),
 cp.sign_in_progress( "securing", 2 ) ], [ { text: "Securing your password… 0%", fraction: 0 }, { text: "Securing your password… 46%", fraction: 0.456 },
 { text: "Securing your password… 100%", fraction: 1 } ] );
check( "- with the sign in's Remember choice: the password kept, the PIN only, nothing", [ cp.sign_in_progress( "securing", 0.5, "full" ).text,
 cp.sign_in_progress( "securing", 0.5, "access" ).text, cp.sign_in_progress( "securing", 0.5, "none" ).text ], [
 "Securing your password… 50% - only this once on this device", "Securing your password… 50% - remembering the password skips this next time",
 "Securing your password… 50% - remembering the password skips this next time" ] );
check( "- waiting to try the other way, counted down; updating; and otherwise contacting", [ cp.sign_in_progress( "waiting", 3 ).text,
 cp.sign_in_progress( "waiting", 1 ).text, cp.sign_in_progress( "updating" ).text, cp.sign_in_progress( null ).text,
 cp.sign_in_progress( "waiting", 3 ).fraction ], [ "Checking it another way in 3 seconds…", "Checking it another way in 1 second…",
 "Updating how your password is kept…", "Contacting the server…", null ] );

heading( "password strength" );

// NOTE: The same scores "test_bip39.html" gives - length times a multiplier for variety.
function rated( p ) { return cp.password_strength( p ).text; }

check( "empty says nothing", cp.password_strength( "" ), { level: -1, text: "" } );
check( "under seven is unsatisfactory", cp.password_strength( "abc12!" ), { level: 0, text: "Unsatisfactory" } );
check( "seven digits is weak", rated( "1234567" ), "Weak" );
check( "twelve lower case is moderate", rated( "abcdefghijkl" ), "Moderate" );
check( "digits and lower, eight long, is moderate", rated( "abcd1234" ), "Moderate" );
check( "three kinds with digits, ten long, is strong", rated( "Abcdefg123" ), "Strong" );
check( "all four kinds, twelve long, is very strong", rated( "Abcdef12!@#x" ), "Very Strong" );
check( "boundary: 7 x 7 = 49 is strong", rated( "Ab1!xyz" ), "Strong" );

// NOTE: With "zxcvbn.min.js" read in (2026-10-23) - rated by the guesses it would take, banded every hundredfold from
// 10^8, zxcvbn's warning after; the account's own PIN and name counted as easily guessed. Read in here as a page would.
global.zxcvbn = require( "./zxcvbn.min.js" );

check( "by guesses - the predictable refused, however many kinds of character", [ rated( "Password1!" ), rated( "P@ssw0rd123" ),
 rated( "qwertyuiop" ), rated( "Summer2024!" ) ], [ "Too easy to guess - this is similar to a commonly used password",
 "Too easy to guess - this is similar to a commonly used password", "Too easy to guess - this is a top-100 common password",
 "Too easy to guess - this is similar to a commonly used password" ] );
check( "- and the rest by how many", [ rated( "new-pass-2" ), rated( "correct-horse-1" ), rated( "granite-orchid-42" ),
 rated( "taxi-act-describe-attitude-focus" ), cp.password_strength( "Password1!" ).level, cp.password_strength( "new-pass-2" ).level ],
 [ "Weak", "Moderate", "Strong", "Very Strong", 0, 1 ] );
check( "- the account's own PIN or name in it counts for little", [ cp.password_strength( "verify-a-20401" ).level,
 cp.password_strength( "verify-a-20401", [ "20401", "verify-a" ] ).level < cp.password_strength( "verify-a-20401" ).level ], [ 2, true ] );
check( "- under seven still unsatisfactory, before it is asked", cp.password_strength( "abc12!" ), { level: 0, text: "Unsatisfactory" } );

check( "- why one cannot be saved: too short, or too easy to guess", [ cp.password_refusal( cp.password_strength( "abc12!" ) ),
 cp.password_refusal( cp.password_strength( "Password1!" ) ) ], [ "Choose a password of at least 7 characters.",
 "That password is too easy to guess - choose a longer one, or Suggest one." ] );

delete global.zxcvbn;

check( "- not read in: the rules as before", rated( "Password1!" ), "Strong" );

// NOTE: A passphrase offered (2026-10-23) - five of the 2048 BIP39 words, eleven bits each of a random 16-bit value.
var word_list = Array.from( { length: 2048 }, function( v, i ) { return "w" + i; } );

check( "a suggested passphrase - five words, eleven bits each", [ cp.suggested_passphrase( word_list, [ 0, 2047, 2048, 65535, 1234 ] ),
 cp.suggested_passphrase( word_list, [ 1, 2, 3 ], 3 ), cp.suggested_passphrase( [ "too", "few" ], [ 0, 1, 2, 3, 4 ] ) ],
 [ "w0-w2047-w0-w2047-w1234", "w1-w2-w3", "" ] );

heading( "user initial" );

check( "first letter, upper case", cp.user_initial( "verify-a" ), "V" );
check( "admin", cp.user_initial( "admin" ), "A" );
check( "a PIN", cp.user_initial( "20401" ), "2" );
check( "nothing", cp.user_initial( "" ), "?" );

heading( "direct messages" );

check( "named from the sorted people", cp.dm_room_name( [ "verify-a", "admin" ] ), "Private (admin + verify-a)" );
check( "the same whoever starts it", cp.dm_room_name( [ "admin", "verify-a" ] ), cp.dm_room_name( [ "verify-a", "admin" ] ) );
check( "a group", cp.dm_room_name( [ "carol", "admin", "bob" ] ), "Private (admin + bob + carol)" );
check( "names cleaned and not repeated", cp.dm_room_name( [ " Bob ", "bob", "admin" ] ), "Private (admin + bob)" );
check( "a valid room name", cp.is_valid_room_name( cp.dm_room_name( [ "twelve-chars", "another-name" ] ) ), true );
check( "three short names still fit", cp.dm_room_name( [ "amy", "bob", "cat" ] ), "Private (amy + bob + cat)" );
// NOTE: A group whose names will not fit is not a direct message - a name made from a hash could
// not be checked, and anyone could make one (found by review, 2026-10-01).
var big = cp.dm_room_name( [ "twelve-chars", "another-name", "third-person", "fourth-one" ] );
check( "too many names to fit: no conversation name", big, "" );
check( "read back: the people", cp.parse_dm_name( "Private (admin + verify-a)" ), { people: [ "admin", "verify-a" ], count: 2, server: false } );
check( "read back: the first form still", cp.parse_dm_name( "DM admin + verify-a" ), { people: [ "admin", "verify-a" ], count: 2, server: false } );
check( "a hashed name is not a conversation", [ cp.is_dm_name( "Private (group of 4 0a1b2c3d)" ), cp.is_dm_name( "DM 0a1b2c3d (4)" ) ], [ false, false ] );
check( "one conversation whichever form it is named in", cp.dm_key( "DM admin + verify-a" ), cp.dm_key( "Private (verify-a + admin)" ) );
check( "an ordinary room has no key", cp.dm_key( "Private (test-1 and test-2)" ), null );
check( "not a direct message: an ordinary room", cp.is_dm_name( "Ledger Ops" ), false );
check( "not a direct message: one person", cp.is_dm_name( "DM admin" ), false );
check( "not a direct message: a room called Private with other words", cp.is_dm_name( "Private (Planning)" ), false );
check( "not a direct message: not usernames", cp.is_dm_name( "DM Planning + Review" ), false );
check( "shown as the other person", cp.dm_title( "Private (admin + verify-a)", "admin" ), "verify-a" );
check( "shown as the others", cp.dm_title( "DM admin + bob + carol", "bob" ), "admin, carol" );
check( "an ordinary room keeps its name", cp.dm_title( "Ledger Ops", "admin" ), "Ledger Ops" );
var dm_rooms = [
 { room: "0000009", name: "DM admin + bob", owner: "bob" },
 { room: "0000004", name: "DM admin + bob", owner: "admin" },
 { room: "0000003", name: "DM admin + bob", owner: "carol" },
 { room: "0000005", name: "DM admin + carol", owner: "admin" },
 { room: "0000006", name: "Ledger Ops", owner: "admin" } ];
check( "finds the conversation - the lowest numbered of two", cp.find_dm_room( dm_rooms, [ "bob", "admin" ] ).room, "0000004" );
check( "not one owned by someone it does not name", cp.find_dm_room( dm_rooms, [ "bob", "admin" ] ).room !== "0000003", true );
check( "none yet", cp.find_dm_room( dm_rooms, [ "admin", "dave" ] ), null );
check( "found by its people, in the new form too",
 cp.find_dm_room( dm_rooms.concat( [ { room: "0000007", name: "Private (admin + dave)", owner: "dave" } ] ), [ "dave", "admin" ] ).room, "0000007" );
check( "too big a group finds nothing - not an ordinary room either",
 cp.find_dm_room( dm_rooms, [ "twelve-chars", "another-name", "third-person", "admin" ] ), null );

// NOTE: The New message list marks what already exists - it does not hide anyone, since the same
// list picks the people for a group conversation (2026-09-30: people already in one showed).
var dm_invites = [ { room: "0000011", name: "Private (admin + erin)", inviter: "erin" },
 { room: "0000012", name: "Private (admin + fay)", inviter: "carol" } ];
check( "a conversation open", cp.dm_existing( [ "bob" ], "admin", dm_rooms, dm_invites, [ ] ), { kind: "open", room: "0000004" } );
check( "one started here, not joined yet", cp.dm_existing( [ "bob" ], "admin", dm_rooms, dm_invites, [ "0000004" ] ), { kind: "waiting", room: "0000004" } );
check( "their request", cp.dm_existing( [ "erin" ], "admin", dm_rooms, dm_invites, [ ] ), { kind: "request", room: "0000011" } );
check( "not a request from someone it does not name", cp.dm_existing( [ "fay" ], "admin", dm_rooms, dm_invites, [ ] ), { kind: "", room: "" } );
check( "nothing yet", cp.dm_existing( [ "dave" ], "admin", dm_rooms, dm_invites, [ ] ), { kind: "", room: "" } );
check( "a group is its own conversation", cp.dm_existing( [ "bob", "carol" ], "admin", dm_rooms, dm_invites, [ ] ), { kind: "", room: "" } );
var dm_lines = [ "1790000000000 admin :create 0000004-abc DM admin + bob + carol", "1790000000001 bob :joined" ]
 .map( cp.parse_message_line );
check( "waiting for whoever has not joined", cp.dm_waiting_for( dm_lines, [ "bob", "carol" ] ), [ "carol" ] );
check( "nobody left to wait for",
 cp.dm_waiting_for( dm_lines.concat( [ cp.parse_message_line( "1790000000002 carol :joined" ) ] ), [ "bob", "carol" ] ), [ ] );
check( "a member has joined, though their :joined is gone from the queue",
 cp.dm_waiting_for( [ ], [ "bob", "carol" ], cp.parse_members( "admin+1 carol+0" ) ), [ "bob" ] );

// NOTE: Real lines, 2026-10-05 ("dm_decline_probe.js") - verify-a's reserved room, after starting a
// conversation with verify-e, who declined it. Then a group of admin's, and someone else's receipt.
var outcome_lines = cp.parse_fetch_response( [
 "admin+0 verify-a+1 verify-e+0",
 "1791201084000 verify-a :issued (invite for 0000003 sent to verify-e)",
 "1791204165000 verify-e :reject (invite for 0000003 was rejected)",
 "1791204166000 admin :issued (invite for 0000005 sent to bob,carol)",
 "1791204167000 carol :reject (invite for 0000005 was rejected)",
 "1791204168000 dave :reject (invite for 0000005 was rejected)",
 "1791204169000 admin :issued (invite for 0000005 sent to bob)",
 "1791204170000 admin :issued (message sent to verify-a)" ].join( "\n" ) ).messages;

check( "whom each conversation was for, and who declined", cp.dm_invite_outcomes( outcome_lines, "verify-a" ),
 { "0000003": { invited: [ "verify-e" ], declined: [ "verify-e" ] } } );
check( "a group's, each name once - a decline only from someone invited", cp.dm_invite_outcomes( outcome_lines, "admin" ),
 { "0000005": { invited: [ "bob", "carol" ], declined: [ "carol" ] } } );
check( "nothing for someone who started none", cp.dm_invite_outcomes( outcome_lines, "verify-e" ), { } );

check( "someone who joined, then left, is not waited for",
 cp.dm_waiting_for( [ cp.parse_message_line( "1790000000003 carol :remove" ) ], [ "bob", "carol" ] ), [ "bob" ] );

check( "a decline: still waiting for the rest, held kept", cp.dm_after_declines( [ "bob", "carol" ], { invited: [ "bob", "carol" ], declined: [ "carol" ] } ),
 { waiting: [ "bob" ], held: "keep" } );
check( "the last to answer declines, the other joined: held sent", cp.dm_after_declines( [ "carol" ], { invited: [ "bob", "carol" ], declined: [ "carol" ] } ),
 { waiting: [ ], held: "send" } );
check( "everyone declined: held dropped", cp.dm_after_declines( [ "verify-e" ], { invited: [ "verify-e" ], declined: [ "verify-e" ] } ),
 { waiting: [ ], held: "drop" } );
check( "nobody declined: nothing changes", cp.dm_after_declines( [ "bob" ], { invited: [ "bob" ], declined: [ ] } ), { waiting: [ "bob" ], held: "keep" } );

// NOTE: A room's name is its owner's to choose - "DM admin + bob" owned by carol is her room,
// not a conversation between admin and bob (found by review, 2026-09-30).
check( "trusted when the owner is named", cp.dm_trusted( "DM admin + bob", "bob" ), true );
check( "not when someone else owns it", cp.dm_trusted( "DM admin + bob", "carol" ), false );
check( "an owner not known yet is trusted until it is", cp.dm_trusted( "DM admin + bob", "" ), true );
check( "an ordinary room is never a direct message", cp.dm_trusted( "Ledger Ops", "admin" ), false );
check( "a member the name leaves out", cp.dm_outsiders( "DM admin + bob", [ "admin", "bob", "carol" ] ), [ "carol" ] );
check( "nobody left out", cp.dm_outsiders( "DM admin + bob", [ "admin", "bob" ] ), [ ] );
check( "names listed", [ cp.name_list( [ "bob" ] ), cp.name_list( [ "bob", "carol" ] ), cp.name_list( [ "bob", "carol", "dave" ] ) ],
 [ "bob", "bob and carol", "bob, carol and dave" ] );
check( "a request from one person", cp.dm_request_text( "admin", "DM admin + bob", "bob" ), "admin wants to message you." );
check( "a request for a group", cp.dm_request_text( "admin", "DM admin + bob + carol", "bob" ),
 "admin wants to start a conversation with you and carol." );
check( "a request, by display names", [ cp.dm_request_text( "admin", "DM admin + bob + carol", "bob", { admin: "Ann", carol: "Cara" } ),
 cp.dm_request_text( "carol", "DM carol + bob", "bob", { carol: "Cara" } ) ],
 [ "Ann wants to start a conversation with you and Cara.", "Cara wants to message you." ] );

heading( "direct messages on the server" );

// NOTE: The server's direct messages - made as ".<user>", named "/<a>/<b>" by the server, two people
// only (2026-10-02, "." since 2026-10-05). Checked on the container with "dm_server_probe.js".
check( "the server's name read", cp.parse_dm_name( "/admin/verify-a" ), { people: [ "admin", "verify-a" ], count: 2, server: true } );
check( "one person twice is not a conversation", cp.parse_dm_name( "/admin/admin" ), null );
check( "nor three, nor a name that is not a username", [ cp.parse_dm_name( "/a1b/bob/carol" ), cp.parse_dm_name( "/admin/Bob" ), cp.parse_dm_name( "/admin" ) ],
 [ null, null, null ] );
check( "shown as the other person", cp.dm_title( "/admin/verify-a", "verify-a" ), "admin" );
check( "trusted as it is - the server built it", [ cp.dm_trusted( "/admin/verify-a", "admin" ), cp.dm_trusted( "/admin/verify-a", "carol" ) ], [ true, true ] );
check( "the same conversation as the prototype's, by its people", cp.dm_key( "/admin/verify-a" ), cp.dm_key( "Private (admin + verify-a)" ) );

// NOTE: Encrypted direct messages (2026-10-25) - only in one the server named, as the console has them.
check( "the other person in a direct message, to encrypt to", [ cp.dm_other_person( "/test-1/verify-a", "test-1" ),
 cp.dm_other_person( "/test-1/verify-a", "verify-a" ), cp.dm_other_person( "/test-1/verify-a", "admin" ),
 cp.dm_other_person( "Private (test-1 + verify-a)", "test-1" ), cp.dm_other_person( "General", "test-1" ) ], [ "verify-a", "test-1", "", "", "" ] );
check( "- what the line under it says", [ cp.dm_encryption_note( "verify-a", true, true ), cp.dm_encryption_note( "verify-a", true, false ),
 cp.dm_encryption_note( "verify-a", false, false ), cp.dm_encryption_note( "verify-a", null, false ), cp.dm_encryption_note( "", true, true ),
 cp.dm_encryption_note( "verify-a", "unread", false ) ],
 [ "encrypted", "not encrypted - add verify-a's contact code to Contacts on My account", "not encrypted - set up your keys on My account", "", "",
 "not encrypted - your keys could not be read just now; reload to try again" ] );
check( "- a group's, with a room key or without", [ cp.group_encryption_note( true, true ), cp.group_encryption_note( true, false ),
 cp.group_encryption_note( false, false ), cp.group_encryption_note( null, true ), cp.group_encryption_note( "unread", false ) ],
 [ "encrypted with the room key", "not encrypted - encrypt it in Chat Details", "not encrypted - set up your keys on My account", "",
 "not encrypted - your keys could not be read just now; reload to try again" ] );
// NOTE: The way to My account offered in the conversation (2026-11-05) - only for what My account would put right.
check( "what would encrypt it - your keys set up", cp.encryption_action( cp.dm_encryption_note( "verify-a", false, false ) ),
 { label: "Set up your keys", section: "keys", text: "Messages here aren't encrypted until your keys are set up on this device." } );
check( "- their contact code added", cp.encryption_action( cp.dm_encryption_note( "verify-a", true, false ) ),
 { label: "Add verify-a's contact code", section: "contacts", text: "Messages with verify-a aren't encrypted until you have added each other's"
 + " contact code." } );
check( "- a group's, your keys set up", cp.encryption_action( cp.group_encryption_note( false, false ) ).section, "keys" );
check( "- nothing to offer: encrypted, a room key to make, keys unread, or not yet known", [ cp.dm_encryption_note( "verify-a", true, true ),
 cp.group_encryption_note( true, false ), cp.dm_encryption_note( "verify-a", "unread", false ), "" ].map( cp.encryption_action ), [ null, null, null, null ] );
// NOTE: The badge at the right of the bar and the row in the details (2026-11-02) - a label and a sentence from the note.
check( "the encryption badge - none while the keys are read, or where it cannot be encrypted", cp.encryption_badge( "", [ "verify-a" ], "dm", false ),
 null );
check( "- encrypted, and who can read it", [ cp.encryption_badge( "encrypted", [ "verify-a" ], "dm", false ),
 cp.encryption_badge( "encrypted with the room key", [ ], "room", true ) ],
 [ { locked: true, label: "Encrypted", detail: "Only you and verify-a can read it." },
 { locked: true, label: "Encrypted", detail: "Only those with the room key can read it." } ] );
check( "- not encrypted, and what would encrypt it", [
 cp.encryption_badge( "not encrypted - add verify-a's contact code to Contacts on My account", [ "verify-a" ], "dm" ).detail,
 cp.encryption_badge( "not encrypted - set up your keys on My account", [ ], "room", false ).detail,
 cp.encryption_badge( "not encrypted - your keys could not be read just now; reload to try again", [ ], "room", false ).detail ],
 [ "Add verify-a's contact code to encrypt it.", "Set up your keys to encrypt it.", "Your keys couldn't be read - reload to try again." ] );
check( "- a room with no key: for its owner, for anyone else, and a group's direct message - only its owner can make one", [
 cp.encryption_badge( "not encrypted - encrypt it in Chat Details", [ ], "room", true ),
 cp.encryption_badge( "not encrypted - encrypt it in Chat Details", [ ], "room", false ).detail,
 cp.encryption_badge( "not encrypted - encrypt it in Chat Details", [ "a", "b" ], "group", false ).detail,
 cp.encryption_badge( "not encrypted - encrypt it in Chat Details", [ "a", "b" ], "group", true ).detail ],
 [ { locked: false, label: "Not encrypted", detail: "Make a room key from the ⋮ menu to encrypt it." },
 "For the room key, you and the owner need each other's contact codes.",
 "For the room key, you and the owner need each other's contact codes.", "Make a room key from the ⋮ menu to encrypt it." ] );
check( "- a member: where the owner's key comes from, and what it needs (2026-11-02)", [
 cp.encryption_badge( "not encrypted - encrypt it in Chat Details", [ ], "room", false, "damon", true ).detail,
 cp.encryption_badge( "not encrypted - encrypt it in Chat Details", [ ], "room", false, "damon", false ).detail ],
 [ "The room key comes from damon once they have your contact code.", "For the room key, you and damon need each other's contact codes." ] );
check( "the owner's room key in their direct message - the newest for the room, from them", cp.owner_room_key( [
 { sender: "damon", text: "0000124#" + "a".repeat( 32 ) + " for the room" }, { sender: "tester-1", text: "0000124#" + "b".repeat( 32 ) },
 { sender: "damon", text: "0000099#" + "c".repeat( 32 ) }, { sender: "damon", text: "0000124#" + "d".repeat( 32 ) }, { sender: "damon", text: "hello" } ],
 "damon", "0000124", [ ] ), "d".repeat( 32 ) );
check( "- none from the owner, or none for the room", [ cp.owner_room_key( [ { sender: "tester-1", text: "0000124#" + "b".repeat( 32 ) } ],
 "damon", "0000124", [ ] ), cp.owner_room_key( [ { sender: "damon", text: "0000099#" + "c".repeat( 32 ) } ], "damon", "0000124", [ ] ),
 cp.owner_room_key( [ ], "damon", "0000124" ) ], [ "", "", "" ] );
check( "- not one this person removed", cp.owner_room_key( [ { sender: "damon", text: "0000124#" + "d".repeat( 32 ) } ], "damon", "0000124",
 [ "0000124#" + "d".repeat( 32 ) ] ), "" );
check( "- nor one removed, known by its mark (the chat keeps only marks)", [ cp.owner_room_key( [ { sender: "damon",
 text: "0000124#" + "d".repeat( 32 ) } ], "damon", "0000124", [ "m:0000124#" + "d".repeat( 32 ) ], function( s ) { return "m:" + s; } ),
 cp.owner_room_key( [ { sender: "damon", text: "0000124#" + "d".repeat( 32 ) } ], "damon", "0000124", [ "0000124#" + "d".repeat( 32 ) ],
 function( s ) { return "m:" + s; } ) ], [ "", "d".repeat( 32 ) ] );

// NOTE: A member's receipt for the key, and what the owner's chat does with it (2026-11-05).
check( "a room key's receipt - written and read back", cp.room_key_receipt( cp.room_key_receipt_text( "0000124", "0a1b2c3d" ) ),
 { room: "0000124", mark: "0a1b2c3d" } );
check( "- as the member sees it", cp.room_key_receipt_text( "0000124", "0a1b2c3d" ), "Room key for #0000124 added (0a1b2c3d)." );
check( "- not a receipt: words around it, or a key", [ cp.room_key_receipt( "Room key for #0000124 added (0a1b2c3d). thanks" ),
 cp.room_key_receipt( "0000124#" + "a".repeat( 32 ) ), cp.room_key_receipt( "" ) ], [ null, null, null ] );
var delivered = [ { sender: "damon", text: "0000124#" + "a".repeat( 32 ), unique: "u1" }, { sender: "damon", text: "hello", unique: "u2" },
 { sender: "damon", text: "0000124#" + "d".repeat( 32 ), unique: "u3" }, { sender: "damon", text: "0000099#" + "c".repeat( 32 ), unique: "u4" },
 { sender: "tester-1", text: "Room key for #0000124 added (0d0d0d0d).", unique: "u5" } ];
check( "the owner's key received - its receipt there, the message carrying that key to delete, not one with another key or room",
 cp.owner_key_delivery( delivered, "damon", "tester-1", "0000124", "d".repeat( 32 ), "0d0d0d0d" ), { state: "received", remove: [ "u3" ] } );
check( "- a receipt for another key: this one sent, waiting to be added", cp.owner_key_delivery( delivered, "damon", "tester-1", "0000124",
 "d".repeat( 32 ), "99999999" ), { state: "sent", remove: [ ] } );
check( "- a new key since: to send", cp.owner_key_delivery( delivered, "damon", "tester-1", "0000124", "e".repeat( 32 ), "0e0e0e0e" ),
 { state: "send", remove: [ ] } );
check( "- a receipt only from the member, not from the owner", cp.owner_key_delivery( [ { sender: "damon", text: "Room key for #0000124"
 + " added (0d0d0d0d).", unique: "u1" } ], "damon", "tester-1", "0000124", "d".repeat( 32 ), "0d0d0d0d" ), { state: "send", remove: [ ] } );

// NOTE: A member with the key already, passed it again (2026-11-07: after a restore from scratch).
check( "a member with the key passed it again - a receipt due", cp.member_receipt_due( delivered.slice( 0, 4 ), "damon", "tester-1",
 "0000124", "d".repeat( 32 ), "0d0d0d0d" ), true );
check( "- not once their receipt for it is there, nor for a note with another key, nor from anyone but the owner", [
 cp.member_receipt_due( delivered, "damon", "tester-1", "0000124", "d".repeat( 32 ), "0d0d0d0d" ),
 cp.member_receipt_due( delivered, "damon", "tester-1", "0000124", "e".repeat( 32 ), "0e0e0e0e" ),
 cp.member_receipt_due( delivered.slice( 0, 4 ), "maya", "tester-1", "0000124", "d".repeat( 32 ), "0d0d0d0d" ) ], [ false, false, false ] );
check( "a member's state with the room key, for the owner", [ "has", "passed", "needs_codes", "failed", "older", "none", "other" ]
 .map( cp.member_key_state_text ), [ "has the key", "passed the key - not yet accepted", "needs each other's contact codes",
 "the key could not be passed - opening the room tries again", "has an older key", "doesn't have the key now", "" ] );
// NOTE: Room key ids (2026-11-11) - what a member's says to the owner, and when this browser's is told to the node.
check( "a member's room key id - the room's now, another, none, or not known", [ cp.member_key_by_id( "8e06abbc", "8e06abbc" ),
 cp.member_key_by_id( "0d0d0d0d", "8e06abbc" ), cp.member_key_by_id( "00000000", "8e06abbc" ), cp.member_key_by_id( undefined, "8e06abbc" ),
 cp.member_key_by_id( "8e06abbc", "" ) ], [ "has", "older", "none", "", "" ] );
check( "- this browser's told only when the member line does not show it; having none, said only over one it had",
 [ cp.key_id_to_tell( { name: "me", key_id: "8e06abbc" }, "8e06abbc" ), cp.key_id_to_tell( { name: "me", key_id: "0d0d0d0d" }, "8e06abbc" ),
 cp.key_id_to_tell( { name: "me" }, "8e06abbc" ), cp.key_id_to_tell( null, "8e06abbc" ), cp.key_id_to_tell( { name: "me" }, "" ),
 cp.key_id_to_tell( { name: "me", key_id: "8e06abbc" }, "" ), cp.key_id_to_tell( { name: "me", key_id: "00000000" }, "" ) ],
 [ "", "8e06abbc", "8e06abbc", "8e06abbc", "", "00000000", "" ] );
// NOTE: Contact codes exchanged in the chat (2026-11-08) - sent another way, theirs pasted.
check( "exchanging contact codes with someone - neither, theirs here, theirs just added", [ cp.contact_exchange_text( "damon", false, false ),
 cp.contact_exchange_text( "damon", true, false ), cp.contact_exchange_text( "damon", false, true ) ], [
 "You and damon each need the other's contact code to read what is encrypted between you. Send yours another way you trust - Signal,"
 + " email or a call - or show it to them to scan. Then paste theirs here.",
 "You have damon's contact code - they need yours. Send yours another way you trust - Signal, email or a call - or show it to them to scan.",
 "damon is added. Once they have added yours too, room keys pass between you by themselves." ] );
check( "- the owner told as someone joins without it", cp.owner_codes_needed_text( [ { person: "tester-1", room_name: "Lunch" } ] ),
 "To pass tester-1 the key to Lunch, exchange contact codes with them - from Room key in Lunch." );
check( "- several, found together at a sign in, said in one", cp.owner_codes_needed_text( [ { person: "tester-1", room_name: "Lunch" },
 { person: "tester-2", room_name: "Lunch" }, { person: "tester-1", room_name: "Quiz" } ] ),
 "To pass them room keys, exchange contact codes with tester-1 (Lunch, Quiz), tester-2 (Lunch) - from Room key in each room." );
check( "the owner's plain note to a member without their contact code", cp.keyless_note_text( "damon" ),
 "This room is encrypted with a room key - exchange contact codes with damon to be given it." );
check( "over a member's message box without the key - accept it, or exchange codes first", [ cp.member_keyless_text( "damon", true ),
 cp.member_keyless_text( "damon", false ) ], [ "This room is encrypted. Accept the room key from damon to read it and post here.",
 "This room is encrypted. To get its key, you and damon need each other's contact codes." ] );
check( "under the owner's room in the rail - members without the key, as last found", [ cp.owner_keyless_text( { a: "has", b: "passed" } ),
 cp.owner_keyless_text( { a: "needs_codes", b: "passed" } ), cp.owner_keyless_text( { a: "has" } ), cp.owner_keyless_text( undefined ) ],
 [ "1 member without the room key", "2 members without the room key", "", "" ] );
check( "a key note in words - never the key - to its sender and to its member", [ cp.key_note_text( "0000124#" + "d".repeat( 32 ), "damon",
 "damon", "tester-1" ), cp.key_note_text( "0000124#" + "d".repeat( 32 ), "damon", "tester-1", "" ) ],
 [ "The room key, passed to tester-1", "The room key for this room, from damon" ] );
check( "- its receipt, both ways; any other message not one", [ cp.key_note_text( "Room key for #0000124 added (0d0d0d0d).", "tester-1",
 "tester-1", "damon" ), cp.key_note_text( "Room key for #0000124 added (0d0d0d0d).", "tester-1", "damon", "" ),
 cp.key_note_text( "hello", "damon", "damon", "tester-1" ) ], [ "Room key added - damon has been told", "tester-1 has added the room key", "" ] );
check( "- received, its key message already deleted: nothing left to delete", cp.owner_key_delivery( delivered.slice( 4 ), "damon", "tester-1",
 "0000124", "d".repeat( 32 ), "0d0d0d0d" ), { state: "received", remove: [ ] } );
check( "- a room key sent to each other person once", cp.room_key_recipients( [ "tester-2", "damon", "Tester-1", "tester-2", "" ], "damon" ),
 [ "tester-1", "tester-2" ] );
check( "- and what came of it", [ cp.room_key_sent_text( [ { name: "tester-1", how: "sent" }, { name: "tester-2", how: "held" } ] ),
 cp.room_key_sent_text( [ { name: "a", how: "no_key" }, { name: "b", how: "no_key" }, { name: "c", how: "request" }, { name: "d", how: "failed" } ] ),
 cp.room_key_sent_text( [ ] ) ],
 [ "Sent to tester-1. Sent to tester-2 once they accept your direct message.",
 "Not sent to a and b - exchange contact codes with each first, from Room key. Not sent to c - accept their direct message first."
 + " Could not send it to d - try again.",
 "No one else is in it yet - each you invite is sent it." ] );
check( "- a message too long to encrypt: over 1,000 bytes", [ cp.sealed_too_long( "a".repeat( 1000 ) ), cp.sealed_too_long( "a".repeat( 1001 ) ),
 cp.sealed_too_long( "ä".repeat( 500 ) ), cp.sealed_too_long( "ä".repeat( 501 ) ) ], [ false, true, false, true ] );

// NOTE: Room keys (2026-10-25) - "<room>#<32 hex digits>" as "irc.cin"'s "k" makes them.
var room_key = "0123456789abcdef0123456789abcdef";
check( "a room key - for a room, not the entrance or reserved ones, nor a direct message", [ cp.can_have_room_key( "0000004", "General" ),
 cp.can_have_room_key( "0000000", "Entrance" ), cp.can_have_room_key( "0000001", "Admin" ), cp.can_have_room_key( "0000016", "/admin/verify-a" ),
 cp.can_have_room_key( "", "General" ), cp.can_have_room_key( "4", "General" ) ], [ true, false, false, false, false, false ] );
check( "- shown as the console shows it", cp.room_key_text( "0000004", room_key ), "0000004#" + room_key );
check( "- given as the console shows it, or alone, spaces and case aside", [ cp.parse_room_key( " 0000004#" + room_key.toUpperCase( ) + "\n", "0000004" ),
 cp.parse_room_key( room_key.slice( 0, 16 ) + " " + room_key.slice( 16 ), "0000004" ) ],
 [ { key: room_key, problem: "" }, { key: room_key, problem: "" } ] );
check( "- another room's, or not 32 hex digits, refused and said", [ cp.parse_room_key( "0000005#" + room_key, "0000004" ).problem,
 cp.parse_room_key( room_key.slice( 1 ), "0000004" ).problem, cp.parse_room_key( "0000004#" + room_key + "0", "0000004" ).problem,
 cp.parse_room_key( "", "0000004" ).problem ], [ "That key is for room #0000005, not this one (#0000004).",
 "A room key is 0000004# followed by 32 or 64 letters and digits (0-9, a-f) - copy all of it.",
 "A room key is 0000004# followed by 32 or 64 letters and digits (0-9, a-f) - copy all of it.",
 "A room key is 0000004# followed by 32 or 64 letters and digits (0-9, a-f) - copy all of it." ] );
check( "- a message that starts with one, as shared in a direct message - words after it too (2026-10-26)", [
 cp.room_key_in_message( " 0000004#" + room_key + " " ), cp.room_key_in_message( "0000004#" + room_key + " for General - welcome!" ),
 cp.room_key_in_message( "the key: 0000004#" + room_key ), cp.room_key_in_message( "0000004#" + room_key.toUpperCase( ) ),
 cp.room_key_in_message( "0000004#" + room_key + "0" ), cp.room_key_in_message( "0000004#" + room_key + "-x" ) ],
 [ { room: "0000004", key: room_key }, { room: "0000004", key: room_key }, null, { room: "0000004", key: room_key }, null,
 { room: "0000004", key: room_key } ] );
// NOTE: The console takes a key of any length - one key had 64 hex digits (2026-10-26).
check( "- 64 hex digits taken too", [ cp.room_key_in_message( "0000004#" + room_key + room_key ),
 cp.parse_room_key( "0000004#" + room_key + room_key, "0000004" ) ], [ { room: "0000004", key: room_key + room_key },
 { key: room_key + room_key, problem: "" } ] );
check( "- the whole message pasted, words after the key", cp.parse_room_key( "0000004#" + room_key + " for General", "0000004" ),
 { key: room_key, problem: "" } );
// NOTE: Not left on the screen for anyone looking over a shoulder (2026-10-27).
check( "- shown cut short in a message: its room, the first and last four digits, the words after it", [
 cp.room_key_masked( " 0000004#" + room_key.toUpperCase( ) + " for General" ), cp.room_key_masked( "0000004#" + room_key + room_key ),
 cp.room_key_masked( "the key: 0000004#" + room_key ), cp.room_key_masked( "" ) ],
 [ "0000004#0123…cdef for General", "0000004#0123…cdef", "the key: 0000004#" + room_key, "" ] );

// NOTE: The people picker (2026-10-27) - a search, and Enter with one person left choosing them.
check( "picker: a search shows names holding it, in any case, and nothing typed shows everyone", [ cp.picker_matches( "Verify-A", " ver" ),
 cp.picker_matches( "tester-1", "-1" ), cp.picker_matches( "admin", "ian" ), cp.picker_matches( "ian", "" ), cp.picker_matches( "ian", "   " ) ],
 [ true, true, false, true, true ] );
check( "- Enter with one person shown chooses them; with none, two, or one who cannot be chosen, no one", [
 cp.picker_enter_choice( [ { name: "verify-a", available: true } ] ), cp.picker_enter_choice( [ ] ), cp.picker_enter_choice( null ),
 cp.picker_enter_choice( [ { name: "verify-a" }, { name: "verify-b" } ] ), cp.picker_enter_choice( [ { name: "kai", available: false } ] ) ],
 [ "verify-a", "", "", "", "" ] );
check( "- the count above the list", [ cp.picker_count_text( 0, 24 ), cp.picker_count_text( 0, 1 ), cp.picker_count_text( 2, 24 ) ],
 [ "24 people", "1 person", "2 chosen of 24" ] );
check( "found in the rail", cp.find_dm_room( [ { room: "0000016", name: "/admin/verify-a", owner: "admin" } ], [ "verify-a", "admin" ] ).room, "0000016" );
check( "their request found", cp.dm_existing( [ "verify-a" ], "admin", [ ], [ { room: "0000016", name: "/admin/verify-a", inviter: "verify-a" } ], [ ] ),
 { kind: "request", room: "0000016" } );
check( "a request to message you", cp.dm_request_text( "admin", "/admin/verify-a", "verify-a" ), "admin wants to message you." );

check( "two people start one as .<the other>", cp.dm_create_text( [ "verify-a", "admin" ], "admin" ), ".verify-a" );
check( "whoever starts it", cp.dm_create_text( [ "verify-a", "admin" ], "verify-a" ), ".admin" );
check( "a group keeps the prototype's room", cp.dm_create_text( [ "carol", "admin", "bob" ], "admin" ), "Private (admin + bob + carol)" );
check( "too big a group, nothing", cp.dm_create_text( [ "twelve-chars", "another-name", "third-person", "admin" ], "admin" ), "" );

check( "never signed in", cp.dm_create_problem( "Error: User 'tester-1' is not known.", [ "tester-1" ] ),
 "tester-1 has not signed in yet, so cannot be messaged." );
check( "already have one", cp.dm_create_problem( "Error: Room '/admin/verify-a' already exists.", [ "verify-a" ] ),
 "You already have a conversation with verify-a - if it is not in the rail, look for their request, or it may have been declined." );
check( "a group's name taken by another room", cp.dm_create_problem( "Error: Room 'Private (a1b + bob + carol)' already exists.", [ "bob", "carol" ] )
 .indexOf( "someone else already has a room called" ) > 0, true );
check( "anything else as it came", cp.dm_create_problem( "Error: Something else.", [ "bob" ] ), "Something else." );

// NOTE: 2026-10-05 - no private rooms for admin, or with admin.
check( "two people may", cp.dm_allowed( "bob", "carol" ), true );
check( "not with admin", cp.dm_allowed( "bob", "admin" ), false );
check( "nor admin with anyone", [ cp.dm_allowed( "admin", "bob" ), cp.dm_allowed( "admin" ) ], [ false, false ] );
check( "nor with yourself", cp.dm_allowed( "bob", "bob" ), false );
check( "anyone else may message someone", cp.dm_allowed( "bob" ), true );
check( "the server's room names the other person, to make and invite at once", cp.dm_create_options( ".carol", [ "carol" ] ), "for=carol;text=.carol" );
check( "a group's room takes its people in the one request", cp.dm_create_options( "Private (amy + bob + cat)", [ "bob", "cat" ] ),
 "for=bob,cat;text=Private (amy + bob + cat)" );
check( "the server's words for admin, as they come", cp.dm_create_problem( "Error: Private rooms are not permitted with the administrator.", [ "admin" ] ),
 "Private rooms are not permitted with the administrator." );

heading( "sign in errors" );

check( "a missing connect status, in plain words", cp.sign_in_error_text( "invalid or missing connect status" ),
 "The server's answer to signing in was not what was expected. Please try again." );
check( "a session the node could not start, said so - not called a lock (ISS-056)",
 cp.sign_in_error_text( "Error: Was unable to start a web session with access token '10301'." ),
 "The node couldn't start a session just now - wait a moment, then try again." );
check( "a session not started, known", [ cp.is_no_session_error( "Error: Was unable to start a web session with access token '1'." ),
 cp.is_no_session_error( "Error: Invalid password." ) ], [ true, false ] );
check( "any other error as it is, less its 'Error:'", cp.sign_in_error_text( "Error: Web session is currently busy (try again shortly)." ),
 "Web session is currently busy (try again shortly)." );
check( "a blocked browser, said so (ISS-053) - not taken as a node set up again", [ cp.sign_in_error_text( "Error: This device is no longer available." ),
 cp.is_blocked_device_error( "Error: Invalid device identity 'abc'." ) ],
 [ "This device has been blocked from signing in as this account, from My account on one of its devices.", false ] );
check( "nothing", cp.sign_in_error_text( "" ), "" );
check( "a wrong password on a locked node - the node's own words, as on any other (ISS-056)",
 cp.sign_in_error_text( "Error: Invalid password." ), "Invalid password." );
check( "recovering onto a node not set up, refused - someone else setting it up, not the words", [
 cp.recovery_error_text( "Error: System is currently locked for administration.", true ),
 cp.recovery_error_text( "Error: System is currently locked for administration.", false ) ],
 [ "Someone else is setting this node up just now - if it isn't you, disconnect it from the network. Otherwise try again in a"
  + " few minutes.", "The node did not accept those words - check each one, and that they are in order." ] );
check( "recovering a locked node - the sign in's words, back to the sign in", [ cp.recovery_texts( false ).heading,
 cp.recovery_texts( false ).back, cp.recovery_texts( false ).caution ], [ "Recover this node", "Back to sign in", "" ] );
check( "recovering onto a node not set up - its own words, the caution, back to setting up", [ cp.recovery_texts( true ).heading,
 cp.recovery_texts( true ).back, /Check them against your paper/.test( cp.recovery_texts( true ).caution ),
 /restored from its backups/.test( cp.recovery_texts( true ).done_note ) ], [ "Recover a node from its twelve words", "Back", true, true ] );
check( "the chat not turned on", [ cp.irc_unavailable( "Error: IRC usage is not currently available." ), cp.irc_unavailable( "Error: Other." ),
 cp.irc_unavailable( null ) ], [ true, false, false ] );

heading( "session handover fields" );

// NOTE: Receivers of the handover test for ":" then "-" then "=", so a field carrying "-"
// turned the credentials message into an owner message and it was dropped - ISS-016. The
// api.ciyam.org test accounts are all "test-N", so every one of them hit it.
var enc = cp.encode_channel_field( "tester-1" );

check( "hyphen is encoded", enc.indexOf( "-" ), -1 );
check( "colon is encoded", cp.encode_channel_field( "a:b" ).indexOf( ":" ), -1 );
check( "equals is encoded", cp.encode_channel_field( "a=b" ).indexOf( "=" ), -1 );
check( "comma is encoded", cp.encode_channel_field( "a,b" ).indexOf( "," ), -1 );
check( "plain name unchanged", cp.encode_channel_field( "admin" ), "admin" );
check( "round trip", cp.decode_channel_field( enc ), "tester-1" );
check( "empty encodes empty", cp.encode_channel_field( "" ), "" );
check( "malformed decodes empty", cp.decode_channel_field( "%E0%A4%A" ), "" );

heading( "saved account list" );

// NOTE: "cws.access" is shared with "test_web_session.html", so a malformed value breaks
// the harness as well. It hit exactly that - an emptied list stored as "" came back as
// one blank account, and the next PIN appended to it giving ",11111".
check( "no key yet", cp.parse_access_list( null ).length, 0 );
check( "empty string is no accounts", cp.parse_access_list( "" ).length, 0 );
check( "a single account", cp.parse_access_list( "11111" ).join( "," ), "11111" );

check( "leading blank dropped", cp.parse_access_list( ",11111" ).join( "," ), "11111" );
check( "trailing blank dropped", cp.parse_access_list( "11111," ).join( "," ), "11111" );
check( "interior blank dropped", cp.parse_access_list( "11111,,22222" ).join( "," ), "11111,22222" );
check( "surrounding space trimmed", cp.parse_access_list( " 11111 , 22222 " ).join( "," ), "11111,22222" );
check( "duplicates collapsed", cp.parse_access_list( "11111,11111" ).join( "," ), "11111" );

// NOTE: null means "remove the key" - storing "" is what caused the blank entry.
check( "emptied list removes the key", cp.format_access_list( [ ] ), null );
check( "list of blanks removes the key", cp.format_access_list( [ "" ] ), null );
check( "one account formats", cp.format_access_list( [ "11111" ] ), "11111" );
check( "accounts are sorted", cp.format_access_list( [ "22222", "11111" ] ), "11111,22222" );

// NOTE: Reading a corrupted value repairs it, so an already broken browser heals on the
// next write rather than needing the user to clear storage by hand.
check( "round trip repairs corruption",
 cp.format_access_list( cp.parse_access_list( ",11111" ) ), "11111" );

heading( "a tab for each page" );

check( "no tab of that name - the browser made an empty one: load it", cp.choose_tab_action( true, "", "abc" ), "load" );
check( "a tab on this session: switch to it, no reload", cp.choose_tab_action( false, "abc", "abc" ), "focus" );
check( "a tab signed in as someone else: leave it, open another", cp.choose_tab_action( false, "xyz", "abc" ), "new" );
check( "a tab signed out: leave it, open another", cp.choose_tab_action( false, "", "abc" ), "new" );
check( "neither signed in: still another - nothing to share", cp.choose_tab_action( false, "", "" ), "new" );

heading( "an address once a link has ended" );

check( "source goes, the section stays", cp.address_without_source( "http://localhost:13031/account.html?source=1790900000000#mine" ),
 "/account.html#mine" );
check( "other parameters stay", cp.address_without_source( "http://h/console.html?embedded=1&source=5" ), "/console.html?embedded=1" );
check( "an address with no source is left as it is", cp.address_without_source( "http://h/chat.html" ), "/chat.html" );

heading( "a linked tab opens on the same room" );

check( "the room goes in the address", cp.linked_tab_address( "http://h/chat.html", "1790900000000", "0000004" ),
 "http://h/chat.html?source=1790900000000#room=0000004" );
check( "a room already asked for is replaced", cp.linked_tab_address( "http://h/chat.html?source=1#room=0000002", "2", "0000005" ),
 "http://h/chat.html?source=2#room=0000005" );
check( "no room open, no room asked for", cp.linked_tab_address( "http://h/chat.html#room=0000002", "3", "" ), "http://h/chat.html?source=3" );
check( "the room asked for", cp.room_from_hash( "#room=0000004" ), "0000004" );
check( "a call answered from another page - its room and who", JSON.stringify( [ cp.answer_take( cp.answer_note( "0000004", "maya", 1000 ), 1000 ),
 cp.answer_take( cp.answer_note( "0000004", "maya", 1000 ), 31000 ), cp.answer_take( cp.answer_note( "0000004", "maya", 1000 ), 31001 ),
 cp.answer_take( cp.answer_note( "12", "maya", 1000 ), 1000 ), cp.answer_take( cp.answer_note( "0000004", "", 1000 ), 1000 ),
 cp.answer_take( "#answer=0000004", 1000 ), cp.answer_take( null, 1000 ), cp.answer_take( "{\"room\":\"0000004\"}", 1000 ) ] ),
 JSON.stringify( [ { room: "0000004", username: "maya" }, { room: "0000004", username: "maya" }, null, null, null, null, null, null ] ) );
check( "an answer for the call's own tab says so, any other not", JSON.stringify( [ cp.answer_take( cp.answer_note( "0000004", "maya", 1000, true ), 1000 ),
 cp.answer_take( cp.answer_note( "0000004", "maya", 1000, false ), 1000 ) ] ),
 JSON.stringify( [ { room: "0000004", username: "maya", own_tab: true }, { room: "0000004", username: "maya" } ] ) );
check( "where a call opens - in the page unless chosen otherwise", [ cp.call_in_choice( null ), cp.call_in_choice( "tab" ), cp.call_in_choice( "here" ),
 cp.call_in_choice( "window" ) ], [ "here", "tab", "here", "here" ] );
check( "the call's own tab titled by who it is with, or its room", [ cp.call_page_title( "Maya", false ), cp.call_page_title( "Plans", true ),
 cp.call_page_title( "", false ) ], [ "Call with Maya", "Call in Plans", "CIYAM Call" ] );
check( "a whole read made one that leaves the room unread, any other left", [ cp.unread_options( "from=0" ), cp.unread_options( "from=@0" ),
 cp.unread_options( "from=@1765000000123" ), cp.unread_options( "" ) ], [ "from=1", "from=@1", "from=@1765000000123", "" ] );

const since_rows = [ [ "1765000000001", false, true ], [ "1765000000002", false, true ], [ "1765000000003", false, false ], [ "1765000000004", false, true ] ]
 .map( row => ( { unique: row[ 0 ], own: row[ 1 ], shown: row[ 2 ] } ) );

check( "messages since one seen - others' alone, not those not shown", [ cp.messages_since( since_rows, "" ), cp.messages_since( since_rows, "1765000000001" ),
 cp.messages_since( since_rows, "1765000000004" ), cp.messages_since( [ ], "" ) ], [ 3, 2, 0, 0 ] );
check( "- and only those after this person's own last", cp.messages_since( since_rows.concat( [ { unique: "1765000000005", own: true, shown: true },
 { unique: "1765000000006", own: false, shown: true } ] ), "1765000000001" ), 1 );

const seen_next = ( unique, read, room, rows, in_front, whole ) =>
 cp.tray_seen_next( { room: "0000004", unique: unique, read: read }, room, rows, in_front, whole );
const seen_as = ( room, unique, read ) => ( { room: room, unique: unique, read: read } );

check( "a room opened - nothing counted until it is read, then all there is is seen", [ seen_next( "1765000000001", true, "0000005", [ ], false, false ),
 seen_next( "", false, "0000004", since_rows, false, true ), seen_next( "", false, "0000004", [ ], false, true ) ],
 [ seen_as( "0000005", "", false ), seen_as( "0000004", "1765000000004", true ), seen_as( "0000004", "", true ) ] );
check( "- seen to its end while in front, and no further out of sight, nor when read afresh",
 [ seen_next( "1765000000001", true, "0000004", since_rows, true, false ),
 seen_next( "1765000000001", true, "0000004", since_rows, false, false ), seen_next( "1765000000001", true, "0000004", since_rows, false, true ) ],
 [ seen_as( "0000004", "1765000000004", true ), seen_as( "0000004", "1765000000001", true ), seen_as( "0000004", "1765000000001", true ) ] );
check( "- chosen again, its list emptied until it is read: what was seen kept", seen_next( "1765000000004", true, "0000004", [ ], true, false ),
 seen_as( "0000004", "1765000000004", true ) );

check( "a call to be made in its own tab - taken as noted, not too late nor from anything else", JSON.stringify( [
 cp.call_start_take( cp.call_start_note( { room: "0000004", video: true, p2p: true }, "maya", 1000 ), 31000 ),
 cp.call_start_take( cp.call_start_note( { room: "0000005", group: true, join: true }, "maya", 1000 ), 1000 ),
 cp.call_start_take( cp.call_start_note( { room: "0000004", video: true }, "maya", 1000 ), 31001 ),
 cp.call_start_take( cp.call_start_note( { room: "4" }, "maya", 1000 ), 1000 ), cp.call_start_take( null, 1000 ), cp.call_start_take( "x", 1000 ) ] ),
 JSON.stringify( [ { room: "0000004", username: "maya", group: false, video: true, p2p: true, join: false },
 { room: "0000005", username: "maya", group: true, video: false, p2p: false, join: true }, null, null, null, null ] ) );
check( "a call going on in another tab - this person's, and marked lately", JSON.stringify( [
 cp.call_mark_read( cp.call_mark_note( "0000004", "Tom", "maya", 1000 ), "maya", 11000 ),
 cp.call_mark_read( cp.call_mark_note( "0000004", "Tom", "maya", 1000 ), "maya", 11001 ),
 cp.call_mark_read( cp.call_mark_note( "0000004", "Tom", "maya", 1000 ), "tom", 1000 ),
 cp.call_mark_read( cp.call_mark_note( "0000004", "Tom", "maya", 90000 ), "maya", 1000 ), cp.call_mark_read( null, "maya", 1000 ) ] ),
 JSON.stringify( [ { room: "0000004", who: "Tom" }, null, null, null, null ] ) );
check( "the call ringing for this person, as the node says it", JSON.stringify( [ cp.parse_ring_reply( "0000004 maya 85\n" ),
 cp.parse_ring_reply( "0000012 tom-2 3" ), cp.parse_ring_reply( "[none]" ), cp.parse_ring_reply( "[error]Invalid" ),
 cp.parse_ring_reply( "0000004 Maya 85" ), cp.parse_ring_reply( "" ) ] ), JSON.stringify( [ { room: "0000004", caller: "maya", left: 85 },
 { room: "0000012", caller: "tom-2", left: 3 }, null, null, null, null ] ) );
check( "the ring chosen - none, one there no longer or anything unknown the marimba", [ cp.ring_choice( null ), cp.ring_choice( "marimba" ), cp.ring_choice( "tones" ),
 cp.ring_choice( "telephone" ), cp.ring_choice( "gong" ) ], [ "marimba", "marimba", "marimba", "telephone", "marimba" ] );
check( "the message sound chosen - none kept or anything unknown the chime", [ cp.chime_choice( null ), cp.chime_choice( "pop" ),
 cp.chime_choice( "none" ), cp.chime_choice( "gong" ) ], [ "chime", "pop", "none", "chime" ] );
check( "a message sound due - the first, or four seconds after the last", [ cp.chime_due( null, 10000 ), cp.chime_due( "9000", 10000 ),
 cp.chime_due( "6000", 10000 ), cp.chime_due( "x", 10000 ) ], [ true, false, true, true ] );
check( "- and after the clock is put back", cp.chime_due( "90000", 10000 ), true );
check( "only a room number", [ cp.room_from_hash( "#room=12" ), cp.room_from_hash( "#room=0000004x" ), cp.room_from_hash( "#mine" ), cp.room_from_hash( "" ) ],
 [ "", "", "", "" ] );

heading( "remember on this device" );

check( "an account not saved shows Nothing", cp.retain_mode_of( "11111", "22222", false ), "none" );
check( "saved, no password: The PIN only", cp.retain_mode_of( "11111,22222", "22222", false ), "access" );
check( "saved with a password: both", cp.retain_mode_of( "11111,22222", "22222", true ), "full" );
check( "no account yet", cp.retain_mode_of( "11111", "", false ), "none" );

check( "Nothing forgets the account and its password", cp.plan_retain_choice( "11111,22222", "22222", "none", "h" ),
 { list: "11111", keep_hash: false } );
check( "Nothing for the last account removes the key", cp.plan_retain_choice( "22222", "22222", "none", "h" ),
 { list: null, keep_hash: false } );
check( "The PIN only: saved, any password dropped", cp.plan_retain_choice( "11111", "22222", "access", "h" ),
 { list: "11111,22222", keep_hash: false } );
check( "The PIN and the password", cp.plan_retain_choice( null, "22222", "full", "h" ), { list: "22222", keep_hash: true } );
check( "both, but no hash held - the PIN only", cp.plan_retain_choice( "22222", "22222", "full", "" ), { list: "22222", keep_hash: false } );

heading( "day labels" );

// NOTE: Fixed "now" of Wednesday 23 September 2026, so the labels below do not change
// with the day the tests are run. Uniques are built the same way the server does it -
// Unix seconds with a three digit counter appended.
var now = new Date( 2026, 8, 23, 12, 0, 0 );

function at( day )
{
   return String( Math.floor( new Date( 2026, 8, day, 10, 30, 0 ).getTime( ) / 1000 ) ) + "000";
}

check( "same day is Today", cp.day_label( at( 23 ), now ), "Today" );
check( "one day back is Yesterday", cp.day_label( at( 22 ), now ), "Yesterday" );
check( "two days back is a weekday", cp.day_label( at( 21 ), now ), "Monday" );
check( "six days back is still a weekday", cp.day_label( at( 17 ), now ), "Thursday" );

// NOTE: Seven days back repeats today's weekday, so the name would be ambiguous.
check( "seven days back gives a date - yyyy-mm-dd, after its weekday", cp.day_label( at( 16 ), now ), "Wednesday 2026-09-16" );
check( "- a year back too", cp.day_label( String( Math.floor( new Date( 2025, 11, 31, 10, 30, 0 ).getTime( ) / 1000 ) ) + "000", now ),
 "Wednesday 2025-12-31" );
check( "seven days back drops the bare weekday",
 cp.day_label( at( 16 ), now ) === "Wednesday", false );

check( "a bad unique has no label", cp.day_label( "not-a-number", now ), "" );

// NOTE: Grouping must use the local calendar day, not UTC, or the divider lands on the
// wrong side of midnight for anyone well away from Greenwich.
check( "day key shape", /^\d{4}-\d\d-\d\d$/.test( cp.day_key( at( 21 ) ) ), true );
check( "day key of a bad unique", cp.day_key( "not-a-number" ), "" );

check( "same day shares a key", cp.day_key( at( 21 ) ) === cp.day_key( at( 21 ) ), true );
check( "different days differ", cp.day_key( at( 21 ) ) === cp.day_key( at( 22 ) ), false );

check( "days between counts calendar days",
 cp.days_between( new Date( 2026, 8, 22, 23, 59, 0 ), new Date( 2026, 8, 23, 0, 1, 0 ) ), 1 );

check( "full stamp - weekday, yyyy-mm-dd, the time to the second", cp.unique_to_full( at( 21 ) ), "Mon 2026-09-21 10:30:00" );
check( "full stamp of a bad unique", cp.unique_to_full( "not-a-number" ), "" );

// --------------------------------------------------------------------
heading( "the app switcher" );

function app_keys( list ) { return list.map( function( app ) { return app.key + ( app.current ? "*" : "" ); } ); }

check( "admin's apps, the chat marked", app_keys( cp.switcher_apps( true, false, "chat" ) ), [ "home", "chat*", "account", "console" ] );
check( "a member's - no console", app_keys( cp.switcher_apps( false, false, "home" ) ), [ "home*", "chat", "account" ] );
check( "admin on a phone - no console", app_keys( cp.switcher_apps( true, true, "account" ) ), [ "home", "chat", "account*" ] );
check( "the accounts page is My account for everyone - People is in Home (2026-10-11)",
 [ cp.switcher_apps( true, false, "" )[ 2 ].title, cp.switcher_apps( false, false, "" )[ 2 ].title ], [ "My account", "My account" ] );
check( "each app's page and tab", cp.switcher_apps( true, false, "" ).map( function( app ) { return app.page + " " + app.tab; } ),
 [ "home.html ciyam-home", "chat.html ciyam-chat", "account.html ciyam-accounts", "console.html ciyam-console" ] );
check( "the button's name", [ "home", "chat", "account", "console" ].map( function( key ) { return cp.switcher_title( key, false ); } ),
 [ "Home", "Chat", "My account", "Console" ] );
check( "an app not known - no name", cp.switcher_title( "other", true ), "" );

var out_of = { sessid: "4014a01afdf9", access: "20401", device: "d1" };
check( "signed out - the message", cp.signed_out_message( out_of ), { kind: "signed_out", sessid: "4014a01afdf9", access: "20401", device: "d1" } );
check( "signed out - this session", cp.is_signed_out_here( cp.signed_out_message( out_of ), out_of, false ), true );
check( "signed out - another account's session", cp.is_signed_out_here( cp.signed_out_message( out_of ),
 { sessid: "99", access: "20402", device: "d1" }, false ), false );
check( "signed out - the account's on another device", cp.is_signed_out_here( cp.signed_out_message( out_of ),
 { sessid: "99", access: "20401", device: "d2" }, false ), false );
check( "signed out - the same account, on a newer session", cp.is_signed_out_here( cp.signed_out_message( out_of ),
 { sessid: "99", access: "20401", device: "d1" }, false ), true );
check( "signed out - the same account, being signed in again", cp.is_signed_out_here( cp.signed_out_message( out_of ),
 { sessid: "", access: "20401", device: "d1" }, true ), true );
check( "signed out - this tab signed in to nothing", cp.is_signed_out_here( cp.signed_out_message( out_of ),
 { sessid: "", access: "20401", device: "d1" }, false ), false );
check( "signed out - no account told and none here", cp.is_signed_out_here( cp.signed_out_message( { } ), { sessid: "99", access: "", device: "" }, false ), false );
check( "signed out - a channel string is not one", cp.is_signed_out_here( "1790900000000", out_of, false ), false );

var chat_app = cp.switcher_apps( false, false, "home" )[ 1 ];

check( "a row - opens here, a new tab at its right", cp.switcher_row( chat_app, false ),
 { action: "here", note: "Rooms and messages", button: "new", label: "Open Chat in a new tab" } );
check( "a row - open in another tab, gone to", cp.switcher_row( chat_app, true ),
 { action: "go", note: "Open in another tab", button: "go", label: "Go to the tab Chat is open in" } );
check( "a row - this app, open elsewhere too", cp.switcher_row( cp.switcher_apps( false, false, "chat" )[ 1 ], true ),
 { action: "current", note: "You are here", button: "", label: "" } );

check( "a plain click - this tab", cp.switch_wants_new_tab( { button: 0 } ), false );
check( "ctrl, cmd or shift and click - a new tab", [ { ctrlKey: true }, { metaKey: true }, { shiftKey: true } ].map( cp.switch_wants_new_tab ),
 [ true, true, true ] );
check( "the middle button - a new tab", cp.switch_wants_new_tab( { button: 1 } ), true );
check( "no event - this tab", cp.switch_wants_new_tab( null ), false );

check( "which apps - the question", cp.which_apps_message( "4014a01afdf9" ), { kind: "which_apps", sessid: "4014a01afdf9" } );
check( "which apps - this session", cp.is_which_apps_here( cp.which_apps_message( "4014a01afdf9" ), "4014a01afdf9" ), true );
check( "which apps - another session", cp.is_which_apps_here( cp.which_apps_message( "4014a01afdf9" ), "99" ), false );
check( "which apps - signed in to nothing", cp.is_which_apps_here( cp.which_apps_message( "" ), "" ), false );
check( "an app open - this session, and its page", cp.app_open_here( cp.app_open_message( "4014a01afdf9", "console", 1790900000000 ), "4014a01afdf9" ),
 { app: "console", page: "1790900000000" } );
check( "an app open - another session", cp.app_open_here( cp.app_open_message( "4014a01afdf9", "console", "17" ), "99" ), null );
check( "an app open - not a key", cp.app_open_here( cp.app_open_message( "4014a01afdf9", "<b>x</b>", "17" ), "4014a01afdf9" ), null );
check( "an app open - no page", cp.app_open_here( cp.app_open_message( "4014a01afdf9", "chat" ), "4014a01afdf9" ), null );
check( "an app open - a signed out message is not one", cp.app_open_here( cp.signed_out_message( out_of ), "4014a01afdf9" ), null );

check( "a page left - the message", cp.page_left_message( "4014a01afdf9", 17 ), { kind: "page_left", sessid: "4014a01afdf9", page: "17" } );
check( "a page left - this session", cp.page_left_here( cp.page_left_message( "4014a01afdf9", "17" ), "4014a01afdf9" ), "17" );
check( "a page left - another session", cp.page_left_here( cp.page_left_message( "4014a01afdf9", "17" ), "99" ), "" );
check( "a page left - not an id", cp.page_left_here( cp.page_left_message( "4014a01afdf9", "x" ), "4014a01afdf9" ), "" );

// --------------------------------------------------------------------
heading( "the session kept for the tab" );

var signed_in = { access: "20401", device: "6034a59f4554116", hashed: "secret-hash", sessid: "4014a01afdf955cf0ef8",
 unique: "1759999999123", username: "verify-a", is_admin: false };

var kept = cp.format_tab_session( signed_in );

check( "never the hashed password", kept.indexOf( "secret-hash" ) < 0 && kept.indexOf( "hashed" ) < 0, true );
check( "read back as it was", cp.parse_tab_session( kept ),
 { access: "20401", device: "6034a59f4554116", sessid: "4014a01afdf955cf0ef8", unique: "1759999999123", username: "verify-a", is_admin: false } );
check( "admin kept as admin", cp.parse_tab_session( cp.format_tab_session(
 { access: "97620", device: "d", sessid: "ab12", unique: "", username: "admin", is_admin: true } ) ).is_admin, true );
check( "nothing kept", cp.parse_tab_session( null ), null );
check( "not JSON", cp.parse_tab_session( "{nope" ), null );
check( "not a PIN", cp.parse_tab_session( JSON.stringify( { access: "abc", device: "d", sessid: "ab12" } ) ), null );
check( "no session", cp.parse_tab_session( JSON.stringify( { access: "20401", device: "d", sessid: "" } ) ), null );
check( "no device", cp.parse_tab_session( JSON.stringify( { access: "20401", device: "", sessid: "ab12" } ) ), null );
check( "admin only when it says so exactly",
 cp.parse_tab_session( JSON.stringify( { access: "20401", device: "d", sessid: "ab12", is_admin: "true" } ) ).is_admin, false );

// --------------------------------------------------------------------
heading( "recovering with the twelve words" );

// NOTE: A few of the 2048 - enough to tell known words from others.
var wordlist = [ "act", "attitude", "describe", "endless", "focus", "govern", "isolate", "note", "outer", "taxi", "ugly", "abandon" ];

check( "typed with spaces", cp.recovery_words( "taxi act describe" ), [ "taxi", "act", "describe" ] );
check( "pasted with numbers, commas and line breaks, any case", cp.recovery_words( "1. Taxi, 2. ACT\n3) describe" ), [ "taxi", "act", "describe" ] );
check( "nothing", cp.recovery_words( "  " ), [ ] );

var twelve = cp.recovery_words( "taxi act describe attitude focus ugly govern outer note isolate endless act" );

check( "twelve known words - nothing wrong", cp.recovery_words_problem( twelve, wordlist ), "" );
check( "none yet", cp.recovery_words_problem( [ ], wordlist ), "Type or paste your twelve words." );
check( "a misspelling said before a count", cp.recovery_words_problem( [ "taxi", "acct" ], wordlist ),
 "\"acct\" isn't one of the words - check its spelling." );
check( "too few", cp.recovery_words_problem( twelve.slice( 0, 11 ), wordlist ), "That's 11 words - there are twelve." );
check( "too many", cp.recovery_words_problem( twelve.concat( [ "act" ] ), wordlist ), "That's 13 words - there are twelve." );

var completing = [ "abandon", "act", "action", "actor", "actress", "actual", "adapt", "fact", "impact", "taxi" ];

check( "completions start with what is typed - not anywhere in a word", cp.word_completions( "act", completing, 6 ),
 [ "act", "action", "actor", "actress", "actual" ] );
check( "any case, spaces trimmed", cp.word_completions( " AC ", completing, 6 ), [ "act", "action", "actor", "actress", "actual" ] );
check( "at most the limit", cp.word_completions( "a", completing, 3 ), [ "abandon", "act", "action" ] );
check( "a whole word that is the only one - none", cp.word_completions( "taxi", completing, 6 ), [ ] );
check( "nothing typed, or not a word - none", [ cp.word_completions( "", completing, 6 ), cp.word_completions( "a1", completing, 6 ) ], [ [ ], [ ] ] );
check( "no word starts so - none", cp.word_completions( "zz", completing, 6 ), [ ] );

heading( "typing the twelve words" );

check( "the first word that starts so", cp.word_first_match( "acti", completing ), "action" );
check( "a whole word before a longer one", cp.word_first_match( "act", completing ), "act" );
check( "any case", cp.word_first_match( "TAX", completing ), "taxi" );
check( "none starts so, nothing typed, not letters", [ cp.word_first_match( "zz", completing ), cp.word_first_match( "", completing ),
 cp.word_first_match( "a1", completing ) ], [ "", "", "" ] );

var drawn = cp.words_entry_state( "taxi  acct adap", completing );

check( "drawn exactly as typed - the words, the spaces, the one being typed",
 drawn.pieces.map( function( p ) { return p.kind + ":" + p.text; } ), [ "word:taxi", "space:  ", "unknown:acct", "space: ", "typing:adap" ] );
check( "- and the rest of the word offered", drawn.rest, "t" );
check( "a part no word starts with - marked, nothing offered", cp.words_entry_state( "taxi zz", completing ).pieces[ 2 ].kind
 + " " + cp.words_entry_state( "taxi zz", completing ).rest, "unknown " );
check( "after a space, nothing being typed - nothing offered", cp.words_entry_state( "taxi ", completing ),
 { pieces: [ { text: "taxi", kind: "word" }, { text: " ", kind: "space" } ], rest: "" } );
check( "a whole word typed - nothing more offered", cp.words_entry_state( "act", completing ).rest, "" );
check( "no list yet - nothing marked", cp.words_entry_state( "zz qq", [ ] ).pieces.map( function( p ) { return p.kind; } ),
 [ "word", "space", "typing" ] );
check( "nothing typed", cp.words_entry_state( "", completing ), { pieces: [ ], rest: "" } );

check( "a space after part of a word takes the word", cp.words_entry_complete( "taxi acti ", completing ), "taxi action " );
check( "the first word too", cp.words_entry_complete( "ta ", completing ), "taxi " );
check( "a whole word is left as typed", cp.words_entry_complete( "taxi act ", completing ), "taxi act " );
check( "none starts so - left as typed", cp.words_entry_complete( "taxi zz ", completing ), "taxi zz " );
check( "no space at the end - left alone", cp.words_entry_complete( "taxi acti", completing ), "taxi acti" );
check( "a line break is a space - and takes the word", cp.words_entry_complete( "taxi acti\n", completing ), "taxi action " );

// NOTE: After a recovery - admin's PIN 10301, once 31324; 40311 another account, kept with its password.
// NOTE: PINs out of sight (2026-10-10) - names in their place.
check( "an account's name on screen - its username", cp.account_display_name( "damon", false ), "damon" );
check( "- admin, with none of its own", [ cp.account_display_name( "", true ), cp.account_display_name( undefined, true ) ], [ "admin", "admin" ] );
check( "- never a PIN", cp.account_display_name( "", false ), "Your account" );
check( "a saved account listed by its name", cp.saved_account_label( "damon", 0 ), "damon" );
check( "- one saved before names were kept, by its place", [ cp.saved_account_label( "", 0 ), cp.saved_account_label( null, 2 ) ],
 [ "Saved account 1", "Saved account 3" ] );
// NOTE: In alphabetical order, the account just signed out of chosen (2026-10-11).
var saved_accounts = [ { pin: "20405", name: "verify-e" }, { pin: "31324", name: "" }, { pin: "10301", name: "admin" },
 { pin: "20401", name: "Maya" }, { pin: "40311", name: "" } ];
var ordered_accounts = cp.order_saved_accounts( saved_accounts );
check( "saved accounts - by name, A to Z whatever the case, then those with no name as saved",
 ordered_accounts, [ { pin: "10301", label: "admin" }, { pin: "20401", label: "Maya" }, { pin: "20405", label: "verify-e" },
  { pin: "31324", label: "Saved account 1" }, { pin: "40311", label: "Saved account 2" } ] );
check( "- none saved", cp.order_saved_accounts( [ ] ), [ ] );
check( "the account just signed out of - chosen", cp.chosen_saved_index( ordered_accounts, "20405" ), 2 );
check( "- not saved, or none yet - the first",
 [ cp.chosen_saved_index( ordered_accounts, "55555" ), cp.chosen_saved_index( ordered_accounts, null ) ], [ 0, 0 ] );

check( "names whose PIN is no longer saved - let go", cp.stale_saved_names( [ "cws.name_10301", "cws.name_31324", "cws.access", "cws.name_40311" ],
 "10301,40311" ), [ "cws.name_31324" ] );
check( "- none saved, every name goes", cp.stale_saved_names( [ "cws.name_10301", "cws.device" ], null ), [ "cws.name_10301" ] );

// NOTE: Kept for an account whether or not it is remembered - by its name (2026-10-11).
check( "dismissed announcements kept by name", cp.account_storage_key( cp.c_storage_dismissed_by_name, "damon", false ), "cws.dismissed@damon" );
check( "recent emoji kept by name - admin's as admin", cp.account_storage_key( cp.c_storage_emoji_recent_by_name, "", true ), "cws.emoji_recent@admin" );
check( "the keys kept by PIN before - let go, nothing else",
 cp.pin_keyed_leftovers( [ "cws.dismissed_20401", "cws.emoji_recent_10301", "cws.dismissed@damon", "cws.hashed_10301", "cws.emoji_recent", "cws.access" ] ),
 [ "cws.dismissed_20401", "cws.emoji_recent_10301" ] );

check( "the node's refusals - not its words", cp.recovery_error_text( "Error: System identity mismatch (incorrect mnemonics?)." ),
 "Those aren't this node's twelve words." );
check( "- what it answered for words not its own, before commit 'a9d18319'", cp.recovery_error_text( "Error: System is currently locked for administration." ),
 "The node did not accept those words - check each one, and that they are in order." );
check( "- not locked", /isn't locked, so there is nothing to recover/.test(
 cp.recovery_error_text( "Error: System identity is not currently locked." ) ), true );
check( "- anything else as it came", cp.recovery_error_text( "Error: Something else." ), "Something else." );
check( "a refusal's step - the words for words not taken, the password's for the rest, and never the words onto a new node", [
 cp.recovery_error_step( "Error: System identity mismatch (incorrect mnemonics?).", false ),
 cp.recovery_error_step( "Error: System is currently locked for administration.", false ),
 cp.recovery_error_step( "Error: System is currently locked for administration.", true ),
 cp.recovery_error_step( "Error: Something else.", false ) ], [ "words", "words", "password", "password" ] );

// NOTE: A person's own password reset with the words their keys were made from (2026-11-22).
var reset_check = "ab".repeat( 32 );
check( "a reset with words - its own words, the PIN asked, a new password for this account alone", [ cp.recovery_texts( false, true ).heading,
 cp.recovery_texts( false, true ).back, cp.recovery_texts( false, true ).password_label, cp.recovery_texts( false, true ).submit,
 cp.recovery_texts( false ).submit ], [ "Reset your password", "Back to sign in", "New password", "Reset and sign in", "Recover the node" ] );
check( "- its credentials: the name, the password's hash, then the guard's rounds and check", cp.own_reset_credentials( "verify-a", "0f1e",
 "UK#:99999:" + reset_check ), "verify-a:0f1e:99999:" + reset_check );
check( "- without a name when this browser has none", cp.own_reset_credentials( "", "0f1e", "UK#:99999:" + reset_check ), ":0f1e:99999:" + reset_check );
check( "- none for a guard that isn't one, a name with a colon or a hash that isn't hex", [ cp.own_reset_credentials( "a", "0f", "UK#:0:" + reset_check ),
 cp.own_reset_credentials( "a", "0f", "UK#:99999:abc" ), cp.own_reset_credentials( "a:b", "0f", "UK#:9:" + reset_check ),
 cp.own_reset_credentials( "a", "xyz", "UK#:9:" + reset_check ) ], [ "", "", "", "" ] );
check( "- the rounds the node said its guard has, else 0", [ cp.own_reset_rounds_asked( "Error: Keys guard has 99998 rounds." ),
 cp.own_reset_rounds_asked( "Error: Incorrect words for this account." ), cp.own_reset_rounds_asked( "" ) ], [ 99998, 0, 0 ] );
check( "- its refusals, and the step each is said on", [ "Error: Incorrect words for this account.", "Error: No keys guard exists for this account.",
 "Error: Password cannot be reset with words for this account.", "Error: This account has been disabled.",
 "Error: Account has no password to reset (it must be claimed).", "Error: User credentials are either invalid or incorrect.",
 "Error: Keys guard does not permit a password reset.", "Error: System is currently locked for administration.",
 "Error: Keys guard has 999 rounds.", "Error: Something else." ].map( function( e )
{
   var r = cp.own_reset_error( e );

   return r.step + ": " + r.text;
} ), [ "words: Those aren't the words for your keys.", "words: Ask your administrator to reset your password.",
 "words: Ask your administrator to reset your password.", "words: This account is disabled.",
 "words: Set this account up again, from New here?", "words: No account has that PIN.",
 "words: Ask your administrator to reset your password.", "password: The node is locked.", "password: The node didn't take the words - try again.",
 "password: Something else." ] );

heading( "pinned messages" );

// NOTE: As the node sends them, captured by "pin_probe.js" (2026-10-14) - the pinned first, author prefixed "!".
check( "a pinned message - pinned, the sender without its \"!\"", cp.parse_message_line( "1791951506000 !admin  pin probe A" ),
 { kind: "chat", unique: "1791951506000", sender: "admin", edited: false, private: false, text: "pin probe A", pinned: true } );
check( "- pinned and edited - \"!admin*\"", cp.parse_message_line( "1791951506000 !admin*  pin probe A edited" ),
 { kind: "chat", unique: "1791951506000", sender: "admin", edited: true, private: false, text: "pin probe A edited", pinned: true } );
check( "- an ordinary message carries no pinned mark", "pinned" in cp.parse_message_line( "1791951508000 admin  pin probe B" ), false );

var pinned_read = cp.parse_fetch_response( "admin+2 verify-a+0\n1791951506000 !admin  pin probe A\n1791951392000 admin :create 0000004-8812 Suite Posts\n"
 + "1791951397000 verify-a :joined\n1791951508000 admin  pin probe B" );
check( "a read with one pinned - the room's pinned set", pinned_read.pinned.map( function( m ) { return m.unique; } ), [ "1791951506000" ] );
check( "- the messages back in time order, the pinned among them", pinned_read.messages.map( function( m ) { return m.unique; } ),
 [ "1791951392000", "1791951397000", "1791951506000", "1791951508000" ] );
check( "- new because of the others", pinned_read.has_new, true );
var pinned_only = cp.parse_fetch_response( "admin+2 verify-a+0\n1791951506000 !admin  pin probe A" );
check( "a poll with nothing new but the pinned - not new", pinned_only.has_new, false );
check( "- and the start point not taken back to it", cp.later_start_point( "1791951610001", cp.next_start_point( pinned_only.messages ) ),
 "1791951610001" );
check( "- a read whose newest is pinned moves it on", cp.later_start_point( "1791951500001", cp.next_start_point( pinned_only.messages ) ),
 "1791951506001" );
check( "- none yet, or nothing read - as it comes", [ cp.later_start_point( "", "1791951506001" ), cp.later_start_point( "1791951506001", "" ),
 cp.later_start_point( "", "" ) ], [ "1791951506001", "1791951506001", "" ] );
check( "nothing pinned - none, as before", cp.parse_fetch_response( "admin+2 verify-a+0\n1791951508000 admin  pin probe B" ).pinned, [ ] );
check( "in time order - by unique, a shared one as it came",
 cp.in_time_order( [ { unique: "3", n: 1 }, { unique: "1" }, { unique: "3", n: 2 }, { unique: "2" } ] ),
 [ { unique: "1" }, { unique: "2" }, { unique: "3", n: 1 }, { unique: "3", n: 2 } ] );

check( "the Admin room read whole when only its pinned came back - nothing new among them", cp.needs_full_read(
 cp.parse_fetch_response( "admin+2 verify-a+0\n1791951506000 !admin  a pinned announcement" ).messages ), true );
check( "the strip shut for a room, then open again - the others kept", [ cp.with_pinned_shut( [ "0000004" ], "0000002", true ),
 cp.with_pinned_shut( [ "0000004", "0000002" ], "0000004", false ), cp.with_pinned_shut( [ "0000004" ], "0000004", true ),
 cp.parse_dismissed( JSON.stringify( [ "0000004", "x" ] ) ) ], [ [ "0000004", "0000002" ], [ "0000002" ], [ "0000004" ], [ "0000004" ] ] );
check( "Up edits the newest of your own - others' and nothing to edit passed over", [ cp.last_editable( [ { unique: "1", editable: true, text: "first" },
 { unique: "2", editable: true, text: "second" }, { unique: "3", editable: false, text: "theirs" } ] ).unique,
 cp.last_editable( [ { unique: "4", editable: false, text: "theirs" } ] ), cp.last_editable( [ ] ), cp.last_editable( [ { unique: "5", editable: true, text: "  " } ] ) ], [ "2", null, null, null ] );
// NOTE: Saved unchanged, nothing sent (2026-10-31).
check( "an edit saved as it was - unchanged, space at the ends aside", [ cp.edit_unchanged( "Lunch at %B1%one%B0%", "Lunch at %B1%one%B0%" ),
 cp.edit_unchanged( "Lunch", "  Lunch\n" ), cp.edit_unchanged( "Lunch", "Lunch!" ), cp.edit_unchanged( "Lunch", "lunch" ) ], [ true, true, false, false ] );
check( "a message edited to spaces - deleted, public or private (2026-10-15)", [ cp.parse_message_line( "1792032681000 admin*     " ),
 cp.parse_message_line( "1792032682000 admin* !   " ).deleted ], [ { kind: "chat", unique: "1792032681000", sender: "admin", edited: true, private: false,
 text: "  ", deleted: true }, true ] );
check( "- an ordinary one carries no deleted mark", "deleted" in cp.parse_message_line( "1792032683000 admin  still here" ), false );
check( "deleting - an edit to two spaces, private with its \"!\"", [ cp.delete_options( "1792032681000", false ), cp.delete_options( "1792032682000", true ) ],
 [ "for=1792032681000;text=  ", "for=!1792032682000;text=  " ] );
check( "- not pinned, nor announced", [ cp.can_pin( cp.parse_message_line( "1792032681000 admin*    " ), "admin", "admin" ),
 cp.pending_announcements( [ cp.parse_message_line( "1792032681000 admin*    " ) ], [ ] ).length ], [ false, 0 ] );
check( "pinning - an edit to nothing but the prefix", cp.pin_options( "1791951506000" ), "for=1791951506000;text=" );
var att_hash = "abababababababababababababababababababababababababababababababab";

check( "a file attached - its option before the words, an edit's too", [ cp.send_message_options( "3\rnote.txt\rsee", "", [ ], att_hash + ".txt" ),
 cp.send_message_options( "4\rnote.txt\rfixed", "1791951506000", [ ], att_hash + ".txt" ) ],
 [ "alert=1;file=" + att_hash + ".txt;text=3\rnote.txt\rsee", "for=1791951506000;file=" + att_hash + ".txt;text=4\rnote.txt\rfixed" ] );
check( "- its label after it (2026-12-16), not an edit's", [ cp.send_message_options( "see", "", [ ], att_hash + ".txt", "6e6f7465" ),
 cp.send_message_options( "fixed", "1791951506000", [ ], att_hash + ".txt", "6e6f7465" ) ],
 [ "alert=1;file=" + att_hash + ".txt;label=6e6f7465;text=see", "for=1791951506000;file=" + att_hash + ".txt;text=fixed" ] );
check( "a file's label - its name (or that sealed) in hex, read back; nothing, too long or not hex none", [ cp.attachment_label( "note.txt" ),
 cp.attachment_label( "Caf\u00e9 \u{1F600}.png" ), cp.attachment_label( "" ), cp.attachment_label( "x".repeat( 1025 ) ).length,
 cp.attachment_label( "x".repeat( 1024 ) ).length ], [ "6e6f74652e747874", "436166c3a920f09f98802e706e67", "", 0, 2048 ] );
check( "- read back", [ cp.attachment_label_text( "6e6f74652e747874" ), cp.attachment_label_text( cp.attachment_label( "Caf\u00e9 \u{1F600}.png" ) ),
 cp.attachment_label_text( cp.attachment_label( "X\rAbC" ) ), cp.attachment_label_text( "6e6f7" ), cp.attachment_label_text( "zz" ),
 cp.attachment_label_text( "ff" ), cp.attachment_label_text( null ) ], [ "note.txt", "Caf\u00e9 \u{1F600}.png", "X\rAbC", "", "", "", "" ] );
check( "- a name sealed as bytes, short enough to keep, and its bytes again; anything else none",
 [ cp.attachment_label_sealed( new Uint8Array( [ 0, 15, 16, 255 ] ) ),
 Array.from( cp.attachment_label_opening( "X\r000f10ff" ) ), cp.attachment_label_opening( "X\r0f1" ), cp.attachment_label_opening( "000f10ff" ),
 cp.attachment_label_opening( "X\r" ), cp.attachment_label( cp.attachment_label_sealed( new Uint8Array( 120 + 32 ) ) ).length ],
 [ "X\r000f10ff", [ 0, 15, 16, 255 ], null, null, null, 2 * ( 2 + 2 * ( 120 + 32 ) ) ] );
check( "a stored name - the hash and its own extension, none when sealed or odd", [ cp.attachment_stored_name( att_hash, "Photo.JPG", false ),
 cp.attachment_stored_name( att_hash, "Photo.JPG", true ), cp.attachment_stored_name( att_hash, "README", false ),
 cp.attachment_stored_name( att_hash, "a.tar.gz", false ), cp.attachment_stored_name( att_hash, "x.verylongext", false ) ],
 [ att_hash + ".jpg", att_hash, att_hash, att_hash + ".gz", att_hash ] );
check( "- told from anything else", [ cp.is_attachment_name( att_hash ), cp.is_attachment_name( att_hash + ".png" ), cp.is_attachment_name( "ab" ),
 cp.is_attachment_name( att_hash + ".PNG" ), cp.is_attachment_name( "../" + att_hash ), cp.is_attachment_name( att_hash + "/x" ) ],
 [ true, true, false, false, false, false ] );
check( "what goes with it - size, the name on one line, the words", [ cp.attachment_text( 2048, "a\r\nb.txt", "hi" ),
 cp.attachment_text( 10, "", "" ), cp.attachment_text( 1.7, "x".repeat( 200 ), "" ).length ], [ "2048\ra b.txt\rhi", "10\rfile\r", 1 + 1 + 120 + 1 ] );
check( "- and the name alone, as a label gives it", [ cp.attachment_clean_name( " a\r\nb.txt " ), cp.attachment_clean_name( "" ),
 cp.attachment_clean_name( "x".repeat( 200 ) ).length ], [ "a b.txt", "file", 120 ] );
check( "- read back, words with CRs of their own kept, and as opened (line breaks)", [ cp.attachment_details( "2048\rb.txt\rhi\rthere" ),
 cp.attachment_details( "2048\nb.txt\nhi\nthere" ), cp.attachment_details( "x\rb\r" ),
 cp.attachment_details( "5\r\rwords" ), cp.attachment_details( "5\rname" ) ],
 [ { size: 2048, name: "b.txt", words: "hi\rthere" }, { size: 2048, name: "b.txt", words: "hi\nthere" }, null, null, null ] );
check( "- a name without what can't be seen in it, and with nothing else, one of its own", [ cp.attachment_details( "5\rinvoice\u202Efdp.exe\rhi" ).name,
 cp.attachment_details( "5\r\u200B\u202E\r" ).name ], [ "invoicefdp.exe", "file" ] );
check( "- drawn as a picture, but never an SVG", [ "a.png", "a.svg", "A.SVG", "a.txt" ].map( function( name )
{
   return cp.attachment_drawn( name, function( asked ) { return !/txt$/.test( asked ); } );
} ), [ true, false, false, false ] );
check( "a message's attachment - plain, sealed, or none", [ cp.attachment_of( "F\r" + att_hash + ".txt\r30\rhello.txt\rsee this" ),
 cp.attachment_of( "X\rF\r" + att_hash + "\rsalt\rcipher\rmac" ), cp.attachment_of( "F\rnot-a-hash\r1\ra\r" ), cp.attachment_of( "just words" ),
 cp.attachment_of( "X\rsalt\rcipher\rmac" ) ],
 [ { stored: att_hash + ".txt", sealed: "", size: 30, name: "hello.txt", words: "see this" },
 { stored: att_hash, sealed: "X\rsalt\rcipher\rmac", size: 0, name: "", words: "" }, null, null, null ] );
check( "- its own kind of message (2026-12-16) read back as before, plain or sealed; the old form as it was", [
 cp.attachment_of( cp.parse_message_line( "1793900000010 admin @ " + att_hash + ".txt\r30\rhello.txt\rsee this" ).text ),
 cp.attachment_of( cp.parse_message_line( "1793900000011 admin @X" + att_hash + "\rsalt\rcipher\rmac" ).text ),
 cp.attachment_of( cp.parse_message_line( "1793900000012 admin   F\r" + att_hash + ".txt\r30\rhello.txt\r" ).text ).name,
 cp.parse_message_line( "1793900000013 admin @Xno" ).text ],
 [ { stored: att_hash + ".txt", sealed: "", size: 30, name: "hello.txt", words: "see this" },
 { stored: att_hash, sealed: "X\rsalt\rcipher\rmac", size: 0, name: "", words: "" }, "hello.txt", "X\rF\rno" ] );
check( "- shown on one line, and not as a kind the chat can't show", [ cp.message_plain_text( "F\r" + att_hash + ".pdf\r9\rplan.pdf\r" ),
 cp.message_plain_text( "F\r" + att_hash + ".pdf\r9\rplan.pdf\rthe plan" ), cp.message_unreadable_label( "F\r" + att_hash + "\r9\rplan.pdf\r" ),
 cp.message_unreadable_label( "F\rbroken" ) ],
 [ "\uD83D\uDCCE plan.pdf", "\uD83D\uDCCE plan.pdf - the plan", "", "A message of a kind this chat cannot show yet" ] );
var voice_when = new Date( 2026, 11, 9, 7, 5, 3 );
check( "a voice message - named by when it was recorded, its length and kind", [ cp.voice_file_name( 42.4, "audio/mp4;codecs=mp4a.40.2", voice_when ),
 cp.voice_file_name( 0.2, "audio/webm;codecs=opus", voice_when ), cp.voice_file_name( 300, "audio/ogg", voice_when ),
 cp.voice_file_name( 65, "", new Date( 2026, 11, 29, 14, 32, 17 ) ) ],
 [ "Voice message 2026-12-09 07-05-03 0m42s.m4a", "Voice message 2026-12-09 07-05-03 0m01s.webm", "Voice message 2026-12-09 07-05-03 5m00s.ogg",
 "Voice message 2026-12-29 14-32-17 1m05s.m4a" ] );
check( "- its length read back, from the first ones' names too", [ "Voice message 2026-12-09 07-05-03 0m42s.m4a", "Voice message 0m42s.m4a",
 "Voice message 5m00s.ogg" ].map( cp.voice_seconds ), [ 42, 42, 300 ] );
check( "- any other file isn't one", [ "song.mp3", "Voice message 0m42s.exe", "my Voice message 0m42s.m4a", "Voice message 0m72s.m4a",
 "Voice message 2026-12-09 0m42s.m4a", "", null ].map( cp.voice_seconds ), [ -1, -1, -1, -1, -1, -1, -1 ] );
check( "- on one line, with its length", [ cp.message_plain_text( "F\r" + att_hash + ".m4a\r9\rVoice message 1m05s.m4a\r" ),
 cp.message_plain_text( "F\r" + att_hash + ".m4a\r9\rVoice message 0m09s.m4a\rlisten" ) ],
 [ "\uD83C\uDFA4 Voice message (1:05)", "\uD83C\uDFA4 Voice message (0:09) - listen" ] );
check( "- recorded as AAC where the browser can, else what it can", [ cp.voice_type( function( ) { return true; } ),
 cp.voice_type( function( type ) { return type.indexOf( "webm" ) > 0; } ), cp.voice_type( function( ) { return false; } ) ],
 [ "audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "" ] );
check( "a file played in the chat - by its extension, a webm only as a voice message", [ "a.mp3", "B.M4A", "c.ogg", "d.webm", "Voice message 0m05s.webm", "e.txt",
 "mp3", "f.constructor", "" ].map( cp.audio_type ), [ "audio/mpeg", "audio/mp4", "audio/ogg", "", "audio/webm", "", "", "", "" ] );
check( "a length as a clock", [ 0, 9.9, 65, 600, -3, NaN ].map( cp.clock_text ), [ "0:00", "0:09", "1:05", "10:00", "0:00", "0:00" ] );
check( "an arrow key moves five seconds, or one in a short one, and not past either end", [ cp.audio_step( 10, 40, 1 ), cp.audio_step( 10, 40, -1 ),
 cp.audio_step( 10, 30, 1 ), cp.audio_step( 38, 40, 1 ), cp.audio_step( 0.4, 5, -1 ) ], [ 15, 5, 11, 40, 0 ] );
check( "the speed - round from one to the next, and as kept", [ cp.next_voice_rate( 1 ), cp.next_voice_rate( 1.5 ), cp.next_voice_rate( 2 ), cp.next_voice_rate( 7 ),
 cp.parse_voice_rate( "1.5" ), cp.parse_voice_rate( "9" ), cp.parse_voice_rate( null ) ], [ 1.5, 2, 1, 1, 1.5, 1, 1 ] );
var voices = [ { key: "a", mine: false }, { key: "b", mine: true }, { key: "c", mine: false }, { key: "d", mine: false } ];
check( "the voice message played next - below it, someone else's, not yet played", [ cp.next_voice( voices, "a", [ ] ), cp.next_voice( voices, "a", [ "c" ] ),
 cp.next_voice( voices, "d", [ ] ), cp.next_voice( voices, "b", [ "c", "d" ] ), cp.next_voice( voices, "gone", [ ] ) ], [ "c", "d", "", "", "" ] );
check( "those played, kept in mind - the last ones only", [ cp.with_voice_played( [ "a", "b" ], "a" ), cp.parse_voice_played( "[\"a\",3]" ), cp.parse_voice_played( "{" ),
 cp.with_voice_played( new Array( 500 ).fill( "x" ).map( function( x, i ) { return x + i; } ), "y" ).length ], [ [ "b", "a" ], [ "a" ], [ ], 500 ] );

check( "a message written - alerted for, private \"for\" its people; an edit not alerted (2026-12-09)", [ cp.send_message_options( "hello", "", [ ] ),
 cp.send_message_options( "psst", "", [ "verify-a", "tester-1" ] ), cp.send_message_options( "fixed", "!1791951506000", [ "verify-a" ] ) ],
 [ "alert=1;text=hello", "alert=1;for=verify-a,tester-1;text=psst", "for=!1791951506000;text=fixed" ] );
var own = cp.parse_message_line( "1791951508000 admin  mine" );
check( "who may pin - the room's owner, any ordinary message (2026-10-30)", [ cp.can_pin( own, "admin", "admin" ), cp.can_pin( own, "verify-a", "admin" ),
 cp.can_pin( own, "verify-a", "verify-a" ), cp.can_pin( cp.parse_message_line( "1791951587000 admin !private" ), "admin", "admin" ),
 cp.can_pin( cp.parse_message_line( "1791951397000 admin :joined" ), "admin", "admin" ), cp.can_pin( null, "admin", "admin" ),
 cp.can_pin( own, "", "" ) ], [ true, false, true, false, false, false, false ] );
var theirs = cp.parse_message_line( "1791951509000 verify-a  yours" );
check( "- in a direct message, either person their own only - its owner too (2026-12-16)", [ cp.can_pin( own, "admin", "verify-a", "/admin/verify-a" ),
 cp.can_pin( theirs, "admin", "admin", "/admin/verify-a" ), cp.can_pin( theirs, "verify-a", "admin", "/admin/verify-a" ),
 cp.can_pin( own, "admin", "admin", "/tester-1/verify-a" ), cp.can_pin( theirs, "admin", "admin", "General" ) ], [ true, false, true, false, true ] );
check( "- a member refused, said plainly", cp.pin_error_text( "Error: Pinning messages for this room is owner only." ),
 "Only the room's owner can pin or unpin its messages." );
check( "the ninth pin refused - said plainly", cp.pin_error_text( "Error: Maximum pinned messages for this room already exist." ),
 "This room already has 8 pinned messages, the most it can hold - unpin one first." );
check( "- a private one", cp.pin_error_text( "Error: Source message must not be modified to or from private." ), "A private message can't be pinned." );
check( "- another's in a direct message", cp.pin_error_text( "Error: You can only pin/unpin your own direct messages." ),
 "In a direct message you can pin or unpin only your own messages." );
check( "- anything else as it came", cp.pin_error_text( "Error: Something else." ), "Something else." );
check( "- redrawn when what it shows changes", [ cp.pinned_signature( pinned_read.pinned ) === cp.pinned_signature( pinned_only.pinned ),
 cp.pinned_signature( pinned_read.pinned ) === cp.pinned_signature( [ ] ) ], [ true, false ] );
check( "- its reactions too", cp.pinned_signature( [ { unique: "1", sender: "a", text: "t" } ] ) === cp.pinned_signature( [ { unique: "1", sender: "a",
 text: "t", reactions: [ { code: "01", people: [ "4b573f" ] } ] } ] ), false );

// NOTE: Colour and style - the console's shorthand typed, real escapes stored and drawn (2026-10-15; "Message Formatting Design").
heading( "formatting" );

var esc = String.fromCharCode( 27 );
var shown_escapes = function( text ) { return String( text ).split( esc ).join( "\\e" ); };

check( "the console's codes as it sends them - bold red is bold, then red", shown_escapes( cp.shorthand_to_ansi( "%BR%down%N% and %LA%%OK%x%N%" ) ),
 "\\e[1m\\e[31mdown\\e[0m and \\e[94m\\e[40mx\\e[0m" );
check( "- a '%..%' not one of them left as typed", cp.shorthand_to_ansi( "100%ZZ% %r% %N" ), "100%ZZ% %r% %N" );
check( "- every code of the console's", Object.keys( cp.c_format_codes ).length, 38 );
check( "the preview only when there is a code", [ cp.has_shorthand_codes( "%I%x%N%" ), cp.has_shorthand_codes( "50% off %ZZ%" ),
 cp.has_shorthand_codes( "" ) ], [ true, false, false ] );

check( "a stored message drawn - a run each style", cp.format_pieces( esc + "[1m" + esc + "[31mdown" + esc + "[0m now " + esc + "[3m" + esc + "[44mx" ),
 [ { text: "down", style: { b: true, fg: "R" } }, { text: " now ", style: { } }, { text: "x", style: { i: true, bg: "OA" } } ] );
check( "- the ends of one style each, as other clients send them", cp.format_pieces( esc + "[1;4;9mabc" + esc + "[22md" + esc + "[24;29;39me" ),
 [ { text: "abc", style: { b: true, s: true, u: true } }, { text: "d", style: { s: true, u: true } }, { text: "e", style: { } } ] );
check( "- the lighter colours and the bright backgrounds", cp.format_pieces( esc + "[97;101mx" ), [ { text: "x", style: { fg: "LW", bg: "OR" } } ] );
check( "- 256 colours and true colour passed over, numbers and all", cp.format_pieces( esc + "[38;5;196;1mx" + esc + "[48;2;1;2;3my" ),
 [ { text: "xy", style: { b: true } } ] );
check( "every other escape dropped - cursor, clearing, a title, a link, a bell", cp.strip_format( "a" + esc + "[2J" + esc + "[10;5Hb" + esc
 + "]0;title" + String.fromCharCode( 7 ) + "c" + esc + "]8;;http://x" + esc + "\\d" + esc + "7e" + String.fromCharCode( 7 ) + "f" ), "abcdef" );
check( "- an escape cut short, and the control characters", cp.strip_format( "a" + esc + "[" + String.fromCharCode( 8 ) + "b" + String.fromCharCode( 155 )
 + "c" + esc ), "abc" );
check( "- line breaks and tabs kept", cp.strip_format( "a\n\tb" ), "a\n\tb" );
check( "- DCS, SOS, PM and APC dropped to their end", cp.strip_format( "a" + esc + "Pq#0;1" + esc + "\\b" + esc + "X1" + esc + "\\c" + esc + "^2" + esc
 + "\\d" + esc + "_3" + esc + "\\e" ), "abcde" );
check( "- one never ended drops only its opening, not the rest", cp.strip_format( "a" + esc + "]0;no end b" ), "a0;no end b" );
check( "- a two-character escape and one with intermediates", [ cp.strip_format( "a" + esc + "7b" + esc + "(Bc" ), cp.strip_format( "a" + esc + "\nb" ) ],
 [ "ab" + "c", "a\nb" ] );
check( "- text turned to run the other way - its characters dropped", cp.strip_format( "a\u202eb\u2066c\u2069d" ), "abcd" );
check( "a long SGR still read", cp.format_pieces( esc + "[" + "1;".repeat( 40 ) + "31mx" ), [ { text: "x", style: { b: true, fg: "R" } } ] );
check( "- details after ':' kept with their number - no italics from a colour", [ cp.format_pieces( esc + "[38:2::1:2:3mx" ),
 cp.format_pieces( esc + "[4:3mx" + esc + "[4:0my" ) ], [ [ { text: "x", style: { } } ], [ { text: "x", style: { u: true } }, { text: "y", style: { } } ] ] );
check( "- one with a private marker is not a style", cp.format_pieces( esc + "[>4;1mx" ), [ { text: "x", style: { } } ] );
check( "a message with no codes - one plain run", cp.format_pieces( "just words" ), [ { text: "just words", style: { } } ] );

check( "to edit - escapes back to the console's shorthand, plain left alone", [
 cp.ansi_to_shorthand( cp.shorthand_to_ansi( "Hi %R%red %B%bold%N%%R% more%N% end" ) ), cp.ansi_to_shorthand( "plain 50% text" ),
 cp.ansi_to_shorthand( esc + "[1m" + esc + "[3mx" + esc + "[0m" ) ],
 [ "Hi %R%red %B%bold%N%%R% more%N% end", "plain 50% text", "%BI%x%N%" ] );

// NOTE: The format bar - the selected words restyled and the codes written again, with "%N%" its one off code. "start" and
// "end" are places in what is typed, codes and all, as the box gives them.
check( "bold a word", cp.format_restyle( "The node is down", 4, 8, { flag: "b" } ), { text: "The %B%node%N% is down", start: 7, end: 11 } );
check( "- then red - its bold-red code", cp.format_restyle( "The %B%node%N% is down", 7, 11, { fg: "R" } ).text, "The %BR%node%N% is down" );
check( "- red again takes it off, then bold again", [ cp.format_restyle( "The %BR%node%N% is down", 8, 12, { fg: "R" } ).text,
 cp.format_restyle( "The %B%node%N% is down", 7, 11, { flag: "b" } ).text ], [ "The %B%node%N% is down", "The node is down" ] );
check( "bold inside red - the red put back after it", cp.format_restyle( "%R%The whole node%N%", 7, 12, { flag: "b" } ),
 { text: "%R%The %B%whole%N%%R% node%N%", start: 10, end: 15 } );
check( "bold off the middle of bold", cp.format_restyle( "%B%The whole node%N%", 7, 12, { flag: "b" } ).text, "%B%The %N%whole%B% node%N%" );
check( "a selection across a code - by the words, not the codes", cp.format_restyle( "%R%The whole%N% node", 7, 20, { flag: "b" } ).text,
 "%R%The %B%whole%N%%B% node%N%" );
check( "clear formatting on part", cp.format_restyle( "%BR%The whole node%N%", 8, 13, { clear: true } ).text, "%BR%The %N%whole%BR% node%N%" );
check( "over several lines", cp.format_restyle( "one\ntwo", 2, 5, { bg: "OO" } ).text, "on%OO%e\nt%N%wo" );
check( "text that would join a code into one of the console's codes - nothing done rather than the message changed",
 cp.format_restyle( "x%Ry", 3, 4, { flag: "b" } ), null );
check( "nothing selected, or only codes - nothing done", [ cp.format_restyle( "abc", 1, 1, { flag: "b" } ),
 cp.format_restyle( "%R%abc", 0, 3, { flag: "b" } ) ], [ null, null ] );
check( "the buttons pressed - what every selected character has", [ cp.format_selection_style( "%BR%The%N% x", 4, 7 ),
 cp.format_selection_style( "%BR%The%N% x", 4, 12 ), cp.format_selection_style( "abc", 1, 1 ) ], [ { b: true, fg: "R" }, { }, { } ] );
check( "the console's own codes typed by hand - drawn the same as the bar's", cp.format_shorthand_pieces( "%B%%R%x%N%y" ),
 [ { text: "x", style: { b: true, fg: "R" } }, { text: "y", style: { } } ] );

// NOTE: The styled box (2026-10-18) - with Codes off the box holds the words, their styles kept beside them a character
// each. "sty" writes them shortly - the words and, for each run, its style - so the checks read.
function sty( chars )
{
   return cp.format_shorthand_pieces( cp.format_styled_to_shorthand( chars ) ).map( function( p ) { return p.text + JSON.stringify( p.style ); } ).join( " " );
}

const s_late = cp.format_styled_from_shorthand( "Backup is %LR%late%N% - %B%check%N% it" );

check( "styled - the words alone in the box", cp.format_styled_text( s_late ), "Backup is late - check it" );
check( "- from a stored message, the same", sty( cp.format_styled_from_ansi( cp.shorthand_to_ansi( "Backup is %LR%late%N% - %B%check%N% it" ) ) ),
 sty( s_late ) );
check( "- back to the console's shorthand, for Codes", cp.format_styled_to_shorthand( s_late ), "Backup is %LR%late%N% - %B%check%N% it" );
check( "- as sent: escapes, the same as the console's shorthand gives", cp.format_styled_to_ansi( s_late ),
 cp.shorthand_to_ansi( "Backup is %LR%late%N% - %B%check%N% it" ) );
check( "- a '%R%' typed as words stays words when sent", cp.format_styled_to_ansi( cp.format_styled_edit( [ ], "50% %R% off" ) ), "50% %R% off" );
check( "- with Codes on it becomes its code, as it always has", cp.format_styled_to_shorthand( cp.format_styled_edit( [ ], "a %R% b" ) ), "a %R% b" );
check( "- bold then red together - its bold-red code, and off at the end", cp.format_styled_to_ansi(
 cp.format_styled_restyle( cp.format_styled_restyle( cp.format_styled_edit( [ ], "go" ), 0, 2, { flag: "b" } ), 0, 2, { fg: "R" } ) ),
 cp.shorthand_to_ansi( "%BR%go%N%" ) );

check( "typing at the end of a red word - red too", sty( cp.format_styled_edit( s_late, "Backup is lateness - check it" ) ),
 "Backup is {} lateness{\"fg\":\"LR\"}  - {} check{\"b\":true}  it{}" );
check( "typing before it - plain, as the word before", sty( cp.format_styled_edit( s_late, "Backup is so late - check it" ) ),
 "Backup is so {} late{\"fg\":\"LR\"}  - {} check{\"b\":true}  it{}" );
check( "deleting part of a styled word - the rest keeps its style", sty( cp.format_styled_edit( s_late, "Backup is le - check it" ) ),
 "Backup is {} le{\"fg\":\"LR\"}  - {} check{\"b\":true}  it{}" );
check( "a word pasted over a selection - the style before it", sty( cp.format_styled_edit( s_late, "Backup is early - check it" ) ),
 "Backup is early - {} check{\"b\":true}  it{}" );
check( "everything deleted, then typed - plain", sty( cp.format_styled_edit( cp.format_styled_edit( s_late, "" ), "new" ) ), "new{}" );
check( "an emoji - two of the box's places - in one go", cp.format_styled_edit( [ ], "a😀" ).length, 3 );

// NOTE: Where the cursor is says where the change was (found by review, 2026-10-18).
const s_aa = cp.format_styled_from_shorthand( "%R%a%N%a" );
const s_bg = cp.format_styled_from_shorthand( "%OO%word%N% next" );

check( "the first of two like characters deleted - the one left keeps its own style", [ sty( cp.format_styled_edit( s_aa, "a", 0 ) ),
 sty( cp.format_styled_edit( s_aa, "a" ) ) ], [ "a{}", "a{\"fg\":\"R\"}" ] );
check( "a space typed after a word with a background - the word's style, as typed after it", sty( cp.format_styled_edit( s_bg, "word  next", 5 ) ),
 "word {\"bg\":\"OO\"}  next{}" );
check( "an emoji typed before a like one - each keeps one style for both its halves", [ cp.format_styled_edit(
 cp.format_styled_from_shorthand( "%R%😀%N%" ), "😁😀", 2 ).map( c => c.style.fg || "-" ).join( "," ),
 cp.format_styled_edit( cp.format_styled_from_shorthand( "%R%😀%N%" ), "😁😀" ).map( c => c.style.fg || "-" ).join( "," ) ],
 [ "-,-,R,R", "-,-,-,-" ] );
check( "a caret that does not fit what changed - as without one", sty( cp.format_styled_edit( s_late, "Backup is lateness - check it", 2 ) ),
 sty( cp.format_styled_edit( s_late, "Backup is lateness - check it" ) ) );

check( "the bar on the words - bold, and bold again takes it off", [ sty( cp.format_styled_restyle( s_late, 0, 6, { flag: "b" } ) ),
 sty( cp.format_styled_restyle( s_late, 17, 22, { flag: "b" } ) ) ],
 [ "Backup{\"b\":true}  is {} late{\"fg\":\"LR\"}  - {} check{\"b\":true}  it{}", "Backup is {} late{\"fg\":\"LR\"}  - check it{}" ] );
check( "- the same colour again takes it off, clear takes everything", [ sty( cp.format_styled_restyle( s_late, 10, 14, { fg: "LR" } ) ),
 sty( cp.format_styled_restyle( s_late, 0, 25, { clear: true } ) ) ], [ "Backup is late - {} check{\"b\":true}  it{}", "Backup is late - check it{}" ] );
check( "- nothing selected, nothing done; the words left alone", [ cp.format_styled_restyle( s_late, 3, 3, { flag: "b" } ),
 cp.format_styled_text( cp.format_styled_restyle( s_late, 0, 6, { bg: "OA" } ) ) ], [ null, "Backup is late - check it" ] );
check( "- the one it was given is not changed", sty( s_late ), "Backup is {} late{\"fg\":\"LR\"}  - {} check{\"b\":true}  it{}" );
check( "the buttons pressed - what every selected character has", [ cp.format_styled_shared( s_late, 10, 14 ),
 cp.format_styled_shared( s_late, 8, 14 ), cp.format_styled_shared( s_late, 4, 4 ) ], [ { fg: "LR" }, { }, { } ] );
// NOTE: Undo in the styled box - its own history, as the browser's knows only the words. "typed" types one character after
// another, each a moment after the last, as a person would.
function typed( history, text, at_ms )
{
   let h = history;
   let t = at_ms;

   for( const ch of text )
   {
      const now = h.states[ h.at ];
      const words = cp.format_styled_text( now.chars );
      const chars = cp.format_styled_edit( now.chars, words.slice( 0, now.start ) + ch + words.slice( now.start ) );

      h = cp.format_history_record( h, chars, now.start + 1, now.start + 1, "type", t );
      t += 100;
   }

   return h;
}

const h_words = typed( cp.format_history( [ ], 0, 0 ), "the node", 0 );

check( "undo - typing joined into bursts, a new one at the first space after a word", h_words.states.map( s => cp.format_styled_text( s.chars ) ),
 [ "", "the", "the node" ] );
check( "- a pause of a second starts another",
 typed( typed( cp.format_history( [ ], 0, 0 ), "ab", 0 ), "cd", 5000 ).states.map( s => cp.format_styled_text( s.chars ) ), [ "", "ab", "abcd" ] );

const h_bold = cp.format_history_record( cp.format_history_select( h_words, 4, 8 ), cp.format_styled_restyle( h_words.states[ 2 ].chars, 4, 8, { flag: "b" } ),
 4, 8, "format", 9000 );

check( "- a format change is a state of its own", [ h_bold.states.length, sty( h_bold.states[ h_bold.at ].chars ) ], [ 4, "the {} node{\"b\":true}" ] );

const u1 = cp.format_history_undo( h_bold );

check( "- undo takes the bold off, the words left, selected as they were", [ sty( u1.state.chars ), u1.state.start, u1.state.end ], [ "the node{}", 4, 8 ] );

const u2 = cp.format_history_undo( u1.history );

check( "- again takes back the last word typed", cp.format_styled_text( u2.state.chars ), "the" );

const r1 = cp.format_history_redo( cp.format_history_redo( u2.history ).history );

check( "- redo puts both back", sty( r1.state.chars ), "the {} node{\"b\":true}" );
check( "- nothing further either way", [ cp.format_history_redo( r1.history ), cp.format_history_undo( cp.format_history( [ ], 0, 0 ) ) ], [ null, null ] );

const red = cp.format_styled_from_shorthand( "a %R%red%N% word" );
const h_red = cp.format_history( red, 5, 5 );
const h_gone = cp.format_history_record( h_red, cp.format_styled_edit( red, "a  word" ), 2, 2, "other", 0 );

check( "- a red word deleted comes back red", sty( cp.format_history_undo( h_gone ).state.chars ), "a {} red{\"fg\":\"R\"}  word{}" );
check( "- something new after an undo drops what could have been redone", cp.format_history_redo( cp.format_history_record(
 u1.history, cp.format_styled_edit( u1.state.chars, "the node!" ), 9, 9, "other", 9500 ) ), null );
check( "- a change that changes nothing only moves the selection", [ cp.format_history_record( h_red, red, 1, 3, "type", 0 ).states.length,
 cp.format_history_record( h_red, red, 1, 3, "type", 0 ).states[ 0 ].start ], [ 1, 1 ] );

check( "trimmed as the words are - styles kept", [ cp.format_styled_text( cp.format_styled_trim( cp.format_styled_edit( [ ], "  hi there \n" ) ) ),
 cp.format_styled_trim( cp.format_styled_edit( [ ], " \n " ) ).length ], [ "hi there", 0 ] );

// NOTE: Desktop notifications (2026-10-20) - the chat only, who and where, never what was said.
const n_rooms = [ { room: "0000004", name: "Suite Posts", unread: 0 }, { room: "0000007", name: "/admin/verify-a", unread: 1 },
 { room: "0000009", name: "Ledger Ops", unread: 0 } ];
check( "the chat open here - its mark just left, or a minute old", [ cp.chat_mark_fresh( "1000000", 1000000 ), cp.chat_mark_fresh( "1000000", 1060000 ) ],
 [ true, true ] );
check( "- gone, never there, or not a time", [ cp.chat_mark_fresh( "1000000", 1090000 ), cp.chat_mark_fresh( null, 1000000 ),
 cp.chat_mark_fresh( "x", 1000000 ), cp.chat_mark_fresh( "2000000", 1000000 ) ], [ false, false, false, false ] );

// NOTE: Two pages looking, each by itself.
const n_told = [ { room: "0000004", tag: "room-0000004" }, { room: "0000011", invite: true, tag: "invite-0000011" } ];
const n_once = cp.notes_untold( { }, n_told, { "0000004": 7 }, 1000000 );
const n_told_of = function( due ) { return due.notes.map( function( note ) { return note.tag; } ); };
check( "told of by one page - all of them the first time", n_told_of( n_once ), [ "room-0000004", "invite-0000011" ] );
check( "- not again by the other, a minute behind", n_told_of( cp.notes_untold( n_once.told, n_told, { "0000004": 7 }, 1060000 ) ), [ ] );
check( "- but another message in the room", n_told_of( cp.notes_untold( n_once.told, n_told, { "0000004": 8 }, 1060000 ) ), [ "room-0000004" ] );
check( "- the same total long after is news, and the old forgotten", [ n_told_of( cp.notes_untold( n_once.told, n_told, { "0000004": 7 }, 1120000 ) ),
 cp.notes_untold( n_once.told, [ ], { }, 1120000 ).told ], [ [ "room-0000004", "invite-0000011" ], { } ] );
check( "whose names notifications could say - in direct messages and inviting, each once, not one's own", cp.notify_people(
 [ { room: "0000004", name: "Suite Posts" }, { room: "0000005", name: "/verify-a/verify-b" }, { room: "0000006", name: "/verify-c/verify-a" } ],
 [ { room: "0000011", name: "Planning", inviter: "verify-b" }, { room: "0000012", name: "/verify-d/verify-a", inviter: "verify-d" } ], "verify-a" ),
 [ "verify-b", "verify-c", "verify-d" ] );
check( "- no rooms", cp.notify_people( null, null, "verify-a" ), [ ] );

const n_first = cp.notifications_due( null, n_rooms, [ ], "0000009", "verify-a", true );

check( "notifications - nothing on the first look, only what it saw", [ n_first.notes, n_first.seen.unread[ "0000007" ] ], [ [ ], 1 ] );

const n_later = cp.notifications_due( n_first.seen, [ { room: "0000004", name: "Suite Posts", unread: 3 },
 { room: "0000007", name: "/admin/verify-a", unread: 2 }, { room: "0000009", name: "Ledger Ops", unread: 5 } ],
 [ { room: "0000011", name: "Planning", inviter: "admin" }, { room: "0000012", name: "/verify-a/carol", inviter: "carol" } ], "0000009", "verify-a", true );

check( "- a room's unread up, by its name; a conversation by its person; the open room left to its messages", n_later.notes.slice( 0, 2 ),
 [ { room: "0000004", tag: "room-0000004", title: "Suite Posts", body: "3 new messages" },
 { room: "0000007", tag: "room-0000007", title: "admin", body: "2 new messages" } ] );
check( "- an invitation to a room, and a request for a conversation", n_later.notes.slice( 2 ),
 [ { room: "0000011", invite: true, tag: "invite-0000011", title: "Planning", body: "Invitation from admin" },
 { room: "0000012", invite: true, tag: "invite-0000012", title: "carol", body: "Wants to start a conversation" } ] );
check( "- nothing again for what was seen, or a count that went down", cp.notifications_due( n_later.seen,
 [ { room: "0000004", name: "Suite Posts", unread: 0 } ], [ { room: "0000011", name: "Planning", inviter: "admin" } ], "", "verify-a", true ).notes, [ ] );
check( "- the open room, the tab hidden (nothing read): by how far its total went up, as its unread need not move", [
 cp.notifications_due( { unread: { "0000009": 1 }, total: { "0000009": 40 }, invited: { }, invites_known: true },
 [ { room: "0000009", name: "Ledger Ops", unread: 1, total: 42 } ], [ ], "0000009", "verify-a", true, true ).notes,
 cp.notifications_due( { unread: { "0000009": 1 }, total: { "0000009": 40 }, invited: { }, invites_known: true },
 [ { room: "0000009", name: "Ledger Ops", unread: 1, total: 42 } ], [ ], "0000009", "verify-a", true, false ).notes ],
 [ [ { room: "0000009", tag: "room-0000009", title: "Ledger Ops", body: "2 new messages" } ], [ ] ] );

// NOTE: Invitations are read after the first room list (found testing - every one waiting notified on signing in).
const n_unread_only = cp.notifications_due( null, n_rooms, [ ], "", "verify-a", false );
const n_waiting = cp.notifications_due( n_unread_only.seen, n_rooms, [ { room: "0000011", name: "Planning", inviter: "admin" } ], "", "verify-a", true );

check( "- invitations not yet read, then read: those waiting are not news", [ n_unread_only.notes, n_waiting.notes ], [ [ ], [ ] ] );
check( "- one that comes after, is", cp.notifications_due( n_waiting.seen, n_rooms, [ { room: "0000011", name: "Planning", inviter: "admin" },
 { room: "0000013", name: "Garden", inviter: "carol" } ], "", "verify-a", true ).notes.map( n => n.title ), [ "Garden" ] );

check( "the open room's new messages - who, never what", [ cp.messages_notification( [ { kind: "chat", sender: "admin", text: "secret plans" } ],
 "verify-a", "0000004", "Suite Posts" ), cp.messages_notification( [ { kind: "chat", sender: "admin", text: "a" }, { kind: "chat", sender: "carol", text: "b" },
 { kind: "chat", sender: "admin", text: "c" } ], "verify-a", "0000007", "/admin/verify-a" ) ],
 [ { room: "0000004", tag: "room-0000004", title: "Suite Posts", body: "New message from admin" },
 { room: "0000007", tag: "room-0000007", title: "admin", body: "3 new messages from admin, carol" } ] );
check( "- not for one's own, a system line, or a deleted one", cp.messages_notification( [ { kind: "chat", sender: "verify-a", text: "mine" },
 { kind: "system", sender: "admin", text: "joined" }, { kind: "chat", sender: "admin", text: "  ", deleted: true } ],
 "verify-a", "0000004", "Suite Posts" ), null );
// NOTE: Every read brings the room's pinned messages again (found by review) - not news; nor a line not after where the read began.
check( "- nor a pinned message, brought by every read, nor one not after the read's start", cp.messages_notification( [
 { kind: "chat", sender: "admin", text: "pinned", pinned: true, unique: "20261020120000000" },
 { kind: "chat", sender: "admin", text: "older", unique: "20261020110000000" } ], "verify-a", "0000004", "Suite Posts", "20261020115900000" ), null );
check( "- a new one after the read's start, still", cp.messages_notification( [ { kind: "chat", sender: "admin", text: "new", unique: "20261020120100000" } ],
 "verify-a", "0000004", "Suite Posts", "20261020115900000" ).body, "New message from admin" );

check( "the switch's line, as the browser allows", [ cp.notify_status_text( "on", "ok" ), cp.notify_status_text( "off", "ok" ),
 cp.notify_status_text( "", "ok" ), cp.notify_status_text( "on", "insecure" ), cp.notify_status_text( "on", "blocked" ),
 cp.notify_status_text( "", "unsupported" ), cp.notify_status_text( "off", "dismissed" ) ],
 [ "On - who and where, never what was said.", "Off", "Off", "Not available here - notifications need the node's https address.",
 "Blocked for this site - allow notifications in the browser's site settings, then turn them on here.", "This browser does not offer notifications.",
 "Not turned on - the browser's question was closed without an answer. Turn them on again to be asked." ] );
check( "- and its word in the account menu", [ cp.notify_menu_word( true, "ok" ), cp.notify_menu_word( false, "ok" ),
 cp.notify_menu_word( false, "insecure" ) ], [ "On", "Off", "Unavailable" ] );
check( "- offered once: not asked yet, and the browser can", [ cp.notify_offer_bar( "", "ok" ), cp.notify_offer_bar( "off", "ok" ),
 cp.notify_offer_bar( "", "insecure" ), cp.notify_offer_bar( "", "blocked" ) ], [ true, false, false, false ] );
check( "kept per account, by name", cp.account_storage_key( cp.c_storage_notify_by_name, "verify-a", false ), "cws.notify@verify-a" );

// NOTE: Reactions (2026-10-28 and 29) - "ian" is 4b573f, "maya" 159e43 (six hex of the SHA-256 of the name, from the eleventh).
check( "reactions read", cp.parse_reactions( "014b573fx159e43xo02159e43x" ), [ { code: "01", people: [ "4b573f", "159e43" ] },
 { code: "02", people: [ "159e43" ] } ] );
check( "- only exactly their form", [ cp.parse_reactions( "" ), cp.parse_reactions( "01" ), cp.parse_reactions( "014b573f" ),
 cp.parse_reactions( "014b573fxo" ), cp.parse_reactions( "104b573fx" ), cp.parse_reactions( "014B573Fx" ), cp.parse_reactions( "nice 014b573fx" ) ],
 [ null, null, null, null, null, null, null ] );
// NOTE: Moved from one reaction to an earlier one, the node leaves the later with nobody in it (2026-10-31) - left out, not all lost.
check( "- one with nobody left in it, left out", [ cp.parse_reactions( "05aaaaaaxo09" ), cp.parse_reactions( "01o05aaaaaaxo09" ),
 cp.parse_reactions( "01o09" ) ],
 [ [ { code: "05", people: [ "aaaaaa" ] } ], [ { code: "05", people: [ "aaaaaa" ] } ], null ] );
check( "- after a tab, on their message's line (2026-10-29)", cp.parse_fetch_response( "maya+1 ian+1\n1793192805000 maya  well done\t014b573fx\n"
 + "1793192806000 ian  thanks" ).messages.map( function( m ) { return [ m.text, m.reactions || null ]; } ),
 [ [ "well done", [ { code: "01", people: [ "4b573f" ] } ] ], [ "thanks", null ] ] );
check( "- an encrypted one's apart from it, so it can still be opened", cp.parse_message_line( "1793192805000 maya  XAbCd+/==\t09159e43x" ).text,
 "X\rAbCd+/==" );
check( "- after a message with a line break", cp.parse_message_line( "1793192805000 maya  two\\nlines\t094b573fx" ), { kind: "chat",
 unique: "1793192805000", sender: "maya", edited: false, private: false, text: "two\nlines", reactions: [ { code: "09", people: [ "4b573f" ] } ] } );
check( "- a message only ending like them, or with a tab typed, is words", [ cp.parse_message_line( "1793192805000 maya  well done 014b573fx" ).text,
 cp.parse_message_line( "1793192805000 maya  well done\\t014b573fx" ).text, cp.parse_message_line( "1793192805000 maya  well done\\t014b573fx" ).reactions ],
 [ "well done 014b573fx", "well done\t014b573fx", undefined ] );
check( "- none, none shown", cp.parse_message_line( "1793192805000 maya  plain" ).reactions, undefined );

check( "reactions as shown - who, how many, one's own", cp.reaction_chips( cp.parse_reactions( "014b573fx159e43xo02aaaaaax" ), "4b573f",
 { "159e43": "maya" } ), [ { code: "01", emoji: "👍", count: 2, mine: true, label: "Thumbs up - you and maya" },
 { code: "02", emoji: "👎", count: 1, mine: false, label: "Thumbs down - someone" } ] );
check( "reacting - given, the same again taken off, another replacing it", [
 cp.apply_reaction( [ ], "01", "4b573f" ),
 cp.apply_reaction( [ { code: "01", people: [ "4b573f" ] } ], "01", "4b573f" ),
 cp.apply_reaction( [ { code: "01", people: [ "159e43", "4b573f" ] } ], "09", "4b573f" ),
 cp.apply_reaction( [ { code: "05", people: [ "159e43" ] } ], "01", "4b573f" ) ], [
 [ { code: "01", people: [ "4b573f" ] } ], [ ],
 [ { code: "01", people: [ "159e43" ] }, { code: "09", people: [ "4b573f" ] } ],
 [ { code: "01", people: [ "4b573f" ] }, { code: "05", people: [ "159e43" ] } ] ] );
check( "- sent as an edit to its digits", cp.reaction_options( "1793192805000", "07" ), "for=1793192805000;text=07" );

// NOTE: Polls (2026-10-31) - an ordinary message, a vote a reaction to it.
heading( "polls" );

var poll_written = cp.poll_text( "  Lunch on\nFriday? ", [ "Pizza", "", "  Sushi  rolls ", "Salad" ] );

// NOTE: Lettered, not the reactions' emoji (2026-10-31: a serious question would not suit them) - A votes with "00", B "01".
check( "a poll's message - the question, then each option after its letter, one line each, empty ones left out", poll_written,
 "📊 Lunch on Friday?\nA) Pizza\nB) Sushi rolls\nC) Salad" );
check( "- read back as a poll", cp.parse_poll( poll_written ), { question: "Lunch on Friday?", options: [ { code: "00", letter: "A", label: "Pizza" },
 { code: "01", letter: "B", label: "Sushi rolls" }, { code: "02", letter: "C", label: "Salad" } ] } );
// NOTE: Posted with the console's prompt prefix (2026-11-07) - after "P\r", which the web session takes off; read back as ordinary.
check( "- posted after \"P\\r\", as written or as sealed", [ cp.poll_sent( "📊 Lunch?\nA) Pizza" ), cp.poll_sent( "X\rAb" ) ],
 [ "P\r📊 Lunch?\nA) Pizza", "P\rX\rAb" ] );
check( "- read back with its prompt prefix as a poll, and sealed as the chat seals one", [
 cp.parse_poll( cp.parse_message_line( "1793900000007 admin ? 📊 Lunch?\\nA) Pizza\\nB) Sushi" ).text ) !== null,
 cp.parse_message_line( "1793900000008 admin ?XAb" ).text ], [ true, "X\rAb" ] );
check( "- ten at most, A to J, each its reaction in turn", cp.parse_poll( cp.poll_text( "Which?", "abcdefghij".split( "" ) ) ).options.map( function( o )
 { return o.letter + o.code; } ).join( " " ), "A00 B01 C02 D03 E04 F05 G06 H07 I08 J09" );
check( "not a poll - plain words, one option, a line with no letter, letters out of order, no question", [ cp.parse_poll( "Lunch?" ),
 cp.parse_poll( "📊 Lunch?\nA) Pizza" ), cp.parse_poll( "📊 Lunch?\nA) Pizza\nSushi" ), cp.parse_poll( "📊 Lunch?\nA) Pizza\nC) Sushi" ),
 cp.parse_poll( "📊 \nA) Pizza\nB) Sushi" ) ], [ null, null, null, null, null ] );

check( "what is wrong with one - none, no question, too few, too many, the same twice", [ cp.poll_problem( "Lunch?", [ "Pizza", "Sushi" ] ),
 cp.poll_problem( " ", [ "Pizza", "Sushi" ] ), cp.poll_problem( "Lunch?", [ "Pizza", " " ] ), cp.poll_problem( "Lunch?", "abcdefghijk".split( "" ) ),
 cp.poll_problem( "Lunch?", [ "Pizza", "pizza" ] ) ], [ "", "Write the question.", "Give at least two options.",
 "At most 10 options.", "Two options are the same." ] );

var poll_read = cp.parse_poll( poll_written );
var poll_votes = cp.poll_results( poll_read, [ { code: "00", people: [ "aaaaaa", "bbbbbb" ] }, { code: "02", people: [ "cccccc" ] },
 { code: "07", people: [ "dddddd" ] } ], "cccccc" );

check( "the votes - counts and shares, one's own, the leader; a reaction that is no option left out", [ poll_votes.total, poll_votes.votes,
 poll_votes.options.map( function( o ) { return o.count + ":" + o.percent + ( o.mine ? ":mine" : "" ) + ( o.leading ? ":leads" : "" ); } ) ],
 [ 3, "3 votes", [ "2:67:leads", "0:0", "1:33:mine" ] ] );
check( "- none yet", [ cp.poll_results( poll_read, [ ], "x" ).votes,
 cp.poll_results( poll_read, [ ], "x" ).options.some( function( o ) { return o.leading; } ) ],
 [ "0 votes", false ] );

// NOTE: The poll review (2026-11-03) - quick choices for the close, how long is left, how many have voted, and who won.
var poll_now = new Date( 2026, 10, 3, 13, 22, 10 );
var poll_late = new Date( 2026, 10, 3, 16, 30, 0 );
var at_unix = function( y, mo, d, h, mi ) { return Math.floor( new Date( y, mo, d, h, mi, 0 ).getTime( ) / 1000 ); };

check( "when voting closes - in an hour and in a week rounded up to five minutes, five today, nine tomorrow", cp.poll_close_choices( poll_now ), [
 { key: "hour", label: "In 1 hour", unix: at_unix( 2026, 10, 3, 14, 25 ) }, { key: "today", label: "Today 17:00", unix: at_unix( 2026, 10, 3, 17, 0 ) },
 { key: "tomorrow", label: "Tomorrow 9:00", unix: at_unix( 2026, 10, 4, 9, 0 ) },
 { key: "week", label: "In a week", unix: at_unix( 2026, 10, 10, 13, 25 ) } ] );
check( "- five today left out once it is less than an hour off", cp.poll_close_choices( poll_late ).map( function( c ) { return c.key; } ),
 [ "hour", "tomorrow", "week" ] );
check( "how long, in words", [ cp.duration_text( 40 * 60 ), cp.duration_text( 3600 ), cp.duration_text( 3 * 3600 + 40 * 60 ),
 cp.duration_text( 53 * 3600 ), cp.duration_text( 9 * 86400 + 3600 ), cp.duration_text( 5 ) ],
 [ "40 minutes", "1 hour", "3 hours 40 minutes", "2 days 5 hours", "9 days", "1 minute" ] );
check( "the close said - when, and how long until then; one passed", [ cp.poll_close_said( at_unix( 2026, 10, 3, 17, 0 ), poll_now ),
 cp.poll_close_said( at_unix( 2026, 10, 3, 12, 0 ), poll_now ) ], [ "Closes today 17:00 - in 3 hours 38 minutes",
 "That time has passed - choose a later one." ] );
check( "the line under a poll - how many of how many have voted, and how long is left", [
 cp.poll_status_text( 4, 6, at_unix( 2026, 10, 3, 17, 0 ), poll_now ), cp.poll_status_text( 1, 6, at_unix( 2026, 10, 3, 17, 0 ), poll_now ),
 cp.poll_status_text( 3, 0, 0, poll_now ), cp.poll_status_text( 5, 6, at_unix( 2026, 10, 3, 12, 0 ), poll_now ) ], [
 "4 of 6 have voted · closes in 3 hours 38 minutes", "1 of 6 has voted · closes in 3 hours 38 minutes", "3 votes",
 "5 of 6 have voted · voting has closed" ] );
check( "a poll started, said as one notice - from its close; none for anything else", [ cp.poll_start_notice( "set to " + close_notice_at ),
 cp.poll_start_notice( "set to soon" ), cp.poll_start_notice( "" ) ], [ "started a poll - voting closes 2026-11-07 17:00", "", "" ] );
check( "a poll's room in place of its message box - before voting, voted, its owner", [ cp.poll_bar_text( "today 17:00", "", false ),
 cp.poll_bar_text( "today 17:00", "Pizza", false ), cp.poll_bar_text( "today 17:00", "", true ), cp.poll_bar_text( "", "", false ) ], [
 "Voting is open until today 17:00 - choose an option above.", "You voted for Pizza - choose it again to take your vote back, or another to change it.",
 "Voting is open until today 17:00 - as its owner you can't vote.", "Voting is open - choose an option above." ] );
check( "a room's name from a poll's question - what a name may have, cut at a word to fit; none where nothing would do", [
 cp.poll_room_name( "Where shall we go for the team lunch on Friday?" ), cp.poll_room_name( "2026 budget: yes or no?" ),
 cp.poll_room_name( "Shall we meet at the Thai place, the pizza place, or somewhere else entirely this week?" ), cp.poll_room_name( "Rock & roll?" ),
 cp.poll_room_name( "??" ), cp.poll_room_name( "Hi?" ) ], [ "Where shall we go for the team lunch on Friday", "budget yes or no",
 "Shall we meet at the Thai place the pizza place or", "Rock & roll", "", "" ] );
// NOTE: Each part of the dialog said on its own, in the order shown (2026-11-04).
var poll_t = Math.floor( poll_now.getTime( ) / 1000 );

check( "the poll dialog's problems - everything missing, each said", cp.poll_field_problems( "", [ "", "" ], null, poll_now, { chosen: 0, name: "" } ), {
 question: "Write the question.", options: "Give at least two options.", voters: "Choose who votes - Everyone, or some people.",
 name: "Give its room a name.", closes: "Choose when voting closes." } );
check( "- options the same, a name that cannot be one, a close passed; in an open room no voters or name asked",
 [ cp.poll_field_problems( "Lunch?", [ "Pizza", "pizza" ], poll_t - 5, poll_now, { chosen: 1, name: "1 bad" } ),
 cp.poll_field_problems( "Lunch?", [ "Pizza", "Sushi" ], poll_t + 60, poll_now, null ) ], [ { question: "", options: "Two options are the same.",
 voters: "", name: "5 to 50 letters, digits and spaces (and - + & ( ) '), starting with a letter.",
 closes: "Voting has to close in the future - choose a later time." }, { question: "", options: "", voters: "", name: "", closes: "" } ] );
check( "a closed poll's outcome - the most votes, a tie, none", [ cp.poll_outcome( poll_votes ),
 cp.poll_outcome( cp.poll_results( poll_read, [ { code: "00", people: [ "a" ] }, { code: "01", people: [ "b" ] } ], "x" ) ),
 cp.poll_outcome( cp.poll_results( poll_read, [ ], "x" ) ) ], [ "Most votes: Pizza", "A tie between Pizza and Sushi rolls", "" ] );
check( "the node busy with another message - tried once more", [ cp.is_irc_lock_refusal( "Error: Unable to obtain the system IRC lock (try again later)." ),
 cp.is_irc_lock_refusal( "Error: Maximum message size was exceeded." ), cp.is_irc_lock_refusal( "" ) ], [ true, false, false ] );
check( "- not a room's messages that only say the same words", cp.is_irc_lock_refusal( "admin+1\n1793192805000 admin  Unable to obtain the system"
 + " IRC lock (try again later)." ), false );
check( "the node too busy to answer - its lock, a script or the session's last request; not a session it doesn't know, nor a message", [
 cp.is_busy_refusal( "Error: Script 'irc_join' is busy or currently unavailable." ), cp.is_busy_refusal( "Error: Unable to obtain the system IRC lock"
 + " (try again later)." ), cp.is_busy_refusal( "Error: Web session is currently busy (try again shortly)." ),
 cp.is_busy_refusal( "Error: This web session is not valid (or has expired)." ), cp.is_busy_refusal( "" ),
 cp.is_busy_refusal( "admin+1\n1793192805000 admin  Script 'irc_join' is busy" ) ], [ true, true, true, false, false, false ] );

const busy_of = ( script ) => "Error: Script '" + script + "' is busy or currently unavailable.";
const busy_room = "http://node/ciyam/messages/0000123?format=text";
check( "a message refused as the node was busy - tried again only where it had not gone in", [ "irc_send_message", "irc_join", "irc_fetch_messages",
 "irc_add_room" ].map( script => cp.busy_refusal_next( busy_of( script ), "POST", busy_room ) )
 .concat( cp.busy_refusal_next( "Error: Unable to obtain the system IRC lock (try again later).", "POST", busy_room ) ),
 [ "again", "sent", "sent", "", "again" ] );
check( "- a join and a room's first read tried again; what is only new, and the rooms, left to the next poll", [ busy_room + "&options=from%3Dabcdef",
 busy_room + "&options=from%3D%400%3Bextra%3DENHANCED", busy_room + "&options=from%3D%401798511012001", "http://node/ciyam/messages/0000000?format=text" ]
 .map( url => cp.busy_refusal_next( busy_of( "irc_join" ), "GET", url ) ), [ "again", "again", "", "" ] );
check( "- a new room refused as the node was busy", [ busy_of( "irc_add_room" ), busy_of( "irc_join" ), "0000123-abc", null ]
 .map( cp.is_room_refused_busy ), [ true, false, false, false ] );
check( "- its name taken told apart", [ "Error: Room 'Lunch' already exists.", busy_of( "irc_add_room" ), "" ].map( cp.is_room_name_taken ),
 [ true, false, false ] );
check( "- made, but not all that follows done", [ "0000123-abc\nError: Maximum size for 'irc' items may not be exceeded.", "0000123-abc",
 busy_of( "irc_add_room" ), "" ].map( cp.error_after_first_line ), [ "Error: Maximum size for 'irc' items may not be exceeded.", "", "", "" ] );
check( "people invited in groups the node takes", [ 0, 1, 40, 41, 257 ].map( count =>
 cp.invite_groups( Array.from( { length: count }, ( x, i ) => "u" + i ) ).map( group => group.length ).join( "," ) ),
 [ "", "1", "40", "40,1", "40,40,40,40,40,40,17" ] );
check( "- those invited to it already told apart", [ "Error: Invalid attempt to invite 'user-b' to room '0000123'.", busy_of( "irc_add_room" ), "" ]
 .map( cp.is_already_invited ), [ true, false, false ] );
check( "- a room changed or left tried again - but not one changed already", [ [ "irc_add_room", "PATCH" ], [ "irc_join", "PATCH" ],
 [ "irc_send_message", "PATCH" ], [ "irc_join", "DELETE" ], [ "irc_send_message", "DELETE" ] ]
 .map( asked => cp.busy_refusal_next( busy_of( asked[ 0 ] ), asked[ 1 ], busy_room ) ), [ "again", "", "sent", "again", "sent" ] );
check( "- nor where the lock leaves it unknown", [ "PATCH", "DELETE" ].map( method =>
 cp.busy_refusal_next( "Error: Unable to obtain the system IRC lock (try again later).", method, busy_room ) ), [ "", "" ] );
check( "- people invited again, as none were", [ busy_of( "irc_add_room" ), busy_of( "irc_send_message" ), "Error: Unable to obtain the system IRC lock"
 + " (try again later).", "Error: Invalid attempt to invite 'user-b' to room '0000123'." ].map( response =>
 cp.busy_refusal_next( response, "PATCH", busy_room + "&options=for%3Duser-b" ) ), [ "again", "again", "again", "" ] );
check( "- nothing else", [ cp.busy_refusal_next( "admin+1", "GET", busy_room ), cp.busy_refusal_next( null, "POST", busy_room ),
 cp.busy_refusal_next( busy_of( "irc_send_message" ), "PUT", busy_room ) ], [ "", "", "" ] );

// NOTE: (2026-12-25) - the connection lost and found again.
check( "a sign in tried again as the node is busy - said", cp.sign_in_progress( "busy", null, "" ), { text: "The node is busy - trying again…", fraction: null } );
check( "a session gone from the node told apart from any other refusal, or words in a message", [ cp.is_session_over(
 "Error: This web session is not valid (or has expired)." ), cp.is_session_over( "Error: No current session exists." ),
 cp.is_session_over( "Error: Timed out waiting for web session response." ), cp.is_session_over( "" ), cp.is_session_over( null ),
 cp.is_session_over( "admin+1\n1793192805000 admin  Error: This web session is not valid" ) ], [ true, true, false, false, false, false ] );
check( "a lost node tried every 5 seconds for a minute, then less often, to every 30", [ 0, 11, 12, 23, 24, 36, 1000 ].map( cp.reconnect_wait_ms ),
 [ 5000, 5000, 10000, 10000, 20000, 30000, 30000 ] );
check( "when the node started, from how long it has been up", [ "29s", "10h 4m 29s\n", "2d 0h 0m 1s", "", "Error: no", null ].map(
 function( text ) { return cp.node_started_at( text, 1000000000 ); } ), [ 999971000, 963731000, 827199000, 0, 0, 0 ] );
check( "the account last signed in here, only as it is kept", [ "{\"pin\":\"20401\"}", "{\"pin\":\"20401\",\"out\":true}", "{\"pin\":\"x\"}", "20401",
 "", null ].map( cp.parse_last_account ), [ { pin: "20401", out: false }, { pin: "20401", out: true }, null, null, null, null ] );
check( "a message as drawn, but for its reactions - changed when edited, deleted or pinned since", [
 cp.message_state( { text: "hi", reactions: [ { code: "01", people: [ "4b573f" ] } ] } ) === cp.message_state( { text: "hi" } ),
 cp.message_state( { text: "hi" } ) === cp.message_state( { text: "hi!", edited: true } ),
 cp.message_state( { text: "  ", edited: true, deleted: true } ) === cp.message_state( { text: "  ", edited: true } ),
 cp.message_state( { text: "hi" } ) === cp.message_state( { text: "hi", pinned: true } ) ], [ true, false, false, false ] );
check( "- on someone else's message only, not deleted - one for some only too (2026-11-05)", [
 cp.can_react( { kind: "chat", sender: "maya" }, "ian" ), cp.can_react( { kind: "chat", sender: "ian" }, "ian" ),
 cp.can_react( { kind: "system", sender: "maya" }, "ian" ), cp.can_react( { kind: "chat", sender: "maya", deleted: true }, "ian" ),
 cp.can_react( { kind: "chat", sender: "maya", private: true }, "ian" ), cp.can_react( { kind: "chat", sender: "maya" }, "" ) ],
 [ true, false, false, false, true, false ] );
check( "- nor on one between two as a direct message is (2026-11-06)",
 cp.can_react( { kind: "chat", sender: "maya", private: true, pair: "ian" }, "ian" ), false );

console.log( "" );
console.log( "Private messages between two, posted \"for=~<other>\" (2026-11-06):" );

check( "the sender \"_<sender>_<other>_\" read as the two", [ cp.paired_sender( "_admin_verify-a_" ), cp.paired_sender( "_ian_maya2_" ) ],
 [ { sender: "admin", other: "verify-a" }, { sender: "ian", other: "maya2" } ] );
check( "- not any other sender", [ cp.paired_sender( "admin" ), cp.paired_sender( "_admin_verify-a" ), cp.paired_sender( "_admin__" ),
 cp.paired_sender( "_Admin_maya_" ), cp.paired_sender( "_a_b_c_" ), cp.paired_sender( "" ) ], [ null, null, null, null, null, null ] );
check( "a fetched line from one - its sender, who it is between, and private", ( function( )
{
   var line = cp.parse_message_line( "1793954655000 _admin_verify-a_ !Xabc\rdef\rghi" );

   return [ line.sender, line.pair, line.private, line.text ];
} )( ), [ "admin", "verify-a", true, "X\rabc\rdef\rghi" ] );
check( "- an ordinary line has no pair", cp.parse_message_line( "1793954655000 admin  hi" ).pair, undefined );
check( "- one deleted by its sender (edited to blank)", ( function( )
{
   var line = cp.parse_message_line( "1793954655000 _admin_verify-a_* !   " );

   return [ line.sender, line.pair, line.private, line.edited, line.text.trim( ) ];
} )( ), [ "admin", "verify-a", true, true, "" ] );
check( "posted to one person as between the two", cp.paired_for( "verify-a" ), "~verify-a" );

// ---- Calls (2026-11-13) - set up with sealed messages in a direct message, the description compressed and split
var call_data = new Array( 2141 ).join( "A" );
var call_msg = function( at, from, kind, data ) { return cp.call_messages( "0a1b2c3d", at, from, kind, data ); };
var call_offer = call_msg( 1794000000, "maya", "offer", call_data );
check( "a call's offer split - each part small enough to seal, and in order", [ call_offer.length,
 call_offer.every( function( t ) { return new TextEncoder( ).encode( t ).length <= 1000; } ), call_offer[ 0 ].split( " " ).slice( 0, 6 ).join( " " ),
 call_offer[ 2 ].split( " " ).slice( 4, 6 ).join( " " ) ], [ 3, true, "☎call 0a1b2c3d 1794000000 maya offer 1/3", "offer 3/3" ] );
check( "- an end has no data, in one part", call_msg( 1794000000, "admin", "end", "" ), [ "☎call 0a1b2c3d 1794000000 admin end 1/1" ] );
check( "- read back, with who sent it", cp.parse_call_message( call_offer[ 1 ] ), { id: "0a1b2c3d", at: 1794000000, from: "maya", kind: "offer",
 part: 2, parts: 3, data: call_data.substring( 900, 1800 ) } );
check( "- not a call: ordinary text, a kind not known, a part past the last, too many parts, a short id, no sender", [ cp.is_call_message( "call me" ),
 cp.is_call_message( "☎call 0a1b2c3d 1794000000 maya ring 1/1" ), cp.is_call_message( "☎call 0a1b2c3d 1794000000 maya offer 4/3 AA" ),
 cp.is_call_message( "☎call 0a1b2c3d 1794000000 maya offer 1/13 AA" ), cp.is_call_message( "☎call 0a1b2c 1794000000 maya end 1/1" ),
 cp.is_call_message( "☎call 0a1b2c3d 1794000000 end 1/1" ) ], [ false, false, false, false, false, false ] );

var call_seen = function( sender, texts ) { return texts.map( function( text ) { return { sender: sender, text: text }; } ); };
var call_answer = call_msg( 1794000005, "admin", "answer", "BBBB" );
check( "a call's state - the offer joined once every part is there, then its answer", [
 cp.call_states( call_seen( "maya", call_offer.slice( 0, 2 ) ), "admin", "maya", 1794000010 )[ "0a1b2c3d" ].offer,
 cp.call_states( call_seen( "maya", call_offer ), "admin", "maya", 1794000010 )[ "0a1b2c3d" ].offer === call_data,
 cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "admin", call_answer ) ), "admin", "maya", 1794000010 )[ "0a1b2c3d" ] ],
 [ "", true, { id: "0a1b2c3d", caller: "maya", at: 1794000000, offer: call_data, answer: "BBBB", ended: false, declined: false, busy: false,
 renew: "", renew_at: 0, renewed: "", renewed_at: 0 } ] );
check( "- busy, from the one called - not from the caller", [
 cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "admin", call_msg( 1794000002, "admin", "busy", "" ) ) ), "admin", "maya",
 1794000010 )[ "0a1b2c3d" ].busy, cp.call_states( call_seen( "maya", call_offer.concat( call_msg( 1794000002, "maya", "busy", "" ) ) ), "admin",
 "maya", 1794000010 )[ "0a1b2c3d" ].busy ], [ true, false ] );
check( "- the parts in any order, and one sent twice counted once", cp.call_states( call_seen( "maya", [ call_offer[ 2 ], call_offer[ 0 ],
 call_offer[ 0 ], call_offer[ 1 ] ] ), "admin", "maya", 1794000010 )[ "0a1b2c3d" ].offer === call_data, true );
check( "- an answer, or a decline, from the caller themself is not taken; an end from either is", ( function( )
{
   var from_caller = cp.call_states( call_seen( "maya", call_offer.concat( call_msg( 1794000005, "maya", "answer", "BBBB" ) )
    .concat( call_msg( 1794000006, "maya", "decline", "" ) ) ), "admin", "maya", 1794000010 )[ "0a1b2c3d" ];
   var ended = cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "admin", call_msg( 1794000007, "admin", "end", "" ) ) ), "admin",
    "maya", 1794000010 )[ "0a1b2c3d" ];

   return [ from_caller.answer, from_caller.declined, ended.ended ];
} )( ), [ "", false, true ] );
check( "- not taken when the node names someone else as its sender - the caller's own offer shown as the other's does not ring", [
 Object.keys( cp.call_states( call_seen( "maya", call_msg( 1794000000, "admin", "offer", "AAAA" ) ), "admin", "maya", 1794000010 ) ).length,
 cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "admin", call_msg( 1794000005, "maya", "answer", "BBBB" ) ) ), "admin", "maya",
 1794000010 )[ "0a1b2c3d" ].answer ], [ 0, "" ] );
check( "- an answer or end with no offer seen is not a call; nor anyone's but the two; nor an offer gone stale", [
 Object.keys( cp.call_states( call_seen( "admin", call_answer ), "admin", "maya", 1794000010 ) ).length,
 Object.keys( cp.call_states( call_seen( "verify-a", call_msg( 1794000000, "verify-a", "offer", "AAAA" ) ), "admin", "maya", 1794000010 ) ).length,
 Object.keys( cp.call_states( call_seen( "maya", call_offer ), "admin", "maya", 1794000000 + cp.c_call_fresh_seconds + 1 ) ).length ],
 [ 0, 0, 0 ] );
check( "- the call going is taken however long ago it began: its end an hour on", cp.call_states( call_seen( "maya", call_offer )
 .concat( call_seen( "admin", call_msg( 1794003600, "admin", "end", "3600" ) ) ), "admin", "maya", 1794003605, "0a1b2c3d" )[ "0a1b2c3d" ].ended, true );
check( "- two answers, from two devices of the one called, not joined into one", cp.call_states( call_seen( "maya", call_offer ).concat( call_seen(
 "admin", call_msg( 1794000005, "admin", "answer", call_data ).slice( 0, 1 ).concat( call_msg( 1794000006, "admin", "answer", "CCCC" ) ) ) ),
 "admin", "maya", 1794000010 )[ "0a1b2c3d" ].answer, "CCCC" );
// NOTE: When the node posted each (its unique), not the sender's clock (2026-11-17: clocks more than 90 s apart, never rung).
var call_posted = function( sender, texts, unique ) { return texts.map( function( text ) { return { sender: sender, text: text, unique: unique }; } ); };
check( "- how long ago by the node's clock: an offer sealed an hour fast rings, one posted long ago does not", [
 Object.keys( cp.call_states( call_posted( "maya", call_msg( 1794003600, "maya", "offer", "AAAA" ), "1794000002001" ), "admin", "maya",
 1794000010 ) ).length, Object.keys( cp.call_states( call_posted( "maya", call_msg( 1794000000, "maya", "offer", "AAAA" ), "1793990000001" ),
 "admin", "maya", 1794000010 ) ).length, cp.call_states( call_posted( "maya", call_msg( 1794003600, "maya", "offer", "AAAA" ), "1794000002001" ),
 "admin", "maya", 1794000010 )[ "0a1b2c3d" ].at, cp.call_message_seconds( "", 1794000000 ), cp.call_message_seconds( "1794000002001", 0 ) ],
 [ 1, 0, 1794000002, 1794000000, 1794000002 ] );
check( "- a message sealed long before the node posted it not taken - an old offer posted again; a device's clock an hour out is", [
 Object.keys( cp.call_states( call_posted( "maya", call_msg( 1793990000, "maya", "offer", "AAAA" ), "1794000002001" ), "admin", "maya",
 1794000010 ) ).length, Object.keys( cp.call_states( call_posted( "maya", call_msg( 1794003500, "maya", "offer", "AAAA" ), "1794000002001" ),
 "admin", "maya", 1794000010 ) ).length ], [ 0, 1 ] );
check( "- a renewal from the caller, its answer from the one called - the latest of each; not the other way round", ( function( )
{
   var renewed = cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "admin", call_answer ) )
    .concat( call_seen( "maya", call_msg( 1794000100, "maya", "renew", "R1" ) ) ).concat( call_seen( "maya", call_msg( 1794000200, "maya", "renew", "R2" ) ) )
    .concat( call_seen( "admin", call_msg( 1794000201, "admin", "renewed", "S2" ) ) ), "admin", "maya", 1794000210, "0a1b2c3d" )[ "0a1b2c3d" ];
   var wrong = cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "admin", call_msg( 1794000100, "admin", "renew", "R1" ) ) )
    .concat( call_seen( "maya", call_msg( 1794000101, "maya", "renewed", "S1" ) ) ), "admin", "maya", 1794000110, "0a1b2c3d" )[ "0a1b2c3d" ];
   var older = cp.call_states( call_seen( "maya", call_offer ).concat( call_seen( "maya", call_msg( 1794000200, "maya", "renew", "R2" ) ) )
    .concat( call_seen( "maya", call_msg( 1794000100, "maya", "renew", "R1" ) ) ), "admin", "maya", 1794000210, "0a1b2c3d" )[ "0a1b2c3d" ];
   return [ renewed.renew, renewed.renew_at, renewed.renewed, renewed.renewed_at, wrong.renew, wrong.renewed, older.renew ];
} )( ), [ "R2", 1794000200, "S2", 1794000201, "", "", "R2" ] );
check( "- a call given up for the other's, the two calling at once, has no line of its own", cp.call_line_text( cp.parse_call_message(
 "☎call 0a1b2c3d 1794000000 maya end 1/1 crossed" ) ), "" );
check( "- renewals not shown", [ "☎call 0a1b2c3d 1794000000 maya renew 1/1 AAAA", "☎call 0a1b2c3d 1794000000 admin renewed 1/1 BBBB" ].map(
 function( text ) { return cp.call_line_text( cp.parse_call_message( text ) ); } ), [ "", "" ] );
var lk_key = "q83vEjRWeJCrze8SNFZ4kKvN7xI0VniQq83vEjRWeJA=";
check( "a call through LiveKit (2026-12-01) - its offer the call's media key after \"=\", its answer \"=\" alone", [ cp.call_livekit_offer( lk_key ),
 cp.call_livekit_key( cp.call_livekit_offer( lk_key ) ), cp.is_livekit_call_offer( "=" + lk_key ), cp.c_call_livekit_mark ],
 [ "=" + lk_key, lk_key, true, "=" ] );
check( "- a description (peer to peer) has no key, nor does a key of the wrong length or kind", [ cp.call_livekit_key( "eJzLSM3JyQcABiwCFQ==" ),
 cp.is_livekit_call_offer( "eJzLSM3JyQcABiwCFQ==" ), cp.call_livekit_key( "=" + lk_key.substring( 1 ) ), cp.call_livekit_key( "=" + lk_key + "A" ),
 cp.call_livekit_key( "=" + lk_key.replace( "q", "-" ) ), cp.call_livekit_key( "=" ), cp.call_livekit_key( null ) ],
 [ "", false, "", "", "", "", "" ] );
check( "- the offer and answer as call messages, read back whole", [ cp.parse_call_message( call_msg( 1794000000, "maya", "offer",
 cp.call_livekit_offer( lk_key ) )[ 0 ] ).data, cp.parse_call_message( call_msg( 1794000000, "admin", "answer", "=" )[ 0 ] ).data ],
 [ "=" + lk_key, "=" ] );
check( "a voice call through LiveKit (2026-12-09) - its key after \"==\", read back whole; a video call's not voice", [ cp.call_livekit_offer( lk_key, true ),
 cp.call_livekit_key( cp.call_livekit_offer( lk_key, true ) ), cp.call_livekit_voice( cp.call_livekit_offer( lk_key, true ) ),
 cp.call_livekit_voice( cp.call_livekit_offer( lk_key ) ), cp.is_livekit_call_offer( cp.call_livekit_offer( lk_key, true ) ),
 cp.parse_call_message( call_msg( 1794000000, "maya", "offer", cp.call_livekit_offer( lk_key, true ) )[ 0 ] ).data, cp.call_livekit_voice( "=" ),
 cp.call_livekit_key( "===" + lk_key ) ], [ "==" + lk_key, lk_key, true, false, true, "==" + lk_key, false, "" ] );
check( "- peer to peer, a voice call's description has no video", [ cp.call_description_voice( "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" ),
 cp.call_description_voice( "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n" ), cp.call_description_voice( "" ) ],
 [ true, false, true ] );
check( "- crossing one's own: answered at once only if it asks for no more - a camera, or an address",
 [ [ false, false ], [ false, true ], [ true, false ], [ true, true ] ].map( function( mine )
 {
    return [ [ false, false ], [ false, true ], [ true, false ], [ true, true ] ].map( function( theirs )
    {
       return cp.call_cross_answers( { video: mine[ 0 ], direct: mine[ 1 ] }, { video: theirs[ 0 ], direct: theirs[ 1 ] } );
    } );
 } ),
 [ [ true, false, false, false ], [ true, true, false, false ], [ true, false, true, false ], [ true, true, true, true ] ] );
check( "- the ring: voice or video, or not yet known; peer to peer said", [ cp.call_ring_text( "maya", true, false ), cp.call_ring_text( "maya", false, false ),
 cp.call_ring_text( "maya", null, false ), cp.call_ring_text( "maya", true, true ) ], [ "Voice call from maya", "Video call from maya", "maya is calling",
 "Voice call from maya - peer to peer" ] );
check( "- a camera tried again only if it was busy or slow",
 [ "AbortError", "NotReadableError", "NotAllowedError", "NotFoundError", "" ].map( cp.call_camera_again ),
 [ true, true, false, false, false ] );
check( "- and why the call is without it", [ "AbortError", "NotReadableError", "NotAllowedError", "NotFoundError" ].map( cp.call_no_camera_text ),
 [ "In the call without your camera - it couldn't be started.", "In the call without your camera - another app may be using it.",
 "In the call without your camera - the browser didn't allow it.", "In the call without your camera - none was found." ] );
check( "- the caller's ringing: peer to peer said, and their phone rung", [ cp.call_calling_text( "maya", false, false ),
 cp.call_calling_text( "maya", true, false ), cp.call_calling_text( "maya", true, true ), cp.call_calling_text( "maya", false, true ) ],
 [ "Calling maya…", "Calling maya… - peer to peer", "Calling maya… - peer to peer - ringing their phone too", "Calling maya… - ringing their phone too" ] );
check( "- the call menu: to begin a call, or join one going", [ cp.call_menu_texts( false ), cp.call_menu_texts( true ) ],
 [ { voice: "Voice call", video: "Video call" }, { voice: "Join with voice", video: "Join with video" } ] );
check( "- the other in the LiveKit room, by name or identity", [ cp.call_participant_is( "maya#0a1b2c3d", "maya", "maya" ),
 cp.call_participant_is( "maya#0a1b2c3d", "", "maya" ), cp.call_participant_is( "mayan#0a1b2c3d", "mayan", "maya" ),
 cp.call_participant_is( "admin#11223344", "admin", "maya" ), cp.call_participant_is( "", "", "" ) ], [ true, true, false, false, false ] );
check( "a call's length", [ cp.call_elapsed_text( 0 ), cp.call_elapsed_text( 65 ), cp.call_elapsed_text( 3725 ), cp.call_elapsed_text( -4 ) ],
 [ "0:00", "1:05", "1:02:05", "0:00" ] );
check( "a call's lines in the conversation - the call, a decline, busy, its end with how long; the rest not shown", [ call_offer[ 0 ],
 call_offer[ 1 ], call_answer[ 0 ], "☎call 0a1b2c3d 1794000000 admin decline 1/1", "☎call 0a1b2c3d 1794000000 admin busy 1/1",
 "☎call 0a1b2c3d 1794000000 maya end 1/1 185", "☎call 0a1b2c3d 1794000000 maya end 1/1", "☎call 0a1b2c3d 1794000000 maya end 1/1 failed",
 "hello" ].map( function( text )
{
   return cp.call_line_text( cp.parse_call_message( text ) );
} ), [ "Call", "", "", "Declined the call", "Was on another call", "Call ended · 3:05", "Call not answered", "Call couldn't connect", "" ] );
check( "- a call's end sent by both sides shown once, the first", JSON.stringify( [ cp.call_ends_repeated( [ "0a1b2c3d", "0a1b2c3d",
 "9f8e7d6c", "0a1b2c3d", "9f8e7d6c" ] ), cp.call_ends_repeated( [ ] ), cp.call_ends_repeated( null ) ] ),
 JSON.stringify( [ [ false, true, false, true, true ], [ ], [ ] ] ) );
check( "the node's call relay - STUN and TURN on its own host, with its credentials", JSON.stringify( cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n", "api.ciyam.org" ) ), JSON.stringify( [ { urls: "stun:api.ciyam.org:3478" },
 { urls: "turn:api.ciyam.org:3478?transport=udp", username: "1794043200:maya", credential: "AbCdEfGhIjKlMnOpQrStUvWx+/0=" },
 { urls: "turn:api.ciyam.org:3478?transport=tcp", username: "1794043200:maya", credential: "AbCdEfGhIjKlMnOpQrStUvWx+/0=" } ] ) );
check( "- an address as the page has it, IPv6 in its brackets", [ cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=",
 "192.168.1.20" )[ 1 ].urls, cp.call_relay_servers( "1794043200:maya\r\nAbCdEfGhIjKlMnOpQrStUvWx+/0=", "[fd00::1]" )[ 0 ].urls ],
 [ "turn:192.168.1.20:3478?transport=udp", "stun:[fd00::1]:3478" ] );
check( "- at the relay's own address when the node gives one - not the page's host", [ cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n203.0.113.7", "api.ciyam.org" )[ 1 ].urls, cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n2001:db8::7", "localhost" )[ 0 ].urls, cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\nrelay.example.org", "localhost" ).length ],
 [ "turn:203.0.113.7:3478?transport=udp", "stun:[2001:db8::7]:3478", 0 ] );
check( "- on the relay's own port when the node gives one - after its address, or after an empty line", [ cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n203.0.113.7\n3477", "api.ciyam.org" )[ 2 ].urls, cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n\n3477\n", "api.ciyam.org" )[ 0 ].urls, cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n203.0.113.7\n70000", "api.ciyam.org" ).length, cp.call_relay_servers(
 "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n203.0.113.7\nx", "api.ciyam.org" ).length ],
 [ "turn:203.0.113.7:3477?transport=tcp", "stun:api.ciyam.org:3477", 0, 0 ] );
check( "- \"3478:5349\" (the turn_port setting) - TLS on the second, at the page's host by name only; a bad one, no relay", [
 cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n203.0.113.7\n3478:5349", "api.ciyam.org" ).map( s => s.urls ),
 cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n\n3478:5349", "192.168.1.20" ).length,
 cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n\n3478:5349", "[fd00::1]" ).length,
 [ "3478:", ":5349", "3478:5349:1", "3478:x", "3478:70000" ].map( p => cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n\n"
 + p, "api.ciyam.org" ).length ) ],
 [ [ "stun:203.0.113.7:3478", "turn:203.0.113.7:3478?transport=udp", "turn:203.0.113.7:3478?transport=tcp",
 "turns:api.ciyam.org:5349?transport=tcp" ], 3, 3, [ 0, 0, 0, 0, 0 ] ] );
check( "- spaces at a line's ends read anyway (2026-12-01: a pasted answer had them)", [ cp.call_relay_servers(
 "1794043200:maya  \r\nAbCdEfGhIjKlMnOpQrStUvWx+/0= \r\n 203.0.113.7\t\r\n3477 \r\n", "api.ciyam.org" ).map( s => s.urls ),
 cp.call_relay_servers( " 1794043200:maya \n AbCdEfGhIjKlMnOpQrStUvWx+/0=\n  \n3478:5349 ", "api.ciyam.org" ).length ],
 [ [ "stun:203.0.113.7:3477", "turn:203.0.113.7:3477?transport=udp", "turn:203.0.113.7:3477?transport=tcp" ], 4 ] );
check( "- none when the node has no relay, or answers otherwise, or the host is odd", [ "[none]", "", "Error: This web session is not valid.",
 "1794043200:maya", "1794043200:maya\nnot-base64", "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=\n1.2.3.4\nextra" ].map( function( text )
{
   return cp.call_relay_servers( text, "api.ciyam.org" ).length;
} ).concat( [ cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=", "a b" ).length,
 cp.call_relay_servers( "1794043200:maya\nAbCdEfGhIjKlMnOpQrStUvWx+/0=", "" ).length ] ), [ 0, 0, 0, 0, 0, 0, 0, 0 ] );

check( "a call's description with ways to reach this device, or none gathered (2026-12-01)", [
 "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=candidate:1 1 udp 2122260223 192.168.1.20 50000 typ host\r\n",
 "v=0\na=candidate:2 1 udp 1686052607 203.0.113.7 50001 typ srflx raddr 0.0.0.0 rport 0\n",
 "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=ice-ufrag:abcd\r\n", "v=0\r\ns=a=candidate:1\r\n", "", null ].map( cp.call_has_candidates ),
 [ true, true, false, false, false, false ] );

console.log( "" );
console.log( "group calls" );

check( "a group call's messages - made and read back", [ cp.group_call_message( "0a1b2c3d", 1794043200, "maya", "start" ),
 cp.parse_group_call_message( "☎group 0a1b2c3d 1794043200 maya end" ) ],
 [ "☎group 0a1b2c3d 1794043200 maya start", { id: "0a1b2c3d", at: 1794043200, from: "maya", kind: "end" } ] );
check( "- not one: a one-to-one call's, another kind, a bad id or name, something after it", [
 "☎call 0a1b2c3d 1794043200 maya offer 1/1", "☎group 0a1b2c3d 1794043200 maya ring", "☎group 0a1b2c3 1794043200 maya start",
 "☎group 0a1b2c3d 1794043200 Maya start", "☎group 0a1b2c3d 1794043200 maya start x", "" ].map( cp.is_group_call_message ),
 [ false, false, false, false, false, false ] );

var group_now = 1794043200;
var group_opened = function( list ) { return list.map( function( m ) { return { sender: m[ 0 ], text: m[ 1 ], unique: m[ 2 ] }; } ); };

check( "the call going - begun, by whom and when the node posted it", cp.group_call_going( group_opened( [
 [ "maya", "☎group 0a1b2c3d 1794043100 maya start", "1794043150001" ] ] ), group_now ), { id: "0a1b2c3d", from: "maya", at: 1794043150 } );
check( "- none once ended, by anyone, whichever call it was joined by", [ cp.group_call_going( group_opened( [
 [ "maya", "☎group 0a1b2c3d 1794043100 maya start", "1794043100000" ], [ "tom", "☎group 0a1b2c3d 1794043190 tom end", "1794043190000" ] ] ),
 group_now ), cp.group_call_going( group_opened( [ [ "maya", "☎group 0a1b2c3d 1794043100 maya start", "1794043100000" ],
 [ "tom", "☎group 11111111 1794043101 tom start", "1794043101000" ], [ "maya", "☎group 0a1b2c3d 1794043190 maya end", "1794043190000" ] ] ),
 group_now ) ], [ null, null ] );
check( "- begun again after an end", cp.group_call_going( group_opened( [ [ "maya", "☎group 0a1b2c3d 1794043000 maya start", "1794043000000" ],
 [ "maya", "☎group 0a1b2c3d 1794043050 maya end", "1794043050000" ], [ "tom", "☎group 22222222 1794043100 tom start", "1794043100000" ] ] ),
 group_now ), { id: "22222222", from: "tom", at: 1794043100 } );
check( "- not one sealed as someone else, nor one begun over four hours ago, nor other messages", [ cp.group_call_going( group_opened( [
 [ "tom", "☎group 0a1b2c3d 1794043100 maya start", "1794043100000" ] ] ), group_now ), cp.group_call_going( group_opened( [
 [ "maya", "☎group 0a1b2c3d 1794028700 maya start", "1794028700000" ] ] ), group_now ), cp.group_call_going( group_opened( [
 [ "maya", "hello", "1794043100000" ] ] ), group_now ), cp.group_call_going( null, group_now ) ], [ null, null, null, null ] );
check( "- four hours to the second still going", cp.group_call_going( group_opened( [ [ "maya", "☎group 0a1b2c3d 1794028800 maya start",
 "1794028800000" ] ] ), group_now ) !== null, true );

check( "who may begin a call - anyone where anyone may post; the owner or admin where only the owner may; nobody where none may",
 [ cp.may_start_group_call( "any", "maya", "tom" ), cp.may_start_group_call( "own", "maya", "tom" ), cp.may_start_group_call( "own", "maya", "maya" ),
 cp.may_start_group_call( "own", "maya", "admin" ), cp.may_start_group_call( "none", "maya", "maya" ),
 cp.may_start_group_call( "react", "maya", "maya" ) ], [ true, false, true, true, false, false ] );

var group_maya = { id: "0a1b2c3d", from: "maya", at: 1794043100 };

check( "a group call told - one new since the last look, begun by someone else, while not in a call",
 [ cp.group_call_announce( null, group_maya, true, "tom", false ), cp.group_call_announce( { id: "11111111", from: "tom", at: 1794043000 }, group_maya,
 true, "tom", false ) ], [ true, true ] );
check( "- not one found on the first look, one already known, one's own, one while in a call, nor none going",
 [ cp.group_call_announce( null, group_maya, false, "tom", false ), cp.group_call_announce( group_maya, group_maya, true, "tom", false ),
 cp.group_call_announce( null, group_maya, true, "maya", false ), cp.group_call_announce( null, group_maya, true, "tom", true ),
 cp.group_call_announce( group_maya, null, true, "tom", false ) ], [ false, false, false, false, false ] );

check( "a call on a conversation's row - ringing until answered, either way; going once answered, or a group call there",
 [ "starting", "calling", "ringing", "connecting", "in-call" ].map( function( state )
 {
    return cp.rail_call_state( "0000004", { room: "0000004", state: state }, false );
 } ).concat( [ cp.rail_call_state( "0000004", null, true ) ] ), [ "ringing", "ringing", "ringing", "going", "going", "going" ] );
check( "- nothing for a call in another conversation, nor with none",
 [ cp.rail_call_state( "0000004", { room: "0000005", state: "ringing" }, false ), cp.rail_call_state( "0000004", null, false ) ], [ "", "" ] );

check( "a group call's lines in the room, and who is in it", [ cp.group_call_line_text( { kind: "start", from: "maya" }, "tom" ),
 cp.group_call_line_text( { kind: "start", from: "tom" }, "tom" ), cp.group_call_line_text( { kind: "end", from: "maya" }, "tom" ),
 cp.group_call_line_text( null, "tom" ), cp.group_call_count_text( 1 ), cp.group_call_count_text( 3 ), cp.group_call_key_info( "0000004" ) ],
 [ "maya started a call", "You started a call", "The call ended", "", "Just you so far", "3 in the call", "ciyam call 0000004" ] );

check( "a call's tiles sized to fill (2026-12-01) - one alone, two side by side, 2 by 2, 3 by 3, then 4 across", [ 1, 2, 3, 4, 5, 6, 7, 9, 10,
 13, 0, "x" ].map( function( n ) { var g = cp.call_grid( n ); return g.cols + "x" + g.rows; } ),
 [ "1x1", "2x1", "2x2", "2x2", "3x2", "3x2", "3x3", "3x3", "4x3", "4x4", "1x1", "1x1" ] );

check( "who is large in speaker view - pinned, else speaking, else as before, else the first; none alone", [
 cp.call_focus( [ "a", "b", "c" ], "c", "b", "a" ), cp.call_focus( [ "a", "b", "c" ], "", "b", "a" ), cp.call_focus( [ "a", "b", "c" ], "", "", "c" ),
 cp.call_focus( [ "a", "b" ], "gone", "left", "" ), cp.call_focus( [ ], "a", "a", "a" ), cp.call_focus( null, "", "", "" ) ],
 [ "c", "b", "c", "a", "", "" ] );
check( "- the rest under it, six to a row", [ 0, 1, 6, 7, 12, -2 ].map( cp.call_strip_rows ), [ 0, 1, 1, 2, 2, 0 ] );

check( "the node's call answer - LiveKit's address, a token and its room's name", cp.parse_call_token(
 "wss://node.example:7443\naaa.bbb_-.ccc\n0123456789abcdef0123456789abcdef\n" ),
 { url: "wss://node.example:7443", token: "aaa.bbb_-.ccc", room: "0123456789abcdef0123456789abcdef" } );
check( "- an https address too, as the node's setting allows", cp.parse_call_token( "https://node.example/lk\naaa.bbb.ccc\n0123456789abcdef0123456789abcdef" ),
 { url: "https://node.example/lk", token: "aaa.bbb.ccc", room: "0123456789abcdef0123456789abcdef" } );
check( "- none on a node without LiveKit; refused, an error or anything else null", [ cp.parse_call_token( "[none]" ),
 cp.parse_call_token( "(error) not a member" ), cp.parse_call_token( "" ), cp.parse_call_token( null ),
 cp.parse_call_token( "ftp://node.example\naaa.bbb.ccc\n0123456789abcdef0123456789abcdef" ),
 cp.parse_call_token( "wss://node.example\naaa.bbb\n0123456789abcdef0123456789abcdef" ),
 cp.parse_call_token( "wss://node.example\naaa.bbb.ccc\n0123" ) ], [ "none", null, null, null, null, null, null ] );
check( "whether the node has group calls - its LiveKit address set, none, or not known", [ cp.group_calls_set_up( "wss://node.example:7443\n" ),
 cp.group_calls_set_up( "https://node.example/lk" ), cp.group_calls_set_up( "ws://10.0.0.5:7880" ), cp.group_calls_set_up( "@none" ),
 cp.group_calls_set_up( "Error: timed out" ), cp.group_calls_set_up( "" ), cp.group_calls_set_up( null ) ], [ true, true, true, false, null, null, null ] );
check( "- an address from the node's config file, not checked as a setting is - ws or http too", cp.parse_call_token(
 "ws://10.0.0.5:7880\naaa.bbb.ccc\n0123456789abcdef0123456789abcdef" ), { url: "ws://10.0.0.5:7880", token: "aaa.bbb.ccc",
 room: "0123456789abcdef0123456789abcdef" } );
check( "the call server as host and port - its own, or its scheme's; nothing for an address not understood", [
 cp.call_server_text( "wss://node.example:7443" ), cp.call_server_text( "https://node.example/lk" ), cp.call_server_text( "ws://10.0.0.5" ),
 cp.call_server_text( "wss://[fd00::5]:7443/x" ), cp.call_server_text( "node.example:7443" ), cp.call_server_text( null ) ],
 [ "node.example:7443", "node.example:443", "10.0.0.5:80", "[fd00::5]:7443", "", "" ] );
check( "leaving the page would end a call - one made, taken or going, or a group call; not one only ringing here", [
 cp.call_holds_page( "", false ), cp.call_holds_page( "ringing", false ), cp.call_holds_page( "calling", false ),
 cp.call_holds_page( "in-call", false ), cp.call_holds_page( "", true ), cp.call_holds_page( null, true ) ], [ false, false, true, true, true, true ] );
check( "a call's floating window - one across for one, two for up to four, three after", [ 0, 1, 2, 4, 5, 9 ].map( cp.call_float_cols ),
 [ 1, 1, 2, 2, 3, 3 ] );
check( "a black video in a group call said on its tile - not decrypting, or paused for a slow connection", [ cp.group_call_tile_note( false, false ),
 cp.group_call_tile_note( true, false ), cp.group_call_tile_note( true, true ), cp.group_call_tile_note( false, true ) ],
 [ "", "Video paused - slow connection", "Can't decrypt their video", "Can't decrypt their video" ] );
check( "- each tile's video in the call's Technical details: arriving, drawn, playing; a camera off, or nothing yet, said", [
 cp.group_call_video_line( { name: "maya", video: true, width: 640, height: 360, frames: 1520, playing: true, track: "live", stream: "active",
 tile: "300×169" } ), cp.group_call_video_line( { name: "tester-1", video: true, width: 0, height: 0, frames: 0, playing: false, track: "live, muted" } ),
 cp.group_call_video_line( { name: "verify-a (you)", video: false } ), cp.group_call_video_line( null ) ],
 [ "maya: 640×360 · 1520 frames · playing · track live · stream active · tile 300×169", "tester-1: no picture yet · 0 frames · paused · track live, muted",
 "verify-a (you): camera off", "?: camera off" ] );
check( "- a browser that won't play the call until tapped", [ cp.group_call_play_text( true, true ), cp.group_call_play_text( false, true ),
 cp.group_call_play_text( true, false ), cp.group_call_play_text( false, false ) ],
 [ "", "Tap to show video", "Tap to hear the call", "Tap for video and sound" ] );
check( "- a join that failed, its media, its token refused, or a call lost, each naming it; one in the browser naming none", [
 cp.group_call_failed_text( "wss://node.example:7443", "join" ), cp.group_call_failed_text( "wss://node.example:7443", "media" ),
 cp.group_call_failed_text( "wss://node.example:7443", "refused" ), cp.group_call_failed_text( "wss://node.example:7443", "lost" ),
 cp.group_call_failed_text( "wss://node.example:7443", "other" ), cp.group_call_failed_text( "", "join" ) ],
 [ "Couldn't reach the call server node.example:7443 - check the connection and try again.",
 "Reached the call server node.example:7443, but the call's sound and video couldn't connect - its media ports may be blocked.",
 "The call server node.example:7443 refused the node's token - LiveKit's key or secret on the node may be wrong.",
 "The call was lost - the connection to the call server node.example:7443 dropped.",
 "Couldn't start the call in this browser - reload the page and try again.",
 "Couldn't reach the call server - check the connection and try again." ] );
check( "- which, from what LiveKit threw - ICE a word, not in \"device\" or \"service\"", [
 cp.group_call_failure_kind( "could not establish pc connection" ), cp.group_call_failure_kind( "ICE negotiation timed out" ),
 cp.group_call_failure_kind( "could not establish signal connection: Failed to fetch" ), cp.group_call_failure_kind( "Requested device not found" ),
 cp.group_call_failure_kind( "503 Service Unavailable" ), cp.group_call_failure_kind( "could not establish signal connection: invalid authorization token" ),
 cp.group_call_failure_kind( "unauthorized" ), cp.group_call_failure_kind( null ) ],
 [ "media", "media", "join", "join", "join", "refused", "refused", "join" ] );
check( "your screen shared, said on your small picture of it (2026-12-03) - what the browser says was picked, else your screen", [ "monitor",
 "window", "browser", "", undefined ].map( cp.call_sharing_text ), [ "Sharing your whole screen", "Sharing a window", "Sharing a tab",
 "Sharing your screen", "Sharing your screen" ] );

// NOTE: A call's devices (2026-12-16) - Chrome's, with its "default" and "communications" names for others; Firefox's, the default first.
var chrome_devices = [ { kind: "audioinput", deviceId: "default", label: "Default - Jabra Evolve2 65" },
 { kind: "audioinput", deviceId: "communications", label: "Communications - Microphone Array (Realtek)" },
 { kind: "audioinput", deviceId: "m1", label: "Microphone Array (Realtek)" }, { kind: "audioinput", deviceId: "m2", label: "Jabra Evolve2 65" },
 { kind: "audiooutput", deviceId: "default", label: "Default - Speakers (Realtek)" }, { kind: "audiooutput", deviceId: "s1", label: "Speakers (Realtek)" },
 { kind: "videoinput", deviceId: "c1", label: "" }, { kind: "videoinput", deviceId: "c2", label: "" } ];
check( "a call's microphones - Chrome's own names left out, the default the one \"default\" names, the one in use chosen", [
 cp.call_device_rows( chrome_devices, "audioinput", "default" ), cp.call_device_rows( chrome_devices, "audioinput", "m1" ) ], [
 [ { id: "m1", label: "Microphone Array (Realtek)", is_default: false, chosen: false }, { id: "m2", label: "Jabra Evolve2 65", is_default: true,
 chosen: true } ], [ { id: "m1", label: "Microphone Array (Realtek)", is_default: false, chosen: true }, { id: "m2", label: "Jabra Evolve2 65",
 is_default: true, chosen: false } ] ] );
check( "- speakers begin with the system's own, chosen until one of them is", [ "", "default", "s1" ].map( function( in_use )
{
   return cp.call_device_rows( chrome_devices, "audiooutput", in_use );
} ), [ true, true, false ].map( function( by_default )
{
   return [ { id: "", label: "System default", is_default: false, chosen: by_default },
    { id: "s1", label: "Speakers (Realtek)", is_default: true, chosen: !by_default } ];
} ) );
check( "- cameras not named yet numbered, the first the default", [
 cp.call_device_rows( chrome_devices, "videoinput", "c2" ) ], [ [ { id: "c1", label: "Camera 1", is_default: true, chosen: false },
 { id: "c2", label: "Camera 2", is_default: false, chosen: true } ] ] );
check( "- \"default\" alone kept; none of a kind, or nothing, none", [
 cp.call_device_rows( [ { kind: "audioinput", deviceId: "default", label: "Default - Mic" } ], "audioinput", "default" ),
 cp.call_device_rows( chrome_devices, "audiooutputs", "" ), cp.call_device_rows( null, "audioinput", "" ),
 cp.call_device_rows( [ { kind: "audioinput", deviceId: "", label: "" } ], "audioinput", "" ) ], [
 [ { id: "default", label: "Default - Mic", is_default: true, chosen: true } ], [ ], [ ], [ ] ] );
check( "- the speaker kept, where it still is; else none, the browser's own choice", [ cp.call_device_there( chrome_devices, "audiooutput", "s1" ),
 cp.call_device_there( chrome_devices, "audiooutput", "gone" ), cp.call_device_there( chrome_devices, "audiooutput", "m1" ),
 cp.call_device_there( chrome_devices, "audiooutput", undefined ), cp.call_device_there( null, "audiooutput", "s1" ) ], [ "s1", "", "", "", "" ] );
check( "- \"default\" naming none of the others listed itself, first", cp.call_device_rows( [ { kind: "audioinput", deviceId: "default",
 label: "Fake Default Audio Input" }, { kind: "audioinput", deviceId: "f1", label: "Fake Audio Input 1" } ], "audioinput", "default" ), [
 { id: "default", label: "Fake Default Audio Input", is_default: true, chosen: true }, { id: "f1", label: "Fake Audio Input 1", is_default: false,
 chosen: false } ] );
check( "a microphone's level in bars of ten - none for silence, all at -10 dB and over", [ 0, -1, null, 0.001, 0.002, 0.01, 0.1, 0.3162, 1 ]
 .map( cp.call_level_bars ), [ 0, 0, 0, 0, 1, 4, 8, 10, 10 ] );
check( "- hearing anything at all - a working microphone's quiet room is heard, nothing not", [ 0, 0.000001, 0.00002, 0.5 ]
 .map( cp.call_level_heard ), [ false, false, true, true ] );
check( "the devices kept for calls - only the three kinds, each an id", [ cp.call_devices_parse( "{\"audioinput\":\"m2\",\"videoinput\":\"\","
 + "\"audiooutput\":7,\"other\":\"x\"}" ), cp.call_devices_parse( "not json" ), cp.call_devices_parse( null ), cp.call_devices_parse( "[1]" ) ],
 [ { audioinput: "m2" }, { }, { }, { } ] );

console.log( "" );
console.log( "the theme" );

check( "light, dark or as the device is set (2026-12-01) - anything else kept is the device's", [ "light", "dark", null, "", "blue" ]
 .map( th.theme_choice ), [ "light", "dark", "device", "device", "device" ] );
check( "- stepped through in turn, back to the device's", [ "device", "light", "dark", "blue" ].map( th.theme_next ),
 [ "light", "dark", "device", "light" ] );
check( "- said", [ "device", "light", "dark" ].map( th.theme_label ), [ "Match this device", "Light", "Dark" ] );

console.log( "" );
console.log( "Notifications offered" );

check( "offered once a message came while away - the browser's where it has them, else a phone's alerts, once", [
 cp.notify_offer( "", "ok", false, false, false ), cp.notify_offer( "", "ok", true, false, false ), cp.notify_offer( "off", "ok", true, false, false ),
 cp.notify_offer( "", "blocked", true, false, false ), cp.notify_offer( "", "unsupported", true, true, false ),
 cp.notify_offer( "", "unsupported", true, true, true ), cp.notify_offer( "", "unsupported", false, true, false ) ],
 [ "", "desktop", "", "", "phone", "", "" ] );

console.log( "" );
console.log( "About" );

check( "the node's version as it says it - numbers and dots only, else none", [ "0.1.4021", " 1.2 \n", "0.0.0", "Error: no", "1.2.3.4.5",
 "", null, "1.a" ].map( cp.node_version_text ), [ "0.1.4021", "1.2", "0.0.0", "", "", "", "", "" ] );

console.log( "" );
console.log( "Who is typing" );

// NOTE: (2026-12-14) - "!" after the count, before the read point and key id.
var typers = cp.parse_members( "admin+1!.1790521522001#8e06abbc amy+2! bob+0.1790520461001 cara+1!.#8e06abbc dan+1.17905!" );

check( "typing - a \"!\" after the count, the count, read point and key id still read", typers.map( function( m ) { return m.name + ":"
 + m.sessions + ":" + ( m.typing ? "typing" : "-" ) + ":" + ( m.read || "-" ) + ":" + ( m.key_id || "-" ); } ), [
 "admin:1:typing:1790521522001:8e06abbc", "amy:2:typing:-:-", "bob:0:-:1790520461001:-", "cara:1:typing:-:8e06abbc", "dan:1:-:-:-" ] );
check( "- said, leaving out your own: one, two, three, then several", [ cp.typing_text( typers, "admin" ), cp.typing_text( typers, "amy" ),
 cp.typing_text( typers, "bob" ), cp.typing_text( typers.concat( cp.parse_members( "eve+1!" ) ), "bob" ), cp.typing_text( [ ], "bob" ),
 cp.typing_text( null, "bob" ), cp.typing_text( cp.parse_members( "admin+1 amy+1" ), "bob" ) ],
 [ "amy and cara are typing…", "admin and cara are typing…", "admin, amy and cara are typing…", "Several people are typing…", "", "", "" ] );
check( "the node told while the box has words, at most every 4 seconds; taken back once emptied", [ cp.typing_signal( "hi", 0, 10000 ),
 cp.typing_signal( "hi", 8000, 10000 ), cp.typing_signal( "hi", 6000, 10000 ), cp.typing_signal( "  ", 6000, 10000 ),
 cp.typing_signal( "", 0, 10000 ), cp.typing_signal( null, 0, 10000 ) ], [ "POST", "", "POST", "DELETE", "", "" ] );
check( "taken from a read's member line only - an error or nothing keeps what was known", [
 cp.typing_text( cp.typing_members( "admin+1 amy+1!.1790521522001\n1790521522001 amy hi" ), "admin" ),
 cp.typing_members( "Error: Request timed out." ), cp.typing_members( "" ), cp.typing_members( null ) ],
 [ "amy is typing…", null, null, null ] );

console.log( "" );
console.log( "Newer pages on the node" );

check( "a page's files - this node's scripts, styles, form and page, once each; not pictures, a query or another origin", cp.page_files( [
 "https://node:13031/chat.html#0000004", "https://node:13031/chat.js", "https://node:13031/chat.js", "https://node:13031/chat.form",
 "https://node:13031/bip39.min.js", "https://node:13031/fonts/a.css", "https://node:13031/app_icon.png", "https://node:13031/cws/x?a=1",
 "https://node:13031/chat.js?x=1", "https://node:130310/chat.css", "https://other/chat.css", "https://node:13031/../a.js", "" ],
 "https://node:13031" ), [ "bip39.min.js", "chat.form", "chat.html", "chat.js", "fonts/a.css" ] );
check( "the node's answer read - and nothing from none, an error or no answer", [ "1798684200 chat.js\r\n1798684201 fonts/a.css\n", "[none]",
 "Error: no", "", null ].map( cp.parse_file_times ), [ { "chat.js": "1798684200", "fonts/a.css": "1798684201" }, { }, { }, { }, { } ] );
check( "what changed - older counts too; one missing from either answer doesn't", [
 cp.file_times_changed( { "a.js": "5", "b.js": "5", "c.js": "5" }, { "a.js": "6", "b.js": "5", "c.js": "4" } ),
 cp.file_times_changed( { "a.js": "5" }, { "a.js": "5" } ), cp.file_times_changed( { "a.js": "5" }, { } ),
 cp.file_times_changed( { }, { "a.js": "5" } ) ], [ "a.js 6,c.js 4", "", "", "" ] );

console.log( "" );
console.log( failures === 0 ? "All checks passed." : ( failures + " check(s) FAILED." ) );

process.exit( failures === 0 ? 0 : 1 );
