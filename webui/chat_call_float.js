// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: A call in a window of its own, floating over other tabs and apps (2026-12-07: "can we avoid hanging up if a user clicks away?")
// - where the browser has one ("Document Picture-in-Picture", Chrome and Edge on a computer). A copy of the call's panel: the panel
// stays in the page, as the call code finds what it draws there by id - each tile here plays its tile's stream, muted (the page plays
// the sound), and each button clicks the panel's own. Opened by Pop out, or by the browser itself as the tab is left in a call (another
// app opened in a new tab, say); gone as the call ends.

const c_call_float_size = { width: 400, height: 300 };

// NOTE: Redrawn this often while open - the panel's tiles, names, status and buttons followed without a hook in each place they change.
const c_call_float_draw_ms = 500;

// NOTE: The buttons copied, each panel's - those that need nothing of the page (sharing a screen asks the page's own window).
const c_call_float_buttons = { call_panel: [ "call_mute", "call_camera", "call_hang_up" ],
 group_call_panel: [ "group_call_mute", "group_call_camera", "group_call_leave" ] };

// NOTE: The window while open - "{ win, timer, by_itself }"; "by_itself" when the browser opened it, closed again on coming back.
var g_call_float = null;

// NOTE: While the browser is asked for the window - a second click not asking for another (found by review).
var g_call_float_asking = false;

function call_float_possible( )
{
   return ( "documentPictureInPicture" in window ) && window.isSecureContext;
}

// NOTE: The call's panel in use, or null - the one shown while "chat_in_call( )".
function call_float_panel( )
{
   if( !chat_in_call( ) )
      return null;

   var shown = c_call_panels.filter( function( id ) { return !document.getElementById( id ).hidden; } );

   return ( shown.length > 0 ) ? document.getElementById( shown[ 0 ] ) : null;
}

// NOTE: The panel's Pop out, offered with its Full screen ("offered") - and saying whether the window is open.
function call_float_button( id, offered )
{
   document.getElementById( id ).hidden = !offered || !call_float_possible( );

   call_float_buttons( );
}

// NOTE: Pressed and saying so while the window is open - as Full screen does.
function call_float_buttons( )
{
   [ "call_float", "group_call_float" ].forEach( function( id )
   {
      var button = document.getElementById( id );

      button.setAttribute( "aria-pressed", ( g_call_float !== null ) ? "true" : "false" );
      call_button_word( button, ( g_call_float !== null ) ? "Pop in" : "Pop out" );
   } );
}

function do_float_call( )
{
   if( g_call_float !== null )
      call_float_close( );
   else
      call_float_open( false );
}

async function call_float_open( by_itself )
{
   if( !call_float_possible( ) || ( g_call_float !== null ) || g_call_float_asking || ( call_float_panel( ) === null ) )
      return;

   var win = null;

   g_call_float_asking = true;

   try
   {
      win = await window.documentPictureInPicture.requestWindow( c_call_float_size );
   }
   catch( e )
   {
      return;
   }
   finally
   {
      g_call_float_asking = false;
   }

   var doc = win.document;

   // NOTE: The page's own styles and theme - each sheet by its full address, as the window has none of its own to resolve against.
   Array.from( document.querySelectorAll( "link[rel=stylesheet], style" ) ).forEach( function( sheet )
   {
      var copy = doc.createElement( sheet.tagName.toLowerCase( ) );

      if( sheet.tagName === "LINK" )
      {
         copy.rel = "stylesheet";
         copy.href = sheet.href;
      }
      else
         copy.textContent = sheet.textContent;

      doc.head.appendChild( copy );
   } );

   if( document.documentElement.hasAttribute( "data-theme" ) )
      doc.documentElement.setAttribute( "data-theme", document.documentElement.getAttribute( "data-theme" ) );

   doc.title = "Call";
   doc.body.className = "chat-call-float";

   var tiles = doc.createElement( "div" );
   var bar = doc.createElement( "div" );
   var status = doc.createElement( "span" );
   var actions = doc.createElement( "span" );

   tiles.className = "chat-group-call-tiles";
   bar.className = "chat-call-bar";
   status.className = "chat-call-status";
   actions.className = "chat-call-actions";

   bar.appendChild( status );
   bar.appendChild( actions );
   doc.body.appendChild( tiles );
   doc.body.appendChild( bar );

   g_call_float = { win: win, by_itself: by_itself, timer: null };

   win.addEventListener( "pagehide", function( )
   {
      if( ( g_call_float !== null ) && ( g_call_float.win === win ) )
      {
         window.clearInterval( g_call_float.timer );

         g_call_float = null;

         call_float_buttons( );
      }
   } );

   g_call_float.timer = window.setInterval( call_float_draw, c_call_float_draw_ms );

   call_float_draw( );
   call_float_buttons( );
}

function call_float_close( )
{
   if( g_call_float === null )
      return;

   var win = g_call_float.win;

   window.clearInterval( g_call_float.timer );

   g_call_float = null;

   win.close( );

   call_float_buttons( );
}

// NOTE: Each tile in the panel as "{ key, video, name, has_video, avatar, screen }" - the group call's as drawn, a one-to-one call's
// as them and you.
function call_float_entries( panel )
{
   if( panel.id === "group_call_panel" )
      return Array.from( document.getElementById( "group_call_tiles" ).children ).map( function( tile )
      {
         return { key: tile.dataset.identity || "", video: tile.querySelector( "video" ), name: tile.querySelector( ".chat-group-call-name" ).textContent,
          has_video: tile.classList.contains( "has-video" ), avatar: tile.querySelector( ".chat-group-call-avatar" ),
          screen: tile.classList.contains( "is-screen" ) };
      } );

   var other = ( g_call !== null ) ? g_call.other : "";

   return [ { key: "them", video: document.getElementById( "call_remote" ), name: other,
    has_video: !!document.getElementById( "call_remote" ).srcObject && document.getElementById( "call_their_face" ).hidden,
    avatar: document.getElementById( "call_their_avatar" ), screen: document.getElementById( "call_remote" ).classList.contains( "is-screen" ) },
    { key: "you", video: document.getElementById( "call_local" ), name: "You",
    has_video: !!document.getElementById( "call_local" ).srcObject && document.getElementById( "call_my_face" ).hidden,
    avatar: document.getElementById( "call_my_avatar" ), screen: false } ];
}

function call_float_draw( )
{
   if( g_call_float === null )
      return;

   var panel = call_float_panel( );

   if( panel === null )
   {
      call_float_close( );

      return;
   }

   var doc = g_call_float.win.document;
   var tiles = doc.querySelector( ".chat-group-call-tiles" );
   var entries = call_float_entries( panel );
   var kept = { };

   tiles.style.setProperty( "--call-cols", String( call_float_cols( entries.length ) ) );

   entries.forEach( function( entry, at )
   {
      var tile = Array.from( tiles.children ).filter( function( t ) { return t.dataset.key === entry.key; } )[ 0 ];

      if( !tile )
      {
         tile = doc.createElement( "div" );
         tile.className = "chat-group-call-tile";
         tile.dataset.key = entry.key;

         var video = doc.createElement( "video" );

         video.autoplay = video.playsInline = video.muted = true;

         var who = doc.createElement( "span" );
         var name = doc.createElement( "span" );

         who.className = "chat-group-call-who";
         name.className = "chat-group-call-name";

         who.appendChild( name );
         tile.appendChild( video );
         tile.appendChild( who );
      }

      if( tiles.children[ at ] !== tile )
         tiles.insertBefore( tile, tiles.children[ at ] || null );

      kept[ entry.key ] = true;

      var shown = tile.querySelector( "video" );
      var stream = entry.video ? entry.video.srcObject : null;

      if( shown.srcObject !== stream )
         shown.srcObject = stream;

      tile.classList.toggle( "has-video", entry.has_video && ( stream !== null ) );
      tile.classList.toggle( "is-screen", entry.screen );

      set_text( tile.querySelector( ".chat-group-call-name" ), entry.name );

      // NOTE: Their picture or initial as the panel drew it - copied again only once it has changed ("call_avatar_fill( )"), told by
      // what it was drawn for and what it holds; not by comparing the copy, which differs in its class (found by review).
      var avatar = tile.querySelector( ".chat-group-call-avatar" );
      var drawn = entry.avatar ? ( ( entry.avatar.dataset.drawn || "" ) + "|" + entry.avatar.childElementCount + "|" + entry.avatar.textContent ) : "";

      if( entry.avatar && ( !avatar || ( tile.dataset.avatar !== drawn ) ) )
      {
         var copy = doc.importNode( entry.avatar, true );

         copy.removeAttribute( "id" );
         copy.classList.add( "chat-group-call-avatar" );
         copy.hidden = false;

         tile.dataset.avatar = drawn;

         if( avatar )
            avatar.replaceWith( copy );
         else
            tile.insertBefore( copy, tile.querySelector( ".chat-group-call-who" ) );
      }
   } );

   Array.from( tiles.children ).forEach( function( tile )
   {
      if( !kept[ tile.dataset.key ] )
         tile.remove( );
   } );

   var status = panel.querySelector( ".chat-call-status" );

   set_text( doc.querySelector( ".chat-call-float .chat-call-status" ), status ? status.textContent : "" );

   call_float_draw_buttons( doc, c_call_float_buttons[ panel.id ] || [ ] );
}

// NOTE: The panel's buttons as they are - each clicking its own, so the call code does as it would in the page.
function call_float_draw_buttons( doc, ids )
{
   var actions = doc.querySelector( ".chat-call-float .chat-call-actions" );

   if( actions.dataset.ids !== ids.join( " " ) )
   {
      actions.replaceChildren( );
      actions.dataset.ids = ids.join( " " );

      ids.forEach( function( id )
      {
         var button = doc.createElement( "button" );

         button.type = "button";
         button.dataset.of = id;

         // NOTE: Its icons as the panel's button has them (2026-12-16) - its word set below.
         Array.from( document.getElementById( id ).childNodes ).forEach( function( node )
         {
            button.appendChild( doc.importNode( node, true ) );
         } );
         button.addEventListener( "click", function( )
         {
            document.getElementById( id ).click( );

            window.setTimeout( call_float_draw, 0 );
         } );

         actions.appendChild( button );
      } );
   }

   Array.from( actions.children ).forEach( function( button )
   {
      var original = document.getElementById( button.dataset.of );

      button.className = original.className;
      button.hidden = original.hidden;

      var word = button.querySelector( ".chat-call-word" );

      set_text( word || button, original.textContent );

      if( original.hasAttribute( "aria-pressed" ) )
         button.setAttribute( "aria-pressed", original.getAttribute( "aria-pressed" ) );
   } );
}

// NOTE: The browser's own - asked of it as the tab is left in a call, where it does (Chrome, for a page using the camera or microphone);
// closed again as the tab is come back to. Not a call, nothing.
if( call_float_possible( ) && ( "mediaSession" in navigator ) )
{
   try
   {
      navigator.mediaSession.setActionHandler( "enterpictureinpicture", function( )
      {
         if( g_call_float === null )
            call_float_open( true );
      } );
   }
   catch( e )
   {
   }

   document.addEventListener( "visibilitychange", function( )
   {
      if( ( document.visibilityState === "visible" ) && ( g_call_float !== null ) && g_call_float.by_itself )
         call_float_close( );
   } );
}
