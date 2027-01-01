// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Group calls (2026-11-30) - in an encrypted room, through the node's own LiveKit, a media server beside it: each person's
// camera and microphone go to it once, and it sends them on to the others. It can't see or hear them - every frame is encrypted in
// the browser with the call's media key, made from the room key ("group_call_media_key( )"), which LiveKit never has. The node gives
// a token for the room's call ("/cws/call") only to a member of the room, and names the LiveKit room itself.
//
// A call is said in the room with messages sealed with the room key - begun by the first to join, ended by the last to leave
// ("group_call_going( )" in "chat_parse.js"). Nobody is rung: the room's header offers to join, and its row in the rail has a mark.
//
// The library ("livekit-client.umd.js", LiveKit's own, with its encryption worker - "livekit-client.license.txt") is read only when
// a call is joined, so the chat is no heavier without one. Nothing is asked of any host but the node and its LiveKit.

const c_group_call_library = "livekit-client.umd.js";
const c_group_call_worker = "livekit-client.e2ee.worker.js";

// NOTE: How long whether the node has group calls is taken as known before it is asked again - an admin may set LiveKit up meanwhile;
// and, not known (an answer not understood), how long before it is asked again.
const c_group_call_setting_seconds = 300;
const c_group_call_unknown_seconds = 30;

// NOTE: The call joined here, or null - { room, id, lk (LiveKit's room), connected, started (ms), timer, encrypted: { <identity>: bool } }.
var g_group_call = null;

// NOTE: Grid or speaker view (2026-12-01) - kept for the device ("cws.call_layout").
const c_group_call_layout_key = "cws.call_layout";

// NOTE: How long the one speaking stays large before another takes their place - so a cough doesn't move them.
const c_group_call_speaker_hold_ms = 2000;

// NOTE: How long "Can't decrypt their video" stays where a browser can't say when a video draws again ("EncryptionError").
const c_group_call_undecrypted_ms = 5000;

// NOTE: The calls going in each room, as last read - { <room>: { id, from, at } } ("group_call_going( )").
var g_group_calls = { };

// NOTE: Each room's counts when last looked at for its call, and when (the node's Unix seconds) - so only what is new is read again.
var g_group_call_seen = { };
var g_group_call_looked = { };
var g_group_call_looking = false;

// NOTE: The library being read, or read - a promise.
var g_group_call_loading = null;

// NOTE: Whether the node has group calls ("group_calls_set_up( )") - null until known; when it was asked (ms); and whether it is being
// asked. None offered until it is known that there are (2026-11-30: a phone on a node without LiveKit only failed).
var g_group_calls_set_up = null;
var g_group_calls_asked = 0;
var g_group_calls_asking = false;

// NOTE: Whether a room can have a group call here - one with a room key, not a direct message between two.
function group_call_room_ok( room )
{
   var entry = ( room === g_room ) ? { name: g_room_name, owner: g_room_owner } : find_room( room );

   if( ( room === "" ) || !entry )
      return false;

   var other = dm_trusted( entry.name, entry.owner ) ? dm_other_person( entry.name, ciyam.username ) : "";

   return ( other === "" ) && ( chat_room_key( room ) !== "" );
}

function group_call_may_start( room )
{
   var entry = find_room( room );

   return !!entry && may_start_group_call( entry.posts, entry.owner, ciyam.username );
}

// NOTE: The header's call button - "Join call" where one is going, a phone to begin one where this person may, else none (from
// "show_encryption( )", and as calls are found). None during a call, here or in another room.
function group_call_show_button( )
{
   group_call_invite_check( );

   var button = document.getElementById( "thread_group_call" );

   if( button === null )
      return;

   // NOTE: What went wrong with a call is for its own room - closed on opening another.
   var panel = document.getElementById( "group_call_panel" );

   if( ( g_group_call === null ) && !panel.hidden && ( panel.dataset.room !== g_room ) )
      panel.hidden = true;

   var keyed = ( g_room !== "" ) && group_call_room_ok( g_room );

   if( keyed )
      group_call_check_setting( );

   var possible = keyed && ( g_group_calls_set_up === true ) && ( g_call === null ) && ( g_group_call === null );
   var going = possible ? ( g_group_calls[ g_room ] || null ) : null;

   button.hidden = !possible || ( ( going === null ) && !group_call_may_start( g_room ) );
   button.classList.toggle( "is-going", going !== null );

   document.getElementById( "thread_group_call_label" ).hidden = ( going === null );

   var title = ( going !== null ) ? ( going.from + " started a call - join it" ) : "Start a call";

   button.title = title;
   button.setAttribute( "aria-label", title );

   call_box_show( );

   call_tab_show( );
}

// NOTE: Asked of the node when not known, or known for longer than "c_group_call_setting_seconds" - in the background, the button
// shown again with the answer. An answer not understood (an error, a time-out) leaves it as it was, to be asked again.
async function group_call_check_setting( )
{
   var wait = ( g_group_calls_set_up !== null ) ? c_group_call_setting_seconds : c_group_call_unknown_seconds;

   if( g_group_calls_asking || g_signing_out || ( ( g_group_calls_asked !== 0 ) && ( ( Date.now( ) - g_group_calls_asked ) < ( wait * 1000 ) ) ) )
      return;

   g_group_calls_asking = true;

   var text = null;

   try
   {
      await serialised( function( )
      {
         return ciyam.fetch( ciyam.get_cws_url( ) + "/settings/livekit_url?access=" + ciyam.access + "&device=" + ciyam.device
          + "&format=text&session=" + ciyam.sessid, "GET", function( r ) { text = String( r || "" ); } );
      } );
   }
   finally
   {
      g_group_calls_asking = false;
   }

   if( g_signing_out )
      return;

   var known = group_calls_set_up( text );

   g_group_calls_asked = Date.now( );

   if( ( known !== null ) && ( known !== g_group_calls_set_up ) )
   {
      g_group_calls_set_up = known;

      group_call_show_button( );
      call_menu_p2p_draw( );
      call_ring_say( );
   }
}

// ---- Told of a call begun (2026-12-19)

// NOTE: How long a press on the card is not taken for, once it has changed to another call.
const c_call_invite_settle_ms = 1000;

// NOTE: The card about to say another call - one shown already changes under a finger, so a press meant for the first would have been taken as
// for the second, its microphone on (found by review, 2026-12-29).
function call_invite_changing( invite, kind, room, id )
{
   var other = ( invite.dataset.kind !== kind ) || ( invite.dataset.room !== room ) || ( invite.dataset.call !== id );

   if( invite.hidden )
      invite.dataset.changed = "0";
   else if( other )
      invite.dataset.changed = String( Date.now( ) );
}

function call_invite_settling( invite )
{
   return ( Date.now( ) - Number( invite.dataset.changed || 0 ) ) < c_call_invite_settle_ms;
}

// NOTE: A call someone else began in a room ("group_call_announce( )") - one chime, a card offering to join, and a notification if the
// chat isn't in front. A room's call doesn't ring: in a busy room a ring would go on for everyone until each answered it.
function group_call_tell( room, going )
{
   var entry = find_room( room );
   var text = going.from + " started a call in " + ( ( entry && entry.name ) ? entry.name : ( "#" + room ) );
   var invite = document.getElementById( "call_invite" );

   call_invite_changing( invite, "group", room, going.id );

   document.getElementById( "call_invite_text" ).textContent = text;
   document.getElementById( "call_invite_dismiss" ).textContent = "Dismiss";
   document.getElementById( "call_invite_join" ).textContent = "Join";

   invite.setAttribute( "aria-label", "A call has started" );
   invite.dataset.kind = "group";
   invite.dataset.room = room;
   invite.dataset.call = going.id;
   invite.hidden = false;

   call_chime( );

   if( notify_is_on( ) && !chat_in_front( ) )
      send_notification( { title: text, body: "Open the chat to join.", tag: room, room: room } );
}

// NOTE: The card gone once its call has ended, or another call is joined, made or ringing here - one call at a time.
function group_call_invite_check( )
{
   var invite = document.getElementById( "call_invite" );

   // NOTE: Not a direct call ringing on it - "call_ring_card( )" keeps that.
   if( ( invite === null ) || invite.hidden || ( invite.dataset.kind === "ringing" ) )
      return;

   var going = g_group_calls[ invite.dataset.room ] || null;

   if( ( going === null ) || ( going.id !== invite.dataset.call ) || ( g_call !== null ) || ( g_group_call !== null )
    || ( call_elsewhere( ) !== null ) )
      invite.hidden = true;
}

// NOTE: A direct call ringing on the card ("call_ring_card( )") declined, as from its panel; a room's call left as it was.
function do_dismiss_call_invite( )
{
   var invite = document.getElementById( "call_invite" );
   var ringing = ( invite.dataset.kind === "ringing" );

   if( call_invite_settling( invite ) )
      return;

   invite.dataset.kind = "";
   invite.hidden = true;

   if( ringing && ( g_call !== null ) && ( g_call.state === "ringing" ) )
      do_decline_call( );
}

// NOTE: Its room opened, and its call joined with the microphone - the camera then offered, as from the call menu's voice. A direct
// call ringing on the card answered, as from its panel - which opens its conversation ("do_accept_call( )").
function do_join_call_invite( )
{
   var invite = document.getElementById( "call_invite" );
   var room = invite.dataset.room;
   var ringing = ( invite.dataset.kind === "ringing" );

   if( call_invite_settling( invite ) )
      return;

   invite.dataset.kind = "";
   invite.hidden = true;

   if( ringing )
   {
      if( ( g_call !== null ) && ( g_call.state === "ringing" ) )
         do_answer_call( false );

      return;
   }

   // NOTE: Before its tab is opened - the call there would be lost to this one.
   if( call_elsewhere_said( ) )
      return;

   if( !g_group_calls.hasOwnProperty( room ) )
   {
      show_passing_alert( "That call has ended.", "is-info" );

      return;
   }

   if( call_tab_wanted( false ) && call_tab_start( { room: room, group: true, video: false, join: true } ) )
      return;

   if( room !== g_room )
      select_room( room, "" );

   do_group_call( { video: false } );
}

// ---- Looking for calls

// NOTE: Of "messages" read from "room", its group call messages opened with its room key, oldest first.
async function group_call_opened( room, messages )
{
   var key = chat_room_key( room );
   var sealer = ciyam_module_named( "secure_message" );
   var opened = [ ];

   if( key === "" )
      return opened;

   for( var i = 0; i < messages.length; i++ )
   {
      var message = messages[ i ];

      if( ( message.kind !== c_kind_chat ) || ( message_prefix( message.text ) !== "X" ) )
         continue;

      var plain = null;

      try
      {
         plain = await sealer.open( key, message.text );
      }
      catch( e )
      {
         plain = null;
      }

      if( ( plain !== null ) && is_group_call_message( plain ) )
         opened.push( { sender: message.sender, text: plain, unique: message.unique } );
   }

   return opened;
}

// NOTE: From the poll - each encrypted room whose counts have changed read for its call, quietly ("call_read_recent( )": its read
// point not moved): the first time as far back as a call counts as going, and after that from just before the last look, the call
// already known carried over. One begun too long ago and never ended is let go.
async function group_call_watch( )
{
   // NOTE: Whether the node has group calls asked again when due - from here too, so one answer not understood isn't the last.
   if( !g_signing_out && ( g_room !== "" ) && group_call_room_ok( g_room ) )
      group_call_check_setting( );

   if( g_group_call_looking || g_signing_out || ( g_group_calls_set_up === false ) )
      return;

   g_group_call_looking = true;

   try
   {
      var changed = false;
      var rooms = g_rooms.slice( );

      for( var room in g_group_calls )
      {
         if( g_group_calls.hasOwnProperty( room ) && ( group_call_going( [ group_call_as_opened( g_group_calls[ room ] ) ], call_now( ) ) === null ) )
         {
            delete g_group_calls[ room ];

            changed = true;
         }
      }

      for( var i = 0; i < rooms.length; i++ )
      {
         var entry = rooms[ i ];

         if( !group_call_room_ok( entry.room ) )
            continue;

         var seen = entry.total + "/" + entry.unread;

         if( g_group_call_seen[ entry.room ] === seen )
            continue;

         var now = call_now( );

         if( !g_group_call_seen.hasOwnProperty( entry.room ) && ( entry.total === 0 ) )
         {
            g_group_call_seen[ entry.room ] = seen;
            g_group_call_looked[ entry.room ] = now;

            continue;
         }

         var since = g_group_call_looked.hasOwnProperty( entry.room ) ? ( g_group_call_looked[ entry.room ] - 30 ) : ( now - c_group_call_stale_seconds );
         var messages = await call_read_recent( entry.room, since );

         if( g_signing_out )
            return;

         // NOTE: Taken as seen only once read - one that could not be read is looked at again.
         if( messages === null )
            continue;

         var opened = await group_call_opened( entry.room, messages );

         if( g_signing_out )
            return;

         var was = g_group_calls[ entry.room ] || null;
         var going = group_call_going( ( ( was !== null ) ? [ group_call_as_opened( was ) ] : [ ] ).concat( opened ), now );
         var looked = g_group_call_looked.hasOwnProperty( entry.room );

         g_group_call_seen[ entry.room ] = seen;
         g_group_call_looked[ entry.room ] = now;

         if( JSON.stringify( going ) !== JSON.stringify( was ) )
         {
            if( going !== null )
               g_group_calls[ entry.room ] = going;
            else
               delete g_group_calls[ entry.room ];

            changed = true;

            if( group_call_announce( was, going, looked, ciyam.username,
             ( g_call !== null ) || ( g_group_call !== null ) || ( call_elsewhere( ) !== null ) ) )
               group_call_tell( entry.room, going );
         }
      }

      if( changed )
      {
         render_rooms( true );
         group_call_show_button( );
      }
   }
   finally
   {
      g_group_call_looking = false;
   }
}

// NOTE: A call already known, as the message that began it - so what is read next is taken on from it.
function group_call_as_opened( going )
{
   return { sender: going.from, text: group_call_message( going.id, going.at, going.from, "start" ), unique: "" };
}

// ---- Joining and leaving

function group_call_load( )
{
   if( g_group_call_loading === null )
   {
      g_group_call_loading = new Promise( function( resolve, reject )
      {
         if( typeof LivekitClient !== "undefined" )
         {
            resolve( );

            return;
         }

         var script = document.createElement( "script" );

         script.src = c_group_call_library;
         script.onload = function( ) { resolve( ); };
         script.onerror = function( )
         {
            g_group_call_loading = null;

            reject( group_call_problem( "The call's library didn't load - check the connection and try again." ) );
         };

         document.head.appendChild( script );
      } );
   }

   return g_group_call_loading;
}

// NOTE: What went wrong, said as it is - anything else thrown (LiveKit's own) is said plainly ("do_group_call( )").
function group_call_problem( text )
{
   var problem = new Error( text );

   problem.said = true;

   return problem;
}

// NOTE: The node's token for the room's call - { url, token, room }, "none" with no LiveKit, null if refused or not answered.
async function group_call_token( room )
{
   var text = null;

   await serialised( function( )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/call?options=room=" + room + "&access=" + ciyam.access + "&device=" + ciyam.device
       + "&format=text&session=" + ciyam.sessid, "GET", function( r ) { text = String( r || "" ); } );
   } );

   return parse_call_token( text );
}

// NOTE: The call's media key - HKDF-SHA256 of the room key, for this room's calls alone ("group_call_key_info( )"). A new room key
// makes a new media key, so someone given the old one only can't follow a call begun after it changed.
async function group_call_media_key( room )
{
   var key = chat_room_key( room );
   var bytes = /^([0-9a-f]{2})+$/i.test( key ) ? new Uint8Array( key.match( /../g ).map( function( pair ) { return parseInt( pair, 16 ); } ) )
    : new TextEncoder( ).encode( key );
   var base = await crypto.subtle.importKey( "raw", bytes, "HKDF", false, [ "deriveBits" ] );

   var info = new TextEncoder( ).encode( group_call_key_info( room ) );

   return crypto.subtle.deriveBits( { name: "HKDF", hash: "SHA-256", salt: new Uint8Array( 0 ), info: info }, base, 256 );
}

// NOTE: A call begun or ended, said in its room, sealed with the room key - false if it could not be.
async function group_call_say( room, id, kind )
{
   var key = chat_room_key( room );

   if( ( key === "" ) || g_signing_out )
      return false;

   var sealed = await ciyam_module_named( "secure_message" ).seal( key, group_call_message( id, call_now( ), ciyam.username, kind ) );
   var taken = false;

   if( g_signing_out )
      return false;

   await serialised( function( )
   {
      return ciyam.create_message( room, "text=" + sealed, function( response ) { taken = !is_error_response( response ); } );
   } );

   return taken;
}

// NOTE: Joining the open room's call - or beginning one, said in the room once connected if nobody else is there. "how" from the call
// menu ("do_call_menu( )") - { video }: with the camera, or the microphone alone, the camera then offered to turn on ("Camera on").
async function do_group_call( how )
{
   var room = g_room;
   var video = !how || ( how.video !== false );

   if( ( g_group_call !== null ) || ( g_call !== null ) || !group_call_room_ok( room ) || call_elsewhere_said( ) )
      return;

   var going = g_group_calls[ room ] || null;

   if( ( going === null ) && !group_call_may_start( room ) )
      return;

   var call = { room: room, id: ( going !== null ) ? going.id : call_new_id( ), lk: null, worker: null, connected: false, started: 0, timer: null,
    video: video, others: 0, url: "", connecting: false, encrypted: { }, undecrypted: { }, pinned: "", speaking: "", speaking_at: 0, speaking_timer: null, focus: "" };

   g_group_call = call;

   group_call_show_button( );
   group_call_show( "Joining the call…" );

   try
   {
      var token = await group_call_token( room );

      if( token === "none" )
      {
         g_group_calls_set_up = false;
         g_group_calls_asked = Date.now( );

         throw group_call_problem( "Group calls aren't set up on this node - an admin adds LiveKit's address, key and secret." );
      }

      if( token === null )
         throw group_call_problem( "The node didn't let you into the call - try again." );

      call.url = token.url;

      await group_call_load( );

      var key = await group_call_media_key( room );

      if( g_group_call !== call )
         return;

      var lk_client = LivekitClient;

      // NOTE: Never joined unencrypted - a browser that can't encrypt each frame says so rather than being told to check the connection.
      if( !lk_client.isE2EESupported( ) )
         throw group_call_problem( "This browser can't encrypt a call - try another one to join." );

      var provider = new lk_client.ExternalE2EEKeyProvider( );

      // NOTE: Its own worker, stopped as the call ends ("group_call_end_local( )").
      call.worker = new Worker( c_group_call_worker );

      // NOTE: Each person gets only the layers they show (simulcast, dynacast, adaptive stream), and video starts at 360p - a home
      // connection's upload carries everyone's.
      call.lk = new lk_client.Room( { adaptiveStream: true, dynacast: true, videoCaptureDefaults: { resolution: lk_client.VideoPresets.h360.resolution },
       publishDefaults: { simulcast: true }, encryption: { keyProvider: provider, worker: call.worker } } );

      group_call_listen( call );

      await provider.setKey( key );
      await call.lk.setE2EEEnabled( true );

      call.connecting = true;

      await call.lk.connect( token.url, token.token );

      call.connecting = false;

      if( g_group_call !== call )
      {
         call.lk.disconnect( );

         return;
      }

      call.connected = true;
      call.encrypted[ call.lk.localParticipant.identity ] = call.lk.isE2EEEnabled;
      call.started = Date.now( );
      call.timer = window.setInterval( group_call_show_time, 1000 );

      // NOTE: The camera and microphone if there are both, else the microphone alone, else just watching and listening - said so.
      try
      {
         if( video )
            await call_camera_start( function( ) { return call.lk.localParticipant.enableCameraAndMicrophone( ); },
             function( ) { return g_group_call === call; } );
         else
            await call.lk.localParticipant.setMicrophoneEnabled( true );
      }
      catch( e )
      {
         // NOTE: Left meanwhile - nothing asked for again (found by review, 2026-12-29).
         if( g_group_call !== call )
            return;

         var said = "In the call without your microphone - the browser didn't allow it.";

         if( video )
         {
            said = call_no_camera_text( String( e && e.name ) );

            try
            {
               await call.lk.localParticipant.setMicrophoneEnabled( true );
            }
            catch( e2 )
            {
               said = "In the call without your camera and microphone - the browser didn't allow them.";
            }
         }

         if( g_group_call === call )
            show_alert( said, "is-info" );
      }

      if( g_group_call !== call )
         return;

      group_call_draw( );

      // NOTE: Begun - or one said to be going found empty, left without its end (a connection lost, or the last unable to post it):
      // begun again, so it is said to be going from now and ended as this person leaves.
      if( ( call.lk.remoteParticipants.size === 0 ) && group_call_may_start( room ) )
      {
         g_group_calls[ room ] = { id: call.id, from: ciyam.username, at: call_now( ) };

         render_rooms( true );

         await group_call_say( room, call.id, "start" );
      }
   }
   catch( e )
   {
      // NOTE: LiveKit's failure to connect said with its server and port, and whether it was reached ("group_call_failed_text( )");
      // anything else, here in the browser (the key, the worker, the encryption, after connecting), names no server.
      if( g_group_call === call )
         group_call_end_local( ( e && e.said ) ? e.message : group_call_failed_text( call.url, call.connecting
          ? group_call_failure_kind( e && e.message ) : "other" ) );
   }
}

// NOTE: Whether what "participant" sends as "publication" is to be heard or seen (found by review, 2026-12-29) - only if it is encrypted, as LiveKit plays
// what is said not to be as it is, so one without the room's key, or the call server, could have been heard in the call.
function group_call_sealed( call, participant, publication )
{
   return !!publication && ( publication.isEncrypted === true ) && ( call.encrypted[ participant.identity ] === true );
}

// NOTE: Everyone's sound played, or let go, as each is encrypted or not - said of them just before or after their sound comes.
function group_call_sounds( call )
{
   var place = document.getElementById( "group_call_audio" );

   call.lk.remoteParticipants.forEach( function( participant )
   {
      participant.trackPublications.forEach( function( publication )
      {
         var track = publication.track;

         if( !track || ( track.kind !== "audio" ) )
            return;

         if( !group_call_sealed( call, participant, publication ) )
            track.detach( ).forEach( function( element ) { element.remove( ); } );
         else if( track.attachedElements.length === 0 )
            place.appendChild( track.attach( ) );
      } );
   } );
}

function group_call_listen( call )
{
   var lk_client = LivekitClient;
   var events = lk_client.RoomEvent;
   var redraw = function( ) { if( g_group_call === call ) group_call_draw( ); };

   call.lk.on( events.ParticipantEncryptionStatusChanged, function( enabled, participant )
   {
      call.encrypted[ participant ? participant.identity : call.lk.localParticipant.identity ] = enabled;

      // NOTE: Decrypting again - what failed before ("EncryptionError") no longer said.
      if( enabled && participant )
         delete call.undecrypted[ participant.identity ];

      if( g_group_call === call )
         group_call_sounds( call );

      redraw( );
   } );

   call.lk.on( events.TrackSubscribed, function( )
   {
      if( g_group_call === call )
         group_call_sounds( call );

      redraw( );
   } );

   call.lk.on( events.TrackUnsubscribed, function( track )
   {
      if( track.kind === "audio" )
         track.detach( ).forEach( function( element ) { element.remove( ); } );

      redraw( );
   } );

   [ events.ParticipantConnected, events.ParticipantDisconnected, events.TrackMuted, events.TrackUnmuted, events.LocalTrackPublished,
    events.LocalTrackUnpublished, events.TrackPublished, events.TrackUnpublished ].forEach( function( event ) { call.lk.on( event, redraw ); } );

   call.lk.on( events.ActiveSpeakersChanged, function( ) { group_call_speaking( call ); } );

   // NOTE: Why a video may stay black, said rather than left (2026-12-06: phones showed others' tiles black) - the browser refusing to
   // play until tapped, the call server pausing a video for a slow connection, or someone's frames not decrypting.
   [ events.VideoPlaybackStatusChanged, events.AudioPlaybackStatusChanged, events.TrackStreamStateChanged ].forEach( function( event )
   {
      call.lk.on( event, redraw );
   } );

   // NOTE: Said until their video draws a frame again - errors come and go as someone joins or a key changes, so a mark kept for good
   // could say it of a video that plays (found by review). Where frames can't be watched, it goes after a few seconds.
   call.lk.on( events.EncryptionError, function( error, participant )
   {
      if( !participant || ( participant === call.lk.localParticipant ) )
         return;

      var identity = participant.identity;
      var tile = Array.from( document.getElementById( "group_call_tiles" ).children ).filter( function( t ) { return t.dataset.identity === identity; } )[ 0 ];
      var video = tile ? tile.querySelector( "video" ) : null;
      var clear = function( ) { delete call.undecrypted[ identity ]; redraw( ); };

      if( !call.undecrypted[ identity ] )
      {
         if( video && video.requestVideoFrameCallback )
            video.requestVideoFrameCallback( clear );
         else
            window.setTimeout( clear, c_group_call_undecrypted_ms );
      }

      call.undecrypted[ identity ] = true;

      redraw( );
   } );

   // NOTE: LiveKit keeps a call through a change of network itself - this is once it has given up. Its end said if nobody else was
   // left (the node may still be reached when LiveKit is not).
   call.lk.on( events.Disconnected, function( )
   {
      if( ( g_group_call === call ) && call.connected )
      {
         var last = ( call.others === 0 );

         group_call_end_local( group_call_failed_text( call.url, "lost" ) );

         if( last )
            group_call_said_end( call );
      }
   } );
}

// NOTE: A browser that won't play the call by itself - this tap is what it waits for (LiveKit's "startVideo( )" and "startAudio( )"
// must be called from it).
async function do_play_group_call( )
{
   var call = g_group_call;

   if( ( call === null ) || ( call.lk === null ) )
      return;

   try
   {
      await Promise.all( [ call.lk.startVideo( ), call.lk.startAudio( ) ] );
   }
   catch( e )
   {
      // NOTE: Still refused - the button stays, to try again.
   }

   group_call_draw( );
}

// NOTE: Leaving - and, the last to go, saying the call has ended.
async function do_leave_group_call( )
{
   var call = g_group_call;

   // NOTE: Close, under what went wrong ("group_call_end_local( )").
   if( call === null )
   {
      document.getElementById( "group_call_panel" ).hidden = true;

      return;
   }

   var last = call.connected && ( call.lk !== null ) && ( call.lk.remoteParticipants.size === 0 );

   group_call_end_local( "" );

   if( last )
   {
      g_call_tab_saying = group_call_said_end( call ).catch( function( ) { } );

      await g_call_tab_saying;
   }
}

// NOTE: The call's end said in its room, by the last to leave - and no longer shown as going here.
async function group_call_said_end( call )
{
   delete g_group_calls[ call.room ];

   render_rooms( true );
   group_call_show_button( );

   await group_call_say( call.room, call.id, "end" );
}

function group_call_end_local( said )
{
   var call = g_group_call;

   g_group_call = null;

   call_devices_forget( );

   if( call !== null )
   {
      if( call.timer !== null )
         window.clearInterval( call.timer );

      if( call.speaking_timer !== null )
         window.clearTimeout( call.speaking_timer );

      if( call.lk !== null )
         call.lk.disconnect( );

      if( call.worker !== null )
         call.worker.terminate( );
   }

   document.getElementById( "group_call_tiles" ).replaceChildren( );
   document.getElementById( "group_call_audio" ).replaceChildren( );

   call_sharing_draw( "group_call_sharing", null );

   // NOTE: Out of full screen as it ends - what went wrong said in the panel, back in its place.
   if( call_is_full( document.getElementById( "group_call_panel" ) ) )
      call_leave_full_screen( );
   document.getElementById( "group_call_time" ).textContent = "";

   // NOTE: What went wrong said in the panel, under the button that asked for the call, until closed (2026-11-30: in the bar at the
   // top of the page it went unseen).
   var status = document.getElementById( "group_call_status" );

   status.textContent = said || "";
   status.classList.toggle( "is-problem", !!said );

   document.getElementById( "group_call_panel" ).dataset.room = ( call !== null ) ? call.room : "";

   call_button_word( document.getElementById( "group_call_leave" ), said ? "Close" : "Leave" );
   document.getElementById( "group_call_panel" ).hidden = !said || call_tab_is_own( );

   // NOTE: In the call's own tab, in place of the call.
   if( said && call_tab_is_own( ) )
      call_say( said );
   // NOTE: The panel isn't seen from another room, or an app over the chat - said over the page as well.
   else if( said && ( call !== null ) && ( ( g_call_over !== null ) || ( call.room !== g_room ) ) )
      show_alert( said, "is-error" );

   group_call_controls( );
   call_box_show( );
   group_call_show_button( );
   call_show_button( );

   if( call !== null )
      call_tab_ended( said, false );
}

// NOTE: Signing out - the call left here, nothing sent (the sign out's own request goes alone); and what was found forgotten.
function group_call_sign_out( )
{
   group_call_end_local( "" );

   g_group_calls = { };
   g_group_calls_set_up = null;
   g_group_calls_asked = 0;
   g_group_call_seen = { };
   g_group_call_looked = { };

   group_call_invite_check( );
}

async function do_mute_group_call( )
{
   var call = g_group_call;

   if( ( call === null ) || !call.connected )
      return;

   try
   {
      await call.lk.localParticipant.setMicrophoneEnabled( !call.lk.localParticipant.isMicrophoneEnabled );
   }
   catch( e )
   {
      show_alert( "The microphone couldn't be changed - the browser may not allow it.", "is-info" );
   }

   group_call_draw( );
}

// NOTE: Your screen shared, or no longer - not while someone else's is ("call_share( )").
async function do_share_group_call( )
{
   var call = g_group_call;

   if( ( call === null ) || !call.connected )
      return;

   var local = call.lk.localParticipant;
   var other = call_screen_of( Array.from( call.lk.remoteParticipants.values( ) ) );

   if( !local.isScreenShareEnabled && ( other !== null ) )
   {
      show_alert( ( other.name || other.identity ) + " is sharing their screen - one at a time.", "is-info" );

      return;
   }

   await call_share( local, !local.isScreenShareEnabled );

   group_call_draw( );
}

async function do_camera_group_call( )
{
   var call = g_group_call;

   if( ( call === null ) || !call.connected )
      return;

   try
   {
      await call.lk.localParticipant.setCameraEnabled( !call.lk.localParticipant.isCameraEnabled );
   }
   catch( e )
   {
      show_alert( "The camera couldn't be changed - the browser may not allow it.", "is-info" );
   }

   group_call_draw( );
}

// ---- The panel

function group_call_show( status )
{
   document.getElementById( "group_call_panel" ).hidden = false;
   document.getElementById( "group_call_status" ).textContent = status;
   document.getElementById( "group_call_status" ).classList.remove( "is-problem" );
   call_button_word( document.getElementById( "group_call_leave" ), "Leave" );

   call_box_show( );
   group_call_controls( );

   var fold = document.getElementById( "group_call_tech" );

   fold.open = false;
   fold.hidden = true;
   fold.ontoggle = group_call_facts_draw;
}

function group_call_controls( )
{
   var call = g_group_call;
   var local = ( ( call !== null ) && call.connected ) ? call.lk.localParticipant : null;
   var mute = document.getElementById( "group_call_mute" );
   var camera = document.getElementById( "group_call_camera" );
   var muted = ( local !== null ) && !local.isMicrophoneEnabled;
   var dark = ( local !== null ) && !local.isCameraEnabled;

   mute.hidden = camera.hidden = document.getElementById( "group_call_full" ).hidden = ( local === null );

   call_float_button( "group_call_float", local !== null );

   var share = document.getElementById( "group_call_share" );
   var sharing = ( local !== null ) && local.isScreenShareEnabled;

   share.hidden = ( local === null ) || !call_can_share( );
   share.setAttribute( "aria-pressed", sharing ? "true" : "false" );
   call_button_word( share, sharing ? "Stop sharing" : "Share screen" );

   document.getElementById( "group_call_more" ).hidden = ( local === null );

   if( local === null )
      document.getElementById( "group_call_layout" ).hidden = true;

   mute.setAttribute( "aria-pressed", muted ? "true" : "false" );
   call_button_word( mute, muted ? "Unmute" : "Mute" );

   // NOTE: Said once the microphone is there and muted - not while it is still being set up as the call begins.
   document.getElementById( "group_call_you_muted" ).hidden = !call_mic_muted( local );
   camera.setAttribute( "aria-pressed", dark ? "true" : "false" );
   call_button_word( camera, dark ? "Camera on" : "Camera off" );

   var play = document.getElementById( "group_call_play" );
   var asks = ( local !== null ) ? group_call_play_text( call.lk.canPlaybackVideo, call.lk.canPlaybackAudio ) : "";

   play.textContent = asks;
   play.hidden = ( asks === "" );
}

// NOTE: Grid or speaker view - kept for the device; back to the grid unpins whoever was pinned.
function group_call_layout( )
{
   try
   {
      return ( localStorage.getItem( c_group_call_layout_key ) === "speaker" ) ? "speaker" : "grid";
   }
   catch( e )
   {
      return "grid";
   }
}

function do_group_call_layout( )
{
   var speaker = ( document.getElementById( "group_call_tiles" ).dataset.layout !== "speaker" );

   try
   {
      if( speaker )
         localStorage.setItem( c_group_call_layout_key, "speaker" );
      else
         localStorage.removeItem( c_group_call_layout_key );
   }
   catch( e )
   {
   }

   if( !speaker && ( g_group_call !== null ) )
      g_group_call.pinned = "";

   group_call_draw( );
}

// NOTE: A tile clicked pins that person large (speaker view, whoever is talking); clicked again, unpinned. Not your own.
function group_call_pin( identity )
{
   var call = g_group_call;

   if( ( call === null ) || !call.connected || ( identity === call.lk.localParticipant.identity ) )
      return;

   call.pinned = ( call.pinned === identity ) ? "" : identity;

   group_call_draw( );
}

// NOTE: The one speaking - the first of the others LiveKit says is - taken as the one large in speaker view, but not within
// "c_group_call_speaker_hold_ms" of the last change; looked at again then, in case they still are.
function group_call_speaking( call )
{
   if( ( g_group_call !== call ) || !call.connected )
      return;

   var me = call.lk.localParticipant.identity;
   var first = ( call.lk.activeSpeakers || [ ] ).filter( function( participant ) { return participant.identity !== me; } )[ 0 ];
   var speaking = first ? first.identity : "";

   if( ( speaking !== "" ) && ( speaking !== call.speaking ) )
   {
      var wait = c_group_call_speaker_hold_ms - ( Date.now( ) - call.speaking_at );

      if( wait > 0 )
      {
         if( call.speaking_timer === null )
            call.speaking_timer = window.setTimeout( function( ) { call.speaking_timer = null; group_call_speaking( call ); }, wait );
      }
      else
      {
         call.speaking = speaking;
         call.speaking_at = Date.now( );
      }
   }

   group_call_draw( );
}

// NOTE: A tile for each person in the call - their video, or their name alone with none - with whether what comes from them is
// encrypted (LiveKit says so of each; one it adds itself, or one with the wrong key, is not). The speaker outlined.
//
// NOTE: Laid out (2026-12-01) as a grid sized to fill ("call_grid( )"), or in speaker view the one pinned or speaking large and the
// rest in rows under them ("call_focus( )") - your own among them there, and in the grid's corner once anyone else is there. Placed by
// "order", never by moving a tile, as a video taken out of the page stops.
function group_call_draw( )
{
   var call = g_group_call;

   if( ( call === null ) || !call.connected )
      return;

   var lk_client = LivekitClient;
   var me = call.lk.localParticipant;
   var people = [ me ].concat( Array.from( call.lk.remoteParticipants.values( ) ) );
   var tiles = document.getElementById( "group_call_tiles" );
   var kept = { };
   var named = [ ];

   people.forEach( function( participant )
   {
      kept[ participant.identity ] = true;

      var tile = group_call_tile( tiles, participant.identity );
      var encrypted = ( call.encrypted[ participant.identity ] === true );
      var state = tile.querySelector( ".chat-group-call-state" );
      var camera = participant.getTrackPublication( lk_client.Track.Source.Camera );
      var seen = ( participant === me ) || group_call_sealed( call, participant, camera );
      var track = ( camera && camera.track && !camera.isMuted && seen ) ? camera.track : null;
      var video = tile.querySelector( "video" );

      set_text( tile.querySelector( ".chat-group-call-name" ), ( participant.name || participant.identity ) + ( ( participant === me ) ? " (you)" : "" ) );
      set_text( state, encrypted ? "Encrypted" : "Not encrypted" );

      state.classList.toggle( "is-open", !encrypted );

      tile.querySelector( ".chat-group-call-muted" ).hidden = !call_mic_muted( participant );

      // NOTE: Their camera off - their picture or initial in a circle (2026-12-04).
      if( track === null )
      {
         call_avatar_fill( tile.querySelector( ".chat-group-call-avatar" ), call_participant_user( participant ) );

         named.push( call_participant_user( participant ) );
      }

      if( ( track !== null ) && ( video.dataset.track !== String( track.sid || "" ) ) )
      {
         track.attach( video );

         video.dataset.track = String( track.sid || "" );
      }

      video.dataset.stream = ( track !== null ) ? String( track.streamState || "" ) : "";

      group_call_play( ( track !== null ) ? video : null );

      var note = tile.querySelector( ".chat-group-call-note" );
      var said = ( ( track === null ) || ( participant === me ) ) ? ""
       : group_call_tile_note( track.streamState === lk_client.Track.StreamState.Paused, !!call.undecrypted[ participant.identity ] );

      set_text( note, said );

      note.hidden = ( said === "" );

      tile.classList.toggle( "has-video", track !== null );
      tile.classList.toggle( "is-speaking", !!participant.isSpeaking );
   } );

   // NOTE: A screen shared (2026-12-01) - a tile of its own, "<name>'s screen", shown whole; large unless someone is pinned. Your own
   // isn't a tile - it's shown you small, in the stage's corner ("call_sharing_draw( )", 2026-12-03).
   var screen = call_screen_of( Array.from( call.lk.remoteParticipants.values( ) ).filter( function( participant )
   {
      return group_call_sealed( call, participant, participant.getTrackPublication( lk_client.Track.Source.ScreenShare ) );
   } ) );
   var screen_key = ( screen !== null ) ? screen.identity + "#screen" : "";

   if( screen !== null )
   {
      kept[ screen_key ] = true;

      var shown = group_call_tile( tiles, screen_key );
      var shared = screen.getTrackPublication( lk_client.Track.Source.ScreenShare ).track;
      var shown_video = shown.querySelector( "video" );
      var shown_state = shown.querySelector( ".chat-group-call-state" );
      var shown_encrypted = ( call.encrypted[ screen.identity ] === true );

      shown.classList.add( "is-screen", "has-video" );

      set_text( shown.querySelector( ".chat-group-call-name" ), ( screen.name || screen.identity ) + "'s screen" );
      set_text( shown_state, shown_encrypted ? "Encrypted" : "Not encrypted" );

      shown_state.classList.toggle( "is-open", !shown_encrypted );

      if( shown_video.dataset.track !== String( shared.sid || "" ) )
      {
         shared.attach( shown_video );

         shown_video.dataset.track = String( shared.sid || "" );
      }

      shown_video.dataset.stream = String( shared.streamState || "" );

      group_call_play( shown_video );
   }

   Array.from( tiles.children ).forEach( function( tile )
   {
      if( !kept[ tile.dataset.identity ] )
         tile.remove( );
   } );

   // NOTE: Kept for a lost connection, when LiveKit may have let its list go ("group_call_listen( )").
   call.others = people.length - 1;

   var others = ( ( screen !== null ) ? [ screen_key ] : [ ] ).concat( people.slice( 1 ).map( function( participant ) { return participant.identity; } ) );

   if( others.indexOf( call.pinned ) < 0 )
      call.pinned = "";

   var layout = ( ( call.pinned !== "" ) || ( screen !== null ) ) ? "speaker" : ( others.length >= 2 ) ? group_call_layout( ) : "grid";
   var focus = ( layout === "speaker" ) ? call_focus( others, call.pinned, ( screen !== null ) ? screen_key : call.speaking, call.focus ) : "";
   var grid = call_grid( Math.max( 1, others.length ) );

   call.focus = focus;

   tiles.dataset.layout = layout;
   tiles.style.setProperty( "--call-cols", String( grid.cols ) );
   tiles.style.setProperty( "--call-rows", String( grid.rows ) );
   tiles.style.setProperty( "--strip-rows", String( call_strip_rows( others.length ) ) );

   var placed = people.map( function( participant )
   {
      return { key: participant.identity, participant: participant, name: participant.name || participant.identity };
   } );

   if( screen !== null )
      placed.push( { key: screen_key, participant: screen, name: ( screen.name || screen.identity ) + "'s screen" } );

   placed.forEach( function( entry, n )
   {
      var tile = group_call_tile( tiles, entry.key );
      var mine = ( entry.key === me.identity );
      var name = entry.name;

      tile.classList.toggle( "is-corner", mine && ( others.length > 0 ) && ( layout === "grid" ) );
      tile.classList.toggle( "is-focus", entry.key === focus );
      tile.classList.toggle( "is-pinned", entry.key === call.pinned );
      tile.style.order = ( entry.key === focus ) ? "-1" : mine ? String( placed.length ) : String( n );

      if( mine )
      {
         tile.removeAttribute( "role" );
         tile.removeAttribute( "tabindex" );
         tile.removeAttribute( "aria-pressed" );
         tile.removeAttribute( "title" );
      }
      else
      {
         tile.setAttribute( "role", "button" );
         tile.setAttribute( "tabindex", "0" );
         tile.setAttribute( "aria-pressed", ( entry.key === call.pinned ) ? "true" : "false" );
         tile.title = ( entry.key === call.pinned ) ? "Unpin " + name : "Pin " + name + " - shown large";
      }
   } );

   var switcher = document.getElementById( "group_call_layout" );

   // NOTE: Not while a screen is shared - it is shown large.
   switcher.hidden = ( screen !== null ) || ( ( others.length < 2 ) && ( call.pinned === "" ) );
   call_button_word( switcher, ( layout === "speaker" ) ? "Grid view" : "Speaker view" );

   document.getElementById( "group_call_status" ).textContent = me.isScreenShareEnabled ? "You're sharing your screen"
    : group_call_count_text( people.length );

   call_sharing_draw( "group_call_sharing", me );

   group_call_controls( );

   pictures_load( named, group_call_draw, chat_displays_send );
}

// NOTE: The tile for "identity", made if there is none - found by its data, never by a selector made from a name.
function group_call_tile( tiles, identity )
{
   var found = Array.from( tiles.children ).filter( function( tile ) { return tile.dataset.identity === identity; } );

   if( found.length > 0 )
      return found[ 0 ];

   // NOTE: Imported, not cloned - a clone of a template's content is made in the template's own document, and an iPhone played its
   // video without ever drawing it, your own camera too (2026-12-12: every tile black, the direct call's video fine).
   var tile = document.importNode( document.getElementById( "tpl_group_call_tile" ).content.firstElementChild, true );

   tile.dataset.identity = identity;

   tile.addEventListener( "click", function( ) { group_call_pin( identity ); } );
   tile.addEventListener( "keydown", function( event )
   {
      if( ( event.key === "Enter" ) || ( event.key === " " ) )
      {
         event.preventDefault( );

         group_call_pin( identity );
      }
   } );

   tiles.appendChild( tile );

   return tile;
}

function group_call_show_time( )
{
   if( ( g_group_call === null ) || ( g_group_call.started === 0 ) )
      return;

   document.getElementById( "group_call_time" ).textContent = call_elapsed_text( ( Date.now( ) - g_group_call.started ) / 1000 );

   call_tab_time_show( );

   group_call_facts_draw( );

   call_devices_tick( );
}

// NOTE: A tile's video played if the browser left it paused once attached (2026-12-08: every tile black on phones) - a phone's
// browser may refuse a play begun while the video was still out of the layout, and nothing asked again.
function group_call_play( video )
{
   if( ( video === null ) || !video.paused || !video.srcObject )
      return;

   var played = video.play( );

   if( played && played.catch )
      played.catch( function( ) { } );
}

// NOTE: Each tile's video as this browser has it, in the call's Technical details (2026-12-08) - whether the picture arrives, is
// drawn and plays, so a black tile can be told apart: nothing arriving, arriving but not drawn, or drawn and not shown. Only while
// the fold is open, each second with the call's time.
function group_call_facts_draw( )
{
   var fold = document.getElementById( "group_call_tech" );
   var facts = document.getElementById( "group_call_facts" );

   if( !fold.open )
      return;

   var lines = [ ];

   document.querySelectorAll( "#group_call_tiles .chat-group-call-tile" ).forEach( function( tile )
   {
      var video = tile.querySelector( "video" );
      var stream = video.srcObject;
      var tracks = ( stream && stream.getVideoTracks ) ? stream.getVideoTracks( ) : [ ];
      var track = ( tracks.length > 0 ) ? tracks[ 0 ] : null;
      var frames = null;

      if( video.getVideoPlaybackQuality )
         frames = video.getVideoPlaybackQuality( ).totalVideoFrames;
      else if( typeof video.webkitDecodedFrameCount === "number" )
         frames = video.webkitDecodedFrameCount;

      lines.push( group_call_video_line( {
         name: tile.querySelector( ".chat-group-call-name" ).textContent,
         video: tile.classList.contains( "has-video" ),
         width: video.videoWidth,
         height: video.videoHeight,
         frames: frames,
         playing: !video.paused,
         track: ( track !== null ) ? track.readyState + ( track.muted ? ", muted" : "" ) + ( track.enabled ? "" : ", disabled" ) : "none",
         stream: video.dataset.stream || "",
         tile: tile.clientWidth + "×" + tile.clientHeight } ) );
   } );

   while( facts.children.length > lines.length )
      facts.removeChild( facts.lastChild );

   lines.forEach( function( line, i )
   {
      var row = facts.children[ i ];

      if( !row )
      {
         row = document.createElement( "div" );
         row.dataset.techLine = "1";

         facts.appendChild( row );
      }

      set_text( row, line );
   } );
}
