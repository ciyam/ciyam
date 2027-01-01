// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Pure functions for the Home app - the node's state before anyone signs in, the connection's
// security, unlock keys, admin's Overview and Logs, and which apps and sections a person sees. Loads
// in the browser as plain globals and in Node through "module.exports", so all of it is covered by
// "home_parse_test.js" without a server or a browser. What a member's Home shows of the chat - the
// invitations, requests and announcements waiting - is read by "chat_parse.js", which the page loads first.

const c_home_page = "home.html";

const c_home_state_ready = "ready";
const c_home_state_locked = "locked";
const c_home_state_new = "new";

const c_home_security_none = "none";
const c_home_security_encrypted = "encrypted";
const c_home_security_quantum = "quantum";

// NOTE: How "/system" names the node before its version (commit "c1e553a5") - "*CIYAM*" has no
// identity yet, ":CIYAM:" has one but is locked, "CIYAM" is ready.
const c_home_system_names = { "CIYAM": c_home_state_ready, ":CIYAM:": c_home_state_locked, "*CIYAM*": c_home_state_new };

// NOTE: The key exchange that makes a connection quantum-resistant - ML-KEM, alone or in a hybrid
// such as "X25519MLKEM768".
const c_home_quantum_group = /MLKEM/i;

const c_home_no_cipher = "(NONE)";

// NOTE: An unlock key is 11 random characters encoded as 15 base64 URL characters, shown as three
// groups of five - "NUJ5M-mk4eV-hWNWY" ("docs/system_identity.md"). The server finds the hyphens at
// fixed places, since "-" is itself a base64 URL character and may be part of a group.
const c_home_key_group = "[A-Za-z0-9_-]{5}";

const c_home_key_pattern = new RegExp( "^(" + c_home_key_group + ")-(" + c_home_key_group + ")-(" + c_home_key_group + ")$" );

const c_home_key_spaced = new RegExp( "^(" + c_home_key_group + ")\\s+(" + c_home_key_group + ")\\s+(" + c_home_key_group + ")$" );

const c_home_key_bare = new RegExp( "^(" + c_home_key_group + ")(" + c_home_key_group + ")(" + c_home_key_group + ")$" );

const c_home_log_lines = 200;

const c_home_admin_sections = [
   { key: "overview", title: "Overview" },
   { key: "health", title: "Health" },
   { key: "people", title: "People" },
   { key: "keys", title: "Unlock keys" },
   { key: "alerts", title: "Alerts" },
   { key: "logs", title: "Logs" }
];

// NOTE: Home's own tab, which the other apps can find and reuse - as "c_tab_chat" and the rest in
// "chat_parse.js".
const c_tab_home = "ciyam-home";

// NOTE: "/system" as text - "<name> <version>", then since "441099e0" how this connection is
// encrypted: "(NONE)" over plain HTTP, else "<cipher suite> (<key exchange>)":
//
//   "CIYAM 0.0.0 (NONE)"
//   ":CIYAM: 0.0.0 TLS_AES_256_GCM_SHA384 (x25519)"
//   "CIYAM 0.0.0 TLS_AES_128_GCM_SHA256 (X25519MLKEM768)"
//
// Returns { state, version, cipher, group, security }. "state" is "" for anything that is not a
// node's answer; "security" is "" when the server does not say (one older than "441099e0").
function parse_system( text )
{
   var result = { state: "", version: "", cipher: "", group: "", security: "" };

   var match = String( text || "" ).trim( ).match( /^(\*CIYAM\*|:CIYAM:|CIYAM) +(\S+)(?: +(.*))?$/ );

   if( match === null )
      return result;

   result.state = c_home_system_names[ match[ 1 ] ];
   result.version = match[ 2 ];

   var rest = ( match[ 3 ] || "" ).trim( );

   if( rest === "" )
      return result;

   if( rest.toUpperCase( ) === c_home_no_cipher )
   {
      result.security = c_home_security_none;

      return result;
   }

   var cipher = rest.match( /^(\S+)(?: +\(([^)]*)\))?$/ );

   if( cipher === null )
      return result;

   result.cipher = cipher[ 1 ];
   result.group = cipher[ 2 ] || "";
   result.security = c_home_quantum_group.test( result.group ) ? c_home_security_quantum : c_home_security_encrypted;

   return result;
}

// NOTE: How the connection is described - "pill" in a header, "heading" on admin's Overview. Both say
// how the node sees it: behind a proxy it sees the proxy's connection, not the browser's. Empty when
// the node did not say.
function security_text( security )
{
   if( security === c_home_security_none )
      return { pill: "Unencrypted connection", heading: "Connection: not encrypted" };

   if( security === c_home_security_encrypted )
      return { pill: "Encrypted connection", heading: "Connection: encrypted" };

   if( security === c_home_security_quantum )
      return { pill: "Quantum-resistant connection", heading: "Connection: encrypted, quantum-resistant" };

   return { pill: "", heading: "" };
}

// NOTE: The master password is a rescue for someone on the node's own network (2026-10-03), so an
// unencrypted connection is said plainly before it is typed. An unknown one is not called unencrypted.
function warns_master_password( security )
{
   return ( security === c_home_security_none );
}

// NOTE: Which screen a visitor arrives at, from the node's state - the sign in, Unlock, or Set up; and
// "unreachable" when "/system" did not answer as a node.
function arriving_screen( state )
{
   if( state === c_home_state_ready )
      return "signin";

   if( state === c_home_state_locked )
      return "unlock";

   if( state === c_home_state_new )
      return "setup";

   return "unreachable";
}

// NOTE: An unlock key as typed or pasted - with spaces between the groups, as the docs show it, or
// none at all - in the server's own form, or "" if it cannot be one. Case is kept: the characters are
// base64, so "a" and "A" differ.
function normalise_unlock_key( text )
{
   var value = String( text || "" ).trim( );

   var match = value.match( c_home_key_pattern ) || value.match( c_home_key_spaced ) || value.match( c_home_key_bare );

   if( match === null )
      return "";

   return match[ 1 ] + "-" + match[ 2 ] + "-" + match[ 3 ];
}

// NOTE: How many unlock keys the node holds - "system_variable @num_unlock_keys", which admin may ask on any node (commit
// "889b160f", 2026-10-10). Counted by the node, so it is the same in every browser and goes down as keys are used - it
// replaced a count this browser kept of the keys it had made. null for anything that is not a count.
const c_home_keys_request = "system_variable @num_unlock_keys";

function parse_key_count( reply )
{
   var value = String( reply === null || reply === undefined ? "" : reply ).trim( );

   return /^[0-9]+$/.test( value ) ? parseInt( value, 10 ) : null;
}

// NOTE: The people figure on admin's Overview, from "parse_people( )" in "account_parse.js" - admin is
// not counted.
function people_summary( rows )
{
   var summary = { active: 0, unclaimed: 0 };

   ( rows || [ ] ).forEach( function( row )
   {
      if( row.status === "active" )
         ++summary.active;
      else if( row.status === "unclaimed" )
         ++summary.unclaimed;
   } );

   return summary;
}

// NOTE: "/uptime" - the time since the server started, already in words ("41m 45s",
// "1w 2d 3h 4m 5s"). "" for anything else, such as an error.
function parse_uptime( text )
{
   var value = String( text || "" ).trim( );

   return /^([0-9]+[wdhms] ?)+$/.test( value ) ? value : "";
}

// NOTE: The line under Home's greeting and the Overview's heading - "Home node · CIYAM 0.0.0 · up 11 minutes" - the uptime
// left off when the node did not say it.
function node_line( version, uptime )
{
   return "Home node · CIYAM " + ( version || "" ) + ( ( uptime || "" ) !== "" ? " · up " + uptime : "" );
}

// NOTE: The uptime as the Overview says it - the two largest parts that are not nothing, in words, to the minute: seconds
// are left out, as Home refreshes once a minute (2026-10-11). "1w 0d 3h 4m 5s" is "1 week 3 hours", "41m 45s" is
// "41 minutes", under a minute "just started". "" for anything else.
function uptime_words( text )
{
   var names = { w: "week", d: "day", h: "hour", m: "minute" };

   var parts = parse_uptime( text ).split( " " ).filter( function( part )
   {
      return ( part !== "" ) && ( parseInt( part, 10 ) > 0 ) && ( part.charAt( part.length - 1 ) !== "s" );
   } );

   if( ( parts.length === 0 ) && ( parse_uptime( text ) !== "" ) )
      return "just started";

   return parts.slice( 0, 2 ).map( function( part )
   {
      var count = parseInt( part, 10 );

      return count + " " + names[ part.charAt( part.length - 1 ) ] + ( ( count === 1 ) ? "" : "s" );
   } ).join( " " );
}

// NOTE: "GET /cws/logs" - the logs present, one name a line ("script", "server", "update").
function parse_log_names( text )
{
   var names = [ ];

   String( text || "" ).split( "\n" ).forEach( function( line )
   {
      var name = line.trim( );

      if( /^[a-z0-9_]+$/.test( name ) && ( names.indexOf( name ) < 0 ) )
         names.push( name );
   } );

   return names;
}

// NOTE: "GET /cws/logs/<name>" as text - its last lines ("lines=<n>", ten unless asked; "lines=0" all of it -
// "3d6a5820"), a line each; the last line's break leaves no line. An empty log answers "[none]".
function parse_log_lines( text )
{
   if( String( text || "" ).trim( ) === "[none]" )
      return [ ];

   var lines = String( text || "" ).split( "\n" ).map( function( line ) { return line.replace( /\r$/, "" ); } );

   if( ( lines.length > 0 ) && ( lines[ lines.length - 1 ] === "" ) )
      lines.pop( );

   return lines;
}

// NOTE: The options asking a log for its last "count" lines - every line for none ("lines=0").
function log_options( count )
{
   return "lines=" + ( ( count > 0 ) ? Math.floor( count ) : 0 );
}

// NOTE: The People figure's line on admin's Overview.
function people_note( summary )
{
   if( summary.unclaimed > 0 )
      return counted( summary.unclaimed, "code", "codes" ) + " not yet claimed";

   return "Every code claimed";
}

// NOTE: The Overview's People card - who has not used the code admin gave them.
function people_waiting_text( summary )
{
   if( summary.unclaimed === 0 )
      return "Everyone you added has set up their account.";

   return ( ( summary.unclaimed === 1 ) ? "1 person hasn't" : summary.unclaimed + " people haven't" ) + " used their code yet.";
}

// NOTE: Making an unlock key refused, said plainly - the node makes one every three seconds at most
// ("unlock_create_allowed( )" in "ciyam_base.cpp"). Anything else is passed on as it came.
function key_error_text( error )
{
   var text = String( error || "" ).replace( /^Error: /, "" );

   if( /too quickly/i.test( text ) )
      return "Keys are made one at a time, a few seconds apart - wait a moment, then make another.";

   return text;
}

// NOTE: Whether the node's identity is held encrypted - "system_variable @sid_secure", which admin may ask on any node (commit
// "e50db383", 2026-10-12): "1" if it is, nothing if not. Without it there are no unlock keys - a pure development or
// demo-only node. null when the node did not answer, which is not taken as either.
const c_home_secure_request = "system_variable @sid_secure";

const c_home_keys_unavailable = "This node's identity isn't held encrypted - a development or demo node - so it has no unlock"
 + " keys: there is nothing to unlock.";

// NOTE: A variable with nothing in it is answered "[okay]", not an empty reply - so on a node without a secure identity
// "[okay]" is the "no" (2026-10-13: unlock keys were offered there, and failed).
function parse_secure( reply )
{
   if( ( reply === null ) || ( reply === undefined ) )
      return null;

   var value = String( reply ).trim( );

   if( value === "1" )
      return true;

   return ( ( value === "" ) || ( value === "[okay]" ) ) ? false : null;
}

// NOTE: The node's last unlock with a key, from the server log - the server's "*** system identity unlock has occurred ***" ("588a95d2",
// 2026-11-05; "unlock occurred" from "ef17cb98", 2026-10-15, so a log written before then is still read), which key never said.
// The newest one among the lines read: its time as the log has it (the node's own clock, not UTC), and whether it came after
// the last "server starting" - this run unlocked with a key. null when none was read.
function last_key_unlock( lines )
{
   var found = null;

   ( lines || [ ] ).forEach( function( line )
   {
      if( /\]\s*server starting\b/.test( line ) )
      {
         if( found )
            found.this_run = false;
      }
      else if( /\*\*\* system identity unlock (has )?occurred \*\*\*/.test( line ) )
         found = { time: log_line_parts( line ).time, this_run: true };
   } );

   return found;
}

// NOTE: Said on Health's identity card and under the Overview's keys - a fact, not a problem: the first unlock after every
// restart is one, and most are the owner's own. "" when none was read.
function key_unlock_text( unlock )
{
   if( !unlock )
      return "";

   var at = unlock.time.replace( /:\d\d$/, "" );
   var when = ( at !== "" ) ? " at " + at + " (the node's clock)" : "";

   if( !unlock.this_run )
      return "Last unlocked with a key" + when + ", before the last restart.";

   return "Unlocked with a key since the last restart" + when + ". The log does not say which key - if you did not use one, someone"
    + " else holds one of your keys.";
}

// NOTE: The unlock keys the node holds, as admin's Overview says it - each is used up when it unlocks the node.
function keys_note( count )
{
   if( count === null )
      return "The node did not say how many unlock keys it holds.";

   if( count === 0 )
      return "None left. Without one, a restart leaves the node locked until you reach it - make a few.";

   return counted( count, "unlock key", "unlock keys" ) + " left. Each works once - make more before they run out.";
}

// NOTE: Tints a log line - "error" or "warn" - so they stand out in a long log; "" for the rest.
function log_line_kind( line )
{
   var text = String( line || "" );

   if( /\b(error|failed|failure|exception|fatal)\b/i.test( text ) )
      return "error";

   if( /\b(warning|warn)\b/i.test( text ) )
      return "warn";

   return "";
}

// NOTE: A server log line's time and its words - "[2026-10-09 00:52:14] [000003] [general] session error: ..." - or the
// whole line as its words when it is not of that shape.
function log_line_parts( line )
{
   var text = String( line || "" );

   var match = text.match( /^\[(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\]\s+\[\d+\]\s+\[[^\]]*\]\s*(.*)$/ );

   return match ? { time: match[ 1 ], text: match[ 2 ] } : { time: "", text: text };
}

// NOTE: The errors and warnings in a log since the server last started - its last "server starting" line - for the
// Overview (2026-10-09: what can be shown of R2's warnings before the server's combined request). "since_start" is
// false when no start is among the lines read, so the count is only of those. "latest" is the newest of them.
function log_problems( lines )
{
   var found = problem_lines( lines );

   var result = { errors: 0, warnings: 0, latest: "", since_start: found.since_start };

   found.lines.forEach( function( line )
   {
      if( log_line_kind( line ) === "error" )
         ++result.errors;
      else
         ++result.warnings;

      result.latest = line;
   } );

   return result;
}

// NOTE: The problem lines themselves - those "log_line_kind( )" calls an error or a warning, after the last "server
// starting", or among every line read when no start is. The Overview counts these and "Show them" shows these, so the
// two always agree (2026-10-12: it filtered by one word, "error" or "warn", which missed "failed" and the like, hid the
// warnings when there were errors, and showed lines from before the restart).
function problem_lines( lines )
{
   var all = lines || [ ];
   var start = -1;

   all.forEach( function( line, i )
   {
      if( /\]\s*server starting\b/.test( line ) )
         start = i;
   } );

   return { lines: all.slice( start + 1 ).filter( function( line ) { return log_line_kind( line ) !== ""; } ), since_start: ( start >= 0 ) };
}

function log_problems_text( problems )
{
   var when = problems.since_start ? " since the restart" : " in the log's latest lines";

   if( ( problems.errors === 0 ) && ( problems.warnings === 0 ) )
      return "No errors or warnings" + when;

   var parts = [ ];

   if( problems.errors > 0 )
      parts.push( counted( problems.errors, "error", "errors" ) );

   if( problems.warnings > 0 )
      parts.push( counted( problems.warnings, "warning", "warnings" ) );

   return parts.join( " and " ) + when;
}

// NOTE: How many messages a room keeps - its queue's limit, the node's default as rooms set none of their own (3,000 since
// 2026-11-15 - 9,000 before). A full room drops its oldest for each new one since "@qs_pf_irc" (2026-10-11, "IRC Domain
// Model"). The node does not report the limit to a page, so it is named here.
const c_home_room_limit = 3000;

const c_home_room_filling = 0.8;

// NOTE: The rooms in a listing ("derive_room_list( )" in "chat_parse.js") at or past "c_home_room_filling" of the
// limit, the fullest first - only rooms the one asking is in, as the listing has no others.
function rooms_filling( rooms )
{
   return rooms_fullest( rooms, Infinity ).filter( function( room )
   {
      return room.total >= c_home_room_limit * c_home_room_filling;
   } );
}

// NOTE: The fullest "count" rooms in a listing, filling or not - Health's bars - in "rooms_filling( )"'s shape.
function rooms_fullest( rooms, count )
{
   return ( rooms || [ ] ).filter( function( entry )
   {
      return entry.kind === "room";
   } ).map( function( entry )
   {
      return { room: entry.room, name: entry.name || ( "#" + entry.room ), total: entry.total,
       percent: Math.min( 100, Math.floor( 100 * entry.total / c_home_room_limit ) ) };
   } ).sort( function( a, b ) { return b.total - a.total; } ).slice( 0, count );
}

function rooms_filling_text( filling )
{
   if( filling.length === 0 )
      return "No room is filling up";

   return ( filling.length === 1 ? "1 room is" : filling.length + " rooms are" ) + " filling up";
}

// NOTE: One filling room in words - "General - 2,471 of 3,000 messages (82%)", or full.
function room_filling_line( room )
{
   var of = room.total.toLocaleString( "en-AU" ) + " of " + c_home_room_limit.toLocaleString( "en-AU" ) + " messages";

   // NOTE: A full room drops its oldest message for each new one since the server's "@qs_pf_irc" (2026-10-11) - it refused them.
   return room.name + " - " + ( room.total >= c_home_room_limit ? "full, " + of + " - the oldest make way for new ones" : of + " (" + room.percent + "%)" );
}

// NOTE: What the Logs section shows - the lines holding "filter" (any case), the last "count" of them,
// newest at the end as in the file. Returns { lines, total } - "total" being how many matched.
function log_view( lines, filter, count )
{
   var wanted = String( filter || "" ).trim( ).toLowerCase( );

   var matched = ( lines || [ ] ).filter( function( line )
   {
      return ( wanted === "" ) || ( String( line ).toLowerCase( ).indexOf( wanted ) >= 0 );
   } );

   var limit = ( count > 0 ) ? count : c_home_log_lines;

   return { lines: matched.slice( Math.max( 0, matched.length - limit ) ), total: matched.length };
}

// NOTE: The apps in Home's rail, each with the tab "open_app_tab( )" finds it by when one is asked for. The
// accounts page is "My account" for everyone - admin's People is one of Home's sections since 2026-10-11. The
// console is admin's - and anyone's on a development system - and never on a phone (parked 2026-10-05).
function home_apps( is_admin, is_development, is_phone )
{
   var apps = [
      { key: "home", title: "Home", page: c_home_page, tab: c_tab_home },
      { key: "chat", title: "Chat", page: "chat.html", tab: "ciyam-chat" },
      { key: "account", title: "My account", page: "account.html", tab: "ciyam-accounts" }
   ];

   if( ( is_admin || is_development ) && !is_phone )
      apps.push( { key: "console", title: "Console", page: "console.html", tab: "ciyam-console" } );

   return apps;
}

// NOTE: The node's own sections, for admin only - a member's Home is one page.
function home_sections( is_admin )
{
   return is_admin ? c_home_admin_sections.slice( ) : [ ];
}

// NOTE: Where Home opens - admin on the node's Overview, which carries what needs them too ("admin is a
// member too", the design); a member on their Home. "asked" is the address's "#...", kept when it is one of
// the person's own sections. (A person's files were Home's own section until 2026-12-01 - now Your files on My account.)
function home_section( is_admin, asked )
{
   var wanted = String( asked || "" ).replace( /^#/, "" );

   var own = home_sections( is_admin ).map( function( section ) { return section.key; } );

   if( own.indexOf( wanted ) >= 0 )
      return wanted;

   return is_admin ? own[ 0 ] : "home";
}

function role_text( is_admin )
{
   return is_admin ? "Administrator" : "Member";
}

// ====================================================================
// A member's Home - build step 5. These use the chat's own reading of the node ("chat_parse.js":
// "visible_rooms( )", "is_dm_name( )", "dm_request_text( )"), so Home and the chat never disagree.
// ====================================================================

// NOTE: What the Chat tile and the menu's badge say, from the lobby listing's rooms and the invitations still
// waiting ("pending_invitations( )"). A message request is an invitation to a direct message room. The badge
// is what the chat's own counts - "unread_elsewhere( )" with no room open.
function chat_summary( rooms, invitations, is_admin )
{
   var summary = { unread: 0, rooms: 0, requests: 0, invitations: 0, badge: 0 };

   visible_rooms( rooms, is_admin ).forEach( function( entry )
   {
      if( entry.unread > 0 )
      {
         summary.unread += entry.unread;
         ++summary.rooms;
      }
   } );

   ( invitations || [ ] ).forEach( function( invite )
   {
      if( is_dm_name( invite.name ) )
         ++summary.requests;
      else
         ++summary.invitations;
   } );

   summary.badge = summary.unread + summary.requests + summary.invitations;

   return summary;
}

// NOTE: The Chat tile's line - "3 unread in 2 rooms · 1 message request", or that nothing is new.
function chat_summary_text( summary )
{
   var parts = [ ];

   if( summary.unread > 0 )
      parts.push( summary.unread + " unread in " + counted( summary.rooms, "room", "rooms" ) );

   if( summary.requests > 0 )
      parts.push( counted( summary.requests, "message request", "message requests" ) );

   if( summary.invitations > 0 )
      parts.push( counted( summary.invitations, "room invitation", "room invitations" ) );

   return ( parts.length > 0 ) ? parts.join( " · " ) : "Nothing new";
}

// NOTE: "Needs you" - each invitation waiting, said as the chat says it, a message request first by
// kind. They are answered in the chat. First, keys not set up ("no_keys" - skipped while joining, say;
// 2026-10-28), set up on My account.
function needs_you( invitations, me, no_keys, displays )
{
   var keys = no_keys ? [ { kind: "keys", text: "Set up your keys", detail: "So people can send you encrypted messages and room keys",
    inviter: "", room: "" } ] : [ ];

   return keys.concat( ( invitations || [ ] ).map( function( invite )
   {
      var request = is_dm_name( invite.name );

      return {
         kind: request ? "request" : "invitation",
         text: request ? dm_request_text( invite.inviter, invite.name, me, displays )
          : ( person_name( invite.inviter, displays ) + " invited you to " + invite.name ),
         detail: request ? "Message request" : "Room invitation",
         inviter: invite.inviter,
         room: invite.room
      };
   } ) );
}

// NOTE: A device token shortened for a list - the first six and last four characters, as the accounts page
// shows them; the whole token is its title.
function short_device( device )
{
   var text = String( device || "" );

   return ( text.length > 12 ) ? text.substr( 0, 6 ) + "…" + text.substr( -4 ) : text;
}

// NOTE: "Your account"'s devices, from "parse_devices( )" in "account_parse.js" - this browser first.
function device_rows( devices )
{
   return ( devices || [ ] ).map( function( entry )
   {
      return {
         label: entry.current ? "This device" : short_device( entry.device ),
         title: entry.device,
         state: ( entry.current || entry.active ) ? "Signed in now" : ( entry.signed_out ? "Signed out" : "Not signed in" ),
         active: !!( entry.current || entry.active ),
         current: !!entry.current
      };
   } );
}

// NOTE: How many devices My account lists - this browser and three more; the rest are a count, the whole list
// a link away (2026-10-08: test runs had left fifteen).
const c_home_devices_shown = 4;

// NOTE: The devices My account lists, from "device_rows( )" - this browser first, then those signed in now, then
// the rest, as many as "limit" (or the default) in all. Returns { rows, more } - "more" being how many are left.
function devices_shown( rows, limit )
{
   var count = ( limit > 0 ) ? limit : c_home_devices_shown;

   var ordered = ( rows || [ ] ).filter( function( row ) { return row.current; } )
    .concat( ( rows || [ ] ).filter( function( row ) { return !row.current && row.active; } ) )
    .concat( ( rows || [ ] ).filter( function( row ) { return !row.current && !row.active; } ) );

   return { rows: ordered.slice( 0, count ), more: Math.max( 0, ordered.length - count ) };
}

// NOTE: The line beneath a shortened list.
function more_devices_text( more )
{
   return ( more > 0 ) ? "and " + counted( more, "more device", "more devices" ) : "";
}

// ====================================================================
// Health (2026-10-12 - "Home App Scope", Health): the Overview shows only what needs you, Health the detail
// ====================================================================

// NOTE: Whether the node says it is for development or demo - "system_variable @system_is_for_devt" and "..._demo", which
// admin may ask on any node (commit "fe66af9d"): "1" or nothing. null when not answered.
const c_home_devt_request = "system_variable @system_is_for_devt";
const c_home_demo_request = "system_variable @system_is_for_demo";

function parse_flag( reply )
{
   return parse_secure( reply );
}

// NOTE: The node's kind, in words, for Health.
function node_kind_text( devt, demo )
{
   if( devt === true )
      return "Development - raw protocol open to admin";

   if( demo === true )
      return "Demo";

   if( ( devt === false ) && ( demo === false ) )
      return "Standard";

   return "Not reported";
}

// NOTE: What needs you, from what the node said - for the Overview's list and Health's count alike, so the two always agree.
// "facts": { secure, keys, problems (from "log_problems( )"), filling (from "rooms_filling( )") }; anything the node did not
// say (null) raises nothing. Each: { key, level ("problem" or "warn"), title, detail, action, target } - problems first.
// A plain HTTP connection is not among them: on one's own network it is normal - Health says so ("worth knowing").
function health_issues( facts )
{
   var issues = [ ];
   var problems = facts.problems;

   if( problems && ( ( problems.errors + problems.warnings ) > 0 ) )
   {
      var when = problems.since_start ? " since the restart" : " in the log's latest lines";
      var latest = log_line_parts( problems.latest );
      var time = latest.time.replace( /^\d{4}-\d\d-\d\d /, "" );

      issues.push( { key: "log", level: ( problems.errors > 0 ) ? "problem" : "warn",
       title: ( ( problems.errors > 0 ) ? counted( problems.errors, "error", "errors" ) : counted( problems.warnings, "warning", "warnings" ) ) + when,
       detail: ( time !== "" ? time + " " : "" ) + latest.text, action: "Show them", target: "problems" } );
   }

   ( facts.filling || [ ] ).slice( 0, 3 ).forEach( function( room )
   {
      var full = ( room.total >= c_home_room_limit );

      issues.push( { key: "room:" + room.room, level: full ? "problem" : "warn",
       title: room.name + ( full ? " is full" : " is " + room.percent + "% full" ),
       detail: room.total.toLocaleString( "en-AU" ) + " of " + c_home_room_limit.toLocaleString( "en-AU" ) + " messages - the oldest are dropped.",
       action: "Rooms", target: "health" } );
   } );

   // NOTE: The disk everyone's files are kept on, once Health has read it (2026-11-29).
   var disk = files_disk_state( facts.files );

   if( ( disk === "warn" ) || ( disk === "problem" ) )
      issues.push( { key: "disk", level: disk, title: ( disk === "problem" ) ? "The disk is nearly full" : "The disk is filling up",
       detail: files_disk_text( facts.files ) + " Uploads stop when it's full.", action: "Files", target: "health" } );

   if( ( facts.secure !== false ) && ( facts.keys === 0 ) )
      issues.push( { key: "keys", level: "warn", title: "No unlock keys left",
       detail: "After a restart, only the master password unlocks the node.", action: "Make a key", target: "keys" } );

   return issues.filter( function( issue ) { return issue.level === "problem"; } )
    .concat( issues.filter( function( issue ) { return issue.level !== "problem"; } ) );
}

function health_heading( issues )
{
   return ( issues.length === 1 ) ? "1 thing needs you" : issues.length + " things need you";
}

// ====================================================================
// Alerts (2026-10-12 - "Home App Scope", Notifications): ntfy on admin's phone
// ====================================================================

// NOTE: The node's own ntfy topic - where it sends its alerts - and a test sent to it. Both are raw protocol (the server's
// "ntfy_topic" and "ntfy_send"), so a development node only until the node lets admin ask for them on any node. The title is
// quoted whole - quoted after the "=" it is cut short and the request times out (2026-10-07).
const c_home_ntfy_topic_request = "ntfy_topic";
const c_home_ntfy_test_request = "ntfy_send \"-title=Test alert\" -tags=white_check_mark \"From Home - this phone gets the node alerts.\"";

// ====================================================================
// Health - from the commands allowed admin on any node (2026-10-14, "136d4815")
// ====================================================================

const c_home_sessions_request = "system_web_sessions";
const c_home_schedule_request = "system_schedule";
const c_home_listeners_request = "system_listeners";

// NOTE: An hour without a request - idle. The node keeps a session until it signs out, letting the longest unused go only
// at its limit (2026-10-14) - so idle ones are the leftovers of closed tabs (ISS-039).
const c_session_idle_ms = 60 * 60 * 1000;

// NOTE: A time as the node gives it - "2026-10-15 04:03:42", in UTC - as a unique, "<unix seconds>000", so the chat's own
// wording of times and days ("unique_to_time( )", "day_label( )") says it. "" for anything else.
function node_time_unique( text )
{
   var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec( String( text || "" ).trim( ) );

   if( !m )
      return "";

   return String( Math.floor( Date.UTC( +m[ 1 ], +m[ 2 ] - 1, +m[ 3 ], +m[ 4 ], +m[ 5 ], +m[ 6 ] ) / 1000 ) ) + "000";
}

// NOTE: "system_web_sessions" - a heading and a rule, then a line each: the session, its PIN, its device, its first and its
// last request, and "<username> (<address>)". Redacted unless asked "-full" on a development node (commit "af67621d",
// 2026-10-15): the PIN all X's, and the first ten characters of the session and the device too.
function parse_web_sessions( text )
{
   var sessions = [ ];

   String( text || "" ).split( /\r?\n/ ).forEach( function( line )
   {
      var m = /^([0-9a-fX]{20})\s+(\d{5}|X{5})\s+(\S+)\s+(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\s+(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\s+(.*?)\s*(?:\(([^)]*)\))?\s*$/
       .exec( line );

      if( m )
         sessions.push( { session: m[ 1 ], pin: m[ 2 ], device: m[ 3 ], since: m[ 4 ], last: m[ 5 ], name: m[ 6 ].trim( ), address: m[ 7 ] || "" } );
   } );

   return sessions;
}

// NOTE: Whether a session the node listed is this one ("mine", whole) - the end of it, when the start is redacted.
function is_same_session( listed, mine )
{
   var tail = String( listed || "" ).replace( /^X+/, "" );

   if( ( tail === "" ) || ( String( mine || "" ) === "" ) )
      return false;

   return ( tail === listed ) ? ( listed === mine ) : ( ( mine.length === listed.length ) && mine.endsWith( tail ) );
}

// NOTE: The sessions as Health shows them - how many, how many idle ("c_session_idle_ms"), and by person, the most recently
// seen first: their sessions, when last seen (a unique), from where, and whether this tab's ("mine") is among them. A
// person is their PIN - shown by name only, PINs being kept out of sight (2026-10-10) - or, the PIN redacted, their
// name; sessions not signed in yet, with neither, are one row.
function sessions_summary( sessions, now_ms, mine )
{
   var by_pin = { };
   var idle = 0;

   ( sessions || [ ] ).forEach( function( session )
   {
      var last = node_time_unique( session.last );

      if( ( last !== "" ) && ( now_ms - Number( last ) >= c_session_idle_ms ) )
         ++idle;

      var who = /^X+$/.test( session.pin ) ? "name " + session.name : session.pin;
      var person = by_pin[ who ];

      if( !person )
         person = by_pin[ who ] = { name: session.name, count: 0, last: "", addresses: [ ], yours: false };

      ++person.count;

      if( last > person.last )
         person.last = last;

      if( ( session.address !== "" ) && ( person.addresses.indexOf( session.address ) < 0 ) )
         person.addresses.push( session.address );

      if( is_same_session( session.session, mine ) )
         person.yours = true;
   } );

   var people = Object.keys( by_pin ).map( function( pin ) { return by_pin[ pin ]; } );

   people.sort( function( a, b ) { return ( a.last === b.last ) ? 0 : ( ( a.last > b.last ) ? -1 : 1 ); } );

   return { total: ( sessions || [ ] ).length, idle: idle, people: people };
}

// NOTE: Health's line for them - "12 open · 9 idle an hour or more", or that there are none.
function sessions_line( summary )
{
   if( summary.total === 0 )
      return "No sessions open.";

   return summary.total + ( summary.total === 1 ? " session" : " sessions" ) + " open"
    + ( summary.idle > 0 ? " · " + summary.idle + " idle an hour or more" : "" ) + ".";
}

// NOTE: The Overview's sessions figure - how many open, and beneath it how many idle; "summary" null, the node did not say.
function sessions_stat( summary )
{
   if( summary === null )
      return { value: "Not reported", note: "Waiting on the node", reported: false };

   return { value: String( summary.total ), note: ( summary.idle > 0 ) ? summary.idle + " idle an hour or more" : "None idle", reported: true };
}

// NOTE: "system_schedule" - a line each: when it next runs (UTC), its name, then what else the node says of it, as it is.
function parse_schedule( text )
{
   var entries = [ ];

   String( text || "" ).split( /\r?\n/ ).forEach( function( line )
   {
      var m = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+(\S+)\s*(.*)$/.exec( line.trim( ) );

      if( m )
         entries.push( { next: node_time_unique( m[ 1 ] ), name: m[ 2 ], detail: m[ 3 ].trim( ) } );
   } );

   return entries;
}

// NOTE: "system_listeners" - a line each: the port, the service, and for the peer port the chains it serves, in brackets.
// Named as people would know them; a service not known here, as the node names it.
const c_listener_names = { rpc_core: "Core protocol", rpc_peer: "Peers", web_rest: "Web" };

function parse_listeners( text )
{
   var listeners = [ ];

   String( text || "" ).split( /\r?\n/ ).forEach( function( line )
   {
      var m = /^(\d+)\s+(\S+)\s*(?:\(([^)]*)\))?/.exec( line.trim( ) );

      if( !m )
         return;

      var chains = m[ 3 ] ? m[ 3 ].split( "," ).filter( function( chain ) { return chain.trim( ) !== ""; } ).length : 0;

      listeners.push( { port: m[ 1 ], service: m[ 2 ], name: c_listener_names[ m[ 2 ] ] || m[ 2 ], chains: chains } );
   } );

   return listeners;
}

// NOTE: How the ntfy server's address looks, for the box it is typed into - the machine this page came from, on ntfy's
// port beside it. Only an example: where ntfy runs is the owner's to say.
function ntfy_server_example( hostname )
{
   return "https://" + ( String( hostname || "" ).trim( ) || "<address>" ) + ":8443";
}

// ====================================================================
// Setting up a new node (2026-10-12 - "Home App Scope", Setting up a new node)
// ====================================================================

// NOTE: What Enter does in setting up's two password fields (2026-10-13): from the first, on to "Type it again" once
// the password is long enough; from the second, once the two match, it makes the words ("make") - as "Make my twelve
// words" would. Only moving the focus there left nothing seeming to happen, so it looked as if Enter sometimes worked
// (2026-10-13). Otherwise what is wrong: "short" or "different".
function setup_password_enter( field, password, again, long_enough )
{
   if( !long_enough )
      return { focus: "", problem: "short", make: false };

   if( field === "new" )
      return { focus: "setup_password_confirm", problem: "", make: false };

   if( password !== again )
      return { focus: "", problem: "different", make: false };

   return { focus: "", problem: "", make: true };
}

// NOTE: The still-alive token (2026-10-13 - "637f4e60", "944901f7"): the first twelve hex of the SHA-256 of admin's
// PIN and the entropy the node suggested with it - nobody else could make it, none of the entropy is in the URL, and it
// is as long as a DDNS token. "sha256" is the page's own ("hex_sha256").
function setup_alive_token( pin, suggested, sha256 )
{
   return String( sha256( String( pin || "" ) + String( suggested || "" ) ) ).toLowerCase( ).substr( 0, 12 );
}

// NOTE: The node's answer to it - this browser's address with every character an "X" when it was in time and kept the node
// waiting ("kept"); the address as it is when not - admin's PIN gone ("gone"). Anything else - no answer, an error page -
// says nothing ("unknown").
function setup_alive_answer( text )
{
   var value = String( text || "" ).trim( );

   if( /^X+$/.test( value ) )
      return "kept";

   return /^[0-9A-Fa-f.:]+$/.test( value ) ? "gone" : "unknown";
}

// NOTE: The node refusing the first set up request - "This web session is not valid (or has expired)." - while someone
// else's setup holds admin's PIN.
function setup_refused( text )
{
   return /not valid|has expired/i.test( String( text || "" ) );
}

// NOTE: The node refusing the second, its PIN gone - it waits five minutes from its last word with the tab that has it
// (2026-10-12). Then it answers "System is currently locked for administration." - as it also does, for a moment, while
// another admin command runs, so the page asks again before believing it. A node that has restarted since - or been made
// new again - never gave that PIN: "User credentials are either invalid or incorrect." (2026-10-13, carrying on
// in a tab kept from before). The password is the page's own, so only the PIN can be wrong.
function setup_pin_gone( text )
{
   return setup_refused( text ) || /locked for administration|credentials are either invalid or incorrect/i.test( String( text || "" ) );
}

// NOTE: The node's answer to the first set up request ("POST /cws/devices?access=admin") - admin's PIN and the entropy the
// node suggests, "32364 4651a055cc23e9ca17aa2582cb586c68". null for anything else - an error is said apart, by the page.
function setup_reply( text )
{
   var match = String( text || "" ).trim( ).match( /^([0-9]{5})\s+([0-9a-f]{32,})$/ );

   return ( match === null ) ? null : { pin: match[ 1 ], suggested: match[ 2 ] };
}

// NOTE: What is kept for the tab between the two requests, so a reload can still finish - the PIN and the node's suggestion,
// never the words or the person's randomness (those are made again). null for anything else.
function setup_kept( stored )
{
   try
   {
      var value = JSON.parse( stored );

      if( value && /^[0-9]{5}$/.test( value.pin ) && /^[0-9a-f]{32,}$/.test( value.suggested ) )
         return { pin: value.pin, suggested: value.suggested };
   }
   catch( e )
   {
   }

   return null;
}

// NOTE: A bubble's colour from three random bytes (2026-10-13: "different colors ... randomised RGB values") - the
// first two choose the hue anywhere round the wheel, the third how vivid and how light, within a band every bubble can be
// seen in, on a light page or a dark one. "rgb" for its style, "hex" for its pop's sample.
function bubble_colour( bytes )
{
   var hue = ( ( bytes[ 0 ] << 8 ) | bytes[ 1 ] ) % 360;
   var saturation = 0.55 + ( bytes[ 2 ] >> 4 ) / 15 * 0.35;
   var lightness = 0.45 + ( bytes[ 2 ] & 15 ) / 15 * 0.15;

   var chroma = ( 1 - Math.abs( 2 * lightness - 1 ) ) * saturation;
   var sector = hue / 60;
   var second = chroma * ( 1 - Math.abs( sector % 2 - 1 ) );

   var parts = [ [ chroma, second, 0 ], [ second, chroma, 0 ], [ 0, chroma, second ], [ 0, second, chroma ], [ second, 0, chroma ],
    [ chroma, 0, second ] ][ Math.floor( sector ) ];

   var rgb = parts.map( function( part ) { return Math.round( ( part + lightness - chroma / 2 ) * 255 ); } );

   return { rgb: "rgb(" + rgb.join( ", " ) + ")", hex: rgb.map( function( n ) { return ( n < 16 ? "0" : "" ) + n.toString( 16 ); } ).join( "" ) };
}

// NOTE: The person's randomness as hex, "length" characters - every pop's time, place and colour (and the misses' times)
// with the browser's own random numbers, hashed by "sha256" (hex in, hex out: "hex_sha256( )" in the page). Long enough to mix
// with the node's suggestion by "xor_hex_data" - several hashes chained when one is too short.
function randomness_hex( samples, browser_hex, sha256, length )
{
   var text = ( samples || [ ] ).map( function( sample )
   {
      return sample.t.toFixed( 3 ) + "," + Math.round( sample.x || 0 ) + "," + Math.round( sample.y || 0 ) + ( sample.hit ? "+" : "-" )
       + ( sample.c || "" );
   } ).join( ";" ) + "|" + String( browser_hex || "" );

   var hex = "";

   for( var n = 0; hex.length < length; n++ )
      hex += sha256( n + ":" + text );

   return hex.substr( 0, length );
}

// NOTE: The three words to pick from when checking word "index" - the right one and two others from the list, in an order
// "random( )" (0 to 1) decides. Never one of the person's other words, so a slip on the paper is caught.
function word_choices( words, index, wordlist, random )
{
   var right = words[ index ];
   var choices = [ right ];

   for( var tries = 0; ( choices.length < 3 ) && ( tries < 200 ); tries++ )
   {
      var other = wordlist[ Math.floor( random( ) * wordlist.length ) ];

      if( other && ( choices.indexOf( other ) < 0 ) && ( words.indexOf( other ) < 0 ) )
         choices.push( other );
   }

   for( var i = choices.length - 1; i > 0; i-- )
   {
      var j = Math.floor( random( ) * ( i + 1 ) );
      var swap = choices[ i ];

      choices[ i ] = choices[ j ];
      choices[ j ] = swap;
   }

   return choices;
}

// ---- People's search and pages (2026-10-28: the list had grown long enough to scroll)

// NOTE: How many people a page shows - and the search is offered only when there are more than this.
const c_people_page_size = 10;

const c_people_status_words = { admin: "administrator", active: "active", unclaimed: "not yet claimed no username", inactive: "inactive disabled" };

// NOTE: Those of "people" (from "parse_people( )") People lists - the inactive (disabled) only when "inactive" is ticked
// (2026-11-09: hidden unless asked for).
function people_shown( people, inactive )
{
   return ( people || [ ] ).filter( function( person ) { return inactive || ( person.status !== "inactive" ); } );
}

// NOTE: Those of "people" (from "parse_people( )") matching "query" - each of its words found in the name, the PIN or the
// status as People shows it ("not yet claimed"), case aside - and the name waiting for one unclaimed (2026-11-30). Nothing typed
// matches everyone.
function people_matching( people, query )
{
   var words = String( query || "" ).toLowerCase( ).split( /\s+/ ).filter( function( word ) { return word !== ""; } );

   return ( people || [ ] ).filter( function( person )
   {
      var said = ( person.name + " " + ( person.nominated || "" ) + " " + person.pin + " " + ( c_people_status_words[ person.status ] || "" ) ).toLowerCase( );

      return words.every( function( word ) { return said.indexOf( word ) >= 0; } );
   } );
}

// NOTE: Page "page" (from 1) of "count" rows, "size" a page - held within the pages there are, so a page emptied by a removal
// or a narrower search shows the last one: { page, pages, from, to }, "from" and "to" indexes ("to" not included).
function people_page( count, page, size )
{
   var each = size || c_people_page_size;
   var pages = Math.max( 1, Math.ceil( count / each ) );
   var at = Math.min( Math.max( 1, Math.floor( Number( page ) || 1 ) ), pages );

   return { page: at, pages: pages, from: ( at - 1 ) * each, to: Math.min( count, at * each ) };
}

// NOTE: Above the list - how many, which of them shown, and how many a search matched: "57 people", "11-20 of 57 people",
// "3 of 57 match", "11-20 of 23 matching"; "No one matches" for none.
function people_count_text( total, matched, searching, shown )
{
   var ranged = ( shown.pages > 1 ) ? ( shown.from + 1 ) + "–" + shown.to + " of " : "";

   if( !searching )
      return ranged + counted( total, "person", "people" );

   if( matched === 0 )
      return "No one matches";

   return ( ranged !== "" ) ? ranged + matched + " matching" : matched + " of " + total + " match";
}

// ---- A list sorted by its column headers (2026-11-29) - People and Files alike.

// NOTE: Two values as a sort compares them - numbers by size, text case aside and with numbers in it by their size ("file 9"
// before "file 10"), a list by its first difference.
function values_compared( a, b )
{
   if( Array.isArray( a ) && Array.isArray( b ) )
   {
      for( var i = 0; i < Math.min( a.length, b.length ); i++ )
      {
         var each = values_compared( a[ i ], b[ i ] );

         if( each !== 0 )
            return each;
      }

      return a.length - b.length;
   }

   if( ( typeof a === "number" ) && ( typeof b === "number" ) )
      return ( a < b ) ? -1 : ( ( a > b ) ? 1 : 0 );

   return Math.sign( String( a ).localeCompare( String( b ), "en", { sensitivity: "base", numeric: true } ) );
}

// NOTE: "items" in the order of "sort" ({ key, descending }), each compared by its value from "columns[ key ]"; ties keep the order
// they came in. Not sorted for a key "columns" doesn't have.
function list_sorted( items, sort, columns )
{
   var value = sort && columns[ sort.key ];
   var list = ( items || [ ] ).slice( );

   if( !value )
      return list;

   return list.map( function( item, at ) { return { item: item, at: at, value: value( item ) }; } ).sort( function( a, b )
   {
      var order = values_compared( a.value, b.value );

      return ( order !== 0 ) ? ( sort.descending ? -order : order ) : ( a.at - b.at );
   } ).map( function( entry ) { return entry.item; } );
}

// NOTE: The sort once a column's header is chosen - the same column again turns it round; another starts its own way round, largest
// first for those in "descending_first".
function sort_chosen( sort, key, descending_first )
{
   if( sort && ( sort.key === key ) )
      return { key: key, descending: !sort.descending };

   return { key: key, descending: ( descending_first || [ ] ).indexOf( key ) >= 0 };
}

// NOTE: How People can be sorted, by its headers - by person to begin with, as it always was: admin first, then everyone by name,
// then those not yet claimed by PIN; by status in the order admin, active, not yet claimed, inactive, then by name.
const c_people_status_order = [ "admin", "active", "unclaimed", "inactive" ];

const c_people_sort_columns = {
 person: function( person ) { return [ ( person.status === "admin" ) ? 0 : ( ( person.name !== "" ) ? 1 : 2 ), person.name, person.pin ]; },
 pin: function( person ) { return person.pin; },
 status: function( person ) { return [ c_people_status_order.indexOf( person.status ), person.name, person.pin ]; } };

const c_people_sort_default = { key: "person", descending: false };

// ---- Files (2026-11-28) - each person's own files on the node: the node's "upload" with a session puts one in their own folder,
// "user-files" lists and deletes them, and "/(0)/<user>/<name>" with the session fetches one.

// NOTE: How many files a page shows - and the search is offered only when there are more than this, as People.
const c_files_page_size = 10;

// NOTE: Before the name of a file in the person's private folder, which only they can open (2026-11-29).
const c_files_private_prefix = "private/";

// NOTE: A "prefixed" name - its Unix time (9 to 11 digits), or since 2026-11-29 a "unix_unique" value (that time and three digits
// more), then a space.
const c_files_prefixed_name = /^(\d{9,14}) (.+)$/;

// NOTE: The Unix seconds from a prefix - a "unix_unique" value's last three digits are a count within the second.
function prefixed_seconds( digits )
{
   return ( digits.length > 11 ) ? Math.floor( Number( digits ) / 1000 ) : Number( digits );
}

// NOTE: A file's prefix as a "unix_unique" value, 0 for none - so two of one name in the same second are still in the order they
// were uploaded (2026-11-30). A Unix time's is just before its second's first, as the earlier way came before.
function prefixed_unique( name )
{
   var own = ( name.indexOf( c_files_private_prefix ) === 0 ) ? name.substring( c_files_private_prefix.length ) : name;
   var found = c_files_prefixed_name.exec( own );

   return !found ? 0 : ( ( found[ 1 ].length > 11 ) ? Number( found[ 1 ] ) : ( Number( found[ 1 ] ) * 1000 ) - 1 );
}

// NOTE: The person's files from a "user-files" review in text - a name a line, "[none]" for none - newest first, then by name. A
// name uploaded "prefixed" starts with its Unix time and a space, and one in their private folder with "private/": { name (as the
// node has it), shown (without either), time (Unix seconds, or null), private }. null for an answer that isn't a list ("Error: ...").
// With "details" (2026-11-29), each line is "<modified> <bytes> <name>": "bytes" added, and "time" the modified time where the name
// has none.
function parse_user_files( text, details )
{
   var answer = String( text == null ? "" : text ).trim( );

   if( /^error/i.test( answer ) )
      return null;

   if( ( answer === "" ) || ( answer === "[none]" ) )
      return [ ];

   var files = answer.split( "\n" ).map( function( line ) { return line.replace( /\r$/, "" ); } )
    .filter( function( line ) { return line !== ""; } ).map( function( line )
   {
      var detail = details ? /^(\d+) (\d+) (.+)$/.exec( line ) : null;
      var name = detail ? detail[ 3 ] : line;
      var is_private = ( name.indexOf( c_files_private_prefix ) === 0 );
      var own = is_private ? name.substring( c_files_private_prefix.length ) : name;
      var prefixed = c_files_prefixed_name.exec( own );
      var file = { name: name, shown: prefixed ? prefixed[ 2 ] : own, time: prefixed ? prefixed_seconds( prefixed[ 1 ] ) : null, private: is_private };

      if( details )
      {
         file.bytes = detail ? Number( detail[ 2 ] ) : 0;

         if( ( file.time === null ) && detail )
            file.time = Number( detail[ 1 ] );
      }

      return file;
   } );

   return files.sort( function( a, b )
   {
      if( ( a.time !== null ) && ( b.time !== null ) && ( a.time !== b.time ) )
         return b.time - a.time;

      if( ( a.time === null ) !== ( b.time === null ) )
         return ( a.time === null ) ? 1 : -1;

      return ( a.shown < b.shown ) ? -1 : ( ( a.shown > b.shown ) ? 1 : ( prefixed_unique( b.name ) - prefixed_unique( a.name ) ) );
   } );
}

// NOTE: The files sent in messages ("user-files" with "attached", 2026-12-15 - "<name> <messages>" a line), by name - each { count,
// room, label }: since 2026-12-16 the room of its latest message, and that message's label for it if it had one ("attachment_label( )"),
// "" where not given. Null for a refusal.
function parse_attached_files( text )
{
   var answer = String( text == null ? "" : text ).trim( );

   if( /^error/i.test( answer ) )
      return null;

   var uses = { };

   answer.split( "\n" ).forEach( function( line )
   {
      var found = /^(\S+) (\d+)(?: ([0-9]{7}))?(?: ([0-9a-f]+))?\r?$/.exec( line );

      if( found && ( Number( found[ 2 ] ) > 0 ) )
         uses[ found[ 1 ] ] = { count: Number( found[ 2 ] ), room: found[ 3 ] || "", label: found[ 4 ] || "" };
   } );

   return uses;
}

// NOTE: A picture's kind from its first bytes, or "" - for a file sent sealed, kept under no extension, whose name isn't known
// (2026-12-16: sent before its label was kept). Those a browser draws and a message shows small.
function picture_type_of( bytes )
{
   var b = bytes || [ ];
   var starts = function( list, at ) { return list.every( function( value, i ) { return b[ ( at || 0 ) + i ] === value; } ); };

   if( starts( [ 0x89, 0x50, 0x4e, 0x47 ] ) )
      return "image/png";

   if( starts( [ 0xff, 0xd8, 0xff ] ) )
      return "image/jpeg";

   if( starts( [ 0x47, 0x49, 0x46, 0x38 ] ) )
      return "image/gif";

   return ( starts( [ 0x52, 0x49, 0x46, 0x46 ] ) && starts( [ 0x57, 0x45, 0x42, 0x50 ], 8 ) ) ? "image/webp" : "";
}

// NOTE: What File info says of a file (2026-12-16), as [ label, value ] rows - "file" { name (as shown, "" where not known: sealed
// without its key here), stored (as kept), size, when (each as said), bytes, uses (the messages it was sent in), room (the latest one's
// name, if known), private, sealed }.
function file_info_rows( file )
{
   var rows = [ [ "Name", file.name || "Not known on this device" ] ];
   var bytes = Number( file.bytes ) || 0;

   rows.push( [ "Size", file.size + ( ( bytes >= 1000 ) ? " (" + String( bytes ).replace( /\B(?=(\d{3})+(?!\d))/g, "," ) + " bytes)" : "" ) ] );
   rows.push( [ "Uploaded", file.when ] );

   if( file.uses > 0 )
   {
      rows.push( [ "Source", "Message attachment" ] );
      rows.push( [ "Sent in", ( ( file.uses === 1 ) ? "1 message" : file.uses + " messages" ) + ( file.room ? ", the latest in " + file.room : "" ) ] );
   }
   else
      rows.push( [ "Source", "Uploaded" ] );

   rows.push( [ "Who can open it", file.private ? "Only you" : ( file.sealed ? "Only those with the room's key - it's encrypted"
    : "Anyone signed in here" ) ] );

   if( file.stored !== file.name )
      rows.push( [ "Kept as", file.stored ] );

   return rows;
}

// NOTE: A file's name as listed - one kept by its hash (a file sent in a message, 2026-12-15) cut to its first twelve, and its kind.
function short_file_name( name )
{
   var found = /^([0-9a-f]{12})[0-9a-f]{52}(\.[a-z0-9]{1,8})?$/.exec( String( name || "" ) );

   return found ? found[ 1 ] + "\u2026" + ( found[ 2 ] || "" ) : String( name || "" );
}

// NOTE: A file's name as listed, searched and sorted by - the name it was sent with, once known ("original", 2026-12-16: a file sent
// in a message is kept by its hash), else as kept.
function file_shown_name( file )
{
   return file.original || file.shown;
}

// NOTE: Those of "files" (from "parse_user_files( )") whose name has each word of "query", case aside. Nothing typed matches all.
function files_matching( files, query )
{
   var words = String( query || "" ).toLowerCase( ).split( /\s+/ ).filter( function( word ) { return word !== ""; } );

   return ( files || [ ] ).filter( function( file )
   {
      var name = file_shown_name( file ).toLowerCase( );

      return words.every( function( word ) { return name.indexOf( word ) >= 0; } );
   } );
}

// NOTE: Those of "files" a choice of which to show keeps (2026-11-29): "private", "open" (not private) or anything else for all.
function files_filtered( files, which )
{
   return ( files || [ ] ).filter( function( file )
   {
      return ( which === "private" ) ? file.private : ( ( which === "open" ) ? !file.private : true );
   } );
}

// NOTE: How the list of files can be sorted, by its headers ("list_sorted( )") - newest first to begin with; size and when start
// largest and newest first.
const c_files_sort_columns = { name: function( file ) { return file_shown_name( file ); }, size: function( file ) { return file.bytes || 0; },
 when: function( file ) { return file.time || 0; } };

const c_files_sort_first_descending = [ "size", "when" ];

const c_files_sort_default = { key: "when", descending: true };

// NOTE: All the person's files together - "12 files, 3.4 MB" - for what they use of the node (2026-11-29: until there are quotas).
function files_used_text( files )
{
   var all = files || [ ];

   return counted( all.length, "file", "files" ) + ", " + bytes_text( all.reduce( function( sum, file ) { return sum + ( file.bytes || 0 ); }, 0 ) );
}

// NOTE: Everyone's use of their files, from a "user-files" review with "usage" (admin, 2026-11-29): a first line "<free> <size>" for
// the disk (in bytes, both 0 where the node can't say), then "<bytes> <files> <user>" a person. { free, size (null where not known),
// people: [ { user, bytes, files } ] largest first, then by name; bytes, files (all together) }; null for an answer that isn't one.
function parse_files_usage( text )
{
   var lines = String( text == null ? "" : text ).trim( ).split( "\n" ).map( function( line ) { return line.replace( /\r$/, "" ); } );
   var disk = /^(\d+) (\d+)$/.exec( lines[ 0 ] );

   if( !disk )
      return null;

   var people = lines.slice( 1 ).map( function( line ) { return /^(\d+) (\d+) (.+)$/.exec( line ); } ).filter( function( found ) { return !!found; } )
    .map( function( found ) { return { user: found[ 3 ], bytes: Number( found[ 1 ] ), files: Number( found[ 2 ] ) }; } );

   people.sort( function( a, b ) { return ( b.bytes - a.bytes ) || ( ( a.user < b.user ) ? -1 : ( ( a.user > b.user ) ? 1 : 0 ) ); } );

   var size = Number( disk[ 2 ] );

   return { free: size ? Number( disk[ 1 ] ) : null, size: size || null, people: people,
    bytes: people.reduce( function( sum, person ) { return sum + person.bytes; }, 0 ),
    files: people.reduce( function( sum, person ) { return sum + person.files; }, 0 ) };
}

// NOTE: Health's line for everyone's files - "6 files, 1 MB - 3 people", or that there are none.
function files_usage_text( usage )
{
   if( !usage || ( usage.files === 0 ) )
      return "Nobody has uploaded a file yet";

   return counted( usage.files, "file", "files" ) + ", " + bytes_text( usage.bytes ) + " - " + counted( usage.people.length, "person", "people" );
}

// NOTE: Health's line for the disk the files are kept on - "4.7 GB free of 47 GB", or that the node can't say.
function files_disk_text( usage )
{
   if( !usage || ( usage.size === null ) )
      return "How much room the disk has isn't known.";

   return bytes_text( usage.free ) + " free of " + bytes_text( usage.size ) + " on the disk.";
}

// NOTE: How the disk the files are kept on stands - "ok", "warn" under a tenth free, "problem" under a fiftieth, "quiet" not known.
function files_disk_state( usage )
{
   if( !usage || ( usage.size === null ) )
      return "quiet";

   var share = usage.free / usage.size;

   return ( share < 0.02 ) ? "problem" : ( ( share < 0.1 ) ? "warn" : "ok" );
}

// NOTE: Above the list, as People's - "12 files", "11-20 of 23 files", "3 of 12 match", "11-20 of 23 matching", "No file matches".
function files_count_text( total, matched, searching, shown )
{
   var ranged = ( shown.pages > 1 ) ? ( shown.from + 1 ) + "–" + shown.to + " of " : "";

   if( !searching )
      return ranged + counted( total, "file", "files" );

   if( matched === 0 )
      return "No file matches";

   return ( ranged !== "" ) ? ranged + matched + " matching" : matched + " of " + total + " match";
}

// NOTE: Whether a file's name starts with when it was uploaded ("prefixed") - one that doesn't is kept at a name of its own (the
// profile picture, by "override"), so replacing it keeps that name (found by review, 2026-11-29).
function file_prefixed( file )
{
   var name = String( file && file.name || "" );

   if( name.indexOf( c_files_private_prefix ) === 0 )
      name = name.substring( c_files_private_prefix.length );

   return c_files_prefixed_name.test( name );
}

// NOTE: Those of the person's "files" shown as "name" - newest first - for an upload of that name (2026-11-29).
function files_named( files, name )
{
   return ( files || [ ] ).filter( function( file ) { return file.shown === name; } )
    .sort( function( a, b ) { return ( ( b.time || 0 ) - ( a.time || 0 ) ) || ( prefixed_unique( b.name ) - prefixed_unique( a.name ) ); } );
}

// NOTE: What is asked when an upload's name is already there ("ask_dialog( )"'s options) - "same", the same file ("when" it was
// uploaded): Upload it again or Skip; else a different one of that name: Replace it, Keep both or Skip. Skip has the focus, so
// Enter straight away uploads nothing twice and replaces nothing.
function upload_clash_dialog( name, same, when )
{
   if( same )
      return { title: name + " is already here", text: "The same file, uploaded " + when + ".", yes: "Upload it again", no: "Skip", focus: "no" };

   return { title: "There's already a file called " + name, text: "Uploaded " + when + ", and not the same as this one.", yes: "Replace it", other: "Keep both",
    no: "Skip", focus: "no" };
}

// NOTE: Bytes as lowercase hex - a digest from the browser's "crypto.subtle", to compare with the node's ("hash").
function bytes_hex( buffer )
{
   return Array.prototype.map.call( new Uint8Array( buffer ), function( byte ) { return ( byte < 16 ? "0" : "" ) + byte.toString( 16 ); } ).join( "" );
}

// NOTE: Backing up or restoring a person's keys refused ("keys=REPLACE|RESTORE", commit "0592816e", 2026-11-04), in words - the
// node's own for anything else. "Current keys" - none to back up; "Restore keys" - no backup to restore.
function user_keys_problem_text( problem )
{
   if( /^Current keys \(.*\) not found/.test( problem ) )
      return "There are no keys on the node to back up yet - they are set up on My account.";

   if( /^Restore keys \(.*\) not found/.test( problem ) )
      return "There is no backup of these keys to restore - none has been made yet.";

   return problem;
}

// NOTE: Under "This node is already being set up" (2026-11-12: "a countdown before you do Check again ... a full five minutes
// just to be sure") - "seconds" still to wait as minutes and seconds, or "" once there are none.
function setup_retry_wait_text( seconds )
{
   var left = Math.max( 0, Math.ceil( Number( seconds ) || 0 ) );

   if( left === 0 )
      return "";

   return "You can check again in " + Math.floor( left / 60 ) + ":" + String( left % 60 ).padStart( 2, "0" ) + ".";
}

// ---- Asking together (2026-11-25) - "ask_together( )" in "home.js"

// NOTE: A read's part in a batch, from its address - "<resource>\t<options>\t<request>" - or "" for one that can't be: not of
// "base" ("/cws"), without a session, a batch itself, or one carrying a password or a payload. The same read gives the same part,
// so its answer is found by it.
function batch_part( url, base )
{
   var text = String( url == null ? "" : url );

   if( ( base === "" ) || ( text.indexOf( base ) !== 0 ) )
      return "";

   var rest = text.substring( base.length );
   var at = rest.indexOf( "?" );
   var path = ( at < 0 ) ? rest : rest.substring( 0, at );

   if( ( path !== "" ) && ( path.charAt( 0 ) !== "/" ) )
      return "";

   var values = { };

   try
   {
      var resource = decodeURIComponent( path.substring( 1 ) );

      ( ( at < 0 ) ? "" : rest.substring( at + 1 ) ).split( "&" ).forEach( function( pair )
      {
         var equals = pair.indexOf( "=" );

         if( equals > 0 )
            values[ pair.substring( 0, equals ) ] = decodeURIComponent( pair.substring( equals + 1 ) );
      } );
   }
   catch( e )
   {
      return "";
   }

   if( !values.session || ( "passwd" in values ) || ( "payload" in values ) || ( resource === "batch" ) )
      return "";

   var part = resource + "\t" + ( values.options || "" ) + "\t" + ( values.request || "" );

   return /[\n\r]/.test( part ) || ( part.split( "\t" ).length !== 3 ) ? "" : part;
}

// NOTE: Whose read it is - "<access>/<device>/<session>" from its address, "" if it has no session. A kept answer is given only to
// the same, so never to another account or session (found by review, 2026-11-25).
function batch_owner( url )
{
   var text = String( url == null ? "" : url );
   var at = text.indexOf( "?" );
   var values = { };

   ( ( at < 0 ) ? "" : text.substring( at + 1 ) ).split( "&" ).forEach( function( pair )
   {
      var equals = pair.indexOf( "=" );

      if( equals > 0 )
         values[ pair.substring( 0, equals ) ] = pair.substring( equals + 1 );
   } );

   return values.session ? ( values.access || "" ) + "/" + ( values.device || "" ) + "/" + values.session : "";
}

// NOTE: A batch's answers in order - null if it isn't "count" of them (the node refused it all, or doesn't know "batch").
function parse_batch( text, boundary, count )
{
   if( ( text == null ) || ( boundary === "" ) || ( count < 2 ) )
      return null;

   var answers = String( text ).split( "\n" + boundary + "\n" );

   return ( answers.length === count ) ? answers : null;
}

if( typeof module !== "undefined" )
{
   module.exports = {
      values_compared: values_compared,
      list_sorted: list_sorted,
      sort_chosen: sort_chosen,
      c_people_sort_columns: c_people_sort_columns,
      c_people_sort_default: c_people_sort_default,
      c_files_sort_columns: c_files_sort_columns,
      c_files_sort_first_descending: c_files_sort_first_descending,
      c_files_sort_default: c_files_sort_default,
      files_filtered: files_filtered,
      files_used_text: files_used_text,
      files_named: files_named,
      file_prefixed: file_prefixed,
      upload_clash_dialog: upload_clash_dialog,
      bytes_hex: bytes_hex,
      parse_files_usage: parse_files_usage,
      files_usage_text: files_usage_text,
      files_disk_text: files_disk_text,
      files_disk_state: files_disk_state,
      parse_user_files: parse_user_files,
      parse_attached_files: parse_attached_files,
      picture_type_of: picture_type_of,
      file_info_rows: file_info_rows,
      short_file_name: short_file_name,
      file_shown_name: file_shown_name,
      files_matching: files_matching,
      files_count_text: files_count_text,
      c_files_page_size: c_files_page_size,
      batch_part: batch_part,
      batch_owner: batch_owner,
      parse_batch: parse_batch,
      setup_retry_wait_text: setup_retry_wait_text,
      user_keys_problem_text: user_keys_problem_text,
      people_matching: people_matching,
      people_page: people_page,
      people_count_text: people_count_text,
      people_shown: people_shown,
      parse_system: parse_system,
      setup_reply: setup_reply,
      setup_refused: setup_refused,
      setup_password_enter: setup_password_enter,
      c_home_ntfy_topic_request: c_home_ntfy_topic_request,
      c_home_ntfy_test_request: c_home_ntfy_test_request,
      ntfy_server_example: ntfy_server_example,
      setup_pin_gone: setup_pin_gone,
      setup_alive_token: setup_alive_token,
      node_time_unique: node_time_unique,
      parse_web_sessions: parse_web_sessions,
      sessions_summary: sessions_summary,
      is_same_session: is_same_session,
      sessions_line: sessions_line,
      sessions_stat: sessions_stat,
      parse_schedule: parse_schedule,
      parse_listeners: parse_listeners,
      setup_alive_answer: setup_alive_answer,
      c_home_devt_request: c_home_devt_request,
      c_home_demo_request: c_home_demo_request,
      parse_flag: parse_flag,
      node_kind_text: node_kind_text,
      health_issues: health_issues,
      health_heading: health_heading,
      setup_kept: setup_kept,
      randomness_hex: randomness_hex,
      bubble_colour: bubble_colour,
      word_choices: word_choices,
      security_text: security_text,
      warns_master_password: warns_master_password,
      arriving_screen: arriving_screen,
      normalise_unlock_key: normalise_unlock_key,
      c_home_keys_request: c_home_keys_request,
      c_home_secure_request: c_home_secure_request,
      c_home_keys_unavailable: c_home_keys_unavailable,
      parse_secure: parse_secure,
      parse_key_count: parse_key_count,
      people_summary: people_summary,
      parse_uptime: parse_uptime,
      uptime_words: uptime_words,
      node_line: node_line,
      parse_log_names: parse_log_names,
      parse_log_lines: parse_log_lines,
      log_options: log_options,
      people_note: people_note,
      keys_note: keys_note,
      last_key_unlock: last_key_unlock,
      key_unlock_text: key_unlock_text,
      key_error_text: key_error_text,
      people_waiting_text: people_waiting_text,
      log_line_kind: log_line_kind,
      log_view: log_view,
      log_line_parts: log_line_parts,
      log_problems: log_problems,
      problem_lines: problem_lines,
      log_problems_text: log_problems_text,
      rooms_filling: rooms_filling,
      rooms_fullest: rooms_fullest,
      rooms_filling_text: rooms_filling_text,
      room_filling_line: room_filling_line,
      home_apps: home_apps,
      home_sections: home_sections,
      home_section: home_section,
      role_text: role_text,
      chat_summary: chat_summary,
      chat_summary_text: chat_summary_text,
      needs_you: needs_you,
      short_device: short_device,
      device_rows: device_rows,
      devices_shown: devices_shown,
      more_devices_text: more_devices_text
   };
}
