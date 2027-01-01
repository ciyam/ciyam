// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Calls (2026-11-13: "the P2P style initially ... tied to a DM room") - one to one, browser to browser, in an encrypted
// direct message. The call is set up with messages in the conversation, sealed with the secret the two share: an offer, its answer,
// an end or a decline ("call_messages( )" in "chat_parse.js"). Sealed, the node can neither read them nor change the fingerprints of
// the call's own encryption (DTLS-SRTP) in them, so it cannot sit in the middle of the call either.
//
// Nothing is asked of any host but the node (no external requests, ever): its own relay (coturn, started with "CIYAM_TURN_SECRET") with
// credentials it hands out before each call ("relay") - STUN and TURN on its own host ("call_relay_servers( )"). A node without one,
// and a call connects only on the same machine or network. The camera and the microphone need a secure page: "localhost", or the node
// over HTTPS.
//
// NOTE: Through the node's LiveKit where it has one (2026-12-01: "one-to-one through LiveKit", agreed 2026-11-25) - neither of the two
// learns the other's address then, only the node does. Rung and answered as before; what carries the call changes. Encrypted end to
// end with a key of the call's own, made by the caller and sealed in its offer ("call_livekit_offer( )"), as a group call is with its
// room key. The caller joins the LiveKit room before anyone is rung - what goes wrong is said first, and its picture shows while it
// rings (nothing is sent while nobody is there to see it, "dynacast") - and the one called joins on Accept. A node without LiveKit,
// and the call is peer to peer, as described above - or with it, where the caller chose so from the call menu (2026-12-09).

// NOTE: How often the call's conversation is read while it is being set up - the poll's four seconds would be slow to ring and answer.
const c_call_watch_ms = 1000;

// NOTE: How long a call rings before it is given up - longer when the other person's phone was rung too ("call_ring_phone( )"), so
// there is time to see it, open the chat and answer (2026-11-17) - within the 90 seconds an offer counts for.
const c_call_ring_ms = 45000;
const c_call_ring_alerted_ms = 85000;

// NOTE: How often a caller asks the node whether the call was declined from one of the other's pages (2026-12-21, "call_ring_declined( )").
const c_call_ring_ask_ms = 2000;

// NOTE: How long after Answer on another app's page the call is answered as it rings here ("call_answer_take( )").
const c_call_answer_ms = 60000;

// NOTE: How long the set-up waits for the browser to gather its ways to be reached - all are sent at once, in the offer or answer.
const c_call_gather_ms = 5000;

// NOTE: What is said when it gathered none - the browser's own settings stop it (2026-12-01: a Firefox's did).
const c_call_no_candidates = "Check this browser's WebRTC settings - it found no way to connect the call.";

// NOTE: How long the two have to meet in the call's LiveKit room once it is answered - else it couldn't connect.
const c_call_meet_ms = 20000;

// NOTE: A call that loses its connection (a phone moving from WiFi to 4G, say) is given this long to get it back before it ends
// (2026-11-17) - the caller renewing it with a new description ("call_renew( )") once it has been lost for "c_call_drop_ms",
// which a browser often gets back from by itself.
const c_call_renew_ms = 20000;
const c_call_drop_ms = 3000;

// NOTE: How often the node's clock is asked again ("call_clock( )").
const c_call_clock_every_ms = 60 * 60 * 1000;

// NOTE: The channel peer to peer calls say whether each is muted on (2026-12-04, "call_state_channel( )") - made alike by both.
const c_call_state_channel_id = 0;

// NOTE: The call there is, or null - { id, room, other, role ("caller" or "callee"), state ("starting", "calling", "ringing",
// "connecting", "in-call"), offer, pc, local, started, answered }.
var g_call = null;

// NOTE: Calls already rung, made or ended here - not rung again ("call_apply( )").
var g_call_handled = { };

// NOTE: Each direct message's "total/unread" when last looked at for calls - looked at again only once it changes.
var g_call_seen = { };

// NOTE: A call answered on another app's page (2026-12-21, "ring.js") - { room, until }, answered as it rings here, or null.
var g_call_answer = null;

// NOTE: The other person's call messages in each direct message not opened since - { <room>: { uniques: { <unique>: true }, raw } } -
// taken off its count of what is new ("call_unread_adjust( )"): a call is not three new messages.
var g_call_unread = { };

var g_call_ring_sound = null;

// NOTE: The page's one audio context for the ring, the ring back and the chime (2026-12-19) - made by the first tap, click or key press
// ("call_audio_unlock( )"), as a browser lets a page make sound only once it has been used. Until then null.
var g_call_audio = null;

var g_call_looking = false;
var g_call_watch_timer = null;
var g_call_ring_timer = null;
var g_call_clock_timer = null;

// NOTE: The node's clock less this device's, in seconds, and when it was last asked - a call's times are the node's (2026-11-17:
// two clocks more than 90 s apart, and a call never rang). 0 until known.
var g_call_clock_offset = 0;
var g_call_clock_asked = 0;

// NOTE: The screen kept awake during a call ("call_wake( )") - the browser's lock, or null.
var g_call_wake = null;

// NOTE: Peer to peer as last chosen in the call menu (2026-12-09) - kept until sign out, in the page alone: a reload starts without it.
var g_call_p2p_chosen = false;

// NOTE: Whether the node has a relay, for a call peer to peer where it has LiveKit too (the call menu) - null until known; when it was
// asked (ms); and whether it is being asked.
var g_call_relay_known = null;
var g_call_relay_asked = 0;
var g_call_relay_asking = false;

function call_new_id( )
{
   var bytes = new Uint8Array( 4 );

   crypto.getRandomValues( bytes );

   return Array.prototype.map.call( bytes, function( b ) { return ( b < 16 ? "0" : "" ) + b.toString( 16 ); } ).join( "" );
}

// NOTE: A call's description compressed, in base64 - six kilobytes of offer with video become about two (measured, 2026-11-13).
async function call_pack( text )
{
   var stream = new Blob( [ text ] ).stream( ).pipeThrough( new CompressionStream( "deflate-raw" ) );
   var bytes = new Uint8Array( await new Response( stream ).arrayBuffer( ) );
   var binary = "";

   for( var i = 0; i < bytes.length; i++ )
      binary += String.fromCharCode( bytes[ i ] );

   return btoa( binary );
}

async function call_unpack( data )
{
   var binary = atob( data );
   var bytes = new Uint8Array( binary.length );

   for( var i = 0; i < binary.length; i++ )
      bytes[ i ] = binary.charCodeAt( i );

   var stream = new Blob( [ bytes ] ).stream( ).pipeThrough( new DecompressionStream( "deflate-raw" ) );

   return await new Response( stream ).text( );
}

// NOTE: Now, in Unix seconds by the node's clock.
function call_now( )
{
   return Math.floor( Date.now( ) / 1000 ) + g_call_clock_offset;
}

// NOTE: The node's clock, asked once an hour ("/unix-now", which needs no session) - the offset taken from the middle of the request.
// Not known, and calls are timed by this device's clock, as before.
async function call_clock( )
{
   if( ( g_call_clock_asked !== 0 ) && ( Date.now( ) - g_call_clock_asked < c_call_clock_every_ms ) )
      return;

   g_call_clock_asked = Date.now( );

   var text = "";
   var sent = Date.now( );

   // NOTE: Kept out of the console's request log, as the poll is (found by review, 2026-11-17).
   g_in_poll = true;

   var asking = serialised( function( )
   {
      return ciyam.fetch( ciyam.get_unix_now_url( ), "GET", function( response ) { text = String( response || "" ).trim( ); } );
   } );

   g_in_poll = false;

   await asking;

   var middle = Math.round( ( sent + Date.now( ) ) / 2000 );

   if( /^[0-9]{10}$/.test( text ) )
      g_call_clock_offset = parseInt( text, 10 ) - middle;
   else
      g_call_clock_asked = 0;
}

// NOTE: Whether the open room can be called from - an encrypted direct message.
function call_possible_here( )
{
   var other = chat_dm_other( );

   // NOTE: Not during a group call ("chat_call_group.js").
   return ( other !== "" ) && ( chat_secret_with( other ) !== "" ) && ( g_group_call === null );
}

// NOTE: The Call button, in a conversation that can be called from (from "show_encryption( )", as the room or the keys change).
function call_show_button( )
{
   var button = document.getElementById( "thread_call" );

   if( button !== null )
      button.hidden = ( g_room === "" ) || !call_possible_here( );

   // NOTE: Whether peer to peer is a choice here, known before the call menu opens (each asked at most every few minutes).
   if( ( button !== null ) && !button.hidden )
   {
      group_call_check_setting( );
      call_relay_check( );
   }

   call_box_show( );
}

// ---- The call menu (2026-12-09)

// NOTE: From either call button - a voice or a video call, or in a room with a call going, joining it with voice or video. In a direct
// message on a node with LiveKit and a relay, Peer to peer too (2026-12-08: a way round LiveKit, for any user - each then has the other's
// address): off at first, and kept as last chosen until sign out (2026-12-09) - never saved, so a reload starts without it again.
function do_toggle_call_menu( force )
{
   var menu = document.getElementById( "call_menu" );
   var direct = !document.getElementById( "thread_call" ).hidden;
   var open = ( typeof force === "boolean" ) ? force : menu.hidden;

   if( open && !direct && document.getElementById( "thread_group_call" ).hidden )
      open = false;

   if( open )
   {
      var texts = call_menu_texts( !direct && ( ( g_group_calls[ g_room ] || null ) !== null ) );

      document.getElementById( "call_menu_voice_text" ).textContent = texts.voice;
      document.getElementById( "call_menu_video_text" ).textContent = texts.video;
      document.getElementById( "call_menu_p2p" ).setAttribute( "aria-checked", g_call_p2p_chosen ? "true" : "false" );

      menu.dataset.direct = direct ? "1" : "";

      document.getElementById( "call_menu_tab" ).hidden = !call_tab_possible( );
      document.getElementById( "call_menu_tab" ).setAttribute( "aria-checked", call_tab_wanted( false ) ? "true" : "false" );
      document.getElementById( "call_menu_tab_text" ).textContent = "In its own " + call_tab_word( );

      call_menu_p2p_draw( );

      if( direct )
      {
         group_call_check_setting( );
         call_relay_check( );
      }
   }

   menu.hidden = !open;

   [ "thread_call", "thread_group_call" ].forEach( function( id )
   {
      document.getElementById( id ).setAttribute( "aria-expanded", open ? "true" : "false" );
   } );

   if( open )
      document.getElementById( "call_menu_voice" ).focus( );
}

// NOTE: Peer to peer offered only where it is a choice - a direct message, on a node with LiveKit (else every call is peer to peer)
// and a relay. Drawn again as either becomes known.
function call_menu_p2p_draw( )
{
   var menu = document.getElementById( "call_menu" );
   var offered = ( menu.dataset.direct === "1" ) && ( g_group_calls_set_up === true ) && ( g_call_relay_known === true );

   document.getElementById( "call_menu_p2p" ).hidden = !offered;
   document.getElementById( "call_menu_rule" ).hidden = !offered && document.getElementById( "call_menu_tab" ).hidden;
}

function do_call_menu( choice )
{
   var menu = document.getElementById( "call_menu" );
   var p2p = document.getElementById( "call_menu_p2p" );

   if( choice === "p2p" )
   {
      g_call_p2p_chosen = ( p2p.getAttribute( "aria-checked" ) !== "true" );

      p2p.setAttribute( "aria-checked", g_call_p2p_chosen ? "true" : "false" );

      return;
   }

   var tab = document.getElementById( "call_menu_tab" );

   if( choice === "tab" )
   {
      tab.setAttribute( "aria-checked", ( tab.getAttribute( "aria-checked" ) !== "true" ) ? "true" : "false" );

      return;
   }

   var direct = ( menu.dataset.direct === "1" );
   var how = { video: ( choice === "video" ), p2p: !p2p.hidden && ( p2p.getAttribute( "aria-checked" ) === "true" ) };

   do_toggle_call_menu( false );

   if( call_elsewhere_said( ) )
      return;

   // NOTE: In its own tab (2026-12-24) - here if the browser wouldn't open one.
   if( !tab.hidden && ( tab.getAttribute( "aria-checked" ) === "true" ) && ( g_call === null ) && ( g_group_call === null )
    && call_tab_start( { room: g_room, group: !direct, video: how.video, p2p: how.p2p, join: !direct && g_group_calls.hasOwnProperty( g_room ) } ) )
      return;

   if( direct )
      do_start_call( how );
   else
      do_group_call( how );
}

// NOTE: Whether the node has a relay - asked as the menu opens in a direct message when not known, or known for longer than a group
// call's setting is ("c_group_call_setting_seconds"); the menu drawn again with the answer.
async function call_relay_check( )
{
   if( g_call_relay_asking || g_signing_out || ( ( g_call_relay_asked !== 0 )
    && ( ( Date.now( ) - g_call_relay_asked ) < ( c_group_call_setting_seconds * 1000 ) ) ) )
      return;

   g_call_relay_asking = true;

   var servers = [ ];

   try
   {
      servers = await call_relay( );
   }
   finally
   {
      g_call_relay_asking = false;
   }

   if( g_signing_out )
      return;

   g_call_relay_known = ( servers.length > 0 );
   g_call_relay_asked = Date.now( );

   call_menu_p2p_draw( );
}

// NOTE: From each listing of the rooms - a direct message's count of what is new without the other person's call messages, known from
// looking at it for calls. Once it has been read (its count has gone down, or it is open), they are forgotten.
function call_unread_adjust( entry )
{
   var kept = g_call_unread[ entry.room ];

   // NOTE: The node's own count kept, for knowing which messages are the new ones ("call_look( )").
   entry.unread_raw = entry.unread;

   if( !kept )
      return;

   if( ( entry.room === g_room ) || ( entry.unread < kept.raw ) )
      kept.uniques = { };

   kept.raw = entry.unread;

   entry.unread = Math.max( 0, entry.unread - Object.keys( kept.uniques ).length );
}

// NOTE: Each of a call's messages sealed and sent in turn - false if one was not taken (or had no answer).
async function call_send( room, other, id, kind, data )
{
   var secret = chat_secret_with( other );

   if( secret === "" )
      return false;

   var texts = call_messages( id, call_now( ), ciyam.username, kind, data );
   var sealer = ciyam_module_named( "secure_message" );

   for( var i = 0; i < texts.length; i++ )
   {
      // NOTE: Not once a sign out has begun - a part queued then went alongside it (found by review, 2026-11-14).
      if( g_signing_out )
         return false;

      var sealed = await sealer.seal( secret, texts[ i ] );
      var taken = false;

      if( g_signing_out )
         return false;

      await serialised( function( )
      {
         return ciyam.create_message( room, "text=" + sealed, function( response )
         {
            taken = !is_error_response( response );
         } );
      } );

      if( !taken )
         return false;
   }

   return true;
}

// NOTE: A room's messages since "since" (Unix seconds), read quietly - or null if it could not be read. Read without moving the
// person's read point (the server's "extra=PEEK", 2026-11-14): otherwise looking for a call marked the conversation read before they saw it
// (found by review, 2026-11-14).
async function call_read_recent( room, since )
{
   var response = null;

   g_in_poll = true;

   var reading = serialised( function( )
   {
      g_rooms_peeked[ room ] = ( g_rooms_peeked[ room ] || 0 ) + 1;

      return ciyam.fetch_messages( room, "from=" + since + ";extra=PEEK", function( text ) { response = String( text ); } );
   } );

   g_in_poll = false;

   await reading;

   if( response === null )
      return null;

   var result = parse_fetch_response( response );

   if( is_timeout_response( response ) || ( result.error !== "" ) || ( result.rooms.length > 0 ) )
      return null;

   return result.messages;
}

// NOTE: Of "messages", the call messages sealed between this person and "other", opened, oldest first.
async function call_opened( messages, other )
{
   var secret = chat_secret_with( other );
   var sealer = ciyam_module_named( "secure_message" );
   var opened = [ ];

   for( var i = 0; i < messages.length; i++ )
   {
      var message = messages[ i ];

      if( ( message.kind !== c_kind_chat ) || ( message_prefix( message.text ) !== "X" )
       || ( ( message.sender !== other ) && ( message.sender !== ciyam.username ) ) )
         continue;

      var plain = null;

      try
      {
         plain = await sealer.open( secret, message.text );
      }
      catch( e )
      {
         plain = null;
      }

      if( ( plain !== null ) && is_call_message( plain ) )
         opened.push( { sender: message.sender, text: plain, unique: message.unique } );
   }

   return opened;
}

// NOTE: A direct message read for its calls, and what they say acted on - false if it could not be read. The last
// "c_call_fresh_seconds", or since the call going there began, however long ago (found by review, 2026-11-14: a hang up after 90
// seconds went unseen).
async function call_look( room, other, unread )
{
   var going = ( ( g_call !== null ) && ( g_call.room === room ) ) ? g_call : null;
   var since = call_now( ) - c_call_fresh_seconds;

   if( ( going !== null ) && ( going.at > 0 ) )
      since = Math.min( since, going.at - 5 );

   var messages = await call_read_recent( room, since );

   if( messages === null )
      return false;

   if( g_signing_out )
      return true;

   var opened = await call_opened( messages, other );

   // NOTE: Only the call messages among those still new to this person - the newest "unread" of what the other said - are taken off
   // its count (found by review, 2026-11-14: call messages already read, counted again, hid a message sent after them).
   if( ( room !== g_room ) && ( unread > 0 ) )
   {
      var kept = g_call_unread[ room ] || ( g_call_unread[ room ] = { uniques: { }, raw: 0 } );
      var said = messages.filter( function( message ) { return ( message.kind === c_kind_chat ) && ( message.sender === other ); } );
      var fresh = { };

      said.slice( -unread ).forEach( function( message ) { fresh[ message.unique ] = true; } );

      opened.forEach( function( message )
      {
         if( ( message.sender === other ) && fresh[ message.unique ] )
            kept.uniques[ message.unique ] = true;
      } );
   }

   call_apply( room, other, call_states( opened, ciyam.username, other, call_now( ), ( going !== null ) ? going.id : "" ) );

   return true;
}

// NOTE: From the poll - each encrypted direct message whose counts have changed is looked at for calls, and the call's own while one
// is going (its end may come at any time).
async function call_watch( )
{
   if( g_call_looking || g_signing_out )
      return;

   g_call_looking = true;

   try
   {
      await call_clock( );

      if( g_signing_out )
         return;

      var rooms = g_rooms.slice( );

      for( var i = 0; i < rooms.length; i++ )
      {
         var entry = rooms[ i ];
         var other = dm_trusted( entry.name, entry.owner ) ? dm_other_person( entry.name, ciyam.username ) : "";

         if( ( other === "" ) || ( chat_secret_with( other ) === "" ) )
            continue;

         var seen = entry.total + "/" + entry.unread;
         var first = !g_call_seen.hasOwnProperty( entry.room );

         if( ( g_call_seen[ entry.room ] === seen ) && !( g_call && ( g_call.room === entry.room ) ) )
            continue;

         // NOTE: Seen the first time with nothing new - no call can be ringing there (found 2026-11-14: each was read at sign in). Not
         // a call answered on another page - its conversation, opened at once, may be read before this.
         if( first && ( entry.unread === 0 ) && !( ( g_call_answer !== null ) && ( g_call_answer.room === entry.room ) ) )
         {
            g_call_seen[ entry.room ] = seen;

            continue;
         }

         // NOTE: Taken as seen only once read - one that could not be read is looked at again (found by review, 2026-11-14).
         if( await call_look( entry.room, other, entry.hasOwnProperty( "unread_raw" ) ? entry.unread_raw : entry.unread ) )
            g_call_seen[ entry.room ] = seen;

         if( g_signing_out )
            return;
      }
   }
   finally
   {
      g_call_looking = false;
   }
}

// NOTE: While a call is set up, its conversation read every second.
async function call_watch_now( )
{
   if( ( g_call === null ) || g_call_looking || g_signing_out )
      return;

   g_call_looking = true;

   try
   {
      await call_look( g_call.room, g_call.other );

      if( ( g_call !== null ) && ( g_call.role === "caller" ) && ( g_call.state === "calling" ) )
         await call_ring_declined( g_call );
   }
   finally
   {
      g_call_looking = false;
   }
}

function call_watch_fast( on )
{
   if( g_call_watch_timer !== null )
   {
      window.clearInterval( g_call_watch_timer );

      g_call_watch_timer = null;
   }

   if( on )
      g_call_watch_timer = window.setInterval( call_watch_now, c_call_watch_ms );
}

function call_apply( room, other, calls )
{
   Object.keys( calls ).map( function( id ) { return calls[ id ]; } ).sort( function( a, b ) { return a.at - b.at; } ).forEach( function( call )
   {
      if( g_call && ( call.id === g_call.id ) )
      {
         if( call.declined )
            call_end_local( call_who( other ) + " declined the call.", true );
         else if( call.busy )
            call_end_local( call_who( other ) + " is on another call.", true );
         else if( call.ended )
            call_end_local( ( g_call.state === "ringing" ) ? "Missed call from " + call_who( other ) + "." : "The call ended.", g_call.state !== "ringing" );
         else if( ( g_call.role === "caller" ) && ( call.answer !== "" ) && !g_call.answered )
            call_take_answer( call.answer );
         else if( ( g_call.role === "callee" ) && ( g_call.state === "ringing" ) && ( call.answer !== "" ) )
            call_end_local( "Answered on another device.", true );
         else if( ( g_call.role === "callee" ) && ( g_call.started !== 0 ) && ( call.renew !== "" ) && ( call.renew_at > g_call.renew_taken ) )
            call_take_renew( call.renew, call.renew_at );
         else if( ( g_call.role === "caller" ) && ( call.renewed !== "" ) && ( call.renewed_at > g_call.renewed_taken ) )
            call_take_renewed( call.renewed, call.renewed_at );

         return;
      }

      // NOTE: Rung once - not if answered or ended already (on another device of this person's too); while in another call, said
      // to be busy.
      if( ( call.caller === other ) && ( call.offer !== "" ) && !call.ended && !call.declined && !call.busy && ( call.answer === "" )
       && !g_call_handled[ call.id ] )
      {
         // NOTE: In a call in another tab, that one says so to the caller.
         if( ( g_call === null ) && ( call_elsewhere( ) !== null ) )
            return;

         if( g_call === null )
            call_ring( room, other, call );
         else if( call_crossing( room, other ) )
         {
            // NOTE: The two called each other at once (2026-11-17: each was told the other was busy) - the call with the higher
            // id goes ahead on both sides, so each decides alike: the other's taken in place of this one's, or theirs left to them -
            // not marked handled, so it still rings should this one end before they cross to it (found by review, 2026-11-17).
            if( call.id > g_call.id )
            {
               g_call_handled[ call.id ] = true;

               call_cross( room, other, call );
            }
         }
         else
         {
            g_call_handled[ call.id ] = true;

            call_send( room, other, call.id, "busy", "" ).catch( function( ) { } );
         }
      }
   } );
}

// ---- Media and the connection

// NOTE: The camera and the microphone - the microphone alone if there is no camera. Its echo and noise taken out and its level kept
// even, asked by name (2026-12-07) - as a group call's are (LiveKit's own defaults), not left to the browser's.
const c_call_audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

// NOTE: How long a camera is given before it is tried again.
const c_call_camera_again_ms = 700;

// NOTE: The camera started by "start", tried once more if it was only busy or slow (2027-01-01: a video call began as voice, with nothing
// said, when a camera didn't start at once) - not if the call was given up meanwhile ("is_on"). A group call's too.
async function call_camera_start( start, is_on )
{
   try
   {
      return await start( );
   }
   catch( e )
   {
      if( !call_camera_again( String( e && e.name ) ) )
         throw e;

      await new Promise( function( done ) { window.setTimeout( done, c_call_camera_again_ms ); } );

      if( !is_on( ) )
         throw e;

      return await start( );
   }
}

// NOTE: The microphone alone for a voice call, or if the camera can't be used - said, as the other person is then asked to a voice call.
async function call_media( call )
{
   // NOTE: Those chosen for calls in this browser, where there still are (2026-12-16, "chat_call_devices.js").
   var audio = call_devices_wanted( "audioinput", c_call_audio );

   if( call.video === false )
      return await navigator.mediaDevices.getUserMedia( { audio: audio } );

   try
   {
      return await call_camera_start( function( )
      {
         return navigator.mediaDevices.getUserMedia( { audio: audio, video: call_devices_wanted( "videoinput", true ) } );
      }, function( ) { return g_call === call; } );
   }
   catch( e )
   {
      // NOTE: Given up meanwhile - the microphone isn't asked for, and nothing is said.
      if( g_call !== call )
         throw e;

      var media = await navigator.mediaDevices.getUserMedia( { audio: audio } );

      if( g_call === call )
         show_alert( call_no_camera_text( String( e && e.name ) ), "is-info" );

      return media;
   }
}

// NOTE: The node's relay for this call - none if it has none, or the request failed (the call is then tried directly).
async function call_relay( )
{
   var text = "";

   try
   {
      await serialised( function( )
      {
         return ciyam.fetch( ciyam.get_cws_url( ) + "/relay?access=" + ciyam.access + "&device=" + ciyam.device + "&format=text&session="
          + ciyam.sessid, "GET", function( r ) { text = String( r || "" ); } );
      } );
   }
   catch( e )
   {
      text = "";
   }

   return call_relay_servers( text, window.location.hostname );
}

function call_connection( servers )
{
   var pc = new RTCPeerConnection( { iceServers: servers } );

   pc.addEventListener( "track", function( event )
   {
      var remote = document.getElementById( "call_remote" );

      if( event.streams && event.streams[ 0 ] && ( remote.srcObject !== event.streams[ 0 ] ) )
         remote.srcObject = event.streams[ 0 ];

      // NOTE: Their camera, or none - their circle drawn or taken away ("call_faces_draw( )").
      call_muted_draw( );
   } );

   pc.addEventListener( "connectionstatechange", function( )
   {
      if( ( g_call === null ) || ( g_call.pc !== pc ) )
         return;

      if( pc.connectionState === "connected" )
         call_connected( );
      else if( ( ( pc.connectionState === "disconnected" ) || ( pc.connectionState === "failed" ) ) && ( g_call.started !== 0 ) )
      {
         // NOTE: One that had connected - got back, or renewed, rather than ended (2026-11-17: a phone moving from WiFi to 4G
         // lost the call).
         call_lost( );
      }
      else if( pc.connectionState === "failed" )
      {
         // NOTE: One that never connected (one that had is renewed, above) - most likely two networks with no relay between them.
         // Both sides see it fail - the caller alone says so, so the conversation has one line for it, not two (found by review).
         if( g_call.role === "caller" )
            call_send_quietly( "end", true );

         // NOTE: Without a relay - the node has none, or didn't answer for it - only on the same network (found by review: "this node has
         // no relay" was untrue when the request failed).
         call_end_local( g_call.relayed ? "The call couldn't connect." : "The call couldn't connect - without a relay, calls only work"
          + " between people on the same network." );
      }
   } );

   return pc;
}

// NOTE: Once every way to be reached is known - sent whole, not one at a time - or after "c_call_gather_ms" with what there is.
function call_gathered( pc )
{
   return new Promise( function( done )
   {
      if( pc.iceGatheringState === "complete" )
         return done( );

      var timer = window.setTimeout( done, c_call_gather_ms );

      pc.addEventListener( "icegatheringstatechange", function( )
      {
         if( pc.iceGatheringState === "complete" )
         {
            window.clearTimeout( timer );

            done( );
         }
      } );
   } );
}

function call_add_local( call, media )
{
   call.local = media;

   media.getTracks( ).forEach( function( track ) { call.pc.addTrack( track, media ); } );

   call_state_channel( call );

   document.getElementById( "call_local" ).srcObject = media;
   document.getElementById( "call_camera" ).hidden = ( media.getVideoTracks( ).length === 0 );
}

// NOTE: Peer to peer, the two tell each other whether each is muted, and whether each camera is on (2026-12-04) - LiveKit tells it
// for a call through it. A channel both make alike ("negotiated", the same id) before the offer or the answer, so neither waits on the
// other's; it carries "muted" or "unmuted", "camera-off" or "camera-on", and nothing else is taken. A device from before it has no end
// of its own - what is said to it goes unheard, and it says nothing, as before.
function call_state_channel( call )
{
   var channel = null;

   try
   {
      channel = call.pc.createDataChannel( "state", { negotiated: true, id: c_call_state_channel_id } );
   }
   catch( e )
   {
      return;
   }

   call.channel = channel;

   channel.addEventListener( "open", function( ) { call_state_say( call ); } );

   channel.addEventListener( "message", function( event )
   {
      if( g_call !== call )
         return;

      if( ( event.data === "muted" ) || ( event.data === "unmuted" ) )
         call.their_muted = ( event.data === "muted" );
      else if( ( event.data === "camera-off" ) || ( event.data === "camera-on" ) )
         call.their_camera_off = ( event.data === "camera-off" );
      else
         return;

      call_muted_draw( );
   } );
}

function call_state_say( call )
{
   if( ( call.channel === null ) || ( call.channel.readyState !== "open" ) )
      return;

   try
   {
      call.channel.send( ( document.getElementById( "call_mute" ).getAttribute( "aria-pressed" ) === "true" ) ? "muted" : "unmuted" );
      call.channel.send( ( document.getElementById( "call_camera" ).getAttribute( "aria-pressed" ) === "true" ) ? "camera-off" : "camera-on" );
   }
   catch( e )
   {
   }
}

// NOTE: Whether "participant" in a LiveKit room has muted - a microphone of theirs there, and muted; none yet (still joining) is not.
function call_mic_muted( participant )
{
   var mic = participant ? participant.getTrackPublication( LivekitClient.Track.Source.Microphone ) : null;

   return !!mic && mic.isMuted;
}

// NOTE: Who is muted, on screen (2026-12-04) - "You're muted" by the status, and "Muted" over the other's picture.
function call_muted_draw( )
{
   var call = g_call;
   var going = ( call !== null ) && ( ( call.state === "in-call" ) || ( call.state === "connecting" ) );
   var mine = going && ( document.getElementById( "call_mute" ).getAttribute( "aria-pressed" ) === "true" );
   var theirs = going && ( ( call.lk !== null ) ? call_mic_muted( call_livekit_other( call ) ) : call.their_muted );

   document.getElementById( "call_you_muted" ).hidden = !mine;
   document.getElementById( "call_their_muted" ).hidden = !theirs;

   call_faces_draw( going );
}

// NOTE: Who someone in the call is - the name the node gave them in LiveKit, else their identity's ("<name>#<device>").
function call_participant_user( participant )
{
   return String( participant.name || String( participant.identity || "" ).split( "#" )[ 0 ] );
}

// NOTE: Whether "participant" in a LiveKit room has a camera on - one there, not muted, and arrived.
function call_camera_on( participant )
{
   var camera = participant ? participant.getTrackPublication( LivekitClient.Track.Source.Camera ) : null;

   return !!camera && !camera.isMuted && !!camera.track;
}

// NOTE: "name" in a circle - their picture where they have one ("apps.js"), else their initial on their colour; drawn again only
// once what it shows has changed.
function call_avatar_fill( element, name )
{
   var known = ( g_pictures[ name ] && g_pictures[ name ].url ) || "";
   var drawn = name + "|" + known;

   if( element.dataset.drawn === drawn )
      return;

   element.dataset.drawn = drawn;
   element.classList.remove( "has-picture" );
   element.textContent = user_initial( name );
   element.style.background = "var(--color-sender-" + sender_colour_index( name ) + ")";

   pictures_paint( element, name );
}

// NOTE: A camera off (2026-12-04) - drawn as the person in place of black: the other over the stage with their name, your own in the
// corner. Through LiveKit as LiveKit says (and ringed while they speak); peer to peer as the call's channel says, or no camera sent.
function call_faces_draw( going )
{
   var call = g_call;
   var theirs_off = false;
   var mine_off = false;
   var their_speaking = false;
   var my_speaking = false;

   if( going && ( call.lk !== null ) )
   {
      var other = call_livekit_other( call );
      var me = call.lk.localParticipant;

      // NOTE: Not while they share their screen - it takes the stage.
      theirs_off = ( other !== null ) && !call_camera_on( other ) && ( call_screen_of( [ other ] ) === null );
      mine_off = !call_camera_on( me );
      their_speaking = ( other !== null ) && !!other.isSpeaking;
      my_speaking = !!me.isSpeaking;
   }
   else if( going )
   {
      var remote = document.getElementById( "call_remote" ).srcObject;

      theirs_off = call.their_camera_off || ( !!remote && ( remote.getVideoTracks( ).length === 0 ) );
      mine_off = ( call.local !== null ) && ( ( call.local.getVideoTracks( ).length === 0 )
       || ( document.getElementById( "call_camera" ).getAttribute( "aria-pressed" ) === "true" ) );
   }

   // NOTE: In the call's own tab, the other shown from the first, until there is a picture of theirs ("chat_call_tab.js").
   if( ( call !== null ) && call_tab_is_own( ) && !document.getElementById( "call_remote" ).srcObject )
      theirs_off = true;

   var videos = document.querySelector( "#call_panel .chat-call-videos" );
   var their_face = document.getElementById( "call_their_face" );
   var my_face = document.getElementById( "call_my_face" );

   videos.classList.toggle( "is-their-off", theirs_off );
   // NOTE: Nor an empty box for this person's own before there is one - a voice call's has only sound.
   var mine = document.getElementById( "call_local" ).srcObject;

   videos.classList.toggle( "is-mine-off", mine_off || ( !going && ( !mine || ( mine.getVideoTracks( ).length === 0 ) ) ) );

   their_face.hidden = !theirs_off;
   my_face.hidden = !mine_off;

   their_face.classList.toggle( "is-speaking", theirs_off && their_speaking );
   my_face.classList.toggle( "is-speaking", mine_off && my_speaking );

   if( theirs_off )
   {
      call_avatar_fill( document.getElementById( "call_their_avatar" ), call.other );

      document.getElementById( "call_their_name" ).textContent = call_who( call.other );
   }

   if( mine_off )
      call_avatar_fill( document.getElementById( "call_my_avatar" ), ciyam.username );

   if( theirs_off || mine_off )
      pictures_load( [ call.other, ciyam.username ], call_muted_draw, chat_displays_send );
}

// ---- Making, answering and ending

// NOTE: "how" from the call menu ("do_call_menu( )") - { video, p2p }: a voice or a video call, and peer to peer even where the node has
// LiveKit. A video call through LiveKit where it has one if not said.
async function do_start_call( how )
{
   var other = chat_dm_other( );
   var room = g_room;
   var chosen = how || { video: true, p2p: false };

   if( g_call !== null )
   {
      show_alert( "You're already in a call.", "is-error" );

      return;
   }

   if( call_elsewhere_said( ) )
      return;

   if( !call_possible_here( ) )
   {
      call_say( "Calls are only in an encrypted direct message - exchange contact codes with them first.", "is-error" );

      return;
   }

   if( !window.RTCPeerConnection || !window.CompressionStream )
   {
      call_say( "This browser can't make calls.", "is-error" );

      return;
   }

   if( !navigator.mediaDevices )
   {
      call_say( "This page can't make calls - the camera and microphone need the node over HTTPS (or localhost).", "is-error" );

      return;
   }

   var call = g_call = { id: call_new_id( ), room: room, other: other, role: "caller", state: "starting", offer: "", pc: null, local: null,
    started: 0, answered: false, at: call_now( ), offered: false, renew_taken: 0, renewed_taken: 0, lost: null, lk: null, worker: null, key: "",
    url: "", connecting: false, meet: null, encrypted: { }, peer: "", channel: null, their_muted: false, their_camera_off: false,
    video: ( chosen.video !== false ), p2p: !!chosen.p2p };

   g_call_handled[ call.id ] = true;

   call_show( call_calling_text( call_who( other ), call.p2p, false ) );

   try
   {
      var data = await call_offer_data( call );

      if( data === "" )
         return;

      call.offered = true;

      if( !await call_send( room, other, call.id, "offer", data ) )
      {
         // NOTE: Only if it is still this call - given up meanwhile for theirs ("call_cross( )"), that one goes on (found by review).
         if( g_call === call )
            call_end_local( "The call couldn't be started - the node didn't take it. Try again." );

         return;
      }

      if( g_call !== call )
         return;

      call.state = "calling";

      call_show( call_calling_text( call_who( other ), call.p2p, false ) );

      call_watch_fast( true );

      call_ring_sound( true, true );

      var rung = await call_ring_phone( call );

      if( g_call !== call )
         return;

      if( rung && ( call.state === "calling" ) )
         call_show( call_calling_text( call_who( other ), call.p2p, true ) );

      // NOTE: From when the offer went, by the node's clock - a slow ring doesn't push it past the time the offer counts for (found by
      // review, 2026-11-17).
      g_call_ring_timer = window.setTimeout( function( )
      {
         if( ( g_call === call ) && ( call.state === "calling" ) )
         {
            call_send_quietly( "end" );

            call_end_local( call_who( other ) + " didn't answer.", true );
         }
      }, call_ring_left( call, rung ? c_call_ring_alerted_ms : c_call_ring_ms ) );
   }
   catch( e )
   {
      if( g_call === call )
         call_end_local( call_failed_text( call, e, "The call couldn't be started" ) );
      else
         call_livekit_leave( call );
   }
}

// NOTE: What the caller's offer carries - through the node's LiveKit where it has one, the call's own media key, its room joined
// first ("call_livekit_join( )"); else, peer to peer, its description. "" if the call was given up meanwhile, or couldn't be made (said).
// Peer to peer, too, where the caller chose it (the call menu) - LiveKit not asked.
async function call_offer_data( call )
{
   var token = call.p2p ? "none" : await group_call_token( call.room );

   if( g_call !== call )
      return "";

   if( token === null )
      throw group_call_problem( "The node didn't let you start the call - try again." );

   if( token !== "none" )
   {
      call.key = call_new_media_key( );

      return await call_livekit_join( call, token ) ? call_livekit_offer( call.key, !call.video ) : "";
   }

   var relay = call_relay( );
   var media = await call_media( call );
   var servers = await relay;

   if( g_call !== call )
   {
      media.getTracks( ).forEach( function( track ) { track.stop( ); } );

      return "";
   }

   call.relayed = servers.length > 0;
   call.pc = call_connection( servers );

   call_add_local( call, media );

   await call.pc.setLocalDescription( await call.pc.createOffer( ) );
   await call_gathered( call.pc );

   if( g_call !== call )
      return "";

   // NOTE: No way to reach this device - not offered at all, as it could never connect ("call_has_candidates( )").
   if( !call_has_candidates( call.pc.localDescription.sdp ) )
   {
      call_end_local( c_call_no_candidates );

      return "";
   }

   return await call_pack( call.pc.localDescription.sdp );
}

// NOTE: Why a call couldn't be started or answered - LiveKit's failure to connect said with its server and whether it was reached
// ("group_call_failed_text( )"), what was said as it is ("group_call_problem( )"), else what the browser said.
function call_failed_text( call, e, couldnt )
{
   if( e && e.said )
      return e.message;

   if( call.connecting )
      return group_call_failed_text( call.url || "", group_call_failure_kind( e && e.message ) );

   return couldnt + ": " + ( e && e.message ? e.message : "the camera or microphone was refused" ) + ".";
}

// NOTE: The other person's phone rung by the node (its "ring" - 2026-11-17: a call reached no one with the chat closed), on
// their own ntfy topic, with only who is calling - true if it was. Not if they are in the chat now (a request in the last 30
// seconds - 2026-12-09), never set their phone up for it (both "[none]"), or the node can't (an older node, no ntfy server); the
// call rings in the chat all the same.
// The node keeps the ring too (2026-12-21), so the other's pages ring, not their chat alone ("ring.js") - cleared as it stops ringing
// here ("call_ring_clear( )"), and declined there ("call_ring_declined( )").
async function call_ring_phone( call )
{
   var answer = "";

   call.ring_kept = true;

   try
   {
      await serialised( function( )
      {
         return ciyam.fetch( call_ring_url( call.room ), "POST", function( r ) { answer = String( r || "" ).trim( ); } );
      } );
   }
   catch( e )
   {
      answer = "";
   }

   return answer === "[okay]";
}

function call_ring_url( room )
{
   return ciyam.get_cws_url( ) + "/ring?access=" + ciyam.access + "&device=" + ciyam.device + "&format=text&options="
    + encodeURIComponent( "room=" + room ) + "&session=" + ciyam.sessid;
}

// NOTE: The node's ring for the one called cleared - answered, ended or given up - so their other pages stop ringing. Queued after the
// ring itself, so never ahead of it.
function call_ring_clear( call )
{
   if( !call.ring_kept || g_signing_out )
      return;

   call.ring_kept = false;

   serialised( function( )
   {
      return ciyam.fetch( call_ring_url( call.room ), "DELETE", function( ) { } );
   } ).catch( function( ) { } );
}

// NOTE: While it rings, the node asked every "c_call_ring_ask_ms" whether it was declined from one of the other's pages ("ring.js") -
// which can't send the call's own decline, sealed in the chat. The call then ends here as a call not answered.
async function call_ring_declined( call )
{
   if( !call.ring_kept || ( Date.now( ) < ( call.ring_asked || 0 ) + c_call_ring_ask_ms ) )
      return;

   call.ring_asked = Date.now( );

   var answer = "";

   try
   {
      await serialised( function( )
      {
         return ciyam.fetch( call_ring_url( call.room ), "GET", function( r ) { answer = String( r || "" ).trim( ); } );
      } );
   }
   catch( e )
   {
      answer = "";
   }

   if( ( answer === "declined" ) && ( g_call === call ) && ( call.state === "calling" ) )
   {
      call_send_quietly( "end" );

      call_end_local( call_who( call.other ) + " declined the call.", true );
   }
}

function call_ring( room, other, call )
{
   g_call_handled[ call.id ] = true;

   g_call = call_as_callee( room, other, call );

   var ringing = g_call;

   // NOTE: A voice or a video call (2026-12-09) - known from a LiveKit call's offer at once, from a description once it is opened.
   if( is_livekit_call_offer( call.offer ) )
      ringing.voice = call_livekit_voice( call.offer );
   else
      call_unpack( call.offer ).then( function( sdp )
      {
         ringing.voice = call_description_voice( sdp );

         call_ring_say( );
      } ).catch( function( ) { } );

   group_call_check_setting( );

   call_ring_say( );

   call_watch_fast( true );

   call_ring_sound( true );

   var said = call_ring_text( call_who( other ), ringing.voice, call_ring_p2p( ringing ) );

   // NOTE: The room's own tag, so the call takes the place of the "New message" its offer made (2026-12-20: both showed).
   if( notify_is_on( ) && !chat_in_front( ) )
      send_notification( { title: said, body: "Open the chat to answer.", tag: "room-" + room, room: room, renotify: true } );

   call_ring_app( said );

   // NOTE: For as long as the caller may be ringing - their phone rung too, it is longer - from when the offer was posted; a caller
   // giving up sooner ends it here with their "end" (found by review, 2026-11-17: here it gave up at 45 s, the caller still ringing).
   g_call_ring_timer = window.setTimeout( function( )
   {
      if( ( g_call === ringing ) && ( ringing.state === "ringing" ) )
         call_end_local( "Missed call from " + call_who( other ) + "." );
   }, call_ring_left( ringing, c_call_ring_alerted_ms ) );

   // NOTE: Answered already, on another app's page.
   if( ( g_call_answer !== null ) && ( g_call_answer.room === room ) )
   {
      var answered = ( Date.now( ) < g_call_answer.until ) && ( g_call_answer.username === ciyam.username );

      g_call_answer = null;

      if( answered )
         do_accept_call( );
   }
}

// NOTE: Answer on another app's page ("do_ring_answer( )" in "ring.js"), noted in the browser's storage - taken up once, as the chat
// opens or as it is noted while the chat is open in another tab; the call answered as it rings here, within "c_call_answer_ms".
// NOTE: "mine_only" for a page already open - it takes only what is for whoever is signed in here, so a chat signed out or
// signed in as someone else leaves it for the page it was meant for (2026-12-22).
function call_answer_take( mine_only )
{
   var answer = null;

   try
   {
      answer = answer_take( window.localStorage.getItem( c_answer_key ), Date.now( ) );

      // NOTE: For the call's own tab, being opened (2026-12-24) - left for it.
      if( ( answer !== null ) && answer.own_tab && !call_tab_is_own( ) )
         return;

      if( mine_only && ( ( answer === null ) || ( ciyam.sessid === "" ) || ( answer.username !== ciyam.username ) ) )
         return;

      window.localStorage.removeItem( c_answer_key );
   }
   catch( e )
   {
   }

   if( answer !== null )
      g_call_answer = { room: answer.room, username: answer.username, until: Date.now( ) + c_call_answer_ms };
}

// NOTE: The other person as a call names them - by their display name where they have one (2026-12-21).
function call_who( name )
{
   return person_name( name, g_displays );
}

// NOTE: What the ringing call says - drawn again as what kind of call it is, or whether the node has LiveKit, becomes known.
function call_ring_say( )
{
   if( ( g_call !== null ) && ( g_call.role === "callee" ) && ( g_call.state === "ringing" ) )
      call_show( call_ring_text( call_who( g_call.other ), g_call.voice, call_ring_p2p( g_call ) ) );
}

// NOTE: Peer to peer said only where it was a choice - on a node with LiveKit.
function call_ring_p2p( call )
{
   return !is_livekit_call_offer( call.offer ) && ( g_group_calls_set_up === true );
}

// NOTE: How long a call has left to ring of "ring_ms", counted from when its offer was posted (the node's clock) - a few seconds at
// least, so one seen late still shows.
function call_ring_left( call, ring_ms )
{
   return Math.max( 5000, ring_ms - Math.max( 0, call_now( ) - call.at ) * 1000 );
}

// NOTE: A call from "other" in "room", as the one called has it.
function call_as_callee( room, other, call )
{
   return { id: call.id, room: room, other: other, role: "callee", state: "ringing", offer: call.offer, pc: null, local: null, started: 0,
    answered: false, at: call.at, offered: true, renew_taken: 0, renewed_taken: 0, lost: null, lk: null, worker: null, key: "", url: "",
    connecting: false, meet: null, encrypted: { }, peer: "", channel: null, their_muted: false, their_camera_off: false, video: true, p2p: false,
    voice: null };
}

// NOTE: Whether a call from "other" in "room" crosses this one's own to them, not yet answered - the two calling each other at once.
function call_crossing( room, other )
{
   return ( g_call !== null ) && ( g_call.role === "caller" ) && ( g_call.room === room ) && ( g_call.other === other ) && !g_call.answered
    && ( g_call.started === 0 );
}

// NOTE: This one's own call given up for theirs, which is answered at once - each meant to call the other, so no ring. Its own ended as
// crossed, so their other devices stop ringing for it and it has no line of its own in the conversation. Rung instead where theirs asks
// for more than this one's own did ("call_cross_answers( )", 2026-12-29) - so a call never turns on a camera, or gives an address, not chosen here.
async function call_cross( room, other, call )
{
   var mine = g_call;
   var livekit = is_livekit_call_offer( call.offer );
   var voice = false;

   try
   {
      voice = livekit ? call_livekit_voice( call.offer ) : call_description_voice( await call_unpack( call.offer ) );
   }
   catch( e )
   {
      voice = false;
   }

   // NOTE: Answered or given up meanwhile - theirs then looked at again as any other.
   if( ( g_call !== mine ) || !call_crossing( room, other ) )
   {
      delete g_call_handled[ call.id ];

      return;
   }

   var direct = mine.p2p || ( mine.pc !== null ) || ( g_group_calls_set_up === false );
   var answers = call_cross_answers( { video: mine.video, direct: direct }, { video: !voice, direct: !livekit } );

   if( mine.offered )
      call_send( mine.room, mine.other, mine.id, "end", c_call_end_crossed ).catch( function( ) { } );

   call_end_local( "" );

   if( !answers )
   {
      call_ring( room, other, call );

      return;
   }

   g_call = call_as_callee( room, other, call );

   g_call_handled[ call.id ] = true;

   call_watch_fast( true );

   do_accept_call( );
}

// NOTE: The connection lost during a call - got back, or renewed by the caller, within "c_call_renew_ms", or the call ends.
function call_lost( )
{
   var call = g_call;

   if( ( call === null ) || ( call.started === 0 ) || ( call.lost !== null ) )
      return;

   call.lost = window.setTimeout( function( )
   {
      if( ( g_call === call ) && ( call.lost !== null ) )
      {
         if( call.role === "caller" )
            call_send_quietly( "end" );

         call_end_local( "The call was lost." );
      }
   }, c_call_renew_ms );

   call_show( "Reconnecting to " + call_who( call.other ) + "…" );

   call_watch_fast( true );

   // NOTE: The caller alone renews it, so the two never cross; a browser often gets a connection back by itself, so not at once. Kept,
   // so a loss got back from within the wait sends nothing, and a second loss only one renewal (found by review, 2026-11-17).
   if( ( call.role === "caller" ) && ( call.lk === null ) )
      call.renew_timer = window.setTimeout( function( ) { call.renew_timer = null; call_renew( call ); }, c_call_drop_ms );
}

// NOTE: The wait before a renewal, if there is one, given up.
function call_renew_stop( call )
{
   if( call.renew_timer )
   {
      window.clearTimeout( call.renew_timer );

      call.renew_timer = null;
   }
}

// NOTE: The connection back - the wait for it ended, and the call shown as going again.
function call_recovered( )
{
   var call = g_call;

   if( ( call === null ) || ( call.lost === null ) )
      return;

   window.clearTimeout( call.lost );

   call.lost = null;

   call_renew_stop( call );

   call_watch_fast( false );

   call_show( "In a call with " + call_who( call.other ) );
}

// NOTE: The caller's new description for a lost call - its ways to be reached found again (an ICE restart), sealed and sent as a
// renewal, for the one called to answer ("call_take_renew( )"). Nothing if the call came back meanwhile.
async function call_renew( call )
{
   if( ( g_call !== call ) || ( call.lost === null ) || ( call.pc === null ) )
      return;

   try
   {
      await call.pc.setLocalDescription( await call.pc.createOffer( { iceRestart: true } ) );
      await call_gathered( call.pc );

      if( ( g_call !== call ) || ( call.lost === null ) )
         return;

      await call_send( call.room, call.other, call.id, "renew", await call_pack( call.pc.localDescription.sdp ) );
   }
   catch( e )
   {
      // NOTE: Not renewed - the call ends when its wait does ("call_lost( )").
   }
}

// NOTE: The one called answers a renewal - its own ways to be reached found again, and sent back. A renewal while the connection still
// works here (the caller's network changed, say) is answered too.
async function call_take_renew( renew, renew_at )
{
   var call = g_call;

   call.renew_taken = renew_at;

   try
   {
      await call.pc.setRemoteDescription( { type: "offer", sdp: await call_unpack( renew ) } );
      await call.pc.setLocalDescription( await call.pc.createAnswer( ) );
      await call_gathered( call.pc );

      if( g_call !== call )
         return;

      await call_send( call.room, call.other, call.id, "renewed", await call_pack( call.pc.localDescription.sdp ) );

      if( call.pc.connectionState === "connected" )
         call_recovered( );
   }
   catch( e )
   {
      // NOTE: Not answered - the call ends when its wait does, if it was lost here too.
   }
}

// NOTE: The caller takes the answer to its renewal - only while it is waiting for one.
async function call_take_renewed( renewed, renewed_at )
{
   var call = g_call;

   call.renewed_taken = renewed_at;

   if( call.pc.signalingState !== "have-local-offer" )
      return;

   try
   {
      await call.pc.setRemoteDescription( { type: "answer", sdp: await call_unpack( renewed ) } );

      if( ( g_call === call ) && ( call.pc.connectionState === "connected" ) )
         call_recovered( );
   }
   catch( e )
   {
      // NOTE: Not taken - the call ends when its wait does.
   }
}

// NOTE: Accept - in the call's own tab, or here ("other" for the way Preferences doesn't say). In a group call it is answered here, that
// one left. The ringing stopped here without a word to the caller, as it is answered from that tab.
function do_answer_call( other )
{
   if( ( g_call === null ) || ( g_call.state !== "ringing" ) || call_elsewhere_said( ) )
      return;

   if( ( g_group_call === null ) && call_tab_wanted( other ) && call_tab_answer( g_call.room ) )
      call_end_local( "" );
   else
      do_accept_call( );
}

async function do_accept_call( )
{
   var call = g_call;

   if( ( call === null ) || ( call.state !== "ringing" ) )
      return;

   // NOTE: Answered during a group call, the group call is left first - one call at a time.
   if( g_group_call !== null )
      do_leave_group_call( );

   call_ring_sound( false );

   call.state = "connecting";

   // NOTE: Answered from another room, its conversation opened (2026-12-19) - the call is with that person, so it is where to be.
   if( call.room !== g_room )
      select_room( call.room, "" );

   call_show( "Connecting to " + call_who( call.other ) + "…" );

   try
   {
      var answer = await call_answer_data( call );

      if( answer === "" )
         return;

      if( !await call_send( call.room, call.other, call.id, "answer", answer ) )
         call_end_local( "The call couldn't be answered - the node didn't take it." );
      else if( ( g_call === call ) && ( call.lk !== null ) )
         call_livekit_meet( call );
   }
   catch( e )
   {
      if( g_call === call )
      {
         call_send_quietly( "end", true );

         call_end_local( call_failed_text( call, e, "The call couldn't be answered" ) );
      }
      else
         call_livekit_leave( call );
   }
}

// NOTE: What the answer carries - for a call through LiveKit (its offer the call's media key) "=", the room joined first; for one
// peer to peer, the answering description. "" if the call was given up meanwhile, or couldn't be answered (said).
async function call_answer_data( call )
{
   if( is_livekit_call_offer( call.offer ) )
   {
      call.video = !call_livekit_voice( call.offer );
      call.key = call_livekit_key( call.offer );

      if( call.key === "" )
         throw group_call_problem( "The call couldn't be answered - its offer couldn't be read." );

      var token = await group_call_token( call.room );

      if( g_call !== call )
         return "";

      if( ( token === null ) || ( token === "none" ) )
         throw group_call_problem( "The node didn't let you into the call - try again." );

      return await call_livekit_join( call, token ) ? c_call_livekit_mark : "";
   }

   var offered = await call_unpack( call.offer );

   // NOTE: Answered as it was made - a voice call with the microphone alone.
   call.video = !call_description_voice( offered );

   if( g_call !== call )
      return "";

   var relay = call_relay( );
   var media = await call_media( call );
   var servers = await relay;

   if( g_call !== call )
   {
      media.getTracks( ).forEach( function( track ) { track.stop( ); } );

      return "";
   }

   call.relayed = servers.length > 0;
   call.pc = call_connection( servers );

   call_add_local( call, media );

   await call.pc.setRemoteDescription( { type: "offer", sdp: offered } );
   await call.pc.setLocalDescription( await call.pc.createAnswer( ) );
   await call_gathered( call.pc );

   if( g_call !== call )
      return "";

   // NOTE: As for the caller - the caller told it couldn't connect.
   if( !call_has_candidates( call.pc.localDescription.sdp ) )
   {
      call_send_quietly( "end", true );

      call_end_local( c_call_no_candidates );

      return "";
   }

   return await call_pack( call.pc.localDescription.sdp );
}

async function call_take_answer( answer )
{
   var call = g_call;

   call_ring_clear( call );

   call.answered = true;
   call.state = "connecting";

   call_ring_sound( false );

   call_show( "Connecting to " + call_who( call.other ) + "…" );

   if( call.lk !== null )
   {
      call_livekit_meet( call );

      return;
   }

   try
   {
      await call.pc.setRemoteDescription( { type: "answer", sdp: await call_unpack( answer ) } );
   }
   catch( e )
   {
      if( g_call === call )
      {
         call_send_quietly( "end", true );

         call_end_local( "The call couldn't connect: " + ( e && e.message ? e.message : "its answer could not be read" ) + "." );
      }
   }
}

function call_connected( )
{
   if( g_call === null )
      return;

   // NOTE: Connected again after being lost.
   if( g_call.state === "in-call" )
   {
      call_recovered( );

      return;
   }

   g_call.state = "in-call";
   g_call.started = Date.now( );

   if( g_call.meet )
   {
      window.clearTimeout( g_call.meet );

      g_call.meet = null;
   }

   call_watch_fast( false );

   if( g_call_ring_timer !== null )
   {
      window.clearTimeout( g_call_ring_timer );

      g_call_ring_timer = null;
   }

   call_show( "In a call with " + call_who( g_call.other ) );

   g_call_clock_timer = window.setInterval( call_show_time, 1000 );

   call_show_time( );

   call_wake( true );
}

// NOTE: The screen kept on during a call (2026-11-17) - a phone otherwise dims and locks in the middle of one. The browser lets
// it go when the page is hidden, so it is asked again when the page shows ("visibilitychange", below). Where there is none, nothing.
async function call_wake( on )
{
   if( g_call_wake !== null )
   {
      var held = g_call_wake;

      g_call_wake = null;

      held.release( ).catch( function( ) { } );
   }

   if( !on || !navigator.wakeLock )
      return;

   try
   {
      var lock = await navigator.wakeLock.request( "screen" );

      // NOTE: The call ended while it was asked for.
      if( ( g_call === null ) || ( g_call.state !== "in-call" ) )
      {
         lock.release( ).catch( function( ) { } );

         return;
      }

      g_call_wake = lock;

      lock.addEventListener( "release", function( ) { if( g_call_wake === lock ) g_call_wake = null; } );
   }
   catch( e )
   {
      g_call_wake = null;
   }
}

// ---- Sharing a screen (2026-12-01) - through LiveKit, encrypted with the call's key as the camera is; from a computer's browser only
// (no phone's can share - they watch). The browser's own picker: a screen, a window or a tab (with its sound where Chrome and Edge can).
// Text kept sharp ("detail"), at a lower frame rate if need be. One person's screen at a time.

function call_can_share( )
{
   return !!( navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia );
}

const c_call_share_options = { audio: true, contentHint: "detail", selfBrowserSurface: "exclude", surfaceSwitching: "include" };

// NOTE: Sharing turned on or off - "said" if it couldn't be; nothing said if the picker was closed without choosing.
async function call_share( local, on )
{
   try
   {
      await local.setScreenShareEnabled( on, c_call_share_options );
   }
   catch( e )
   {
      if( !e || ( e.name !== "NotAllowedError" ) )
         show_alert( "Your screen couldn't be shared - the browser may not allow it.", "is-info" );
   }
}

// NOTE: The one sharing their screen in a LiveKit room, of "participants" - or null.
function call_screen_of( participants )
{
   return participants.filter( function( participant )
   {
      var shared = participant.getTrackPublication( LivekitClient.Track.Source.ScreenShare );

      return !!shared && !!shared.track && !shared.isMuted;
   } )[ 0 ] || null;
}

async function do_share_call( )
{
   var call = g_call;

   if( ( call === null ) || !call.lk || ( call.state !== "in-call" ) )
      return;

   var local = call.lk.localParticipant;

   if( !local.isScreenShareEnabled && ( call_screen_of( Array.from( call.lk.remoteParticipants.values( ) ) ) !== null ) )
   {
      show_alert( call_who( call.other ) + " is sharing their screen - one at a time.", "is-info" );

      return;
   }

   await call_share( local, !local.isScreenShareEnabled );

   call_livekit_draw( call );
}

// ---- Full screen (2026-12-01) - the call over everything: the browser's own full screen for the call's panel where it has one, else
// the panel expanded over the page (an iPhone gives full screen to a single video alone, not to a part of a page). Esc leaves either;
// the call ending leaves it too. One button for each kind of call, saying which it is in.

const c_call_panels = [ "call_panel", "group_call_panel" ];

function call_is_full( panel )
{
   return ( document.fullscreenElement === panel ) || panel.classList.contains( "is-expanded" );
}

function do_full_screen_call( id )
{
   var panel = document.getElementById( id );

   if( call_is_full( panel ) )
   {
      call_leave_full_screen( );

      return;
   }

   var expand = function( ) { panel.classList.add( "is-expanded" ); call_full_screen_buttons( ); };

   if( document.fullscreenEnabled && panel.requestFullscreen )
      panel.requestFullscreen( ).then( call_full_screen_buttons, expand );
   else
      expand( );
}

function call_leave_full_screen( )
{
   if( document.fullscreenElement && document.exitFullscreen && ( c_call_panels.indexOf( document.fullscreenElement.id ) >= 0 ) )
      document.exitFullscreen( ).catch( function( ) { } );

   c_call_panels.forEach( function( id ) { document.getElementById( id ).classList.remove( "is-expanded" ); } );

   call_full_screen_buttons( );
}

function call_full_screen_buttons( )
{
   c_call_panels.forEach( function( id )
   {
      var full = call_is_full( document.getElementById( id ) );
      var button = document.getElementById( ( id === "call_panel" ) ? "call_full" : "group_call_full" );

      button.setAttribute( "aria-pressed", full ? "true" : "false" );
      call_button_word( button, full ? "Leave full screen" : "Full screen" );
   } );
}

document.addEventListener( "fullscreenchange", call_full_screen_buttons );

// NOTE: Esc leaves the expanded call as it does the browser's own full screen.
document.addEventListener( "keydown", function( event )
{
   if( ( event.key === "Escape" ) && c_call_panels.some( function( id ) { return document.getElementById( id ).classList.contains( "is-expanded" ); } ) )
      call_leave_full_screen( );
} );

document.addEventListener( "visibilitychange", function( )
{
   if( ( document.visibilityState === "visible" ) && ( g_call !== null ) && ( g_call.state === "in-call" ) && ( g_call_wake === null ) )
      call_wake( true );
} );

function do_decline_call( )
{
   if( ( g_call === null ) || ( g_call.state !== "ringing" ) )
      return;

   call_send_quietly( "decline" );

   call_end_local( "" );
}

function do_hang_up_call( )
{
   if( g_call === null )
      return;

   // NOTE: Not an end for a call whose offer never went - it was drawn as a call not answered, with no call (found by review).
   if( g_call.offered )
      call_send_quietly( ( g_call.state === "ringing" ) ? "decline" : "end" );

   call_end_local( "" );
}

// NOTE: Sent for the call as it is now, nothing waited for - the other side ends its own if it never arrives, when the connection fails.
// "failed" - an end for a call that never connected ("c_call_end_failed").
function call_send_quietly( kind, failed )
{
   if( ( g_call === null ) || g_signing_out )
      return;

   // NOTE: An end says how long the call lasted - its line in the conversation ("call_line_text( )").
   var lasted = ( ( kind === "end" ) && ( g_call.started !== 0 ) ) ? String( Math.round( ( Date.now( ) - g_call.started ) / 1000 ) ) : "";

   if( ( kind === "end" ) && ( lasted === "" ) && failed )
      lasted = c_call_end_failed;

   g_call_tab_saying = call_send( g_call.room, g_call.other, g_call.id, kind, lasted ).catch( function( ) { } );
}

// NOTE: The call taken down here - the connection closed, the camera and microphone let go - and "said", if anything, said. "passing" where
// it needs nothing done about it ("call_say( )") - a call missed, lost or that couldn't be made stays until dismissed.
function call_end_local( said, passing )
{
   var call = g_call;

   g_call = null;

   if( ( call !== null ) && ( call.role === "caller" ) )
      call_ring_clear( call );

   call_devices_forget( );

   call_watch_fast( false );

   call_ring_sound( false );

   call_box_show( );
   group_call_show_button( );

   render_rooms( false );
   call_ring_card( );

   if( g_call_ring_timer !== null )
   {
      window.clearTimeout( g_call_ring_timer );

      g_call_ring_timer = null;
   }

   if( g_call_clock_timer !== null )
   {
      window.clearInterval( g_call_clock_timer );

      g_call_clock_timer = null;
   }

   call_wake( false );

   if( call !== null )
   {
      if( call.lost !== null )
      {
         window.clearTimeout( call.lost );

         call.lost = null;
      }

      call_renew_stop( call );

      if( call.meet )
         window.clearTimeout( call.meet );

      if( call.pc !== null )
         call.pc.close( );

      if( call.local !== null )
         call.local.getTracks( ).forEach( function( track ) { track.stop( ); } );

      call_livekit_leave( call );
   }

   [ "call_remote", "call_local" ].forEach( function( id )
   {
      var video = document.getElementById( id );

      video.srcObject = null;
      video.dataset.track = "";
   } );

   call_sharing_draw( "call_sharing", null );

   document.getElementById( "call_audio" ).replaceChildren( );

   // NOTE: Out of full screen as it ends - not left over a page with no call.
   if( call_is_full( document.getElementById( "call_panel" ) ) )
      call_leave_full_screen( );

   document.getElementById( "call_panel" ).hidden = true;

   call_box_show( );

   // NOTE: The next call starts with its microphone and camera on - so do the buttons (found by review: a caller's stayed "Unmute").
   call_reset_controls( );

   if( said )
      call_say( said, "", passing );

   call_tab_show( );

   if( call !== null )
      call_tab_ended( said, call.started !== 0 );
}

// ---- In its own tab (2026-12-24, "call_tab.js")

// NOTE: How long after a call its tab closes - once the other side has been told; longer if something is said of how it ended.
const c_call_tab_close_ms = 1200;
const c_call_tab_close_said_ms = 4000;

// NOTE: How long the tab waits for its rooms and keys, to make the call or answer it, before saying it couldn't.
const c_call_tab_ready_ms = 20000;
const c_call_tab_look_ms = 250;

// NOTE: What this tab was opened to do - "begin" ({ room, group, video, p2p, join }) or "answer" ({ room }), and when ("at") - until done; and
// whether its call was that one, the tab then closed with it.
var g_call_tab_asked = null;
var g_call_tab_for_call = false;

// NOTE: Marks the call for the other tabs at once, rather than at its next turn ("call_tab_mark( )").
var g_call_tab_mark_now = null;

// NOTE: The last of a call being said to the other side - waited for before the tab closes.
var g_call_tab_saying = null;

// NOTE: Of the chat as it loads - what this tab was opened for, if it is a call's.
function call_tab_open_for( )
{
   if( !call_tab_is_own( ) )
      return;

   try
   {
      var start = call_start_take( window.localStorage.getItem( c_call_start_key ), Date.now( ) );

      window.localStorage.removeItem( c_call_start_key );

      if( start !== null )
         g_call_tab_asked = { begin: start, room: start.room, username: start.username };
   }
   catch( e )
   {
   }

   if( ( g_call_tab_asked === null ) && ( g_call_answer !== null ) )
      g_call_tab_asked = { begin: null, room: g_call_answer.room, username: g_call_answer.username };

   if( g_call_tab_asked !== null )
      g_call_tab_asked.at = Date.now( );

   g_call_tab_for_call = ( g_call_tab_asked !== null );

   g_call_tab_mark_now = call_tab_mark( call_tab_going );
}

// NOTE: The call this tab has, or is about to - { room, who } - or null.
function call_tab_going( )
{
   var call = ( g_call !== null ) ? g_call : ( ( g_group_call !== null ) ? g_group_call : g_call_tab_asked );

   if( ( call === null ) || ( ( call === g_call ) && ( call.state === "ringing" ) && ( g_call_tab_asked === null ) ) )
      return null;

   var room = call.room;
   var entry = find_room( room );
   var name = entry ? entry.name : "";
   var other = ( entry && dm_trusted( entry.name, entry.owner ) ) ? dm_other_person( entry.name, ciyam.username ) : "";

   return { room: room, who: ( g_call !== null ) ? call_who( g_call.other ) : ( ( other !== "" ) ? call_who( other ) : name ) };
}

// NOTE: Once signed in - the call made as its conversation, keys and (for a room's) the call going there are known, or answered as it rings
// here ("call_ring( )"). Only for whoever asked for it.
function call_tab_begin( )
{
   var asked = g_call_tab_asked;

   if( asked === null )
      return;

   // NOTE: Nor long after, where the tab had to be signed in to first - a call nobody expects by then.
   var too_late = ( ( Date.now( ) - asked.at ) > c_answer_taken_ms );

   if( too_late || ( asked.username !== ciyam.username ) )
   {
      g_call_answer = null;

      g_call_tab_asked = null;
      g_call_tab_for_call = false;

      if( too_late && ( asked.username === ciyam.username ) )
         call_say( ( asked.begin === null ) ? "That call has ended." : "The call wasn't started - try again." );

      call_tab_show( );

      return;
   }

   g_call_tab_mark_now( );

   var until = Date.now( ) + c_call_tab_ready_ms;

   var timer = window.setInterval( function( )
   {
      if( ( g_call_tab_asked !== asked ) || ( ciyam.sessid === "" ) )
      {
         window.clearInterval( timer );

         return;
      }

      var late = ( Date.now( ) > until );

      if( asked.begin === null )
      {
         if( ( g_call === null ) && !late )
            return;

         if( ( g_call !== null ) && ( g_call.state === "ringing" ) )
            return;
      }
      else if( !call_tab_ready( asked.begin ) && !late )
         return;

      window.clearInterval( timer );

      g_call_tab_asked = null;

      if( asked.begin === null )
      {
         if( g_call === null )
         {
            g_call_answer = null;
            g_call_tab_for_call = false;

            call_say( "That call has ended.", "", true );
         }
      }
      else if( !call_tab_ready( asked.begin ) )
      {
         g_call_tab_for_call = false;

         call_say( "The call couldn't be " + ( asked.begin.join ? "joined" : "started" ) + " - try again." );
      }
      else if( asked.begin.join && !g_group_calls.hasOwnProperty( asked.room ) )
      {
         g_call_tab_for_call = false;

         call_say( "That call has ended.", "", true );
      }
      else if( asked.begin.group )
         do_group_call( { video: asked.begin.video } );
      else
         do_start_call( { video: asked.begin.video, p2p: asked.begin.p2p } );
   }, c_call_tab_look_ms );
}

function call_tab_ready( begin )
{
   if( ( g_room !== begin.room ) || g_chat_keys_unread )
      return false;

   if( !begin.group )
      return call_possible_here( );

   // NOTE: Looked at for a call first - else one going there would have a second begun beside it.
   return group_call_room_ok( begin.room ) && ( g_group_call_looked.hasOwnProperty( begin.room ) || ( g_group_calls_set_up === false ) );
}

// NOTE: The call this tab was opened for has ended - the tab closed, if it had begun or this person ended it. Left open where it went wrong or
// wasn't answered, to be read and tried again; and with something being written in it.
function call_tab_ended( said, connected )
{
   if( g_call_tab_mark_now !== null )
      g_call_tab_mark_now( );

   if( !g_call_tab_for_call || !call_tab_is_own( ) || g_signing_out || ( ciyam.sessid === "" ) || ( said && !connected ) )
      return;

   window.setTimeout( async function( )
   {
      await g_call_tab_saying;

      if( ( g_call !== null ) || ( g_group_call !== null ) || ( g_call_tab_asked !== null ) )
         return;

      if( unsent_work( ) === "" )
         window.close( );
      else if( call_tab_chat_closed( ) )
         do_call_tab_chat( );
   }, said ? c_call_tab_close_said_ms : c_call_tab_close_ms );
}

// NOTE: One call at a time - said, and true, if there is one in another tab.
function call_elsewhere_said( )
{
   var call = call_elsewhere( );

   if( call !== null )
   {
      show_alert( "You're already in a call, in another " + call_tab_word( ) + ".", "is-error" );

      document.getElementById( "chat_alert" ).dataset.elsewhere = "1";
   }

   return call !== null;
}

// NOTE: A call begun or ended in another tab ("call_tab_draw( )") - its row in the rail marked, and its ringing here stopped.
function on_call_elsewhere( call )
{
   var alert = document.getElementById( "chat_alert" );

   // NOTE: The page not in yet.
   if( alert === null )
      return;

   group_call_invite_check( );

   // NOTE: What was said of it goes with it.
   if( ( call === null ) && ( alert.dataset.elsewhere === "1" ) )
      alert.hidden = true;

   if( ( call !== null ) && ( g_call !== null ) && ( g_call.state === "ringing" ) && ( g_call.room === call.room ) )
      call_end_local( "" );
   else
      render_rooms( false );
}

// NOTE: The direct call to mark in the rail - this tab's, or another's.
function call_for_rail( )
{
   var elsewhere = ( g_call === null ) ? call_elsewhere( ) : null;

   return ( elsewhere !== null ) ? { room: elsewhere.room, state: "in-call" } : g_call;
}

// NOTE: Signing out - the call ended here, nothing sent (the sign out's own request goes alone); and what was looked at forgotten.
function call_sign_out( )
{
   if( g_call !== null )
      call_end_local( "" );

   call_over_drop( );

   // NOTE: Nor is what this tab was opened for done at a later sign in.
   g_call_tab_asked = null;
   g_call_tab_for_call = false;

   // NOTE: Nor what was said of the last call shown to whoever signs in next.
   g_call_tab_said = "";
   g_call_tab_how = { video: false, p2p: false };
   g_call_tab_seen = { room: "", unique: "" };

   g_call_answer = null;
   g_call_handled = { };
   g_call_seen = { };
   g_call_unread = { };
   g_call_relay_known = null;
   g_call_relay_asked = 0;
   g_call_p2p_chosen = false;
}

// NOTE: The audio context, made if there is none and resumed if held - running only once the page has been used (and on an iPhone only
// if made or resumed during a tap). Null where the browser has none.
function call_audio( )
{
   if( ( g_call_audio === null ) && window.AudioContext )
   {
      try
      {
         g_call_audio = new AudioContext( );
      }
      catch( e )
      {
         g_call_audio = null;
      }
   }

   if( ( g_call_audio !== null ) && ( g_call_audio.state !== "running" ) )
      g_call_audio.resume( ).catch( function( ) { } );

   return g_call_audio;
}

// NOTE: On every tap, click and key press, while the context isn't running (2026-12-19: a ring made when a call came, before the page
// was touched, was held silent; on an iPhone the caller's ring back too, begun a moment after the tap on Call). An iPhone also wants a
// sound begun during the tap - a moment of silence - and may hold the context again later (another app's sound, the phone locked), so
// it is never let go.
function call_audio_unlock( )
{
   if( ( g_call_audio !== null ) && ( g_call_audio.state === "running" ) )
      return;

   var context = call_audio( );

   if( context === null )
      return;

   try
   {
      var silence = context.createBufferSource( );

      silence.buffer = context.createBuffer( 1, 1, 22050 );
      silence.connect( context.destination );
      silence.start( 0 );
   }
   catch( e )
   {
   }
}

[ "click", "keydown", "touchend" ].forEach( function( kind )
{
   document.addEventListener( kind, call_audio_unlock, true );
} );

// NOTE: One tone of "pitches" together from "at" for "lasts" seconds into "level" - a triangle wave, its overtones heard on a laptop's or
// a phone's small speaker where a pure tone this low barely is (2026-12-19: none was easy to hear). Each its own gain, rising and falling
// quickly so it doesn't click; "fade" lets it die away instead, as a chime does.
function call_tone( context, level, pitches, at, lasts, loudest, fade )
{
   var gain = context.createGain( );

   gain.gain.setValueAtTime( 0, at );
   gain.gain.linearRampToValueAtTime( loudest, at + 0.015 );

   if( fade )
      gain.gain.exponentialRampToValueAtTime( 0.001, at + lasts );
   else
   {
      gain.gain.setValueAtTime( loudest, at + lasts );
      gain.gain.linearRampToValueAtTime( 0, at + lasts + 0.04 );
   }

   gain.connect( level );

   pitches.forEach( function( pitch )
   {
      var tone = context.createOscillator( );

      tone.type = "triangle";
      tone.frequency.value = pitch;
      tone.connect( gain );
      tone.start( at );
      tone.stop( at + lasts + 0.1 );
   } );
}

// NOTE: Ringing every three seconds - its notes shared with every app's page ("ring_notes( )" in "ring.js", 2026-12-21). A page not yet
// used can't make sound; the panel and the notification still say it. With "back", what the caller hears while it rings (2026-12-19, in
// place of a telephone's 440 and 480 Hz ring back). Each ring goes through one level for the whole call, disconnected to stop it - every
// ring as loud as the first (2026-12-19).
function call_ring_sound( on, back )
{
   if( g_call_ring_sound !== null )
   {
      window.clearInterval( g_call_ring_sound.timer );

      try
      {
         g_call_ring_sound.level.disconnect( );
      }
      catch( e )
      {
      }

      g_call_ring_sound = null;
   }

   if( !on )
   {
      call_ring_app( "" );

      return;
   }

   var context = call_audio( );

   if( context === null )
      return;

   var level = context.createGain( );

   level.connect( context.destination );

   var ring = function( )
   {
      // NOTE: Not while the context is held - else the rings missed would all sound at once as it runs.
      if( context.state === "running" )
         ring_notes( context, level, back );
   };

   g_call_ring_sound = { level: level, timer: window.setInterval( ring, 3000 ), back: !!back };

   // NOTE: A context just made runs a moment later - the first ring then, if this ring is still the one.
   if( context.state === "running" )
      ring( );
   else
   {
      var sound = g_call_ring_sound;

      context.resume( ).then( function( )
      {
         if( g_call_ring_sound === sound )
            ring( );
      } ).catch( function( ) { } );
   }
}

// NOTE: A group call begun in a room (2026-12-19) - one chime, two notes dying away, and no more: a room's call doesn't ring.
function call_chime( )
{
   var context = call_audio( );

   if( ( context === null ) || ( context.state !== "running" ) )
      return false;

   var at = context.currentTime + 0.05;

   call_tone( context, context.destination, [ 784 ], at, 0.6, 0.3, true );
   call_tone( context, context.destination, [ 1175 ], at + 0.18, 0.9, 0.3, true );

   return true;
}

function do_mute_call( )
{
   if( ( g_call === null ) || ( ( g_call.local === null ) && ( g_call.lk === null ) ) )
      return;

   var button = document.getElementById( "call_mute" );
   var muted = button.getAttribute( "aria-pressed" ) !== "true";

   if( g_call.lk !== null )
      g_call.lk.localParticipant.setMicrophoneEnabled( !muted ).catch( function( )
      {
         show_alert( "The microphone couldn't be changed - the browser may not allow it.", "is-info" );
      } );
   else
      g_call.local.getAudioTracks( ).forEach( function( track ) { track.enabled = !muted; } );

   button.setAttribute( "aria-pressed", muted ? "true" : "false" );
   call_button_word( button, muted ? "Unmute" : "Mute" );

   call_state_say( g_call );
   call_muted_draw( );
}

function do_camera_call( )
{
   if( ( g_call === null ) || ( ( g_call.local === null ) && ( g_call.lk === null ) ) )
      return;

   var button = document.getElementById( "call_camera" );
   var off = button.getAttribute( "aria-pressed" ) !== "true";

   if( g_call.lk !== null )
      g_call.lk.localParticipant.setCameraEnabled( !off ).catch( function( )
      {
         show_alert( "The camera couldn't be changed - the browser may not allow it.", "is-info" );
      } );
   else
      g_call.local.getVideoTracks( ).forEach( function( track ) { track.enabled = !off; } );

   button.setAttribute( "aria-pressed", off ? "true" : "false" );
   call_button_word( button, off ? "Camera on" : "Camera off" );

   call_state_say( g_call );
   call_muted_draw( );
}

// ---- Through the node's LiveKit (2026-12-01)

// NOTE: A new media key for one call - 32 random bytes in base64, sealed in its offer, so the two alone have it.
function call_new_media_key( )
{
   var bytes = new Uint8Array( 32 );

   crypto.getRandomValues( bytes );

   return btoa( String.fromCharCode.apply( null, bytes ) );
}

function call_media_key_bytes( key )
{
   var binary = atob( key );
   var bytes = new Uint8Array( binary.length );

   for( var i = 0; i < binary.length; i++ )
      bytes[ i ] = binary.charCodeAt( i );

   return bytes.buffer;
}

// NOTE: Into the call's LiveKit room - the node's token for the direct message (only its two members get one), the call's own key, and
// the camera and microphone (the microphone alone, or neither, said so, if the browser won't). False if the call was given up meanwhile.
// As a group call: never joined unencrypted.
async function call_livekit_join( call, token )
{
   await group_call_load( );

   if( g_call !== call )
      return false;

   var lk_client = LivekitClient;

   if( !lk_client.isE2EESupported( ) )
      throw group_call_problem( "This browser can't encrypt a call - try another one." );

   var provider = new lk_client.ExternalE2EEKeyProvider( );

   call.url = token.url;
   call.encrypted = { };
   call.worker = new Worker( c_group_call_worker );

   // NOTE: Two people, so a sharper picture than a group call's (720p) - each still sent only what the other shows.
   call.lk = new lk_client.Room( { adaptiveStream: true, dynacast: true, videoCaptureDefaults: { resolution: lk_client.VideoPresets.h720.resolution },
    publishDefaults: { simulcast: true }, encryption: { keyProvider: provider, worker: call.worker } } );

   call_livekit_listen( call );

   await provider.setKey( call_media_key_bytes( call.key ) );
   await call.lk.setE2EEEnabled( true );

   call.connecting = true;

   await call.lk.connect( token.url, token.token );

   call.connecting = false;

   if( g_call !== call )
   {
      call_livekit_leave( call );

      return false;
   }

   // NOTE: A voice call (2026-12-09) - the microphone alone, the camera offered to turn on ("Camera on", "do_camera_call( )").
   if( !call.video )
   {
      var camera = document.getElementById( "call_camera" );

      camera.setAttribute( "aria-pressed", "true" );
      call_button_word( camera, "Camera on" );

      try
      {
         await call.lk.localParticipant.setMicrophoneEnabled( true );
      }
      catch( e )
      {
         show_alert( "In the call without your microphone - the browser didn't allow it.", "is-info" );
      }
   }
   else
   {
      try
      {
         await call_camera_start( function( ) { return call.lk.localParticipant.enableCameraAndMicrophone( ); },
          function( ) { return g_call === call; } );
      }
      catch( e )
      {
         // NOTE: Given up meanwhile - nothing more is asked for, or said (found by review, 2027-01-01).
         if( g_call === call )
         {
            var said = call_no_camera_text( String( e && e.name ) );

            try
            {
               await call.lk.localParticipant.setMicrophoneEnabled( true );
            }
            catch( e2 )
            {
               said = "In the call without your camera and microphone - the browser didn't allow them.";
            }

            if( g_call === call )
               show_alert( said, "is-info" );
         }
      }
   }

   if( g_call !== call )
   {
      call_livekit_leave( call );

      return false;
   }

   call_livekit_draw( call );

   return true;
}

function call_livekit_leave( call )
{
   if( ( call === null ) || !call.lk )
      return;

   var lk = call.lk;

   call.lk = null;

   lk.disconnect( );

   if( call.worker )
      call.worker.terminate( );

   call.worker = null;
}

// NOTE: The other of the two in the LiveKit room, or null - by the name the node gave them, never anyone else who got in; once met, that
// one alone (their device - another of theirs calling meanwhile joins the same room before it is told they're busy).
function call_livekit_other( call )
{
   if( !call.lk )
      return null;

   return Array.from( call.lk.remoteParticipants.values( ) ).filter( function( participant )
   {
      return ( call.peer !== "" ) ? ( participant.identity === call.peer ) : call_participant_is( participant.identity, participant.name, call.other );
   } )[ 0 ] || null;
}

// NOTE: Met - the one found held to from now on ("call_livekit_other( )"), and the call going. Drawn again at once, as their tracks
// came before the call was going (found by review, 2026-12-02: "Share screen" stayed hidden until LiveKit next said something).
function call_livekit_met( call, participant )
{
   if( call.peer === "" )
      call.peer = participant.identity;

   call_connected( );
   call_livekit_draw( call );
}

// NOTE: Whether "participant" is the one whose sound is played - the one met, or, before then, one by the other's name.
function call_livekit_hears( call, participant )
{
   return ( call.peer !== "" ) ? ( participant.identity === call.peer ) : call_participant_is( participant.identity, participant.name, call.other );
}

// NOTE: Answered - the call going once the two are both in its room, or not connected after "c_call_meet_ms".
function call_livekit_meet( call )
{
   var other = call_livekit_other( call );

   if( other !== null )
   {
      call_livekit_met( call, other );

      return;
   }

   if( !call.meet )
      call.meet = window.setTimeout( function( )
      {
         call.meet = null;

         if( ( g_call === call ) && ( call.started === 0 ) )
         {
            call_send_quietly( "end", true );

            call_end_local( "The call couldn't connect - try again." );
         }
      }, c_call_meet_ms );
}

function call_livekit_listen( call )
{
   var events = LivekitClient.RoomEvent;
   var redraw = function( ) { if( g_call === call ) call_livekit_draw( call ); };

   call.lk.on( events.ParticipantEncryptionStatusChanged, function( enabled, participant )
   {
      call.encrypted[ participant ? participant.identity : call.lk.localParticipant.identity ] = enabled;

      redraw( );
   } );

   // NOTE: Who is speaking - a ring on the circle of one whose camera is off ("call_faces_draw( )").
   call.lk.on( events.ActiveSpeakersChanged, redraw );

   // NOTE: Only the other's sound is played - anyone else who got in is not heard ("call_livekit_draw( )" takes any that isn't).
   call.lk.on( events.TrackSubscribed, function( track, publication, participant )
   {
      if( ( g_call === call ) && ( track.kind === "audio" ) && call_livekit_hears( call, participant ) )
      {
         var sound = track.attach( );

         sound.dataset.identity = participant.identity;

         document.getElementById( "call_audio" ).appendChild( sound );
      }

      redraw( );
   } );

   call.lk.on( events.TrackUnsubscribed, function( track )
   {
      if( track.kind === "audio" )
         track.detach( ).forEach( function( element ) { element.remove( ); } );

      redraw( );
   } );

   [ events.TrackMuted, events.TrackUnmuted, events.LocalTrackPublished, events.LocalTrackUnpublished, events.TrackPublished,
    events.TrackUnpublished ].forEach( function( event )
   {
      call.lk.on( event, redraw );
   } );

   // NOTE: The other here - the call going if it was answered, or back if they were lost.
   call.lk.on( events.ParticipantConnected, function( participant )
   {
      if( ( g_call !== call ) || !call_participant_is( participant.identity, participant.name, call.other ) )
         return;

      if( ( call.peer !== "" ) && ( participant.identity !== call.peer ) )
         return;

      if( call.lost !== null )
         call_recovered( );
      else if( ( call.state === "connecting" ) && call.answered )
         call_livekit_met( call, participant );

      redraw( );
   } );

   // NOTE: The other gone without an end - their connection lost (or the page closed): back within "c_call_renew_ms", or the call ends.
   call.lk.on( events.ParticipantDisconnected, function( participant )
   {
      if( ( g_call === call ) && ( call.started !== 0 ) && call_livekit_hears( call, participant )
       && ( call_livekit_other( call ) === null ) )
         call_lost( );

      redraw( );
   } );

   // NOTE: This one's own connection - LiveKit gets it back itself through a change of network; once it gives up, the call is lost.
   call.lk.on( events.Reconnecting, function( )
   {
      if( ( g_call === call ) && ( call.started !== 0 ) )
         call_show( "Reconnecting to " + call_who( call.other ) + "…" );
   } );

   call.lk.on( events.Reconnected, function( )
   {
      if( ( g_call === call ) && ( call.started !== 0 ) && ( call.lost === null ) )
         call_show( "In a call with " + call_who( call.other ) );
   } );

   call.lk.on( events.Disconnected, function( )
   {
      if( ( g_call === call ) && ( call.lk !== null ) )
      {
         call_send_quietly( "end", call.started === 0 );

         call_end_local( ( call.started !== 0 ) ? "The call was lost." : "The call couldn't connect - try again." );
      }
   } );
}

// NOTE: Each picture where it goes - this one's own small, the other's large - and Camera off only with a camera to turn off. Said as
// not encrypted, should the other's come unencrypted (LiveKit says so of each).
function call_livekit_draw( call )
{
   if( ( g_call !== call ) || !call.lk )
      return;

   var camera = LivekitClient.Track.Source.Camera;
   var mine = call.lk.localParticipant.getTrackPublication( camera );
   var other = call_livekit_other( call );

   // NOTE: Their screen, while they share it, in place of their camera - shown whole.
   var screen = ( ( other !== null ) && ( call_screen_of( [ other ] ) !== null ) ) ? other.getTrackPublication( LivekitClient.Track.Source.ScreenShare ) : null;
   var remote = document.getElementById( "call_remote" );

   call_livekit_show( document.getElementById( "call_local" ), mine );
   call_livekit_show( remote, ( screen !== null ) ? screen : ( ( other !== null ) ? other.getTrackPublication( camera ) : null ) );

   remote.classList.toggle( "is-screen", screen !== null );

   // NOTE: In a voice call, offered to turn on.
   document.getElementById( "call_camera" ).hidden = !mine && call.video;

   var share = document.getElementById( "call_share" );
   var sharing = call.lk.localParticipant.isScreenShareEnabled;

   share.hidden = ( call.state !== "in-call" ) || !call_can_share( );
   share.setAttribute( "aria-pressed", sharing ? "true" : "false" );
   call_button_word( share, sharing ? "Stop sharing" : "Share screen" );

   call_sharing_draw( "call_sharing", call.lk.localParticipant );
   call_muted_draw( );

   if( call.peer !== "" )
      Array.from( document.getElementById( "call_audio" ).children ).forEach( function( sound )
      {
         if( sound.dataset.identity !== call.peer )
            sound.remove( );
      } );

   if( ( call.state === "in-call" ) && ( call.lost === null ) && ( other !== null ) )
      call_show( "In a call with " + call_who( call.other ) + ( ( call.encrypted[ other.identity ] === false ) ? " - not encrypted" : "" )
       + ( sharing ? " - you're sharing your screen" : "" ) );
}

function call_livekit_show( video, publication )
{
   var track = ( publication && publication.track && !publication.isMuted ) ? publication.track : null;
   var sid = ( track !== null ) ? String( track.sid || "" ) : "";

   if( video.dataset.track === sid )
      return;

   video.dataset.track = sid;

   if( track !== null )
      track.attach( video );
   else
      video.srcObject = null;
}

// NOTE: Your own screen while you share it (2026-12-03: "the person sharing the screen has no indication as to what they are sharing
// (easy to forget)") - small, in the corner away from your camera, saying what was picked, with Stop sharing on it. Gone when it stops,
// from the browser's own bar too (LiveKit's "LocalTrackUnpublished" redraws). "local" null takes it away.
function call_sharing_draw( box_id, local )
{
   var box = document.getElementById( box_id );
   var shared = ( ( local !== null ) && local.isScreenShareEnabled ) ? local.getTrackPublication( LivekitClient.Track.Source.ScreenShare ) : null;
   var showing = !!shared && !!shared.track;

   call_livekit_show( box.querySelector( "video" ), showing ? shared : null );

   box.hidden = !showing;

   if( !showing )
      return;

   var surface = "";

   try
   {
      surface = shared.track.mediaStreamTrack.getSettings( ).displaySurface || "";
   }
   catch( e )
   {
   }

   box.querySelector( ".chat-call-sharing-what" ).textContent = call_sharing_text( surface );
}

// ---- The panel

function call_show( status )
{
   var panel = document.getElementById( "call_panel" );
   var state = ( g_call === null ) ? "" : g_call.state;

   panel.hidden = false;
   panel.dataset.state = state;

   document.getElementById( "call_status" ).textContent = status;

   call_box_show( );

   document.getElementById( "call_accept" ).hidden = ( state !== "ringing" );
   document.getElementById( "call_accept_how" ).hidden = ( state !== "ringing" ) || !call_tab_possible( ) || ( g_group_call !== null );
   document.getElementById( "call_decline" ).hidden = ( state !== "ringing" );
   document.getElementById( "call_hang_up" ).hidden = ( state === "ringing" );
   document.getElementById( "call_mute" ).hidden = ( state === "ringing" ) || ( state === "starting" );
   document.getElementById( "call_full" ).hidden = ( state !== "in-call" ) && ( state !== "connecting" );

   call_float_button( "call_float", !document.getElementById( "call_full" ).hidden );

   document.getElementById( "call_more" ).hidden = document.getElementById( "call_full" ).hidden;

   if( ( state !== "in-call" ) || ( g_call === null ) || !g_call.lk )
      document.getElementById( "call_share" ).hidden = true;

   if( state !== "in-call" )
      document.getElementById( "call_time" ).textContent = "";

   if( state === "ringing" )
      call_reset_controls( );

   call_muted_draw( );

   // NOTE: Its row in the rail, as the call gets further ("rail_call_state( )"); and no card offering a room's call meanwhile.
   render_rooms( false );

   call_ring_card( );
   group_call_invite_check( );

   call_tab_show( );
}

// NOTE: A call ringing here where its panel can't be seen - on a phone with the rooms as the page, the panel being the room's (2026-12-19:
// only seen with a room open) - told on the card over the page instead, with Answer and Decline as on the panel. Gone once it stops
// ringing or the panel is in sight. The card is a room call's otherwise ("group_call_tell( )").
function call_ring_card( )
{
   var invite = document.getElementById( "call_invite" );
   var panel = document.getElementById( "call_panel" );

   if( ( g_call !== null ) && ( g_call.state === "ringing" ) && !panel.hidden && ( panel.getClientRects( ).length === 0 ) )
   {
      call_invite_changing( invite, "ringing", g_call.room, "" );

      document.getElementById( "call_invite_text" ).textContent = document.getElementById( "call_status" ).textContent;
      document.getElementById( "call_invite_dismiss" ).textContent = "Decline";
      document.getElementById( "call_invite_join" ).textContent = "Answer";

      invite.setAttribute( "aria-label", "A call is ringing" );
      invite.dataset.kind = "ringing";
      invite.dataset.room = g_call.room;
      invite.dataset.call = "";
      invite.hidden = false;
   }
   else if( invite.dataset.kind === "ringing" )
   {
      invite.dataset.kind = "";
      invite.hidden = true;
   }
}

// NOTE: In the desktop app, the app told a call is ringing - in the words the panel says - so it brings its window up, which may be
// hidden in the tray, and flashes it; "" once it stops ringing (2026-12-20). Nothing in a browser.
function call_ring_app( said )
{
   var desktop = signin_desktop_app( );

   if( desktop !== null )
      desktop.ringing( said );
}

function call_reset_controls( )
{
   var mute = document.getElementById( "call_mute" );
   var camera = document.getElementById( "call_camera" );

   mute.setAttribute( "aria-pressed", "false" );
   call_button_word( mute, "Mute" );
   camera.setAttribute( "aria-pressed", "false" );
   call_button_word( camera, "Camera off" );
   camera.hidden = true;
}

function call_show_time( )
{
   if( ( g_call === null ) || ( g_call.started === 0 ) )
      return;

   document.getElementById( "call_time" ).textContent = call_elapsed_text( ( Date.now( ) - g_call.started ) / 1000 );

   call_tab_time_show( );

   call_devices_tick( );
}

// NOTE: A call button's word (2026-12-16) - under its icon in the bar, or said for it in the corner ("title"); the icons are the
// button's own, so its text is still its word alone.
function call_button_word( button, word )
{
   var said = button.querySelector( ".chat-call-word" );

   if( said === null )
      button.textContent = word;
   else
      said.textContent = word;

   if( button.hasAttribute( "title" ) )
      button.title = word;
}
