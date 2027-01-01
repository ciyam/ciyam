// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Pure functions for the accounts page - reading the server's replies about accounts,
// and checking what a person types before anything is sent. Loads in the browser as plain
// globals and in Node through "module.exports", so all of it is covered by
// "account_parse_test.js" without a server or a browser. Relies on "is_valid_username( )"
// and "password_strength( )" from "chat_parse.js", which the page loads first.

const c_account_pin_pattern = /^[0-9]{5}$/;

// NOTE: A code - the server's "secret" - is 12 characters: three, four and three lower case letters
// with a hyphen between each ("qiu-ddxb-cht"), from "create_access_token( )" in
// "ciyam_web_session.cpp".
const c_account_code_pattern = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

const c_account_code_letters = 10;

const c_account_no_seed = "@none";

const c_account_suggestion_prefix = "?";

const c_account_page = "account.html";

const c_account_code_param = "code=";

const c_account_welcome_hash = "welcome";

// NOTE: A code as typed or pasted - in capitals, with spaces, or without its hyphens - in the
// server's own form, or "" if it cannot be one.
function normalise_code( text )
{
   var value = String( text || "" ).toLowerCase( ).replace( /[\s-]+/g, "" );

   if( !/^[a-z]+$/.test( value ) || ( value.length !== c_account_code_letters ) )
      return "";

   return value.substr( 0, 3 ) + "-" + value.substr( 3, 4 ) + "-" + value.substr( 7 );
}

function is_account_pin( text )
{
   return c_account_pin_pattern.test( String( text || "" ) );
}

// NOTE: What "POST /cws/devices?access=<code or PIN>" answered, before any password:
//
//   "<pin> @none"             an account with no username yet - the PIN a code has just made,
//                             or a nominated PIN with no username
//   "<pin> @none <name>"      a nominated PIN whose username admin chose
//   "<pin> @none ?<name>"     a nominated PIN whose username admin only suggested
//   "<device token>"          the PIN already has a password - nothing to set up
//   "Error: ..."              an unknown PIN
//
// The server answers an unknown nominated name that is not a valid username - "55887" - as
// if it were one; such a name is not offered.
function parse_join_reply( reply )
{
   var text = String( reply || "" ).trim( );

   if( text.indexOf( "Error: " ) === 0 )
      return { kind: "error", error: text.substring( 7 ) };

   var parts = text.split( /\s+/ );

   if( ( parts.length === 1 ) && ( parts[ 0 ] !== "" ) )
      return { kind: "claimed" };

   if( ( parts.length < 2 ) || !is_account_pin( parts[ 0 ] ) || ( parts[ 1 ] !== c_account_no_seed ) )
      return { kind: "error", error: "The server's answer was not understood." };

   var result = { kind: "open", pin: parts[ 0 ], username: "", fixed: false };

   var name = ( parts.length > 2 ) ? parts[ 2 ] : "";

   var suggested = ( name.indexOf( c_account_suggestion_prefix ) === 0 );

   if( suggested )
      name = name.substring( 1 );

   if( ( name !== "" ) && is_valid_username( name ) )
   {
      result.username = name;
      result.fixed = !suggested;
   }

   return result;
}

// NOTE: The keys state ending a name in the users review (2026-11-07 - "7dc5cf6d"): "?" none on the node, "!" not backed up
// or changed since the backup; nothing after it, backed up as they are.
const c_people_keys_none = "?";
const c_people_keys_unsaved = "!";

// NOTE: Ending the name in place of the keys state when disabled (2026-11-09 - "d6ef2fe2"): the password hash all zeroes, so
// no sign in matches. Brought back by a reset of the password.
const c_people_inactive = "~";
const c_people_disabled_hash = "0".repeat( 64 );

// NOTE: Starting the name of one unclaimed with a name waiting for it (2026-11-30 - "e5d57ae3"): "_<name>" nominated, "_?<name>"
// only suggested ("c_account_suggestion_prefix").
const c_people_waiting = "_";

// NOTE: The users review, as text - a line per account, "<pin> <username>", with nothing after
// the space for an account nobody has claimed. admin's own PIN is not in it - admin is not an
// account in the system ODS - so it is added, as "own_name". admin comes first, then everyone
// by name - the inactive (disabled) in their place among them (2026-11-09: seen where
// they are once shown) - then the unclaimed by PIN. Each row's "keys" - "none", "unsaved" or
// "saved" from the name's end, or "" for one unclaimed or inactive and for admin added.
//
// One unclaimed may have a name waiting for it ("c_people_waiting") - its "name" stays "" (nobody has it yet), the name waiting
// in "nominated" ("" if none), "suggested" true if it is only suggested.
function parse_people( text, own_pin, own_name )
{
   var rows = [ ];

   String( text || "" ).split( "\n" ).forEach( function( line )
   {
      var match = line.replace( /\r$/, "" ).match( /^([0-9]{5})(?: (.*))?$/ );

      if( match === null )
         return;

      var name = ( match[ 2 ] || "" ).trim( );
      var keys = "";
      var inactive = false;
      var nominated = "";
      var suggested = false;

      if( name.charAt( 0 ) === c_people_waiting )
      {
         nominated = name.substring( 1 );
         suggested = ( nominated.charAt( 0 ) === c_account_suggestion_prefix );

         if( suggested )
            nominated = nominated.substring( 1 );

         name = "";
      }

      if( name !== "" )
      {
         var mark = name.slice( -1 );

         inactive = ( mark === c_people_inactive );

         keys = inactive ? "" : ( ( mark === c_people_keys_none ) ? "none" : ( ( mark === c_people_keys_unsaved ) ? "unsaved" : "saved" ) );

         if( keys !== "saved" )
            name = name.slice( 0, -1 );
      }

      var row = { pin: match[ 1 ], name: name, you: ( match[ 1 ] === own_pin ), keys: keys, nominated: nominated, suggested: suggested };

      row.status = row.you ? "admin" : ( ( name === "" ) ? "unclaimed" : ( inactive ? "inactive" : "active" ) );

      rows.push( row );
   } );

   if( ( ( own_pin || "" ) !== "" ) && !rows.some( function( row ) { return row.you; } ) )
      rows.push( { pin: own_pin, name: own_name || "", you: true, status: "admin", keys: "", nominated: "", suggested: false } );

   var rank = { admin: 0, active: 1, inactive: 1, unclaimed: 2 };

   rows.sort( function( a, b )
   {
      if( rank[ a.status ] !== rank[ b.status ] )
         return rank[ a.status ] - rank[ b.status ];

      if( a.name !== b.name )
         return ( a.name < b.name ) ? -1 : 1;

      return ( a.pin < b.pin ) ? -1 : ( ( a.pin > b.pin ) ? 1 : 0 );
   } );

   return rows;
}

// NOTE: Under a person's name in People - their keys as the users review says (2026-11-07), "" if it says nothing.
function people_keys_text( keys )
{
   return { none: "No keys yet", unsaved: "Keys need backing up", saved: "Keys backed up" }[ keys ] || "";
}

// NOTE: People's row for one unclaimed (2026-11-30) - the name waiting for it, if any, as its name, and under it what it waits for.
function people_unclaimed_text( person )
{
   var waiting = ( person && person.nominated ) ? person.nominated : "";

   if( waiting === "" )
      return { name: "No username yet", sub: "Waiting for its first sign in" };

   if( person.suggested )
      return { name: waiting, sub: "Waiting for its first sign in - username suggested" };

   return { name: waiting, sub: "Waiting for its first sign in - username set" };
}

// NOTE: The options for "create user" with a PIN admin chooses. Both parts are optional:
// "nominated=" alone gives a random PIN and no username. A "?" makes the username only a
// suggestion.
function nominated_options( pin, username, suggestion )
{
   var value = "";

   if( pin !== "" )
      value += pin + ":";

   if( username !== "" )
      value += ( suggestion ? c_account_suggestion_prefix : "" ) + username;

   return "nominated=" + value;
}

// NOTE: What is wrong with a PIN and username admin is about to nominate, or "". The server
// takes a username already in use, or one that is not valid, without complaint, so they are
// checked here against the people already listed - and against a username already waiting for
// another account (2026-11-30): whichever is claimed second can't have it, unless both are only
// suggested ("suggestion" true for this one), when the second just chooses another.
function nominate_problem( pin, username, people, suggestion )
{
   if( ( pin !== "" ) && !is_account_pin( pin ) )
      return "A PIN is 5 digits.";

   if( ( pin !== "" ) && people.some( function( row ) { return row.pin === pin; } ) )
      return "PIN " + pin + " is already in use.";

   if( ( username !== "" ) && !is_valid_username( username ) )
      return "A username is 3 to 12 characters: a-z, 0-9 and single hyphens, starting with a letter.";

   if( ( username !== "" ) && people.some( function( row ) { return row.name === username; } ) )
      return "Someone already has the username " + username + ".";

   if( ( username !== "" ) && people.some( function( row ) { return ( row.nominated === username ) && !( row.suggested && suggestion ); } ) )
      return "Another account is already waiting for the username " + username + ".";

   return "";
}

// NOTE: What is wrong with a new username and password, or "" - the same rules as the chat's
// change of password: at least "Weak", and typed the same twice.
function join_problem( username, password, confirm, pin )
{
   if( !is_valid_username( username ) )
      return "Choose a username of 3 to 12 characters: a-z, 0-9 and single hyphens, starting with a letter.";

   // NOTE: Rated as the meter rates it, the PIN and username counting for little (review, 2026-10-25).
   var strength = password_strength( password, [ pin, username ].filter( Boolean ) );

   if( strength.level < 1 )
      return password_refusal( strength );

   if( password !== confirm )
      return "The two passwords are not the same.";

   return "";
}

// NOTE: The address in the QR code admin shows: the page, with the code after "#" - a fragment
// never goes to the server, so it is in no log, and a phone's camera opens it straight into
// the Welcome screen with the code filled in. Scanning in the page itself would need the
// camera, which a browser allows only over HTTPS or on "localhost".
function join_url( origin, code )
{
   return String( origin ) + "/" + c_account_page + "#" + c_account_code_param + code;
}

// NOTE: Whether signing in failed because the node has never seen this browser's device token -
// one issued by a node since rebuilt, or by another node at the same address.
function is_unknown_device_error( error )
{
   return /Invalid device identity/.test( String( error || "" ) );
}

// NOTE: Whether a saved password was what was refused - the password, or the device it was hashed with - so the field is offered
// for one to be typed; not for anything else (the sign in's three seconds, the node unreachable) - found by review, 2026-10-29.
function is_saved_password_refused( error )
{
   return is_unknown_device_error( error ) || /credentials are either invalid or incorrect/i.test( String( error || "" ) );
}

// NOTE: The node's refusals of a display name said plainly - someone else's, or a username ("clashes" - anyone's, one's "own" too,
// 2026-12-22). Any other error is passed on as it came.
function refused_display_text( said, own )
{
   var text = String( said || "" );

   if( /already in use/.test( text ) )
      return "Someone else has that display name - choose another.";

   if( /another user's name|clashes with an existing user name/.test( text ) )
      return own ? "That's your username - leave this empty to show it." : "That's a username - choose another.";

   return text;
}

// NOTE: The server answers a code or a PIN it does not know - made up, mistyped, or a code already
// used (since ISS-034's fix) - as an invalid session, which reads as something wrong with the
// browser. So that one is said in the page's own words, as is a username that is someone's display name (2026-12-22); any other
// error is passed on as it came.
function refused_join_text( error, mode )
{
   var text = String( error || "" ).trim( ).replace( /^Error: /, "" );

   if( /has already been used as a display name$/.test( text ) )
      return "Someone already has that as their display name - choose another username.";

   if( !/not valid/.test( text ) )
      return text;

   return ( mode === "code" ) ? "That code isn't known, or has already been used." : "That PIN isn't known on this node.";
}

// NOTE: What the address asks for: "#code=<code>" or "#welcome" open the Welcome screen.
function parse_account_hash( hash )
{
   var text = String( hash || "" ).replace( /^#/, "" );

   if( text.indexOf( c_account_code_param ) === 0 )
      return { view: "welcome", code: normalise_code( decodeURIComponent( text.substring( c_account_code_param.length ) ) ) };

   if( text === c_account_welcome_hash )
      return { view: "welcome", code: "" };

   return { view: "", code: "" };
}

// NOTE: "GET /cws/devices" (2026-10-06) - this PIN's devices, one per line, "<device> <session>",
// with "*" after a session the server treats as active, then the device's name if its browser gave one (2026-12-06,
// "device_name_send( )"). "current" is this browser's own device, which cannot be removed from here. Anything not of that
// shape is left out; this browser comes first.
//
// Returns [ { device, session, active, current, signed_out, name } ].
function parse_devices( text, current )
{
   var devices = [ ];

   String( text || "" ).split( /\r?\n/ ).forEach( function( line )
   {
      var match = /^([A-Za-z0-9]+)\s+([A-Za-z0-9]+)(\*?)(?:\s+(.+))?$/.exec( line.trim( ) );

      if( match === null )
         return;

      // NOTE: A device that has signed in as this PIN before but has no session now is listed with twenty zeros for its session
      // (2026-10-26 - "known devices", kept in ".devices") - "signed_out". A name not of the node's rules is not shown.
      devices.push( { device: match[ 1 ], session: match[ 2 ], active: ( match[ 3 ] === "*" ), current: ( match[ 1 ] === current ),
       signed_out: /^0+$/.test( match[ 2 ] ), name: c_device_name_pattern.test( match[ 4 ] || "" ) ? match[ 4 ] : "" } );
   } );

   return devices.filter( function( d ) { return d.current; } ).concat( devices.filter( function( d ) { return !d.current; } ) );
}

// NOTE: What a device's row says, and what can be done to it (2026-10-26): a DELETE of one with a session signs it out - it is
// listed as signed out then; of one signed out, it blocks it, for this account, for good - its sign in refused, and it leaves the
// list. A browser still open was made one of the account's devices again by its next request, so Block only signed it out again
// (ISS-053) - so Block sends "block" ("options"), which blocks whatever its state (commit "d370affc"), and is offered for a device
// signed in too: a lost phone that is on. This browser is neither.
function device_choice( entry )
{
   // NOTE: Its name too, where its browser gave one (2026-12-06) - "Chrome on Android (a1b2c3…a7b8)".
   var name = ( entry.name ? entry.name + " (" + short_device( entry.device ) + ")" : short_device( entry.device ) );

   // NOTE: What it asks says what it does to the device as it is - one signed in is signed out too (found by review).
   var block = { action: "block", options: "block", label: "Block", ask: entry.signed_out ? "Block it? It can never sign in as you again."
    : "Block it? It is signed out now, and can never sign in as you again.", yes: "Block it",
    done: "The device " + name + " is blocked - it can't sign in as you again. If it may have your password saved, change your password too." };

   if( entry.current )
      return { state: "This device", actions: [ ] };

   if( entry.signed_out )
      return { state: "Signed out", actions: [ block ] };

   return { state: entry.active ? "Signed in now" : "Not signed in", actions: [ { action: "sign_out", options: "", label: "Sign out",
    ask: "Sign it out? It can sign in again with your password.", yes: "Sign it out",
    done: "The device " + name + " was signed out. To stop it signing in again, Block it." }, block ] };
}

// NOTE: Devices listed (the UI review, 2026-12-06) - this one and those with a session; the signed out folded, under
// "<n> signed out earlier", as there can be many.
function devices_folded( devices )
{
   var all = devices || [ ];
   var earlier = all.filter( function( d ) { return d.signed_out && !d.current; } );

   return { now: all.filter( function( d ) { return !d.signed_out || d.current; } ), earlier: earlier,
    earlier_text: earlier.length + " signed out earlier" };
}

// NOTE: What kind of device this is, from what its browser says of itself ("navigator.userAgent") - "Chrome on Windows", or as much
// as can be told, or "" (2026-12-06) - what each browser names its device on the node ("device_name_send( )"). Edge and Opera say
// Chrome too, and Chrome Safari, so each is looked for before those it names.
const c_device_systems = [ [ /iPhone/, "iPhone" ], [ /iPad/, "iPad" ], [ /Android/, "Android" ], [ /CrOS/, "ChromeOS" ],
 [ /Windows/, "Windows" ], [ /Macintosh|Mac OS X/, "Mac" ], [ /Linux/, "Linux" ] ];
const c_device_browsers = [ [ /Edg(A|iOS)?\//, "Edge" ], [ /OPR\//, "Opera" ], [ /Firefox\/|FxiOS\//, "Firefox" ],
 [ /Chrome\/|CriOS\//, "Chrome" ], [ /Safari\//, "Safari" ] ];
// NOTE: As the node allows a device's name ("is_device_name( )" in "ciyam_web_session.cpp").
const c_device_name_pattern = /^[A-Za-z0-9()\-.\/_](?:[A-Za-z0-9 ()\-.\/_]{0,38}[A-Za-z0-9()\-.\/_])?$/;

function device_kind( agent )
{
   var text = String( agent || "" );

   var first = function( list )
   {
      var found = list.filter( function( pair ) { return pair[ 0 ].test( text ); } )[ 0 ];

      return found ? found[ 1 ] : "";
   };

   var browser = first( c_device_browsers );
   var system = first( c_device_systems );

   return ( ( browser !== "" ) && ( system !== "" ) ) ? browser + " on " + system : browser + system;
}

// NOTE: A device token shortened, as the console's log shortens long values.
function short_device( device )
{
   var text = String( device || "" );

   return ( text.length > 12 ) ? text.substr( 0, 6 ) + "…" + text.substr( -4 ) : text;
}

// NOTE: Your keys (2026-10-25: locked under a hash of the twelve words, which each browser keeps) - which of the card's
// states, from whether this browser keeps that ("here") and what "GET /cws/user-keys" answered: "none" - nothing anywhere, to
// set up; "lost" - kept here but gone from the node, where the keys were (what a browser keeps cannot make them again - the
// words can); "elsewhere" - on the node but not here; "here"; or "unreadable" - an error, or something that is not locked keys.
// NOTE: With the guard's line before them, or without (keys from before it, 2026-10-31).
const c_keys_locked_pattern = /^(UK#:[1-9][0-9]{0,6}:[0-9a-f]{64}(:A)?\r?\n)?UK3:[1-9][0-9]{0,8}:[0-9a-f]{32}:([0-9a-f]{2})+:[0-9a-f]{64}$/;

function keys_state( here, node_text )
{
   var text = String( node_text || "" ).trim( );

   // NOTE: Keys in a form from before 2026-10-25's change ("UK1", "UK2") cannot be opened any more - as none, to set up again.
   if( /^UK[12]:/.test( text ) )
      text = "[none]";

   if( text === "[none]" )
      return here ? "lost" : "none";

   if( !c_keys_locked_pattern.test( text ) )
      return "unreadable";

   return here ? "here" : "elsewhere";
}

// NOTE: Which of the twelve words to check back after setting up - "count" of them, different, in order, "random( )" (0 to 1)
// choosing. Some, not all twelve as setting up a node does (2026-10-23: "some checked back").
function keys_check_indexes( random, count )
{
   var all = [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
   var picked = [ ];

   while( ( picked.length < ( count || 3 ) ) && ( all.length > 0 ) )
      picked.push( all.splice( Math.floor( random( ) * all.length ), 1 )[ 0 ] );

   return picked.sort( function( a, b ) { return a - b; } );
}

// NOTE: Others' public keys, kept with your keys by username, as the console keeps them (".irc_<me>.public.<them>"). A key as
// pasted - in capitals, broken over lines or spaced - as 64 lower-case hex digits, or "" if it cannot be one.
function normalise_public_key( text )
{
   var key = String( text || "" ).replace( /\s+/g, "" ).toLowerCase( );

   return /^[0-9a-f]{64}$/.test( key ) ? key : "";
}

// NOTE: A contact code - a username and its public key together, as the console shows and reads one (2026-11-03,
// "irc.cin"): "<name>:<key>", the name as hex of its letters, then an "I", then random hex digits to make it 25 characters
// long - always that size, and the name a little hidden. "padding" - random hex digits, at least 25 of them. "" if the name or
// the key cannot be one.
const c_contact_name_length = 25;
const c_contact_name_end = "I";

function contact_code( name, key, padding )
{
   if( !is_valid_username( name ) || ( normalise_public_key( key ) === "" ) )
      return "";

   var hex = Array.from( name ).map( function( letter ) { return letter.charCodeAt( 0 ).toString( 16 ).padStart( 2, "0" ); } ).join( "" );

   hex += c_contact_name_end;
   hex += String( padding || "" ).substr( 0, c_contact_name_length - hex.length );

   return ( hex.length === c_contact_name_length ) ? hex + ":" + normalise_public_key( key ) : "";
}

// NOTE: The username and public key in a contact code as copied or scanned - spaces and line breaks taken out, hex in either
// case - or null if it is not one.
function parse_contact_code( text )
{
   var m = /^((?:[0-9a-fA-F]{2})+)I([0-9a-fA-F]*):([0-9a-fA-F]{64})$/.exec( String( text || "" ).replace( /\s+/g, "" ) );

   if( !m || ( m[ 1 ].length + 1 + m[ 2 ].length !== c_contact_name_length ) )
      return null;

   var name = m[ 1 ].match( /../g ).map( function( pair ) { return String.fromCharCode( parseInt( pair, 16 ) ); } ).join( "" );

   if( !is_valid_username( name ) )
      return null;

   return { name: name, key: m[ 3 ].toLowerCase( ) };
}

// NOTE: What is wrong with adding "contact" ("parse_contact_code( )") - "" if nothing. "contacts" - those kept; "own_key" and
// "own_name" - this account's own (2026-11-03: your own name could be added).
function contact_problem( contact, contacts, own_key, own_name )
{
   var kept = contacts || { };

   if( !contact )
      return "That isn't a contact code - copy all of it, or scan it, from Contacts on their My account.";

   var name = contact.name;
   var key = contact.key;

   if( ( key === own_key ) || ( name === own_name ) )
      return "That's your own contact code - theirs is shown on their My account, under Contacts.";

   if( kept.hasOwnProperty( name ) )
      return "You have a key for " + name + " already - remove it first to change it.";

   var other = Object.keys( kept ).filter( function( kept_name ) { return kept[ kept_name ] === key; } )[ 0 ];

   if( other !== undefined )
      return "That key is saved for " + other + " already.";

   return "";
}

// NOTE: What is wrong with adding "contact" as "person"'s, in the chat's exchange with them (2026-11-08) - as for any contact
// ("contact_problem( )"), and someone else's code said as that.
function exchange_contact_problem( contact, person, contacts, own_key, own_name )
{
   var problem = contact_problem( contact, contacts, own_key, own_name );

   if( ( problem === "" ) && ( contact.name !== person ) )
      return "That's " + contact.name + "'s contact code - this is for " + person + "'s.";

   return problem;
}

// NOTE: The keys kept, as the card lists them - by name, each key shortened ("short_public_key( )").
function contact_rows( contacts )
{
   var kept = contacts || { };

   return Object.keys( kept ).sort( ).map( function( name ) { return { name: name, key: kept[ name ], short: short_public_key( kept[ name ] ) }; } );
}

function short_public_key( key )
{
   var text = String( key || "" );

   return ( text.length > 16 ) ? text.substr( 0, 8 ) + "…" + text.substr( -8 ) : text;
}

// NOTE: Who the node says has just added you as a contact (2026-12-03: "GET added") - a name a line, or "[none]". Anything not a
// username left out, so an error (an older node's) names no one.
function parse_added_names( response )
{
   return String( response || "" ).split( "\n" ).map( function( line ) { return line.trim( ); } )
    .filter( function( name ) { return is_valid_username( name ); } );
}

// NOTE: My account's sections, in the side menu's order (2026-10-26 - one card each had made the page long, and the
// profile's fields to come have a place now). Each is "#<key>" in the address.
const c_account_sections = [
   { key: "profile", title: "Profile" },
   { key: "keys", title: "Your keys" },
   { key: "files", title: "Your files" },
   { key: "contacts", title: "Contacts" },
   { key: "devices", title: "Devices" },
   { key: "notify", title: "Notifications" },
   { key: "preferences", title: "Preferences" },
   { key: "password", title: "Password" }
];

// NOTE: The same for admin (Your files for admin again 2026-12-15 - a file admin sends in a message is kept there).
function account_sections( )
{
   return c_account_sections.map( function( section ) { return { key: section.key, title: section.title }; } );
}

// NOTE: The section an address asks for - "#mine", as the chat and Home have opened the page since before the sections, or
// anything else, is the first.
function account_section( hash )
{
   var wanted = String( hash || "" ).replace( /^#/, "" );
   var sections = account_sections( );

   return sections.some( function( section ) { return section.key === wanted; } ) ? wanted : sections[ 0 ].key;
}

// NOTE: The room keys kept with the keys ("rooms", by room number) - said under the list of them ("room_key_rows( )"); each is
// made, shared and removed in the chat.
function room_keys_text( rooms )
{
   var numbers = Object.keys( rooms || { } ).filter( function( room ) { return /^[0-9]{7}$/.test( room ); } );

   if( numbers.length === 0 )
      return "None yet. A room gets one in the chat as it is made, and its owner sends it to each member.";

   return "Made, shared and removed in the chat, with Room key in Room Details.";
}

// NOTE: The rooms with a key kept, as Your keys lists them (2026-11-04: only their numbers were said) - each { room, name },
// by name and then number; "names" the rooms' names by number from the listing, "" for one not in it (left since, say), last.
function room_key_rows( rooms, names )
{
   var known = names || { };

   return Object.keys( rooms || { } ).filter( function( room ) { return /^[0-9]{7}$/.test( room ); } ).map( function( room )
   {
      return { room: room, name: known.hasOwnProperty( room ) ? String( known[ room ] ) : "" };
   } ).sort( function( a, b )
   {
      if( ( a.name === "" ) !== ( b.name === "" ) )
         return ( a.name === "" ) ? 1 : -1;

      var by_name = a.name.toLowerCase( ).localeCompare( b.name.toLowerCase( ) );

      return ( by_name !== 0 ) ? by_name : ( ( a.room < b.room ) ? -1 : 1 );
   } );
}

// NOTE: Keys as the last step of joining (2026-10-28) - after "Write these down", in the same card: what they are for, then
// Your keys' own choices or Skip (2026-11-15); once set up ("have"), on to Home - "given", by the administrator, who has no words to
// keep (found by review). Skipped, My account and Home say they need setting up until they are.
function keys_step_text( have, given )
{
   if( have && given )
      return { title: "Your keys are set up", text: "People can now send you encrypted messages and room keys. If you lose them, your"
       + " administrator can make them again." };

   if( have )
      return { title: "Your keys are set up", text: "People can now send you encrypted messages and room keys. Keep your twelve words"
       + " safe - they are the only way to get your keys back." };

   return { title: "Last step: your keys", text: "Your keys let people send you encrypted messages and room keys that only you can"
    + " read. You can skip this and set them up later on My account." };
}

// NOTE: Your keys to another device by the exchange of two codes (2026-10-26; 2026-11-05 - in place of an address that carried the
// access key itself). The new device makes a key pair for this once and shows its public key - an "ask"; one with the keys scans
// it, makes a pair of its own, and shows that public key with the access key sealed under the secret between the two - a
// "reply", as an address the new device's own camera can open. Both pairs are thrown away, so a photo of either code is no use.
// Each is this page's address with the part after "#", which never goes to the server.
const c_device_ask_prefix = "keys-ask=";
const c_device_reply_prefix = "keys-reply=";

// NOTE: The same exchange for keys from the administrator (2026-11-11) - Give keys in People - each kind its own, so a device
// with the keys never answers one asking the administrator with its own access key, nor takes the administrator's answer for
// another device's: a "give" asks, and a "given" answers with the person's entropy (32 hex digits) sealed.
const c_device_give_prefix = "keys-give=";
const c_device_given_prefix = "keys-given=";

// NOTE: In one scan (2026-11-18) - the answer left on the node for the device to collect, so it needn't scan one
// back. Each code then carries a one-off secret of its own ("pick", 32 hex digits) after its public key, which only the camera passes
// on: the answer's check is made with it, so the node, which could make an answer of its own to a public key, can't make one the
// device would take. A code without one (an older page's) is answered as before, by a code shown back.
function device_ask_link( page, public_key, pick )
{
   return page + "#" + c_device_ask_prefix + public_key + ( pick ? "." + pick : "" );
}

function device_reply_link( page, public_key, sealed, check )
{
   return page + "#" + c_device_reply_prefix + public_key + "." + sealed + "." + check;
}

function device_give_link( page, public_key, pick )
{
   return page + "#" + c_device_give_prefix + public_key + ( pick ? "." + pick : "" );
}

// NOTE: What is left on the node for the device - an answer's address without its page and kind: "<key>.<sealed>.<check>" - or "".
function handover_answer( link )
{
   var device = parse_device_link( link );

   return ( device && ( ( device.kind === "reply" ) || ( device.kind === "given" ) ) ) ? device.key + "." + device.sealed + "." + device.check : "";
}

// NOTE: What the node handed over, read as the answer it is - "given" for a code that asked the administrator, else "reply" - or null.
function handover_device( kind, answer )
{
   var device = parse_device_link( ( ( kind === "give" ) ? c_device_given_prefix : c_device_reply_prefix ) + String( answer || "" ).trim( ) );

   return ( device && ( device.kind === ( ( kind === "give" ) ? "given" : "reply" ) ) ) ? device : null;
}

function device_given_link( page, public_key, sealed, check )
{
   return page + "#" + c_device_given_prefix + public_key + "." + sealed + "." + check;
}

// NOTE: The page an answer is to open at - the address the other device's own code was made on ("text", scanned or pasted), so it
// opens there with that device's camera, the same page reached by another address (2026-11-16: admin's "localhost" opened
// nothing on a phone that reaches the node by its LAN address). "own" - this page - for a code without one, or another page or
// scheme.
function device_page_of( text, own )
{
   var value = String( text || "" ).replace( /\s+/g, "" );
   var match = /^(https?:\/\/[A-Za-z0-9.:\[\]-]+)(\/[^#?]*)(\?[^#]*)?#/.exec( value );
   var mine = /^https?:\/\/[^\/]+(\/[^#?]*)$/.exec( String( own || "" ) );

   if( !match || !mine || ( match[ 2 ] !== mine[ 1 ] ) )
      return String( own || "" );

   return match[ 1 ] + match[ 2 ];
}

// NOTE: The exchange as the two steps it is, said the same on both devices, each for whoever holds it (2026-11-17: said as one,
// it wasn't clear a second code was to come) - "give", keys from the administrator, or "device", from another of one's own; "asking",
// the device getting them, which shows its code then scans the answer, or "giving", which scans then shows. "name" - who is given
// them, for the administrator's side. { labels, ledes }, one of each per step. (Contact codes have no steps since 2026-11-20 - each
// added once scanned, the card itself saying the rest.)
//
// "one_scan" - in one scan (2026-11-18): the answer left on the node, so the device getting the keys takes it by itself - the
// code shown back said only as what to scan if it doesn't come. No steps then (2026-11-20: a second one that only happens by
// itself read as one more thing to do), so no labels; the giving side's ledes the scan, it sent, and the code if it doesn't come.
function exchange_steps( flow, side, name, one_scan )
{
   var who = String( name || "" ) || "they";

   if( one_scan )
      return exchange_one_scan( flow, side, who );

   if( flow === "give" )
   {
      if( side === "giving" )
         return { labels: [ "Scan " + who + "'s code", who + " scans yours" ],
          ledes: [ "On " + who + "'s device, signed in as them, they choose Get them from your administrator under Your keys. Scan the"
          + " code it shows. Their keys are made from the node's twelve words and their PIN.", "Now " + who + " presses Next and holds"
          + " their device up to this code. It works only on that device, for " + who + ", and only once." ] };

      return { labels: [ "Your administrator scans this code", "You scan theirs" ],
       ledes: [ "Show this code to your administrator. In People, they choose Give keys beside your name and scan it. Once they show"
       + " you a code of their own, press Next.", "Hold this device up to the code your administrator is showing. It works only on this"
       + " device, and only once." ] };
   }

   if( side === "giving" )
      return { labels: [ "Scan the new device's code", "It scans yours" ],
       ledes: [ "On the other device, sign in as you and choose Get them from another device under Your keys. Scan the code it shows.",
       "Now the other device presses Next and holds its camera up to this code. It works only on that device, and only once." ] };

   return { labels: [ "Your other device scans this code", "You scan its code" ],
    ledes: [ "On a device that has your keys, signed in as you, choose Add another device under Devices and scan this code - or open it"
    + " with that device's camera. Once it shows a code back, press Next.", "Hold this device up to the code your other device is"
    + " showing. It works only on this device, and only once." ] };
}

// NOTE: "exchange_steps( )" in one scan - "who" already the name or "they".
function exchange_one_scan( flow, side, who )
{
   if( flow === "give" )
   {
      if( side === "giving" )
         return { labels: [ ],
          ledes: [ "On " + who + "'s device, signed in as them, they choose Get them from your administrator under Your keys. Scan the"
          + " code it shows. Their keys are made from the node's twelve words and their PIN.", "Sent to " + who + "'s device - their keys"
          + " open there by themselves in a moment.", "If they haven't, " + who + " presses Next and holds their device up to this code. It"
          + " works only on that device, for " + who + ", and only once." ] };

      return { labels: [ ],
       ledes: [ "Show this code to your administrator. In People, they choose Give keys beside your name and scan it. Your keys then"
       + " arrive here by themselves.", "If your keys haven't arrived, hold this device up to the code your administrator is showing. It"
       + " works only on this device, and only once." ] };
   }

   if( side === "giving" )
      return { labels: [ ],
       ledes: [ "On the other device, sign in as you and choose Get them from another device under Your keys. Scan the code it shows.",
       "Sent to the other device - your keys open there by themselves in a moment.", "If they haven't, it presses Next and holds its"
       + " camera up to this code. It works only on that device, and only once." ] };

   return { labels: [ ],
    ledes: [ "On a device that has your keys, signed in as you, choose Add another device under Devices and scan this code. Your keys"
    + " then arrive here by themselves.", "If your keys haven't arrived, hold this device up to the code your other device is showing."
    + " It works only on this device, and only once." ] };
}

// NOTE: An ask or a reply - a whole address, the part after "#", or pasted with spaces or line breaks in it - as { kind: "ask", key,
// pick } ("pick" "" for a code without one) or { kind: "reply", key, sealed, check } (or "give" and "given", as those are), or null for anything else.
function parse_device_link( text )
{
   var value = String( text || "" ).replace( /\s+/g, "" );
   var at = value.indexOf( "#" );

   if( at >= 0 )
      value = value.substring( at + 1 );

   var ask = /^keys-ask=([0-9a-fA-F]{64})(\.[0-9a-fA-F]{32})?$/.exec( value );

   if( ask )
      return { kind: "ask", key: ask[ 1 ].toLowerCase( ), pick: ( ask[ 2 ] || "" ).substring( 1 ).toLowerCase( ) };

   var reply = /^keys-reply=([0-9a-fA-F]{64})\.([0-9a-fA-F]{64})\.([0-9a-fA-F]{16})$/.exec( value );

   if( reply )
      return { kind: "reply", key: reply[ 1 ].toLowerCase( ), sealed: reply[ 2 ].toLowerCase( ), check: reply[ 3 ].toLowerCase( ) };

   var give = /^keys-give=([0-9a-fA-F]{64})(\.[0-9a-fA-F]{32})?$/.exec( value );

   if( give )
      return { kind: "give", key: give[ 1 ].toLowerCase( ), pick: ( give[ 2 ] || "" ).substring( 1 ).toLowerCase( ) };

   var given = /^keys-given=([0-9a-fA-F]{64})\.([0-9a-fA-F]{32})\.([0-9a-fA-F]{16})$/.exec( value );

   if( given )
      return { kind: "given", key: given[ 1 ].toLowerCase( ), sealed: given[ 2 ].toLowerCase( ), check: given[ 3 ].toLowerCase( ) };

   return null;
}

// NOTE: Under "Write these down" when the claim's own sign in did not work (2026-11-07: "Open the chat" with nothing said) - the
// account is made all the same; the node's words for why, if it gave any.
function written_signin_text( error )
{
   var why = String( error || "" ).replace( /^Error:\s*/, "" ).trim( );

   // NOTE: The node's own words for a time-out are not for someone just joining (found by review, 2026-11-13).
   if( /Timed out waiting for web session response/.test( why ) )
      why = "the node was busy starting up";

   return "Your account is ready, but signing you in didn't work just now" + ( why ? " (" + why.replace( /\.$/, "" ) + ")" : "" )
    + " - open the chat and sign in there, then set up your keys on My account.";
}

// NOTE: What setting up or recovering the node says of admin's keys, made from its words as it signs in ("signin_admin_keys( )") -
// "made", "opened", "other" (keys from other words, left as they are) or anything else, not made.
function admin_keys_text( result )
{
   if( result === "made" )
      return "Admin's keys are made from the node's twelve words, and on this device - Give keys in People is ready.";

   if( result === "opened" )
      return "Admin's keys, made from the node's twelve words, are open on this device.";

   if( result === "other" )
      return "Admin's keys on the node were made another way, so they're left as they are.";

   return "Admin's keys couldn't be made just now - on My account, choose Use the node's twelve words under Your keys.";
}

// NOTE: Said plainly under Your keys (2026-11-11) - the node's twelve words make everyone's keys here.
function keys_words_text( is_admin )
{
   if( is_admin )
      return "Yours come from the node's twelve words - which make everyone's keys here, so keep them like the house keys.";

   // NOTE: Not for everyone else (2026-11-14) - the choices under it say what each gives up, without the node's words.
   return "";
}

// NOTE: What Give keys lacks, field by field (2026-11-11) - the password always; the node's words only when asked ("words" null
// when they are not); and their device's code, read ("parse_device_link( )"), as the code from Get them from your administrator.
function give_field_problems( password, words, device )
{
   var problems = { password: "", words: "", ask: "" };

   if( ( password !== null ) && ( String( password || "" ) === "" ) )
      problems.password = "Type your password.";

   if( ( words !== null ) && ( String( words || "" ).trim( ) === "" ) )
      problems.words = "Type the node's twelve words.";

   if( device === null )
      problems.ask = "Scan their device's code, or paste its address.";
   else if( device.kind !== "give" )
      problems.ask = "That isn't the code from Get them from your administrator - on their device, under Your keys.";

   return problems;
}

// NOTE: The node's answer to "alerts" - this person's own ntfy topic and the ntfy server, a line each (2026-11-17) - as
// { topic, server } with the server as an address ("https://" before it, as the node sends to it), { none: true } if the node has
// no ntfy server ("[none]"), or null for anything else. The topic as ntfy takes one, the server a host with a port if need be.
function parse_alerts_reply( text )
{
   var value = String( text || "" ).trim( );

   if( value === "[none]" )
      return { none: true };

   var lines = value.split( /\r?\n/ );

   if( ( lines.length !== 2 ) || !/^[A-Za-z0-9_-]{1,64}$/.test( lines[ 0 ] )
    || !/^[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]{1,5})?$/.test( lines[ 1 ] ) )
      return null;

   return { topic: lines[ 0 ], server: "https://" + lines[ 1 ].toLowerCase( ) };
}

// NOTE: Two hex strings of the same length, XORed digit by digit - "" if they are not.
function xor_hex( a, b )
{
   var x = String( a || "" ).toLowerCase( );
   var y = String( b || "" ).toLowerCase( );

   if( ( x.length !== y.length ) || !/^[0-9a-f]*$/.test( x + y ) )
      return "";

   var out = "";

   for( var i = 0; i < x.length; i++ )
      out += ( parseInt( x.charAt( i ), 16 ) ^ parseInt( y.charAt( i ), 16 ) ).toString( 16 );

   return out;
}

// ---- Moving to a new phone (2026-11-23) - "account_move.js"

const c_move_prefix = "move=";

// NOTE: What the old phone's code holds - this page, and the secret the two phones share, after "#" so the node never sees it.
function move_link( page, secret )
{
   return page + "#" + c_move_prefix + secret;
}

// NOTE: The secret from a code's address (or just the part after "#") - "" if it isn't one.
function parse_move_link( text )
{
   var value = String( text || "" ).replace( /\s+/g, "" );
   var at = value.indexOf( "#" );

   if( at >= 0 )
      value = value.substring( at + 1 );

   var found = /^move=([0-9a-fA-F]{64})$/.exec( value );

   return found ? found[ 1 ].toLowerCase( ) : "";
}

// NOTE: Four digits from a hash of the code's secret and the new phone's key, shown on both phones - so one that photographed the
// code and answered first shows a different number from the phone in hand. "" if not a hash.
function move_check_code( digest )
{
   var value = String( digest || "" );

   if( !/^[0-9a-f]{64}$/.test( value ) )
      return "";

   return String( parseInt( value.substring( 0, 8 ), 16 ) % 10000 ).padStart( 4, "0" );
}

// NOTE: What stays on the old browser whatever moves - its own state, never another's: the files it keeps, a code it is showing,
// keys on their way, desktop notifications (allowed by each browser for itself) and leftovers of earlier ways.
const c_move_kept_keys = [ "cws.app_worker", "cws.device_ask", "cws.device_link", "cws.pending_keys", "cws.give_keys", "cws.emoji_recent" ];
const c_move_kept_prefixes = [ "cws.script_", "cws.notify@", "cws.user_entropy_", "cws.hash_version@", "cws.arbitrary_", "cws.moved" ];

// NOTE: What moves with an account, without which it can't sign in or open its keys - the rest (recent emoji, notices put away and
// such) only if there is room.
const c_move_needed_prefixes = [ "cws.hashed_", "cws.name_", "cws.hash_version_", "cws.user_keys_" ];

const c_move_bundle_most = 3800;

const c_move_unkeyed_prefix = "cws.unkeyed_rooms_";

function move_key_allowed( key )
{
   var text = String( key );

   return ( text.indexOf( "cws." ) === 0 ) && ( c_move_kept_keys.indexOf( text ) < 0 )
    && !c_move_kept_prefixes.some( function( prefix ) { return text.indexOf( prefix ) === 0; } );
}

// NOTE: Whether "key" is another account's - by a PIN not in "pins", or a name kept for one not in "names".
function move_key_is_other( key, pins, names )
{
   var text = String( key );
   var pin = /_([0-9]{5})$/.exec( text );

   if( pin )
      return pins.indexOf( pin[ 1 ] ) < 0;

   if( text.indexOf( c_move_unkeyed_prefix ) === 0 )
      return names.indexOf( text.substring( c_move_unkeyed_prefix.length ) ) < 0;

   var at = text.indexOf( "@" );

   return ( at > 0 ) && ( names.indexOf( text.substring( at + 1 ) ) < 0 );
}

// NOTE: The browser's keys ("keys") that move with the accounts "pins", named "names" - another account's stay. "needed" first.
function move_keys_for( keys, pins, names )
{
   var needed = [ ];
   var extra = [ ];

   ( keys || [ ] ).forEach( function( key )
   {
      var text = String( key );
      var pin = /_([0-9]{5})$/.exec( text );

      if( !move_key_allowed( text ) || move_key_is_other( text, pins, names ) || ( text === "cws.access" ) || ( text === "cws.device" ) )
         return;

      if( pin && c_move_needed_prefixes.some( function( prefix ) { return text === prefix + pin[ 1 ]; } ) )
         needed.push( text );
      else
         extra.push( text );
   } );

   return { needed: needed.sort( ), extra: extra.sort( ) };
}

// NOTE: The accounts that can move - saved with their password ("hashed"), in the order saved.
function move_pins( stored, hashes )
{
   return parse_access_list( stored ).filter( function( pin )
   {
      return is_account_pin( pin ) && /^[0-9a-f]{64}$/.test( String( ( hashes || { } )[ pin ] || "" ) );
   } );
}

// NOTE: What moves, as text - the device token, the accounts ("pins", named "names") and the browser's keys for them ("values", by
// key), the extras only as they fit in "most" (by default "c_move_bundle_most"). "" if the device or no account can.
function move_bundle_text( device, pins, names, values, most )
{
   var limit = most || c_move_bundle_most;

   if( !/^[0-9a-f]{15}$/.test( String( device || "" ) ) || ( pins.length === 0 ) )
      return "";

   var keys = move_keys_for( Object.keys( values || { } ), pins, names );
   var store = { };

   keys.needed.forEach( function( key ) { store[ key ] = String( values[ key ] ); } );

   var text = JSON.stringify( { device: device, pins: pins, store: store } );

   if( new TextEncoder( ).encode( text ).length > limit )
      return "";

   keys.extra.forEach( function( key )
   {
      store[ key ] = String( values[ key ] );

      var longer = JSON.stringify( { device: device, pins: pins, store: store } );

      if( new TextEncoder( ).encode( longer ).length > limit )
         delete store[ key ];
      else
         text = longer;
   } );

   return text;
}

// NOTE: What arrived, read - null unless it is as "move_bundle_text( )" makes it: each account with its password, and only keys that
// may move.
function parse_move_bundle( text )
{
   var bundle = null;

   try
   {
      bundle = JSON.parse( String( text || "" ) );
   }
   catch( e )
   {
      return null;
   }

   if( !bundle || ( typeof bundle !== "object" ) || !/^[0-9a-f]{15}$/.test( String( bundle.device || "" ) ) || !Array.isArray( bundle.pins )
    || ( bundle.pins.length === 0 ) || !bundle.store || ( typeof bundle.store !== "object" ) || Array.isArray( bundle.store ) )
      return null;

   var pins = bundle.pins.map( String );

   if( pins.some( function( pin ) { return !is_account_pin( pin ); } ) || ( new Set( pins ).size !== pins.length ) )
      return null;

   var store = { };
   var keys = Object.keys( bundle.store );

   for( var i = 0; i < keys.length; i++ )
   {
      var value = bundle.store[ keys[ i ] ];
      var pin = /_([0-9]{5})$/.exec( keys[ i ] );

      if( !move_key_allowed( keys[ i ] ) || ( keys[ i ] === "cws.access" ) || ( keys[ i ] === "cws.device" ) || ( typeof value !== "string" )
       || ( pin && ( pins.indexOf( pin[ 1 ] ) < 0 ) ) )
         return null;

      store[ keys[ i ] ] = value;
   }

   if( pins.some( function( pin ) { return !/^[0-9a-f]{64}$/.test( store[ "cws.hashed_" + pin ] || "" ); } ) )
      return null;

   return { device: bundle.device, pins: pins, store: store };
}

// NOTE: How the place on the node stands, as the old phone is told ("move_request( )" in "ciyam_web_session.cpp") - "error" with
// what was said for an error, else "waiting", "answered" (with the new phone's "key"), "moving", "taken", "contested" or "done" (with
// the sealed "report").
function parse_move_state( response )
{
   var text = String( ( response === null ) || ( response === undefined ) ? "" : response ).trim( );

   if( is_error_response( text ) )
      return { state: "error", error: error_text( text ) };

   var answered = /^answered ([0-9a-f]{64})$/.exec( text );

   if( answered )
      return { state: "answered", key: answered[ 1 ] };

   var done = /^done ([0-9a-f.]+)$/.exec( text );

   if( done )
      return { state: "done", report: done[ 1 ] };

   if( [ "waiting", "moving", "taken", "contested" ].indexOf( text ) >= 0 )
      return { state: text };

   return { state: "error", error: "" };
}

// NOTE: The new phone's report, read - the PINs it signed in with ("done") and those it couldn't ("failed"), each one of "pins".
function parse_move_report( text, pins )
{
   var report = null;

   try
   {
      report = JSON.parse( String( text || "" ) );
   }
   catch( e )
   {
      return null;
   }

   if( !report || !Array.isArray( report.done ) || !Array.isArray( report.failed ) )
      return null;

   var done = report.done.map( String ).filter( function( pin ) { return pins.indexOf( pin ) >= 0; } );
   var failed = pins.filter( function( pin ) { return done.indexOf( pin ) < 0; } );

   return { done: done, failed: failed };
}

// NOTE: What the old browser forgets for the accounts "pins", moved ("keys" those it has) - every key of theirs, by PIN or by the
// name kept for it ("names"), and, with no account left ("all"), everything it keeps for the node but its own files.
function move_forget_keys( keys, pins, names, all )
{
   return ( keys || [ ] ).filter( function( key )
   {
      var text = String( key );

      if( text.indexOf( "cws." ) !== 0 )
         return false;

      if( all )
         return text !== "cws.app_worker";

      var pin = /_([0-9]{5})$/.exec( text );

      if( pin )
         return pins.indexOf( pin[ 1 ] ) >= 0;

      if( text.indexOf( c_move_unkeyed_prefix ) === 0 )
         return names.indexOf( text.substring( c_move_unkeyed_prefix.length ) ) >= 0;

      var at = text.indexOf( "@" );

      return ( at > 0 ) && ( names.indexOf( text.substring( at + 1 ) ) >= 0 );
   } );
}

// NOTE: Names said together - "Ann", "Ann and Bob", "Ann, Bob and Cy".
function move_names_text( names )
{
   if( names.length <= 1 )
      return names.join( "" );

   return names.slice( 0, -1 ).join( ", " ) + " and " + names[ names.length - 1 ];
}

// ---- Your picture (2026-11-28) - kept in the person's own files on the node under one name ("override" on the upload), made
// square and small in the browser first, which also leaves out what a photo carries (where it was taken).

// NOTE: Its two names - a WebP, or a JPEG where the browser can't make a WebP (Safari).
const c_picture_names = [ "profile.webp", "profile.jpg" ];

const c_picture_size = 256;

// NOTE: The square taken from a picture "width" by "height" - its middle, as wide as its shorter side: { x, y, side }.
function picture_crop( width, height )
{
   var side = Math.max( 0, Math.min( Number( width ) || 0, Number( height ) || 0 ) );

   return { x: Math.floor( ( ( Number( width ) || 0 ) - side ) / 2 ), y: Math.floor( ( ( Number( height ) || 0 ) - side ) / 2 ), side: side };
}

// NOTE: The name a picture of "type" (as the browser made it) is kept under.
function picture_name( type )
{
   return ( type === "image/webp" ) ? c_picture_names[ 0 ] : c_picture_names[ 1 ];
}

// NOTE: Pictures of people (2026-12-04) - the node's "pictures" answer ("<name> <file> <Unix time>" a line, or "[none]") as
// { <name>: { file, time } }; a line that isn't one is left out.
const c_pictures_line = /^([a-z][-a-z0-9]{1,10}[a-z0-9]) (profile\.webp|profile\.jpg) ([0-9]{1,12})$/;

// NOTE: As many names as the node takes in one ask ("c_cws_pictures_most").
const c_pictures_most = 200;

function pictures_parse( text )
{
   var found = { };

   String( text || "" ).split( "\n" ).forEach( function( line )
   {
      var match = c_pictures_line.exec( line.trim( ) );

      if( match !== null )
         found[ match[ 1 ] ] = { file: match[ 2 ], time: parseInt( match[ 3 ], 10 ) };
   } );

   return found;
}

// NOTE: The names to ask the node about - each once, only those that can be someone's - in asks of at most "most" ("c_pictures_most").
function pictures_asks( names, most )
{
   var seen = { };
   var asks = [ ];
   var size = Math.max( 1, most || c_pictures_most );

   ( names || [ ] ).forEach( function( name )
   {
      var text = String( name || "" );

      if( !/^[a-z][-a-z0-9]{1,10}[a-z0-9]$/.test( text ) || seen.hasOwnProperty( text ) )
         return;

      seen[ text ] = true;

      if( ( asks.length === 0 ) || ( asks[ asks.length - 1 ].length >= size ) )
         asks.push( [ ] );

      asks[ asks.length - 1 ].push( text );
   } );

   return asks;
}

// NOTE: Which of the picture's names is among the person's files ("user-files" in text, a name a line), or "" for none.
function picture_found( listing )
{
   var names = String( listing || "" ).split( "\n" ).map( function( name ) { return name.trim( ); } );

   for( var i = 0; i < c_picture_names.length; i++ )
   {
      if( names.indexOf( c_picture_names[ i ] ) >= 0 )
         return c_picture_names[ i ];
   }

   return "";
}

// NOTE: Files - shared by Home, My account and the chat's attachments (moved from "home_parse.js", 2026-12-15).

// NOTE: The kinds shown as a picture - drawn by an "img", which runs nothing in the file (an SVG's script included). Anything else
// is only ever downloaded, never opened from the node's own address, where a page could read what this one keeps.
const c_files_picture_kinds = [ "png", "jpg", "jpeg", "gif", "webp", "avif", "svg" ];

function counted( count, one, many )
{
   return count + " " + ( ( count === 1 ) ? one : many );
}

// NOTE: A size for people - "512 bytes", "1.5 kB", "2.3 MB", "1.2 GB" - in thousands, as the units mean (2026-11-29: 1,024 to the
// next said 100,000,000 bytes as "95 MB", when that is 95 MiB), with "kB" as "format_bytes" in the server writes it (2026-11-30).
function bytes_text( bytes )
{
   var size = Math.max( 0, Number( bytes ) || 0 );

   if( size < 1000 )
      return counted( size, "byte", "bytes" );

   var units = [ "kB", "MB", "GB", "TB" ];
   var unit = -1;

   // NOTE: 999.5 rather than 1,000 - one that would round to "1000 kB" is said as "1 MB".
   while( ( size >= 999.5 ) && ( unit < ( units.length - 1 ) ) )
   {
      size /= 1000;
      ++unit;
   }

   return ( ( size < 10 ) ? Math.round( size * 10 ) / 10 : Math.round( size ) ) + " " + units[ unit ];
}

// NOTE: Why a file can't be uploaded, or "" - empty, or more than the node takes ("/post-limit", 0 or less when not known).
function upload_problem( size, limit )
{
   if( !( Number( size ) > 0 ) )
      return "That file is empty.";

   if( ( Number( limit ) > 0 ) && ( Number( size ) > Number( limit ) ) )
      return "That file is " + bytes_text( size ) + " - the node takes files up to " + bytes_text( limit ) + ".";

   return "";
}

// NOTE: The address a file is fetched from - its owner's folder, through the node's "(0)" for ".user_files" - with the session's
// query ("access=...&device=...&session=...") on it. Every part of the name encoded: a space, "#", "?" or "%" among them.
function user_file_url( base, user, name, query )
{
   return base + "/(0)/" + encodeURIComponent( user ) + "/" + encodeURIComponent( name ) + "?" + query;
}

// NOTE: Whether a file's name is one of the kinds shown as a picture ("c_files_picture_kinds").
function file_is_picture( name )
{
   var found = /\.([a-z0-9]+)$/i.exec( String( name || "" ) );

   return !!found && ( c_files_picture_kinds.indexOf( found[ 1 ].toLowerCase( ) ) >= 0 );
}

if( typeof module !== "undefined" )
{
   module.exports = {
      counted: counted,
      bytes_text: bytes_text,
      upload_problem: upload_problem,
      user_file_url: user_file_url,
      file_is_picture: file_is_picture,
      picture_crop: picture_crop,
      picture_name: picture_name,
      picture_found: picture_found,
      pictures_asks: pictures_asks,
      pictures_parse: pictures_parse,
      c_picture_names: c_picture_names,
      c_picture_size: c_picture_size,
      move_link: move_link,
      parse_move_link: parse_move_link,
      move_check_code: move_check_code,
      move_key_allowed: move_key_allowed,
      move_keys_for: move_keys_for,
      move_pins: move_pins,
      move_bundle_text: move_bundle_text,
      parse_move_bundle: parse_move_bundle,
      parse_move_state: parse_move_state,
      parse_move_report: parse_move_report,
      move_forget_keys: move_forget_keys,
      move_names_text: move_names_text,
      c_device_ask_prefix: c_device_ask_prefix,
      c_device_reply_prefix: c_device_reply_prefix,
      device_ask_link: device_ask_link,
      device_reply_link: device_reply_link,
      c_device_give_prefix: c_device_give_prefix,
      c_device_given_prefix: c_device_given_prefix,
      device_give_link: device_give_link,
      device_given_link: device_given_link,
      device_page_of: device_page_of,
      handover_answer: handover_answer,
      handover_device: handover_device,
      exchange_steps: exchange_steps,
      parse_device_link: parse_device_link,
      give_field_problems: give_field_problems,
      parse_alerts_reply: parse_alerts_reply,
      admin_keys_text: admin_keys_text,
      written_signin_text: written_signin_text,
      keys_words_text: keys_words_text,
      xor_hex: xor_hex,
      account_sections: account_sections,
      keys_step_text: keys_step_text,
      account_section: account_section,
      room_keys_text: room_keys_text,
      room_key_rows: room_key_rows,
      parse_devices: parse_devices,
      device_choice: device_choice,
      short_device: short_device,
      device_kind: device_kind,
      devices_folded: devices_folded,
      normalise_code: normalise_code,
      is_account_pin: is_account_pin,
      parse_join_reply: parse_join_reply,
      parse_people: parse_people,
      nominated_options: nominated_options,
      nominate_problem: nominate_problem,
      join_problem: join_problem,
      join_url: join_url,
      is_unknown_device_error: is_unknown_device_error,
      is_saved_password_refused: is_saved_password_refused,
      refused_join_text: refused_join_text,
      refused_display_text: refused_display_text,
      parse_account_hash: parse_account_hash,
      keys_state: keys_state,
      keys_check_indexes: keys_check_indexes,
      normalise_public_key: normalise_public_key,
      contact_code: contact_code,
      parse_contact_code: parse_contact_code,
      people_keys_text: people_keys_text,
      people_unclaimed_text: people_unclaimed_text,
      contact_problem: contact_problem,
      exchange_contact_problem: exchange_contact_problem,
      contact_rows: contact_rows,
      short_public_key: short_public_key,
      parse_added_names: parse_added_names
   };
}
