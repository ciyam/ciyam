// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Desktop notifications, shared by the chat and the other apps' pages, which send them, and My account (2026-10-20) - the setting, kept
// per account on this device ("c_storage_notify_by_name" in "chat_parse.js"), what the browser allows, and turning them
// on, which has to come from a click, as only then will a browser ask. Needs "chat_parse.js", "signin.js" and the page's "ciyam".

function notify_key( )
{
   return account_storage_key( c_storage_notify_by_name, ciyam.username, ciyam.is_admin );
}

// NOTE: "on", "off", or "" - not asked yet. In the desktop app "on" until turned off (2026-12-20): the app has the permission
// already, and its alerts are much of what it is for ("signin_desktop_app( )" in "signin.js").
function notify_setting( )
{
   var unasked = ( signin_desktop_app( ) !== null ) ? "on" : "";

   try
   {
      return localStorage.getItem( notify_key( ) ) || unasked;
   }
   catch( e )
   {
      return unasked;
   }
}

function notify_store( value )
{
   try
   {
      localStorage.setItem( notify_key( ), value );
   }
   catch( e )
   {
   }
}

// NOTE: A phone or tablet - which shows no notifications from a page, and has the phone's own alerts instead.
function notify_is_mobile( )
{
   return !!( ( navigator.userAgentData && navigator.userAgentData.mobile ) || /Android|iPhone|iPad|iPod/.test( navigator.userAgent ) );
}

// NOTE: What this browser allows - "ok"; "insecure", as notifications need https (or localhost); "unsupported"; or
// "blocked", refused for this site. A phone's browser offers "Notification" but will not show one from a page - only from
// an installed app's service worker - so phones are "unsupported" rather than on and silent (found by review).
function notify_state( )
{
   if( window.isSecureContext === false )
      return "insecure";

   var mobile = notify_is_mobile( );

   if( ( typeof Notification === "undefined" ) || mobile )
      return "unsupported";

   if( Notification.permission === "denied" )
      return "blocked";

   return "ok";
}

function notify_is_on( )
{
   return ( notify_setting( ) === "on" ) && ( notify_state( ) === "ok" ) && ( Notification.permission === "granted" );
}

// NOTE: Turned on or off, from a click - asking the browser's permission the first time. What happened: "on", "off",
// "blocked" (refused), "dismissed" (the question closed unanswered), or what the browser allows ("notify_state( )").
async function notify_switch( on )
{
   if( !on )
   {
      notify_store( "off" );

      return "off";
   }

   if( notify_state( ) !== "ok" )
      return notify_state( );

   var permission = Notification.permission;

   if( permission !== "granted" )
   {
      try
      {
         permission = await Notification.requestPermission( );
      }
      catch( e )
      {
         permission = "denied";
      }
   }

   notify_store( ( permission === "granted" ) ? "on" : "off" );

   if( permission === "granted" )
      return "on";

   return ( permission === "denied" ) ? "blocked" : "dismissed";
}

// NOTE: Those still showing, closed on signing out - one clicked after would open another account's room (found by review).
var g_notify_shown = [ ];

// NOTE: One notification a room ("tag"), the newest replacing the last - alerting again if "renotify" (a call, in place of the
// "New message" its offer made). A click brings the page forward and does "open( )" - only while the account that was told is still
// the one signed in. In the desktop app the app brings its window back, which may be hidden in the tray.
// "silent" - its sound is made by the page ("chime_play( )" in "ring.js").
function notify_send( note, silent, open )
{
   var told = ciyam.username;

   try
   {
      var shown = new Notification( note.title, { body: note.body, tag: "ciyam-chat-" + note.tag, renotify: !!note.renotify,
       silent: !!silent } );

      shown.onclick = function( )
      {
         window.focus( );

         if( signin_desktop_app( ) !== null )
            signin_desktop_app( ).show( );

         if( ( ciyam.sessid !== "" ) && ( ciyam.username === told ) )
            open( );

         shown.close( );
      };

      g_notify_shown = g_notify_shown.filter( function( other ) { return other.tag !== shown.tag; } ).concat( [ shown ] );
   }
   catch( e )
   {
   }
}

function notify_close( )
{
   g_notify_shown.forEach( function( shown ) { try { shown.close( ); } catch( e ) { } } );

   g_notify_shown = [ ];
}

// ====================================================================
// New messages on the other apps' pages (2026-12-23)
// ====================================================================

// NOTE: Home and My account tell of new messages and invitations as the chat does - in the desktop app's one window the chat is not open
// while they are. The entrance is read as Home reads it, in turn with the page's own requests ("request( )"; the console has none, so
// doesn't) - only while notifications are on, or for the desktop app's tray, which counts without them, and not while the chat is open in
// another tab, which tells of them itself - by the mark it leaves ("notify_chat_mark( )"), as that tab may have signed in by itself and be
// on another session.
const c_notify_watch_ms = 5000;

// NOTE: How long after a call rang its conversation's new messages are taken as the call's own.
const c_notify_ring_ms = 15000;

const c_notify_entrance = "0000000";
const c_notify_admin_room = "0000001";

var g_notify_watch = null;
var g_notify_looking = false;

// NOTE: What was there at the last look - for one session, and only while looking.
var g_notify_last = null;

function notify_chat_key( )
{
   return account_storage_key( c_storage_chat_open_by_name, ciyam.username, ciyam.is_admin );
}

// NOTE: The chat's, with each read of the rooms - and taken back as it is left or signed out of ("open" false), by then with nobody signed in.
var g_notify_marked = "";

function notify_chat_mark( open )
{
   try
   {
      if( open )
      {
         g_notify_marked = notify_chat_key( );

         localStorage.setItem( g_notify_marked, String( Date.now( ) ) );
      }
      else if( g_notify_marked !== "" )
      {
         localStorage.removeItem( g_notify_marked );

         g_notify_marked = "";
      }
   }
   catch( e )
   {
   }
}

function notify_chat_open( )
{
   try
   {
      return chat_mark_fresh( localStorage.getItem( notify_chat_key( ) ), Date.now( ) );
   }
   catch( e )
   {
      return false;
   }
}

function notify_watch( )
{
   if( ( g_notify_watch !== null ) || ( typeof request !== "function" ) )
      return;

   g_notify_watch = window.setInterval( notify_look, c_notify_watch_ms );

   // NOTE: A page gone can't open anything - what it showed goes with it.
   window.addEventListener( "pagehide", notify_close );

   notify_look( );
}

// NOTE: As a sign out begins - no look goes on past it, nor asks anything more for a session going. Signing in watches again.
function notify_unwatch( )
{
   if( g_notify_watch !== null )
      window.clearInterval( g_notify_watch );

   g_notify_watch = null;
   g_notify_last = null;

   notify_close( );
}

// NOTE: Whether a look begun for "session" is to stop - signed out of, or being so.
function notify_ended( session )
{
   return ( g_notify_watch === null ) || ( ciyam.sessid !== session );
}

// NOTE: Display names asked in turn with the page's own requests ("displays_load( )").
function notify_displays_send( url )
{
   return request( function( done )
   {
      g_request_quiet = true;

      var pending = ciyam.fetch( url, "GET", done );

      g_request_quiet = false;

      return pending;
   } );
}

// NOTE: Those no other page here has told of, marked as told ("notes_untold( )").
function notify_untold( notes, totals )
{
   var key = account_storage_key( c_storage_notify_told_by_name, ciyam.username, ciyam.is_admin );

   try
   {
      var due = notes_untold( JSON.parse( localStorage.getItem( key ) || "{}" ), notes, totals, Date.now( ) );

      localStorage.setItem( key, JSON.stringify( due.told ) );

      return due.notes;
   }
   catch( e )
   {
      return notes;
   }
}

function notify_read( room, options )
{
   return request( function( done )
   {
      // NOTE: Left out of the console's log, as the chat's polling is.
      g_request_quiet = true;

      var pending = ciyam.fetch_messages( room, options, done );

      g_request_quiet = false;

      return pending;
   } ).then( parse_fetch_response );
}

async function notify_look( )
{
   if( ciyam.sessid === "" )
      notify_close( );

   // NOTE: The chat open in another of the desktop app's windows counts for its tray - this page no longer. One over the chat is in the chat's
   // own window, so says nothing for it.
   if( ( ciyam.sessid !== "" ) && notify_chat_open( ) && ( typeof window.ciyam_app === "object" ) )
      apps_desktop_unread( 0 );

   if( ( ciyam.sessid === "" ) || ( !notify_is_on( ) && !apps_desktop_counts( ) ) || notify_chat_open( ) )
      g_notify_last = null;
   else if( !g_notify_looking )
   {
      g_notify_looking = true;

      try
      {
         await notify_look_now( ciyam.sessid );
      }
      catch( e )
      {
      }
      finally
      {
         g_notify_looking = false;
      }
   }
}

async function notify_look_now( session )
{
   var last = ( ( g_notify_last !== null ) && ( g_notify_last.session === session ) ) ? g_notify_last
    : { session: session, seen: null, count: -1, total: -1, messages: [ ] };

   var entrance = await notify_read( c_notify_entrance, "" );

   if( notify_ended( session ) || ( entrance.error !== "" ) )
      return;

   var rooms = derive_room_list( entrance.rooms );
   var admin_room = rooms.filter( function( entry ) { return entry.room === c_notify_admin_room; } )[ 0 ];

   // NOTE: Invitations come in the Admin room - read whole when its total has changed, as Home does. Admin is sent none.
   if( !ciyam.is_admin && admin_room && ( admin_room.total !== last.total ) )
   {
      var read = await notify_read( c_notify_admin_room, "from=0" );

      if( notify_ended( session ) || ( read.error !== "" ) )
         return;

      last.messages = read.messages;
      last.total = admin_room.total;
   }

   var invitations = ciyam.is_admin ? [ ] : pending_invitations( last.messages, rooms, ciyam.username );

   // NOTE: The page draws them too, where it asked for the same names meanwhile ("on_new_displays( )").
   await displays_load( notify_people( rooms, invitations, ciyam.username ), function( )
   {
      if( typeof on_new_displays === "function" )
         on_new_displays( );
   }, notify_displays_send );

   if( notify_ended( session ) )
      return;

   var due = notifications_due( last.seen, visible_rooms( rooms, ciyam.is_admin ), invitations, "", ciyam.username, true, false, g_displays );

   last.seen = due.seen;

   g_notify_last = last;

   // NOTE: The chat's count in the rail, as Home has it.
   var count = chat_summary( rooms, invitations, ciyam.is_admin ).badge;
   var moved = ( last.count >= 0 ) && ( last.count !== count );

   last.count = count;

   apps_desktop_unread( count );

   document.querySelectorAll( "[data-badge='chat']" ).forEach( function( badge )
   {
      badge.textContent = badge_text( count );
      badge.hidden = ( count === 0 );
   } );

   // NOTE: What the page says of the chat besides, as its tile on Home.
   if( ( moved || ( due.notes.length > 0 ) ) && ( typeof on_new_messages === "function" ) )
      on_new_messages( );

   // NOTE: Looked for the tray's count alone.
   if( !notify_is_on( ) )
      return;

   // NOTE: A call's messages are not news - it rings, once the node is asked.
   if( due.notes.length > 0 )
      await ring_ask( );

   var notes = due.notes.filter( function( note ) { return !ring_lately( note.room, c_notify_ring_ms ); } );

   if( ( notes.length === 0 ) || notify_ended( session ) )
      return;

   notes = notify_untold( notes, due.seen.total );

   if( notes.length === 0 )
      return;

   // NOTE: No sound over a call's ring, as in the chat ("message_sound( )").
   var context = ring_audio( );
   var silent = ( g_ring_sound !== null ) ? ( ( context !== null ) && ( context.state === "running" ) ) : chime_play( context );

   notes.forEach( function( note )
   {
      notify_send( note, silent, function( ) { apps_go( "chat", note.invite ? "" : c_room_hash_prefix + note.room ); } );
   } );
}
