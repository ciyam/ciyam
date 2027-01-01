// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: How a call's own tab looks ("call_tab.js", 2026-12-24) - the call alone: who it is with and for how long, their picture filling the
// tab, and the call's buttons. The apps, the rooms and the details are left out, so nothing there leads away from it. Chat opens the call's
// conversation beside it, closed at first; until then it is read without being marked read, and what comes meanwhile is counted on the
// button. With no call - one still to begin, or over - it says so, with Call again and Close.
//
// The chat's page underneath as ever, with parts of it hidden: "is-call-tab" on the page's body, and "is-call-chat" with the conversation
// open ("chat.css"). Used by "chat.js", "chat_call.js" and "chat_call_group.js".

// NOTE: How long the browser has to close the tab, before it is taken as one it won't.
const c_call_tab_shut_ms = 500;

// NOTE: What was said of the last call as it ended, or of one that couldn't begin - and how it was made, to make it again.
var g_call_tab_said = "";
var g_call_tab_how = { video: false, p2p: false };

// NOTE: The conversation's newest message as it was last seen here - { room, unique } - those after it being counted.
var g_call_tab_seen = { room: "", unique: "" };

// NOTE: As the page loads - and again for a tab that is the call's no longer, and so a chat like any other.
function call_tab_layout( )
{
   var alone = call_tab_is_own( );

   document.body.classList.toggle( "is-call-tab", alone );

   if( !alone )
      document.body.classList.remove( "is-call-chat" );

   call_tab_show( );
}

function call_tab_chat_closed( )
{
   return call_tab_is_own( ) && !document.body.classList.contains( "is-call-chat" );
}

// NOTE: Said of a call as it ends or can't begin - in its own tab where the call was, else over the page. "passing" for what
// needs nothing done about it - it goes by itself there.
function call_say( said, kind, passing )
{
   if( !call_tab_is_own( ) )
   {
      ( passing ? show_passing_alert : show_alert )( said, kind || "is-info" );

      return;
   }

   g_call_tab_said = said;

   call_tab_show( );
}

// NOTE: Drawn again as a call begins, changes and ends, and as whether one can be made here does.
function call_tab_show( )
{
   var idle = document.getElementById( "call_tab_idle" );

   // NOTE: The page not in yet.
   if( idle === null )
      return;

   var alone = call_tab_is_own( );
   var going = ( g_call !== null ) || ( g_group_call !== null );

   [ "call_chat", "group_call_chat" ].forEach( function( id ) { document.getElementById( id ).hidden = !alone; } );

   idle.hidden = !alone || going;

   if( !alone )
      return;

   if( g_call !== null )
      g_call_tab_how = { video: ( g_call.role === "caller" ) ? g_call.video : ( g_call.voice === false ), p2p: !!g_call.p2p };
   else if( g_group_call !== null )
      g_call_tab_how = { video: g_group_call.video, p2p: false };

   if( going )
      g_call_tab_said = "";

   var asked = g_call_tab_asked;
   var said = g_call_tab_said || "The call has ended.";

   if( asked !== null )
      said = ( asked.begin === null ) ? "Answering the call…" : ( asked.begin.join ? "Joining the call…" : "Starting the call…" );

   set_text( document.getElementById( "call_tab_said" ), said );

   document.getElementById( "call_tab_actions" ).hidden = ( asked !== null );
   document.getElementById( "call_tab_again" ).hidden = document.getElementById( "thread_call" ).hidden
    && document.getElementById( "thread_group_call" ).hidden;

   call_tab_time_show( );
   call_tab_chat_count( );
   call_tab_title_show( );
}

function call_tab_time_show( )
{
   set_text( document.getElementById( "call_tab_time" ), document.getElementById( "call_time" ).textContent
    || document.getElementById( "group_call_time" ).textContent );
}

// NOTE: The tab, or the desktop app's window, named by who the call is with.
function call_tab_title_show( )
{
   var call = ( ciyam.sessid !== "" ) ? call_tab_going( ) : null;
   var group = ( g_group_call !== null ) || ( ( g_call_tab_asked !== null ) && ( g_call_tab_asked.begin !== null ) && g_call_tab_asked.begin.group );

   document.title = page_title( call_page_title( ( call !== null ) ? call.who : "", group ), call_tab_chat_new( ) );
}

// ---- Its conversation

function do_call_tab_chat( )
{
   if( g_room === "" )
      return;

   var opening = call_tab_chat_closed( );

   document.body.classList.toggle( "is-call-chat", opening );

   if( opening )
   {
      // NOTE: As a room opened - read whole, now marked read, and at its end.
      select_room( g_room, "" );

      document.getElementById( "composer_input" ).focus( { preventScroll: true } );
   }
   else
      call_tab_chat_note( true );

   call_tab_show( );
}

// NOTE: Its newest message now, from which those that come are counted - as it is first read, and as the conversation is closed ("again").
function call_tab_chat_note( again )
{
   if( !call_tab_chat_closed( ) || ( !again && ( g_call_tab_seen.room === g_room ) ) )
      return;

   var rows = document.querySelectorAll( "#message_list > [data-unique]" );

   g_call_tab_seen = { room: g_room, unique: ( rows.length > 0 ) ? rows[ rows.length - 1 ].dataset.unique : "" };
}

// NOTE: How many messages have come since - 0 with the conversation open.
function call_tab_chat_new( )
{
   if( !call_tab_chat_closed( ) || ( g_call_tab_seen.room !== g_room ) )
      return 0;

   return messages_since( open_room_rows( ), g_call_tab_seen.unique );
}

// NOTE: The open room's messages as "messages_since( )" counts them - not a call's own, nor one deleted.
function open_room_rows( )
{
   return Array.from( document.querySelectorAll( "#message_list > .chat-message[data-unique]" ) ).map( function( row )
   {
      return { unique: row.dataset.unique, own: row.classList.contains( "is-own" ),
       shown: !row.hidden && !row.classList.contains( "is-call" ) && !row.classList.contains( "is-deleted" ) };
   } );
}

function call_tab_chat_count( )
{
   var waiting = badge_text( call_tab_chat_new( ) );
   var open = !call_tab_chat_closed( );

   document.querySelectorAll( ".chat-call-chat" ).forEach( function( button )
   {
      var badge = button.querySelector( ".chat-head-badge" );

      set_text( badge, waiting );

      badge.hidden = ( waiting === "" );
      button.title = open ? "Close the chat" : "Open the chat";
      button.setAttribute( "aria-pressed", open ? "true" : "false" );
   } );
}

// NOTE: The poll's read while the conversation is closed, or under another app ("chat_unseen( )") - what is new alone, and not marked read
// ("extra=PEEK"), so nobody is told it was seen and it still waits for this person elsewhere.
async function call_tab_chat_look( )
{
   var asked_for = g_room;
   var response = null;

   g_in_poll = true;

   var reading = serialised( function( )
   {
      g_rooms_peeked[ asked_for ] = ( g_rooms_peeked[ asked_for ] || 0 ) + 1;

      return ciyam.fetch_messages( asked_for, "from=" + c_with_deletes + peek_start_point( g_start_point || "" ) + ";extra=PEEK",
       function( text ) { response = String( text ); } );
   } );

   g_in_poll = false;

   await reading;

   if( ( response === null ) || is_timeout_response( response ) || poll_ended( ) || ( asked_for !== g_room ) || !chat_unseen( ) )
      return;

   var result = parse_fetch_response( response );

   if( ( result.error !== "" ) || ( result.rooms.length > 0 ) )
      return;

   append_messages( result.messages );

   g_start_point = later_start_point( g_start_point, next_start_point( result.messages ) );

   // NOTE: Once those sealed have been opened - a call's own messages are not counted.
   window.setTimeout( call_tab_show, 500 );
}

// ---- What there leads elsewhere

// NOTE: Another room asked for during a call - a link in the conversation, a notification - is opened in the chat's tab, not over the call.
// False where it is to be opened here.
function call_tab_room_away( room )
{
   if( !call_tab_is_own( ) || ( g_room === "" ) || ( room === g_room ) || ( ( g_call !== null ) && ( g_call.room === room ) )
    || ( ( g_call === null ) && ( g_group_call === null ) && ( g_call_tab_asked === null ) ) )
      return false;

   open_app_tab( c_tab_chat, "chat.html?source=" + encodeURIComponent( apps_self( ) ) + c_room_hash_prefix + room, ciyam.sessid, function( tab )
   {
      if( typeof tab.select_room === "function" )
         tab.select_room( room, "" );
   } );

   return true;
}

// ---- With no call

function do_call_tab_again( )
{
   var how = g_call_tab_how;

   g_call_tab_said = "";
   g_call_tab_for_call = true;

   if( !document.getElementById( "thread_call" ).hidden )
      do_start_call( how );
   else
      do_group_call( how );
}

// NOTE: A tab the browser won't close is a chat like any other from then on.
function do_call_tab_close( )
{
   window.close( );

   window.setTimeout( function( )
   {
      if( window.closed )
         return;

      window.name = c_tab_chat;

      call_tab_layout( );

      if( g_room !== "" )
         select_room( g_room, "" );
   }, c_call_tab_shut_ms );
}
