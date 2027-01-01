// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: A call that goes on as this person moves about (2026-12-24: a window of its own looked too much like another app) - shown in its room
// as ever, and anywhere else as a small box over the page, which can be moved: over another room, the rooms on a phone, Home or My account.
//
// A page can't take a call with it, so during one the chat isn't left: the app chosen is opened over it, in a frame that fills the tab
// ("call_over_open( )", from "apps_go_here( )"), its address and title shown as the tab's own. Chat chosen there takes the frame away
// ("call_over_close( )", from "apps_leave_for( )"), as Back does. The chat underneath is still the one that rings, tells of new messages and
// signs out; its open room is read without being marked read, as nobody sees it ("chat_unseen( )").
//
// The box is the call's own panel, styled ("is-box", "chat.css") and not moved in the page, which would stop its video. Used by "chat.js",
// "chat_call.js", "chat_call_group.js" and "chat_call_tab.js".

const c_call_over_follow_ms = 500;

// NOTE: How near the window's edge the box may be put, and how far it is pulled before it moves - less is a click.
const c_call_box_margin = 8;
const c_call_box_pull = 4;

// NOTE: The app open over the chat - { frame, address, told, timer }, "address" the chat's own and "told" what it last knew to wait - or null.
var g_call_over = null;

// NOTE: Where the box was last put, { left, top } - null for its usual corner.
var g_call_box_at = null;

// NOTE: Whether the open room is out of sight, so not to be marked read - under another app, or in a call's own tab with its chat closed.
function chat_unseen( )
{
   return ( g_call_over !== null ) || call_tab_chat_closed( );
}

// ---- Another app over the chat

function call_over_open( app, hash )
{
   if( g_call_over !== null )
      return;

   close_drawers( false );
   do_toggle_call_menu( false );
   call_leave_full_screen( );

   // NOTE: The frame has this tab's storage, so the app takes up the session as any opened in this tab does.
   signin_keep_session( );

   var frame = document.createElement( "iframe" );

   frame.id = c_apps_over_id;
   frame.className = "chat-over-frame";
   frame.title = app.title;
   frame.src = app.page + ( hash || "" );

   frame.addEventListener( "load", function( )
   {
      call_over_follow( );

      if( ( g_call_over !== null ) && ( g_call_over.frame === frame ) )
         frame.contentWindow.focus( );
   } );

   g_call_over = { frame: frame, address: window.location.pathname + window.location.search + window.location.hash, told: "",
    timer: window.setInterval( call_over_follow, c_call_over_follow_ms ) };

   // NOTE: So that Back comes back to the chat.
   history.pushState( { over: true }, "", window.location.href );

   document.body.appendChild( frame );
   document.body.classList.add( "is-app-over" );

   call_box_show( );
}

// NOTE: What waits in the chat - by each room's total too, as one read just as another comes leaves the number as it was.
function call_over_waiting( )
{
   return JSON.stringify( [ ( g_invitations || [ ] ).length, visible_rooms( g_rooms, ciyam.is_admin ).map( function( entry )
   {
      return [ entry.room, entry.unread, entry.total ];
   } ) ] );
}

// NOTE: The app told once that changes (2026-12-29) - Home read it itself but once a minute, and My account not at all.
function call_over_count( page )
{
   var waiting = call_over_waiting( );

   if( ( waiting === g_call_over.told ) || !page.ciyam || ( page.ciyam.sessid === "" ) )
      return;

   g_call_over.told = waiting;

   if( typeof page.on_new_messages === "function" )
      page.on_new_messages( );
   else
   {
      // NOTE: The open room's too, as it is out of sight.
      var count = unread_elsewhere( g_rooms, g_invitations, "", ciyam.is_admin );

      page.document.querySelectorAll( "[data-badge='chat']" ).forEach( function( badge )
      {
         badge.textContent = badge_text( count );
         badge.hidden = ( count === 0 );
      } );
   }
}

// NOTE: The tab's address and title kept as the app's - so a reload opens what is seen.
function call_over_follow( )
{
   if( g_call_over === null )
      return;

   var there = null;
   var title = "";

   try
   {
      there = g_call_over.frame.contentWindow.location;
      title = g_call_over.frame.contentDocument.title;
   }
   catch( e )
   {
      return;
   }

   if( ( there === null ) || ( there.href === "about:blank" ) )
      return;

   // NOTE: The chat opened there by a link of its own - this is the chat.
   if( /[/]chat[.]html$/.test( there.pathname ) )
   {
      call_over_close( there.hash );

      return;
   }

   var address = there.pathname + there.search + there.hash;

   if( ( window.location.pathname + window.location.search + window.location.hash ) !== address )
      history.replaceState( { over: true }, "", address );

   if( ( title !== "" ) && ( document.title !== title ) )
      document.title = title;

   call_over_count( g_call_over.frame.contentWindow );
}

// NOTE: Taken away with nothing read - as the chat signs out.
function call_over_drop( )
{
   if( g_call_over === null )
      return;

   var over = g_call_over;

   g_call_over = null;

   window.clearInterval( over.timer );

   over.frame.remove( );

   document.body.classList.remove( "is-app-over" );

   history.replaceState( null, "", over.address );

   call_box_show( );

   update_drawer_toggles( );
}

// NOTE: Back to the chat - on the room in "hash" if it has one, else as it was, what came meanwhile read.
function call_over_close( hash )
{
   if( g_call_over === null )
      return;

   call_over_drop( );

   var room = room_from_hash( hash || "" );

   if( ( room !== "" ) && ( room !== g_room ) )
      select_room( room, "" );
   else if( g_room !== "" )
      load_messages( "from=" + c_with_deletes + "0", true );

   window.focus( );
}

// NOTE: What the app over the chat would lose if it were taken away - "" for nothing, or a page with nothing to say of it.
function call_over_unsent( )
{
   var page = ( g_call_over !== null ) ? g_call_over.frame.contentWindow : null;

   return ( ( page !== null ) && ( typeof page.unsent_work === "function" ) ) ? page.unsent_work( ) : "";
}

// NOTE: The same, asked first if it would lose work not yet saved in the app over the chat, in that page's own dialog - as its switcher
// does. False if this person stays there.
async function call_over_leave( hash )
{
   var over = g_call_over;

   if( over === null )
      return true;

   var page = over.frame.contentWindow;
   var unsent = call_over_unsent( );

   if( unsent !== "" )
   {
      if( over.asking )
         return false;

      over.asking = true;

      page.focus( );

      var yes = await page.ask_dialog( { title: "Leave for Chat?", text: unsent, yes: "Leave", no: "Stay", focus: "no" } );

      over.asking = false;

      if( yes !== true )
         return false;
   }

   // NOTE: It may have gone while it was asked.
   if( g_call_over === over )
      call_over_close( hash );

   return true;
}

window.addEventListener( "popstate", function( event )
{
   if( ( g_call_over === null ) || ( ( event.state !== null ) && event.state.over ) )
      return;

   // NOTE: The browser has gone back already - forward again, to be asked there.
   if( call_over_unsent( ) !== "" )
   {
      history.pushState( { over: true }, "", window.location.href );

      call_over_follow( );
   }

   call_over_leave( "" );
} );

// ---- The box

// NOTE: Each call's panel in its place, or as the box - from wherever a call, the open room or what is over the chat changes. A call only
// ringing is a box over another app alone: in the chat its panel is over whatever room is open.
function call_box_show( )
{
   var view = document.getElementById( "chat_view" );
   var any = false;

   // NOTE: The page not in yet.
   if( document.getElementById( "group_call_panel" ) === null )
      return;

   c_call_panels.forEach( function( id )
   {
      var panel = document.getElementById( id );
      var call = ( id === "call_panel" ) ? g_call : g_group_call;
      var ringing = ( call !== null ) && ( call.state === "ringing" );

      var boxed = ( call !== null ) && !panel.hidden && !call_tab_is_own( ) && !call_is_full( panel )
       && ( ( g_call_over !== null ) || ( !ringing && ( call.room !== g_room ) ) );

      panel.classList.toggle( "is-box", boxed );
      panel.classList.toggle( "is-box-ringing", boxed && ringing );

      document.getElementById( ( id === "call_panel" ) ? "call_open" : "group_call_open" ).hidden = !boxed || ringing;

      if( boxed )
         any = true;
   } );

   // NOTE: For a phone, whose rooms are the page - the room's part of it is there for the box alone. Before it is placed, by its size.
   view.classList.toggle( "has-call-box", any );

   c_call_panels.forEach( function( id ) { call_box_place( document.getElementById( id ) ); } );
}

// NOTE: Where it was put, kept inside the window - or its usual corner.
function call_box_place( panel )
{
   if( !panel.classList.contains( "is-box" ) || panel.classList.contains( "is-box-ringing" ) || ( g_call_box_at === null ) )
   {
      panel.style.left = panel.style.top = panel.style.right = panel.style.bottom = "";

      return;
   }

   var left = Math.min( g_call_box_at.left, window.innerWidth - panel.offsetWidth - c_call_box_margin );
   var top = Math.min( g_call_box_at.top, window.innerHeight - panel.offsetHeight - c_call_box_margin );

   panel.style.left = Math.max( c_call_box_margin, left ) + "px";
   panel.style.top = Math.max( c_call_box_margin, top ) + "px";
   panel.style.right = panel.style.bottom = "auto";
}

// NOTE: Moved by the pointer from anywhere on it but its buttons; a double click goes back to the call.
function call_box_install( )
{
   c_call_panels.forEach( function( id )
   {
      var panel = document.getElementById( id );
      var pull = null;
      var moved = false;

      var movable = function( event )
      {
         return panel.classList.contains( "is-box" ) && !panel.classList.contains( "is-box-ringing" )
          && ( event.target.closest( "button, a, summary" ) === null );
      };

      panel.addEventListener( "pointerdown", function( event )
      {
         moved = false;

         if( ( event.button !== 0 ) || !movable( event ) )
            return;

         var box = panel.getBoundingClientRect( );

         pull = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.left, top: box.top };

         // NOTE: Held from the first - pulled quickly, the pointer is off the box before it is seen to move.
         panel.setPointerCapture( event.pointerId );
      } );

      panel.addEventListener( "pointermove", function( event )
      {
         if( ( pull === null ) || ( pull.id !== event.pointerId ) )
            return;

         var across = event.clientX - pull.x;
         var down = event.clientY - pull.y;

         if( !moved )
         {
            if( Math.max( Math.abs( across ), Math.abs( down ) ) < c_call_box_pull )
               return;

            moved = true;

            panel.classList.add( "is-moving" );
         }

         g_call_box_at = { left: pull.left + across, top: pull.top + down };

         call_box_place( panel );
      } );

      // NOTE: "lostpointercapture" for a call that ends while its box is being moved.
      [ "pointerup", "pointercancel", "lostpointercapture" ].forEach( function( kind )
      {
         panel.addEventListener( kind, function( )
         {
            // NOTE: As it was kept inside the window, not as far as the pointer went.
            if( ( pull !== null ) && moved && !panel.hidden )
               g_call_box_at = { left: panel.offsetLeft, top: panel.offsetTop };

            pull = null;

            panel.classList.remove( "is-moving" );
         } );
      } );

      // NOTE: Moving it isn't a click on a tile, which would pin that person large - nor is a click on one in the box.
      panel.addEventListener( "click", function( event )
      {
         if( moved || ( panel.classList.contains( "is-box" ) && ( event.target.closest( "button, a, summary" ) === null ) ) )
         {
            event.stopPropagation( );
            event.preventDefault( );
         }

         moved = false;
      }, true );

      panel.addEventListener( "dblclick", function( event )
      {
         if( movable( event ) )
            do_call_box_back( id );
      } );
   } );

   window.addEventListener( "resize", function( )
   {
      c_call_panels.forEach( function( id ) { call_box_place( document.getElementById( id ) ); } );
   } );
}

// NOTE: The box's "Back to the call" - its room, from wherever this person is. By its panel, as another call may ring during one.
function do_call_box_back( id )
{
   var call = ( id === "call_panel" ) ? g_call : g_group_call;

   if( call === null )
      return;

   if( g_call_over !== null )
      call_over_leave( c_room_hash_prefix + call.room );
   else if( call.room !== g_room )
      select_room( call.room, "" );
}
