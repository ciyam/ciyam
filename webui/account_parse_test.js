// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Exercises "account_parse.js" against fixed inputs and prints a deterministic
// transcript. No server and no browser are needed. The replies are real ones from the
// development container, 2026-10-02.
//
// Run with:  node account_parse_test.js
// Compare against "account_parse_test.tst" - see "run_chat_tests.sh".

// NOTE: In the browser the page loads "chat_parse.js" first; the helpers it uses from there are
// globals, and made so here.
const chat_parse = require( "./chat_parse.js" );

global.is_valid_username = chat_parse.is_valid_username;
global.password_strength = chat_parse.password_strength;
global.password_refusal = chat_parse.password_refusal;
global.parse_access_list = chat_parse.parse_access_list;
global.is_error_response = chat_parse.is_error_response;
global.error_text = chat_parse.error_text;

const ap = require( "./account_parse.js" );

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
heading( "codes" );

check( "the server's own form", ap.normalise_code( "qiu-ddxb-cht" ), "qiu-ddxb-cht" );
check( "in capitals, with spaces", ap.normalise_code( " QIU DDXB CHT " ), "qiu-ddxb-cht" );
check( "without its hyphens", ap.normalise_code( "qiuddxbcht" ), "qiu-ddxb-cht" );
check( "a letter short", ap.normalise_code( "qiu-ddxb-ch" ), "" );
check( "a digit is not a code", ap.normalise_code( "qiu-ddx8-cht" ), "" );
check( "nothing", ap.normalise_code( "" ), "" );

check( "a PIN", [ ap.is_account_pin( "20401" ), ap.is_account_pin( "2040" ), ap.is_account_pin( "2040a" ) ], [ true, false, false ] );

// --------------------------------------------------------------------
heading( "what the server says to a code or a PIN" );

check( "a code, just used - a new PIN, no username", ap.parse_join_reply( "37689 @none" ),
 { kind: "open", pin: "37689", username: "", fixed: false } );
check( "a PIN with the username admin chose", ap.parse_join_reply( "35887 @none fix-5887" ),
 { kind: "open", pin: "35887", username: "fix-5887", fixed: true } );
check( "a PIN with a suggested username", ap.parse_join_reply( "45887 @none ?sug-5887\n" ),
 { kind: "open", pin: "45887", username: "sug-5887", fixed: false } );
check( "a name that is not a valid username is not offered", ap.parse_join_reply( "76234 @none 55887" ),
 { kind: "open", pin: "76234", username: "", fixed: false } );
check( "a PIN that already has a password - a device token", ap.parse_join_reply( "6ccd313be34ed68" ), { kind: "claimed" } );
check( "an unknown PIN", ap.parse_join_reply( "Error: This web session is not valid (or has expired)." ),
 { kind: "error", error: "This web session is not valid (or has expired)." } );
check( "anything else", ap.parse_join_reply( "37689 something" ).kind, "error" );
check( "nothing", ap.parse_join_reply( "" ).kind, "error" );

// --------------------------------------------------------------------
heading( "people" );

var review = [ "40712 admin", "20101 ", "51093 bob", "20401 alice", "35887 ", "not a line" ].join( "\n" );

check( "admin first, then by name, then unclaimed by PIN", ap.parse_people( review, "40712" ).map( function( r ) { return r.pin + ":" + r.status; } ),
 [ "40712:admin", "20401:active", "51093:active", "20101:unclaimed", "35887:unclaimed" ] );
check( "a row", ap.parse_people( review, "40712" )[ 1 ], { pin: "20401", name: "alice", you: false, keys: "saved", nominated: "",
 suggested: false, status: "active" } );
check( "admin is not in the review - added from the session", ap.parse_people( "20401 alice\n", "40712", "admin" ),
 [ { pin: "40712", name: "admin", you: true, status: "admin", keys: "", nominated: "", suggested: false }, { pin: "20401", name: "alice",
 you: false, keys: "saved", nominated: "", suggested: false, status: "active" } ] );
check( "nobody, and no session", ap.parse_people( "", "" ), [ ] );
check( "Windows line ends", ap.parse_people( "20401 alice\r\n35887 \r\n", "" ).map( function( r ) { return r.name; } ), [ "alice", "" ] );
// NOTE: The keys state ending each name (2026-11-07) - taken off it, and kept.
check( "keys - none, not backed up, backed up; none for one unclaimed", ap.parse_people( "20401 alice?\n51093 bob!\n20202 carol\n35887 \n", "" )
 .map( function( r ) { return r.name + ":" + r.keys; } ), [ "alice:none", "bob:unsaved", "carol:saved", ":" ] );
check( "- said under the name", [ "none", "unsaved", "saved", "" ].map( ap.people_keys_text ),
 [ "No keys yet", "Keys need backing up", "Keys backed up", "" ] );
// NOTE: Disabled (2026-11-09 - "d6ef2fe2"): "~" in place of the keys state - taken off, inactive, in their place by name.
check( "disabled - inactive, the mark taken off, no keys said, among the others by name", ap.parse_people( "20401 alice~\n51093 bob\n35887 \n20202 cara~\n",
 "" ).map( function( r ) { return r.pin + ":" + r.name + ":" + r.status + ":" + r.keys; } ),
 [ "20401:alice:inactive:", "51093:bob:active:saved", "20202:cara:inactive:", "35887::unclaimed:" ] );
check( "- their PIN and username still taken", [ ap.nominate_problem( "20401", "", ap.parse_people( "20401 alice~\n", "" ) ),
 ap.nominate_problem( "", "alice", ap.parse_people( "20401 alice~\n", "" ) ) ], [ "PIN 20401 is already in use.",
 "Someone already has the username alice." ] );
// NOTE: The name waiting for one unclaimed (2026-11-30 - "e5d57ae3"): "_" and a nominated name, "_?" and a suggested one.
var waiting = ap.parse_people( "20101 _dave\n35887 _?erin\n20202 \n20401 alice\n", "" );
check( "unclaimed with a name waiting - still unclaimed and nameless, by PIN, the name kept apart", waiting.map( function( r )
 { return r.pin + ":" + r.status + ":" + r.name + ":" + r.nominated + ":" + r.suggested + ":" + r.keys; } ), [ "20401:active:alice::false:saved",
 "20101:unclaimed::dave:false:", "20202:unclaimed:::false:", "35887:unclaimed::erin:true:" ] );
check( "- as People shows it", [ ap.people_unclaimed_text( waiting[ 1 ] ), ap.people_unclaimed_text( waiting[ 3 ] ),
 ap.people_unclaimed_text( waiting[ 2 ] ) ], [ { name: "dave", sub: "Waiting for its first sign in - username set" },
 { name: "erin", sub: "Waiting for its first sign in - username suggested" }, { name: "No username yet", sub: "Waiting for its first sign in" } ] );
check( "- a name waiting not given to another account, set or suggested; only a suggestion beside a suggestion",
 [ ap.nominate_problem( "", "dave", waiting, false ), ap.nominate_problem( "", "dave", waiting, true ), ap.nominate_problem( "", "erin", waiting, false ),
 ap.nominate_problem( "", "erin", waiting, true ) ], [ "Another account is already waiting for the username dave.",
 "Another account is already waiting for the username dave.", "Another account is already waiting for the username erin.", "" ] );

// --------------------------------------------------------------------
heading( "a PIN admin chooses" );

check( "both", ap.nominated_options( "63358", "dave", false ), "nominated=63358:dave" );
check( "a suggestion", ap.nominated_options( "63358", "dave", true ), "nominated=63358:?dave" );
check( "a PIN alone", ap.nominated_options( "63358", "", false ), "nominated=63358:" );
check( "a username alone", ap.nominated_options( "", "dave", true ), "nominated=?dave" );
check( "neither - a random PIN", ap.nominated_options( "", "", false ), "nominated=" );

var people = ap.parse_people( review, "40712" );

check( "fine", ap.nominate_problem( "63358", "dave", people ), "" );
check( "both empty is fine", ap.nominate_problem( "", "", people ), "" );
check( "a short PIN", ap.nominate_problem( "6335", "", people ), "A PIN is 5 digits." );
check( "a PIN in use", ap.nominate_problem( "20101", "", people ), "PIN 20101 is already in use." );
check( "a bad username", ap.nominate_problem( "", "Dave", people ).indexOf( "A username is" ), 0 );
check( "a username in use", ap.nominate_problem( "", "alice", people ), "Someone already has the username alice." );

// --------------------------------------------------------------------
heading( "a new username and password" );

check( "fine", ap.join_problem( "alice", "correct-horse", "correct-horse" ), "" );
check( "no username", ap.join_problem( "", "correct-horse", "correct-horse" ).indexOf( "Choose a username" ), 0 );
check( "too short a password", ap.join_problem( "alice", "short", "short" ), "Choose a password of at least 7 characters." );
check( "not the same twice", ap.join_problem( "alice", "correct-horse", "correct-hors" ), "The two passwords are not the same." );

// --------------------------------------------------------------------
heading( "the address in the QR code" );

check( "the code after #", ap.join_url( "http://localhost:13031", "qiu-ddxb-cht" ), "http://localhost:13031/account.html#code=qiu-ddxb-cht" );
check( "read back", ap.parse_account_hash( "#code=qiu-ddxb-cht" ), { view: "welcome", code: "qiu-ddxb-cht" } );
check( "read back, typed oddly", ap.parse_account_hash( "#code=QIU%20DDXB%20CHT" ), { view: "welcome", code: "qiu-ddxb-cht" } );
check( "a bad code still opens Welcome, empty", ap.parse_account_hash( "#code=nonsense" ), { view: "welcome", code: "" } );
check( "#welcome", ap.parse_account_hash( "#welcome" ), { view: "welcome", code: "" } );
check( "nothing", ap.parse_account_hash( "" ), { view: "", code: "" } );

// --------------------------------------------------------------------
heading( "a device token the node has never seen" );

check( "the server's words", ap.is_unknown_device_error( "Error: Invalid device identity 'c6f7ea5f172a64b'." ), true );
check( "anything else", [ ap.is_unknown_device_error( "Error: User credentials are either invalid or incorrect." ),
 ap.is_unknown_device_error( "" ) ], [ false, false ] );
check( "a saved password refused - the password or the device, nothing else", [
 ap.is_saved_password_refused( "Error: User credentials are either invalid or incorrect." ),
 ap.is_saved_password_refused( "Error: Invalid device identity 'c6f7ea5f172a64b'." ),
 ap.is_saved_password_refused( "Error: Too many attempts." ), ap.is_saved_password_refused( "" ) ], [ true, true, false, false ] );

// --------------------------------------------------------------------
heading( "a code or PIN the node does not know" );

// NOTE: The server's words for a made-up code, a used one and an unknown PIN alike - checked on
// a container built from 44ddc860, 2026-10-03 ("code_check_probe.js").
const c_refused = "Error: This web session is not valid (or has expired).";

check( "a code", ap.refused_join_text( c_refused, "code" ), "That code isn't known, or has already been used." );
check( "a PIN", ap.refused_join_text( c_refused, "pin" ), "That PIN isn't known on this node." );
check( "without the prefix", ap.refused_join_text( "This web session is not valid (or has expired).", "code" ),
 "That code isn't known, or has already been used." );
check( "a username that is someone's display name", ap.refused_join_text( "Error: user name 'maya' has already been used as a display name\n", "pin" ),
 "Someone already has that as their display name - choose another username." );
check( "anything else is passed on", ap.refused_join_text( "Error: Something else went wrong.", "code" ), "Something else went wrong." );
check( "nothing", ap.refused_join_text( "", "pin" ), "" );
check( "a display name in use", ap.refused_display_text( "user display name 'Maya' is already in use", false ),
 "Someone else has that display name - choose another." );
check( "one that is a username", ap.refused_display_text( "user display name 'maya' clashes with an existing user name", false ),
 "That's a username - choose another." );
check( "- refused by the web session", ap.refused_display_text( "user display name 'maya' is another user's name", false ), "That's a username - choose another." );
check( "- one's own", ap.refused_display_text( "user display name 'maya' clashes with an existing user name", true ),
 "That's your username - leave this empty to show it." );
check( "any other passed on", ap.refused_display_text( "Something else went wrong.", true ), "Something else went wrong." );


// --------------------------------------------------------------------
heading( "this account's devices" );

// NOTE: The shape of "GET /cws/devices", from the server's code of 2026-10-06 - "<device> <session>", "*" after an active one.
const devices_text = "a1b2c3d4 11111111111111111111*\ne5f6a7b8 22222222222222222222\nc9d0e1f2 33333333333333333333*\n";

check( "each device, this browser first", ap.parse_devices( devices_text, "c9d0e1f2" ), [
 { device: "c9d0e1f2", session: "33333333333333333333", active: true, current: true, signed_out: false, name: "" },
 { device: "a1b2c3d4", session: "11111111111111111111", active: true, current: false, signed_out: false, name: "" },
 { device: "e5f6a7b8", session: "22222222222222222222", active: false, current: false, signed_out: false, name: "" } ] );
// NOTE: Named by its own browser (2026-12-06) - after its session; one not of the node's rules not shown.
check( "- each with its name, where its browser gave one", ap.parse_devices( "a1b2c3d4 11111111111111111111* Chrome on Windows\n"
 + "e5f6a7b8 00000000000000000000 Safari on iPhone\nf0e1d2c3 22222222222222222222 <b>bad</b>\n", "x" ).map( function( d ) { return d.name; } ),
 [ "Chrome on Windows", "Safari on iPhone", "" ] );

// NOTE: Known devices (2026-10-26) - one that signed in before, with no session now, has twenty zeros for its session.
const known = ap.parse_devices( "a1b2c3d4e5f6a7b8 11111111111111111111*\nf0e1d2c3b4a59687 00000000000000000000\n", "zz" );
check( "a device signed out - its session twenty zeros", known.map( function( d ) { return d.signed_out; } ), [ false, true ] );
// NOTE: Block for one signed in too, sent with "block" so it holds while that browser is open (ISS-053, commit "d370affc").
const actions_of = function( entry ) { return ap.device_choice( entry ).actions.map( function( a ) { return a.label + ":" + a.options; } ); };
check( "- signed in: Sign out, or Block; signed out: Block; this browser neither", [ actions_of( known[ 0 ] ), actions_of( known[ 1 ] ),
 actions_of( { device: "x", current: true } ) ], [ [ "Sign out:", "Block:block" ], [ "Block:block" ], [ ] ] );
check( "- each asked first, as it is", [ ap.device_choice( known[ 0 ] ).actions.map( function( a ) { return a.ask; } ),
 ap.device_choice( known[ 1 ] ).actions[ 0 ].ask ], [ [ "Sign it out? It can sign in again with your password.",
 "Block it? It is signed out now, and can never sign in as you again." ], "Block it? It can never sign in as you again." ] );
check( "- and what each says once done", [ ap.device_choice( known[ 0 ] ).actions[ 0 ].done, ap.device_choice( known[ 1 ] ).actions[ 0 ].done ], [
 "The device a1b2c3…a7b8 was signed out. To stop it signing in again, Block it.",
 "The device f0e1d2…9687 is blocked - it can't sign in as you again. If it may have your password saved, change your password too." ] );
check( "- a named one said by its name too", ap.device_choice( { device: "f0e1d2c3b4a59687", signed_out: true, name: "Safari on iPhone" } ).actions[ 0 ].done,
 "The device Safari on iPhone (f0e1d2…9687) is blocked - it can't sign in as you again. If it may have your password saved, change your password too." );
check( "with Windows line ends too", ap.parse_devices( "a1b2c3d4 111*\r\n", "x" ).length, 1 );
// NOTE: The UI review (2026-12-06) - the signed out folded; this browser listed whatever it says.
const folded = ap.devices_folded( [ { device: "a", current: true, signed_out: true }, { device: "b", signed_out: false },
 { device: "c", signed_out: true }, { device: "d", signed_out: true } ] );
check( "Devices: this one and those with a session listed, the signed out folded", [ folded.now.map( function( d ) { return d.device; } ),
 folded.earlier.map( function( d ) { return d.device; } ), folded.earlier_text, ap.devices_folded( null ).now ],
 [ [ "a", "b" ], [ "c", "d" ], "2 signed out earlier", [ ] ] );
check( "- this device's kind, from what its browser says", [
 ap.device_kind( "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" ),
 ap.device_kind( "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0" ),
 ap.device_kind( "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" ),
 ap.device_kind( "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1" ),
 ap.device_kind( "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" ),
 ap.device_kind( "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0" ),
 ap.device_kind( "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15" ),
 ap.device_kind( "curl/8.0" ), ap.device_kind( null ) ],
 [ "Chrome on Windows", "Edge on Windows", "Safari on iPhone", "Chrome on iPhone", "Chrome on Android", "Firefox on Linux", "Safari on Mac", "", "" ] );
check( "nothing, or anything else, is none", [ ap.parse_devices( "", "x" ), ap.parse_devices( "Error: something", "x" ) ], [ [ ], [ ] ] );


// --------------------------------------------------------------------
heading( "your keys" );

const locked = "UK3:100000:000102030405060708090a0b0c0d0e0f:9a9e:" + "ab".repeat( 32 );

check( "the card's state - from this browser and the node", [ ap.keys_state( false, "[none]" ), ap.keys_state( true, "[none]\n" ),
 ap.keys_state( false, locked ), ap.keys_state( true, locked + "\n" ) ], [ "none", "lost", "elsewhere", "here" ] );
check( "- keys in an older form, as none - set up again", [ ap.keys_state( false, "UK2:" + locked.substring( 11 ) ),
 ap.keys_state( true, "UK1:1000:ab:cd:ef" ) ], [ "none", "lost" ] );
check( "- an error, or not locked keys, unreadable", [ ap.keys_state( true, "Error: Unknown request." ), ap.keys_state( false, "" ),
 ap.keys_state( false, "UK4:" + locked.substring( 4 ) ), ap.keys_state( false, locked.replace( ":9a9e:", ":9a9:" ) ) ],
 [ "unreadable", "unreadable", "unreadable", "unreadable" ] );
// NOTE: Guarded (2026-10-27) - a line before them, "UK#:<rounds>:<check>".
check( "- guarded keys read as keys; a bad guard unreadable", [ ap.keys_state( false, "UK#:100000:" + "cd".repeat( 32 ) + "\n" + locked ),
 ap.keys_state( true, "UK#:100000:" + "cd".repeat( 32 ) + "\n" + locked + "\n" ), ap.keys_state( false, "UK#:100000:cd\n" + locked ) ],
 [ "elsewhere", "here", "unreadable" ] );
// NOTE: Marked (2026-11-23) - keys given by the administrator, or after their reset: ":A" after the check, nothing else.
check( "- a marked guard read as keys; any other ending unreadable", [ ap.keys_state( false, "UK#:100000:" + "cd".repeat( 32 ) + ":A\n" + locked ),
 ap.keys_state( false, "UK#:100000:" + "cd".repeat( 32 ) + ":B\n" + locked ) ], [ "elsewhere", "unreadable" ] );

check( "the last step of joining - what keys are for, then set up", [ ap.keys_step_text( false ).title, ap.keys_step_text( true ).title ],
 [ "Last step: your keys", "Your keys are set up" ] );
check( "- set up from the administrator: no words to keep, the administrator can make them again", [ /twelve words/.test(
 ap.keys_step_text( true, true ).text ), /administrator can make them again/.test( ap.keys_step_text( true, true ).text ),
 /twelve words/.test( ap.keys_step_text( true, false ).text ) ], [ false, true, true ] );

var draws = [ 0.99, 0, 0.5 ];

check( "words to check back - three different, in order", [ ap.keys_check_indexes( function( ) { return draws.shift( ); } ),
 ap.keys_check_indexes( function( ) { return 0; }, 12 ).length, ap.keys_check_indexes( Math.random, 20 ).length ], [ [ 0, 6, 11 ], 12, 12 ] );

const verify_a_key = "0028b35f26edb6ffe44d3d2cc597906f4065bd550d5009c4d62c422c789493e0";
const own_key = "bd03d5c91f430fc9bc585d232043d781d31b61616abcf19c7333cea4ea1b6bc9";

check( "a public key as pasted - capitals, spaces, broken over lines", [ ap.normalise_public_key( verify_a_key.toUpperCase( ) ),
 ap.normalise_public_key( " " + verify_a_key.substr( 0, 32 ) + "\n  " + verify_a_key.substr( 32 ) + " " ), ap.normalise_public_key( verify_a_key + "0" ),
 ap.normalise_public_key( verify_a_key.replace( "0", "g" ) ), ap.normalise_public_key( "" ) ], [ verify_a_key, verify_a_key, "", "", "" ] );
// NOTE: A contact code (2026-11-03) - an account's from the console as it gave it, read as the console reads it.
const ian_code = "69616eI8f4ea05e77e9149ea7:f2db5800e0ba20fe4b8f23ea3544f115fc7aa5b5266d73566c80143ddce79b32";
const padding = "0123456789abcdef0123456789";
const verify_a_code = ap.contact_code( "verify-a", verify_a_key, padding );

check( "a contact code - the name as hex, an \"I\", padded to 25, then the key", [ verify_a_code,
 ap.contact_code( "ann", verify_a_key.toUpperCase( ), padding ), ap.contact_code( "twelve-chars", verify_a_key, padding ).split( ":" )[ 0 ] ], [
 "7665726966792d61I01234567:" + verify_a_key, "616e6eI0123456789abcdef01:" + verify_a_key, "7477656c76652d6368617273I" ] );
check( "- none for a name or key that cannot be one, or too little padding", [ ap.contact_code( "Ann", verify_a_key, padding ),
 ap.contact_code( "ann", verify_a_key + "0", padding ), ap.contact_code( "ann", verify_a_key, "0123" ) ], [ "", "", "" ] );
check( "reading one - the console's, ours, and one copied with spaces, a break and capitals", [ ap.parse_contact_code( ian_code ),
 ap.parse_contact_code( verify_a_code ), ap.parse_contact_code( " " + verify_a_code.substr( 0, 30 ) + "\n " + verify_a_code.substr( 30 ).toUpperCase( ) ) ], [
 { name: "ian", key: "f2db5800e0ba20fe4b8f23ea3544f115fc7aa5b5266d73566c80143ddce79b32" }, { name: "verify-a", key: verify_a_key },
 { name: "verify-a", key: verify_a_key } ] );
check( "- not one: a bare key, the wrong length, no \"I\", a name that isn't a username, a short key", [ ap.parse_contact_code( verify_a_key ),
 ap.parse_contact_code( "69616eI8f4ea05e77e9149ea:" + verify_a_key ), ap.parse_contact_code( "69616e08f4ea05e77e9149ea7:" + verify_a_key ),
 ap.parse_contact_code( "41626eI8f4ea05e77e9149ea7:" + verify_a_key ), ap.parse_contact_code( ian_code.slice( 0, -1 ) ),
 ap.parse_contact_code( "" ) ], [ null, null, null, null, null, null ] );

check( "adding someone - fine", ap.contact_problem( ap.parse_contact_code( verify_a_code ), { }, own_key, "damon" ), "" );
check( "- not a code, your own key or name, one already kept, or theirs under another name", [
 ap.contact_problem( null, { }, own_key, "damon" ), ap.contact_problem( { name: "verify-a", key: own_key }, { }, own_key, "damon" ),
 ap.contact_problem( { name: "damon", key: verify_a_key }, { }, own_key, "damon" ),
 ap.contact_problem( { name: "verify-a", key: verify_a_key }, { "verify-a": own_key.replace( "b", "c" ) }, own_key, "damon" ),
 ap.contact_problem( { name: "verify-b", key: verify_a_key }, { "verify-a": verify_a_key }, own_key, "damon" ) ], [
 "That isn't a contact code - copy all of it, or scan it, from Contacts on their My account.",
 "That's your own contact code - theirs is shown on their My account, under Contacts.",
 "That's your own contact code - theirs is shown on their My account, under Contacts.",
 "You have a key for verify-a already - remove it first to change it.", "That key is saved for verify-a already." ] );
// NOTE: The chat's exchange with one person (2026-11-08) - their code alone.
check( "in the chat's exchange with someone - theirs fine; another's, or not one, said", [
 ap.exchange_contact_problem( ap.parse_contact_code( verify_a_code ), "verify-a", { }, own_key, "damon" ),
 ap.exchange_contact_problem( ap.parse_contact_code( verify_a_code ), "tester-1", { }, own_key, "damon" ),
 ap.exchange_contact_problem( null, "verify-a", { }, own_key, "damon" ) ], [ "",
 "That's verify-a's contact code - this is for tester-1's.",
 "That isn't a contact code - copy all of it, or scan it, from Contacts on their My account." ] );
check( "the keys kept, by name, shortened", ap.contact_rows( { "verify-b": own_key, "verify-a": verify_a_key } ), [
 { name: "verify-a", key: verify_a_key, short: "0028b35f…789493e0" }, { name: "verify-b", key: own_key, short: "bd03d5c9…ea1b6bc9" } ] );
check( "who has just added you - a name a line; no one; an older node's error names no one", [
 ap.parse_added_names( "tester-1\nverify-a\n" ), ap.parse_added_names( "[none]" ),
 ap.parse_added_names( "(error) Invalid CWS endpoint suffix 'added'." ), ap.parse_added_names( null ) ],
 [ [ "tester-1", "verify-a" ], [ ], [ ], [ ] ] );

// NOTE: My account's sections (2026-10-26) - "#mine", as the chat and Home have opened it, is the first.
check( "My account's sections, in order - admin's too (2026-12-15)", ap.account_sections( ).map( function( s ) { return s.key; } ),
 [ "profile", "keys", "files", "contacts", "devices", "notify", "preferences", "password" ] );
check( "- the one an address asks for, else the first", [ ap.account_section( "#devices" ), ap.account_section( "keys" ),
 ap.account_section( "#mine" ), ap.account_section( "" ), ap.account_section( "#keys=00ff" ) ], [ "devices", "keys", "profile", "profile", "profile" ] );
check( "- Your files asked for", ap.account_section( "#files" ), "files" );
check( "the room keys kept - said under them, or none yet", [ ap.room_keys_text( { } ), ap.room_keys_text( { "0000069": "ab" } ) ], [
 "None yet. A room gets one in the chat as it is made, and its owner sends it to each member.",
 "Made, shared and removed in the chat, with Room key in Room Details." ] );
check( "- listed by name, then number; one not in the listing last, by number (2026-11-04)", ap.room_key_rows(
 { "0000072": "cd", "0000069": "ab", "0000070": "ef", "0000071": "gh", "0000068": "ij", "bad": "x" },
 { "0000072": "lunch", "0000069": "Budget", "0000070": "Lunch" } ), [ { room: "0000069", name: "Budget" }, { room: "0000070", name: "Lunch" },
 { room: "0000072", name: "lunch" }, { room: "0000068", name: "" }, { room: "0000071", name: "" } ] );

// NOTE: Your keys to another device by the exchange of two codes (2026-11-05) - the two addresses, and reading them back.
var ask_key = "a1".repeat( 32 ), reply_key = "b2".repeat( 32 ), sealed_key = "c3".repeat( 32 );
check( "another device - the ask, this page with its public key after #", ap.device_ask_link( "http://n/account.html", ask_key ),
 "http://n/account.html#keys-ask=" + ask_key );
check( "- read back, whole, after # only, or pasted broken over lines in capitals", [ ap.parse_device_link( ap.device_ask_link( "http://n/account.html",
 ask_key ) ), ap.parse_device_link( "keys-ask=" + ask_key ), ap.parse_device_link( "#keys-ask=" + ask_key.substr( 0, 30 ).toUpperCase( ) + "\n "
 + ask_key.substr( 30 ) ) ], [ { kind: "ask", key: ask_key, pick: "" }, { kind: "ask", key: ask_key, pick: "" }, { kind: "ask", key: ask_key, pick: "" } ] );
check( "- the reply, read back", ap.parse_device_link( ap.device_reply_link( "http://n/account.html", reply_key, sealed_key, "0123456789abcdef" ) ),
 { kind: "reply", key: reply_key, sealed: sealed_key, check: "0123456789abcdef" } );
check( "- not one: the old address with the access key, a key too short, a reply with no check, nothing", [ ap.parse_device_link( "http://n/account"
 + ".html#keys=" + sealed_key ), ap.parse_device_link( "keys-ask=" + ask_key.substr( 2 ) ), ap.parse_device_link( "keys-reply=" + reply_key + "."
 + sealed_key ), ap.parse_device_link( "" ) ], [ null, null, null, null ] );

// NOTE: Keys from the administrator (2026-11-11) - the same exchange, each kind its own, the answer a person's entropy.
var given_entropy = "d4".repeat( 16 );
check( "keys from the administrator - the ask and the answer, each its own kind", [ ap.device_give_link( "http://n/account.html", ask_key ),
 ap.parse_device_link( ap.device_give_link( "http://n/account.html", ask_key ) ), ap.parse_device_link( ap.device_given_link( "http://n/account.html",
 reply_key, given_entropy, "0123456789abcdef" ) ) ], [ "http://n/account.html#keys-give=" + ask_key, { kind: "give", key: ask_key, pick: "" },
 { kind: "given", key: reply_key, sealed: given_entropy, check: "0123456789abcdef" } ] );
check( "- the answer opens where their code was made - the page at their address, else this page", [
 ap.device_page_of( "http://192.168.0.12:13031/account.html#keys-give=" + ask_key, "http://localhost:13031/account.html" ),
 ap.device_page_of( "https://[fd00::1]/account.html?x=1#keys-give=" + ask_key, "http://localhost:13031/account.html" ),
 ap.device_page_of( "keys-give=" + ask_key, "http://localhost:13031/account.html" ),
 ap.device_page_of( "http://elsewhere.example/other.html#keys-give=" + ask_key, "http://localhost:13031/account.html" ),
 ap.device_page_of( "javascript:alert(1)//account.html#keys-give=" + ask_key, "http://localhost:13031/account.html" ),
 ap.device_page_of( "http://a_b@c/account.html#keys-give=" + ask_key, "http://localhost:13031/account.html" ) ],
 [ "http://192.168.0.12:13031/account.html", "https://[fd00::1]/account.html", "http://localhost:13031/account.html",
 "http://localhost:13031/account.html", "http://localhost:13031/account.html", "http://localhost:13031/account.html" ] );
check( "- an answer with an access key's length not taken as one, nor another device's with an entropy's", [ ap.parse_device_link( "keys-given="
 + reply_key + "." + sealed_key + ".0123456789abcdef" ), ap.parse_device_link( "keys-reply=" + reply_key + "." + given_entropy
 + ".0123456789abcdef" ) ], [ null, null ] );

// NOTE: In one scan (2026-11-18) - each code with a one-off secret after its key, and the answer left on the node without its page.
var pick = "e5".repeat( 16 );
check( "in one scan - the codes with their secret, read back; a secret of the wrong length not taken", [
 ap.device_give_link( "http://n/account.html", ask_key, pick ), ap.parse_device_link( ap.device_give_link( "http://n/account.html", ask_key, pick ) ),
 ap.parse_device_link( ap.device_ask_link( "http://n/account.html", ask_key, pick.toUpperCase( ) ) ),
 ap.parse_device_link( "keys-give=" + ask_key + "." + pick.substr( 2 ) ) ],
 [ "http://n/account.html#keys-give=" + ask_key + "." + pick, { kind: "give", key: ask_key, pick: pick }, { kind: "ask", key: ask_key, pick: pick },
 null ] );
check( "- what is left on the node, and read back as the answer of the code's own kind - not the other's", [
 ap.handover_answer( ap.device_given_link( "http://n/account.html", reply_key, given_entropy, "0123456789abcdef" ) ),
 ap.handover_device( "give", reply_key + "." + given_entropy + ".0123456789abcdef\n" ),
 ap.handover_device( "device", reply_key + "." + sealed_key + ".0123456789abcdef" ),
 ap.handover_device( "device", reply_key + "." + given_entropy + ".0123456789abcdef" ),
 ap.handover_device( "give", "[none]" ), ap.handover_answer( ap.device_give_link( "http://n/account.html", ask_key, pick ) ) ],
 [ reply_key + "." + given_entropy + ".0123456789abcdef", { kind: "given", key: reply_key, sealed: given_entropy, check: "0123456789abcdef" },
 { kind: "reply", key: reply_key, sealed: sealed_key, check: "0123456789abcdef" }, null, null, "" ] );
check( "a claim not signed in - said why, with the way on", [ ap.written_signin_text( "Timed out waiting for web session response." ),
 ap.written_signin_text( "Error: something else" ), ap.written_signin_text( "" ) ], [ "Your account is ready, but signing you in didn't work just"
 + " now (the node was busy starting up) - open the chat and sign in there, then set up your keys on My account.", "Your account is"
 + " ready, but signing you in didn't work just now (something else) - open the chat and sign in there, then set up your keys on My account.",
 "Your account is ready, but signing you in didn't work just now - open the chat and sign in there, then set up your keys on My account." ] );
check( "admin's keys at set up or recovery - made, opened, left, or not made", [ "made", "opened", "other", "failed" ].map( ap.admin_keys_text ),
 [ "Admin's keys are made from the node's twelve words, and on this device - Give keys in People is ready.",
 "Admin's keys, made from the node's twelve words, are open on this device.",
 "Admin's keys on the node were made another way, so they're left as they are.",
 "Admin's keys couldn't be made just now - on My account, choose Use the node's twelve words under Your keys." ] );
check( "the node's words said plainly under Your keys - admin's; nothing for everyone else, never offered them", [ ap.keys_words_text( true ),
 ap.keys_words_text( false ) ], [ "Yours come from the node's twelve words - which make everyone's keys here, so keep them like the house keys.", "" ] );
check( "Give keys - everything it lacks, by field, at once", [ ap.give_field_problems( "", "", null ), ap.give_field_problems( "", null, null ) ],
 [ { password: "Type your password.", words: "Type the node's twelve words.", ask: "Scan their device's code, or paste its address." },
 { password: "Type your password.", words: "", ask: "Scan their device's code, or paste its address." } ] );
check( "- another device's code not taken for theirs; all there, nothing", [ ap.give_field_problems( "pw", "  ", { kind: "ask", key: ask_key } ),
 ap.give_field_problems( "pw", "taxi act", { kind: "give", key: ask_key } ) ], [ { password: "", words: "Type the node's twelve words.",
 ask: "That isn't the code from Get them from your administrator - on their device, under Your keys." }, { password: "", words: "", ask: "" } ] );
check( "- with the people key kept, only their code (2026-11-16: no password)", [ ap.give_field_problems( null, null, null ),
 ap.give_field_problems( null, null, { kind: "give", key: ask_key } ) ], [ { password: "", words: "", ask: "Scan their device's code, or"
 + " paste its address." }, { password: "", words: "", ask: "" } ] );
check( "the exchange in two steps - the same steps on both devices, each said for whoever holds it", [ ap.exchange_steps( "give",
 "asking" ).labels, ap.exchange_steps( "give", "giving", "Ellie" ).labels, ap.exchange_steps( "device", "asking" ).labels,
 ap.exchange_steps( "device", "giving" ).labels ], [ [ "Your administrator scans this code", "You scan theirs" ], [ "Scan Ellie's code",
 "Ellie scans yours" ], [ "Your other device scans this code", "You scan its code" ], [ "Scan the new device's code", "It scans yours" ] ] );
check( "- the person's first step says to show their code, then Next; the administrator's second says the person presses it", [
 /^Show this code to your administrator.*press Next\.$/.test( ap.exchange_steps( "give", "asking" ).ledes[ 0 ] ),
 /^Now Ellie presses Next/.test( ap.exchange_steps( "give", "giving", "Ellie" ).ledes[ 1 ] ),
 /press Next\.$/.test( ap.exchange_steps( "device", "asking" ).ledes[ 0 ] ) ], [ true, true, true ] );
check( "- in one scan: no steps (2026-11-20); the keys sent, and the code shown back only if they don't arrive", [
 ap.exchange_steps( "give", "asking", "", true ).labels, ap.exchange_steps( "give", "giving", "Ellie", true ).labels,
 ap.exchange_steps( "device", "asking", "", true ).labels, ap.exchange_steps( "device", "giving", "", true ).labels,
 /arrive here by themselves\.$/.test( ap.exchange_steps( "give", "asking", "", true ).ledes[ 0 ] ),
 ap.exchange_steps( "give", "giving", "Ellie", true ).ledes.slice( 1 ), ap.exchange_steps( "device", "giving", "", true ).ledes.length ],
 [ [ ], [ ], [ ], [ ], true, [ "Sent to Ellie's device - their keys open there by themselves in a moment.", "If they haven't, Ellie presses"
 + " Next and holds their device up to this code. It works only on that device, for Ellie, and only once." ], 3 ] );
check( "a person's own alerts - their topic and the ntfy server, as an address; none; anything else not taken", [
 ap.parse_alerts_reply( "upABCDEFGHIJ234567\nantares.local:8443\n" ), ap.parse_alerts_reply( "[none]" ),
 ap.parse_alerts_reply( "Error: Unknown request" ), ap.parse_alerts_reply( "up AB\nantares.local" ),
 ap.parse_alerts_reply( "upAB\nhttps://antares.local" ), ap.parse_alerts_reply( "upAB\nx;rm\n" ) ],
 [ { topic: "upABCDEFGHIJ234567", server: "https://antares.local:8443" }, { none: true }, null, null, null, null ] );
check( "xor of two hex strings - and back", [ ap.xor_hex( "0f0f", "ffff" ), ap.xor_hex( ap.xor_hex( sealed_key, ask_key ), ask_key ) ],
 [ "f0f0", sealed_key ] );
check( "- not the same length, or not hex", [ ap.xor_hex( "0f", "fff" ), ap.xor_hex( "zz", "00" ) ], [ "", "" ] );

// NOTE: Moving to a new phone (2026-11-23).
var move_secret = "ab".repeat( 32 );
var move_hash = "cd".repeat( 32 );
var move_device = "0123456789abcde";

check( "moving - the old phone's code, its secret after the #, read back; anything else not one", [
 ap.move_link( "http://node.local/account.html", move_secret ), ap.parse_move_link( ap.move_link( "http://node.local/account.html",
 move_secret.toUpperCase( ) ) ), ap.parse_move_link( "move=" + move_secret ), ap.parse_move_link( "#keys-ask=" + move_secret ),
 ap.parse_move_link( "#move=" + move_secret.substring( 2 ) ), ap.parse_move_link( null ) ],
 [ "http://node.local/account.html#move=" + move_secret, move_secret, move_secret, "", "", "" ] );
check( "- the check code both phones show: four digits from the hash, leading zeros kept; nothing from anything else", [
 ap.move_check_code( "000004d2" + "0".repeat( 56 ) ), ap.move_check_code( "ffffffff" + "0".repeat( 56 ) ), ap.move_check_code( move_hash ),
 ap.move_check_code( move_hash.toUpperCase( ) ), ap.move_check_code( "ab" ), ap.move_check_code( null ) ],
 [ "1234", "7295", String( 0xcdcdcdcd % 10000 ), "", "", "" ] );
check( "- the accounts that can move: saved with a password, in the order saved", ap.move_pins( "20401, 20405,20409,admin",
 { "20401": move_hash, "20409": move_hash, "20405": null } ), [ "20401", "20409" ] );
check( "- what moves with them: their own, the browser's settings; never another account's, nor the browser's own state",
 ap.move_keys_for( [ "cws.access", "cws.device", "cws.hashed_20401", "cws.name_20401", "cws.hash_version_20401", "cws.user_keys_20401",
 "cws.hashed_20405", "cws.dismissed_20401", "cws.emoji_recent@Ann", "cws.emoji_recent@Bob", "cws.unkeyed_rooms_Ann", "cws.prefs",
 "cws.app_worker", "cws.notify@Ann", "cws.device_ask", "cws.script_demo", "cws.moved", "ciyam.session" ], [ "20401" ], [ "Ann" ] ),
 { needed: [ "cws.hash_version_20401", "cws.hashed_20401", "cws.name_20401", "cws.user_keys_20401" ], extra: [ "cws.dismissed_20401",
 "cws.emoji_recent@Ann", "cws.prefs", "cws.unkeyed_rooms_Ann" ] } );

var move_values = { "cws.hashed_20401": move_hash, "cws.name_20401": "Ann", "cws.hashed_20409": move_hash, "cws.name_20409": "Bob",
 "cws.emoji_recent@Ann": "x".repeat( 200 ), "cws.prefs": "{}", "cws.hashed_20405": move_hash };
var move_text = ap.move_bundle_text( move_device, [ "20401", "20409" ], [ "Ann", "Bob" ], move_values );

check( "- as text: the device, the accounts and their keys; read back as it was", ap.parse_move_bundle( move_text ), { device: move_device,
 pins: [ "20401", "20409" ], store: { "cws.hashed_20401": move_hash, "cws.hashed_20409": move_hash, "cws.name_20401": "Ann",
 "cws.name_20409": "Bob", "cws.emoji_recent@Ann": "x".repeat( 200 ), "cws.prefs": "{}" } } );
check( "- the extras only as they fit; none if even what's needed doesn't; no device, or no account, nothing", [
 Object.keys( ap.parse_move_bundle( ap.move_bundle_text( move_device, [ "20401", "20409" ], [ "Ann", "Bob" ], move_values, 400 ) ).store ),
 ap.move_bundle_text( move_device, [ "20401", "20409" ], [ "Ann", "Bob" ], move_values, 100 ),
 ap.move_bundle_text( "", [ "20401" ], [ "Ann" ], move_values ), ap.move_bundle_text( move_device, [ ], [ ], move_values ) ],
 [ [ "cws.hashed_20401", "cws.hashed_20409", "cws.name_20401", "cws.name_20409", "cws.prefs" ], "", "", "" ] );
check( "- not taken: not JSON, an account without its password, a key that mustn't move, another account's, a PIN twice", [
 ap.parse_move_bundle( "{" ), ap.parse_move_bundle( JSON.stringify( { device: move_device, pins: [ "20401" ], store: { } } ) ),
 ap.parse_move_bundle( JSON.stringify( { device: move_device, pins: [ "20401" ], store: { "cws.hashed_20401": move_hash,
 "cws.app_worker": "off" } } ) ), ap.parse_move_bundle( JSON.stringify( { device: move_device, pins: [ "20401" ], store: {
 "cws.hashed_20401": move_hash, "cws.hashed_20405": move_hash } } ) ), ap.parse_move_bundle( JSON.stringify( { device: move_device,
 pins: [ "20401", "20401" ], store: { "cws.hashed_20401": move_hash } } ) ), ap.parse_move_bundle( JSON.stringify( { device: "x",
 pins: [ "20401" ], store: { "cws.hashed_20401": move_hash } } ) ) ], [ null, null, null, null, null, null ] );
check( "- how the place on the node stands, as the old phone is told", [ ap.parse_move_state( "waiting" ),
 ap.parse_move_state( "answered " + move_hash ), ap.parse_move_state( "moving" ), ap.parse_move_state( "taken" ),
 ap.parse_move_state( "contested" ), ap.parse_move_state( "done ab.cd" ), ap.parse_move_state( "Error: That code has lapsed." ),
 ap.parse_move_state( "answered xyz" ), ap.parse_move_state( null ) ], [ { state: "waiting" }, { state: "answered", key: move_hash },
 { state: "moving" }, { state: "taken" }, { state: "contested" }, { state: "done", report: "ab.cd" }, { state: "error",
 error: "That code has lapsed." }, { state: "error", error: "" }, { state: "error", error: "" } ] );
check( "- the new phone's report: signed in, and the rest not - only of the accounts sent", [ ap.parse_move_report( JSON.stringify( {
 done: [ "20401", "20405" ], failed: [ "20409" ] } ), [ "20401", "20409" ] ), ap.parse_move_report( "[", [ "20401" ] ),
 ap.parse_move_report( "{}", [ "20401" ] ) ], [ { done: [ "20401" ], failed: [ "20409" ] }, null, null ] );
check( "- what the old browser forgets: the moved accounts' own; with none left, all but its kept files", [
 ap.move_forget_keys( [ "cws.access", "cws.device", "cws.hashed_20401", "cws.hashed_20409", "cws.emoji_recent@Ann", "cws.notify@Ann",
 "cws.dismissed@Bob", "cws.unkeyed_rooms_Ann", "cws.prefs", "ciyam.session" ], [ "20401" ], [ "Ann" ], false ),
 ap.move_forget_keys( [ "cws.access", "cws.device", "cws.prefs", "cws.app_worker", "ciyam.session" ], [ "20401" ], [ "Ann" ], true ) ],
 [ [ "cws.hashed_20401", "cws.emoji_recent@Ann", "cws.notify@Ann", "cws.unkeyed_rooms_Ann" ], [ "cws.access", "cws.device", "cws.prefs" ] ] );
check( "- names said together", [ ap.move_names_text( [ ] ), ap.move_names_text( [ "Ann" ] ), ap.move_names_text( [ "Ann", "Bob" ] ),
 ap.move_names_text( [ "Ann", "Bob", "Cy" ] ) ], [ "", "Ann", "Ann and Bob", "Ann, Bob and Cy" ] );

heading( "your picture" );

check( "the middle square, as wide as the shorter side - landscape, portrait, square, nothing", [ ap.picture_crop( 4000, 3000 ),
 ap.picture_crop( 1080, 1920 ), ap.picture_crop( 500, 500 ), ap.picture_crop( 0, 10 ) ],
 [ { x: 500, y: 0, side: 3000 }, { x: 0, y: 420, side: 1080 }, { x: 0, y: 0, side: 500 }, { x: 0, y: 5, side: 0 } ] );
check( "named for what the browser made - a WebP, else a JPEG", [ ap.picture_name( "image/webp" ), ap.picture_name( "image/jpeg" ),
 ap.picture_name( "image/png" ) ], [ "profile.webp", "profile.jpg", "profile.jpg" ] );
check( "found among the person's files - the WebP first; none; another file named like it doesn't count", [
 ap.picture_found( "1764300000 report.pdf\nprofile.jpg\nprofile.webp\n" ), ap.picture_found( "profile.jpg" ), ap.picture_found( "[none]" ),
 ap.picture_found( "1764300000 profile.webp" ), ap.picture_found( null ) ], [ "profile.webp", "profile.jpg", "", "", "" ] );

heading( "pictures of people" );

check( "the node's answer - each person's file and when it changed; none; a line that isn't one left out", [
 ap.pictures_parse( "admin profile.webp 1764900000\nann-b profile.jpg 1764900001\n" ), ap.pictures_parse( "[none]" ),
 ap.pictures_parse( "Ann profile.webp 1\nbob report.pdf 1\ncy profile.webp\nbob profile.webp 12x\n<b> profile.jpg 1" ),
 ap.pictures_parse( null ) ], [ { admin: { file: "profile.webp", time: 1764900000 }, "ann-b": { file: "profile.jpg", time: 1764900001 } },
 { }, { }, { } ] );
check( "the names asked - each once, only those that can be someone's, in asks of at most so many", [
 ap.pictures_asks( [ "admin", "ann", "admin", "Bob", "", "x", "cy-", "a,b", "verify-e", null ], 2 ), ap.pictures_asks( [ ] ),
 ap.pictures_asks( [ "ann", "bob" ] ) ], [ [ [ "admin", "ann" ], [ "verify-e" ] ], [ ], [ [ "ann", "bob" ] ] ] );

check( "pictures by their kind, any case; the rest downloaded", [ "a.png", "b.JPG", "c.svg", "d.webp", "e.html", "f", "g.png.exe", "" ]
 .map( ap.file_is_picture ), [ true, true, true, true, false, false, false, false ] );


check( "sizes for people - in thousands, as the units mean; one that would round to 1000 said in the next",
 [ 0, 1, 512, 999, 1000, 1024, 1500, 10000, 999499, 999500, 2340000, 100000000, 1200000000 ].map( ap.bytes_text ),
 [ "0 bytes", "1 byte", "512 bytes", "999 bytes", "1 kB", "1 kB", "1.5 kB", "10 kB", "999 kB", "1 MB", "2.3 MB", "100 MB", "1.2 GB" ] );


check( "an upload refused - empty, or more than the node takes; the limit not known lets it be tried", [ ap.upload_problem( 0, 1000 ),
 ap.upload_problem( 2048, 1024 ), ap.upload_problem( 1024, 1024 ), ap.upload_problem( 5000, 0 ) ],
 [ "That file is empty.", "That file is 2 kB - the node takes files up to 1 kB.", "", "" ] );


check( "a file's address - its owner's folder by (0), every part of the name encoded, the session after",
 ap.user_file_url( "https://node", "tester-1", "1764300000 a#b?c%.txt", "access=1&device=2&session=3" ),
 "https://node/(0)/tester-1/1764300000%20a%23b%3Fc%25.txt?access=1&device=2&session=3" );


console.log( "" );
console.log( failures === 0 ? "All checks passed." : ( failures + " check(s) FAILED." ) );

process.exit( failures === 0 ? 0 : 1 );
