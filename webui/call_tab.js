// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: A call in a tab of its own (2026-12-24) - for who would rather that than a box over the page ("chat_call_over.js"). The tab is the chat,
// opened on the call's conversation and on the session of the page it is opened from ("?source="), which answers or makes the call as
// it is ready. Which call is noted in the browser's storage, as an answer always was ("answer_note( )") - never in the address, as a
// link could then have a call made or answered unasked. Preferences chooses it for the device, and the call menu, or the arrow by
// Answer, the other way for one call. Not on a phone, which shows one tab at a time and may stop those it doesn't show.
//
// While the call goes on its tab leaves a mark every 2 seconds: the other pages show it on the app rail, with a way to it, and the
// chat in another tab doesn't ring or begin a second one.
//
// What that tab looks like - the call alone, the chat a button away - is "chat_call_tab.js".
//
// Used by every app's page. Needs "chat_parse.js", "notify.js" ("notify_is_mobile( )"), "signin.js" ("signin_desktop_app( )") and
// "apps.js" ("apps_address( )"); the chat's own part of it is in "chat_call.js" ("call_tab_begin( )").

const c_call_tab_mark_every_ms = 2000;

var g_call_tab_timer = null;
var g_call_tab_stale_timer = null;

function call_in_get( )
{
   try
   {
      return call_in_choice( window.localStorage.getItem( c_call_in_key ) );
   }
   catch( e )
   {
      return call_in_choice( null );
   }
}

function call_in_set( choice )
{
   try
   {
      window.localStorage.setItem( c_call_in_key, call_in_choice( choice ) );
   }
   catch( e )
   {
   }
}

// NOTE: This page is the call's own tab - by the name it was opened with, which it keeps through a reload.
function call_tab_is_own( )
{
   return window.name === c_tab_call;
}

// NOTE: In the desktop app each is a window.
function call_tab_word( )
{
   return ( signin_desktop_app( ) !== null ) ? "window" : "tab";
}

function call_tab_possible( )
{
   return !notify_is_mobile( ) && !!navigator.mediaDevices && !call_tab_is_own( );
}

// NOTE: Whether a call goes to its own tab - as Preferences says, or "other" for the other way this once.
function call_tab_wanted( other )
{
   return call_tab_possible( ) && ( ( call_in_get( ) === c_call_in_tab ) !== !!other );
}

function call_tab_other_text( )
{
   return "Answer in " + ( call_tab_wanted( true ) ? "its own " : "this " ) + call_tab_word( );
}

// NOTE: The call's tab opened on "room", with "text" noted under "key" for it to take up. False if the browser wouldn't open one -
// the note taken back, for the call to be made or answered here. To be called from a click, or it won't. A tab left from an earlier
// call is used again, unless something is being written in it - that one is then a chat like any other.
function call_tab_open( key, text, room )
{
   // NOTE: A new address each time - a tab left from an unanswered call would otherwise differ only after the "#", and not load again.
   var address = "chat.html?source=" + encodeURIComponent( apps_self( ) ) + "&call=" + Date.now( ) + c_room_hash_prefix + room;
   var tab = null;

   try
   {
      window.localStorage.setItem( key, text );
   }
   catch( e )
   {
      return false;
   }

   try
   {
      tab = window.open( "", c_tab_call );

      if( tab && ( typeof tab.unsent_work === "function" ) && ( tab.unsent_work( ) !== "" ) )
      {
         tab.name = c_tab_chat;

         if( typeof tab.call_tab_layout === "function" )
            tab.call_tab_layout( );

         tab = window.open( "", c_tab_call );
      }

      if( tab )
         tab.location.href = address;
      else
      {
         // NOTE: The desktop app opens a window only at an address of the node's.
         tab = window.open( address, c_tab_call );
      }
   }
   catch( e )
   {
      tab = null;
   }

   if( !tab )
   {
      try
      {
         window.localStorage.removeItem( key );
      }
      catch( e )
      {
      }

      return false;
   }

   tab.focus( );

   return true;
}

// NOTE: A call ringing in "room" answered in its own tab.
function call_tab_answer( room )
{
   return call_tab_open( c_answer_key, answer_note( room, ciyam.username, Date.now( ), true ), room );
}

// NOTE: A call to be made, or a room's joined - "start" as "call_start_note( )" has it.
function call_tab_start( start )
{
   return call_tab_open( c_call_start_key, call_start_note( start, ciyam.username, Date.now( ) ), start.room );
}

// ---- Known to the other tabs

// NOTE: The call going on in another tab, for whoever is signed in here - { room, who } - or null.
function call_elsewhere( )
{
   if( call_tab_is_own( ) || ( ciyam.sessid === "" ) )
      return null;

   try
   {
      return call_mark_read( window.localStorage.getItem( c_call_mark_key ), ciyam.username, Date.now( ) );
   }
   catch( e )
   {
      return null;
   }
}

// NOTE: The call's tab's, from when it opens - "current" gives { room, who } while there is a call, or null.
function call_tab_mark( current )
{
   var marked = false;

   var mark = function( )
   {
      var call = ( ciyam.sessid !== "" ) ? current( ) : null;

      try
      {
         if( ( call !== null ) && call_tab_is_own( ) )
         {
            window.localStorage.setItem( c_call_mark_key, call_mark_note( call.room, call.who, ciyam.username, Date.now( ) ) );

            marked = true;
         }
         else if( marked )
         {
            window.localStorage.removeItem( c_call_mark_key );

            marked = false;
         }
      }
      catch( e )
      {
      }
   };

   if( g_call_tab_timer === null )
      g_call_tab_timer = window.setInterval( mark, c_call_tab_mark_every_ms );

   window.addEventListener( "pagehide", function( )
   {
      if( marked )
         window.localStorage.removeItem( c_call_mark_key );
   } );

   return mark;
}

// NOTE: To the tab with the call - found by its name, which a browser does only among tabs opened from each other; else said.
function do_call_tab_go( )
{
   var tab = null;

   try
   {
      tab = window.open( "", c_tab_call );

      if( tab && ( tab.location.href === "about:blank" ) )
      {
         tab.close( );

         tab = null;
      }
   }
   catch( e )
   {
      tab = null;
   }

   if( tab )
      tab.focus( );
   else
      tell_dialog( { title: "You're in a call", text: "It is in another " + call_tab_word( ) + " - choose that one to go back to it." } );
}

// NOTE: On the app rail, under the apps, while there is a call in another tab - for every page with a rail; and in a narrow window on the
// bar along the bottom, which it has in place of the rail.
function call_tab_draw( )
{
   var rail = document.getElementById( "apps_rail" );
   var bar = document.getElementById( "apps_bottombar" );

   // NOTE: Not over the chat - the call's own box is there ("chat_call_over.js").
   var call = ( apps_under( ) === null ) ? call_elsewhere( ) : null;

   window.clearTimeout( g_call_tab_stale_timer );

   // NOTE: Looked at again once its mark would have run out - a tab that stopped without a word takes none back.
   if( call !== null )
      g_call_tab_stale_timer = window.setTimeout( call_tab_draw, c_call_mark_ms + 1000 );

   if( rail !== null )
      call_tab_item( call, "apps_rail_call", "apps-rail-item", function( item ) { rail.querySelector( ".apps-rail-spacer" ).before( item ); } );

   if( bar !== null )
      call_tab_item( call, "apps_bar_call", "apps-bar-item", function( item ) { bar.appendChild( item ); } );

   if( typeof on_call_elsewhere === "function" )
      on_call_elsewhere( call );
}

// NOTE: The item "id" for "call" - made the first time there is one and put where "place" does, hidden while there is none.
function call_tab_item( call, id, name, place )
{
   var item = document.getElementById( id );

   if( item === null )
   {
      if( call === null )
         return;

      item = document.createElement( "button" );

      item.type = "button";
      item.id = id;
      item.className = name + " apps-rail-call";

      item.appendChild( apps_svg( c_call_tab_icon, 22 ) );
      item.appendChild( apps_element( "span", "apps-rail-label", "In a call" ) );
      item.addEventListener( "click", do_call_tab_go );

      place( item );
   }

   item.hidden = ( call === null );
   item.title = ( call === null ) ? "" : ( "In a call" + ( ( call.who !== "" ) ? ( " with " + call.who ) : "" )
    + " in another " + call_tab_word( ) + " - go to it" );
   item.setAttribute( "aria-label", item.title );
}

const c_call_tab_icon = "M6.3 2.7 9.2 6.6 7.4 9a12.9 12.9 0 0 0 7.6 7.6l2.4-1.8 3.9 2.9-1.3 3.3c-.5.9-1.5 1.3-2.6 1A18.6 18.6 0 0 1 2 6.9c-.3-1 .1-2.1 1-2.6z";

window.addEventListener( "storage", function( event )
{
   if( ( event.key === c_call_mark_key ) || ( event.key === null ) )
      call_tab_draw( );

   if( ( ( event.key === c_call_in_key ) || ( event.key === null ) ) && ( typeof on_call_in_changed === "function" ) )
      on_call_in_changed( );
} );
